(function () {
  "use strict";

  var REQUIRED_CLICKS = 14;
  var PANEL_SELECTOR_URL = "x7m2v9.html";
  var trigger = document.querySelector("[data-panel-selector-trigger]");
  var clickCount = 0;
  var navigating = false;

  if (!trigger) return;

  // This trigger only opens the selector. Every panel still requires Supabase sign-in
  // and an active role-checked profile before any customer or financial records load.
  trigger.setAttribute("role", "button");
  trigger.setAttribute("tabindex", "0");
  trigger.setAttribute("aria-label", "Make your own call");
  trigger.setAttribute("aria-keyshortcuts", "Enter Space");

  function countTrigger() {
    if (navigating) return;
    clickCount += 1;
    if (clickCount >= REQUIRED_CLICKS) {
      navigating = true;
      window.location.assign(PANEL_SELECTOR_URL);
    }
  }

  trigger.addEventListener("click", countTrigger);
  trigger.addEventListener("keydown", function (event) {
    if (event.target !== trigger || event.repeat) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      countTrigger();
    }
  });
})();