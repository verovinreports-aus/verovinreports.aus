(function () {
  "use strict";

  var client = null;
  var context = null;
  var root = null;
  var items = [];
  var busy = false;
  var loadBusy = false;
  var refreshTimer = null;
  var modal = null;
  var modalForm = null;
  var editorFields = null;
  var editorStatus = null;
  var searchNode = null;
  var scopeFilterNode = null;

  function q(selector, parent) { return (parent || document).querySelector(selector); }
  function qa(selector, parent) { return Array.prototype.slice.call((parent || document).querySelectorAll(selector)); }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>\"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  function human(value) {
    var s = String(value || "");
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : "—";
  }
  function statusName(value) {
    return ({ available: "Available", booked: "Booked", duplicate: "Duplicate", suspended: "Suspended", expired: "Expired" })[value] || human(value);
  }
  function scopeName(value) {
    return ({ anas: "Anas only", hammad: "Hammad only", both: "Both · shared" })[value] || "Shared";
  }
  function typeName(value, platform) {
    if (value === "account") {
      return ({ facebook: "Facebook Account", instagram: "Instagram Account", google: "Google / Gmail Account", tiktok: "TikTok Account", x: "X / Twitter Account", other: "Other Account" })[platform || "other"] || "Account";
    }
    return ({ message: "Custom message", content: "Custom content" })[value] || "Content";
  }
  function platformTitle(value) {
    return ({
      facebook_account: "Facebook Account",
      instagram_account: "Instagram Account",
      google_account: "Google / Gmail Account",
      tiktok_account: "TikTok Account",
      x_account: "X / Twitter Account",
      other_account: "Other Account",
      message: "Custom Message",
      content: "Custom Content"
    })[value] || "New Content";
  }
  function itemTypeFromSelection(value) {
    return String(value || "").endsWith("_account") ? "account" : value;
  }
  function platformFromSelection(value) {
    return String(value || "").endsWith("_account") ? String(value).slice(0, -8) : "other";
  }
  function dateText(value) {
    if (!value) return "Not recorded";
    try {
      return new Date(value).toLocaleString("en-AU", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit", timeZone: "Australia/Sydney", timeZoneName: "short"
      });
    } catch (_) { return String(value); }
  }
  function expiryValue(value) {
    if (!value) return "";
    var d = new Date(value);
    if (isNaN(d.getTime())) return "";
    var local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }
  function getItem(id) {
    return items.find(function (item) { return String(item.id) === String(id); }) || null;
  }
  function isOwner() { return !!(context && context.role === "owner" && context.profile && context.profile.display_name === "Owner"); }
  function isEmployee() { return !!(context && context.role === "employee" && context.profile && (context.profile.display_name === "Anas" || context.profile.display_name === "Hammad")); }
  function effectivelyArchived(item) {
    return !!(item.removed_at || item.status === "expired" || (item.expires_at && new Date(item.expires_at).getTime() <= Date.now()));
  }
  function toast(message, isError) {
    var node = q("#vv-content-toast", root || document);
    if (!node) return;
    node.textContent = message || "";
    node.className = "vvci-toast" + (message ? " is-visible" : "") + (isError ? " is-error" : "");
  }
  function setStatus(message, isError) {
    var node = q("#vv-content-status", root || document);
    if (!node) return;
    node.textContent = message || "";
    node.className = "vvci-status" + (isError ? " is-error" : "");
  }
  function safePanelError(error, fallback) {
    var message = String(error && error.message || "");
    if (!message) return fallback;
    if (/supabase|web3forms|postgrest|pgrst|postgres(?:ql)?|schema cache|rest api|api key|jwt|permission denied|failed to fetch|network error|http\s*[45]\d\d|could not find the function|does not exist|row[- ]level security/i.test(message)) {
      return fallback;
    }
    return message;
  }
  function statusClass(value) {
    return "vvci-badge vvci-status-" + String(value || "available").replace(/[^a-z]/g, "");
  }

  function ensureModal() {
    if (modal) return;
    var backdrop = document.createElement("div");
    backdrop.className = "vvci-modal-backdrop";
    backdrop.id = "vvci-editor-backdrop";
    backdrop.innerHTML =
      '<section class="vvci-modal" role="dialog" aria-modal="true" aria-labelledby="vvci-editor-title">' +
        '<button type="button" class="vvci-modal-close" data-vvci-close aria-label="Close content editor">×</button>' +
        '<p class="vvo-kicker">Owner-only content controls</p>' +
        '<h2 id="vvci-editor-title">Add Content / Message</h2>' +
        '<p class="vvci-modal-intro">Assign content to Anas, Hammad, or both. Account fields are encrypted in the database; only the Owner and assigned employee(s) can open them.</p>' +
        '<form id="vvci-editor-form">' +
          '<input type="hidden" id="vvci-item-id" value="">' +
          '<label class="vvci-label" for="vvci-title">Title</label>' +
          '<input class="vvci-input" id="vvci-title" maxlength="180" required placeholder="e.g. Facebook account #1">' +
          '<div class="vvci-form-grid">' +
            '<div><label class="vvci-label" for="vvci-type">What are you adding?</label><select class="vvci-input" id="vvci-type"><option value="facebook_account">Facebook Account</option><option value="instagram_account">Instagram Account</option><option value="google_account">Google / Gmail Account</option><option value="tiktok_account">TikTok Account</option><option value="x_account">X / Twitter Account</option><option value="other_account">Other Account</option><option value="message">Custom Message</option><option value="content">Custom Content</option></select></div>' +
            '<div><label class="vvci-label" for="vvci-scope">Show in which panel?</label><select class="vvci-input" id="vvci-scope"><option value="both">Both · shared and status syncs</option><option value="anas">Anas only</option><option value="hammad">Hammad only</option></select></div>' +
          '</div>' +
          '<div id="vvci-body-wrap"><label class="vvci-label" for="vvci-body">Message / content</label><textarea class="vvci-input vvci-textarea" id="vvci-body" rows="5" maxlength="20000" placeholder="Write the content that should appear in the assigned panel…"></textarea></div>' +
          '<div id="vvci-fields-wrap"><div class="vvci-fields-head"><div><label class="vvci-label">Account fields</label><p>Choose any field names you like. Username, phone and password are suggested starters; you can add or remove fields.</p></div><button type="button" class="vvci-outline-button" id="vvci-add-field">＋ Add field</button></div><div id="vvci-editor-fields"></div><p class="vvci-small-help">Values accept free-form text. Passwords and all custom account-field values are encrypted before they are saved.</p></div>' +
          '<label class="vvci-label" for="vvci-expiry">Optional expiry date and time</label>' +
          '<input class="vvci-input" id="vvci-expiry" type="datetime-local">' +
          '<p id="vvci-editor-status" class="vvci-editor-status" role="status" aria-live="polite"></p>' +
          '<div class="vvci-modal-actions"><button type="button" class="vvci-outline-button" data-vvci-close>Cancel</button><button type="submit" class="vvci-primary-button" id="vvci-save-button">Save content</button></div>' +
        '</form>' +
      '</section>';
    document.body.appendChild(backdrop);
    modal = backdrop;
    modalForm = q("#vvci-editor-form", modal);
    editorFields = q("#vvci-editor-fields", modal);
    editorStatus = q("#vvci-editor-status", modal);

    qa("[data-vvci-close]", modal).forEach(function (button) {
      button.addEventListener("click", closeEditor);
    });
    modal.addEventListener("click", function (event) {
      if (event.target === modal) closeEditor();
    });
    q("#vvci-add-field", modal).addEventListener("click", function () {
      if (qa(".vvci-editor-field", editorFields).length >= 20) {
        editorStatus.textContent = "You can add up to 20 fields per account.";
        return;
      }
      addEditorField("", "", "text");
    });
    q("#vvci-type", modal).addEventListener("change", function () {
      var titleNode = q("#vvci-title", modal);
      var oldDefault = modal.dataset.defaultTitle || "";
      var nextDefault = platformTitle(this.value);
      if (!titleNode.value.trim() || titleNode.value === oldDefault) titleNode.value = nextDefault;
      modal.dataset.defaultTitle = nextDefault;
      updateEditorType();
    });
    editorFields.addEventListener("click", function (event) {
      var removeButton = event.target.closest(".vvci-remove-field");
      if (removeButton) {
        var row = removeButton.closest(".vvci-editor-field");
        if (row) row.remove();
      }
    });
    modalForm.addEventListener("submit", submitEditor);
  }

  function addEditorField(label, value, kind) {
    var row = document.createElement("div");
    row.className = "vvci-editor-field";
    row.innerHTML =
      '<div class="vvci-field-label-wrap"><label class="vvci-label">Field label</label><input class="vvci-input" data-vvci-field-label maxlength="120" placeholder="e.g. Account username" value="' + esc(label) + '" required></div>' +
      '<div class="vvci-field-value-wrap"><label class="vvci-label">Value</label><textarea class="vvci-input vvci-field-value-input" data-vvci-field-value maxlength="10000" rows="2" placeholder="Enter any value…">' + esc(value) + '</textarea></div>' +
      '<div class="vvci-field-kind-wrap"><label class="vvci-label">Field type</label><select class="vvci-input" data-vvci-field-kind><option value="text"' + (kind !== "password" ? " selected" : "") + '>Text</option><option value="password"' + (kind === "password" ? " selected" : "") + '>Password</option></select></div>' +
      '<button type="button" class="vvci-remove-field" aria-label="Remove field" title="Remove field">×</button>';
    editorFields.appendChild(row);
    q("[data-vvci-field-label]", row).focus();
  }

  function updateEditorType() {
    if (!modal) return;
    var account = itemTypeFromSelection(q("#vvci-type", modal).value) === "account";
    q("#vvci-body-wrap", modal).classList.toggle("hidden", account);
    q("#vvci-fields-wrap", modal).classList.toggle("hidden", !account);
    if (account && !qa(".vvci-editor-field", editorFields).length) {
      addEditorField("Account username", "", "text");
      addEditorField("Phone number", "", "text");
      addEditorField("Password", "", "password");
    }
  }

  function openEditor(item) {
    if (!isOwner()) return;
    ensureModal();
    var row = item || {};
    q("#vvci-item-id", modal).value = row.id || "";
    var selection = row.item_type === "account" ? ((row.account_platform || "facebook") + "_account") : (row.item_type || "facebook_account");
    var defaultTitle = platformTitle(selection);
    q("#vvci-title", modal).value = row.title || defaultTitle;
    q("#vvci-type", modal).value = selection;
    modal.dataset.defaultTitle = defaultTitle;
    q("#vvci-scope", modal).value = row.target_scope || "both";
    q("#vvci-body", modal).value = row.body || "";
    q("#vvci-expiry", modal).value = expiryValue(row.expires_at);
    q("#vvci-editor-title", modal).textContent = item ? "Edit Content / Account" : "Add Content / Message";
    q("#vvci-save-button", modal).textContent = item ? "Save changes" : "Add content";
    editorStatus.textContent = "";
    editorFields.innerHTML = "";
    if (row.item_type === "account" && Array.isArray(row.fields) && row.fields.length) {
      row.fields.forEach(function (field) { addEditorField(field.label || "", field.value || "", field.kind || "text"); });
    } else if (!item || row.item_type === "account") {
      addEditorField("Account username", "", "text");
      addEditorField("Phone number", "", "text");
      addEditorField("Password", "", "password");
    }
    updateEditorType();
    modal.classList.add("is-open");
    document.body.classList.add("vvci-modal-open");
    window.setTimeout(function () { q("#vvci-title", modal).focus(); }, 30);
  }

  function closeEditor() {
    if (!modal) return;
    modal.classList.remove("is-open");
    document.body.classList.remove("vvci-modal-open");
  }

  async function submitEditor(event) {
    event.preventDefault();
    if (!isOwner() || busy) return;
    var itemId = q("#vvci-item-id", modal).value || null;
    var selectedType = q("#vvci-type", modal).value;
    var itemType = itemTypeFromSelection(selectedType);
    var accountPlatform = platformFromSelection(selectedType);
    var fields = [];
    if (itemType === "account") {
      qa(".vvci-editor-field", editorFields).forEach(function (row) {
        fields.push({
          label: q("[data-vvci-field-label]", row).value.trim(),
          value: q("[data-vvci-field-value]", row).value,
          kind: q("[data-vvci-field-kind]", row).value
        });
      });
      fields = fields.filter(function (field) { return !!field.label; });
      if (!fields.length) {
        editorStatus.textContent = "Add at least one account field.";
        return;
      }
    }
    var body = q("#vvci-body", modal).value;
    if (itemType !== "account" && !body.trim()) {
      editorStatus.textContent = "Write the message or content before saving.";
      return;
    }
    var expiryInput = q("#vvci-expiry", modal).value;
    var expiresAt = null;
    if (expiryInput) {
      var expiryDate = new Date(expiryInput);
      if (isNaN(expiryDate.getTime()) || expiryDate.getTime() <= Date.now()) {
        editorStatus.textContent = "Choose an expiry date and time in the future, or leave it blank.";
        return;
      }
      expiresAt = expiryDate.toISOString();
    }
    busy = true;
    q("#vvci-save-button", modal).disabled = true;
    editorStatus.textContent = "Saving securely…";
    try {
      var result = await client.rpc("vr_content_save", {
        p_item_id: itemId,
        p_title: q("#vvci-title", modal).value.trim(),
        p_item_type: itemType,
        p_target_scope: q("#vvci-scope", modal).value,
        p_platform: accountPlatform,
        p_body: body,
        p_fields: fields,
        p_expires_at: expiresAt
      });
      if (result.error) throw result.error;
      closeEditor();
      toast(itemId ? "Saved. Updated content is now synced to the assigned panel(s)." : "Added. The assigned panel(s) will show it automatically.", false);
      await loadItems(true);
    } catch (error) {
      editorStatus.textContent = safePanelError(error, "Could not save this item. Check the values and try again.");
    } finally {
      busy = false;
      if (q("#vvci-save-button", modal)) q("#vvci-save-button", modal).disabled = false;
    }
  }

  function accountFieldLabel(field) {
    return String(field && field.label || "").trim();
  }

  function accountFieldHasValue(field) {
    return !!(field && field.value != null && String(field.value).length > 0);
  }

  function accountFieldIsPassword(field) {
    var label = accountFieldLabel(field).toLowerCase().replace(/[_-]+/g, " ");
    return !!(field && field.kind === "password") || /\bpassword\b|\bpasscode\b|\bpasswd\b|\bpwd\b/.test(label);
  }

  function accountLabelLooksLikeIdentifier(label) {
    var candidate = String(label || "").trim();
    if (!candidate || /\bpassword\b|\bpasscode\b|\bpasswd\b|\bpwd\b/i.test(candidate)) return false;
    if (/^\+?[\d\s().-]{6,}$/.test(candidate) && /\d{5,}/.test(candidate)) return true;
    if (/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(candidate)) return true;
    return /^[A-Z0-9._+-]{4,}$/i.test(candidate) && /[A-Z]/i.test(candidate) && /\d/.test(candidate);
  }

  function getAccountCopyValue(item, copyKind) {
    var fields = item && Array.isArray(item.fields) ? item.fields : [];
    if (copyKind === "password") {
      var passwordField = fields.find(function (field) {
        return accountFieldHasValue(field) && accountFieldIsPassword(field);
      });
      return passwordField ? String(passwordField.value) : "";
    }

    var identifierPattern = /\b(username|user name|user id|uid|account id|account name|login|email|gmail|identifier|handle|screen name|phone|mobile|number|contact|whatsapp|telephone|tel no|cell)\b/i;
    var namedIdentifiers = fields.filter(function (field) {
      var label = accountFieldLabel(field).replace(/[_-]+/g, " ");
      return accountFieldHasValue(field) && identifierPattern.test(label) && !/\bpassword\b|\bpasscode\b|\bpasswd\b|\bpwd\b/i.test(label);
    });
    if (namedIdentifiers.length > 1) {
      return namedIdentifiers.map(function (field) {
        return accountFieldLabel(field) + ": " + String(field.value);
      }).join("\n");
    }
    if (namedIdentifiers.length === 1) return String(namedIdentifiers[0].value);

    // Legacy account entries sometimes put the numeric username/phone in the field label,
    // while the field value itself contains the password. Copy that label as the identifier.
    var labelIdentifier = fields.find(function (field) {
      return accountFieldHasValue(field) && accountLabelLooksLikeIdentifier(accountFieldLabel(field));
    });
    if (labelIdentifier) return accountFieldLabel(labelIdentifier);

    var otherTextField = fields.find(function (field) {
      return accountFieldHasValue(field) && !accountFieldIsPassword(field);
    });
    return otherTextField ? String(otherTextField.value) : "";
  }

  function renderField(field, index, item) {
    var label = accountFieldLabel(field) || "Field";
    var value = field && field.value != null ? String(field.value) : "";
    var passwordField = accountFieldIsPassword(field);
    return '<div class="vvci-account-field">' +
      '<div class="vvci-account-field-copy"><span class="vvci-field-kind">' + (passwordField ? "PASSWORD" : "ACCOUNT DETAIL") + '</span><strong>' + esc(label) + '</strong><div class="vvci-field-value' + (passwordField ? " is-password" : "") + '">' + (value ? esc(value) : '<span class="vvci-empty-value">Not filled yet</span>') + '</div></div>' +
      '</div>';
  }

  function renderAccountCopyButtons(item) {
    var usernameNumber = getAccountCopyValue(item, "username-number");
    var password = getAccountCopyValue(item, "password");
    return '<div class="vvci-account-copy-actions">' +
      '<button type="button" class="vvci-copy-button" data-vvci-action="copy-account" data-vvci-copy-kind="username-number" data-vvci-item="' + esc(item.id) + '"' + (!usernameNumber ? " disabled" : "") + '>Copy Username/Number</button>' +
      '<button type="button" class="vvci-copy-button" data-vvci-action="copy-account" data-vvci-copy-kind="password" data-vvci-item="' + esc(item.id) + '"' + (!password ? " disabled" : "") + '>Copy Password</button>' +
      '</div>';
  }
  function renderHistory(item) {
    var history = Array.isArray(item.history) ? item.history : [];
    if (!history.length) return "";
    return '<details class="vvci-history"><summary>Progress history (' + history.length + ')</summary><ol>' + history.map(function (entry) {
      var action = String(entry.action || "").replace(/_/g, " ");
      return '<li><div class="vvci-history-top"><strong>' + esc(human(action)) + '</strong><time>' + esc(dateText(entry.created_at)) + '</time></div>' +
        '<span>' + esc(entry.actor_name || "Team member") + (entry.new_status ? " · " + esc(statusName(entry.new_status)) : "") + '</span>' +
        (entry.note ? '<p>' + esc(entry.note) + '</p>' : '') + '</li>';
    }).join("") + '</ol></details>';
  }

  function renderCard(item) {
    var owner = isOwner();
    var archived = effectivelyArchived(item);
    var status = item.status || "available";
    var statusText = archived ? (item.removed_at ? "Removed" : "Expired") : statusName(status);
    if (item.item_type !== "account" && status === "available") statusText = archived ? (item.removed_at ? "Removed" : "Expired") : "Active";
    var bookedInfo = item.booked_by_name ? '<span class="vvci-booking-note">Login By ' + esc(item.booked_by_name) + '</span>' : "";
    var fieldHtml = "";
    if (item.item_type === "account") {
      fieldHtml = '<div class="vvci-account-fields">' + (Array.isArray(item.fields) ? item.fields.map(function (field, index) { return renderField(field, index, item); }).join("") : "") + '</div>';
    } else {
      fieldHtml = '<div class="vvci-body-copy">' + esc(item.body || "").replace(/\r?\n/g, "<br>") + '</div>';
    }
    var accountCopyHtml = item.item_type === "account" ? renderAccountCopyButtons(item) : "";
    var noteHtml = item.status_note ? '<div class="vvci-progress-note"><span>Latest progress · ' + esc(item.updated_by_name || "Team") + '</span><p>' + esc(item.status_note) + '</p></div>' : '<div class="vvci-progress-note vvci-progress-empty"><span>Progress updates</span><p>No progress note saved yet.</p></div>';
    var employeeActions = "";
    if (!owner) {
      var currentId = context && context.profile ? context.profile.user_id : "";
      if (item.item_type === "account" && status === "available" && !archived) {
        employeeActions += '<button type="button" class="vvci-action vvci-action-primary" data-vvci-action="book" data-vvci-item="' + esc(item.id) + '">Book account</button>';
      }
      if (item.item_type === "account" && status === "booked" && String(item.booked_by || "") === String(currentId) && !archived) {
        employeeActions += '<button type="button" class="vvci-action vvci-action-outline" data-vvci-action="release" data-vvci-item="' + esc(item.id) + '">Release booking</button>';
      }
      if (item.item_type === "account" && !archived && status !== "expired") {
        employeeActions += '<button type="button" class="vvci-action vvci-action-warn" data-vvci-action="duplicate" data-vvci-item="' + esc(item.id) + '">Mark Duplicate</button>' +
          '<button type="button" class="vvci-action vvci-action-danger" data-vvci-action="suspended" data-vvci-item="' + esc(item.id) + '">Mark Suspended</button>';
      }
      if (!archived) {
        employeeActions += '<div class="vvci-note-editor"><label for="vvci-note-' + esc(item.id) + '">Add progress note <span>· shared with Owner</span></label><textarea id="vvci-note-' + esc(item.id) + '" data-vvci-note="' + esc(item.id) + '" maxlength="5000" rows="3" placeholder="e.g. ID already used, waiting for verification…">' + esc(item.status_note || "") + '</textarea><button type="button" class="vvci-action vvci-action-primary" data-vvci-action="save-note" data-vvci-item="' + esc(item.id) + '">Save progress</button></div>';
      }
    }
    var ownerActions = "";
    if (owner) {
      if (!item.removed_at) {
        ownerActions += '<button type="button" class="vvci-action vvci-action-outline" data-vvci-action="edit" data-vvci-item="' + esc(item.id) + '">Edit</button>';
        if (status === "duplicate" || status === "suspended" || status === "booked") {
          ownerActions += '<button type="button" class="vvci-action vvci-action-primary" data-vvci-action="set-available" data-vvci-item="' + esc(item.id) + '">Mark available</button>';
        }
        if (!archived) ownerActions += '<button type="button" class="vvci-action vvci-action-warn" data-vvci-action="expire" data-vvci-item="' + esc(item.id) + '">Expire</button>';
        ownerActions += '<button type="button" class="vvci-action vvci-action-danger" data-vvci-action="remove" data-vvci-item="' + esc(item.id) + '">Remove</button>';
      }
      if (archived) ownerActions += '<button type="button" class="vvci-action vvci-action-primary" data-vvci-action="restore" data-vvci-item="' + esc(item.id) + '">Reactivate / restore</button>';
      ownerActions += '<button type="button" class="vvci-action vvci-action-danger" data-vvci-action="delete" data-vvci-item="' + esc(item.id) + '">Delete permanently</button>';
    }

    return '<article class="vvci-card' + (archived ? ' is-archived' : '') + '" data-vvci-card="' + esc(item.id) + '">' +
      '<div class="vvci-card-head"><div class="vvci-card-title-wrap"><div class="vvci-card-kickers"><span class="vvci-type-tag">' + esc(typeName(item.item_type, item.account_platform)) + '</span><span class="vvci-target-tag">' + esc(scopeName(item.target_scope)) + '</span></div><h3>' + esc(item.title) + '</h3><p class="vvci-meta">Added ' + esc(dateText(item.created_at)) + ' · Last update ' + esc(dateText(item.updated_at)) + '</p></div>' +
      '<div class="vvci-card-status"><span class="' + statusClass(archived ? "expired" : status) + '">' + esc(statusText) + '</span>' + bookedInfo + (item.expires_at ? '<span class="vvci-expires">Expiry: ' + esc(dateText(item.expires_at)) + '</span>' : '') + '</div></div>' +
      fieldHtml + accountCopyHtml + noteHtml +
      (owner ? '<div class="vvci-owner-meta">Last changed by <strong>' + esc(item.updated_by_name || "Owner") + '</strong></div>' : '') +
      '<div class="vvci-card-actions">' + ownerActions + employeeActions + '</div>' +
      renderHistory(item) +
      '</article>';
  }

  function findStatusHistoryEvent(item, status) {
    var history = Array.isArray(item && item.history) ? item.history : [];
    return history.find(function (event) {
      return event && event.action === "status_changed" && event.new_status === status;
    }) || null;
  }

  function summarizeOwnerAccounts(sourceItems) {
    var summary = { booked: [], suspended: [], duplicate: [], other: [] };
    (Array.isArray(sourceItems) ? sourceItems : []).forEach(function (item) {
      if (!item || item.item_type !== "account" || effectivelyArchived(item)) return;
      var status = String(item.status || "available").toLowerCase();
      var history = Array.isArray(item.history) ? item.history : [];
      if (status === "booked") {
        var bookingEvent = findStatusHistoryEvent(item, "booked");
        summary.booked.push({ item: item, actor: item.booked_by_name || (bookingEvent && bookingEvent.actor_name) || "Unattributed", date: (bookingEvent && bookingEvent.created_at) || item.updated_at || item.created_at, note: (bookingEvent && bookingEvent.note) || "" });
        return;
      }
      if (status === "suspended" || status === "duplicate") {
        var statusEvent = findStatusHistoryEvent(item, status);
        summary[status].push({ item: item, actor: (statusEvent && statusEvent.actor_name) || "Unattributed", date: (statusEvent && statusEvent.created_at) || item.updated_at || item.created_at, note: (statusEvent && statusEvent.note) || "" });
        return;
      }
      var latest = history.length ? history[0] : null;
      var note = String(item.status_note || "").trim();
      if (status === "available" && note && latest && latest.action === "progress_updated" && latest.new_status === "available" && (latest.actor_name === "Anas" || latest.actor_name === "Hammad")) {
        summary.other.push({ item: item, actor: latest.actor_name, date: latest.created_at || item.updated_at || item.created_at, note: latest.note || note });
      }
    });
    return summary;
  }

  function renderOwnerStatusSummary(sourceItems) {
    var summaryRoot = q("#vvci-owner-status-summary", root || document);
    if (!summaryRoot || !isOwner()) return;
    var summary = summarizeOwnerAccounts(sourceItems);
    summaryRoot.classList.remove("hidden");
    ["booked", "suspended", "duplicate", "other"].forEach(function (key) {
      var records = summary[key] || [];
      var anasCount = records.filter(function (record) { return record.actor === "Anas"; }).length;
      var hammadCount = records.filter(function (record) { return record.actor === "Hammad"; }).length;
      var otherCount = records.length - anasCount - hammadCount;
      var totalNode = q('[data-vvci-summary-total="' + key + '"]', summaryRoot);
      var anasNode = q('[data-vvci-summary-anas="' + key + '"]', summaryRoot);
      var hammadNode = q('[data-vvci-summary-hammad="' + key + '"]', summaryRoot);
      var otherNode = q('[data-vvci-summary-other="' + key + '"]', summaryRoot);
      if (totalNode) totalNode.textContent = String(records.length);
      if (anasNode) anasNode.textContent = String(anasCount);
      if (hammadNode) hammadNode.textContent = String(hammadCount);
      if (otherNode) otherNode.textContent = String(otherCount);
      var listNode = q('[data-vvci-summary-activity="' + key + '"]', summaryRoot);
      if (!listNode) return;
      if (!records.length) {
        listNode.innerHTML = '<li class="vvci-summary-empty">No current records in this category.</li>';
        return;
      }
      listNode.innerHTML = records.slice(0, 4).map(function (record) {
        var item = record.item || {};
        var actor = record.actor || "Unattributed";
        var when = record.date ? dateText(record.date) : "Time not recorded";
        var note = String(record.note || "").trim();
        return '<li class="vvci-summary-activity-item"><div class="vvci-summary-activity-head"><strong>' + esc(item.title || "Account") + '</strong><span>By ' + esc(actor) + '</span></div><time>' + esc(when) + '</time>' + (note ? '<p>' + esc(note.length > 180 ? note.slice(0, 177) + "…" : note) + '</p>' : "") + '</li>';
      }).join("");
    });
  }

  function render() {
    if (!root) return;
    var list = q("#vv-content-list", root);
    if (!list) return;
    renderOwnerStatusSummary(items);
    var search = searchNode ? searchNode.value.trim().toLowerCase() : "";
    var filter = scopeFilterNode ? scopeFilterNode.value : "all";
    var shown = items.filter(function (item) {
      if (isOwner() && filter === "archived" && !effectivelyArchived(item)) return false;
      if (isOwner() && ["anas","hammad","both"].indexOf(filter) >= 0 && item.target_scope !== filter) return false;
      if (search) {
        var base = [item.title, item.body, item.status_note, item.target_scope, item.item_type].join(" ").toLowerCase();
        if (base.indexOf(search) < 0) return false;
      }
      return true;
    });
    var countNode = q("#vv-content-count", root);
    if (countNode) countNode.textContent = isOwner() ? (items.length + " item" + (items.length === 1 ? "" : "s")) : (items.length + " assigned");
    if (!shown.length) {
      list.innerHTML = '<div class="vvci-empty"><span class="vvci-empty-icon">✦</span><h3>' + (items.length ? "No matching items" : (isOwner() ? "No content has been added yet" : "Nothing assigned yet")) + '</h3><p>' + (items.length ? "Change the search or assignment filter." : (isOwner() ? "Use Add Content / Message to send a new account, message, or piece of content to the team." : "Accounts and messages assigned to you will appear here. Shared account statuses and progress notes sync with Owner.")) + '</p></div>';
      return;
    }
    list.innerHTML = shown.map(renderCard).join("");
  }

  async function loadItems(silent) {
    if (!client || !context || loadBusy) return;
    loadBusy = true;
    try {
      var result = await client.rpc("vr_content_list");
      if (result.error) throw result.error;
      items = Array.isArray(result.data) ? result.data : [];
      render();
      setStatus(items.length ? "Content synced · " + dateText(new Date().toISOString()) : (isOwner() ? "Ready to add your first item." : "Waiting for Owner to assign content."), false);
    } catch (error) {
      setStatus(safePanelError(error, "Could not load content. Refresh and try again."), true);
      if (!silent) toast("Content could not be refreshed. Check your connection and try again.", true);
    } finally {
      loadBusy = false;
    }
  }

  async function updateStatus(item, status, note) {
    if (!item || busy) return;
    if ((status === "duplicate" || status === "suspended") && String(note || "").trim().length < 3) {
      toast("Write a short reason in Add progress note before changing this status.", true);
      var node = q('[data-vvci-note="' + item.id + '"]', root);
      if (node) node.focus();
      return;
    }
    busy = true;
    try {
      var result = await client.rpc("vr_content_set_status", {
        p_item_id: item.id,
        p_status: status,
        p_note: String(note || "")
      });
      if (result.error) throw result.error;
      toast(status === "booked" ? "Booked by " + context.profile.display_name + ". The assigned panel(s) and Owner will see the same status." :
        status === "duplicate" ? "Marked Duplicate. The note is saved to this account's shared progress." :
        status === "suspended" ? "Marked Suspended. Owner and assigned panel(s) will see the update." :
        "Progress saved and synced.", false);
      await loadItems(true);
    } catch (error) {
      toast(safePanelError(error, "This update could not be saved. Refresh and try again."), true);
      await loadItems(true);
    } finally {
      busy = false;
    }
  }

  async function saveProgressNote(item, note) {
    if (!item || busy) return;
    var cleanNote = String(note || "").trim();
    if (!cleanNote) {
      toast("Write a progress note first, then save it.", true);
      var noteNode = q('[data-vvci-note="' + item.id + '"]', root);
      if (noteNode) noteNode.focus();
      return;
    }
    busy = true;
    try {
      var result = await client.rpc("vr_content_save_note", {
        p_item_id: item.id,
        p_note: cleanNote
      });
      if (result.error) throw result.error;
      toast("Progress saved and synced to Owner and all assigned panels.", false);
      await loadItems(true);
    } catch (error) {
      toast(safePanelError(error, "Progress note could not be saved. Refresh and try again."), true);
      await loadItems(true);
    } finally {
      busy = false;
    }
  }

  async function archiveItem(item, action) {
    if (!isOwner() || !item || busy) return;
    var prompt = action === "delete" ?
      "Permanently delete this item and its saved progress history? This cannot be undone." :
      action === "remove" ?
      "Remove this item from the employee panels? The item and progress history remain saved and can be restored by Owner." :
      action === "expire" ?
      "Expire this item now? It will disappear from staff panels, while its record remains in Owner history." :
      "Restore/reactivate this item and show it again in the assigned panel(s)?";
    if (!window.confirm(prompt)) return;
    busy = true;
    try {
      var result = await client.rpc("vr_content_archive", { p_item_id: item.id, p_action: action });
      if (result.error) throw result.error;
      toast(action === "delete" ? "Permanently deleted. Saved account fields and item history were removed." :
        action === "remove" ? "Removed from staff panels. Owner can restore it later." :
        action === "expire" ? "Expired. It is no longer shown to staff." : "Restored and reactivated.", false);
      await loadItems(true);
    } catch (error) {
      toast(safePanelError(error, "The item could not be updated. Please retry."), true);
    } finally {
      busy = false;
    }
  }

  async function copyAccountDetail(item, copyKind, button) {
    var value = getAccountCopyValue(item, copyKind);
    if (!value) {
      toast(copyKind === "password" ? "No password value is saved for this account." : "No username or number value is saved for this account.", true);
      return;
    }
    var previousText = button ? button.textContent : "";
    var copied = false;
    if (button) button.disabled = true;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        try {
          await navigator.clipboard.writeText(value);
          copied = true;
        } catch (_) { copied = false; }
      }
      if (!copied) {
        var temp = document.createElement("textarea");
        temp.value = value;
        temp.setAttribute("readonly", "");
        temp.setAttribute("aria-hidden", "true");
        temp.style.position = "fixed";
        temp.style.top = "-1000px";
        temp.style.left = "-1000px";
        temp.style.opacity = "0";
        document.body.appendChild(temp);
        try {
          temp.focus();
          temp.select();
          if (typeof temp.setSelectionRange === "function") temp.setSelectionRange(0, temp.value.length);
          copied = document.execCommand("copy") === true;
        } finally { temp.remove(); }
      }
      if (!copied) throw new Error("Clipboard copy was not accepted.");
      if (button) {
        button.textContent = "Copied!";
        button.classList.add("is-copied");
        window.setTimeout(function () {
          if (button && document.documentElement.contains(button)) {
            button.textContent = previousText;
            button.classList.remove("is-copied");
            button.disabled = false;
          }
        }, 1200);
      }
      toast(copyKind === "password" ? "Password copied to clipboard." : "Username / number copied to clipboard.", false);
    } catch (_) {
      if (button) button.disabled = false;
      toast("Copy could not be completed on this browser. Please try again or select the value and copy it manually.", true);
    }
  }
  function handleRootClick(event) {
    var button = event.target.closest("[data-vvci-action]");
    if (!button || !root.contains(button)) return;
    var action = button.getAttribute("data-vvci-action");
    var item = getItem(button.getAttribute("data-vvci-item"));
    if (action === "add") { openEditor(null); return; }
    if (!item && action !== "refresh") return;
    if (action === "edit") { openEditor(item); return; }
    if (action === "copy-account") { copyAccountDetail(item, button.getAttribute("data-vvci-copy-kind") || "username-number", button); return; }
    if (action === "remove" || action === "expire" || action === "restore" || action === "delete") {
      archiveItem(item, action === "restore" ? "restore" : action);
      return;
    }
    if (action === "set-available") {
      updateStatus(item, "available", "Owner reopened this item.");
      return;
    }
    var noteNode = q('[data-vvci-note="' + item.id + '"]', root);
    var note = noteNode ? noteNode.value : (item.status_note || "");
    if (action === "book") updateStatus(item, "booked", note);
    else if (action === "release") updateStatus(item, "available", note);
    else if (action === "duplicate") updateStatus(item, "duplicate", note);
    else if (action === "suspended") updateStatus(item, "suspended", note);
    else if (action === "save-note") {
      if (!String(note || "").trim()) {
        toast("Write a progress note first, then save it.", true);
        if (noteNode) noteNode.focus();
        return;
      }
      saveProgressNote(item, note);
    } else if (action === "refresh") loadItems(false);
  }

  function connect(nextContext) {
    if (!nextContext || !nextContext.client || !nextContext.profile) return;
    var role = nextContext.role || nextContext.profile.role;
    if (role === "owner" && nextContext.profile.display_name !== "Owner") return;
    if (role === "employee" && ["Anas","Hammad"].indexOf(nextContext.profile.display_name) < 0) return;
    client = nextContext.client;
    context = nextContext;
    root = q("[data-vv-content-root]") || q("[data-vv-team-content-root]");
    if (!root) return;
    if (root.getAttribute("data-vvci-connected") === "true") {
      loadItems(true);
      return;
    }
    root.setAttribute("data-vvci-connected", "true");
    searchNode = q("#vv-content-search", root);
    scopeFilterNode = q("#vv-content-scope-filter", root);
    if (scopeFilterNode) scopeFilterNode.classList.toggle("hidden", !isOwner());
    root.addEventListener("click", handleRootClick);
    if (searchNode) searchNode.addEventListener("input", render);
    if (scopeFilterNode) scopeFilterNode.addEventListener("change", render);
    if (isOwner()) ensureModal();
    loadItems(false);
    if (!refreshTimer) {
      refreshTimer = window.setInterval(function () {
        if (document.visibilityState !== "hidden" && context && client) loadItems(true);
      }, 15000);
    }
    if (client.auth && client.auth.onAuthStateChange) {
      client.auth.onAuthStateChange(function (event) {
        if (event === "SIGNED_OUT") {
          items = [];
          if (root) {
            var list = q("#vv-content-list", root);
            if (list) list.innerHTML = "";
            setStatus("Signed out. Sign in again to view assigned content.", false);
          }
          closeEditor();
          context = null;
          client = null;
        }
      });
    }
  }

  document.addEventListener("click", function (event) {
    var button = event.target.closest("[data-vvci-add]");
    if (button && root && isOwner()) openEditor(null);
  });
  window.addEventListener("vv-workspace-ready", function () {
    if (window.__VVContentContext) connect(window.__VVContentContext);
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && context && client) loadItems(true);
  });
  if (window.__VVContentContext) connect(window.__VVContentContext);
})();