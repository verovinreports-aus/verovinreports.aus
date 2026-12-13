(function () {
  "use strict";

  var SUPABASE_URL = "https://nqhlvwjljcgazrygycfn.supabase.co";
  var SUPABASE_KEY = "sb_publishable_CuBGKPjxb8T2u2gh7NwB0g_wX5IzgQG";
  var EMPLOYEES = {
    Hammad: { email: "verovinhammad@gmail.com" },
    Anas: { email: "verovinanas@gmail.com" }
  };
  var PAGE_SIZE = 30;
  var targetName = document.body.getAttribute("data-employee-target");
  var person = EMPLOYEES[targetName];
  var client = null;
  var busy = false;
  var entries = [];
  var offset = 0;
  var hasMore = false;
  var loadedOnce = false;

  var authScreen = document.getElementById("auth-screen");
  var appScreen = document.getElementById("app-screen");
  var loginForm = document.getElementById("login-form");
  var loginButton = document.getElementById("login-button");
  var accessInput = document.getElementById("access-code");
  var authStatus = document.getElementById("auth-status");
  var refreshButton = document.getElementById("refresh-button");
  var loadMoreButton = document.getElementById("load-more-button");
  var entriesNode = document.getElementById("entries");
  var entriesStatus = document.getElementById("entries-status");
  var searchInput = document.getElementById("entry-search");
  var filterSelect = document.getElementById("entry-filter");
  var employeeLabelNodes = document.querySelectorAll("[data-employee-name]");
  var employeeInitialNodes = document.querySelectorAll("[data-employee-initial]");

  function text(node, value) { if (node) node.textContent = value == null ? "" : String(value); }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function setAuthStatus(message, isError) {
    authStatus.className = "vvo-auth-status" + (isError ? " is-error" : "");
    text(authStatus, message || "");
  }

  function setAuthBusy(value, label) {
    busy = !!value;
    if (loginButton) {
      loginButton.disabled = busy;
      if (busy) loginButton.textContent = label || "Verifying your access…";
      else loginButton.innerHTML = 'Open private workspace <span aria-hidden="true">→</span>';
    }
  }

  function loadSupabase() {
    if (client) return Promise.resolve(client);
    if (window.supabase && window.supabase.createClient) {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "vv-private-" + targetName.toLowerCase() + "-session" }
      });
      return Promise.resolve(client);
    }
    return new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.async = true;
      script.onload = function () {
        if (!window.supabase || !window.supabase.createClient) {
          reject(new Error("Secure sign-in could not be loaded. Refresh the page and try again."));
          return;
        }
        client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "vv-private-" + targetName.toLowerCase() + "-session" }
        });
        resolve(client);
      };
      script.onerror = function () { reject(new Error("Could not connect to the secure sign-in service. Check your connection and retry.")); };
      document.head.appendChild(script);
    });
  }

  async function verifyEmployee(user) {
    if (!user || !person) return null;
    var response = await client.from("vr_staff_profiles")
      .select("user_id,display_name,role,is_active")
      .eq("user_id", user.id)
      .maybeSingle();
    if (response.error) throw response.error;
    var profile = response.data;
    if (!profile || !profile.is_active || profile.role !== "employee" || profile.display_name !== targetName) {
      await client.auth.signOut();
      throw new Error("This account does not belong to this employee workspace.");
    }
    return profile;
  }

  function showAuth() {
    authScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");
    if (accessInput) { accessInput.value = ""; }
  }

  async function showApp(profile) {
    authScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");
    employeeLabelNodes.forEach(function (node) { text(node, profile.display_name); });
    employeeInitialNodes.forEach(function (node) { text(node, profile.display_name.charAt(0).toUpperCase()); });
    text(document.getElementById("workspace-welcome"), "Welcome back, " + profile.display_name + ".");
    if (!loadedOnce) await loadEntries(false);
  }

  function formatDate(value) {
    try {
      return new Date(value).toLocaleString("en-AU", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      });
    } catch (_) { return String(value || "Date unavailable"); }
  }

  function typeLabel(type) {
    return ({
      vehicle_request: "Vehicle request",
      contact: "Contact enquiry",
      checkout: "Checkout details",
      express_checkout: "Express checkout"
    })[type] || "Customer form";
  }

  function statusLabel(entry) {
    return String(entry.payment_status || "Pending payment confirmation");
  }

  function makeMeta(label, value, special) {
    if (value === undefined || value === null || String(value).trim() === "") return "";
    return '<div class="vvo-meta"><span>' + escapeHtml(label) + '</span><strong' +
      (special ? ' class="vvo-payment-status"' : '') + '>' + escapeHtml(value) + '</strong></div>';
  }

  function renderEntry(entry) {
    var detail = entry.details && typeof entry.details === "object" ? entry.details : {};
    var name = entry.customer_name || detail.name || [detail.billing_first_name, detail.billing_last_name].filter(Boolean).join(" ") || "Customer";
    var email = entry.customer_email || detail.email || "";
    var reference = entry.order_reference || detail.order_reference || "Reference not available";
    var vehicle = [entry.vehicle_type || detail.vehicle_type, entry.vehicle_name || detail.vehicle || detail.vehicle_name].filter(Boolean).join(" · ");
    var address = [entry.street_address, entry.city, entry.state, entry.postcode, entry.country].filter(Boolean).join(", ");
    var note = entry.message || detail.message || detail.order_notes || "";
    var meta = [
      makeMeta("Vehicle", vehicle),
      makeMeta("VIN / Registration", entry.registration_or_vin),
      makeMeta("Phone", entry.customer_phone),
      makeMeta("Enquiry type", entry.enquiry_type),
      makeMeta("Amount", "A$" + Number(entry.amount_aud || 0).toFixed(2) + " " + (entry.currency || "AUD")),
      makeMeta("Payment status", statusLabel(entry), true),
      makeMeta("Company", entry.company_name),
      makeMeta("Address", address)
    ].filter(Boolean).join("");
    var hidden = {
      name: true, email: true, phone: true, registration_or_vin: true, vehicle_type: true,
      vehicle: true, vehicle_name: true, enquiry_type: true, message: true, order_notes: true,
      billing_first_name: true, billing_last_name: true, company_name: true, country: true,
      street_address: true, city: true, state: true, postcode: true, order_reference: true,
      payment_status: true, product: true, subtotal: true, currency: true
    };
    var extras = Object.keys(detail).filter(function (key) {
      return !hidden[key] && detail[key] !== undefined && String(detail[key]).trim() !== "";
    }).map(function (key) {
      var label = key.split("_").map(function (v) { return v.charAt(0).toUpperCase() + v.slice(1); }).join(" ");
      return '<div><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(detail[key]) + '</strong></div>';
    }).join("");
    return '<article class="vvo-entry" data-entry-id="' + escapeHtml(entry.id) + '">' +
      '<div class="vvo-entry-top"><span class="vvo-entry-badge">' + escapeHtml(typeLabel(entry.form_type)) + '</span><time class="vvo-entry-date">' + escapeHtml(formatDate(entry.created_at)) + '</time></div>' +
      '<h3>' + escapeHtml(name) + '</h3><p class="vvo-entry-email">' + escapeHtml(email || "No email supplied") + '</p>' +
      '<div class="vvo-entry-ref">Reference: ' + escapeHtml(reference) + '</div>' +
      (meta ? '<div class="vvo-entry-fields">' + meta + '</div>' : '') +
      (note ? '<div class="vvo-entry-message">' + escapeHtml(note) + '</div>' : '') +
      (extras ? '<details class="vvo-entry-details"><summary>More submitted details</summary><div class="vvo-details-grid">' + extras + '</div></details>' : '') +
      '</article>';
  }

  function renderState(title, message) {
    entriesNode.innerHTML = '<div class="vvo-state"><div><div class="vvo-state-icon" aria-hidden="true">↗</div><h3>' + escapeHtml(title) + '</h3><p>' + escapeHtml(message) + '</p></div></div>';
  }

  function updateStats() {
    var vehicle = entries.filter(function (e) { return e.form_type === "vehicle_request"; }).length;
    var contacts = entries.filter(function (e) { return e.form_type === "contact"; }).length;
    var pending = entries.filter(function (e) { return String(e.payment_status || "").toLowerCase().indexOf("pending") !== -1; }).length;
    text(document.getElementById("stat-total"), entries.length);
    text(document.getElementById("stat-pending"), pending);
    text(document.getElementById("stat-vehicle"), vehicle);
    text(document.getElementById("stat-contact"), contacts);
  }

  function applyFilters() {
    var query = String(searchInput.value || "").trim().toLowerCase();
    var filter = String(filterSelect.value || "all");
    var visible = entries.filter(function (entry) {
      if (filter !== "all" && entry.form_type !== filter) return false;
      if (!query) return true;
      var haystack = [
        entry.customer_name, entry.customer_email, entry.customer_phone, entry.order_reference,
        entry.registration_or_vin, entry.vehicle_type, entry.vehicle_name, entry.enquiry_type,
        entry.message, entry.company_name, entry.city, JSON.stringify(entry.details || {})
      ].join(" ").toLowerCase();
      return haystack.indexOf(query) !== -1;
    });
    if (!entries.length) {
      renderState("No customer entries yet", "New website form submissions will appear here once customers submit their details.");
    } else if (!visible.length) {
      renderState("No matching entries", "Try a different search term or change the form-type filter.");
    } else {
      entriesNode.innerHTML = visible.map(renderEntry).join("");
    }
    text(entriesStatus, visible.length + " shown from " + entries.length + " loaded entr" + (entries.length === 1 ? "y" : "ies") + ".");
    updateStats();
  }

  async function loadEntries(append) {
    if (busy) return;
    busy = true;
    var pageButton = append ? loadMoreButton : refreshButton;
    if (pageButton) pageButton.disabled = true;
    text(entriesStatus, append ? "Loading older entries…" : "Loading customer requests…");
    if (!append) renderState("Loading customer requests", "Connecting securely to the Vero Vin records workspace.");
    try {
      var result = await client.from("vr_customer_entries")
        .select("id,created_at,form_type,order_reference,customer_name,customer_email,customer_phone,registration_or_vin,vehicle_type,vehicle_name,enquiry_type,message,company_name,country,street_address,city,state,postcode,amount_aud,currency,payment_status,details")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(append ? offset : 0, (append ? offset : 0) + PAGE_SIZE - 1);
      if (result.error) throw result.error;
      var next = result.data || [];
      if (!append) entries = next;
      else entries = entries.concat(next);
      offset = entries.length;
      hasMore = next.length === PAGE_SIZE;
      loadedOnce = true;
      applyFilters();
      if (loadMoreButton) loadMoreButton.classList.toggle("hidden", !hasMore);
      text(document.getElementById("loaded-count"), entries.length + " loaded");
    } catch (_) {
      text(entriesStatus, "Customer entries could not be loaded. Check the connection and retry.");
      if (!entries.length) renderState("Connection unavailable", "Your sign-in is still active. Use Refresh to try loading customer records again.");
      if (loadMoreButton) loadMoreButton.classList.add("hidden");
    } finally {
      busy = false;
      if (refreshButton) refreshButton.disabled = false;
      if (loadMoreButton) loadMoreButton.disabled = false;
    }
  }

  async function logout() {
    if (busy) return;
    busy = true;
    try {
      if (client) await client.auth.signOut();
      entries = [];
      offset = 0;
      loadedOnce = false;
      showAuth();
      setAuthStatus("You have signed out securely.", false);
    } catch (_) {
      setAuthStatus("Sign-out could not be confirmed. Refresh the page and try again.", true);
    } finally { busy = false; }
  }

  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (busy) return;
    if (!person) { setAuthStatus("This employee panel is not configured correctly.", true); return; }
    var code = accessInput.value;
    if (!code) { setAuthStatus("Enter your access code to continue.", true); return; }
    setAuthBusy(true, "Verifying…");
    setAuthStatus("Verifying your employee access securely…", false);
    try {
      await loadSupabase();
      var auth = await client.auth.signInWithPassword({ email: person.email, password: code });
      accessInput.value = "";
      if (auth.error || !auth.data || !auth.data.user) throw new Error("Access code was not accepted. Check it and try again.");
      var profile = await verifyEmployee(auth.data.user);
      setAuthBusy(false);
      await showApp(profile);
      setAuthStatus("", false);
    } catch (error) {
      setAuthStatus(error && error.message ? error.message : "We could not verify your account. Try again shortly.", true);
    } finally { setAuthBusy(false); }
  });

  refreshButton.addEventListener("click", function () { loadEntries(false); });
  loadMoreButton.addEventListener("click", function () { loadEntries(true); });
  searchInput.addEventListener("input", applyFilters);
  filterSelect.addEventListener("change", applyFilters);
  document.getElementById("logout-button").addEventListener("click", logout);

  async function boot() {
    if (!person || !authScreen || !appScreen) {
      setAuthStatus("This private workspace is not configured correctly.", true);
      return;
    }
    employeeLabelNodes.forEach(function (node) { text(node, targetName); });
    employeeInitialNodes.forEach(function (node) { text(node, targetName.charAt(0).toUpperCase()); });
    try {
      await loadSupabase();
      var session = await client.auth.getSession();
      var current = session && session.data && session.data.session;
      if (current) {
        var profile = await verifyEmployee(current.user);
        await showApp(profile);
        return;
      }
    } catch (_) {
      // Keep the sign-in screen available if the session cannot be restored.
    }
    showAuth();
  }

  boot();
})();