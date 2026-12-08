(function () {
  "use strict";

  document.documentElement.classList.add("js");
  var paymentConfig = window.VERO_VIN_PAYMENTS || {};
  var WEB3FORMS_ENDPOINT = "https://api.web3forms.com/submit";
  var ACCESS_KEY = "bb15d753-8df5-476a-82b2-e40008a3857e";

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

  function clearOrder() {
    try { sessionStorage.removeItem("veroVinPendingOrder"); } catch (_) {}
  }

  function stripeLinkIsReady() {
    try {
      var url = new URL(String(paymentConfig.stripePaymentLink || "").trim());
      return url.protocol === "https:" &&
        (url.hostname === "stripe.com" || url.hostname.endsWith(".stripe.com"));
    } catch (_) { return false; }
  }

  function makeStripeUrl(order, promoCode) {
    var target = new URL(String(paymentConfig.stripePaymentLink));
    if (order && order.orderReference) target.searchParams.set("client_reference_id", order.orderReference);
    if (order && order.email) target.searchParams.set("prefilled_email", order.email);
    if (promoCode) target.searchParams.set("prefilled_promo_code", promoCode);
    return target.toString();
  }

  function setFormStatus(node, kind, message) {
    if (!node) return;
    node.className = "form-status is-visible" + (kind ? " is-" + kind : "");
    node.textContent = message;
  }

  function setCheckoutStatus(node, kind, message) {
    if (!node) return;
    node.className = "checkout-status is-visible is-" + kind;
    node.textContent = message;
  }

  function sendWeb3Forms(payload) {
    return fetch(WEB3FORMS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify(payload)
    }).then(function (response) {
      return response.json().then(function (result) {
        if (!response.ok || !result || result.success !== true) {
          var message = result && (result.message || (result.body && result.body.message));
          throw new Error(message || "Web3Forms did not accept this submission.");
        }
        return result;
      });
    });
  }

  function setButtonBusy(button, busy, label) {
    if (!button) return;
    button.disabled = !!busy;
    if (busy) {
      button.setAttribute("aria-busy", "true");
      if (label) button.textContent = label;
    } else {
      button.removeAttribute("aria-busy");
    }
  }

  function setText(id, value, fallback) {
    var node = document.getElementById(id);
    if (node) node.textContent = value || fallback || "Not supplied";
  }

  /* Mobile navigation */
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

  /* Mark the current navigation item for clearer orientation and keyboard users. */
  if (nav) {
    var currentFile = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
    nav.querySelectorAll('a[href]').forEach(function (link) {
      var destination = (link.getAttribute("href") || "").split("#")[0].split("?")[0].toLowerCase();
      if (destination && destination === currentFile) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  /* Current copyright year */
  document.querySelectorAll("[data-year]").forEach(function (node) {
    node.textContent = String(new Date().getFullYear());
  });

  /* Gentle scroll reveals; content stays visible when motion is reduced. */
  var revealItems = document.querySelectorAll(".reveal");
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if ("IntersectionObserver" in window && !reduceMotion) {
    var revealObserver = new IntersectionObserver(function (entries, observer) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -26px 0px" });
    revealItems.forEach(function (item) { revealObserver.observe(item); });
  } else {
    revealItems.forEach(function (item) { item.classList.add("in-view"); });
  }

  /* 1. Homepage request:
     send the enquiry email first, then carry the request into checkout. */
  var startForm = document.getElementById("vehicle-enquiry");
  if (startForm && startForm.classList.contains("js-checkout-start")) {
    startForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!startForm.reportValidity()) return;

      var button = startForm.querySelector('button[type="submit"]');
      var status = startForm.querySelector(".form-status");
      var originalLabel = button ? button.innerHTML : "";
      setButtonBusy(button, true, "Sending request…");
      setFormStatus(status, "", "Sending your vehicle report request securely…");

      var data = new FormData(startForm);
      var orderReference = createOrderReference();
      data.set("access_key", ACCESS_KEY);
      data.set("subject", "New Vero Vin vehicle report request — " + orderReference);
      data.set("from_name", "Vero Vin Website");
      data.set("order_reference", orderReference);
      data.set("payment_status", "Vehicle request received; payment pending. Do not fulfil until payment is verified.");
      var payload = Object.fromEntries(data.entries());

      var order = {
        orderReference: orderReference,
        vehicleType: String(payload.vehicle_type || ""),
        registrationOrVin: String(payload.registration_or_vin || "").trim(),
        vehicle: String(payload.vehicle || "").trim(),
        name: String(payload.name || "").trim(),
        email: String(payload.email || "").trim(),
        consent: payload.consent ? "Yes" : "No",
        amountAUD: "79.00",
        currency: "AUD",
        paymentStatus: "Pending payment",
        createdAt: new Date().toISOString()
      };

      var orderSaved = saveOrder(order);

      try {
        await sendWeb3Forms(payload);
        if (!orderSaved) {
          setButtonBusy(button, false);
          if (button) button.innerHTML = originalLabel;
          setFormStatus(status, "error", "Your request email was accepted, but this browser blocked checkout storage. Enable site storage before continuing to checkout.");
          return;
        }
        setFormStatus(status, "success", "Request email accepted. Opening your billing and checkout details…");
        setButtonBusy(button, true, "Opening checkout…");
        window.setTimeout(function () {
          window.location.assign(startForm.getAttribute("data-next-url") || "checkout.html");
        }, 450);
      } catch (_) {
        clearOrder();
        setButtonBusy(button, false);
        if (button) button.innerHTML = originalLabel;
        setFormStatus(status, "error", "We couldn't send the request email. No order was submitted. Please try again or email verovinreports.organization@gmail.com.");
      }
    });
  }

  /* 2. Contact form: send to Web3Forms and only show success when the API accepts it. */
  document.querySelectorAll("form.js-web3form").forEach(function (form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;

      var button = form.querySelector('button[type="submit"]');
      var status = form.querySelector(".form-status");
      var originalLabel = button ? button.innerHTML : "";
      setButtonBusy(button, true, "Sending…");
      setFormStatus(status, "", "Sending your message securely…");

      try {
        var payload = Object.fromEntries(new FormData(form).entries());
        payload.access_key = ACCESS_KEY;
        var result = await sendWeb3Forms(payload);
        setFormStatus(status, "success", form.getAttribute("data-success-message") || "Thanks — your message has been accepted by Web3Forms.");
        form.reset();
      } catch (_) {
        setFormStatus(status, "error", "We couldn't send your message. Please try again or email verovinreports.organization@gmail.com.");
      } finally {
        setButtonBusy(button, false);
        if (button) button.innerHTML = originalLabel;
      }
    });
  });

  /* 3. Checkout form:
     send the full billing/order email even before the merchant link is configured.
     If Stripe is not configured, never pretend that a payment was taken. */
  if (document.body.classList.contains("page-checkout")) {
    var order = readOrder();
    var stripeReady = stripeLinkIsReady();
    var cartAlert = document.getElementById("checkout-cart-alert");
    var expressButtons = Array.prototype.slice.call(document.querySelectorAll("[data-express-method]"));
    var expressStatus = document.getElementById("express-status");
    var checkoutStatus = document.getElementById("checkout-status");
    var configNote = document.getElementById("checkout-config-note");
    var billingForm = document.getElementById("checkout-billing-form");
    var placeOrderButton = document.getElementById("place-order-button");
    var orderRefField = document.getElementById("billing-order-reference");
    var initialConsent = document.getElementById("billing-initial-consent");
    var couponInput = document.getElementById("checkout-coupon-code");
    var amount = "79.00";

    if (order) {
      setText("checkout-order-ref", order.orderReference);
      if (orderRefField) orderRefField.value = order.orderReference;
      if (initialConsent) initialConsent.value = order.consent || "No";

      var nameParts = String(order.name || "").trim().split(/\s+/);
      var prefills = {
        "billing-first-name": nameParts[0] || "",
        "billing-last-name": nameParts.length > 1 ? nameParts.slice(1).join(" ") : "",
        "billing-email": order.email || "",
        "billing-vehicle-rego": order.registrationOrVin || "",
        "billing-vehicle-name": order.vehicle || "",
        "billing-vehicle-type": order.vehicleType || ""
      };
      Object.keys(prefills).forEach(function (id) {
        var field = document.getElementById(id);
        if (field && prefills[id]) field.value = prefills[id];
      });

      setText("order-vehicle-description", [
        order.vehicleType, order.vehicle,
        order.registrationOrVin ? "VIN/REGO " + order.registrationOrVin : ""
      ].filter(Boolean).join(" · "), "Vehicle details from your request");

      if (cartAlert) {
        cartAlert.classList.remove("is-warning");
        var alertHeading = cartAlert.querySelector("strong");
        var alertBody = cartAlert.querySelector("span:not(.checkout-alert-check)");
        if (alertHeading) alertHeading.textContent = "Your PPSR Certified History Check has been added to your order.";
        if (alertBody) alertBody.textContent = "Review the vehicle and billing details below before placing your order.";
      }
    } else if (cartAlert) {
      cartAlert.classList.add("is-warning");
      var emptyHeading = cartAlert.querySelector("strong");
      var emptyBody = cartAlert.querySelector("span:not(.checkout-alert-check)");
      if (emptyHeading) emptyHeading.textContent = "Start your vehicle history report order.";
      if (emptyBody) emptyBody.textContent = "No previous vehicle request was found. Enter the vehicle and billing details below to continue.";
    }

    if (configNote) {
      if (stripeReady) {
        configNote.hidden = true;
      } else {
        configNote.hidden = false;
        configNote.innerHTML = "<strong>Secure checkout is not active yet.</strong> Your order request can still be emailed to Vero Vin, but no payment will be taken until the real Stripe Payment Link is configured.";
      }
    }

    /* Express wallet shortcuts: send a request email before handing off to Stripe. */
    var expressRequestInFlight = false;
    expressButtons.forEach(function (button) {
      button.addEventListener("click", async function () {
        if (expressRequestInFlight) return;
        if (!stripeReady) {
          setCheckoutStatus(expressStatus, "error", "Secure wallet checkout is not active yet. No payment has been taken. Vero Vin's Stripe Payment Link must be configured first.");
          if (configNote) configNote.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
          return;
        }
        if (!order || !order.registrationOrVin || !order.email) {
          setCheckoutStatus(expressStatus, "error", "Start with the homepage vehicle form and enter the VIN/rego and email before using express checkout.");
          return;
        }

        expressRequestInFlight = true;
        setButtonBusy(button, true);
        setCheckoutStatus(expressStatus, "info", "Sending your report request and preparing secure checkout…");
        try {
          var expressPayload = {
            access_key: ACCESS_KEY,
            subject: "Vero Vin PPSR Certified History Check — " + order.orderReference,
            from_name: "Vero Vin Express Checkout",
            order_reference: order.orderReference,
            product: "Vero Vin PPSR Certified History Check",
            subtotal: amount + " AUD",
            currency: "AUD",
            registration_or_vin: order.registrationOrVin,
            vehicle_type: order.vehicleType,
            vehicle: order.vehicle,
            name: order.name,
            email: order.email,
            consent: order.consent || "No",
            payment_status: "Pending payment — verify with Stripe before fulfilment"
          };
          await sendWeb3Forms(expressPayload);
          window.location.assign(makeStripeUrl(order, couponInput ? couponInput.value.trim() : ""));
        } catch (_) {
          setCheckoutStatus(expressStatus, "error", "We couldn't prepare checkout. No payment was taken. Please retry or email verovinreports.organization@gmail.com.");
        } finally {
          expressRequestInFlight = false;
          setButtonBusy(button, false);
        }
      });
    });

    var couponButton = document.getElementById("apply-coupon-button");
    var couponMessage = document.getElementById("coupon-message");
    if (couponButton) {
      couponButton.addEventListener("click", function () {
        var code = couponInput ? couponInput.value.trim() : "";
        if (!code) {
          if (couponMessage) couponMessage.textContent = "Enter a coupon code first.";
          return;
        }
        if (couponMessage) couponMessage.textContent = "Code entered. Any discount is applied only if Stripe validates the code and displays the reduced total.";
        if (couponInput) couponInput.setAttribute("data-coupon-saved", "true");
      });
    }

    if (billingForm) {
      billingForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        if (!billingForm.reportValidity()) return;

        var originalLabel = placeOrderButton ? placeOrderButton.innerHTML : "";
        setButtonBusy(placeOrderButton, true, "Sending order details…");
        setCheckoutStatus(checkoutStatus, "info", "Sending your order details to Vero Vin…");

        try {
          var formData = new FormData(billingForm);
          var currentRef = order && order.orderReference ? order.orderReference : createOrderReference();
          var paymentStatus = stripeReady
            ? "Order received — payment pending with Stripe. Verify before fulfilment."
            : "Order details received — payment not taken because Stripe is not configured. Do not fulfil.";

          formData.set("access_key", ACCESS_KEY);
          formData.set("order_reference", currentRef);
          formData.set("product", "Vero Vin PPSR Certified History Check");
          formData.set("subtotal", amount + " AUD");
          formData.set("currency", "AUD");
          formData.set("payment_status", paymentStatus);
          formData.set("subject", "Vero Vin PPSR Certified History Check — " + currentRef);
          formData.set("from_name", "Vero Vin Checkout");

          var payload = Object.fromEntries(formData.entries());
          await sendWeb3Forms(payload);

          var finalOrder = {
            orderReference: currentRef,
            vehicleType: String(payload.vehicle_type || ""),
            registrationOrVin: String(payload.registration_or_vin || ""),
            vehicle: String(payload.vehicle_name || ""),
            name: [payload.billing_first_name, payload.billing_last_name].filter(Boolean).join(" "),
            email: String(payload.email || ""),
            consent: String(payload.consent_from_initial_request || "No"),
            amountAUD: amount,
            currency: "AUD",
            paymentStatus: stripeReady ? "Pending payment" : "Payment not configured — no payment taken",
            createdAt: (order && order.createdAt) || new Date().toISOString()
          };
          saveOrder(finalOrder);

          if (stripeReady) {
            setCheckoutStatus(checkoutStatus, "success", "Order details sent. Opening Stripe's secure checkout…");
            window.setTimeout(function () {
              try {
                window.location.assign(makeStripeUrl(finalOrder, couponInput ? couponInput.value.trim() : ""));
              } catch (_) {
                setButtonBusy(placeOrderButton, false);
                if (placeOrderButton) placeOrderButton.innerHTML = originalLabel;
                setCheckoutStatus(checkoutStatus, "error", "Stripe checkout could not be opened. No payment is confirmed; contact Vero Vin for help.");
              }
            }, 400);
          } else {
            setButtonBusy(placeOrderButton, false);
            if (placeOrderButton) placeOrderButton.innerHTML = originalLabel;
            setCheckoutStatus(checkoutStatus, "error", "Your order details were emailed to Vero Vin, but payment has NOT been taken. Secure checkout is not active yet.");
          }
        } catch (_) {
          setButtonBusy(placeOrderButton, false);
          if (placeOrderButton) placeOrderButton.innerHTML = originalLabel;
          setCheckoutStatus(checkoutStatus, "error", "We couldn't send your order details. No payment was taken. Please retry or email verovinreports.organization@gmail.com.");
        }
      });
    }
  }

  /* Return pages display a reference only; the payment provider dashboard remains the source of truth. */
  var returnReference = document.getElementById("payment-return-ref");
  if (returnReference) {
    var returnOrder = readOrder();
    if (returnOrder && returnOrder.orderReference) returnReference.textContent = returnOrder.orderReference;
  }
})();