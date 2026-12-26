import appTheme from "../appbasis.theme.json";
import { renderAppBasisEmbeddedFoundationCss } from "../../../packages/ui/embedded-foundation";

/**
 * App-specific adapter. The Factory owns the design primitives, while
 * appbasis.theme.json owns this application's branding. The official
 * PWA icon remains the app's artwork and is not a global default.
 */
export const ULC_DESIGN_SYSTEM_CSS = renderAppBasisEmbeddedFoundationCss(appTheme);

/** AP4: one visual close control, 32px appearance on the existing 44px touch area.
 * Existing selectors/ARIA labels and event listeners remain the functional contract.
 * Specificity is intentional: independently loaded feature CSS must not change it.
 */
const ULC_DIALOG_CLOSE_SELECTOR = "button.button:is(.ulc-list-close, .masterdata-overlay-close, .exercise-catalog-overlay-close, .user-admin-dialog__close, .training-plan-icon-close, #masterdata-import-close, #registration-proxy-close, #countdown-settings-close, #training-block-close, #training-block-info-close, #u12-assignment-close, #u12-statistics-close, #u12-details-close, #u14-assignment-close, #u14-statistics-close, #u14-details-close, #kids-assignment-close, #kids-statistics-close, #kids-details-close, #youth-category-close):not([hidden])";

export const ULC_DIALOG_CSS = `
:root {
  --ulc-dialog-close-size: 32px;
  --ulc-dialog-close-radius: 9px;
  --ulc-dialog-scrim: rgb(15 23 42 / 48%);
}
${ULC_DIALOG_CLOSE_SELECTOR} {
  position: relative;
  display: inline-grid;
  place-items: center;
  box-sizing: border-box;
  flex: 0 0 var(--ab-touch-target);
  width: var(--ab-touch-target);
  min-width: var(--ab-touch-target);
  height: var(--ab-touch-target);
  min-height: var(--ab-touch-target);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ab-text-secondary);
  font-size: 0;
  line-height: 1;
}
${ULC_DIALOG_CLOSE_SELECTOR}::before,
${ULC_DIALOG_CLOSE_SELECTOR}::after {
  position: absolute;
  pointer-events: none;
}
${ULC_DIALOG_CLOSE_SELECTOR}::before {
  content: "";
  width: var(--ulc-dialog-close-size);
  height: var(--ulc-dialog-close-size);
  box-sizing: border-box;
  border: 1px solid var(--border-strong);
  border-radius: var(--ulc-dialog-close-radius);
  background: var(--card);
}
${ULC_DIALOG_CLOSE_SELECTOR}::after {
  content: "✕";
  font-size: 16px;
  font-weight: 500;
  line-height: 1;
}
dialog:is(.user-admin-dialog, .registration-proxy-dialog, .countdown-settings-dialog, .u12-details-dialog, .u14-details-dialog, .kids-details-dialog, .u12-statistics-dialog, .u14-statistics-dialog, .kids-statistics-dialog, .u12-matrix-dialog, .u14-matrix-dialog, .kids-matrix-dialog, .youth-category-dialog) {
  border-radius: var(--ab-radius-card);
}
dialog:is(.user-admin-dialog, .registration-proxy-dialog, .countdown-settings-dialog, .u12-details-dialog, .u14-details-dialog, .kids-details-dialog, .u12-statistics-dialog, .u14-statistics-dialog, .kids-statistics-dialog, .u12-matrix-dialog, .u14-matrix-dialog, .kids-matrix-dialog, .youth-category-dialog)::backdrop {
  background: var(--ulc-dialog-scrim);
}
div:is(.masterdata-athlete-backdrop, .masterdata-import-overlay, .training-block-backdrop, .training-block-info-backdrop, .training-plan-backdrop, .training-plan-picker-backdrop, .training-documentation-leave-backdrop),
button.exercise-catalog-overlay-scrim {
  background-color: var(--ulc-dialog-scrim);
}
section:is(.exercise-catalog-filter-sheet, .training-block-info-dialog, .training-plan-picker-dialog, .training-documentation-leave-dialog) {
  border-radius: var(--ab-radius-card);
}
@media (min-width: 481px) {
  section:is(.masterdata-athlete-dialog, .masterdata-import-dialog, .training-block-dialog) {
    border-radius: var(--ab-radius-card) var(--ab-radius-card) 0 0;
  }
}
@media (min-width: 640px) {
  div.exercise-catalog-editor-backdrop { background-color: var(--ulc-dialog-scrim); }
  section:is(.exercise-catalog-editor-dialog, .training-plan-dialog) { border-radius: var(--ab-radius-card); }
}
`;



