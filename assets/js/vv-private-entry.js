(function () {
  "use strict";

  var REQUIRED_CLICKS = 14;
  var MAX_GAP_MS = 5000;
  var MAX_LONG_PAUSES = 2;
  var clickCount = 0;
  var lastClickAt = 0;
  var longPauseCount = 0;
  var lockedForThisPage = false;
  var gate = null;
  var trigger = null;

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function injectStyles() {
    if (document.getElementById("vv-private-entry-style")) return;
    var style = document.createElement("style");
    style.id = "vv-private-entry-style";
    style.textContent = [
      "#vv-private-entry-gate{position:fixed;inset:0;z-index:2147483000;overflow:auto;display:grid;place-items:center;padding:24px;background:radial-gradient(circle at 8% 4%,rgba(57,117,223,.22),transparent 30%),radial-gradient(circle at 96% 92%,rgba(29,86,169,.2),transparent 34%),linear-gradient(145deg,#071529,#0b2341 55%,#0a1930);color:#fff;font-family:'DM Sans',Arial,sans-serif}",
      "#vv-private-entry-gate[hidden]{display:none!important}",
      "#vv-private-entry-gate *{box-sizing:border-box}",
      ".vvpe-wrap{width:min(100%,850px);margin:auto;animation:vvpe-in .25s ease-out}",
      "@keyframes vvpe-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}",
      ".vvpe-top{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:clamp(34px,7vh,70px)}",
      ".vvpe-brand{display:flex;align-items:center;gap:12px;color:#fff;text-decoration:none}",
      ".vvpe-brand img{width:50px;height:50px;object-fit:contain;padding:4px;background:#fff;border-radius:14px}",
      ".vvpe-brand strong{display:block;font-size:11px;font-weight:900;letter-spacing:.17em}",
      ".vvpe-brand small{display:block;margin-top:5px;color:#90a6c5;font-size:9px;letter-spacing:.11em}",
      ".vvpe-close{display:grid;place-items:center;width:42px;height:42px;border:1px solid #ffffff26;border-radius:12px;background:#ffffff0a;color:#d9e5f5;font-size:23px;line-height:1}",
      ".vvpe-kicker{margin:0 0 13px;color:#80acfb;font-size:10px;font-weight:900;letter-spacing:.18em;text-transform:uppercase}",
      ".vvpe-title{margin:0;font-family:Manrope,'DM Sans',Arial,sans-serif;font-size:clamp(34px,6vw,54px);font-weight:800;line-height:1.08;letter-spacing:-.055em}",
      ".vvpe-copy{max-width:570px;margin:17px 0 30px;color:#afc0d7;font-size:13px;line-height:1.85}",
      ".vvpe-cards{display:grid;grid-template-columns:1fr 1fr;gap:14px}",
      ".vvpe-card{display:flex;align-items:center;gap:15px;min-width:0;padding:22px;border:1px solid #ffffff1b;border-radius:18px;background:linear-gradient(145deg,#ffffff10,#ffffff06);color:#fff;text-decoration:none;transition:transform .18s,border-color .18s,background .18s}",
      ".vvpe-card:hover{transform:translateY(-2px);border-color:#6e9de8;background:linear-gradient(145deg,#ffffff18,#ffffff09)}",
      ".vvpe-avatar{display:grid;place-items:center;flex:0 0 48px;width:48px;height:48px;border-radius:15px;background:linear-gradient(145deg,#eef5ff,#cddfff);color:#225eb6;font-size:17px;font-weight:900}",
      ".vvpe-card strong{display:block;font-family:Manrope,'DM Sans',Arial,sans-serif;font-size:15px}",
      ".vvpe-card small{display:block;margin-top:5px;color:#a7bbd5;font-size:10px;line-height:1.6}",
      ".vvpe-arrow{margin-left:auto;color:#8bb6ff;font-size:23px}",
      ".vvpe-foot{margin-top:28px;padding-top:16px;border-top:1px solid #ffffff18;color:#8097b7;font-size:9px;line-height:1.75}",
      "@media(max-width:520px){#vv-private-entry-gate{padding:20px}.vvpe-top{margin-bottom:38px}.vvpe-cards{grid-template-columns:1fr;gap:10px}.vvpe-card{padding:17px}.vvpe-title{font-size:37px}.vvpe-copy{font-size:12px;margin-bottom:24px}.vvpe-brand img{width:43px;height:43px;border-radius:12px}}",
      "@media(prefers-reduced-motion:reduce){.vvpe-wrap{animation:none}.vvpe-card{transition:none}}"
    ].join("\n");
    document.head.appendChild(style);
  }

  function closeGate() {
    if (!gate) return;
    gate.hidden = true;
    gate.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    clickCount = 0;
    lastClickAt = 0;
    longPauseCount = 0;
    if (trigger) trigger.focus();
  }

  function openGate() {
    injectStyles();
    if (!gate) {
      gate = document.createElement("div");
      gate.id = "vv-private-entry-gate";
      gate.hidden = true;
      gate.setAttribute("aria-hidden", "true");
      gate.innerHTML =
        '<section class="vvpe-wrap" role="dialog" aria-modal="true" aria-labelledby="vvpe-title" tabindex="-1">' +
          '<div class="vvpe-top">' +
            '<a class="vvpe-brand" href="index.html" aria-label="Vero Vin home"><img src="verovinlogo-clean.svg" alt=""><span><strong>VERO VIN</strong><small>PRIVATE TEAM ACCESS</small></span></a>' +
            '<button class="vvpe-close" type="button" aria-label="Close private team access">&times;</button>' +
          '</div>' +
          '<p class="vvpe-kicker">Private operations</p>' +
          '<h1 class="vvpe-title" id="vvpe-title">Choose your<br>team workspace.</h1>' +
          '<p class="vvpe-copy">Select your assigned employee workspace. Each person signs in with their own access code before customer records can be viewed.</p>' +
          '<div class="vvpe-cards">' +
            '<a class="vvpe-card" href="q7m4k9.html"><span class="vvpe-avatar">H</span><span><strong>Hammad</strong><small>Open your private workspace</small></span><span class="vvpe-arrow" aria-hidden="true">→</span></a>' +
            '<a class="vvpe-card" href="p3x8v2.html"><span class="vvpe-avatar">A</span><span><strong>Anas</strong><small>Open your private workspace</small></span><span class="vvpe-arrow" aria-hidden="true">→</span></a>' +
          '</div>' +
          '<p class="vvpe-foot">Access is verified through Supabase Authentication and the employee profile. The panel opens only after a successful sign-in.</p>' +
        '</section>';
      gate.querySelector(".vvpe-close").addEventListener("click", closeGate);
      gate.addEventListener("click", function (event) {
        if (event.target === gate) closeGate();
      });
      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && gate && !gate.hidden) closeGate();
      });
      document.body.appendChild(gate);
    }
    gate.hidden = false;
    gate.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    var dialog = gate.querySelector(".vvpe-wrap");
    if (dialog) dialog.focus();
  }

  function handleClick() {
    if (lockedForThisPage || (gate && !gate.hidden)) return;
    var now = Date.now();
    if (lastClickAt && now - lastClickAt > MAX_GAP_MS) {
      longPauseCount += 1;
      clickCount = 0;
      if (longPauseCount >= MAX_LONG_PAUSES) {
        lockedForThisPage = true;
        clickCount = 0;
        lastClickAt = 0;
        return;
      }
    }
    clickCount += 1;
    lastClickAt = now;
    if (clickCount >= REQUIRED_CLICKS) {
      clickCount = 0;
      lastClickAt = 0;
      openGate();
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

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", activate);
  else activate();
})();