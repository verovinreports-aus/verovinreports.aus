(function () {
  "use strict";

  var STAFF = {
    Hammad: {
      salt: "91ae4e2540d54ac00324388679c59ae2",
      digest: "AyWnglK74gq7CJZQM4rqwnByLYg8HfITCdGYIUYi04k="
    },
    Anas: {
      salt: "6b6ea1171bb9e86233d406abf7932e95",
      digest: "N8AdKjyOR/YyVT0P/JeVA944dk8YVu3iv3ydst+ELBE="
    }
  };

  var requiredClicks = 14;
  var clicks = 0;
  var lockUntil = 0;
  var failedAttempts = 0;
  var selectedEmployee = "";
  var overlay = null;
  var triggerCard = null;

  var styleText = [
    ".vv-optimal-trigger{cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent}",
    ".vv-optimal-trigger:focus-visible{outline:3px solid #2d76e8;outline-offset:5px;border-radius:14px}",
    ".vv-optimal-overlay{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;padding:18px;background:rgba(3,13,27,.76);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}",
    ".vv-optimal-overlay[hidden]{display:none!important}",
    ".vv-optimal-dialog{position:relative;width:min(100%,520px);max-height:min(88vh,760px);overflow:auto;background:#fff;border:1px solid rgba(255,255,255,.6);border-radius:24px;box-shadow:0 32px 100px rgba(0,0,0,.35);padding:clamp(24px,5vw,38px);color:#132941;font-family:inherit;animation:vv-optimal-in .22s ease-out}",
    "@keyframes vv-optimal-in{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}",
    ".vv-optimal-close{position:absolute;top:17px;right:17px;width:38px;height:38px;border:1px solid #e2eaf2;border-radius:12px;background:#f7f9fc;color:#486178;font-size:24px;line-height:1;cursor:pointer}",
    ".vv-optimal-brand{display:flex;align-items:center;gap:10px;margin-bottom:24px;color:#61758a;font-size:10px;letter-spacing:.17em;font-weight:900;text-transform:uppercase}",
    ".vv-optimal-brand-mark{display:grid;place-items:center;width:35px;height:35px;border-radius:11px;background:linear-gradient(135deg,#0a2745,#246fdb);color:#fff;font-size:13px;font-weight:900;letter-spacing:0;box-shadow:0 8px 20px rgba(28,92,181,.2)}",
    ".vv-optimal-eyebrow{margin:0 0 9px;color:#2469c8;font-size:10px;font-weight:900;letter-spacing:.16em;text-transform:uppercase}",
    ".vv-optimal-dialog h2{margin:0 42px 10px 0;color:#10263d;font-size:clamp(24px,5vw,32px);line-height:1.15;letter-spacing:-.035em}",
    ".vv-optimal-copy{margin:0 0 23px;color:#64768a;font-size:13px;line-height:1.7}",
    ".vv-optimal-employees{display:grid;grid-template-columns:1fr 1fr;gap:12px}",
    ".vv-optimal-employee{display:flex;align-items:center;gap:12px;min-height:88px;padding:16px;border:1px solid #e2eaf2;border-radius:17px;background:linear-gradient(180deg,#fff,#f8fbff);text-align:left;cursor:pointer;color:#16304a;transition:border-color .18s,transform .18s,box-shadow .18s}",
    ".vv-optimal-employee:hover{transform:translateY(-2px);border-color:#91b7ec;box-shadow:0 12px 26px rgba(24,72,130,.09)}",
    ".vv-optimal-avatar{flex:0 0 42px;display:grid;place-items:center;width:42px;height:42px;border-radius:14px;background:#eaf2ff;color:#205eb4;font-size:14px;font-weight:900}",
    ".vv-optimal-employee strong{display:block;font-size:14px;margin-bottom:4px}.vv-optimal-employee small{display:block;color:#7a8b9d;font-size:10px}",
    ".vv-optimal-input-label{display:block;margin:0 0 8px;color:#344e66;font-size:11px;font-weight:800}",
    ".vv-optimal-code{display:block;width:100%;box-sizing:border-box;min-height:50px;padding:13px 14px;border:1px solid #dce5ef;border-radius:13px;background:#fbfdff;color:#10263d;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:15px;letter-spacing:.06em;outline:none}",
    ".vv-optimal-code:focus{border-color:#3678da;box-shadow:0 0 0 4px rgba(54,120,218,.12)}",
    ".vv-optimal-actions{display:flex;gap:10px;align-items:center;margin-top:16px}",
    ".vv-optimal-primary,.vv-optimal-secondary{min-height:46px;padding:12px 16px;border-radius:12px;font-family:inherit;font-size:12px;font-weight:900;cursor:pointer}",
    ".vv-optimal-primary{flex:1;border:1px solid #2168d5;background:linear-gradient(135deg,#2d7bf0,#1556c4);color:#fff;box-shadow:0 8px 18px rgba(33,104,213,.19)}",
    ".vv-optimal-primary:disabled{opacity:.6;cursor:wait}",
    ".vv-optimal-secondary{border:1px solid #dce5ef;background:#fff;color:#405a72}",
    ".vv-optimal-message{display:none;margin:14px 0 0;padding:11px 12px;border-radius:11px;background:#fff1f1;border:1px solid #ffd2d2;color:#9c3434;font-size:11px;line-height:1.6}",
    ".vv-optimal-message.is-visible{display:block}",
    ".vv-optimal-hint{margin:17px 0 0;color:#8492a1;font-size:10px;line-height:1.6}",
    ".vv-optimal-workspace-head{display:flex;gap:14px;align-items:center;margin-bottom:22px;padding:16px;border:1px solid #e2eaf2;border-radius:17px;background:linear-gradient(120deg,#f8fbff,#edf5ff)}",
    ".vv-optimal-workspace-head .vv-optimal-avatar{width:48px;height:48px;flex-basis:48px;font-size:16px}",
    ".vv-optimal-workspace-head strong{display:block;color:#16304a;font-size:15px;margin-bottom:5px}.vv-optimal-workspace-head small{color:#667e95;font-size:11px}",
    ".vv-optimal-status{margin-left:auto;align-self:flex-start;white-space:nowrap;padding:6px 8px;border-radius:999px;color:#18714e;background:#e5f7ed;font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:.06em}",
    ".vv-optimal-tools{display:grid;grid-template-columns:1fr;gap:10px}",
    ".vv-optimal-tool{padding:15px;border:1px solid #e5ebf2;border-radius:14px;background:#fff}",
    ".vv-optimal-tool strong{display:block;color:#203b55;font-size:12px;margin-bottom:5px}.vv-optimal-tool p{margin:0;color:#7a8998;font-size:11px;line-height:1.6}",
    ".vv-optimal-foot{margin-top:18px;padding-top:14px;border-top:1px solid #edf1f6;color:#8694a3;font-size:10px;line-height:1.6}",
    "@media(max-width:420px){.vv-optimal-employees{grid-template-columns:1fr}.vv-optimal-employee{min-height:72px}.vv-optimal-dialog{border-radius:20px;padding:24px 19px}.vv-optimal-status{font-size:8px}}",
    "@media(prefers-reduced-motion:reduce){.vv-optimal-dialog{animation:none}.vv-optimal-employee{transition:none}}"
  ].join("\n");

  function addStyles() {
    var style = document.createElement("style");
    style.id = "vv-optimal6u-style";
    style.textContent = styleText;
    document.head.appendChild(style);
  }

  function makeOverlay() {
    overlay = document.createElement("div");
    overlay.className = "vv-optimal-overlay";
    overlay.hidden = true;
    overlay.setAttribute("aria-hidden", "true");
    overlay.innerHTML = '<section class="vv-optimal-dialog" role="dialog" aria-modal="true" aria-labelledby="vv-optimal-title" tabindex="-1"><button type="button" class="vv-optimal-close" data-action="close" aria-label="Close employee panel">&times;</button><div id="vv-optimal-view"></div></section>';
    document.body.appendChild(overlay);

    overlay.addEventListener("click", function (event) {
      if (event.target === overlay) closePanel();
      var actionNode = event.target.closest("[data-action]");
      var employeeNode = event.target.closest("[data-employee]");
      if (actionNode) {
        var action = actionNode.getAttribute("data-action");
        if (action === "close") closePanel();
        if (action === "back") renderSelector();
        if (action === "logout") {
          selectedEmployee = "";
          failedAttempts = 0;
          renderSelector();
        }
      } else if (employeeNode) {
        selectedEmployee = employeeNode.getAttribute("data-employee") || "";
        renderCodeEntry();
      }
    });

    overlay.addEventListener("submit", function (event) {
      if (event.target && event.target.id === "vv-optimal-code-form") {
        event.preventDefault();
        verifyCode();
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && overlay && !overlay.hidden) closePanel();
      if (event.key === "Tab" && overlay && !overlay.hidden) keepFocusInside(event);
    });
  }

  function viewNode() {
    return overlay.querySelector("#vv-optimal-view");
  }

  function showPanel() {
    if (!overlay) makeOverlay();
    overlay.hidden = false;
    overlay.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    renderSelector();
    var dialog = overlay.querySelector(".vv-optimal-dialog");
    if (dialog) dialog.focus();
  }

  function closePanel() {
    if (!overlay) return;
    overlay.hidden = true;
    overlay.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    clicks = 0;
    if (triggerCard) triggerCard.focus();
  }

  function keepFocusInside(event) {
    var elements = Array.prototype.slice.call(overlay.querySelectorAll('button:not(:disabled),input:not(:disabled),[tabindex="0"]')).filter(function (el) {
      return el.offsetParent !== null;
    });
    if (!elements.length) return;
    var first = elements[0];
    var last = elements[elements.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function renderSelector() {
    viewNode().innerHTML = '<div class="vv-optimal-brand"><span class="vv-optimal-brand-mark">VV</span><span>VERO VIN / TEAM ACCESS</span></div><p class="vv-optimal-eyebrow">Employee sign-in</p><h2 id="vv-optimal-title">Choose your workspace.</h2><p class="vv-optimal-copy">Select your assigned profile to continue to the employee access check.</p><div class="vv-optimal-employees"><button class="vv-optimal-employee" type="button" data-employee="Hammad"><span class="vv-optimal-avatar">H</span><span><strong>Hammad</strong><small>Employee workspace</small></span></button><button class="vv-optimal-employee" type="button" data-employee="Anas"><span class="vv-optimal-avatar">A</span><span><strong>Anas</strong><small>Employee workspace</small></span></button></div><p class="vv-optimal-hint">This entry screen is not linked to customer or payment records.</p>';
  }

  function renderCodeEntry() {
    var initials = selectedEmployee.charAt(0).toUpperCase();
    viewNode().innerHTML = '<div class="vv-optimal-brand"><span class="vv-optimal-brand-mark">VV</span><span>VERO VIN / TEAM ACCESS</span></div><p class="vv-optimal-eyebrow">Identity check</p><h2 id="vv-optimal-title">' + selectedEmployee + ', enter your access code.</h2><p class="vv-optimal-copy">Use the private code assigned to your employee profile. Access attempts are limited on this browser.</p><form id="vv-optimal-code-form"><label class="vv-optimal-input-label" for="vv-optimal-code">Access code</label><input id="vv-optimal-code" class="vv-optimal-code" type="password" inputmode="text" autocomplete="current-password" autocapitalize="characters" spellcheck="false" maxlength="40" placeholder="Enter your access code" required><div class="vv-optimal-actions"><button type="button" class="vv-optimal-secondary" data-action="back">Back</button><button type="submit" class="vv-optimal-primary" id="vv-optimal-unlock">Unlock workspace</button></div><p class="vv-optimal-message" id="vv-optimal-error" role="alert"></p></form><p class="vv-optimal-hint">Keep your employee code private. Do not share it with customers or other team members.</p>';
    var input = viewNode().querySelector("#vv-optimal-code");
    if (input) input.focus();
  }

  function bytesToBase64(bytes) {
    var binary = "";
    for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  async function deriveDigest(code, saltHex) {
    var bytes = new Uint8Array(saltHex.match(/.{2}/g).map(function (pair) {
      return parseInt(pair, 16);
    }));
    var encoder = new TextEncoder();
    var material = await crypto.subtle.importKey("raw", encoder.encode(code), "PBKDF2", false, ["deriveBits"]);
    var bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: bytes, iterations: 150000, hash: "SHA-256" }, material, 256);
    return bytesToBase64(new Uint8Array(bits));
  }

  async function verifyCode() {
    var input = viewNode().querySelector("#vv-optimal-code");
    var button = viewNode().querySelector("#vv-optimal-unlock");
    var error = viewNode().querySelector("#vv-optimal-error");
    if (!input || !button || !error) return;

    var now = Date.now();
    if (now < lockUntil) {
      error.textContent = "Too many attempts. Please wait " + Math.ceil((lockUntil - now) / 1000) + " seconds before trying again.";
      error.classList.add("is-visible");
      return;
    }

    var entered = input.value.trim().toUpperCase();
    if (!entered) {
      error.textContent = "Enter your employee access code to continue.";
      error.classList.add("is-visible");
      input.focus();
      return;
    }

    button.disabled = true;
    button.textContent = "Checking code…";
    error.classList.remove("is-visible");

    try {
      var staff = STAFF[selectedEmployee];
      if (!staff || !window.crypto || !crypto.subtle) throw new Error("This browser cannot check the access code. Please open this page over HTTPS.");
      var digest = await deriveDigest(entered, staff.salt);
      var matches = digest === staff.digest;
      if (matches) {
        failedAttempts = 0;
        renderWorkspace();
      } else {
        failedAttempts += 1;
        if (failedAttempts >= 5) {
          lockUntil = Date.now() + 30000;
          failedAttempts = 0;
          error.textContent = "Access is temporarily paused after several unsuccessful attempts. Try again in 30 seconds.";
        } else {
          error.textContent = "That code wasn't recognised for this profile. Check the code and try again.";
        }
        error.classList.add("is-visible");
        input.value = "";
        input.focus();
        button.disabled = false;
        button.textContent = "Unlock workspace";
      }
    } catch (err) {
      error.textContent = err && err.message ? err.message : "We couldn't verify that code in this browser.";
      error.classList.add("is-visible");
      button.disabled = false;
      button.textContent = "Unlock workspace";
    }
  }

  function renderWorkspace() {
    var name = selectedEmployee;
    var initial = name.charAt(0).toUpperCase();
    viewNode().innerHTML = '<div class="vv-optimal-brand"><span class="vv-optimal-brand-mark">VV</span><span>VERO VIN / EMPLOYEE SPACE</span></div><p class="vv-optimal-eyebrow">Access granted</p><h2 id="vv-optimal-title">Welcome back, ' + name + '.</h2><p class="vv-optimal-copy">Your employee workspace is open. This entry currently provides a private landing page; live tasks, customer records and report operations have not been connected.</p><div class="vv-optimal-workspace-head"><span class="vv-optimal-avatar">' + initial + '</span><span><strong>' + name + '</strong><small>Vero Vin team member</small></span><span class="vv-optimal-status">Unlocked</span></div><div class="vv-optimal-tools"><div class="vv-optimal-tool"><strong>Work overview</strong><p>Your employee entry was verified in this browser. No work items are loaded here yet.</p></div><div class="vv-optimal-tool"><strong>Report requests</strong><p>Customer report data is not displayed in this panel.</p></div><div class="vv-optimal-tool"><strong>Team updates</strong><p>Team notices and task management can be connected when the staff workspace backend is configured.</p></div></div><div class="vv-optimal-actions"><button type="button" class="vv-optimal-primary" data-action="logout">Sign out</button><button type="button" class="vv-optimal-secondary" data-action="close">Close</button></div><p class="vv-optimal-foot">Access landing page only. Do not use this prototype to store confidential customer or payment information.</p>';
  }

  function activate() {
    var cards = Array.prototype.slice.call(document.querySelectorAll(".info-card"));
    triggerCard = cards.find(function (card) {
      var heading = card.querySelector("h3");
      return heading && heading.textContent.trim().toLowerCase() === "make your own call";
    });
    if (!triggerCard) return;

    triggerCard.classList.add("vv-optimal-trigger");
    triggerCard.setAttribute("tabindex", "0");
    triggerCard.setAttribute("role", "button");
    triggerCard.setAttribute("aria-label", "Make your own call");
    triggerCard.setAttribute("aria-keyshortcuts", "Enter Space");

    triggerCard.addEventListener("click", function (event) {
      if (overlay && !overlay.hidden) return;
      clicks += 1;
      if (clicks >= requiredClicks) {
        clicks = 0;
        showPanel();
      }
    });

    triggerCard.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        triggerCard.click();
      }
    });

    addStyles();
    makeOverlay();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", activate);
  } else {
    activate();
  }
})();