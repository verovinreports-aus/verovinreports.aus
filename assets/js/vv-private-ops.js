(function () {
  "use strict";

  var SUPABASE_URL = "https://nqhlvwjljcgazrygycfn.supabase.co";
  var SUPABASE_KEY = "sb_publishable_CuBGKPjxb8T2u2gh7NwB0g_wX5IzgQG";
  var EMPLOYEES = {
    Hammad: { email: "verovin.employee.hammad@gmail.com" },
    Anas: { email: "verovin.employee.anas@gmail.com" }
  };
  var PAGE_SIZE = 30;
  var targetName = document.body.getAttribute("data-employee-target");
  var person = EMPLOYEES[targetName];
  var client = null;
  var busy = false;
  var actionBusy = false;
  var financeBusy = false;
  var salesBusy = false;
  var entries = [];
  var ownSales = [];
  var offset = 0;
  var salesOffset = 0;
  var hasMore = false;
  var salesHasMore = false;
  var loadedOnce = false;
  var lastFxRate = null;
  var currentUserId = null;
  var notifications = [];
  var notificationBusy = false;
  var balanceHistoryBusy = false;
  var notificationTimer = null;
  var entryRealtimeChannel = null;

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
  var salesNode = document.getElementById("sales-ledger");
  var salesStatus = document.getElementById("sales-status");
  var loadMoreSalesButton = document.getElementById("load-more-sales-button");
  var employeeLabelNodes = document.querySelectorAll("[data-employee-name]");
  var employeeInitialNodes = document.querySelectorAll("[data-employee-initial]");
  var notificationsNode = document.getElementById("staff-notification-list");
  var notificationStatusNode = document.getElementById("staff-notification-status");
  var notificationCountNode = document.getElementById("staff-notification-count");
  var balanceHistoryNode = document.getElementById("balance-adjustment-history");
  var balanceHistoryStatusNode = document.getElementById("balance-history-status");

  function text(node, value) {
    if (node) node.textContent = value == null ? "" : String(value);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function formatInt(value) {
    return Number(value || 0).toLocaleString("en-AU", { maximumFractionDigits: 0 });
  }

  function formatAud(value) {
    return "A$" + Number(value || 0).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatPkr(value) {
    return "PKR " + Number(value || 0).toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }

  function formatRate(value) {
    return Number(value).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }

  function formatDate(value) {
    try {
      return new Date(value).toLocaleString("en-AU", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit", timeZone: "Australia/Sydney", timeZoneName: "short"
      });
    } catch (_) {
      return String(value || "Date unavailable");
    }
  }

  function setToast(message, isError) {
    var toast = document.getElementById("workspace-toast");
    if (!toast) return;
    toast.textContent = message || "";
    toast.className = "vvo-toast" + (isError ? " is-error" : "") + (message ? " is-visible" : "");
    toast.setAttribute("aria-hidden", message ? "false" : "true");
  }

  function playFeedbackTone(kind) {
    try {
      var AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return;
      var context = new AudioContextCtor();
      var success = kind === "success";
      var tones = success ? [660, 880, 1046] : [260, 190];
      tones.forEach(function (frequency, index) {
        var oscillator = context.createOscillator();
        var gain = context.createGain();
        var start = context.currentTime + index * (success ? 0.105 : 0.12);
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(success ? 0.055 : 0.035, start + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.095);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.1);
      });
      window.setTimeout(function () {
        context.close().catch(function () {});
      }, 500);
    } catch (_) {
      // Sound is optional; the on-screen status remains available.
    }
  }

  function safePanelError(error, fallback) {
    var message = String(error && error.message || "");
    if (!message) return fallback;
    if (/supabase|web3forms|postgrest|pgrst|postgres(?:ql)?|schema cache|rest api|api key|jwt|permission denied|failed to fetch|network error|http\s*[45]\d\d|could not find the function|does not exist|row[- ]level security/i.test(message)) {
      return fallback;
    }
    return message;
  }

  function friendlyEmployeeSignInError(error) {
    var message = String(error && error.message || "");
    if (/Access code was not accepted/i.test(message)) {
      return "Access code was not accepted. Check it and try again.";
    }
    if (/does not belong to this employee workspace/i.test(message)) {
      return "This account is not assigned to this employee workspace.";
    }
    if (/could not connect|could not be loaded|failed to fetch|network/i.test(message)) {
      return "Secure sign-in is temporarily unavailable. Check your connection and try again.";
    }
    return "Sign-in could not be completed. Check your access code and try again. If it continues, refresh the page.";
  }

  function setAuthStatus(message, isError) {
    if (!authStatus) return;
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
      script.onerror = function () {
        reject(new Error("Could not connect to the secure sign-in service. Check your connection and retry."));
      };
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
    if (accessInput) accessInput.value = "";
  }

  function refreshEntriesAfterRealtime(attempt) {
    attempt = attempt || 0;
    if (!client || !currentUserId || document.hidden) return;
    if (busy) {
      if (attempt < 20) {
        window.setTimeout(function () { refreshEntriesAfterRealtime(attempt + 1); }, 250);
      }
      return;
    }
    loadEntries(false, true);
    loadFinance();
  }

  function startCustomerEntryRealtime() {
    if (!client || !currentUserId || entryRealtimeChannel) return;
    entryRealtimeChannel = client
      .channel("vv-customer-entries-" + String(targetName || "employee").toLowerCase())
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "vr_customer_entries"
      }, function () {
        refreshEntriesAfterRealtime(0);
      })
      .subscribe();
  }

  async function showApp(profile) {
    authScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");
    employeeLabelNodes.forEach(function (node) { text(node, profile.display_name); });
    employeeInitialNodes.forEach(function (node) { text(node, profile.display_name.charAt(0).toUpperCase()); });
    text(document.getElementById("workspace-welcome"), "Welcome back, " + profile.display_name + ".");
    currentUserId = profile.user_id;
    window.__VVContentContext = { client: client, role: "employee", profile: profile };
    window.dispatchEvent(new Event("vv-workspace-ready"));
    if (!loadedOnce) {
      await Promise.all([loadEntries(false), loadFinance(), refreshReferenceRate(), loadNotifications(false), loadBalanceHistory(false)]);
    }
    startCustomerEntryRealtime();
    if (!notificationTimer) {
      notificationTimer = window.setInterval(function () {
        loadEntries(false, true);
        loadNotifications(true);
        loadBalanceHistory(true);
        loadFinance();
      }, 20000);
    }
  }

  async function loadNotifications(silent) {
    if (!client || !currentUserId || !notificationsNode || notificationBusy) return;
    notificationBusy = true;
    try {
      var result = await client.from("vr_staff_notifications")
        .select("id,notification_type,title,message,created_at,read_at")
        .eq("recipient_user_id", currentUserId)
        .order("created_at", { ascending: false })
        .limit(30);
      if (result.error) throw result.error;
      notifications = result.data || [];
      var unread = notifications.filter(function (item) { return !item.read_at; }).length;
      text(notificationCountNode, unread ? unread + " new" : "All caught up");
      if (notificationCountNode) notificationCountNode.classList.toggle("is-unread", unread > 0);
      if (notificationStatusNode) text(notificationStatusNode, unread ? unread + " unread notification(s)" : "Your balance alerts stay here for your records.");
      notificationsNode.innerHTML = notifications.length ? notifications.map(function (item) {
        return '<article class="vvo-notice ' + (item.read_at ? "is-read" : "is-unread") + '">' +
          '<div class="vvo-notice-mark" aria-hidden="true">' + (item.read_at ? "✓" : "●") + '</div>' +
          '<div class="vvo-notice-body"><div class="vvo-notice-top"><strong>' + escapeHtml(item.title || "Workspace notification") + '</strong><time>' + escapeHtml(formatDate(item.created_at)) + '</time></div>' +
          '<p>' + escapeHtml(item.message || "") + '</p>' +
          (!item.read_at ? '<button class="vvo-notice-read" type="button" data-action="mark-notification-read" data-notification-id="' + escapeHtml(item.id) + '">Mark as read</button>' : '<span class="vvo-notice-read-label">Read</span>') +
          '</div></article>';
      }).join("") : '<div class="vvo-notice-empty"><strong>No notifications yet</strong><p>Owner balance changes and their reasons will appear here.</p></div>';
    } catch (error) {
      if (!silent && notificationStatusNode) text(notificationStatusNode, "Notifications could not be loaded. Refresh the workspace and retry.");
    } finally {
      notificationBusy = false;
    }
  }

  async function loadBalanceHistory(silent) {
    if (!client || !currentUserId || !balanceHistoryNode || balanceHistoryBusy) return;
    balanceHistoryBusy = true;
    try {
      var result = await client.from("vr_balance_adjustments")
        .select("id,amount_pkr,reason,balance_after_pkr,created_by_name,created_at")
        .eq("target_user_id", currentUserId)
        .order("created_at", { ascending: false })
        .limit(30);
      if (result.error) throw result.error;
      var rows = result.data || [];
      if (balanceHistoryStatusNode) text(balanceHistoryStatusNode, rows.length ? "Latest " + rows.length + " balance changes" : "No manual balance changes have been recorded.");
      balanceHistoryNode.innerHTML = rows.length ? rows.map(function (item) {
        var amount = Number(item.amount_pkr || 0);
        var signed = (amount > 0 ? "+" : "−") + formatPkr(Math.abs(amount));
        return '<article class="vvo-balance-history-row"><div class="vvo-history-amount ' + (amount > 0 ? "is-plus" : "is-minus") + '">' + escapeHtml(signed) + '</div><div class="vvo-history-copy"><strong>' + escapeHtml(item.created_by_name || "Owner") + ' balance adjustment</strong><p>' + escapeHtml(item.reason || "") + '</p><small>' + escapeHtml(formatDate(item.created_at)) + ' · Balance after: ' + escapeHtml(formatPkr(item.balance_after_pkr)) + '</small></div></article>';
      }).join("") : '<div class="vvo-notice-empty"><strong>No manual changes</strong><p>Your completed sales and owner balance adjustments will be reflected in your balance total.</p></div>';
    } catch (error) {
      if (!silent && balanceHistoryStatusNode) text(balanceHistoryStatusNode, "Balance history could not be loaded. Refresh the workspace and retry.");
    } finally {
      balanceHistoryBusy = false;
    }
  }

  async function markNotificationRead(notificationId, button) {
    if (!notificationId || !client) return;
    if (button) {
      button.disabled = true;
      button.textContent = "Updating…";
    }
    try {
      var result = await client.rpc("vr_mark_notification_read", { p_notification_id: notificationId });
      if (result.error) throw result.error;
      await loadNotifications(false);
    } catch (error) {
      setToast(safePanelError(error, "The notification could not be updated. Please retry."), true);
      if (button) {
        button.disabled = false;
        button.textContent = "Mark as read";
      }
    }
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
    if (entry.payment_confirmed_at || entry.payment_status === "Payment Confirmation Completed ✅") {
      return "Payment Confirmation Completed ✅";
    }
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
    var completed = !!entry.payment_confirmed_at || entry.payment_status === "Payment Confirmation Completed ✅";
    var contactOnly = entry.form_type === "contact";
    var meta = [
      makeMeta("Vehicle", vehicle),
      makeMeta("VIN / Registration", entry.registration_or_vin),
      makeMeta("Phone", entry.customer_phone),
      makeMeta("Enquiry type", entry.enquiry_type),
      makeMeta("Amount", formatAud(entry.amount_aud) + " AUD"),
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
    var confirmLabel = contactOnly ? "Payment not applicable" : (completed ? "Payment Completed ✅" : "Payment Confirmation Completed ✅");
    var confirmDisabled = completed || contactOnly ? " disabled" : "";
    var confirmClass = completed ? "vvo-action-confirm is-complete" : "vvo-action-confirm";
    return '<article class="vvo-entry" data-entry-id="' + escapeHtml(entry.id) + '">' +
      '<div class="vvo-entry-top"><span class="vvo-entry-badge">' + escapeHtml(typeLabel(entry.form_type)) + '</span><time class="vvo-entry-date">' + escapeHtml(formatDate(entry.created_at)) + '</time></div>' +
      '<h3>' + escapeHtml(name) + '</h3><p class="vvo-entry-email">' + escapeHtml(email || "No email supplied") + '</p>' +
      '<div class="vvo-entry-ref">Reference: ' + escapeHtml(reference) + '</div>' +
      (meta ? '<div class="vvo-entry-fields">' + meta + '</div>' : '') +
      (note ? '<div class="vvo-entry-message">' + escapeHtml(note) + '</div>' : '') +
      (extras ? '<details class="vvo-entry-details"><summary>More submitted details</summary><div class="vvo-details-grid">' + extras + '</div></details>' : '') +
      '<div class="vvo-entry-actions">' +
        '<button type="button" class="' + confirmClass + '" data-action="confirm-payment" data-entry-id="' + escapeHtml(entry.id) + '"' + confirmDisabled + '>' + escapeHtml(confirmLabel) + '</button>' +
        '<button type="button" class="vvo-action-delete" data-action="delete-entry" data-entry-id="' + escapeHtml(entry.id) + '">Delete</button>' +
      '</div>' +
      '</article>';
  }

  function renderState(title, message) {
    entriesNode.innerHTML = '<div class="vvo-state"><div><div class="vvo-state-icon" aria-hidden="true">↗</div><h3>' + escapeHtml(title) + '</h3><p>' + escapeHtml(message) + '</p></div></div>';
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
    text(entriesStatus, visible.length + " shown from " + entries.length + " loaded active entries.");
  }

  async function loadEntries(append, silent) {
    if (busy) return;
    silent = !!silent;
    busy = true;
    var pageButton = append ? loadMoreButton : (silent ? null : refreshButton);
    if (pageButton) pageButton.disabled = true;
    if (!silent) {
      text(entriesStatus, append ? "Loading older entries…" : "Loading customer requests…");
      if (!append) renderState("Loading customer requests", "Connecting securely to the Vero Vin records workspace.");
    }
    try {
      var start = append ? offset : 0;
      var result = await client.from("vr_customer_entries")
        .select("id,created_at,form_type,order_reference,customer_name,customer_email,customer_phone,registration_or_vin,vehicle_type,vehicle_name,enquiry_type,message,company_name,country,street_address,city,state,postcode,amount_aud,currency,payment_status,details,payment_confirmed_at,payment_confirmed_by,deleted_at")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(start, start + PAGE_SIZE - 1);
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
    } catch (error) {
      if (!silent || !entries.length) {
        text(entriesStatus, "Customer entries could not be loaded. Check the connection and retry.");
        if (!entries.length) renderState("Connection unavailable", "Your sign-in is still active. Use Refresh to try loading customer records again.");
      }
    } finally {
      busy = false;
      if (refreshButton) refreshButton.disabled = false;
      if (loadMoreButton) loadMoreButton.disabled = false;
    }
  }

  function setFinanceStatus(message, isError) {
    var node = document.getElementById("finance-status");
    if (!node) return;
    node.textContent = message || "";
    node.className = "vvo-finance-status" + (isError ? " is-error" : "");
  }

  function applyFinanceSummary(summary) {
    summary = summary || {};
    text(document.getElementById("employee-balance-pkr"), formatPkr(summary.employee_balance_pkr));
    text(document.getElementById("employee-sales-count"), formatInt(summary.employee_completed_sales_count) + " completed sales for you");
    text(document.getElementById("company-balance-aud"), formatAud(summary.company_balance_aud));
    text(document.getElementById("company-balance-pkr"), formatPkr(summary.company_balance_pkr));
    text(document.getElementById("employee-view-charge-aud"), formatAud(summary.total_employee_view_charges_aud));
    text(document.getElementById("employee-view-charge-pkr"), formatPkr(summary.total_employee_view_charges_pkr));
    text(document.getElementById("employee-view-charge-count"), formatInt(summary.employee_completed_sales_count) + " of your completed order(s) · 35% per order");
    text(document.getElementById("stat-total"), formatInt(summary.total_entries));
    text(document.getElementById("stat-pending"), formatInt(summary.pending_entries));
    text(document.getElementById("stat-completed"), formatInt(summary.completed_sales_count));
    text(document.getElementById("stat-sales-aud"), formatAud(summary.total_sales_aud));
    text(document.getElementById("stat-sales-pkr"), "Gross equivalent: " + formatPkr(summary.total_sales_pkr));
    if (summary.last_fx_rate && Number(summary.last_fx_rate) > 0) {
      lastFxRate = Number(summary.last_fx_rate);
      var rateNode = document.getElementById("fx-rate-display");
      if (rateNode && !rateNode.dataset.liveRate) {
        text(rateNode, "Last recorded sale rate: 1 AUD ≈ " + formatPkr(lastFxRate));
      }
    }
  }

  async function loadFinance() {
    if (financeBusy) return;
    financeBusy = true;
    setFinanceStatus("Updating balances and sales totals…", false);
    try {
      var response = await client.rpc("vr_staff_financial_summary");
      if (response.error) throw response.error;
      applyFinanceSummary(response.data || {});
      await loadSales(false);
      setFinanceStatus("Live totals updated from the saved sales ledger.", false);
    } catch (error) {
      setFinanceStatus("Financial totals could not be loaded. Refresh the workspace and retry.", true);
    } finally {
      financeBusy = false;
    }
  }

  function renderSales() {
    if (!salesNode) return;
    if (!ownSales.length) {
      salesNode.innerHTML = '<div class="vvo-sales-empty"><span class="vvo-sales-empty-mark">✓</span><strong>No completed sales for this panel yet</strong><p>When you confirm a verified payment, its saved sales record will appear here.</p></div>';
      return;
    }
    salesNode.innerHTML = ownSales.map(function (sale, index) {
      var reference = sale.order_reference || ("Sale record " + (salesOffset - index));
      return '<article class="vvo-sale-row">' +
        '<div class="vvo-sale-head"><div><span class="vvo-sale-badge">Completed sale</span><h3>' + escapeHtml(reference) + '</h3><p>' + escapeHtml(sale.customer_name || "Customer") + ' · ' + escapeHtml(formatDate(sale.confirmed_at)) + '</p></div><div class="vvo-sale-gross"><small>Gross sale</small><strong>' + escapeHtml(formatAud(sale.gross_aud)) + '</strong><span>' + escapeHtml(formatPkr(sale.gross_pkr)) + '</span></div></div>' +
        '<div class="vvo-sale-metrics">' +
          '<div><span>Tax & charges (35%)</span><strong>' + escapeHtml(formatAud(sale.employee_view_charge_aud)) + '</strong><small>' + escapeHtml(formatPkr(sale.employee_view_charge_pkr)) + '</small></div>' +
          '<div><span>Your commission</span><strong>' + escapeHtml(formatPkr(sale.employee_reward_pkr)) + '</strong><small>Fixed reward per completed sale</small></div>' +
          '<div><span>Company balance after 35%</span><strong>' + escapeHtml(formatAud(sale.employee_view_company_net_aud)) + '</strong><small>' + escapeHtml(formatPkr(sale.employee_view_company_net_pkr)) + '</small></div>' +
        '</div>' +
        '<p class="vvo-sale-fx">Recorded rate: 1 AUD = ' + escapeHtml(formatPkr(sale.fx_rate_pkr_per_aud)) + '</p>' +
        '</article>';
    }).join("");
  }

  async function loadSales(append) {
    if (salesBusy || !salesNode) return;
    salesBusy = true;
    if (loadMoreSalesButton) loadMoreSalesButton.disabled = true;
    text(salesStatus, append ? "Loading older sales…" : "Loading your completed sales…");
    try {
      var start = append ? salesOffset : 0;
      var result = await client.from("vr_sales_ledger")
        .select("id,entry_id,confirmed_at,confirmed_by_name,order_reference,customer_name,gross_aud,fx_rate_pkr_per_aud,gross_pkr,withdrawal_fee_aud,withdrawal_fee_pkr,employee_reward_pkr,company_net_aud,company_net_pkr,employee_view_charge_aud,employee_view_charge_pkr,employee_view_company_net_aud,employee_view_company_net_pkr")
        .order("confirmed_at", { ascending: false })
        .range(start, start + PAGE_SIZE - 1);
      if (result.error) throw result.error;
      var next = result.data || [];
      if (!append) ownSales = next;
      else ownSales = ownSales.concat(next);
      salesOffset = ownSales.length;
      salesHasMore = next.length === PAGE_SIZE;
      renderSales();
      if (loadMoreSalesButton) loadMoreSalesButton.classList.toggle("hidden", !salesHasMore);
      text(salesStatus, ownSales.length + " of your completed sales loaded.");
    } catch (error) {
      text(salesStatus, "Your sales ledger could not be loaded. Refresh the workspace to retry.");
    } finally {
      salesBusy = false;
      if (loadMoreSalesButton) loadMoreSalesButton.disabled = false;
    }
  }

  function setFxDisplay(rate, isLive) {
    var node = document.getElementById("fx-rate-display");
    if (!node) return;
    node.dataset.liveRate = isLive ? "true" : "";
    if (rate && Number(rate) > 0) {
      text(node, (isLive ? "Reference: " : "Last saved: ") + "1 AUD ≈ " + formatPkr(rate));
    } else {
      text(node, "Will retrieve a current rate when a payment is confirmed.");
    }
  }

  async function fetchLiveFxRate() {
    var response = await fetch("https://open.er-api.com/v6/latest/AUD", { cache: "no-store" });
    if (!response.ok) throw new Error("Live exchange-rate service is unavailable.");
    var data = await response.json();
    var rate = Number(data && data.rates && data.rates.PKR);
    if (!data || data.result !== "success" || !Number.isFinite(rate) || rate < 100 || rate > 500) {
      throw new Error("A valid AUD to PKR reference rate was not returned.");
    }
    return rate;
  }

  async function refreshReferenceRate() {
    try {
      var rate = await fetchLiveFxRate();
      lastFxRate = rate;
      setFxDisplay(rate, true);
    } catch (_) {
      setFxDisplay(lastFxRate, false);
    }
  }

  async function getRateForConfirmation() {
    try {
      var rate = await fetchLiveFxRate();
      lastFxRate = rate;
      setFxDisplay(rate, true);
      return rate;
    } catch (_) {
      var prior = lastFxRate ? String(lastFxRate) : "";
      var value = window.prompt(
        "Live AUD/PKR rate is unavailable. Enter the current agreed rate (PKR for 1 AUD). The exact rate will be saved with this sale.",
        prior
      );
      if (value === null) return null;
      var parsed = Number(String(value).trim().replace(",", "."));
      if (!Number.isFinite(parsed) || parsed < 100 || parsed > 500) {
        throw new Error("Please enter a valid AUD to PKR rate between 100 and 500.");
      }
      lastFxRate = parsed;
      setFxDisplay(parsed, false);
      return parsed;
    }
  }

  async function confirmPayment(entryId, button) {
    if (actionBusy) return;
    var entry = entries.find(function (item) { return item.id === entryId; });
    if (!entry) {
      setToast("Refresh the customer list and try again.", true);
      return;
    }
    if (entry.form_type === "contact" || Number(entry.amount_aud || 0) <= 0) {
      setToast("This entry is not a paid vehicle report sale.", true);
      return;
    }
    if (entry.payment_confirmed_at || entry.payment_status === "Payment Confirmation Completed ✅") {
      setToast("This payment is already recorded as completed.", true);
      return;
    }
    var approved = window.confirm(
      "Confirm only after you have checked the matching successful payment in Whop or the payment provider. This records the sale once, stores the Owner's separate 30% ledger calculation and the employee dashboard's 35% tax-and-charges view, credits PKR 2,000 to your balance and updates both company-balance views. Continue?"
    );
    if (!approved) return;

    actionBusy = true;
    if (button) {
      button.disabled = true;
      button.textContent = "Recording sale…";
    }
    try {
      var rate = await getRateForConfirmation();
      if (!rate) {
        setToast("Sale not recorded. A current exchange rate is required.", true);
        return;
      }
      var result = await client.rpc("vr_complete_payment", {
        p_entry_id: entryId,
        p_exchange_rate: rate
      });
      if (result.error) throw result.error;
      playFeedbackTone("success");
      setToast("Payment confirmation saved. Balances and sales history updated.", false);
      await Promise.all([loadEntries(false), loadFinance()]);
    } catch (error) {
      playFeedbackTone("error");
      setToast(safePanelError(error, "Payment could not be recorded. Refresh and retry."), true);
    } finally {
      actionBusy = false;
      if (button && button.isConnected) button.disabled = false;
    }
  }

  async function deleteEntry(entryId, button) {
    if (actionBusy) return;
    var approved = window.confirm(
      "Hide this customer entry from both employee panels? If a payment was already completed, its financial sales record will be kept for accurate balances and audit history."
    );
    if (!approved) return;
    actionBusy = true;
    if (button) {
      button.disabled = true;
      button.textContent = "Deleting…";
    }
    try {
      var result = await client.rpc("vr_soft_delete_customer_entry", { p_entry_id: entryId });
      if (result.error) throw result.error;
      playFeedbackTone("success");
      setToast("Entry hidden. Financial records, if any, remain in the sales ledger.", false);
      await Promise.all([loadEntries(false), loadFinance()]);
    } catch (error) {
      playFeedbackTone("error");
      setToast(safePanelError(error, "Entry could not be deleted. Refresh and retry."), true);
    } finally {
      actionBusy = false;
      if (button && button.isConnected) button.disabled = false;
    }
  }

  async function logout() {
    if (busy || actionBusy) return;
    busy = true;
    try {
      if (entryRealtimeChannel && client) {
        try { await client.removeChannel(entryRealtimeChannel); } catch (_) {}
        entryRealtimeChannel = null;
      }
      if (client) await client.auth.signOut();
      entries = [];
      ownSales = [];
      notifications = [];
      currentUserId = null;
      if (notificationTimer) { window.clearInterval(notificationTimer); notificationTimer = null; }
      offset = 0;
      salesOffset = 0;
      loadedOnce = false;
      showAuth();
      setAuthStatus("You have signed out securely.", false);
    } catch (_) {
      setAuthStatus("Sign-out could not be confirmed. Refresh the page and try again.", true);
    } finally {
      busy = false;
    }
  }

  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (busy) return;
    if (!person) {
      setAuthStatus("This employee panel is not configured correctly.", true);
      return;
    }
    var code = accessInput.value;
    if (!code) {
      setAuthStatus("Enter your access code to continue.", true);
      return;
    }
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
      setAuthStatus(friendlyEmployeeSignInError(error), true);
    } finally {
      setAuthBusy(false);
    }
  });

  refreshButton.addEventListener("click", function () {
    if (refreshButton.classList.contains("is-refreshing")) return;
    refreshButton.classList.add("is-refreshing");
    refreshButton.disabled = true;
    text(entriesStatus, "Reloading the workspace and refreshing all records…");
    window.setTimeout(function () {
      window.location.reload();
    }, 120);
  });
  loadMoreButton.addEventListener("click", function () { loadEntries(true); });
  if (loadMoreSalesButton) loadMoreSalesButton.addEventListener("click", function () { loadSales(true); });
  searchInput.addEventListener("input", applyFilters);
  filterSelect.addEventListener("change", applyFilters);
  document.getElementById("logout-button").addEventListener("click", logout);

  if (notificationsNode) notificationsNode.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-action=\"mark-notification-read\"]");
    if (button) markNotificationRead(button.getAttribute("data-notification-id"), button);
  });

  entriesNode.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-action]");
    if (!button) return;
    var id = button.getAttribute("data-entry-id");
    if (button.getAttribute("data-action") === "confirm-payment") confirmPayment(id, button);
    if (button.getAttribute("data-action") === "delete-entry") deleteEntry(id, button);
  });

  async function boot() {
    if (!person || !authScreen || !appScreen || !loginForm || !entriesNode) {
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