/** AP4.3: approved ULC page hierarchy and list density, independent of lazy CSS order.
 * Only presentation; feature-specific controls and their accessible names stay intact.
 */
export const ULC_PAGE_LAYOUT_CSS = `
:root {
  --ab-page-title-size: 22px;
  --ulc-section-title-size: 18px;
  --ulc-body-size: 14px;
  --ulc-detail-size: 12px;
  --ulc-list-row-min: 48px;
}
.content { font-size: var(--ulc-body-size); }
.app-section > .hero h1,
.app-section .ab-page-header h1,
.app-section .ab-training-page-header h1,
.app-section .kindertraining-head h1 {
  font-size: var(--ab-page-title-size);
  line-height: 1.2;
}
.app-section .section-heading h2,
.app-section .user-admin-list-heading h2 {
  font-size: var(--ulc-section-title-size);
}
.app-section .masterdata-list-heading .eyebrow {
  display: none;
}
.app-section .masterdata-list,
.app-section .exercise-catalog-list {
  gap: 0;
  border: 1px solid var(--border);
  border-radius: var(--ab-radius-card);
  background: var(--card);
}
.app-section .masterdata-row,
.app-section .exercise-catalog-row,
.app-section .training-block-row,
.app-section .user-admin-row {
  min-height: var(--ulc-list-row-min);
  gap: var(--ab-space-2);
}
.app-section .masterdata-row,
.app-section .exercise-catalog-row {
  border: 0;
  border-bottom: 1px solid var(--border);
  border-radius: 0;
}
.app-section .masterdata-row:first-child,
.app-section .exercise-catalog-row:first-child {
  border-radius: var(--ab-radius-card) var(--ab-radius-card) 0 0;
}
.app-section .masterdata-row:last-child,
.app-section .exercise-catalog-row:last-child {
  border-bottom: 0;
  border-bottom-left-radius: var(--ab-radius-card);
  border-bottom-right-radius: var(--ab-radius-card);
}
.app-section .masterdata-row,
.app-section .training-block-row {
  padding: var(--ab-space-2) var(--ab-space-3);
}
.app-section .exercise-catalog-row__main {
  padding: var(--ab-space-2) var(--ab-space-3);
  gap: var(--ab-space-1);
}
.app-section .masterdata-row strong,
.app-section .exercise-catalog-row__title strong,
.app-section .training-block-row__main strong,
.app-section .user-admin-row__identity strong {
  font-size: var(--ulc-body-size);
  line-height: 1.25;
}
.app-section .masterdata-row span,
.app-section .exercise-catalog-row__meta,
.app-section .exercise-catalog-row__info,
.app-section .training-block-row__audience,
.app-section .training-block-row__meta,
.app-section .user-admin-row__meta,
.app-section .user-admin-row__status {
  font-size: var(--ulc-detail-size);
  line-height: 1.35;
}
/* AP22/AP23: presentation of existing tabs and the native VideoLab checkbox. */
#masterdata .masterdata-category-picker {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
  margin-bottom: 5px;
}
#masterdata .masterdata-category-button[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--ab-brand-soft);
  color: var(--accent);
}
#masterdata .masterdata-tabs {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-bottom: 5px;
}
#masterdata .masterdata-tabs .masterdata-tab { min-width: 0; overflow-wrap: anywhere; }
#masterdata .masterdata-tabs[data-presentation-category="general"] [data-presentation-category="video"],
#masterdata .masterdata-tabs[data-presentation-category="video"] [data-presentation-category="general"] {
  display: none;
}
#masterdata .masterdata-panel { gap: 6px; }
#masterdata .masterdata-list-heading { margin-bottom: 0; }
#masterdata .masterdata-list-heading + .ulc-list-commandbar { margin-top: 0; }
#masterdata #athlete-detail-actions .vl-athlete-setting {
  position: relative;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: var(--ab-touch-target);
  margin: 0;
  padding: 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--control-radius);
  background: var(--card);
  color: var(--secondary);
  font-size: .82rem;
  font-weight: 800;
  text-align: center;
}
#masterdata #athlete-detail-actions .vl-athlete-setting input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
#masterdata #athlete-detail-actions .vl-athlete-setting:has(input:checked) {
  background: var(--ab-brand-soft);
  border-color: var(--accent);
  color: var(--accent);
}
#masterdata #athlete-detail-actions .vl-athlete-setting:has(input:checked) span::before { content: "✓ "; }
#masterdata #athlete-detail-actions .vl-athlete-setting:has(input:disabled) {
  opacity: .5;
}
#masterdata #athlete-detail-actions .vl-athlete-setting input:disabled { cursor: default; }
#masterdata #athlete-detail-actions .vl-athlete-setting:has(input:focus-visible) {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
@media (max-width: 600px) {
  .content { padding-inline: var(--ab-space-3); }
  .app-section > .hero { padding-bottom: var(--ab-space-3); }
  .app-section .masterdata-panel { gap: var(--ab-space-3); }
  .app-section .exercise-catalog-list-card { padding: var(--ab-space-3); }
}
`;


