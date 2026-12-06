/** T22: reviewed training blocks filter layout applied ONLY to isolated Stage build.
 * The T11/T19 protected production Worker source remains unchanged.
 * The source Git blob and each text anchor are single-occurrence checked;
 * the complete output must match this exact reviewed Git blob.
 */
export const T22_TRAINING_BLOCKS_OVERLAY = Object.freeze({
  "path": "apps/ulc-linz/worker/training-blocks-ui.ts",
  "t19Blob": "b34e21553ed032bf1acb896829d64bd77bbf0f14",
  "reviewedBlob": "627b9676e7728005b00dd86b20ba6a0cbcbc813a",
  "patches": [
    [
      "              <label>Suche\n                <input id=\"training-block-search\" type=\"search\" maxlength=\"160\" placeholder=\"Block suchen …\" autocomplete=\"off\" />\n              </label>\n              <label>Kategorie\n                <select id=\"training-block-category-filter\">\n                  <option value=\"all\">Alle Kategorien</option>\n                  <option value=\"uncategorized\">Ohne Kategorie</option>\n                </select>\n              </label>\n              <details class=\"training-block-extra-filters\">\n                <summary class=\"ab-disclosure\">Weitere Filter <span class=\"training-block-extra-filters__state\" id=\"training-block-filter-summary-state\"></span></summary>\n                <div class=\"training-block-extra-filters__fields\">\n                  <label>Gruppe\n                    <select id=\"training-block-audience-filter\">\n                      <option value=\"all\">Alle Gruppen</option>\n                      <option value=\"clubwide\">Generell gültig</option>\n                    </select>\n                  </label>\n                  <label>Status\n                    <select id=\"training-block-status-filter\">\n                      <option value=\"active\">Aktiv</option>\n                      <option value=\"all\">Alle</option>\n                      <option value=\"archived\">Archiv</option>\n                    </select>\n                  </label>\n                </div>\n              </details>",
      "              <label class=\"training-block-filter-search\">Suche\n                <input id=\"training-block-search\" type=\"search\" maxlength=\"160\" placeholder=\"Block suchen …\" autocomplete=\"off\" />\n              </label>\n              <label>Gruppe\n                <select id=\"training-block-audience-filter\">\n                  <option value=\"all\">Alle Gruppen</option>\n                  <option value=\"clubwide\">Generell gültig</option>\n                </select>\n              </label>\n              <label>Kategorie\n                <select id=\"training-block-category-filter\">\n                  <option value=\"all\">Alle Kategorien</option>\n                  <option value=\"uncategorized\">Ohne Kategorie</option>\n                </select>\n              </label>\n              <details class=\"training-block-extra-filters\">\n                <summary class=\"ab-disclosure\">Statusfilter <span class=\"training-block-extra-filters__state\" id=\"training-block-filter-summary-state\"></span></summary>\n                <div class=\"training-block-extra-filters__fields\">\n                  <label>Status\n                    <select id=\"training-block-status-filter\">\n                      <option value=\"active\">Aktiv</option>\n                      <option value=\"all\">Alle</option>\n                      <option value=\"archived\">Archiv</option>\n                    </select>\n                  </label>\n                </div>\n              </details>"
    ],
    [
      ".training-block-commandbar {\n  display: grid;\n  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);\n  gap: 8px;\n  margin-bottom: 10px;\n  padding: 12px;\n}\n",
      ".training-block-commandbar {\n  display: grid;\n  grid-template-columns: minmax(0, 1.5fr) repeat(2, minmax(0, 1fr));\n  gap: 8px;\n  margin-bottom: 10px;\n  padding: 12px;\n}\n"
    ],
    [
      ".training-block-extra-filters__fields {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n  padding: 6px 0 4px;\n}\n",
      ".training-block-extra-filters__fields {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr);\n  gap: 8px;\n  padding: 6px 0 4px;\n}\n.training-block-extra-filters__fields > label { max-width: 280px; }\n"
    ],
    [
      "  .training-block-commandbar {\n    grid-template-columns: repeat(2, minmax(0, 1fr));\n    gap: 8px;\n    padding: 10px;\n  }\n  .training-block-extra-filters { grid-column: 1 / -1; }\n",
      "  .training-block-commandbar {\n    grid-template-columns: repeat(2, minmax(0, 1fr));\n    gap: 8px;\n    padding: 10px;\n  }\n  .training-block-filter-search { grid-column: 1 / -1; }\n  .training-block-extra-filters { grid-column: 1 / -1; }\n"
    ],
    [
      "const advancedCount = Number(audience !== \"all\") + Number(status !== \"active\");",
      "// The group selector is always visible; only the collapsed status filter counts here.\n  const advancedCount = Number(status !== \"active\");"
    ]
  ]
});
