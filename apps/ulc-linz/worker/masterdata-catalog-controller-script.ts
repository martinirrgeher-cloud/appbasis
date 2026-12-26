/**
 * B08: one canonical, fully preserved Masterdata controller source section.
 * It is assembled at the original position into the same shared app script
 * and intentionally retains the current authorization, CAS and form behavior.
 * Do not turn into a separate browser JS module without a shared-state audit.
 */
export const ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT = `function setMasterdataOptionsEnabled(enabled) {
  masterdataOptionsEnabled=enabled===true;
  const control=document.querySelector('[data-masterdata-tab="options"]');
  if(control)control.hidden=!masterdataOptionsEnabled;
  if(!masterdataOptionsEnabled &&
     document.querySelector('[data-masterdata-tab="options"].is-active'))
    showMasterdataTab("athletes");
}
function showMasterdataTab(tab) {
  const available=masterdataOptionsEnabled
    ? ["athletes","trainers","groups","options","video-disciplines","video-schemas","video-distance-schemas"]
    : ["athletes","trainers","groups","video-disciplines","video-schemas","video-distance-schemas"];
  const roleTab=document.querySelector('[data-masterdata-tab="role-profiles"]');
  if(roleTab&&!roleTab.hidden) available.push("role-profiles");
  const target = available.includes(tab) ? tab : "athletes";
  for (const control of document.querySelectorAll("[data-masterdata-tab]")) {
    const selected = control.dataset.masterdataTab === target;
    control.classList.toggle("is-active", selected);
    control.setAttribute("aria-selected", selected ? "true" : "false");
  }
  for (const panel of document.querySelectorAll("[data-masterdata-panel]")) {
    panel.hidden = panel.dataset.masterdataPanel !== target;
  }
  if(target==="video-disciplines" || target==="video-schemas" || target==="video-distance-schemas") document.dispatchEvent(new CustomEvent("ulc-videolab-catalog-open",{detail:target}));
  if(target==="role-profiles") document.dispatchEvent(new Event("ulc-role-profiles-open"));
  if(target==="options"){
    const root=document.querySelector('[data-exercise-options-source="masterdata"]');
    if(root)void loadExerciseOptionsPanel(root);
  }
  syncMasterdataPresentation(target);
}

function bindMasterdataSwipe() {
  const root = document.querySelector("#masterdata");
  if (!root) return;
  bindMasterdataPresentation(root);
  let suppressClick = false;
  root.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 1) return;
    if (event.target?.closest?.("input, select, textarea, button, a, dialog, [role='dialog']")) {
      masterdataSwipeStart = null;
      return;
    }
    const touch = event.touches[0];
    masterdataSwipeStart = { x: touch.clientX, y: touch.clientY };
  }, { passive: true });
  root.addEventListener("touchend", (event) => {
    if (!masterdataSwipeStart || event.changedTouches.length !== 1) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - masterdataSwipeStart.x;
    const dy = touch.clientY - masterdataSwipeStart.y;
    masterdataSwipeStart = null;
    if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
    const order = masterdataOptionsEnabled
      ? ["athletes","trainers","groups","options","video-disciplines","video-schemas","video-distance-schemas"]
      : ["athletes","trainers","groups","video-disciplines","video-schemas","video-distance-schemas"];
    const roleTab=document.querySelector('[data-masterdata-tab="role-profiles"]');
    if(roleTab&&!roleTab.hidden) order.push("role-profiles");
    const active = document.querySelector("[data-masterdata-tab].is-active")?.dataset.masterdataTab || "athletes";
    const index = order.indexOf(active);
    const target = dx < 0
      ? order[Math.min(order.length - 1, index + 1)]
      : order[Math.max(0, index - 1)];
    if (target && target !== active) {
      suppressClick = true;
      showMasterdataTab(target);
      window.setTimeout(() => { suppressClick = false; }, 250);
    }
  }, { passive: true });
  root.addEventListener("click", (event) => {
    if (!suppressClick) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
}

function syncMasterdataPresentation(tab) {
  const tabs = document.querySelector("#masterdata .masterdata-tabs");
  if (!tabs) return;
  const category = tab.startsWith("video-") ? "video" : "general";
  tabs.dataset.presentationCategory = category;
  for (const control of document.querySelectorAll("[data-masterdata-category-button]")) {
    control.setAttribute("aria-pressed", String(control.dataset.masterdataCategoryButton === category));
  }
}

function bindMasterdataPresentation(root) {
  const tabs = root.querySelector(".masterdata-tabs");
  if (tabs && !root.querySelector(".masterdata-category-picker")) {
    const picker = document.createElement("div");
    picker.className = "masterdata-category-picker";
    picker.setAttribute("aria-label", "Stammdaten-Kategorien");
    for (const [category, label, firstTab] of [["general", "Allgemein", "athletes"], ["video", "VideoLab", "video-disciplines"]]) {
      const control = document.createElement("button");
      control.type = "button";
      control.className = "masterdata-tab masterdata-category-button";
      control.dataset.masterdataCategoryButton = category;
      control.textContent = label;
      control.addEventListener("click", () => {
        if (tabs.dataset.presentationCategory !== category) showMasterdataTab(firstTab);
      });
      picker.append(control);
    }
    for (const control of tabs.querySelectorAll("[data-masterdata-tab]")) {
      control.dataset.presentationCategory = control.dataset.masterdataTab.startsWith("video-") ? "video" : "general";
    }
    tabs.before(picker);
    syncMasterdataPresentation(tabs.querySelector(".is-active")?.dataset.masterdataTab || "athletes");
  }

  // Move the existing labelled input, never a copy or a second action.
  const setting = root.querySelector(".vl-athlete-setting");
  const anchor = root.querySelector("#athlete-detail-contact-new");
  if (setting && anchor && anchor.nextElementSibling !== setting) {
    anchor.after(setting);
    const feedback = root.querySelector("#vl-athlete-selection-status");
    if (feedback) anchor.parentElement.after(feedback);
  }
  for (const hint of root.querySelectorAll(".masterdata-list-hint")) hint.remove();
}


function isMasterdataImportPreview(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    value.contractVersion === "appbasis.athletes.exchange/v2" &&
    value.applyAvailable === false &&
    value.summary !== null &&
    typeof value.summary === "object" &&
    Array.isArray(value.issues) &&
    Array.isArray(value.rows) &&
    ["rows", "create", "update", "skip", "errors", "warnings"].every(
      (key) => Number.isSafeInteger(value.summary[key]) && value.summary[key] >= 0,
    )
  );
}

function isMasterdataImportApplyEnvelope(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof value.available === "boolean" &&
    typeof value.previewToken === "string" &&
    /^e6f4b-v1\.[0-9a-f]{64}$/.test(value.previewToken)
  );
}

function isMasterdataImportResult(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    value.contractVersion === "appbasis.athletes.import-result/v1" &&
    typeof value.previewToken === "string" &&
    typeof value.appliedAt === "string" &&
    typeof value.logCsv === "string" &&
    Array.isArray(value.rows) &&
    value.summary !== null &&
    typeof value.summary === "object" &&
    ["rows", "created", "updated", "skipped", "failed"].every(
      (key) => Number.isSafeInteger(value.summary[key]) && value.summary[key] >= 0,
    )
  );
}

function setMasterdataImportPreviewOpen(open) {
  if (!elements.masterdataImportPreview) return;
  elements.masterdataImportPreview.hidden = !open;
  document.body.style.overflow = open ? "hidden" : "";
}

function closeMasterdataImportPreview() {
  setMasterdataImportPreviewOpen(false);
  masterdataImportPreviewData = null;
  masterdataImportPreviewToken = null;
  masterdataImportFileDraft = null;
  masterdataImportResultData = null;
  if (elements.masterdataImportApply) {
    elements.masterdataImportApply.hidden = false;
    elements.masterdataImportApply.disabled = true;
    elements.masterdataImportApply.textContent = "Import anwenden";
  }
  if (elements.masterdataImportLog) elements.masterdataImportLog.hidden = true;
}

function appendMasterdataImportIssue(container, issueValue) {
  const item = document.createElement("div");
  item.className = "masterdata-import-issue";
  item.dataset.level = issueValue?.level === "error" ? "error" : "warning";
  const location = [
    issueValue?.sheet,
    Number.isSafeInteger(issueValue?.row) ? "Zeile " + String(issueValue.row) : "",
  ].filter(Boolean).join(" · ");
  item.textContent =
    (issueValue?.level === "error" ? "Fehler" : "Warnung") +
    (location ? " · " + location : "") +
    ": " +
    String(issueValue?.message || "Unbekannter Hinweis");
  container.append(item);
}

function renderMasterdataImportPreview(preview) {
  elements.masterdataImportSummary?.replaceChildren();
  for (const [label, value] of [
    ["Neu", preview.summary.create],
    ["Ändern", preview.summary.update],
    ["Überspringen", preview.summary.skip],
    ["Fehler", preview.summary.errors],
    ["Warnungen", preview.summary.warnings],
    ["Gesamt", preview.summary.rows],
  ]) {
    const card = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = String(value);
    const span = document.createElement("span");
    span.textContent = label;
    card.append(strong, span);
    elements.masterdataImportSummary?.append(card);
  }

  elements.masterdataImportIssues?.replaceChildren();
  for (const issueValue of preview.issues) {
    appendMasterdataImportIssue(elements.masterdataImportIssues, issueValue);
  }

  elements.masterdataImportRows?.replaceChildren();
  for (const row of preview.rows) {
    const article = document.createElement("article");
    article.className = "masterdata-import-row";
    const main = document.createElement("span");
    main.className = "masterdata-import-row__main";
    const title = document.createElement("strong");
    title.textContent =
      String(row?.draft?.lastName || "") +
      ", " +
      String(row?.draft?.firstName || "");
    const meta = document.createElement("span");
    meta.className = "masterdata-import-row__meta";
    const membershipCreates = Array.isArray(row?.draft?.memberships)
      ? row.draft.memberships.filter((membership) => membership?.action === "create").length
      : 0;
    meta.textContent =
      "Excel-Zeile " +
      String(row?.rowNumber || "") +
      (row?.draft?.birthYear ? " · Jahrgang " + String(row.draft.birthYear) : "") +
      (membershipCreates > 0
        ? " · " + String(membershipCreates) + " neue Gruppenzuordnung(en)"
        : "");
    main.append(title, meta);
    for (const issueValue of row.issues || []) {
      const issueLine = document.createElement("span");
      issueLine.className = "masterdata-import-row__meta";
      issueLine.textContent =
        (issueValue?.level === "error" ? "Fehler: " : "Warnung: ") +
        String(issueValue?.message || "");
      main.append(issueLine);
    }
    const status = document.createElement("span");
    status.className = "masterdata-import-action";
    status.textContent =
      row.action === "create"
        ? "Neu"
        : row.action === "update"
          ? "Ändern"
          : row.reason === "invalid"
            ? "Fehler"
            : "Unverändert";
    article.append(main, status);
    elements.masterdataImportRows?.append(article);
  }

  const changes = preview.summary.create + preview.summary.update;
  if (elements.masterdataImportApply) {
    elements.masterdataImportApply.hidden = false;
    elements.masterdataImportApply.textContent =
      changes > 0 ? "Import anwenden (" + String(changes) + ")" : "Keine Änderungen";
  }
  if (elements.masterdataImportLog) elements.masterdataImportLog.hidden = true;
  if (elements.masterdataImportNotice) {
    elements.masterdataImportNotice.textContent =
      preview.summary.errors > 0
        ? "Die Vorschau enthält Fehler. Der Import bleibt gesperrt, bis die XLSX-Datei korrigiert und neu geprüft wurde."
        : changes === 0
          ? "Keine Änderungen erforderlich."
          : "Vorschau geprüft: Der Server liest Datei und aktuellen Stammdatenstand beim Apply erneut. Änderungen an bestehender Gruppenhistorie werden nicht automatisch umgeschrieben.";
  }
  refreshAppAvailability();
}

function renderMasterdataImportResult(result) {
  elements.masterdataImportSummary?.replaceChildren();
  for (const [label, value] of [
    ["Angelegt", result.summary.created],
    ["Aktualisiert", result.summary.updated],
    ["Übersprungen", result.summary.skipped],
    ["Fehler", result.summary.failed],
    ["Gesamt", result.summary.rows],
  ]) {
    const card = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = String(value);
    const span = document.createElement("span");
    span.textContent = label;
    card.append(strong, span);
    elements.masterdataImportSummary?.append(card);
  }
  elements.masterdataImportIssues?.replaceChildren();
  elements.masterdataImportRows?.replaceChildren();
  for (const row of result.rows) {
    const article = document.createElement("article");
    article.className = "masterdata-import-row";
    const main = document.createElement("span");
    main.className = "masterdata-import-row__main";
    const title = document.createElement("strong");
    title.textContent = String(row.name || "Ohne Name");
    const meta = document.createElement("span");
    meta.className = "masterdata-import-row__meta";
    meta.textContent = "Excel-Zeile " + String(row.rowNumber) + " · " + String(row.message || "");
    main.append(title, meta);
    const status = document.createElement("span");
    status.className = "masterdata-import-action";
    status.textContent =
      row.outcome === "created"
        ? "Angelegt"
        : row.outcome === "updated"
          ? "Aktualisiert"
          : row.outcome === "skipped"
            ? "Übersprungen"
            : "Fehler";
    article.append(main, status);
    elements.masterdataImportRows?.append(article);
  }
  if (elements.masterdataImportNotice) {
    elements.masterdataImportNotice.textContent =
      result.summary.failed === 0
        ? "Import abgeschlossen. Das Ergebnisprotokoll kann als CSV heruntergeladen werden."
        : "Import mit Teilfehlern abgeschlossen. Bitte CSV-Protokoll prüfen und die Datei danach erneut prüfen.";
  }
  if (elements.masterdataImportApply) {
    elements.masterdataImportApply.hidden = true;
    elements.masterdataImportApply.disabled = true;
  }
  if (elements.masterdataImportLog) elements.masterdataImportLog.hidden = false;
  refreshAppAvailability();
}

async function previewMasterdataImportFile(file) {
  if (!masterdataReady || masterdataExchangeBusy) return;
  if (
    !file?.name?.toLocaleLowerCase("de").endsWith(".xlsx") ||
    file.size > MASTERDATA_IMPORT_MAX_FILE_BYTES
  ) {
    showMessage(
      elements.masterdataMessage,
      file?.size > MASTERDATA_IMPORT_MAX_FILE_BYTES
        ? "Die Importdatei darf höchstens 5 MB groß sein."
        : "Bitte eine XLSX-Datei auswählen.",
    );
    return;
  }

  masterdataExchangeBusy = true;
  refreshAppAvailability();
  showMessage(elements.masterdataMessage, "");
  showMessage(elements.masterdataSuccess, "");
  try {
    const response = await fetch("/api/modules/athletes/import-preview", {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": MASTERDATA_XLSX_CONTENT_TYPE,
      },
      credentials: "same-origin",
      body: file,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(payload?.error?.code || "ATHLETES_IMPORT_PREVIEW_FAILED");
      error.status = response.status;
      error.code = payload?.error?.code;
      error.detail =
        typeof payload?.error?.message === "string"
          ? payload.error.message
          : null;
      throw error;
    }
    if (
      !isMasterdataImportPreview(payload?.preview) ||
      !isMasterdataImportApplyEnvelope(payload?.apply)
    ) {
      throw new Error("INVALID_ATHLETES_IMPORT_PREVIEW_CONTRACT");
    }
    masterdataImportPreviewData = payload.preview;
    masterdataImportPreviewToken = payload.apply.previewToken;
    masterdataImportFileDraft = file;
    masterdataImportResultData = null;
    renderMasterdataImportPreview(payload.preview);
    setMasterdataImportPreviewOpen(true);
  } catch (error) {
    showMessage(
      elements.masterdataMessage,
      error?.status === 403
        ? "Für den Athleten-Import fehlt die Bearbeitungsberechtigung."
        : error?.status === 413
          ? "Die Importdatei darf höchstens 5 MB groß sein."
          : error?.status === 400 &&
              ["INVALID_XLSX", "INVALID_EXCHANGE_CONTRACT", "IMPORT_ROW_LIMIT_EXCEEDED"].includes(
                error?.code,
              ) &&
              typeof error?.detail === "string"
            ? error.detail
            : "Die Athleten-Importdatei konnte nicht geprüft werden.",
    );
  } finally {
    masterdataExchangeBusy = false;
    refreshAppAvailability();
  }
}

async function applyMasterdataImport() {
  if (
    !masterdataReady ||
    masterdataExchangeBusy ||
    masterdataImportPreviewData === null ||
    masterdataImportPreviewToken === null ||
    masterdataImportFileDraft === null
  ) return;
  const changes =
    masterdataImportPreviewData.summary.create +
    masterdataImportPreviewData.summary.update;
  if (
    changes <= 0 ||
    masterdataImportPreviewData.summary.errors > 0 ||
    !window.confirm(
      String(changes) +
        " Athletenänderung(en) jetzt anwenden? Bestehende Gruppenhistorie wird nicht überschrieben.",
    )
  ) return;

  masterdataExchangeBusy = true;
  refreshAppAvailability();
  showMessage(elements.masterdataMessage, "");
  showMessage(elements.masterdataSuccess, "");
  try {
    const response = await fetch("/api/modules/athletes/import-apply", {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": MASTERDATA_XLSX_CONTENT_TYPE,
        "x-appbasis-import-preview-token": masterdataImportPreviewToken,
      },
      credentials: "same-origin",
      body: masterdataImportFileDraft,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(payload?.error?.code || "ATHLETES_IMPORT_APPLY_FAILED");
      error.status = response.status;
      error.code = payload?.error?.code;
      throw error;
    }
    if (!isMasterdataImportResult(payload?.result)) {
      throw new Error("INVALID_ATHLETES_IMPORT_RESULT_CONTRACT");
    }
    masterdataImportResultData = payload.result;
    masterdataImportPreviewToken = null;
    masterdataImportFileDraft = null;
    masterdataImportPreviewData = null;
    renderMasterdataImportResult(payload.result);
    await refreshMasterdataAfterMutation();
    showMessage(
      elements.masterdataSuccess,
      payload.result.summary.failed === 0
        ? "Athleten-Import wurde angewendet."
        : "Athleten-Import wurde mit Teilfehlern abgeschlossen.",
    );
  } catch (error) {
    const stale =
      error?.code === "STALE_IMPORT_PREVIEW" ||
      error?.code === "INVALID_IMPORT_PREVIEW";
    if (stale) {
      masterdataImportPreviewToken = null;
      masterdataImportFileDraft = null;
    }
    showMessage(
      elements.masterdataMessage,
      error?.status === 403
        ? "Für den Athleten-Import fehlt die Bearbeitungsberechtigung."
        : stale
          ? "Die Vorschau ist nicht mehr aktuell. Bitte XLSX-Datei erneut prüfen."
          : "Der Athleten-Import konnte nicht angewendet werden.",
    );
  } finally {
    masterdataExchangeBusy = false;
    refreshAppAvailability();
  }
}

function downloadMasterdataImportLog() {
  if (!masterdataImportResultData?.logCsv) return;
  const blob = new Blob(
    [masterdataImportResultData.logCsv],
    { type: "text/csv;charset=utf-8" },
  );
  const href = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = href;
    link.download =
      "athleten-importprotokoll-" +
      masterdataImportResultData.appliedAt.slice(0, 10) +
      ".csv";
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(href), 0);
  }
}

async function downloadMasterdataWorkbook(path, filename, successMessage) {
  if (!masterdataReady || masterdataExchangeBusy) return;
  masterdataExchangeBusy = true;
  refreshAppAvailability();
  showMessage(elements.masterdataMessage, "");
  showMessage(elements.masterdataSuccess, "");

  try {
    const response = await fetch(path, {
      method: "GET",
      headers: {
        accept: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
      credentials: "same-origin",
    });
    if (!response.ok) {
      const error = new Error("MASTERDATA_WORKBOOK_DOWNLOAD_FAILED");
      error.status = response.status;
      throw error;
    }

    const blob = await response.blob();
    const href = URL.createObjectURL(blob);
    try {
      const link = document.createElement("a");
      link.href = href;
      link.download = filename;
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
    } finally {
      setTimeout(() => URL.revokeObjectURL(href), 0);
    }
    showMessage(elements.masterdataSuccess, successMessage);
  } catch (error) {
    showMessage(
      elements.masterdataMessage,
      error?.status === 403
        ? "Für den Athleten-Export fehlt die Berechtigung."
        : "Die Excel-Datei konnte nicht erstellt werden.",
    );
  } finally {
    masterdataExchangeBusy = false;
    refreshAppAvailability();
  }
}

async function loadMasterdata(force = false) {
  if (!masterdataReady || masterdataLoading) return false;
  const startedAt = ulcPerf.now();
  const metricGeneration = ulcPerf.epoch();
  if (!force && masterdataSnapshot !== null) {
    renderMasterdata(masterdataSnapshot);
    ulcPerf.record("interaction.masterdata-warm-visible", ulcPerf.now() - startedAt, false, metricGeneration);
    return true;
  }
  const generation = masterdataSessionGeneration;
  masterdataLoading = true;
  showMessage(elements.masterdataMessage, "");
  try {
    const payload = await requestJson("/api/modules/athletes/masterdata");
    if (generation !== masterdataSessionGeneration) return false;
    const snapshot = payload?.masterdata;
    if (
      !Array.isArray(snapshot?.athletes) ||
      !Array.isArray(snapshot?.athleteContacts) ||
      !Array.isArray(snapshot?.trainers) ||
      !Array.isArray(snapshot?.trainingGroups) ||
      !Array.isArray(snapshot?.athleteGroupMemberships) ||
      !Array.isArray(snapshot?.trainerGroupMemberships)
    ) {
      throw new Error("INVALID_MASTERDATA_SNAPSHOT");
    }
    masterdataSnapshot = snapshot;
    masterdataCalendarAvailable = payload.calendarAvailable === true;
    renderMasterdata(snapshot);
    ulcPerf.record("interaction.masterdata-cold-visible", ulcPerf.now() - startedAt, false, metricGeneration);
    return true;
  } catch (error) {
    if (generation !== masterdataSessionGeneration) return false;
    masterdataSnapshot = null;
    masterdataCalendarAvailable = false;
    ulcPerf.record("interaction.masterdata-cold-visible", ulcPerf.now() - startedAt, true, metricGeneration);
    showMessage(
      elements.masterdataMessage,
      error?.status === 403
        ? "Für Stammdaten fehlt die Berechtigung."
        : "Stammdaten konnten nicht geladen werden.",
    );
    return false;
  } finally {
    if (generation === masterdataSessionGeneration) {
      masterdataLoading = false;
    }
  }
}

// A committed POST is never retried if the following snapshot GET fails.
async function refreshMasterdataAfterMutation() {
  masterdataSnapshot = null;
  return loadMasterdata(true);
}

function masterdataListControl(prefix, suffix) {
  return document.querySelector("#" + prefix + "-list-" + suffix);
}

function closeMasterdataListDialogs() {
  ulcCloseListDialog(elements.masterdataActionsDialog);
  for (const prefix of ["athlete", "trainer", "group"]) ulcCloseListDialog(masterdataListControl(prefix, "filter-dialog"));
}

function resetMasterdataListFilters() {
  closeMasterdataListDialogs();
  for (const prefix of ["athlete", "trainer", "group"]) {
    const search = masterdataListControl(prefix, "search");
    const group = masterdataListControl(prefix, "group-filter");
    const chips = masterdataListControl(prefix, "active-filters");
    if (search) search.value = "";
    if (group) group.replaceChildren();
    if (chips) { chips.replaceChildren(); chips.hidden = true; }
  }
}

function bindMasterdataListFilters() {
  for (const prefix of ["athlete", "trainer", "group"]) {
    const search = masterdataListControl(prefix, "search");
    const group = masterdataListControl(prefix, "group-filter");
    const inactive = document.querySelector("#" + prefix + "-show-inactive");
    const dialog = masterdataListControl(prefix, "filter-dialog");
    const render = () => { if (masterdataSnapshot) renderMasterdataLists(masterdataSnapshot); };
    search?.addEventListener("input", render);
    group?.addEventListener("change", render);
    masterdataListControl(prefix, "filter-open")?.addEventListener("click", () => ulcOpenListDialog(dialog));
    masterdataListControl(prefix, "filter-close")?.addEventListener("click", () => ulcCloseListDialog(dialog));
    masterdataListControl(prefix, "filter-apply")?.addEventListener("click", () => ulcCloseListDialog(dialog));
    masterdataListControl(prefix, "filter-reset")?.addEventListener("click", () => {
      if (group) group.value = "";
      if (inactive && inactive.checked) {
        inactive.checked = false;
        inactive.dispatchEvent(new Event("change", { bubbles: true }));
      } else render();
    });
  }
}

function masterdataListQuery(prefix) {
  return (masterdataListControl(prefix, "search")?.value || "").replaceAll(",", " ").trim().toLocaleLowerCase("de-AT").split(/\\s+/).filter(Boolean);
}

function masterdataListMatches(query, values) {
  if (!query.length) return true;
  const text = values.filter(Boolean).join(" ").toLocaleLowerCase("de-AT");
  return query.every((word) => text.includes(word));
}

function masterdataListGroupMatches(groupId, members, id) {
  return !groupId || members.has(id);
}

function renderMasterdataLists(snapshot) {
  const groupsById = new Map(
    snapshot.trainingGroups.map((group) => [group.id, String(group.name || group.shortName || group.id)]),
  );
  const athleteQuery = masterdataListQuery("athlete");
  const trainerQuery = masterdataListQuery("trainer");
  const groupQuery = masterdataListQuery("group");
  const athleteGroupId = masterdataListControl("athlete", "group-filter")?.value || "";
  const trainerGroupId = masterdataListControl("trainer", "group-filter")?.value || "";
  const athleteMembers = new Set();
  const trainerMembers = new Set();
  const activeAthleteGroups = new Map();
  for (const membership of snapshot.athleteGroupMemberships || []) {
    if (membership?.endedOn !== null && membership?.endedOn !== undefined) continue;
    const name = groupsById.get(membership?.groupId);
    if (!name) continue;
    const names = activeAthleteGroups.get(membership.athleteId) || [];
    names.push(name);
    activeAthleteGroups.set(membership.athleteId, names);
    if (athleteGroupId && membership.groupId === athleteGroupId) athleteMembers.add(membership.athleteId);
  }
  const trainerGroups = new Map();
  for (const membership of snapshot.trainerGroupMemberships || []) {
    const name = groupsById.get(membership?.groupId);
    if (!name) continue;
    const names = trainerGroups.get(membership.trainerId) || [];
    names.push(name);
    trainerGroups.set(membership.trainerId, names);
    if (trainerGroupId && membership.groupId === trainerGroupId) trainerMembers.add(membership.trainerId);
  }

  const inactiveAthletes = snapshot.athletes.filter((athlete) => athlete.isActive === false);
  if (elements.athleteInactiveCount) {
    elements.athleteInactiveCount.textContent = "(" + String(inactiveAthletes.length) + ")";
  }
  const visibleAthletes = snapshot.athletes.filter((athlete) =>
    (masterdataShowInactiveAthletes || athlete.isActive !== false) &&
    masterdataListMatches(athleteQuery, [athlete.firstName, athlete.lastName, athlete.birthYear, ...(activeAthleteGroups.get(athlete.id) || [])]) &&
    masterdataListGroupMatches(athleteGroupId, athleteMembers, athlete.id));
  renderMasterdataList(
    elements.athleteList,
    visibleAthletes,
    snapshot.athletes.length ? "Keine Einträge entsprechen der Auswahl." : "Noch keine Athleten angelegt.",
    (item) => ({
      title: String(item?.lastName || "") + ", " + String(item?.firstName || ""),
      topRight:
        item?.birthYear === null || item?.birthYear === undefined
          ? "Jahrgang –"
          : "Jahrgang " + String(item.birthYear),
      meta:
        ((activeAthleteGroups.get(item?.id) || []).join(", ") || "keine aktive Gruppe") +
        (item?.isActive === false ? " · inaktiv" : ""),
      open: { type: "athlete", id: String(item?.id || ""), item },
    }),
  );
  const visibleTrainers = snapshot.trainers.filter((trainer) =>
    (masterdataShowInactiveTrainers || trainer.isActive !== false) &&
    masterdataListMatches(trainerQuery, [trainer.firstName, trainer.lastName, ...(trainerGroups.get(trainer.id) || [])]) &&
    masterdataListGroupMatches(trainerGroupId, trainerMembers, trainer.id));
  renderMasterdataList(
    elements.trainerList,
    visibleTrainers,
    snapshot.trainers.length ? "Keine Einträge entsprechen der Auswahl." : "Noch keine Trainer angelegt.",
    (item) => ({
      title: String(item?.lastName || "") + ", " + String(item?.firstName || ""),
      topRight:
        [item?.phone, item?.email]
          .filter((value) => typeof value === "string" && value.length > 0)
          .join(" · ") || "keine Kontaktdaten",
      meta:
        ((trainerGroups.get(item?.id) || []).join(", ") || "keine Gruppe") +
        (item?.isActive === false ? " · inaktiv" : ""),
      open: { type: "trainer", id: String(item?.id || ""), item },
    }),
  );
  const visibleGroups = snapshot.trainingGroups.filter((group) =>
    (masterdataShowInactiveGroups || group.isActive !== false) &&
    masterdataListMatches(groupQuery, [group.name, group.shortName, group.description]));
  renderMasterdataList(
    elements.groupList,
    visibleGroups,
    snapshot.trainingGroups.length ? "Keine Einträge entsprechen der Auswahl." : "Noch keine Trainingsgruppen angelegt.",
    (item) => ({
      title: String(item?.name || ""),
      topRight:
        typeof item?.shortName === "string" && item.shortName.length > 0
          ? item.shortName
          : "",
      meta:
        (String(item?.description || "").trim() || "Keine Beschreibung") +
        (item?.isActive === false ? " · inaktiv" : ""),
      open: { type: "group", id: String(item?.id || ""), item },
    }),
  );
  if (elements.athleteCount) elements.athleteCount.textContent = "(" + String(visibleAthletes.length) + ")";
  if (elements.trainerCount) elements.trainerCount.textContent = "(" + String(visibleTrainers.length) + ")";
  if (elements.groupCount) elements.groupCount.textContent = "(" + String(visibleGroups.length) + ")";
  for (const prefix of ["athlete", "trainer", "group"]) {
    ulcRenderFilterChips(masterdataListControl(prefix, "active-filters"), [
      [masterdataListControl(prefix, "group-filter"), "", "Gruppe"],
      [document.querySelector("#" + prefix + "-show-inactive"), false, "Inaktive anzeigen"],
    ], masterdataListControl(prefix, "filter-open"));
  }
}

function renderMasterdata(snapshot) {
  for (const prefix of ["athlete", "trainer"]) {
    replaceSelectOptions(masterdataListControl(prefix, "group-filter"), snapshot.trainingGroups,
      "Alle Gruppen", (group) => String(group.id || ""), (group) => String(group.name || group.shortName || group.id));
  }
  renderMasterdataLists(snapshot);
  renderMasterdataAthleteOverlay(snapshot);
  renderMasterdataTrainerOverlay(snapshot);
  renderMasterdataGroupOverlay(snapshot);
  renderMasterdataAssignmentOptions(snapshot);
  renderTrainerIdentityAdmin();
}

function renderMasterdataAthleteContacts(snapshot, athleteId = masterdataAthleteOverlayId) {
  const container = elements.athleteContactList;
  if (!container) return;
  container.replaceChildren();

  if (!athleteId) {
    const empty = document.createElement("div");
    empty.className = "masterdata-empty";
    empty.textContent = "Athlet auswählen, um Kontakte anzuzeigen.";
    container.append(empty);
    return;
  }

  const athlete = snapshot.athletes.find((item) => item.id === athleteId);
  const contacts = snapshot.athleteContacts
    .filter((contact) => contact.athleteId === athleteId)
    .slice()
    .sort(
      (left, right) =>
        Number(left.priority || 1) - Number(right.priority || 1) ||
        String(left.contactName || "").localeCompare(
          String(right.contactName || ""),
          "de",
          { sensitivity: "base" },
        ),
    );

  if (contacts.length === 0) {
    const empty = document.createElement("div");
    empty.className = "masterdata-empty";
    empty.textContent = "Für diesen Athleten sind noch keine Kontaktpersonen erfasst.";
    container.append(empty);
    return;
  }

  for (const contact of contacts) {
    const row = document.createElement("article");
    row.className = "masterdata-row masterdata-contact-row";
    const title = document.createElement("strong");
    title.textContent = String(contact.contactName || "");
    const meta = document.createElement("span");
    meta.textContent = [
      contact.relationship || null,
      contact.phone || null,
      contact.isEmergency ? "Notfallkontakt" : null,
      "Priorität " + String(contact.priority ?? 1),
    ].filter(Boolean).join(" · ");
    row.append(title, meta);

    if (masterdataCanEditPerson("athlete",athlete)) {
      const actions = document.createElement("div");
      actions.className = "masterdata-row__actions";

      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "masterdata-row__action masterdata-row__action--edit";
      edit.textContent = "✎";
      edit.title = "Kontakt bearbeiten";
      edit.setAttribute("aria-label", "Kontakt bearbeiten");
      edit.addEventListener("click", () => beginMasterdataAthleteContactEdit(contact));

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "masterdata-row__action";
      remove.textContent = "🗑";
      remove.title = "Kontakt löschen";
      remove.setAttribute("aria-label", "Kontakt löschen");
      remove.addEventListener("click", () => void deleteMasterdataAthleteContact(contact));

      actions.append(edit);
      if (masterdataCanEdit) actions.append(remove);
      row.append(actions);
    }
    container.append(row);
  }
}

function beginMasterdataAthleteContactEdit(contact) {
  if (!contact || typeof contact.id !== "string" || !contact.id) return;
  masterdataContactEdit = {
    id: contact.id,
    athleteId: contact.athleteId,
  };
  if (elements.athleteContactAthlete) {
    elements.athleteContactAthlete.value = String(contact.athleteId || "");
    elements.athleteContactAthlete.disabled = true;
  }
  if (elements.athleteContactName) elements.athleteContactName.value = String(contact.contactName || "");
  if (elements.athleteContactRelationship) elements.athleteContactRelationship.value = String(contact.relationship || "");
  if (elements.athleteContactPhone) elements.athleteContactPhone.value = String(contact.phone || "");
  if (elements.athleteContactEmergency) elements.athleteContactEmergency.checked = contact.isEmergency !== false;
  if (elements.athleteContactPriority) elements.athleteContactPriority.value = String(contact.priority ?? 1);
  if (elements.athleteContactNotes) elements.athleteContactNotes.value = String(contact.notes || "");
  if (elements.athleteContactFormTitle) elements.athleteContactFormTitle.textContent = "Kontakt bearbeiten";
  if (elements.athleteContactSubmitButton) elements.athleteContactSubmitButton.textContent = "Änderungen speichern";
  if (elements.athleteContactEditCancel) elements.athleteContactEditCancel.hidden = false;
  showMasterdataAthleteOverlayMode("contact");
}

function cancelMasterdataAthleteContactEdit() {
  masterdataContactEdit = null;
  elements.athleteContactForm?.reset();
  if (elements.athleteContactPriority) elements.athleteContactPriority.value = "1";
  if (elements.athleteContactEmergency) elements.athleteContactEmergency.checked = true;
  if (elements.athleteContactAthlete) elements.athleteContactAthlete.disabled = false;
  if (elements.athleteContactFormTitle) elements.athleteContactFormTitle.textContent = "Kontakt anlegen";
  if (elements.athleteContactSubmitButton) elements.athleteContactSubmitButton.textContent = "Kontakt anlegen";
  if (elements.athleteContactEditCancel) elements.athleteContactEditCancel.hidden = false;
  if (masterdataSnapshot) renderMasterdataAssignmentOptions(masterdataSnapshot);
  if (masterdataAthleteOverlayId) showMasterdataAthleteOverlayMode("detail");
}

async function saveMasterdataAthleteContact(event) {
  event.preventDefault();
  const athleteId =
    masterdataContactEdit?.athleteId ||
    elements.athleteContactAthlete?.value ||
    "";
  const editId = masterdataContactEdit?.id || null;
  const priorityRaw = elements.athleteContactPriority?.value.trim() || "1";
  const saved = await submitMasterdataForm(
    editId
      ? "/api/modules/athletes/masterdata/athlete-contacts/" +
          encodeURIComponent(editId) +
          "/update"
      : "/api/modules/athletes/masterdata/athlete-contacts",
    {
      athleteId,
      contactName: elements.athleteContactName?.value ?? "",
      relationship: emptyToNull(elements.athleteContactRelationship?.value),
      phone: elements.athleteContactPhone?.value ?? "",
      isEmergency: elements.athleteContactEmergency?.checked === true,
      priority: Number(priorityRaw),
      notes: emptyToNull(elements.athleteContactNotes?.value),
    },
    elements.athleteContactForm,
  );
  if (saved) cancelMasterdataAthleteContactEdit();
}

async function deleteMasterdataAthleteContact(contact) {
  if (
    !masterdataCanEdit ||
    masterdataLoading ||
    typeof contact?.id !== "string" ||
    typeof contact?.athleteId !== "string"
  ) return;
  if (!window.confirm("Diese Kontaktperson wirklich löschen?")) return;
  setMasterdataFormsDisabled(true);
  showMessage(elements.masterdataMessage, "");
  try {
    await requestJson(
      "/api/modules/athletes/masterdata/athlete-contacts/" +
        encodeURIComponent(contact.id) +
        "/delete",
      {
        method: "POST",
        body: JSON.stringify({ athleteId: contact.athleteId }),
      },
    );
    if (masterdataContactEdit?.id === contact.id) {
      cancelMasterdataAthleteContactEdit();
    }
    await refreshMasterdataAfterMutation();
    showMessage(elements.masterdataSuccess, "Kontaktperson wurde gelöscht.");
  } catch (error) {
    showMessage(
      elements.masterdataMessage,
      error?.status === 403
        ? "Du darfst Stammdaten ansehen, aber nicht bearbeiten."
        : error?.status === 404
          ? "Die Kontaktperson wurde nicht gefunden."
          : "Die Kontaktperson konnte nicht gelöscht werden.",
    );
  } finally {
    setMasterdataFormsDisabled(false);
  }
}

function renderTrainerIdentityAdmin() {
  if (!trainerIdentityAdminReady) return;
  const container = elements.trainerIdentityList;
  if (container) {
    container.replaceChildren();
    if (trainerIdentityBindings.length === 0) {
      const empty = document.createElement("div");
      empty.className = "masterdata-empty";
      empty.textContent = "Keine aktiven Trainer-Benutzer verfügbar.";
      container.append(empty);
    } else {
      const trainersById = new Map(
        (masterdataSnapshot?.trainers || []).map((trainer) => [
          trainer.id,
          String(trainer.lastName || "") + ", " + String(trainer.firstName || ""),
        ]),
      );
      const selectedTrainer = selectedMasterdataTrainer();
      const visibleBindings = selectedTrainer
        ? trainerIdentityBindings.filter(
            (binding) => binding.trainerId === selectedTrainer.id,
          )
        : trainerIdentityBindings;
      if (selectedTrainer && visibleBindings.length === 0) {
        const empty = document.createElement("div");
        empty.className = "masterdata-empty";
        empty.textContent = "Für diesen Trainer ist noch kein Benutzer zugeordnet.";
        container.append(empty);
      }
      for (const binding of visibleBindings) {
        const row = document.createElement("article");
        row.className = "masterdata-row";
        const title = document.createElement("strong");
        title.textContent = binding.displayName;
        const meta = document.createElement("span");
        const trainerName =
          binding.trainerId === null
            ? "nicht zugeordnet"
            : trainersById.get(binding.trainerId) || "zugeordneter Trainer";
        meta.textContent = binding.username + " · " + trainerName;
        row.append(title, meta);
        container.append(row);
      }
    }
  }

  replaceSelectOptions(
    elements.trainerIdentityIdentity,
    trainerIdentityBindings,
    "Benutzer auswählen",
    (item) => item.identityId,
    (item) => item.displayName + " (" + item.username + ")",
  );
  const activeTrainers = (masterdataSnapshot?.trainers || []).filter(
    (item) => item?.isActive !== false,
  );
  replaceSelectOptions(
    elements.trainerIdentityTrainer,
    activeTrainers,
    "Trainer auswählen",
    (item) => String(item?.id || ""),
    (item) => String(item?.lastName || "") + ", " + String(item?.firstName || ""),
  );
  replaceSelectOptions(
    elements.trainerUserTrainer,
    activeTrainers,
    "Trainer auswählen",
    (item) => String(item?.id || ""),
    (item) => String(item?.lastName || "") + ", " + String(item?.firstName || ""),
  );
  if (masterdataTrainerOverlayId) {
    if (elements.trainerIdentityTrainer) {
      elements.trainerIdentityTrainer.value = masterdataTrainerOverlayId;
    }
    if (elements.trainerUserTrainer) {
      elements.trainerUserTrainer.value = masterdataTrainerOverlayId;
    }
  } else {
    syncTrainerIdentitySelection();
  }
}

function normalizeTrainerIdentityBindings(value) {
  if (!Array.isArray(value)) throw new Error("INVALID_TRAINER_IDENTITY_BINDINGS");
  const seen = new Set();
  const result = [];
  for (const item of value) {
    if (
      item === null ||
      typeof item !== "object" ||
      typeof item.identityId !== "string" ||
      item.identityId.length === 0 ||
      typeof item.username !== "string" ||
      item.username.length === 0 ||
      typeof item.displayName !== "string" ||
      item.displayName.length === 0 ||
      !(item.trainerId === null || (typeof item.trainerId === "string" && item.trainerId.length > 0)) ||
      seen.has(item.identityId)
    ) {
      throw new Error("INVALID_TRAINER_IDENTITY_BINDINGS");
    }
    seen.add(item.identityId);
    result.push({
      identityId: item.identityId,
      username: item.username,
      displayName: item.displayName,
      trainerId: item.trainerId,
    });
  }
  return result;
}

async function fetchTrainerIdentityBindings() {
  const payload = await requestJson("/api/admin/trainer-identities");
  return normalizeTrainerIdentityBindings(payload?.trainerIdentities);
}

async function loadTrainerIdentityAdmin() {
  if (trainerIdentityLoading) return;
  const generation = masterdataSessionGeneration;
  trainerIdentityLoading = true;
  trainerIdentityAdminReady = false;
  setTrainerIdentityControlsDisabled(true);
  showMessage(elements.trainerIdentityMessage, "");
  showMessage(elements.trainerIdentitySuccess, "");
  try {
    const bindings = await fetchTrainerIdentityBindings();
    if (generation !== masterdataSessionGeneration) return;
    trainerIdentityBindings = bindings;
    trainerIdentityAdminReady = true;
    if (elements.trainerIdentityWorkspace) {
      elements.trainerIdentityWorkspace.hidden = false;
    }
    renderTrainerIdentityAdmin();
  } catch (error) {
    if (generation !== masterdataSessionGeneration) return;
    trainerIdentityBindings = [];
    if (elements.trainerIdentityWorkspace) {
      elements.trainerIdentityWorkspace.hidden = true;
    }
    showMessage(
      elements.trainerIdentityMessage,
      error?.status === 403
        ? "Die Benutzerzuordnung ist nur für Administratoren verfügbar."
        : "Die Trainer-Benutzerzuordnung konnte nicht geladen werden.",
    );
  } finally {
    if (generation === masterdataSessionGeneration) {
      trainerIdentityLoading = false;
      setTrainerIdentityControlsDisabled(false);
    }
  }
}

async function createTrainerUser(event) {
  event.preventDefault();
  if (!trainerIdentityAdminReady || trainerIdentityLoading) return;
  const username = elements.trainerUserUsername?.value || "";
  const displayName = elements.trainerUserDisplayName?.value || "";
  const contactEmail = elements.trainerUserEmail?.value.trim() || "";
  const temporaryPassword = elements.trainerUserPassword?.value || "";
  const trainerId = elements.trainerUserTrainer?.value || "";
  showMessage(elements.trainerIdentityMessage, "");
  showMessage(elements.trainerIdentitySuccess, "");

  if (!username || !displayName || !temporaryPassword || !trainerId) {
    showMessage(
      elements.trainerIdentityMessage,
      "Bitte Benutzername, Anzeigename, temporäres Passwort und Trainer angeben.",
    );
    return;
  }

  trainerIdentityLoading = true;
  setTrainerIdentityControlsDisabled(true);
  try {
    try {
      await requestJson("/api/admin/trainer-users", {
        method: "POST",
        body: JSON.stringify({
          username,
          displayName,
          temporaryPassword,
          trainerId,
          ...(contactEmail ? { contactEmail } : {}),
        }),
      });
    } catch (error) {
      showMessage(
        elements.trainerIdentityMessage,
        error?.status === 403
          ? "Benutzer können nur von Administratoren angelegt werden."
          : error?.status === 404
            ? "Der ausgewählte Trainer ist nicht mehr verfügbar."
            : error?.status === 409
              ? "Benutzername oder Trainer ist bereits in einer widersprüchlichen Zuordnung vorhanden."
              : error?.status === 400
                ? "Bitte Benutzername, Passwort und Eingaben prüfen."
                : "Der Trainer-Benutzer konnte nicht angelegt werden.",
      );
      return;
    }

    elements.trainerUserForm?.reset();
    try {
      trainerIdentityBindings = await fetchTrainerIdentityBindings();
      trainerIdentityAdminReady = true;
      renderTrainerIdentityAdmin();
      showMessage(
        elements.trainerIdentitySuccess,
        "Trainer-Benutzer wurde angelegt. Beim ersten Login ist ein Passwortwechsel erforderlich.",
      );
    } catch {
      trainerIdentityAdminReady = false;
      trainerIdentityBindings = [];
      if (elements.trainerIdentityWorkspace) {
        elements.trainerIdentityWorkspace.hidden = true;
      }
      showMessage(
        elements.trainerIdentitySuccess,
        "Trainer-Benutzer wurde angelegt, aber die aktualisierte Liste konnte nicht geladen werden. Bitte neu laden.",
      );
    }
  } finally {
    trainerIdentityLoading = false;
    setTrainerIdentityControlsDisabled(false);
  }
}

async function bindTrainerIdentity(event) {
  event.preventDefault();
  if (!trainerIdentityAdminReady || trainerIdentityLoading) return;
  const identityId = elements.trainerIdentityIdentity?.value || "";
  const trainerId = elements.trainerIdentityTrainer?.value || "";
  showMessage(elements.trainerIdentityMessage, "");
  showMessage(elements.trainerIdentitySuccess, "");
  if (!identityId || !trainerId) {
    showMessage(
      elements.trainerIdentityMessage,
      "Bitte Benutzer und Trainer auswählen.",
    );
    return;
  }

  trainerIdentityLoading = true;
  setTrainerIdentityControlsDisabled(true);
  try {
    try {
      await requestJson("/api/admin/trainer-identities", {
        method: "POST",
        body: JSON.stringify({ identityId, trainerId }),
      });
    } catch (error) {
      showMessage(
        elements.trainerIdentityMessage,
        error?.status === 403
          ? "Die Benutzerzuordnung ist nur für Administratoren verfügbar."
          : error?.status === 404
            ? "Benutzer oder Trainer ist nicht mehr verfügbar."
            : error?.status === 409
              ? "Dieser Trainer ist bereits einem anderen aktiven Benutzer zugeordnet."
              : error?.status === 400
                ? "Bitte Benutzer und Trainer erneut auswählen."
                : "Die Trainer-Benutzerzuordnung konnte nicht gespeichert werden.",
      );
      return;
    }

    try {
      trainerIdentityBindings = await fetchTrainerIdentityBindings();
      trainerIdentityAdminReady = true;
      renderTrainerIdentityAdmin();
      showMessage(
        elements.trainerIdentitySuccess,
        "Trainer-Benutzerzuordnung wurde gespeichert.",
      );
    } catch {
      trainerIdentityAdminReady = false;
      trainerIdentityBindings = [];
      if (elements.trainerIdentityWorkspace) {
        elements.trainerIdentityWorkspace.hidden = true;
      }
      showMessage(
        elements.trainerIdentitySuccess,
        "Trainer-Benutzerzuordnung wurde gespeichert, aber die aktualisierte Liste konnte nicht geladen werden. Bitte neu laden.",
      );
    }
  } finally {
    trainerIdentityLoading = false;
    setTrainerIdentityControlsDisabled(false);
  }
}

function syncTrainerIdentitySelection() {
  if (!trainerIdentityAdminReady || !elements.trainerIdentityTrainer) return;
  if (masterdataTrainerOverlayId) {
    elements.trainerIdentityTrainer.value = masterdataTrainerOverlayId;
    return;
  }
  const identityId = elements.trainerIdentityIdentity?.value || "";
  const binding = trainerIdentityBindings.find((item) => item.identityId === identityId);
  const trainerId = binding?.trainerId || "";
  elements.trainerIdentityTrainer.value = [...elements.trainerIdentityTrainer.options].some(
    (option) => option.value === trainerId,
  )
    ? trainerId
    : "";
}

function setTrainerIdentityControlsDisabled(disabled) {
  if (elements.trainerIdentityLoad) {
    elements.trainerIdentityLoad.disabled = disabled;
    elements.trainerIdentityLoad.textContent = trainerIdentityAdminReady
      ? "Neu laden"
      : "Verwalten";
  }
  for (const control of [
    elements.trainerUserUsername,
    elements.trainerUserDisplayName,
    elements.trainerUserEmail,
    elements.trainerUserPassword,
    elements.trainerUserTrainer,
    elements.trainerUserForm?.querySelector("button"),
    elements.trainerIdentityIdentity,
    elements.trainerIdentityTrainer,
    elements.trainerIdentityForm?.querySelector("button"),
  ]) {
    if (control) control.disabled = disabled || !trainerIdentityAdminReady;
  }
}

function renderMasterdataList(container, items, emptyMessage, describe) {
  if (!container) return;
  container.replaceChildren();
  if (items.length === 0) {
    const empty = document.createElement("div");
    empty.className = "masterdata-empty";
    empty.textContent = emptyMessage;
    container.append(empty);
    return;
  }
  for (const item of items) {
    const description = describe(item);
    const row = document.createElement("article");
    row.className = "masterdata-row";
    const title = document.createElement("strong");
    title.textContent = description.title;
    const right = document.createElement("span");
    right.className = "masterdata-row__right";
    right.textContent = description.topRight || "";
    const meta = document.createElement("span");
    meta.className = "masterdata-row__secondary";
    meta.textContent = description.meta || "";
    row.append(title, right, meta);
    if (description.open?.id) {
      row.classList.add("masterdata-row--interactive");
      row.tabIndex = 0;
      row.setAttribute("role", "button");
      row.setAttribute("aria-label", description.title + " öffnen");
      const open = () => openMasterdataEntityOverlay(description.open);
      row.addEventListener("click", open);
      row.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      });
    }
    container.append(row);
  }
}

`;
