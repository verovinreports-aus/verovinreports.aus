(function () {
  "use strict";
  document.documentElement.classList.add("js");

  var paymentConfig = window.VERO_VIN_PAYMENTS || {};
  var menuButton = document.querySelector(".menu-toggle");
  var nav = document.querySelector("#primary-nav");

  if (menuButton && nav) {
    menuButton.addEventListener("click", function () {
      var isOpen = nav.classList.toggle("is-open");
      menuButton.setAttribute("aria-expanded", String(isOpen));
      menuButton.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
    });
    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        nav.classList.remove("is-open");
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.setAttribute("aria-label", "Open navigation");
      });
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && nav.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.focus();
      }
    });
  }

  document.querySelectorAll("[data-year]").forEach(function (node) {
    node.textContent = String(new Date().getFullYear());
  });

  function readPendingOrder() {
    try {
      var value = sessionStorage.getItem("veroVinPendingOrder");
      return value ? JSON.parse(value) : null;
    } catch (_) {
      return null;
    }
  }

  function writePendingOrder(order) {
    try {
      sessionStorage.setItem("veroVinPendingOrder", JSON.stringify(order));
      return true;
    } catch (_) {
      return false;
    }
  }

  function createOrderReference() {
    var token = "";
    try {
      token = (window.crypto && window.crypto.randomUUID)
        ? window.crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()
        : "";
    } catch (_) {}
    if (!token) token = (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).toUpperCase();
    return "VV-" + token;
  }

  function isProviderPaymentLink(value, provider) {
    try {
      var parsed = new URL(value);
      if (parsed.protocol !== "https:") return false;
      var host = parsed.hostname.toLowerCase();
      if (provider === "stripe") {
        return host === "stripe.com" || host.endsWith(".stripe.com");
      }
      if (provider === "paypal") {
        return host === "paypal.com" || host.endsWith(".paypal.com") ||
          host === "paypal.me" || host.endsWith(".paypal.me");
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  var revealItems = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var revealObserver = new IntersectionObserver(function (entries, observer) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -30px 0px" });
    revealItems.forEach(function (item) { revealObserver.observe(item); });
  } else {
    revealItems.forEach(function (item) { item.classList.add("in-view"); });
  }

  document.querySelectorAll("form.js-web3form").forEach(function (form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;

      var submit = form.querySelector('button[type="submit"]');
      var status = form.querySelector(".form-status");
      var originalLabel = submit ? submit.innerHTML : "";
      var redirectToCheckout = false;
      var checkoutPath = form.getAttribute("data-next-url");

      var orderReferenceField = form.querySelector('[name="order_reference"]');
      if (orderReferenceField && !orderReferenceField.value) {
        orderReferenceField.value = createOrderReference();
      }
      var paymentStatusField = form.querySelector('[name="payment_status"]');
      if (paymentStatusField && !paymentStatusField.value) {
        paymentStatusField.value = "Pending payment — do not fulfil until verified in provider dashboard";
      }

      if (status) {
        status.className = "form-status is-visible";
        status.textContent = "Sending your vehicle report request securely…";
      }
      if (submit) {
        submit.disabled = true;
        submit.setAttribute("aria-busy", "true");
        submit.textContent = "Sending…";
      }

      try {
        var formData = new FormData(form);
        var payload = Object.fromEntries(formData.entries());
        var response = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(payload)
        });
        var result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || "The report request could not be sent.");
        }

        var order = {
          orderReference: String(payload.order_reference || createOrderReference()),
          vehicleType: String(payload.vehicle_type || ""),
          registrationOrVin: String(payload.registration_or_vin || ""),
          vehicle: String(payload.vehicle || ""),
          name: String(payload.name || payload["customer-name"] || ""),
          email: String(payload.email || ""),
          createdAt: new Date().toISOString()
        };

        if (checkoutPath) {
          var orderWasSaved = writePendingOrder(order);
          redirectToCheckout = orderWasSaved && (isProviderPaymentLink(paymentConfig.stripePaymentLink, "stripe") || isProviderPaymentLink(paymentConfig.paypalPaymentLink, "paypal"));
        }

        if (status) {
          status.className = "form-status is-visible is-success";
          status.textContent = redirectToCheckout
            ? "Request received. Opening secure checkout…"
            : (form.getAttribute("data-success-message") || "Thanks — your vehicle report request has been sent to Vero Vin.");
        }
        form.reset();

        if (redirectToCheckout) {
          window.setTimeout(function () {
            window.location.assign(checkoutPath);
          }, 850);
        }
      } catch (error) {
        if (status) {
          status.className = "form-status is-visible is-error";
          status.textContent = "Sorry, we couldn't send that just now. Please try again, or email verovinreports.organization@gmail.com.";
        }
      } finally {
        if (submit) {
          submit.disabled = false;
          submit.removeAttribute("aria-busy");
          submit.innerHTML = originalLabel;
        }
      }
    });
  });

  var checkoutPage = document.body.classList.contains("page-checkout");
  if (checkoutPage) {
    var order = readPendingOrder();
    var stripeButton = document.getElementById("stripe-pay-button");
    var paypalButton = document.getElementById("paypal-pay-button");
    var status = document.getElementById("checkout-status");
    var configNote = document.getElementById("checkout-config-note");
    var stripeUrl = String(paymentConfig.stripePaymentLink || "").trim();
    var paypalUrl = String(paymentConfig.paypalPaymentLink || "").trim();
    var stripeReady = isProviderPaymentLink(stripeUrl, "stripe");
    var paypalReady = isProviderPaymentLink(paypalUrl, "paypal");

    function setValue(id, value) {
      var node = document.getElementById(id);
      if (node) node.textContent = value || "Not supplied";
    }

    if (order) {
      setValue("checkout-order-ref", order.orderReference);
      setValue("checkout-vehicle-type", order.vehicleType);
      setValue("checkout-rego", order.registrationOrVin);
      setValue("checkout-vehicle", order.vehicle);
      setValue("checkout-email", order.email);
      setValue("payment-return-ref", order.orderReference);
    } else {
      if (status) {
        status.className = "checkout-status is-visible is-info";
        status.textContent = "No saved vehicle request was found in this browser session. Start from the home-page vehicle form so the checkout can be linked to the correct request.";
      }
      if (configNote) {
        configNote.innerHTML = '<strong>Start with your vehicle details.</strong> No report request is attached to this checkout. <a href="index.html">Return to the home page</a> and complete the vehicle form first.';
      }
    }

    if (stripeButton) {
      stripeButton.disabled = !(order && stripeReady);
      if (!stripeReady) {
        var stripeHint = stripeButton.querySelector(".pay-option-copy small");
        if (stripeHint) stripeHint.textContent = "Not active until the Vero Vin Stripe link is added";
      }
    }
    if (paypalButton) {
      paypalButton.disabled = !(order && paypalReady);
      if (!paypalReady) {
        var paypalHint = paypalButton.querySelector(".pay-option-copy small");
        if (paypalHint) paypalHint.textContent = "Not active until the Vero Vin PayPal link is added";
      }
    }

    if (order && (stripeReady || paypalReady) && configNote) {
      configNote.hidden = true;
    } else if (order && !stripeReady && !paypalReady && configNote) {
      configNote.hidden = false;
    }

    if (stripeButton) {
      stripeButton.addEventListener("click", function () {
        if (!order || !stripeReady) return;
        try {
          var target = new URL(stripeUrl);
          target.searchParams.set("client_reference_id", order.orderReference);
          window.location.assign(target.toString());
        } catch (_) {
          if (status) {
            status.className = "checkout-status is-visible is-error";
            status.textContent = "The Stripe checkout link is not valid yet. Please contact Vero Vin.";
          }
        }
      });
    }

    if (paypalButton) {
      paypalButton.addEventListener("click", function () {
        if (!order || !paypalReady) return;
        window.location.assign(paypalUrl);
      });
    }
  }

  var returnReference = document.getElementById("payment-return-ref");
  if (returnReference) {
    var returnOrder = readPendingOrder();
    if (returnOrder && returnOrder.orderReference) {
      returnReference.textContent = returnOrder.orderReference;
    }
  }
})();