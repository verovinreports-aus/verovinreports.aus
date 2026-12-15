(function () {
  "use strict";

  var SUPABASE_URL = "https://nqhlvwjljcgazrygycfn.supabase.co";
  var SUPABASE_KEY = "sb_publishable_CuBGKPjxb8T2u2gh7NwB0g_wX5IzgQG";
  var OWNER_EMAIL = "verovin.owner.access@gmail.com";
  var PAGE_SIZE = 50;
  var client = null;
  var busy = false;
  var dataBusy = false;
  var adjustBusy = false;
  var currentProfile = null;
  var summary = {};
  var employeeProfiles = [];
  var employeeById = {};
  var employeeByName = {};
  var entries = [];
  var sales = [];
  var adjustments = [];
  var entryOffset = 0;
  var salesOffset = 0;
  var adjustmentOffset = 0;
  var liveRefreshBusy = false;
  var ownerRefreshTimer = null;
  var entryRealtimeChannel = null;

  var authScreen = document.getElementById("auth-screen");
  var appScreen = document.getElementById("app-screen");
  var loginForm = document.getElementById("owner-login-form");
  var loginButton = document.getElementById("owner-login-button");
  var accessInput = document.getElementById("owner-access-code");
  var authStatus = document.getElementById("owner-auth-status");
  var loadStatus = document.getElementById("owner-load-status");
  var entriesBody = document.getElementById("owner-entries-table");
  var salesBody = document.getElementById("owner-sales-table");
  var adjustmentsBody = document.getElementById("owner-adjustments-table");
  var entrySearch = document.getElementById("owner-entry-search");
  var entryFilter = document.getElementById("owner-entry-filter");
  var modalBackdrop = document.getElementById("balance-modal-backdrop");
  var adjustmentForm = document.getElementById("balance-adjustment-form");
  var amountInput = document.getElementById("balance-adjustment-amount");
  var reasonInput = document.getElementById("balance-adjustment-reason");
  var targetInput = document.getElementById("balance-adjustment-target");
  var modeInput = document.getElementById("balance-adjustment-mode");
  var modalTitle = document.getElementById("balance-modal-title");
  var modalKicker = document.getElementById("balance-modal-kicker");
  var modalStatus = document.getElementById("balance-adjustment-status");
  var confirmAdjustmentButton = document.getElementById("balance-adjustment-confirm");
  var resetBackdrop = document.getElementById("workspace-reset-backdrop");
  var resetForm = document.getElementById("workspace-reset-form");
  var resetInput = document.getElementById("workspace-reset-confirmation");
  var resetModalTitle = document.getElementById("workspace-reset-title");
  var resetModalHelp = document.getElementById("workspace-reset-help");
  var resetExpected = document.getElementById("workspace-reset-expected");
  var resetModalStatus = document.getElementById("workspace-reset-modal-status");
  var resetConfirmButton = document.getElementById("workspace-reset-confirm");
  var resetBusy = false;
  var activeResetScope = null;
  var activeAdjustmentEmployee = null;
  var focusBeforeModal = null;

  function text(node, value) {
    if (node) node.textContent = value == null ? "" : String(value);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function formatPkr(value) {
    return "PKR " + Number(value || 0).toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }

  function formatSignedPkr(value) {
    var amount = Number(value || 0);
    return (amount > 0 ? "+" : amount < 0 ? "−" : "") + formatPkr(Math.abs(amount));
  }

  function formatAud(value) {
    return "A$" + Number(value || 0).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatRate(value) {
    if (value === null || value === undefined || value === "") return "Not available";
    return "A$1 = PKR " + Number(value).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }

  function formatDate(value) {
    if (!value) return "Not recorded";
    try {
      return new Date(value).toLocaleString("en-AU", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit", second: "2-digit",
        timeZone: "Australia/Sydney", timeZoneName: "short"
      });
    } catch (_) {
      return String(value);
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

  function friendlyOwnerSignInError(error) {
    var message = String(error && error.message || "");
    if (/Owner access code was not accepted/i.test(message)) {
      return "Owner access code was not accepted. Check it and try again.";
    }
    if (/not authorised for Owner Access/i.test(message)) {
      return "This account is not enabled for Owner Access. Contact the site owner.";
    }
    if (/could not connect|could not be loaded|failed to fetch|network/i.test(message)) {
      return "Secure sign-in is temporarily unavailable. Check your connection and try again.";
    }
    return "Owner sign-in could not be completed. Check your access code and try again. If it continues, refresh the page.";
  }

  function setAuthStatus(message, isError) {
    if (!authStatus) return;
    authStatus.className = "vvo-auth-status" + (isError ? " is-error" : "");
    text(authStatus, message || "");
  }

  function setAuthBusy(value, label) {
    busy = !!value;
    if (!loginButton) return;
    loginButton.disabled = busy;
    loginButton.innerHTML = busy ? escapeHtml(label || "Verifying owner access…") : 'Open Owner workspace <span aria-hidden="true">→</span>';
  }

  function setToast(message, isError) {
    var toast = document.getElementById("owner-toast");
    if (!toast) return;
    toast.textContent = message || "";
    toast.className = "vvo-toast" + (isError ? " is-error" : "") + (message ? " is-visible" : "");
    toast.setAttribute("aria-hidden", message ? "false" : "true");
  }

  function setModalStatus(message, kind) {
    if (!modalStatus) return;
    modalStatus.className = "vv-owner-modal-status" + (kind ? " is-" + kind : "");
    text(modalStatus, message || "");
  }

  function loadSupabase() {
    if (client) return Promise.resolve(client);
    if (window.supabase && window.supabase.createClient) {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "vv-owner-session" }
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
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "vv-owner-session" }
        });
        resolve(client);
      };
      script.onerror = function () {
        reject(new Error("Could not connect to the secure sign-in service. Check your connection and retry."));
      };
      document.head.appendChild(script);
    });
  }

  async function verifyOwner(user) {
    if (!user || !user.id) throw new Error("The Owner account could not be verified.");
    var response = await client.from("vr_staff_profiles")
      .select("user_id,display_name,role,is_active")
      .eq("user_id", user.id)
      .maybeSingle();
    if (response.error) throw response.error;
    var profile = response.data;
    if (!profile || !profile.is_active || profile.role !== "owner" || profile.display_name !== "Owner") {
      await client.auth.signOut();
      throw new Error("This account is not authorised for Owner Access.");
    }
    return profile;
  }

  function showAuth() {
    authScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");
    if (accessInput) accessInput.value = "";
  }

  function refreshOwnerAfterRealtime(attempt) {
    attempt = attempt || 0;
    if (!currentProfile) return;
    if (dataBusy || liveRefreshBusy || adjustBusy || (modalBackdrop && !modalBackdrop.classList.contains("hidden"))) {
      if (attempt < 20) {
        window.setTimeout(function () { refreshOwnerAfterRealtime(attempt + 1); }, 250);
      }
      return;
    }
    refreshOwnerLiveData();
  }

  function startOwnerCustomerEntryRealtime() {
    if (!client || !currentProfile || entryRealtimeChannel) return;
    entryRealtimeChannel = client
      .channel("vv-owner-customer-entries")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "vr_customer_entries"
      }, function () {
        refreshOwnerAfterRealtime(0);
      })
      .subscribe();
  }

  function showApp(profile) {
    currentProfile = profile;
    window.__VVContentContext = { client: client, role: "owner", profile: profile };
    window.dispatchEvent(new Event("vv-workspace-ready"));
    authScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");
    text(document.getElementById("owner-welcome"), "Welcome back, " + profile.display_name + ".");
    return loadOwnerData().then(function () {
      startOwnerCustomerEntryRealtime();
      if (!ownerRefreshTimer) ownerRefreshTimer = window.setInterval(refreshOwnerLiveData, 20000);
    });
  }

  function setOwnerLoadStatus(message, isError) {
    if (!loadStatus) return;
    text(loadStatus, message || "");
    loadStatus.className = "vv-owner-load-status" + (isError ? " is-error" : "");
  }

  async function loadProfiles() {
    var result = await client.from("vr_staff_profiles")
      .select("user_id,display_name,role,is_active")
      .eq("role", "employee")
      .eq("is_active", true);
    if (result.error) throw result.error;
    employeeProfiles = (result.data || []).filter(function (p) {
      return p.display_name === "Anas" || p.display_name === "Hammad";
    });
    employeeById = {};
    employeeByName = {};
    employeeProfiles.forEach(function (profile) {
      employeeById[profile.user_id] = profile;
      employeeByName[profile.display_name] = profile;
    });
  }

  async function loadSummary() {
    var result = await client.rpc("vr_owner_financial_summary");
    if (result.error) throw result.error;
    if (!result.data || typeof result.data !== "object") throw new Error("The owner financial summary returned no data.");
    summary = result.data;
    text(document.getElementById("owner-stat-entries"), Number(summary.all_entries_including_deleted || 0).toLocaleString("en-AU"));
    var deletedCount = Math.max(0, Number(summary.all_entries_including_deleted || 0) - Number(summary.total_entries || 0));
    text(document.getElementById("owner-stat-deleted"), Number(summary.total_entries || 0).toLocaleString("en-AU") + " active · " + deletedCount.toLocaleString("en-AU") + " retained deleted");
    text(document.getElementById("owner-stat-pending"), Number(summary.pending_entries || 0).toLocaleString("en-AU"));
    text(document.getElementById("owner-stat-sales-count"), Number(summary.completed_sales_count || 0).toLocaleString("en-AU"));
    text(document.getElementById("owner-stat-gross-aud"), formatAud(summary.total_sales_aud));
    text(document.getElementById("owner-stat-gross-pkr"), "Gross equivalent: " + formatPkr(summary.total_sales_pkr));
    text(document.getElementById("owner-anas-balance"), formatPkr(summary.anas_balance_pkr));
    text(document.getElementById("owner-hammad-balance"), formatPkr(summary.hammad_balance_pkr));
    text(document.getElementById("owner-anas-sales"), Number(summary.anas_completed_sales_count || 0).toLocaleString("en-AU") + " confirmed sales · " + formatAud(summary.anas_sales_aud) + " gross");
    text(document.getElementById("owner-hammad-sales"), Number(summary.hammad_completed_sales_count || 0).toLocaleString("en-AU") + " confirmed sales · " + formatAud(summary.hammad_sales_aud) + " gross");
    text(document.getElementById("owner-company-balance-aud"), formatAud(summary.company_balance_aud));
    text(document.getElementById("owner-company-balance-pkr"), formatPkr(summary.company_balance_pkr));
    text(document.getElementById("owner-fees-aud"), formatAud(summary.total_withdrawal_fees_aud));
    text(document.getElementById("owner-fees-pkr"), formatPkr(summary.total_withdrawal_fees_pkr));
    text(document.getElementById("owner-employee-view-charges-aud"), formatAud(summary.total_employee_view_charges_aud));
    text(document.getElementById("owner-employee-view-charges-pkr"), formatPkr(summary.total_employee_view_charges_pkr));
    text(document.getElementById("owner-employee-view-company-aud"), formatAud(summary.employee_view_company_balance_aud));
    text(document.getElementById("owner-employee-view-company-pkr"), formatPkr(summary.employee_view_company_balance_pkr));
    var salesCount = Number(summary.completed_sales_count || 0);
    text(document.getElementById("owner-fees-count"), salesCount.toLocaleString("en-AU") + " completed sale(s) · 30% owner ledger per sale");
    text(document.getElementById("owner-employee-view-charges-count"), salesCount.toLocaleString("en-AU") + " completed sale(s) · 35% employee-view allocation");
    text(document.getElementById("owner-last-rate"), summary.last_fx_rate ? formatRate(summary.last_fx_rate) + " · Latest completed sale " + formatDate(summary.last_sale_at) : "Exchange rate will appear after the first completed sale.");
  }

  async function loadEntries(append) {
    var start = append ? entryOffset : 0;
    var result = await client.from("vr_customer_entries")
      .select("id,created_at,form_type,order_reference,customer_name,customer_email,customer_phone,registration_or_vin,vehicle_type,vehicle_name,enquiry_type,message,company_name,country,street_address,city,state,postcode,amount_aud,currency,payment_status,details,payment_confirmed_at,payment_confirmed_by,deleted_at,deleted_by_name")
      .order("created_at", { ascending: false })
      .range(start, start + PAGE_SIZE - 1);
    if (result.error) throw result.error;
    var page = result.data || [];
    entries = append ? entries.concat(page) : page;
    entryOffset = entries.length;
    var button = document.getElementById("owner-load-more-entries");
    if (button) button.classList.toggle("hidden", page.length < PAGE_SIZE);
    renderEntries();
  }

  async function loadSales(append) {
    var start = append ? salesOffset : 0;
    var result = await client.from("vr_sales_ledger")
      .select("id,entry_id,confirmed_by,confirmed_by_name,confirmed_at,order_reference,customer_name,customer_email,vehicle_name,registration_or_vin,gross_aud,fx_rate_pkr_per_aud,gross_pkr,withdrawal_fee_percent,withdrawal_fee_aud,withdrawal_fee_pkr,net_after_fee_aud,employee_reward_pkr,employee_reward_aud,company_net_aud,company_net_pkr,employee_view_charge_percent,employee_view_charge_aud,employee_view_charge_pkr,employee_view_company_net_aud,employee_view_company_net_pkr")
      .order("confirmed_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + PAGE_SIZE - 1);
    if (result.error) throw result.error;
    var page = result.data || [];
    sales = append ? sales.concat(page) : page;
    salesOffset = sales.length;
    var button = document.getElementById("owner-load-more-sales");
    if (button) button.classList.toggle("hidden", page.length < PAGE_SIZE);
    renderSales();
  }

  async function loadAdjustments(append) {
    var start = append ? adjustmentOffset : 0;
    var result = await client.from("vr_balance_adjustments")
      .select("id,target_user_id,target_display_name,amount_pkr,reason,created_by,created_by_name,balance_after_pkr,created_at")
      .order("created_at", { ascending: false })
      .range(start, start + PAGE_SIZE - 1);
    if (result.error) throw result.error;
    var page = result.data || [];
    adjustments = append ? adjustments.concat(page) : page;
    adjustmentOffset = adjustments.length;
    var button = document.getElementById("owner-load-more-adjustments");
    if (button) button.classList.toggle("hidden", page.length < PAGE_SIZE);
    renderAdjustments();
  }

  async function loadOwnerData() {
    if (!client || dataBusy) return;
    dataBusy = true;
    setOwnerLoadStatus("Refreshing customer entries, sales, balances and adjustment history…", false);
    try {
      await loadProfiles();
      await Promise.all([loadSummary(), loadEntries(false), loadSales(false), loadAdjustments(false)]);
      renderEntries();
      renderSales();
      renderAdjustments();
      setOwnerLoadStatus("Company data refreshed · " + formatDate(new Date().toISOString()), false);
    } catch (error) {
      setOwnerLoadStatus(safePanelError(error, "Some company data could not be loaded. Use Refresh all to retry."), true);
      setToast(safePanelError(error, "Company data could not be loaded. Use Refresh all to retry."), true);
    } finally {
      dataBusy = false;
    }
  }

  function mergeNewestRows(existing, latest, timeField) {
    var byId = new Map();
    (latest || []).forEach(function (row) { byId.set(row.id, row); });
    (existing || []).forEach(function (row) { if (!byId.has(row.id)) byId.set(row.id, row); });
    return Array.from(byId.values()).sort(function (a, b) {
      return new Date(b[timeField] || 0).getTime() - new Date(a[timeField] || 0).getTime();
    });
  }

  async function refreshOwnerLiveData() {
    if (!client || !currentProfile || dataBusy || liveRefreshBusy || adjustBusy) return;
    if (modalBackdrop && !modalBackdrop.classList.contains("hidden")) return;
    liveRefreshBusy = true;
    try {
      var results = await Promise.all([
        client.from("vr_customer_entries")
          .select("id,created_at,form_type,order_reference,customer_name,customer_email,customer_phone,registration_or_vin,vehicle_type,vehicle_name,enquiry_type,message,company_name,country,street_address,city,state,postcode,amount_aud,currency,payment_status,details,payment_confirmed_at,payment_confirmed_by,deleted_at,deleted_by_name")
          .order("created_at", { ascending: false }).range(0, PAGE_SIZE - 1),
        client.from("vr_sales_ledger")
          .select("id,entry_id,confirmed_by,confirmed_by_name,confirmed_at,order_reference,customer_name,customer_email,vehicle_name,registration_or_vin,gross_aud,fx_rate_pkr_per_aud,gross_pkr,withdrawal_fee_percent,withdrawal_fee_aud,withdrawal_fee_pkr,net_after_fee_aud,employee_reward_pkr,employee_reward_aud,company_net_aud,company_net_pkr,employee_view_charge_percent,employee_view_charge_aud,employee_view_charge_pkr,employee_view_company_net_aud,employee_view_company_net_pkr")
          .order("confirmed_at", { ascending: false }).order("id", { ascending: false }).range(0, PAGE_SIZE - 1),
        client.from("vr_balance_adjustments")
          .select("id,target_user_id,target_display_name,amount_pkr,reason,created_by,created_by_name,balance_after_pkr,created_at")
          .order("created_at", { ascending: false }).range(0, PAGE_SIZE - 1)
      ]);
      results.forEach(function (result) { if (result.error) throw result.error; });
      entries = mergeNewestRows(entries, results[0].data || [], "created_at");
      sales = mergeNewestRows(sales, results[1].data || [], "confirmed_at");
      adjustments = mergeNewestRows(adjustments, results[2].data || [], "created_at");
      var moreEntries = document.getElementById("owner-load-more-entries");
      var moreSales = document.getElementById("owner-load-more-sales");
      var moreAdjustments = document.getElementById("owner-load-more-adjustments");
      if (moreEntries) moreEntries.classList.toggle("hidden", (results[0].data || []).length < PAGE_SIZE && entries.length <= (results[0].data || []).length);
      if (moreSales) moreSales.classList.toggle("hidden", (results[1].data || []).length < PAGE_SIZE && sales.length <= (results[1].data || []).length);
      if (moreAdjustments) moreAdjustments.classList.toggle("hidden", (results[2].data || []).length < PAGE_SIZE && adjustments.length <= (results[2].data || []).length);
      entryOffset = entries.length;
      salesOffset = sales.length;
      adjustmentOffset = adjustments.length;
      await loadSummary();
      renderEntries();
      renderSales();
      renderAdjustments();
      setOwnerLoadStatus("Live sync active · last checked " + formatDate(new Date().toISOString()), false);
    } catch (error) {
      setOwnerLoadStatus("Live sync will retry. Use Refresh all if data does not update.", true);
    } finally {
      liveRefreshBusy = false;
    }
  }

  function typeLabel(type) {
    return ({
      vehicle_request: "Vehicle request",
      contact: "Contact enquiry",
      checkout: "Checkout details",
      express_checkout: "Express checkout"
    })[type] || String(type || "Customer form");
  }

  function entryStatus(entry) {
    if (entry.deleted_at) return { label: "Deleted history", className: "is-deleted" };
    if (entry.payment_confirmed_at || entry.payment_status === "Payment Confirmation Completed ✅") return { label: "Payment completed", className: "is-complete" };
    if (entry.form_type === "contact") return { label: "Enquiry", className: "" };
    return { label: entry.payment_status || "Pending payment", className: "is-pending" };
  }

  function confirmedEmployee(entry) {
    if (!entry.payment_confirmed_by) return "Not assigned";
    var profile = employeeById[entry.payment_confirmed_by];
    return profile ? profile.display_name : (entry.payment_confirmed_at ? "Staff account" : "Not assigned");
  }

  function renderSales() {
    if (!salesBody) return;
    var countNode = document.getElementById("owner-sales-count");
    text(countNode, Number(summary.completed_sales_count || 0).toLocaleString("en-AU") + " sales");
    if (!sales.length) {
      salesBody.innerHTML = '<tr><td colspan="10" class="vv-owner-empty">No completed sales yet. Confirmed orders will be recorded here.</td></tr>';
      return;
    }
    salesBody.innerHTML = sales.map(function (sale) {
      var fee = Number(sale.withdrawal_fee_percent || 30);
      var employeeViewFee = Number(sale.employee_view_charge_percent || 35);
      return '<tr>' +
        '<td>' + escapeHtml(formatDate(sale.confirmed_at)) + '</td>' +
        '<td><span class="vv-owner-pill">' + escapeHtml(sale.confirmed_by_name || (employeeById[sale.confirmed_by] && employeeById[sale.confirmed_by].display_name) || "Staff") + '</span></td>' +
        '<td><strong>' + escapeHtml(sale.customer_name || "Customer") + '</strong><small>' + escapeHtml(sale.customer_email || "") + '</small><small>' + escapeHtml(sale.vehicle_name || "Vehicle not supplied") + '</small></td>' +
        '<td>' + escapeHtml(sale.order_reference || "No reference") + '<small>' + escapeHtml(sale.registration_or_vin || "") + '</small></td>' +
        '<td class="vv-owner-number">' + escapeHtml(formatAud(sale.gross_aud)) + '<small>' + escapeHtml(formatPkr(sale.gross_pkr)) + '</small></td>' +
        '<td><span class="vv-owner-bad">' + escapeHtml(formatAud(sale.withdrawal_fee_aud)) + '</span><small>' + escapeHtml(fee.toFixed(0) + "% owner ledger · " + formatPkr(sale.withdrawal_fee_pkr)) + '</small></td>' +
        '<td><span class="vv-owner-bad">' + escapeHtml(formatAud(sale.employee_view_charge_aud)) + '</span><small>' + escapeHtml(employeeViewFee.toFixed(0) + "% employee view · " + formatPkr(sale.employee_view_charge_pkr)) + '</small></td>' +
        '<td>' + escapeHtml(formatPkr(sale.employee_reward_pkr)) + '<small>' + escapeHtml(formatAud(sale.employee_reward_aud)) + '</small></td>' +
        '<td class="vv-owner-good">' + escapeHtml(formatAud(sale.company_net_aud)) + '<small>' + escapeHtml(formatPkr(sale.company_net_pkr)) + '</small></td>' +
        '<td class="vv-owner-good">' + escapeHtml(formatAud(sale.employee_view_company_net_aud)) + '<small>' + escapeHtml(formatPkr(sale.employee_view_company_net_pkr)) + '</small></td>' +
      '</tr>';
    }).join("");
  }

  function renderSubmittedDetails(details) {
    if (!details || typeof details !== "object" || Array.isArray(details)) return "";
    var keys = Object.keys(details);
    if (!keys.length) return "";
    var rows = keys.map(function (key) {
      var value = details[key];
      var shown = value && typeof value === "object" ? JSON.stringify(value) : String(value == null ? "" : value);
      return '<div><span>' + escapeHtml(key.replace(/_/g, " ")) + '</span><strong>' + escapeHtml(shown || "Not supplied") + '</strong></div>';
    }).join("");
    return '<details class="vv-owner-entry-detail"><summary>All submitted fields (' + keys.length + ')</summary><div class="vv-owner-entry-detail-grid">' + rows + '</div></details>';
  }

  function renderEntries() {
    if (!entriesBody) return;
    var query = String(entrySearch ? entrySearch.value : "").trim().toLowerCase();
    var filter = entryFilter ? entryFilter.value : "all";
    var filtered = entries.filter(function (entry) {
      var status = entryStatus(entry);
      if (filter === "deleted" && !entry.deleted_at) return false;
      if (filter === "pending" && (entry.deleted_at || entry.form_type === "contact" || entry.payment_confirmed_at)) return false;
      if (filter === "completed" && (entry.deleted_at || !entry.payment_confirmed_at)) return false;
      if (filter === "contact" && entry.form_type !== "contact") return false;
      if (filter !== "all" && filter !== "deleted" && filter !== "pending" && filter !== "completed" && filter !== "contact") return false;
      var searchable = [
        entry.customer_name, entry.customer_email, entry.customer_phone,
        entry.registration_or_vin, entry.vehicle_name, entry.vehicle_type,
        entry.order_reference, entry.enquiry_type, entry.message,
        entry.payment_status, confirmedEmployee(entry), entry.city,
        entry.state, entry.postcode, entry.company_name
      ].join(" ").toLowerCase();
      return !query || searchable.includes(query);
    });
    var countNode = document.getElementById("owner-entries-count");
    text(countNode, Number(summary.all_entries_including_deleted || 0).toLocaleString("en-AU") + " total · " + entries.length.toLocaleString("en-AU") + " loaded");
    if (!filtered.length) {
      entriesBody.innerHTML = '<tr><td colspan="7" class="vv-owner-empty">' + (entries.length ? "No loaded records match your search or filter." : "No customer entries have been recorded.") + '</td></tr>';
      return;
    }
    entriesBody.innerHTML = filtered.map(function (entry) {
      var status = entryStatus(entry);
      var vehicle = [entry.vehicle_type, entry.vehicle_name, entry.registration_or_vin ? "VIN/rego: " + entry.registration_or_vin : ""].filter(Boolean).join(" · ");
      var detail = [entry.city, entry.state, entry.postcode, entry.country].filter(Boolean).join(", ");
      return '<tr>' +
        '<td>' + escapeHtml(formatDate(entry.created_at)) + (entry.deleted_at ? '<small>Removed ' + escapeHtml(formatDate(entry.deleted_at)) + '</small>' : '') + '</td>' +
        '<td><strong>' + escapeHtml(entry.customer_name || "Customer") + '</strong><small>' + escapeHtml(entry.customer_email || "") + '</small><small>' + escapeHtml(entry.customer_phone || "") + '</small>' + (detail ? '<small>' + escapeHtml(detail) + '</small>' : '') + '</td>' +
        '<td>' + escapeHtml(vehicle || "Vehicle details not supplied") + (entry.company_name ? '<small>' + escapeHtml(entry.company_name) + '</small>' : '') + '</td>' +
        '<td>' + escapeHtml(entry.order_reference || "No reference") + '<small>' + escapeHtml(formatAud(entry.amount_aud) + " " + (entry.currency || "AUD")) + '</small></td>' +
        '<td>' + escapeHtml(typeLabel(entry.form_type)) + (entry.enquiry_type ? '<small>' + escapeHtml(entry.enquiry_type) + '</small>' : '') + '</td>' +
        '<td><span class="vv-owner-pill ' + status.className + '">' + escapeHtml(status.label) + '</span>' + (entry.payment_confirmed_at ? '<small>Confirmed ' + escapeHtml(formatDate(entry.payment_confirmed_at)) + '</small>' : '') + (entry.message ? '<details class="vv-owner-entry-detail"><summary>View message / notes</summary><p>' + escapeHtml(entry.message) + '</p></details>' : '') + renderSubmittedDetails(entry.details) + '</td>' +
        '<td>' + escapeHtml(confirmedEmployee(entry)) + (entry.deleted_by_name ? '<small>Hidden by ' + escapeHtml(entry.deleted_by_name) + '</small>' : '') + '</td>' +
      '</tr>';
    }).join("");
  }

  function renderAdjustments() {
    if (!adjustmentsBody) return;
    var countNode = document.getElementById("owner-adjustments-count");
    text(countNode, Number(summary.balance_adjustments_count || adjustments.length).toLocaleString("en-AU") + " adjustments");
    if (!adjustments.length) {
      adjustmentsBody.innerHTML = '<tr><td colspan="6" class="vv-owner-empty">No manual balance changes have been recorded. Each future adjustment will appear here with the reason and timestamp.</td></tr>';
      return;
    }
    adjustmentsBody.innerHTML = adjustments.map(function (item) {
      var amount = Number(item.amount_pkr || 0);
      return '<tr>' +
        '<td>' + escapeHtml(formatDate(item.created_at)) + '</td>' +
        '<td><strong>' + escapeHtml(item.target_display_name || (employeeById[item.target_user_id] && employeeById[item.target_user_id].display_name) || "Employee") + '</strong></td>' +
        '<td class="' + (amount >= 0 ? "vv-owner-good" : "vv-owner-bad") + '">' + escapeHtml(formatSignedPkr(amount)) + '</td>' +
        '<td class="vv-owner-number">' + escapeHtml(formatPkr(item.balance_after_pkr)) + '</td>' +
        '<td>' + escapeHtml(item.reason || "") + '</td>' +
        '<td>' + escapeHtml(item.created_by_name || "Owner") + '</td>' +
      '</tr>';
    }).join("");
  }

  function openAdjustment(employeeName, mode) {
    var profile = employeeByName[employeeName];
    if (!profile || !profile.user_id) {
      setToast("The selected employee account is not linked. Refresh the owner workspace and retry.", true);
      return;
    }
    activeAdjustmentEmployee = employeeName;
    focusBeforeModal = document.activeElement;
    targetInput.value = profile.user_id;
    modeInput.value = mode;
    amountInput.value = "";
    reasonInput.value = "";
    modalTitle.textContent = (mode === "plus" ? "Add balance for " : "Deduct balance from ") + employeeName;
    modalKicker.textContent = "Owner balance control · " + employeeName;
    document.getElementById("balance-modal-help").textContent =
      "Current balance: " + (employeeName === "Anas" ? formatPkr(summary.anas_balance_pkr) : formatPkr(summary.hammad_balance_pkr)) +
      ". Enter the amount and a clear reason. The employee will receive a notification with the reason.";
    confirmAdjustmentButton.textContent = mode === "plus" ? "Confirm addition" : "Confirm deduction";
    confirmAdjustmentButton.className = "vvo-primary vv-owner-confirm " + (mode === "minus" ? "is-deduct" : "is-add");
    setModalStatus("", "");
    modalBackdrop.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    amountInput.focus();
  }

  function closeAdjustment() {
    if (adjustBusy) return;
    modalBackdrop.classList.add("hidden");
    document.body.style.overflow = "";
    activeAdjustmentEmployee = null;
    if (adjustmentForm) adjustmentForm.reset();
    if (focusBeforeModal && typeof focusBeforeModal.focus === "function") focusBeforeModal.focus();
  }

  async function submitAdjustment(event) {
    event.preventDefault();
    if (adjustBusy || !currentProfile) return;
    if (!adjustmentForm.reportValidity()) return;
    var targetId = targetInput.value;
    var amount = Number(amountInput.value);
    var mode = modeInput.value;
    var reason = String(reasonInput.value || "").trim();
    if (!targetId || !activeAdjustmentEmployee) {
      setModalStatus("Choose a valid employee and retry.", "error");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
      setModalStatus("Enter a positive amount up to PKR 10,000,000.", "error");
      return;
    }
    if (reason.length < 5 || reason.length > 1000) {
      setModalStatus("Write a reason between 5 and 1,000 characters.", "error");
      return;
    }
    var signedAmount = Math.round(amount * 100) / 100;
    if (mode === "minus") signedAmount *= -1;
    adjustBusy = true;
    confirmAdjustmentButton.disabled = true;
    confirmAdjustmentButton.textContent = "Saving adjustment…";
    setModalStatus("Saving the adjustment and employee notification…", "");
    try {
      var result = await client.rpc("vr_adjust_employee_balance", {
        p_target_user_id: targetId,
        p_amount_pkr: signedAmount,
        p_reason: reason
      });
      if (result.error) throw result.error;
      var row = result.data || {};
      modalBackdrop.classList.add("hidden");
      document.body.style.overflow = "";
      setToast((row.target_display_name || activeAdjustmentEmployee) + " balance updated to " + formatPkr(row.balance_after_pkr) + ". Notification and audit record saved.", false);
      activeAdjustmentEmployee = null;
      if (adjustmentForm) adjustmentForm.reset();
      await loadOwnerData();
    } catch (error) {
      setModalStatus(safePanelError(error, "The balance adjustment failed. No change was confirmed. Check the amount and reason, then try again."), "error");
    } finally {
      adjustBusy = false;
      confirmAdjustmentButton.disabled = false;
      if (modeInput.value === "minus") confirmAdjustmentButton.textContent = "Confirm deduction";
      else confirmAdjustmentButton.textContent = "Confirm addition";
    }
  }

  function resetExpectedPhrase(scope) {
    return scope === "anas" ? "RESET ANAS" : scope === "hammad" ? "RESET HAMMAD" : scope === "company" ? "RESET COMPANY" : "";
  }

  function setResetModalStatus(message, kind) {
    if (!resetModalStatus) return;
    resetModalStatus.className = "vv-owner-reset-status vv-owner-reset-modal-status" + (kind ? " is-" + kind : "");
    text(resetModalStatus, message || "");
  }

  function openWorkspaceReset(scope) {
    if (!currentProfile || currentProfile.role !== "owner" || resetBusy || adjustBusy) {
      setToast("Verified Owner access is required to reset a workspace.", true);
      return;
    }
    var expected = resetExpectedPhrase(scope);
    if (!expected || !resetBackdrop || !resetForm) {
      setToast("The reset control is not configured correctly.", true);
      return;
    }
    activeResetScope = scope;
    resetForm.reset();
    text(resetExpected, expected);
    setResetModalStatus("", "");
    if (scope === "anas") {
      text(resetModalTitle, "Reset Anas panel?");
      text(resetModalHelp, "Anas’s older panel entries, sale list, balance, 35% charge total and adjustment/notification history will be hidden from his active workspace. The company balance and Hammad’s panel will remain unchanged. Historical database rows are preserved.");
    } else if (scope === "hammad") {
      text(resetModalTitle, "Reset Hammad panel?");
      text(resetModalHelp, "Hammad’s older panel entries, sale list, balance, 35% charge total and adjustment/notification history will be hidden from his active workspace. The company balance and Anas’s panel will remain unchanged. Historical database rows are preserved.");
    } else {
      text(resetModalTitle, "Reset the entire company?");
      text(resetModalHelp, "This will reset the active view for all employees and the Owner: balances and totals start from zero and all older entries, sales, 30%/35% charges, adjustments and notifications are hidden from every active panel. Historical database rows are preserved internally for audit/recovery.");
    }
    resetBackdrop.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    if (resetInput) resetInput.focus();
  }

  function closeWorkspaceReset(force) {
    if (resetBusy && force !== true) return;
    if (resetBackdrop) resetBackdrop.classList.add("hidden");
    document.body.style.overflow = "";
    activeResetScope = null;
    if (resetForm) resetForm.reset();
  }

  async function submitWorkspaceReset(event) {
    event.preventDefault();
    if (resetBusy || !currentProfile || currentProfile.role !== "owner") return;
    var scope = activeResetScope;
    var expected = resetExpectedPhrase(scope);
    var supplied = String(resetInput ? resetInput.value : "").trim().toUpperCase();
    if (!expected || supplied !== expected) {
      setResetModalStatus("The confirmation phrase does not match. Nothing has been reset.", "error");
      return;
    }
    resetBusy = true;
    if (resetConfirmButton) {
      resetConfirmButton.disabled = true;
      resetConfirmButton.textContent = "Resetting workspace…";
    }
    setResetModalStatus("Applying the reset marker and preserving the audit history…", "");
    text(document.getElementById("owner-reset-status"), "Reset requested. Waiting for the database to confirm…");
    try {
      var response = await client.rpc("vr_reset_workspace", {
        p_scope: scope,
        p_confirmation: supplied
      });
      if (response.error) throw response.error;
      var data = response.data || {};
      if (data.success !== true) throw new Error("The database did not confirm the reset.");
      closeWorkspaceReset(true);
      summary = {};
      entries = [];
      sales = [];
      adjustments = [];
      entryOffset = 0;
      salesOffset = 0;
      adjustmentOffset = 0;
      renderEntries();
      renderSales();
      renderAdjustments();
      var message = data.message || "Workspace reset complete. Previous records remain preserved internally.";
      text(document.getElementById("owner-reset-status"), message + " · " + formatDate(data.reset_at));
      setToast(message, false);
      await loadOwnerData();
    } catch (error) {
      setResetModalStatus(safePanelError(error, "Reset could not be confirmed. No successful reset was recorded. Please retry."), "error");
      text(document.getElementById("owner-reset-status"), "Reset was not confirmed. Existing active data has not been intentionally cleared.");
    } finally {
      resetBusy = false;
      if (resetConfirmButton) {
        resetConfirmButton.disabled = false;
        resetConfirmButton.textContent = "Confirm reset";
      }
    }
  }

  async function logout() {
    if (busy || adjustBusy || resetBusy) return;
    busy = true;
    try {
      if (entryRealtimeChannel && client) {
        try { await client.removeChannel(entryRealtimeChannel); } catch (_) {}
        entryRealtimeChannel = null;
      }
      if (client) await client.auth.signOut();
      currentProfile = null;
      if (ownerRefreshTimer) { window.clearInterval(ownerRefreshTimer); ownerRefreshTimer = null; }
      summary = {};
      employeeProfiles = [];
      employeeById = {};
      employeeByName = {};
      entries = [];
      sales = [];
      adjustments = [];
      entryOffset = 0;
      salesOffset = 0;
      adjustmentOffset = 0;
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
    var code = accessInput.value;
    if (!code) {
      setAuthStatus("Enter your Owner access code to continue.", true);
      return;
    }
    setAuthBusy(true, "Verifying…");
    setAuthStatus("Verifying Owner access securely…", false);
    try {
      await loadSupabase();
      var auth = await client.auth.signInWithPassword({ email: OWNER_EMAIL, password: code });
      accessInput.value = "";
      if (auth.error || !auth.data || !auth.data.user) throw new Error("Owner access code was not accepted. Check it and try again.");
      var profile = await verifyOwner(auth.data.user);
      setAuthBusy(false);
      await showApp(profile);
      setAuthStatus("", false);
    } catch (error) {
      setAuthStatus(friendlyOwnerSignInError(error), true);
    } finally {
      setAuthBusy(false);
    }
  });

  document.querySelectorAll('[data-action="balance-plus"]').forEach(function (button) {
    button.addEventListener("click", function () { openAdjustment(button.getAttribute("data-employee"), "plus"); });
  });
  document.querySelectorAll('[data-action="balance-minus"]').forEach(function (button) {
    button.addEventListener("click", function () { openAdjustment(button.getAttribute("data-employee"), "minus"); });
  });
  adjustmentForm.addEventListener("submit", submitAdjustment);
  if (resetForm) resetForm.addEventListener("submit", submitWorkspaceReset);
  document.querySelectorAll("[data-reset-scope]").forEach(function (button) {
    button.addEventListener("click", function () { openWorkspaceReset(button.getAttribute("data-reset-scope")); });
  });
  var resetCloseButton = document.getElementById("workspace-reset-close");
  var resetCancelButton = document.getElementById("workspace-reset-cancel");
  if (resetCloseButton) resetCloseButton.addEventListener("click", function () { closeWorkspaceReset(); });
  if (resetCancelButton) resetCancelButton.addEventListener("click", function () { closeWorkspaceReset(); });
  if (resetBackdrop) resetBackdrop.addEventListener("click", function (event) {
    if (event.target === resetBackdrop) closeWorkspaceReset();
  });
  document.getElementById("balance-modal-close").addEventListener("click", closeAdjustment);
  document.getElementById("balance-modal-cancel").addEventListener("click", closeAdjustment);
  modalBackdrop.addEventListener("click", function (event) {
    if (event.target === modalBackdrop) closeAdjustment();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && modalBackdrop && !modalBackdrop.classList.contains("hidden")) closeAdjustment();
    if (event.key === "Escape" && resetBackdrop && !resetBackdrop.classList.contains("hidden")) closeWorkspaceReset();
  });

  document.getElementById("owner-refresh-button").addEventListener("click", function () {
    var button = this;
    if (button.disabled || adjustBusy) return;
    button.disabled = true;
    button.classList.add("is-refreshing");
    setOwnerLoadStatus("Reloading the complete owner workspace…", false);
    window.setTimeout(function () { window.location.reload(); }, 120);
  });
  document.getElementById("owner-logout-button").addEventListener("click", logout);
  document.getElementById("owner-load-more-entries").addEventListener("click", async function () {
    var button = this; button.disabled = true;
    try { await loadEntries(true); } catch (error) { setToast("Older entries could not be loaded. Try Refresh all.", true); }
    finally { button.disabled = false; }
  });
  document.getElementById("owner-load-more-sales").addEventListener("click", async function () {
    var button = this; button.disabled = true;
    try { await loadSales(true); } catch (error) { setToast("Older sales could not be loaded. Try Refresh all.", true); }
    finally { button.disabled = false; }
  });
  document.getElementById("owner-load-more-adjustments").addEventListener("click", async function () {
    var button = this; button.disabled = true;
    try { await loadAdjustments(true); } catch (error) { setToast("Older balance changes could not be loaded. Try Refresh all.", true); }
    finally { button.disabled = false; }
  });
  if (entrySearch) entrySearch.addEventListener("input", renderEntries);
  if (entryFilter) entryFilter.addEventListener("change", renderEntries);

  document.querySelectorAll("[data-owner-nav]").forEach(function (link) {
    link.addEventListener("click", function () {
      document.querySelectorAll("[data-owner-nav]").forEach(function (item) {
        item.classList.remove("active");
        item.removeAttribute("aria-current");
      });
      link.classList.add("active");
      link.setAttribute("aria-current", "page");
    });
  });

  async function boot() {
    if (!authScreen || !appScreen || !loginForm || !entriesBody || !salesBody || !adjustmentsBody) {
      setAuthStatus("The Owner workspace could not be initialised. Refresh and retry.", true);
      return;
    }
    try {
      await loadSupabase();
      var session = await client.auth.getSession();
      var current = session && session.data && session.data.session;
      if (current) {
        var profile = await verifyOwner(current.user);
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