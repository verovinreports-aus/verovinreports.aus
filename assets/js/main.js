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
    } catch (_) { return null; }
  }

  function writePendingOrder(order) {
    try {
      sessionStorage.setItem("veroVinPendingOrder", JSON.stringify(order));
      return true;
    } catch (_) { return false; }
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
      if (provider === "stripe") return host === "stripe.com" || host.endsWith(".stripe.com");
      if (provider === "paypal") {
        return host === "paypal.com" || host.endsWith(".paypal.com") ||
          host === "paypal.me" || host.endsWith(".paypal.me");
      }
      return false;
    } catch (_) { return false; }
  }

  function showStatus(node, kind, message) {
    if (!node) return;
    node.className = "checkout-status is-visible " + kind;
    node.textContent = message;
  }

  function setText(id, value, fallback) {
    var node = document.getElementById(id);
    if (node) node.textContent = value || fallback || "Not supplied";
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

  /* Home: save the report request locally and continue straight to checkout.
     The user enters billing details on checkout; nothing is emailed yet. */
  var startForm = document.getElementById("vehicle-enquiry");
  if (startForm && startForm.classList.contains("js-checkout-start")) {
    startForm.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!startForm.reportValidity()) return;
      var submit = startForm.querySelector('button[type="submit"]');
      var status = startForm.querySelector(".form-status");
      if (submit) {
        submit.disabled = true;
        submit.setAttribute("aria-busy", "true");
        submit.textContent = "Opening checkout…";
      }
      if (status) {
        status.className = "form-status is-visible";
        status.textContent = "Your vehicle details are saved for checkout. Opening billing details…";
      }

      var data = new FormData(startForm);
      var order = {
        orderReference: String(data.get("order_reference") || createOrderReference()),
        vehicleType: String(data.get("vehicle_type") || ""),
        registrationOrVin: String(data.get("registration_or_vin") || "").trim(),
        vehicle: String(data.get("vehicle") || "").trim(),
        name: String(data.get("name") || "").trim(),
        email: String(data.get("email") || "").trim(),
        consent: data.get("consent") ? "Yes" : "No",
        amountAUD: String(paymentConfig.amountAUD || "99.00"),
        currency: "AUD",
        paymentStatus: "Pending payment",
        createdAt: new Date().toISOString()
      };
      if (!writePendingOrder(order)) {
        if (submit) {
          submit.disabled = false;
          submit.removeAttribute("aria-busy");
          submit.textContent = "Continue to checkout";
        }
        if (status) {
          status.className = "form-status is-visible is-error";
          status.textContent = "Your browser blocked checkout storage. Please enable site storage and try again.";
        }
        return;
      }
      window.location.assign(startForm.getAttribute("data-next-url") || "checkout.html");
    });
  }

  /* General contact form continues to use Web3Forms. The report-request path
     intentionally waits until the user places the order from checkout. */
  document.querySelectorAll("form.js-web3form").forEach(function (form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      var submit = form.querySelector('button[type="submit"]');
      var status = form.querySelector(".form-status");
      var originalLabel = submit ? submit.innerHTML : "";
      if (status) {
        status.className = "form-status is-visible";
        status.textContent = "Sending your message securely…";
      }
      if (submit) {
        submit.disabled = true;
        submit.setAttribute("aria-busy", "true");
        submit.textContent = "Sending…";
      }
      try {
        var response = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(Object.fromEntries(new FormData(form).entries()))
        });
        var result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Could not send message");
        if (status) {
          status.className = "form-status is-visible is-success";
          status.textContent = form.getAttribute("data-success-message") || "Thanks — your message has been sent to Vero Vin.";
        }
        form.reset();
      } catch (_) {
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

  /* Checkout: prefill the order from the home-page form, collect billing data,
     email the order request, then send the customer to the real payment provider.
     Card number/CVC inputs are deliberately never collected on this website. */
  var checkoutPage = document.body.classList.contains("page-checkout");
  if (checkoutPage) {
    var order = readPendingOrder();
    var billingForm = document.getElementById("checkout-billing-form");
    var status = document.getElementById("checkout-status");
    var configNote = document.getElementById("checkout-config-note");
    var cartAlert = document.getElementById("checkout-cart-alert");
    var stripeUrl = String(paymentConfig.stripePaymentLink || "").trim();
    var paypalUrl = String(paymentConfig.paypalPaymentLink || "").trim();
    var stripeReady = isProviderPaymentLink(stripeUrl, "stripe");
    var paypalReady = isProviderPaymentLink(paypalUrl, "paypal");
    var applyCouponButton = document.getElementById("apply-coupon-button");
    var couponInput = document.getElementById("checkout-coupon-code");
    var couponMessage = document.getElementById("coupon-message");

    if (!order) {
      order = {
        orderReference: createOrderReference(),
        vehicleType: "Car / SUV",
        registrationOrVin: "",
        vehicle: "",
        name: "",
        email: "",
        consent: "No",
        amountAUD: String(paymentConfig.amountAUD || "99.00"),
        currency: "AUD",
        paymentStatus: "Pending payment",
        createdAt: new Date().toISOString()
      };
      writePendingOrder(order);
      if (cartAlert) {
        cartAlert.classList.add("is-warning");
        var alertStrong = cartAlert.querySelector("strong");
        var alertSpan = cartAlert.querySelector("span:not(.checkout-alert-check)");
        if (alertStrong) alertStrong.textContent = "Start your vehicle history report order.";
        if (alertSpan) alertSpan.textContent = "Enter the vehicle details below to finish setting up your report request.";
      }
    }

    setText("checkout-order-ref", order.orderReference, "Generated for this request");
    setText("payment-return-ref", order.orderReference, "Check your request confirmation");
    var hiddenRef = document.getElementById("billing-order-reference");
    if (hiddenRef) hiddenRef.value = order.orderReference;

    var nameParts = String(order.name || "").trim().split(/\s+/);
    var firstName = document.getElementById("billing-first-name");
    var lastName = document.getElementById("billing-last-name");
    var email = document.getElementById("billing-email");
    var rego = document.getElementById("billing-vehicle-rego");
    var vehicleName = document.getElementById("billing-vehicle-name");
    var vehicleType = document.getElementById("billing-vehicle-type");
    var initialConsent = document.getElementById("billing-initial-consent");
    if (firstName && nameParts[0] && nameParts[0] !== "Not") firstName.value = nameParts[0];
    if (lastName && nameParts.length > 1) lastName.value = nameParts.slice(1).join(" ");
    if (email && order.email) email.value = order.email;
    if (rego && order.registrationOrVin) rego.value = order.registrationOrVin;
    if (vehicleName && order.vehicle) vehicleName.value = order.vehicle;
    if (vehicleType && order.vehicleType) vehicleType.value = order.vehicleType;
    if (initialConsent) initialConsent.value = order.consent || "No";
    setText("order-vehicle-description",
      [order.vehicleType, order.vehicle, order.registrationOrVin ? "VIN/REGO " + order.registrationOrVin : ""].filter(Boolean).join(" · "),
      "For your selected vehicle");

    var stripeRadio = document.querySelector('input[name="payment_method"][value="stripe"]');
    var paypalRadio = document.querySelector('input[name="payment_method"][value="paypal"]');
    var stripeLabel = stripeRadio ? stripeRadio.closest(".checkout-payment-option") : null;
    var paypalLabel = paypalRadio ? paypalRadio.closest(".checkout-payment-option") : null;
    if (stripeLabel && !stripeReady) {
      stripeLabel.classList.add("is-unavailable");
      var stripeSmall = stripeLabel.querySelector("small");
      if (stripeSmall) stripeSmall.textContent = "Not active yet — Vero Vin's real Stripe payment link must be connected.";
    }
    if (paypalLabel && !paypalReady) {
      paypalLabel.classList.add("is-unavailable");
      var paypalSmall = paypalLabel.querySelector("small");
      if (paypalSmall) paypalSmall.textContent = "Optional additional method; requires Vero Vin's PayPal Business link.";
      if (paypalRadio) paypalRadio.disabled = true;
    }
    if (!stripeReady && stripeRadio) {
      stripeRadio.checked = false;
      if (paypalRadio && paypalReady) paypalRadio.checked = true;
    }
    if (configNote && (stripeReady || paypalReady)) configNote.hidden = true;

    if (applyCouponButton) {
      applyCouponButton.addEventListener("click", function () {
        var coupon = couponInput ? couponInput.value.trim() : "";
        if (!coupon) {
          if (couponMessage) couponMessage.textContent = "Enter a coupon code first. The secure provider will validate it when promotion codes are enabled.";
          return;
        }
        if (couponMessage) couponMessage.textContent = "Code saved for secure checkout. Any discount is only confirmed when the payment provider validates the code.";
        if (couponInput) couponInput.setAttribute("data-coupon-saved", "true");
      });
    }

    if (billingForm) {
      billingForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        if (!billingForm.reportValidity()) return;
        order = readPendingOrder() || order;

        var chosenMethod = (new FormData(billingForm)).get("payment_method") || "stripe";
        var providerReady = chosenMethod === "stripe" ? stripeReady : (chosenMethod === "paypal" && paypalReady);
        if (!providerReady) {
          showStatus(status, "is-error", "Secure payment is not activated yet. No billing details have been sent and no payment has been taken. Vero Vin needs to add its live payment-provider link first.");
          if (configNote) configNote.scrollIntoView({ behavior: "smooth", block: "nearest" });
          return;
        }

        var submit = document.getElementById("place-order-button");
        var originalHtml = submit ? submit.innerHTML : "";
        if (submit) {
          submit.disabled = true;
          submit.setAttribute("aria-busy", "true");
          submit.textContent = "Preparing secure checkout…";
        }
        showStatus(status, "is-info", "Submitting your order details securely…");

        try {
          var fd = new FormData(billingForm);
          fd.set("order_reference", order.orderReference);
          fd.set("product", paymentConfig.reportName || "Vero Vin Vehicle History Report");
          fd.set("subtotal", "99.00 AUD");
          fd.set("currency", "AUD");
          fd.set("payment_status", "Pending payment — verify in provider dashboard before fulfilment");
          fd.set("subject", "Vero Vin report order " + order.orderReference);
          var payload = Object.fromEntries(fd.entries());
          var response = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Accept": "application/json" },
            body: JSON.stringify(payload)
          });
          var result = await response.json();
          if (!response.ok || !result.success) throw new Error(result.message || "Could not submit order");

          var currentOrder = {
            orderReference: order.orderReference,
            vehicleType: String(payload.vehicle_type || order.vehicleType || ""),
            registrationOrVin: String(payload.registration_or_vin || ""),
            vehicle: String(payload.vehicle_name || ""),
            name: [payload.billing_first_name, payload.billing_last_name].filter(Boolean).join(" "),
            email: String(payload.email || ""),
            amountAUD: "99.00",
            currency: "AUD",
            paymentStatus: "Pending payment",
            createdAt: order.createdAt || new Date().toISOString()
          };
          writePendingOrder(currentOrder);

          var targetUrl = chosenMethod === "stripe" ? stripeUrl : paypalUrl;
          if (chosenMethod === "stripe") {
            var stripeTarget = new URL(targetUrl);
            stripeTarget.searchParams.set("client_reference_id", order.orderReference);
            if (payload.email) stripeTarget.searchParams.set("prefilled_email", String(payload.email));
            if (payload.coupon_code) stripeTarget.searchParams.set("prefilled_promo_code", String(payload.coupon_code).trim());
            targetUrl = stripeTarget.toString();
          }
          showStatus(status, "is-success", "Order details received. Opening the secure payment provider…");
          window.setTimeout(function () { window.location.assign(targetUrl); }, 750);
        } catch (_) {
          showStatus(status, "is-error", "We couldn't prepare checkout. No payment was taken. Please retry or contact verovinreports.organization@gmail.com.");
          if (submit) {
            submit.disabled = false;
            submit.removeAttribute("aria-busy");
            submit.innerHTML = originalHtml;
          }
        }
      });
    }
  }

  var returnReference = document.getElementById("payment-return-ref");
  if (returnReference) {
    var returnOrder = readPendingOrder();
    if (returnOrder && returnOrder.orderReference) returnReference.textContent = returnOrder.orderReference;
  }
})();