(function () {
  "use strict";

  document.documentElement.classList.add("js");
  var paymentConfig = window.VERO_VIN_PAYMENTS || {};
  var WEB3FORMS_ENDPOINT = "https://api.web3forms.com/submit";
  var ACCESS_KEY = "d540b232-9f0a-4c42-b350-1fbe228ea76a";

  var SUPABASE_URL = "https://nqhlvwjljcgazrygycfn.supabase.co";
  var SUPABASE_PUBLISHABLE_KEY = "sb_publishable_CuBGKPjxb8T2u2gh7NwB0g_wX5IzgQG";
  var ENTRY_DETAIL_FIELDS = [
    "name", "email", "phone", "registration_or_vin", "vehicle_type", "vehicle",
    "vehicle_name", "enquiry_type", "message", "order_notes", "billing_first_name",
    "billing_last_name", "company_name", "country", "street_address", "city", "state",
    "postcode", "consent", "terms_accepted", "consent_from_initial_request",
    "product", "subtotal", "currency", "payment_status", "order_reference"
  ];

  function recordCustomerEntry(payload, formType) {
    var data = payload || {};
    var fullName = String(data.name || [data.billing_first_name, data.billing_last_name].filter(Boolean).join(" ") || "").trim();
    var amountText = String(data.subtotal || data.amount_aud || "79").replace(",", "");
    var amountMatch = amountText.match(/\d+(?:\.\d+)?/);
    var amount = amountMatch ? Number(amountMatch[0]) : 79;
    var details = {};
    ENTRY_DETAIL_FIELDS.forEach(function (key) {
      if (data[key] !== undefined && data[key] !== null && String(data[key]).trim() !== "") {
        details[key] = String(data[key]).slice(0, key === "message" || key === "order_notes" ? 5000 : 2000);
      }
    });

    var row = {
      form_type: formType,
      order_reference: String(data.order_reference || "").trim() || null,
      customer_name: fullName.slice(0, 200),
      customer_email: String(data.email || "").trim().slice(0, 254),
      customer_phone: String(data.phone || "").trim().slice(0, 64) || null,
      registration_or_vin: String(data.registration_or_vin || "").trim().slice(0, 80) || null,
      vehicle_type: String(data.vehicle_type || "").trim().slice(0, 80) || null,
      vehicle_name: String(data.vehicle || data.vehicle_name || "").trim().slice(0, 160) || null,
      enquiry_type: String(data.enquiry_type || "").trim().slice(0, 120) || null,
      message: String(data.message || data.order_notes || "").trim().slice(0, 5000) || null,
      company_name: String(data.company_name || "").trim().slice(0, 200) || null,
      country: String(data.country || "").trim().slice(0, 100) || null,
      street_address: String(data.street_address || "").trim().slice(0, 250) || null,
      city: String(data.city || "").trim().slice(0, 120) || null,
      state: String(data.state || "").trim().slice(0, 120) || null,
      postcode: String(data.postcode || "").trim().slice(0, 24) || null,
      amount_aud: Number.isFinite(amount) && amount >= 0 ? amount : 79,
      currency: "AUD",
      payment_status: String(data.payment_status || "Pending payment confirmation").slice(0, 120),
      details: details
    };

    if (!row.customer_email) return Promise.reject(new Error("Customer email is required."));
    return fetch(SUPABASE_URL + "/rest/v1/vr_customer_entries", {
      method: "POST",
      headers: {
        "apikey": SUPABASE_PUBLISHABLE_KEY,
        "Authorization": "Bearer " + SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json",
        "Prefer": "return=minimal"
      },
      body: JSON.stringify(row)
    }).then(function (response) {
      if (!response.ok) {
        return response.text().then(function () {
          throw new Error("The customer entry could not be saved.");
        });
      }
      return true;
    });
  }

  function makeWhopUrl() {
    var destination = String(paymentConfig.whopCheckoutUrl || "https://whop.com/verovinreports/car-history-reports").trim();
    var target = new URL(destination);
    if (target.protocol !== "https:" || !(target.hostname === "whop.com" || target.hostname.endsWith(".whop.com"))) {
      throw new Error("The secure checkout destination is not configured correctly.");
    }
    return target.toString();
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
          throw new Error(message || "The submission was not accepted.");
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

      saveOrder(order); // Best effort: payment can continue even if this browser blocks session storage.

      try {
        await Promise.all([
          recordCustomerEntry(payload, "vehicle_request"),
          sendWeb3Forms(payload)
        ]);
        setFormStatus(status, "success", "Request received. Opening Whop so you can complete your A$79.00 payment…");
        setButtonBusy(button, true, "Opening secure payment…");
        window.setTimeout(function () {
          var nextUrl = startForm.getAttribute("data-next-url") || "request-received.html";
          var separator = nextUrl.indexOf("?") === -1 ? "?" : "&";
          window.location.assign(nextUrl + separator + "ref=" + encodeURIComponent(orderReference));
        }, 450);
      } catch (_) {
        clearOrder();
        setButtonBusy(button, false);
        if (button) button.innerHTML = originalLabel;
        setFormStatus(status, "error", "We couldn't submit your report request. Please try again or email verovinreports.organization@gmail.com.");
      }
    });
  }

  /* 2. Contact form: submit the message and show success only when accepted. */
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
        var contactReference = String(payload.order_reference || "").trim() || createOrderReference();
        payload.order_reference = contactReference;
        if (payload.subject) payload.subject = String(payload.subject) + " — " + contactReference;
        await Promise.all([
          recordCustomerEntry(payload, "contact"),
          sendWeb3Forms(payload)
        ]);
        setFormStatus(status, "success", form.getAttribute("data-success-message") || "Thanks — your message has been received.");
        var checkoutLink = document.createElement("a");
        checkoutLink.href = makeWhopUrl();
        checkoutLink.target = "_blank";
        checkoutLink.rel = "noopener noreferrer";
        checkoutLink.textContent = "Continue to vehicle report checkout — A$79.00";
        checkoutLink.style.display = "inline-block";
        checkoutLink.style.marginTop = "10px";
        checkoutLink.style.fontWeight = "700";
        checkoutLink.style.textDecoration = "underline";
        status.appendChild(document.createElement("br"));
        status.appendChild(checkoutLink);
        form.reset();
      } catch (_) {
        setFormStatus(status, "error", "We couldn't send your message. Please try again or email verovinreports.organization@gmail.com.");
      } finally {
        setButtonBusy(button, false);
        if (button) button.innerHTML = originalLabel;
      }
    });
  });

  /* 3. Checkout form: submit the full order request and route to secure payment when available. */
  if (document.body.classList.contains("page-checkout")) {
    var order = readOrder();
    var stripeReady = stripeLinkIsReady();
    var cartAlert = document.getElementById("checkout-cart-alert");
    var expressButtons = Array.prototype.slice.call(document.querySelectorAll("[data-express-method]"));
    var expressStatus = document.getElementById("express-status");
    var checkoutStatus = document.getElementById("checkout-status");
    var billingForm = document.getElementById("checkout-billing-form");
    var placeOrderButton = document.getElementById("place-order-button");
    var orderRefField = document.getElementById("billing-order-reference");
    var initialConsent = document.getElementById("billing-initial-consent");
    var couponInput = document.getElementById("checkout-coupon-code");
    var amount = "79.00";

    /* When a payment session is not available, label the action accurately as a request. */
    if (!stripeReady && placeOrderButton) {
      var placeOrderText = placeOrderButton.querySelector("span");
      if (placeOrderText) placeOrderText.textContent = "Submit report request";
    }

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
        if (alertHeading) alertHeading.textContent = "Your Vehicle History Report has been added to your order.";
        if (alertBody) alertBody.textContent = "Review the vehicle and billing details below before placing your order.";
      }
    } else if (cartAlert) {
      cartAlert.classList.add("is-warning");
      var emptyHeading = cartAlert.querySelector("strong");
      var emptyBody = cartAlert.querySelector("span:not(.checkout-alert-check)");
      if (emptyHeading) emptyHeading.textContent = "Start your vehicle history report order.";
      if (emptyBody) emptyBody.textContent = "No previous vehicle request was found. Enter the vehicle and billing details below to continue.";
    }

    /* Merchant setup notes are not shown in the customer-facing checkout. */

    /* Express wallet shortcuts: send the request before opening secure checkout. */
    var expressRequestInFlight = false;
    expressButtons.forEach(function (button) {
      button.addEventListener("click", async function () {
        if (expressRequestInFlight) return;
        if (!stripeReady) {
          setCheckoutStatus(expressStatus, "info", "Please complete the billing details below to continue with your report request.");
          if (billingForm) billingForm.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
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
            subject: "Vero Vin Vehicle History Report — " + order.orderReference,
            from_name: "Vero Vin Express Checkout",
            order_reference: order.orderReference,
            product: "Vero Vin Vehicle History Report",
            subtotal: amount + " AUD",
            currency: "AUD",
            registration_or_vin: order.registrationOrVin,
            vehicle_type: order.vehicleType,
            vehicle: order.vehicle,
            name: order.name,
            email: order.email,
            consent: order.consent || "No",
            payment_status: "Pending payment confirmation"
          };
          await Promise.all([
            recordCustomerEntry(expressPayload, "express_checkout"),
            sendWeb3Forms(expressPayload)
          ]);
          window.location.assign(makeStripeUrl(order, couponInput ? couponInput.value.trim() : ""));
        } catch (_) {
          setCheckoutStatus(expressStatus, "error", "We couldn't prepare your request. Please try again or email verovinreports.organization@gmail.com.");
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
        if (couponMessage) couponMessage.textContent = "Code entered. Any discount will be shown in the final total if the code is valid.";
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
            ? "Order received — awaiting payment confirmation."
            : "Report request received — payment status to be confirmed before fulfilment.";

          formData.set("access_key", ACCESS_KEY);
          formData.set("order_reference", currentRef);
          formData.set("product", "Vero Vin Vehicle History Report");
          formData.set("subtotal", amount + " AUD");
          formData.set("currency", "AUD");
          formData.set("payment_status", paymentStatus);
          formData.set("subject", "Vero Vin Vehicle History Report — " + currentRef);
          formData.set("from_name", "Vero Vin Checkout");

          var payload = Object.fromEntries(formData.entries());
          await Promise.all([
            recordCustomerEntry(payload, "checkout"),
            sendWeb3Forms(payload)
          ]);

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
            paymentStatus: "Pending payment confirmation — verify with checkout provider before fulfilment",
            createdAt: (order && order.createdAt) || new Date().toISOString()
          };
          saveOrder(finalOrder);

          setCheckoutStatus(checkoutStatus, "success", "Your details have been received. Opening secure checkout…");
          setButtonBusy(placeOrderButton, true, "Opening secure checkout…");
          window.setTimeout(function () {
            try {
              var destination = stripeReady
                ? makeStripeUrl(finalOrder, couponInput ? couponInput.value.trim() : "")
                : makeWhopUrl();
              window.location.assign(destination);
            } catch (_) {
              setButtonBusy(placeOrderButton, false);
              if (placeOrderButton) placeOrderButton.innerHTML = originalLabel;
              setCheckoutStatus(checkoutStatus, "error", "We could not open the secure checkout. Please try again or contact Vero Vin for help.");
            }
          }, 500);
        } catch (_) {
          setButtonBusy(placeOrderButton, false);
          if (placeOrderButton) placeOrderButton.innerHTML = originalLabel;
          setCheckoutStatus(checkoutStatus, "error", "We couldn't submit your order details. Please try again or email verovinreports.organization@gmail.com.");
        }
      });
    }
  }

  /* Request receipt: show confirmation, then automatically open the configured Whop checkout. */
  var requestReferenceNode = document.getElementById("request-order-ref");
  if (requestReferenceNode) {
    var urlParams = new URLSearchParams(window.location.search);
    var storedRequest = readOrder();
    var requestRef = urlParams.get("ref") || (storedRequest && storedRequest.orderReference) || "";
    requestReferenceNode.textContent = requestRef || "Recorded with your request";

    var whopDestination = String(paymentConfig.whopCheckoutUrl || "https://whop.com/verovinreports/car-history-reports").trim();
    try {
      var whopTarget = new URL(whopDestination);
      if (whopTarget.protocol !== "https:" || !(whopTarget.hostname === "whop.com" || whopTarget.hostname.endsWith(".whop.com"))) {
        throw new Error("Invalid Whop checkout URL");
      }
      var whopButton = document.getElementById("whop-pay-now");
      if (whopButton) whopButton.href = whopTarget.toString();

      var countdownNode = document.getElementById("whop-redirect-countdown");
      var secondsRemaining = 4;
      if (countdownNode) countdownNode.textContent = "Redirecting to Whop checkout in " + secondsRemaining + " seconds…";
      var countdownTimer = window.setInterval(function () {
        secondsRemaining -= 1;
        if (countdownNode) {
          countdownNode.textContent = secondsRemaining > 0
            ? "Redirecting to Whop checkout in " + secondsRemaining + " seconds…"
            : "Opening Whop checkout now…";
        }
        if (secondsRemaining <= 0) window.clearInterval(countdownTimer);
      }, 1000);
      window.setTimeout(function () {
        window.location.assign(whopTarget.toString());
      }, 4000);
    } catch (_) {
      var fallbackCountdown = document.getElementById("whop-redirect-countdown");
      if (fallbackCountdown) fallbackCountdown.textContent = "Use the button above to continue to payment.";
    }
  }

  /* Return pages display a reference only; the payment provider dashboard remains the source of truth. */
  var returnReference = document.getElementById("payment-return-ref");
  if (returnReference) {
    var returnOrder = readOrder();
    if (returnOrder && returnOrder.orderReference) returnReference.textContent = returnOrder.orderReference;
  }
})();