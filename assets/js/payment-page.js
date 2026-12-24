(function () {
  "use strict";

  var config = window.VERO_VIN_PAYMENTS || {};
  var params = new URLSearchParams(window.location.search);
  var storedOrder = null;

  try {
    var rawOrder = window.sessionStorage.getItem("veroVinPendingOrder");
    storedOrder = rawOrder ? JSON.parse(rawOrder) : null;
  } catch (_) {
    storedOrder = null;
  }

  var orderReference = String(params.get("ref") || (storedOrder && storedOrder.orderReference) || "").trim();
  var progressCard = document.getElementById("request-progress-card");
  var paymentPanel = document.getElementById("payment-checkout-panel");
  var errorPanel = document.getElementById("payment-error-panel");
  var orderRefNode = document.getElementById("payment-order-reference");
  var vehicleDescriptionNode = document.getElementById("payment-vehicle-description");

  if (!orderReference) {
    if (progressCard) progressCard.hidden = true;
    if (paymentPanel) paymentPanel.hidden = true;
    if (errorPanel) errorPanel.hidden = false;
    return;
  }

  if (orderRefNode) orderRefNode.textContent = orderReference;
  if (vehicleDescriptionNode && storedOrder) {
    var vehicleName = String(storedOrder.vehicle || storedOrder.vehicleName || "").trim();
    var registration = String(storedOrder.registrationOrVin || "").trim();
    var detail = [vehicleName, registration ? "VIN / REGO " + registration : ""].filter(Boolean).join(" · ");
    if (detail) vehicleDescriptionNode.textContent = detail;
  }

  var progressFill = document.getElementById("progress-fill");
  var progressPercent = document.getElementById("progress-percent");
  var progressTrack = document.getElementById("progress-track");
  var progressLabel = document.getElementById("progress-label");
  var progressMessage = document.getElementById("progress-message");
  var progressTitle = document.getElementById("progress-title");
  var progressStatus = document.getElementById("progress-status");
  var progressSteps = Array.prototype.slice.call(document.querySelectorAll("[data-progress-step]"));
  var duration = 10000;
  var startedAt = 0;
  var revealed = false;

  function updateProgressSteps(percent) {
    progressSteps.forEach(function (step) {
      var stepNumber = Number(step.getAttribute("data-progress-step"));
      var threshold = stepNumber === 0 ? 0 : (stepNumber === 1 ? 34 : 70);
      step.classList.toggle("is-active", percent >= threshold && percent < (stepNumber === 0 ? 34 : (stepNumber === 1 ? 70 : 100)));
      step.classList.toggle("is-done", percent >= (stepNumber === 0 ? 34 : (stepNumber === 1 ? 70 : 100)));
      var dot = step.querySelector(".progress-step-dot");
      if (dot) dot.textContent = percent >= (stepNumber === 0 ? 34 : (stepNumber === 1 ? 70 : 100)) ? "✓" : String(stepNumber + 1);
    });
  }

  function revealPayment() {
    if (revealed) return;
    revealed = true;
    if (progressFill) progressFill.style.width = "100%";
    if (progressPercent) progressPercent.textContent = "100%";
    if (progressTrack) progressTrack.setAttribute("aria-valuenow", "100");
    if (progressLabel) progressLabel.textContent = "Request preparation complete";
    if (progressMessage) progressMessage.textContent = "Your request is ready. Continue below to complete secure payment.";
    if (progressTitle) progressTitle.textContent = "Your request is ready";
    if (progressStatus) progressStatus.textContent = "Ready";
    updateProgressSteps(100);
    if (paymentPanel) {
      paymentPanel.hidden = false;
      paymentPanel.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    }
    mountWhopCheckout();
  }

  function showCheckoutFallback(message) {
    var fallback = document.getElementById("checkout-fallback");
    var messageNode = document.getElementById("checkout-fallback-message");
    var link = document.getElementById("checkout-fallback-link");
    if (messageNode && message) messageNode.textContent = message;
    if (link) link.href = String(config.whopEmbeddedCheckoutUrl || "https://whop.com/checkout/plan_7KaeNPLB9pOEy");
    if (fallback) fallback.hidden = false;
  }

  function mountWhopCheckout() {
    var planId = String(config.whopPlanId || "plan_7KaeNPLB9pOEy").trim();
    var target = document.getElementById("whop-checkout");
    if (!planId || !/^plan_[A-Za-z0-9]+$/.test(planId) || !target) {
      showCheckoutFallback("The checkout configuration needs to be checked. You can open Whop directly to continue.");
      return;
    }

    var loader = document.createElement("script");
    loader.src = "https://cdn.whop.com/elements/amber/elements.js";
    loader.async = true;
    loader.setAttribute("data-whop-elements", "");
    loader.onload = function () {
      try {
        if (typeof window.WhopElements !== "function") {
          showCheckoutFallback("The Whop checkout service could not start inside this page. Open the secure Whop checkout to continue.");
          return;
        }
        var baseUrl = new URL(".", window.location.href);
        var returnUrl = new URL("payment-success.html", baseUrl);
        returnUrl.searchParams.set("ref", orderReference);
        var handle = window.WhopElements().checkout.create({
          plan: planId,
          returnUrl: returnUrl.toString(),
          metadata: {
            order_reference: orderReference,
            source: "vero_vin_aus"
          }
        });
        handle.create("checkout", {
          buyerEmail: storedOrder && storedOrder.email ? String(storedOrder.email) : "",
          onError: function (error) {
            var message = error && error.message ? String(error.message) : "";
            showCheckoutFallback(message || "The embedded checkout reported a loading error. Use the secure checkout link below.");
          }
        }).mount(target);
      } catch (_) {
        showCheckoutFallback("The embedded checkout could not be initialised. Open the secure Whop checkout to continue.");
      }
    };
    loader.onerror = function () {
      showCheckoutFallback("The secure checkout script could not be loaded. Check your connection or open Whop directly.");
    };
    document.head.appendChild(loader);
  }

  function tick(now) {
    if (!startedAt) startedAt = now;
    var elapsed = Math.min(duration, now - startedAt);
    var percent = Math.min(100, Math.floor((elapsed / duration) * 100));
    if (progressFill) progressFill.style.width = percent + "%";
    if (progressPercent) progressPercent.textContent = percent + "%";
    if (progressTrack) progressTrack.setAttribute("aria-valuenow", String(percent));
    updateProgressSteps(percent);

    if (percent < 25) {
      if (progressLabel) progressLabel.textContent = "Checking submitted details";
      if (progressMessage) progressMessage.textContent = "Your request reference is being attached to the secure checkout.";
    } else if (percent < 60) {
      if (progressLabel) progressLabel.textContent = "Organising your request";
      if (progressMessage) progressMessage.textContent = "We’re preparing the next step for your vehicle report request.";
    } else if (percent < 100) {
      if (progressLabel) progressLabel.textContent = "Preparing secure payment";
      if (progressMessage) progressMessage.textContent = "The checkout will appear here as soon as this step is complete.";
    } else {
      revealPayment();
      return;
    }
    window.requestAnimationFrame(tick);
  }

  window.requestAnimationFrame(tick);
})();