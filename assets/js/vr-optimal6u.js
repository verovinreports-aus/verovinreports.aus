(function () {
  "use strict";

  var SUPABASE_URL = "https://nqhlvwjljcgazrygycfn.supabase.co";
  var SUPABASE_PUBLISHABLE_KEY = "sb_publishable_CuBGKPjxb8T2u2gh7NwB0g_wX5IzgQG";
  var EMPLOYEES = {
    Hammad: { email: "verovinhammad@gmail.com" },
    Anas: { email: "verovinanas@gmail.com" }
  };
  var REQUIRED_CLICKS = 14;
  var clickCount = 0;
  var failedAttempts = 0;
  var lockUntil = 0;
  var selectedEmployee = "";
  var overlay = null;
  var triggerCard = null;
  var supabaseClient = null;
  var busy = false;
  var ENTRY_PAGE_SIZE = 50;
  var entryOffset = 0;
  var entriesLoading = false;

  var styles = [
    ".vv-optimal-trigger{cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent}",
    ".vv-optimal-trigger:focus-visible{outline:3px solid #3a83f6;outline-offset:5px;border-radius:14px}",
    ".vv-optimal-overlay{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;padding:18px;background:rgba(3,12,25,.78);backdrop-filter:blur(15px);-webkit-backdrop-filter:blur(15px)}",
    ".vv-optimal-overlay[hidden]{display:none!important}",
    ".vv-optimal-dialog{position:relative;width:min(100%,560px);max-height:min(90vh,800px);overflow:auto;background:#fff;border:1px solid rgba(255,255,255,.72);border-radius:26px;box-shadow:0 34px 110px rgba(0,0,0,.4);padding:clamp(24px,5vw,40px);color:#142b43;font-family:inherit;animation:vv-optimal-in .24s ease-out}",
    "@keyframes vv-optimal-in{from{opacity:0;transform:translateY(12px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}",
    ".vv-optimal-close{position:absolute;top:17px;right:17px;width:38px;height:38px;border:1px solid #e3eaf3;border-radius:12px;background:#f7f9fc;color:#486178;font-size:24px;line-height:1;cursor:pointer}",
    ".vv-optimal-brand{display:flex;align-items:center;gap:11px;margin-bottom:26px;color:#71849a;font-size:10px;letter-spacing:.18em;font-weight:900;text-transform:uppercase}",
    ".vv-optimal-mark{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:linear-gradient(140deg,#071c33,#246ed7);color:#fff;font-size:13px;font-weight:950;letter-spacing:-.04em;box-shadow:0 9px 24px rgba(28,92,181,.22)}",
    ".vv-optimal-eyebrow{margin:0 0 9px;color:#246bc9;font-size:10px;font-weight:950;letter-spacing:.18em;text-transform:uppercase}",
    ".vv-optimal-dialog h2{margin:0 42px 10px 0;color:#10263d;font-size:clamp(25px,5vw,34px);line-height:1.12;letter-spacing:-.045em}",
    ".vv-optimal-copy{margin:0 0 24px;color:#687c90;font-size:13px;line-height:1.75}",
    ".vv-optimal-employees{display:grid;grid-template-columns:1fr 1fr;gap:12px}",
    ".vv-optimal-employee{display:flex;align-items:center;gap:12px;min-height:92px;padding:16px;border:1px solid #e2eaf3;border-radius:17px;background:linear-gradient(180deg,#fff,#f7faff);text-align:left;cursor:pointer;color:#16304a;transition:border-color .18s,transform .18s,box-shadow .18s}",
    ".vv-optimal-employee:hover{transform:translateY(-2px);border-color:#8fb7ef;box-shadow:0 12px 26px rgba(24,72,130,.1)}",
    ".vv-optimal-avatar{flex:0 0 44px;display:grid;place-items:center;width:44px;height:44px;border-radius:14px;background:linear-gradient(145deg,#edf4ff,#dceaff);color:#205eb4;font-size:15px;font-weight:950}",
    ".vv-optimal-employee strong{display:block;font-size:14px;margin-bottom:5px}.vv-optimal-employee small{display:block;color:#7a8b9d;font-size:10px}",
    ".vv-optimal-label{display:block;margin:0 0 8px;color:#344e66;font-size:11px;font-weight:850}",
    ".vv-optimal-input{display:block;width:100%;box-sizing:border-box;min-height:51px;padding:14px;border:1px solid #dce5ef;border-radius:13px;background:#fbfdff;color:#10263d;font-family:inherit;font-size:14px;outline:none;transition:border-color .15s,box-shadow .15s}",
    ".vv-optimal-input:focus{border-color:#3678da;box-shadow:0 0 0 4px rgba(54,120,218,.12)}",
    ".vv-optimal-field{margin-bottom:16px}",
    ".vv-optimal-actions{display:flex;gap:10px;align-items:center;margin-top:18px}",
    ".vv-optimal-primary,.vv-optimal-secondary{min-height:47px;padding:12px 16px;border-radius:12px;font-family:inherit;font-size:12px;font-weight:900;cursor:pointer}",
    ".vv-optimal-primary{flex:1;border:1px solid #2168d5;background:linear-gradient(135deg,#2d7bf0,#1556c4);color:#fff;box-shadow:0 8px 18px rgba(33,104,213,.19)}",
    ".vv-optimal-primary:disabled{opacity:.6;cursor:wait}",
    ".vv-optimal-secondary{border:1px solid #dce5ef;background:#fff;color:#405a72}",
    ".vv-optimal-message{display:none;margin:14px 0 0;padding:11px 12px;border-radius:11px;background:#fff1f1;border:1px solid #ffd2d2;color:#963333;font-size:11px;line-height:1.6}",
    ".vv-optimal-message.is-visible{display:block}",
    ".vv-optimal-hint{margin:17px 0 0;color:#8492a1;font-size:10px;line-height:1.65}",
    ".vv-optimal-workspace-head{display:flex;gap:14px;align-items:center;margin-bottom:22px;padding:17px;border:1px solid #dfeaf7;border-radius:18px;background:linear-gradient(125deg,#f8fbff,#edf5ff)}",
    ".vv-optimal-workspace-head .vv-optimal-avatar{width:50px;height:50px;flex-basis:50px;font-size:17px}",
    ".vv-optimal-workspace-head strong{display:block;color:#16304a;font-size:15px;margin-bottom:5px}.vv-optimal-workspace-head small{color:#667e95;font-size:11px}",
    ".vv-optimal-status{margin-left:auto;align-self:flex-start;white-space:nowrap;padding:7px 9px;border-radius:999px;color:#18714e;background:#e5f7ed;font-size:9px;font-weight:950;text-transform:uppercase;letter-spacing:.07em}",
    ".vv-optimal-tools{display:grid;grid-template-columns:1fr;gap:10px}",
    ".vv-optimal-tool{padding:16px;border:1px solid #e5ebf2;border-radius:15px;background:#fff}",
    ".vv-optimal-tool strong{display:block;color:#203b55;font-size:12px;margin-bottom:6px}.vv-optimal-tool p{margin:0;color:#7a8998;font-size:11px;line-height:1.7}",
    ".vv-optimal-entry-section{margin-top:20px;padding-top:18px;border-top:1px solid #edf1f6}",
    ".vv-optimal-entry-toolbar{display:flex;gap:12px;align-items:center;justify-content:space-between;margin-bottom:12px}",
    ".vv-optimal-entry-toolbar strong{display:block;color:#203b55;font-size:13px;margin-bottom:5px}.vv-optimal-entry-toolbar small{color:#7a8998;font-size:10px;line-height:1.5}",
    ".vv-optimal-entry-refresh{border:1px solid #dce5ef;background:#fff;color:#405a72;border-radius:10px;min-height:38px;padding:9px 12px;font:inherit;font-size:10px;font-weight:900;cursor:pointer;white-space:nowrap}",
    ".vv-optimal-entry-refresh:disabled,.vv-optimal-load-older:disabled{opacity:.55;cursor:wait}",
    ".vv-optimal-load-older{display:block;width:100%;margin-top:10px;border:1px solid #dce5ef;background:#f8fbff;color:#315a86;border-radius:10px;min-height:42px;padding:10px 12px;font:inherit;font-size:10px;font-weight:900;cursor:pointer}",
    ".vv-optimal-entry-status{margin:8px 0;color:#6d8093;font-size:10px;line-height:1.6}",
    ".vv-optimal-entry-list{display:grid;gap:10px;max-height:440px;overflow:auto;padding-right:2px}",
    ".vv-optimal-entry{padding:14px;border:1px solid #e3eaf2;border-radius:14px;background:linear-gradient(180deg,#fff,#fbfdff);overflow-wrap:anywhere}",
    ".vv-optimal-entry-top{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:9px}",
    ".vv-optimal-entry-type{display:inline-block;border-radius:999px;background:#edf4ff;color:#245ea8;padding:5px 8px;font-size:9px;font-weight:950;letter-spacing:.04em;text-transform:uppercase}",
    ".vv-optimal-entry-date{color:#8492a1;font-size:9px;line-height:1.4;text-align:right}",
    ".vv-optimal-entry h3{margin:0 0 5px;color:#18334e;font-size:13px;line-height:1.45}",
    ".vv-optimal-entry-ref{margin:0 0 10px;color:#647c94;font-size:10px;font-weight:800}",
    ".vv-optimal-entry-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}",
    ".vv-optimal-entry-field{padding:8px;border-radius:9px;background:#f3f7fb;min-width:0}",
    ".vv-optimal-entry-field span{display:block;color:#7a8998;font-size:9px;margin-bottom:4px}",
    ".vv-optimal-entry-field strong{display:block;color:#304a63;font-size:10px;line-height:1.5;overflow-wrap:anywhere}",
    ".vv-optimal-entry-note{margin-top:10px;padding-top:10px;border-top:1px solid #e9eef4;color:#536b82;font-size:10px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere}",
    ".vv-optimal-entry-details{margin-top:10px;color:#536b82;font-size:10px}",
    ".vv-optimal-entry-details summary{cursor:pointer;font-weight:850;padding:5px 0}",
    ".vv-optimal-entry-details dl{display:grid;grid-template-columns:1fr;gap:7px;margin:8px 0 0}",
    ".vv-optimal-entry-details dt{color:#7a8998;font-size:9px;margin-bottom:2px}",
    ".vv-optimal-entry-details dd{margin:0;color:#304a63;font-size:10px;line-height:1.5;overflow-wrap:anywhere;white-space:pre-wrap}",
    "@media(max-width:420px){.vv-optimal-entry-grid{grid-template-columns:1fr}.vv-optimal-entry-toolbar{align-items:flex-start}}",
    ".vv-optimal-foot{margin-top:18px;padding-top:14px;border-top:1px solid #edf1f6;color:#8694a3;font-size:10px;line-height:1.6}",
    "@media(max-width:420px){.vv-optimal-employees{grid-template-columns:1fr}.vv-optimal-employee{min-height:74px}.vv-optimal-dialog{border-radius:20px;padding:24px 19px}.vv-optimal-status{font-size:8px}}",
    "@media(prefers-reduced-motion:reduce){.vv-optimal-dialog{animation:none}.vv-optimal-employee{transition:none}}"
  ].join("\n");

  function addStyles() {
    if (document.getElementById("vv-optimal6u-style")) return;
    var style = document.createElement("style");
    style.id = "vv-optimal6u-style";
    style.textContent = styles;
    document.head.appendChild(style);
  }

  function loadSupabase() {
    if (supabaseClient) return Promise.resolve(supabaseClient);
    if (window.supabase && window.supabase.createClient) {
      supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      return Promise.resolve(supabaseClient);
    }
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[data-vv-supabase-sdk]');
      var script = existing || document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.async = true;
      script.setAttribute("data-vv-supabase-sdk", "true");
      script.onload = function () {
        if (!window.supabase || !window.supabase.createClient) {
          reject(new Error("The secure sign-in service could not be loaded. Please refresh and try again."));
          return;
        }
        supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
        resolve(supabaseClient);
      };
      script.onerror = function () {
        reject(new Error("Could not connect to the secure sign-in service. Check your connection and try again."));
      };
      if (!existing) document.head.appendChild(script);
    });
  }

  function makeOverlay() {
    overlay = document.createElement("div");
    overlay.className = "vv-optimal-overlay";
    overlay.hidden = true;
    overlay.setAttribute("aria-hidden", "true");
    overlay.innerHTML = '<section class="vv-optimal-dialog" role="dialog" aria-modal="true" aria-labelledby="vv-optimal-title" tabindex="-1"><button type="button" class="vv-optimal-close" data-action="close" aria-label="Close employee panel">&times;</button><div id="vv-optimal-view"></div></section>';
    document.body.appendChild(overlay);

    overlay.addEventListener("click", function (event) {
      var actionNode = event.target.closest("[data-action]");
      var employeeNode = event.target.closest("[data-employee]");
      if (event.target === overlay) closePanel();
      if (actionNode) {
        var action = actionNode.getAttribute("data-action");
        if (action === "close") closePanel();
        if (action === "back") renderSelector();
        if (action === "logout") signOut();
        if (action === "refresh-entries") refreshCustomerEntries();
        if (action === "load-older-entries") refreshCustomerEntries(true);
      } else if (employeeNode) {
        selectedEmployee = employeeNode.getAttribute("data-employee") || "";
        renderLogin();
      }
    });

    overlay.addEventListener("submit", function (event) {
      if (event.target && event.target.id === "vv-optimal-login-form") {
        event.preventDefault();
        signIn();
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && overlay && !overlay.hidden) closePanel();
      if (event.key === "Tab" && overlay && !overlay.hidden) keepFocusInside(event);
    });
  }

  function viewNode() { return overlay.querySelector("#vv-optimal-view"); }

  function showPanel() {
    if (!overlay) makeOverlay();
    overlay.hidden = false;
    overlay.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    renderLoading("Verifying your employee session…");
    overlay.querySelector(".vv-optimal-dialog").focus();
    loadSupabase().then(async function (client) {
      var result = await client.auth.getSession();
      var session = result.data && result.data.session;
      if (session) {
        var profile = await fetchProfile(session.user.id);
        if (profile && profile.is_active) {
          selectedEmployee = profile.display_name;
          await renderWorkspace(profile);
          return;
        }
        await client.auth.signOut();
      }
      renderSelector();
    }).catch(function (error) {
      renderServiceError(error.message || "Secure sign-in is unavailable right now.");
    });
  }

  function closePanel() {
    if (!overlay) return;
    overlay.hidden = true;
    overlay.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    clickCount = 0;
    if (triggerCard) triggerCard.focus();
  }

  function keepFocusInside(event) {
    var elements = Array.prototype.slice.call(overlay.querySelectorAll('button:not(:disabled),input:not(:disabled),[tabindex="0"]')).filter(function (el) {
      return el.offsetParent !== null;
    });
    if (!elements.length) return;
    if (event.shiftKey && document.activeElement === elements[0]) {
      event.preventDefault(); elements[elements.length - 1].focus();
    } else if (!event.shiftKey && document.activeElement === elements[elements.length - 1]) {
      event.preventDefault(); elements[0].focus();
    }
  }

  function renderBrand() {
    return '<div class="vv-optimal-brand"><span class="vv-optimal-mark">VV</span><span>VERO VIN / PRIVATE TEAM</span></div>';
  }

  function renderLoading(message) {
    if (!viewNode()) return;
    viewNode().innerHTML = renderBrand() + '<p class="vv-optimal-eyebrow">Secure workspace</p><h2 id="vv-optimal-title">One moment.</h2><p class="vv-optimal-copy">' + escapeHtml(message) + '</p>';
  }

  function renderSelector() {
    viewNode().innerHTML = renderBrand() + '<p class="vv-optimal-eyebrow">Employee sign-in</p><h2 id="vv-optimal-title">Welcome to your workspace.</h2><p class="vv-optimal-copy">Choose your assigned employee profile. Supabase will verify your access code and workspace access.</p><div class="vv-optimal-employees"><button class="vv-optimal-employee" type="button" data-employee="Hammad"><span class="vv-optimal-avatar">H</span><span><strong>Hammad</strong><small>Private employee access</small></span></button><button class="vv-optimal-employee" type="button" data-employee="Anas"><span class="vv-optimal-avatar">A</span><span><strong>Anas</strong><small>Private employee access</small></span></button></div><p class="vv-optimal-hint">Your access code is sent directly to Supabase Auth and is never saved in the website source.</p>';
  }

  function renderLogin(message) {
    var person = EMPLOYEES[selectedEmployee];
    if (!person) { renderSelector(); return; }
    viewNode().innerHTML = renderBrand() + '<p class="vv-optimal-eyebrow">Identity verification</p><h2 id="vv-optimal-title">Good to see you, ' + escapeHtml(selectedEmployee) + '.</h2><p class="vv-optimal-copy">Enter the access code for your own Vero Vin employee account.</p><form id="vv-optimal-login-form"><div class="vv-optimal-field"><label class="vv-optimal-label" for="vv-optimal-password">Access code</label><input id="vv-optimal-password" class="vv-optimal-input" type="password" autocomplete="current-password" maxlength="128" placeholder="Enter your access code" required></div><div class="vv-optimal-actions"><button type="button" class="vv-optimal-secondary" data-action="back">Back</button><button type="submit" class="vv-optimal-primary" id="vv-optimal-signin">Sign in securely</button></div><p class="vv-optimal-message' + (message ? ' is-visible' : '') + '" id="vv-optimal-error" role="alert">' + (message ? escapeHtml(message) : '') + '</p></form><p class="vv-optimal-hint">Protected by Supabase Authentication and your employee-specific profile permissions.</p>';
    var input = viewNode().querySelector("#vv-optimal-password");
    if (input) input.focus();
  }

  async function fetchProfile(userId) {
    var client = await loadSupabase();
    var result = await client.from("vr_staff_profiles")
      .select("user_id,display_name,role,is_active")
      .eq("user_id", userId)
      .maybeSingle();
    if (result.error) throw result.error;
    return result.data;
  }

  async function signIn() {
    if (busy) return;
    var person = EMPLOYEES[selectedEmployee];
    var passwordInput = viewNode().querySelector("#vv-optimal-password");
    var button = viewNode().querySelector("#vv-optimal-signin");
    var error = viewNode().querySelector("#vv-optimal-error");
    if (!person || !passwordInput || !button || !error) return;

    var now = Date.now();
    if (now < lockUntil) {
      renderLogin("Too many attempts in this browser. Please wait " + Math.ceil((lockUntil - now) / 1000) + " seconds.");
      return;
    }
    var password = passwordInput.value;
    if (!password) { renderLogin("Enter your access code to continue."); return; }

    busy = true;
    button.disabled = true;
    button.textContent = "Verifying…";
    error.classList.remove("is-visible");

    try {
      var client = await loadSupabase();
      var authResult = await client.auth.signInWithPassword({ email: person.email, password: password });
      password = "";
      passwordInput.value = "";
      if (authResult.error || !authResult.data || !authResult.data.user) {
        failedAttempts += 1;
        if (failedAttempts >= 5) {
          lockUntil = Date.now() + 60000;
          failedAttempts = 0;
          renderLogin("Several sign-in attempts failed. Please wait one minute and try again.");
        } else {
          renderLogin("Sign-in was not accepted. Check your access code and try again.");
        }
        return;
      }

      var profile = await fetchProfile(authResult.data.user.id);
      if (!profile || !profile.is_active || profile.display_name !== selectedEmployee || profile.role !== "employee") {
        await client.auth.signOut();
        renderLogin("This account is not authorised for the selected employee workspace. Contact your administrator.");
        return;
      }

      failedAttempts = 0;
      await renderWorkspace(profile);
    } catch (_) {
      renderLogin("We couldn't verify your account right now. Please try again shortly.");
    } finally {
      busy = false;
    }
  }

  async function signOut() {
    if (busy) return;
    busy = true;
    renderLoading("Signing you out securely…");
    try {
      var client = await loadSupabase();
      await client.auth.signOut();
      selectedEmployee = "";
      renderSelector();
    } catch (_) {
      renderServiceError("Sign-out could not be confirmed. Please refresh the page and try again.");
    } finally {
      busy = false;
    }
  }

  async function fetchCustomerEntries(offset) {
    var client = await loadSupabase();
    var start = Math.max(0, Number(offset) || 0);
    var result = await client.from("vr_customer_entries")
      .select("id,created_at,form_type,order_reference,customer_name,customer_email,customer_phone,registration_or_vin,vehicle_type,vehicle_name,enquiry_type,message,company_name,country,street_address,city,state,postcode,amount_aud,currency,payment_status,details")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + ENTRY_PAGE_SIZE - 1);
    if (result.error) throw result.error;
    return result.data || [];
  }

  function entryTypeLabel(type) {
    var labels = {
      vehicle_request: "Vehicle report request",
      contact: "Contact enquiry",
      checkout: "Checkout details",
      express_checkout: "Express checkout"
    };
    return labels[type] || "Customer form";
  }

  function formatEntryDate(value) {
    try {
      return new Date(value).toLocaleString("en-AU", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      });
    } catch (_) {
      return String(value || "Date unavailable");
    }
  }

  function renderEntryField(label, value) {
    if (value === undefined || value === null || String(value).trim() === "") return "";
    return '<div class="vv-optimal-entry-field"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(value) + '</strong></div>';
  }

  function renderEntryCard(entry) {
    var details = entry.details && typeof entry.details === "object" ? entry.details : {};
    var name = entry.customer_name || details.name || [details.billing_first_name, details.billing_last_name].filter(Boolean).join(" ") || "Customer";
    var reference = entry.order_reference || details.order_reference || "Reference not available";
    var address = [entry.street_address, entry.city, entry.state, entry.postcode, entry.country].filter(Boolean).join(", ");
    var fields = [
      renderEntryField("Email", entry.customer_email),
      renderEntryField("Phone", entry.customer_phone),
      renderEntryField("Vehicle", [entry.vehicle_type, entry.vehicle_name].filter(Boolean).join(" · ")),
      renderEntryField("VIN / Registration", entry.registration_or_vin),
      renderEntryField("Enquiry type", entry.enquiry_type),
      renderEntryField("Company", entry.company_name),
      renderEntryField("Address", address)
    ].filter(Boolean).join("");
    var omitted = {
      name: true, email: true, phone: true, registration_or_vin: true,
      vehicle_type: true, vehicle: true, vehicle_name: true, enquiry_type: true,
      message: true, order_notes: true, billing_first_name: true, billing_last_name: true,
      company_name: true, country: true, street_address: true, city: true, state: true,
      postcode: true, payment_status: true, order_reference: true, subtotal: true, currency: true
    };
    var extraDetails = Object.keys(details).filter(function (key) {
      return !omitted[key] && details[key] !== undefined && String(details[key]).trim() !== "";
    }).map(function (key) {
      var label = key.split("_").map(function (part) {
        return part.charAt(0).toUpperCase() + part.slice(1);
      }).join(" ");
      return '<div><dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(details[key]) + '</dd></div>';
    }).join("");
    var note = entry.message || details.message || details.order_notes || "";
    return '<article class="vv-optimal-entry">' +
      '<div class="vv-optimal-entry-top"><span class="vv-optimal-entry-type">' + escapeHtml(entryTypeLabel(entry.form_type)) + '</span><time class="vv-optimal-entry-date">' + escapeHtml(formatEntryDate(entry.created_at)) + '</time></div>' +
      '<h3>' + escapeHtml(name) + '</h3><p class="vv-optimal-entry-ref">Reference: ' + escapeHtml(reference) + '</p>' +
      '<div class="vv-optimal-entry-grid">' + fields +
      renderEntryField("Amount", "A$" + Number(entry.amount_aud || 0).toFixed(2) + " " + (entry.currency || "AUD")) +
      renderEntryField("Payment status", entry.payment_status || "Pending payment confirmation") + '</div>' +
      (note ? '<div class="vv-optimal-entry-note">' + escapeHtml(note) + '</div>' : '') +
      (extraDetails ? '<details class="vv-optimal-entry-details"><summary>More submitted details</summary><dl>' + extraDetails + '</dl></details>' : '') +
      '</article>';
  }

  async function refreshCustomerEntries(loadOlder) {
    if (entriesLoading) return;
    var status = viewNode() && viewNode().querySelector("#vv-optimal-entry-status");
    var list = viewNode() && viewNode().querySelector("#vv-optimal-entry-list");
    var refreshButton = viewNode() && viewNode().querySelector('[data-action="refresh-entries"]');
    var olderButton = viewNode() && viewNode().querySelector('[data-action="load-older-entries"]');
    if (!status || !list) return;

    var append = !!loadOlder;
    if (!append) {
      entryOffset = 0;
      list.innerHTML = "";
    }
    entriesLoading = true;
    if (refreshButton) refreshButton.disabled = true;
    if (olderButton) olderButton.disabled = true;
    status.textContent = append ? "Loading older entries…" : "Loading customer form entries…";

    try {
      var entries = await fetchCustomerEntries(entryOffset);
      if (append) list.insertAdjacentHTML("beforeend", entries.map(renderEntryCard).join(""));
      else list.innerHTML = entries.map(renderEntryCard).join("");
      entryOffset += entries.length;

      if (entryOffset === 0) {
        status.textContent = "No customer forms have been submitted yet.";
      } else if (append && entries.length === 0) {
        status.textContent = "All available entries have been loaded (" + entryOffset + ").";
      } else {
        status.textContent = entryOffset + " customer entr" + (entryOffset === 1 ? "y" : "ies") + " loaded · Newest first.";
      }
      if (olderButton) olderButton.hidden = entries.length < ENTRY_PAGE_SIZE;
    } catch (_) {
      status.textContent = "Customer entries could not be loaded. Check the connection and tap Refresh to try again.";
      if (olderButton) olderButton.hidden = true;
    } finally {
      entriesLoading = false;
      if (refreshButton) refreshButton.disabled = false;
      if (olderButton) olderButton.disabled = false;
    }
  }

  async function renderWorkspace(profile) {
    var name = profile.display_name;
    var initial = name.charAt(0).toUpperCase();
    viewNode().innerHTML = renderBrand() +
      '<p class="vv-optimal-eyebrow">Authenticated employee</p><h2 id="vv-optimal-title">Welcome back, ' + escapeHtml(name) + '.</h2>' +
      '<p class="vv-optimal-copy">Your private workspace is ready. Customer forms submitted on the website appear below.</p>' +
      '<div class="vv-optimal-workspace-head"><span class="vv-optimal-avatar">' + initial + '</span><span><strong>' + escapeHtml(name) + '</strong><small>Vero Vin team member · Private workspace</small></span><span class="vv-optimal-status">Verified</span></div>' +
      '<div class="vv-optimal-tools"><div class="vv-optimal-tool"><strong>Workspace status</strong><p>Your authenticated session and employee profile are active.</p></div><div class="vv-optimal-tool"><strong>Payment status</strong><p>Requests remain pending until payment is verified with the checkout provider.</p></div></div>' +
      '<section class="vv-optimal-entry-section"><div class="vv-optimal-entry-toolbar"><div><strong>Customer form entries</strong><small>Browse all submissions · Newest first</small></div><button type="button" class="vv-optimal-entry-refresh" data-action="refresh-entries">Refresh entries</button></div><p class="vv-optimal-entry-status" id="vv-optimal-entry-status" role="status">Loading customer form entries…</p><div class="vv-optimal-entry-list" id="vv-optimal-entry-list"></div><button type="button" class="vv-optimal-load-older" data-action="load-older-entries" hidden>Load older entries</button></section>' +
      '<div class="vv-optimal-actions"><button type="button" class="vv-optimal-primary" data-action="logout">Sign out securely</button><button type="button" class="vv-optimal-secondary" data-action="close">Close</button></div>' +
      '<p class="vv-optimal-foot">Only authenticated active employee accounts can read customer entries. Never mark a report as paid until the checkout provider confirms payment.</p>';
    await refreshCustomerEntries();
  }

  function renderServiceError(message) {
    viewNode().innerHTML = renderBrand() + '<p class="vv-optimal-eyebrow">Connection notice</p><h2 id="vv-optimal-title">Workspace temporarily unavailable.</h2><p class="vv-optimal-copy">' + escapeHtml(message) + '</p><div class="vv-optimal-actions"><button type="button" class="vv-optimal-secondary" data-action="close">Close</button><button type="button" class="vv-optimal-primary" data-action="retry">Try again</button></div>';
    var retry = viewNode().querySelector('[data-action="retry"]');
    if (retry) retry.addEventListener("click", showPanel);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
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
    triggerCard.addEventListener("click", function () {
      if (overlay && !overlay.hidden) return;
      clickCount += 1;
      if (clickCount >= REQUIRED_CLICKS) {
        clickCount = 0;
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

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", activate);
  else activate();
})();