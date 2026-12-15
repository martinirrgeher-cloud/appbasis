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
const ULC_DIALOG_CLOSE_SELECTOR = "button.button:is(.masterdata-overlay-close, .exercise-catalog-overlay-close, .user-admin-dialog__close, .training-plan-icon-close, #masterdata-import-close, #registration-proxy-close, #countdown-settings-close, #training-block-close, #training-block-info-close, #u12-assignment-close, #u12-statistics-close, #u12-details-close, #u14-assignment-close, #u14-statistics-close, #u14-details-close, #kids-assignment-close, #kids-statistics-close, #kids-details-close, #youth-category-close):not([hidden])";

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
@media (max-width: 600px) {
  .content { padding-inline: var(--ab-space-3); }
  .app-section > .hero { padding-bottom: var(--ab-space-3); }
  .app-section .masterdata-panel { gap: var(--ab-space-3); }
  .app-section .exercise-catalog-list-card { padding: var(--ab-space-3); }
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
  .training-documentation-hero > .button { align-self: flex-start; min-height: 40px; white-space: normal; }
  .training-plan-week-nav { min-width: 0; }
  .training-plan-week-nav .button { min-height: 40px; }
}
`;