/** AP4.4: shared list commands and removable filter chips. */
export const ULC_FILTER_ICON_HTML = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 5h18M6 12h12M10 19h4"/></svg>';

export const ULC_LIST_INTERACTION_CSS = `
.app-section .ulc-list-commandbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: var(--ab-space-2);
  margin-bottom: var(--ab-space-2);
  padding: 0;
  background: transparent;
  border: 0;
  box-shadow: none;
}
.app-section .ulc-list-filter-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: var(--ab-touch-target);
  min-height: var(--ab-touch-target);
  padding: 0 8px;
}
.ulc-list-filter-toggle svg { flex: 0 0 auto; }
.ulc-list-filter-badge { display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 999px; background: var(--accent); color: var(--ab-brand-contrast); font-size: .7rem; font-weight: 800; }
.ulc-list-filter-badge[hidden] { display: none; }
.app-section .ulc-list-more { width: var(--ab-touch-target); min-height: var(--ab-touch-target); padding: 0; font-size: 1.4rem; }
.ulc-filter-chips { display: flex; flex-wrap: wrap; column-gap: var(--ab-space-2); margin: 0 0 var(--ab-space-2); }
.ulc-filter-chips[hidden] { display: none; }
.ulc-filter-chip { display: inline-flex; align-items: center; min-height: var(--ab-touch-target); padding: 0; border: 0; background: transparent; color: var(--accent); cursor: pointer; font-size: var(--ulc-detail-size); font-weight: 650; }
.ulc-filter-chip span { padding: 6px 10px; border-radius: 999px; background: var(--ab-brand-soft); overflow-wrap: anywhere; }
.ulc-list-dialog { width: min(460px, calc(100vw - 24px)); max-width: 100%; max-height: min(86dvh, 700px); padding: 0; border: 1px solid var(--border); border-radius: var(--ab-radius-card); color: var(--text); background: var(--card); overflow: auto; }
.ulc-list-dialog[open] { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
.ulc-list-dialog::backdrop { background: var(--ulc-dialog-scrim); }
.ulc-list-dialog-header { position: sticky; top: 0; z-index: 1; display: flex; justify-content: space-between; align-items: center; gap: var(--ab-space-2); padding: 8px 12px; background: var(--card); border-bottom: 1px solid var(--border); }
.ulc-list-dialog-header h2 { margin: 0; font-size: var(--ulc-section-title-size); }
.ulc-list-dialog-body { display: grid; gap: var(--ab-space-2); padding: var(--ab-space-3); overflow-y: auto; }
.ulc-list-dialog-body > .button { width: 100%; min-height: var(--ab-touch-target); text-align: left; }
.ulc-list-dialog-body > label { min-width: 0; }
.ulc-list-dialog-body .setting-checkbox, .ulc-list-dialog-body .masterdata-inactive-toggle { display: flex; align-items: center; gap: var(--ab-space-2); min-height: var(--ab-touch-target); }
.ulc-list-dialog-body .masterdata-inactive-toggle { white-space: normal; }
.app-section .masterdata-list-heading .masterdata-heading-actions { flex-wrap: nowrap; }
.app-section .masterdata-hero { display: flex; justify-content: space-between; align-items: center; gap: var(--ab-space-2); }
.app-section .masterdata-hero h1 { margin: 0; }
.app-section .user-admin-filters.ulc-list-commandbar { margin-top: var(--ab-space-2); }
.app-section .user-admin-filters input { min-height: var(--ab-touch-target); }
.ulc-list-dialog-footer { display: grid; grid-template-columns: 1fr 1.2fr; gap: var(--ab-space-2); padding: 8px 12px max(12px, env(safe-area-inset-bottom)); border-top: 1px solid var(--border); background: var(--card); }
.app-section .exercise-catalog-filter-sheet { grid-template-rows: auto minmax(0, 1fr) auto; }
@media (max-width: 600px) {
  .app-section .exercise-catalog-hero.ab-training-page-header { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
  .app-section .exercise-catalog-hero-actions { width: auto; flex-wrap: nowrap; gap: var(--ab-space-2); }
  .ulc-list-dialog { margin: auto auto 0; width: 100%; max-width: 100%; border-radius: var(--ab-radius-card) var(--ab-radius-card) 0 0; }
  .app-section .exercise-catalog-filter-sheet { left: 0; right: 0; bottom: 0; border-radius: var(--ab-radius-card) var(--ab-radius-card) 0 0; }
  .app-section .exercise-catalog-filter-grid { grid-template-columns: minmax(0, 1fr); }
}
`;

