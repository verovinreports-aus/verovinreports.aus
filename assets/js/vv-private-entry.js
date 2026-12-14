(function () {
  "use strict";

  var REQUIRED_CLICKS = 14;
  var MAX_GAP_MS = 5000;
  var clickCount = 0;
  var lastClickAt = 0;
  var redirecting = false;
  var trigger = null;

  function handleClick() {
    if (redirecting) return;
    var now = Date.now();

    // A pause resets the sequence rather than permanently disabling access.
    if (lastClickAt && now - lastClickAt > MAX_GAP_MS) clickCount = 0;

    clickCount += 1;
    lastClickAt = now;

    if (clickCount >= REQUIRED_CLICKS) {
      redirecting = true;
      window.location.assign("x7m2v9.html");
    }
  }

  function activate() {
    var cards = Array.prototype.slice.call(document.querySelectorAll(".info-card"));
    trigger = cards.find(function (card) {
      var heading = card.querySelector("h3");
      return heading && heading.textContent.trim().toLowerCase() === "make your own call";
    });
    if (!trigger) return;

    trigger.addEventListener("click", handleClick);
    trigger.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handleClick();
      }
    });
    trigger.setAttribute("tabindex", "0");
    trigger.setAttribute("role", "button");
    trigger.setAttribute("aria-keyshortcuts", "Enter Space");
    trigger.setAttribute("aria-label", "Make your own call");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", activate);
  } else {
    activate();
  }
})();
