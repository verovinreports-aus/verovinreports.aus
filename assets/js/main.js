(function () {
  "use strict";
  document.documentElement.classList.add("js");
  var paymentConfig = window.VERO_VIN_PAYMENTS || {};

  var menuButton = document.querySelector(".menu-toggle");
  var nav = document.querySelector("#primary-nav");
  if (menuButton && nav) {
    menuButton.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      menuButton.setAttribute("aria-expanded", String(open));
      menuButton.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    });
    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        nav.classList.remove("is-open");
        menuButton.setAttribute("aria-expanded", "false");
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

  function readOrder() {
    try {
      var raw = sessionStorage.getItem("veroVinPendingOrder");
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }
  function saveOrder(order) {
    try {
      sessionStorage.setItem("veroVinPendingOrder", JSON.stringify(order));
      return true;
    } catch (_) { return false; }
  }
  function createOrderReference() {
    var token = "";
    try {
      token = window.crypto && window.crypto.randomUUID
        ? window.crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()
        : "";
    } catch (_) {}
    if (!token) token = (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).toUpperCase();
    return "VV-" + token;
  }
  function stripeLinkIsReady() {
    try {
      var u = new URL(String(paymentConfig.stripePaymentLink || "").trim());
      return u.protocol === "https:" && (u.hostname === "stripe.com" || u.hostname.endsWith(".stripe.com"));
    } catch (_) { return false; }
  }
  function makeStripeUrl(order, promo) {
    var target = new URL(String(paymentConfig.stripePaymentLink));
    if (order && order.orderReference) target.searchParams.set("client_reference_id", order.orderReference);
    if (order && order.email) target.searchParams.set("prefilled_email", order.email);
    if (promo) target.searchParams.set("prefilled_promo_code", promo);
    return target.toString();
  }
  function setStatus(node, kind, message) {
    if (!node) return;
    node.className = "checkout-status is-visible " + kind;
    node.textContent = message;
  }
  function setValue(id, value, fallback) {
    var node = document.getElementById(id);
    if (node) node.textContent = value || fallback || "Not supplied";
  }
  function setDisabled(button, disabled) {
    if (!button) return;
    button.disabled = !!disabled;
    button.setAttribute("aria-disabled", String(!!disabled));
  }

  var revealItems = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var observer = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -30px 0px" });
    revealItems.forEach(function (item) { observer.observe(item); });
  } else {
    revealItems.forEach(function (item) { item.classList.add("in-view"); });
  }

  /* Home form: validate the initial request and carry it into checkout.
     Billing/order details are submitted from checkout after the customer reviews them. */
  var startForm = document.getElementById("vehicle-enquiry");
  if (startForm && startForm.classList.contains("js-checkout-start")) {
    startForm.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!startForm.reportValidity()) return;
      var button = startForm.querySelector('button[type="submit"]');
      var status = startForm.querySelector(".form-status");
      if (button) {
        button.disabled = true;
        button.setAttribute("aria-busy", "true");
        button.textContent = "Opening checkout…";
      }
      if (status) {
        status.className = "form-status is-visible";
        status.textContent = "Your vehicle details are saved. Opening billing details…";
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
        amountAUD: "79.00",
        currency: "AUD",
        paymentStatus: "Pending payment",
        createdAt: new Date().toISOString()
      };
      if (!saveOrder(order)) {
        if (button) {
          button.disabled = false;
          button.removeAttribute("aria-busy");
          button.textContent = "Continue to checkout";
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

  /* General contact form continues to use Web3Forms. */
  document.querySelectorAll("form.js-web3form").forEach(function (form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      var button = form.querySelector('button[type="submit"]');
      var status = form.querySelector(".form-status");
      var original = button ? button.innerHTML : "";
      if (status) {
        status.className = "form-status is-visible";
        status.textContent = "Sending your message securely…";
      }
      if (button) {
        button.disabled = true;
        button.setAttribute("aria-busy", "true");
        button.textContent = "Sending…";
      }
      try {
        var response = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(Object.fromEntries(new FormData(form).entries()))
        });
        var result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Unable to send");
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
        if (button) {
          button.disabled = false;
          button.removeAttribute("aria-busy");
          button.innerHTML = original;
        }
      }
    });
  });

  /* Checkout: populate the order, then expose secure Stripe shortcuts and card checkout. */
  if (document.body.classList.contains("page-checkout")) {
    var order = readOrder();
    var stripeReady = stripeLinkIsReady();
    var alert = document.getElementById("checkout-cart-alert");
    var expressButtons = Array.prototype.slice.call(document.querySelectorAll("[data-express-method]"));
    var expressStatus = document.getElementById("express-status");
    var checkoutStatus = document.getElementById("checkout-status");
    var configNote = document.getElementById("checkout-config-note");
    var billingForm = document.getElementById("checkout-billing-form");
    var placeOrder = document.getElementById("place-order-button");
    var orderRefField = document.getElementById("billing-order-reference");
    var initialConsent = document.getElementById("billing-initial-consent");
    var amount = "79.00";

    if (order) {
      setValue("checkout-order-ref", order.orderReference);
      setValue("payment-return-ref", order.orderReference);
      if (orderRefField) orderRefField.value = order.orderReference;
      if (initialConsent) initialConsent.value = order.consent || "No";
      var names = String(order.name || "").trim().split(/\s+/);
      var fields = {
        "billing-first-name": names[0] || "",
        "billing-last-name": names.length > 1 ? names.slice(1).join(" ") : "",
        "billing-email": order.email || "",
        "billing-vehicle-rego": order.registrationOrVin || "",
        "billing-vehicle-name": order.vehicle || "",
        "billing-vehicle-type": order.vehicleType || ""
      };
      Object.keys(fields).forEach(function (id) {
        var el = document.getElementById(id);
        if (el && fields[id]) el.value = fields[id];
      });
      setValue("order-vehicle-description", [
        order.vehicleType, order.vehicle,
        order.registrationOrVin ? "VIN/REGO " + order.registrationOrVin : ""
      ].filter(Boolean).join(" · "), "Vehicle details from your request");
      if (alert) {
        alert.classList.remove("is-warning");
        var strong = alert.querySelector("strong");
        var detail = alert.querySelector("span:not(.checkout-alert-check)");
        if (strong) strong.textContent = "Your PPSR Certified History Check has been added to your order.";
        if (detail) detail.textContent = "Check the vehicle and billing details below before placing your order.";
      }
    } else {
      if (alert) {
        alert.classList.add("is-warning");
        var alertStrong = alert.querySelector("strong");
        var alertDetail = alert.querySelector("span:not(.checkout-alert-check)");
        if (alertStrong) alertStrong.textContent = "Start your vehicle history report order.";
        if (alertDetail) alertDetail.textContent = "No previous vehicle request was found. Enter your vehicle and billing details below to continue.";
      }
      if (orderRefField) orderRefField.value = "";
    }

    var expressRequestInFlight = false;
    expressButtons.forEach(function (button) {
      button.addEventListener("click", async function () {
        if (expressRequestInFlight) return;
        if (!stripeReady) {
          setStatus(expressStatus, "is-error", "Express checkout is not active yet. Vero Vin's Stripe Payment Link must be connected before Google Pay, Apple Pay or Link can take payment.");
          if (configNote) configNote.scrollIntoView({ behavior: "smooth", block: "nearest" });
          return;
        }
        if (!order || !order.registrationOrVin || !order.email) {
          setStatus(expressStatus, "is-error", "For express checkout, start with the vehicle form on the home page and enter the VIN/rego plus email first.");
          return;
        }
        var promo = document.getElementById("checkout-coupon-code");
        var accessKeyField = document.querySelector('#checkout-billing-form [name="access_key"]');
        var expressPayload = {
          access_key: accessKeyField ? accessKeyField.value : "",
          subject: "Vero Vin PPSR Certified History Check " + order.orderReference + " — express checkout",
          from_name: "Vero Vin Express Checkout",
          order_reference: order.orderReference,
          product: "Vero Vin PPSR Certified History Check",
          subtotal: "79.00 AUD",
          currency: "AUD",
          registration_or_vin: order.registrationOrVin,
          vehicle_type: order.vehicleType,
          vehicle: order.vehicle,
          name: order.name,
          email: order.email,
          consent: order.consent || "No",
          payment_status: "Pending payment — verify in Stripe Dashboard before report fulfilment"
        };
        expressRequestInFlight = true;
        button.disabled = true;
        button.setAttribute("aria-busy", "true");
        setStatus(expressStatus, "is-info", "Saving the report request and opening Stripe's secure checkout…");
        try {
          var response = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Accept": "application/json" },
            body: JSON.stringify(expressPayload)
          });
          var result = await response.json();
          if (!response.ok || !result.success) throw new Error(result.message || "Could not send the report request");
          window.location.assign(makeStripeUrl(order, promo ? promo.value.trim() : ""));
        } catch (_) {
          setStatus(expressStatus, "is-error", "We couldn't prepare express checkout. No payment has been taken. Please try again or email verovinreports.organization@gmail.com.");
        } finally {
          expressRequestInFlight = false;
          button.disabled = false;
          button.removeAttribute("aria-busy");
        }
      });
    });

    var couponButton = document.getElementById("apply-coupon-button");
    var couponInput = document.getElementById("checkout-coupon-code");
    var couponMessage = document.getElementById("coupon-message");
    if (couponButton) {
      couponButton.addEventListener("click", function () {
        var code = couponInput ? couponInput.value.trim() : "";
        if (!code) {
          if (couponMessage) couponMessage.textContent = "Enter a coupon code first.";
          return;
        }
        if (couponMessage) couponMessage.textContent = "Code saved for secure checkout. Stripe will validate it only if promotion codes are enabled on Vero Vin's Payment Link.";
        if (couponInput) couponInput.setAttribute("data-coupon-saved", "true");
      });
    }

    if (!stripeReady && configNote) {
      configNote.hidden = false;
      configNote.innerHTML = "<strong>Secure checkout is not connected yet.</strong> The order form and A$79 total are ready, but the real Stripe Payment Link has not been added. No payment will be taken until the correct merchant link is configured.";
    } else if (stripeReady && configNote) {
      configNote.hidden = true;
    }

    if (billingForm) {
      billingForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        if (!billingForm.reportValidity()) return;

        if (!stripeReady) {
          setStatus(checkoutStatus, "is-error", "Checkout is not live yet. The Stripe Payment Link for the A$79.00 report must be configured first. No charge has been made and the order has not been sent.");
          if (configNote) configNote.scrollIntoView({ behavior: "smooth", block: "nearest" });
          return;
        }

        var button = placeOrder;
        var original = button ? button.innerHTML : "";
        if (button) {
          button.disabled = true;
          button.setAttribute("aria-busy", "true");
          button.textContent = "Preparing secure checkout…";
        }
        setStatus(checkoutStatus, "is-info", "Sending your report order details…");

        try {
          var fd = new FormData(billingForm);
          var ref = order && order.orderReference ? order.orderReference : createOrderReference();
          fd.set("order_reference", ref);
          fd.set("subtotal", amount + " AUD");
          fd.set("currency", "AUD");
          fd.set("product", "Vero Vin PPSR Certified History Check");
          fd.set("payment_status", "Pending payment — verify in Stripe Dashboard before report fulfilment");
          fd.set("subject", "Vero Vin PPSR Certified History Check " + ref);
          var payload = Object.fromEntries(fd.entries());
          var response = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Accept": "application/json" },
            body: JSON.stringify(payload)
          });
          var result = await response.json();
          if (!response.ok || !result.success) throw new Error(result.message || "Unable to send order");

          var finalOrder = {
            orderReference: ref,
            vehicleType: String(payload.vehicle_type || ""),
            registrationOrVin: String(payload.registration_or_vin || ""),
            vehicle: String(payload.vehicle_name || ""),
            name: [payload.billing_first_name, payload.billing_last_name].filter(Boolean).join(" "),
            email: String(payload.email || ""),
            consent: String(payload.consent_from_initial_request || "No"),
            amountAUD: amount,
            currency: "AUD",
            paymentStatus: "Pending payment",
            createdAt: (order && order.createdAt) || new Date().toISOString()
          };
          saveOrder(finalOrder);
          var promoField = document.getElementById("checkout-coupon-code");
          window.location.assign(makeStripeUrl(finalOrder, promoField ? promoField.value.trim() : ""));
        } catch (_) {
          setStatus(checkoutStatus, "is-error", "We could not submit your report order. No payment was taken. Please try again or email verovinreports.organization@gmail.com.");
          if (button) {
            button.disabled = false;
            button.removeAttribute("aria-busy");
            button.innerHTML = original;
          }
        }
      });
    }
  }

  var returnReference = document.getElementById("payment-return-ref");
  if (returnReference) {
    var returnOrder = readOrder();
    if (returnOrder && returnOrder.orderReference) returnReference.textContent = returnOrder.orderReference;
  }
})();