export const ULC_LIST_INTERACTION_SCRIPT = `
function ulcRenderFilterChips(container, fields, focusTarget) {
  if (!container) return;
  container.replaceChildren();
  for (const [control, defaultValue, label] of fields) {
    if (!control) continue;
    const checkbox = control.type === "checkbox";
    const value = checkbox ? control.checked : String(control.value || "").trim();
    if (value === defaultValue || (!checkbox && !value)) continue;
    const selected = checkbox ? (value ? "Ja" : "Nein") : control.selectedOptions?.[0]?.textContent?.trim() || value;
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "ulc-filter-chip";
    chip.setAttribute("aria-label", label + ": " + selected + " – Filter entfernen");
    const text = document.createElement("span");
    text.textContent = label + ": " + selected + " ×";
    chip.append(text);
    chip.addEventListener("click", () => {
      if (checkbox) control.checked = defaultValue;
      else control.value = defaultValue;
      control.dispatchEvent(new Event("change", { bubbles: true }));
      focusTarget?.focus();
    });
    container.append(chip);
  }
  container.hidden = container.childElementCount === 0;
}
function ulcOpenListDialog(dialog) {
  if (dialog && !dialog.open) dialog.showModal();
}
function ulcCloseListDialog(dialog) {
  if (dialog?.open) dialog.close();
}

// App-local list presentation: read existing selection and invoke existing tabs.
function ulcBindMasterdataPresentation(root) {
  if (!root) return;
  const tabs = root.querySelector(".masterdata-tabs");
  if (tabs && !root.querySelector(".masterdata-category-picker")) {
    const picker = document.createElement("div");
    picker.className = "masterdata-category-picker";
    picker.setAttribute("aria-label", "Stammdaten-Kategorien");
    const groups = [["general", "Allgemein", "athletes"], ["video", "VideoLab", "video-disciplines"]];
    const sync = () => {
      const current = tabs.querySelector('[aria-selected="true"]');
      const category = current?.dataset.masterdataTab.startsWith("video-") ? "video" : "general";
      tabs.dataset.presentationCategory = category;
      for (const control of picker.children) {
        control.setAttribute("aria-pressed", String(control.dataset.masterdataCategoryButton === category));
      }
    };
    for (const [category, label, firstTab] of groups) {
      const control = document.createElement("button");
      control.type = "button";
      control.className = "masterdata-tab masterdata-category-button";
      control.dataset.masterdataCategoryButton = category;
      control.textContent = label;
      control.addEventListener("click", () => {
        if (tabs.dataset.presentationCategory === category) return;
        const first = tabs.querySelector('[data-masterdata-tab="' + firstTab + '"]');
        if (first && !first.hidden && !first.disabled) first.click();
      });
      picker.append(control);
    }
    for (const control of tabs.querySelectorAll("[data-masterdata-tab]")) {
      control.dataset.presentationCategory = control.dataset.masterdataTab.startsWith("video-") ? "video" : "general";
    }
    tabs.before(picker);
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(tabs, { subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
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

if (typeof document !== "undefined" && typeof MutationObserver !== "undefined") {
  const bind = () => ulcBindMasterdataPresentation(document.querySelector("#masterdata"));
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind, { once: true });
  else bind();
}
`;

// One mobile header layout for all four training pages. The app's component
// choices remain local, while shared geometry stays here rather than drifting
// between otherwise identical modules.
export const ULC_TRAINING_PAGE_HEADER_CSS = `
@media (max-width: 600px) {
  .ab-training-page-header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
    margin-bottom: 10px;
    padding-block: 8px;
  }
  .ab-training-page-header > div:first-child { min-width: 0; flex: 1 1 170px; }
  .ab-training-page-header .eyebrow,
  .ab-training-page-header .summary { display: none; }
  .ab-training-page-header h1 { margin: 0; overflow-wrap: anywhere; }
  .exercise-catalog-hero-actions { justify-content: flex-start; width: 100%; }
  .exercise-catalog-hero-actions .button:not([hidden]) { min-height: 40px; }
  .exercise-catalog-hero-actions #exercise-catalog-new { margin-left: auto; }
  #training-block-new:not([hidden]) { flex: 0 0 40px; min-height: 40px; }
  .training-documentation-hero > .button { align-self: flex-start; min-height: var(--ab-touch-target); white-space: normal; }
  .training-plan-week-nav { min-width: 0; }
  .training-plan-week-nav .button { min-height: var(--ab-touch-target); }
}
`;
