/** T21 UI-only patch applied exclusively to the isolated Stage build.
 * Main's byte-pinned T11/T19 production sources must never be edited.
 * Both the unchanged source and exact target are verified as Git blobs.
 */
export const T21_USER_ADMIN_OVERLAY = Object.freeze({
  "path": "apps/ulc-linz/worker/user-admin-ui.ts",
  "t19Blob": "3974874187a01f077483094bbb00032ed0c13a35",
  "reviewedBlob": "b3304c8045676ebc85fc9016a10276b7adf46a46",
  "patches": [
    [
      "    </div>\n    <div id=\"user-admin-list\" class=\"user-admin-list\"></div>",
      "    </div>\n    <label class=\"user-admin-technical-toggle\">\n      <input id=\"user-admin-show-technical\" type=\"checkbox\" />\n      Technische Konten anzeigen\n    </label>\n    <p class=\"user-admin-list-help\">Nur Listenanzeige: Konten werden nicht gesperrt, gelöscht oder in ihren Rechten verändert.</p>\n    <div id=\"user-admin-list\" class=\"user-admin-list\"></div>"
    ],
    [
      "      <div class=\"user-admin-access-list\" id=\"user-admin-access-list\"></div>\n      <div class=\"user-admin-dialog__footer\">",
      "      <div class=\"user-admin-access-list\" id=\"user-admin-access-list\"></div>\n      <p class=\"user-admin-pending\" id=\"user-admin-access-pending\" role=\"status\" aria-live=\"polite\">Keine ungespeicherten Änderungen.</p>\n      <div class=\"user-admin-dialog__footer\">"
    ],
    [
      ".user-admin-filters input, .user-admin-filters select { width: 100%; min-width: 0; min-height: 40px; font-size: 16px; }\n.user-admin-list { display: grid; gap: 0; min-width: 0; }",
      ".user-admin-filters input, .user-admin-filters select { width: 100%; min-width: 0; min-height: 40px; font-size: 16px; }\n.user-admin-technical-toggle { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; font-size: .88rem; cursor: pointer; }\n.user-admin-technical-toggle input { width: 18px; height: 18px; margin: 0; flex: 0 0 auto; }\n.user-admin-list-help { margin: 0 0 10px; color: var(--secondary); font-size: .77rem; }\n.user-admin-pending { margin: 10px 0 0; color: var(--secondary); font-size: .84rem; }\n.user-admin-pending[data-dirty=\"true\"] { font-weight: 700; color: var(--text); }\n.user-admin-list { display: grid; gap: 0; min-width: 0; }"
    ],
    [
      "  statusFilter: document.querySelector(\"#user-admin-status-filter\"),\n  form: document.querySelector(\"#user-admin-form\"),",
      "  statusFilter: document.querySelector(\"#user-admin-status-filter\"),\n  showTechnical: document.querySelector(\"#user-admin-show-technical\"),\n  form: document.querySelector(\"#user-admin-form\"),"
    ],
    [
      "  accessList: document.querySelector(\"#user-admin-access-list\"),\n  accessForm: document.querySelector(\"#user-admin-access-form\"),",
      "  accessList: document.querySelector(\"#user-admin-access-list\"),\n  accessPending: document.querySelector(\"#user-admin-access-pending\"),\n  accessForm: document.querySelector(\"#user-admin-access-form\"),"
    ],
    [
      "userAdminElements.statusFilter?.addEventListener(\"change\", renderUserAdminList);\nuserAdminElements.role?.addEventListener(\"change\", renderUserAdminTargets);",
      "userAdminElements.statusFilter?.addEventListener(\"change\", renderUserAdminList);\nuserAdminElements.showTechnical?.addEventListener(\"change\", renderUserAdminList);\nuserAdminElements.accessList?.addEventListener(\"change\", (event) => {\n  if (event.target?.matches?.(\"[data-user-access-module]\")) refreshUserAdminAccessPending();\n});\nuserAdminElements.role?.addEventListener(\"change\", renderUserAdminTargets);"
    ],
    [
      "  if (userAdminElements.statusFilter) userAdminElements.statusFilter.value = \"all\";\n  userAdminElements.list?.replaceChildren();",
      "  if (userAdminElements.statusFilter) userAdminElements.statusFilter.value = \"all\";\n  if (userAdminElements.showTechnical) userAdminElements.showTechnical.checked = false;\n  userAdminElements.list?.replaceChildren();"
    ],
    [
      "  const statusFilter = userAdminElements.statusFilter?.value || \"all\";\n  const isIncomplete = (user) =>",
      "  const statusFilter = userAdminElements.statusFilter?.value || \"all\";\n  const showTechnical = userAdminElements.showTechnical?.checked === true;\n  // This is a purely local display filter, never a status/role mutation.\n  // Match the exact previously identified service identity only. In\n  // particular \"ulc.admin\" and all other ordinary admins remain visible.\n  const isTechnical = (user) => user.sourceRole === \"admin\" &&\n    String(user.displayName || \"\").trim().toLocaleLowerCase(\"de-AT\") ===\n      \"ulc linz production technical admin\";\n  const isIncomplete = (user) =>"
    ],
    [
      "    return statusMatches && text.includes(search);",
      "    return (showTechnical || !isTechnical(user)) &&\n      statusMatches && text.includes(search);"
    ],
    [
      "  userAdminAccessSnapshot = null;\n  userAdminElements.accessList?.replaceChildren();\n  showMessage(userAdminElements.accessMessage, \"\");",
      "  userAdminAccessSnapshot = null;\n  userAdminElements.accessList?.replaceChildren();\n  if (userAdminElements.accessPending) {\n    userAdminElements.accessPending.textContent = \"Keine ungespeicherten Änderungen.\";\n    userAdminElements.accessPending.dataset.dirty = \"false\";\n  }\n  showMessage(userAdminElements.accessMessage, \"\");"
    ],
    [
      "    userAdminElements.accessList.append(row);\n  }\n}\n\nfunction applyUserAdminPermissionProfile() {",
      "    userAdminElements.accessList.append(row);\n  }\n  refreshUserAdminAccessPending();\n}\n\nfunction refreshUserAdminAccessPending() {\n  const snapshot = userAdminAccessSnapshot;\n  const changes = snapshot\n    ? snapshot.modules.filter(module => {\n        const select = [...(userAdminElements.accessList?.querySelectorAll(\"[data-user-access-module]\") || [])]\n          .find(item => item.dataset.userAccessModule === module.key);\n        return select && select.value !== module.level;\n      }).length\n    : 0;\n  if (userAdminElements.accessPending) {\n    userAdminElements.accessPending.textContent = changes\n      ? String(changes) + \" Modulrechte geändert – noch nicht gespeichert.\"\n      : \"Keine ungespeicherten Änderungen.\";\n    userAdminElements.accessPending.dataset.dirty = changes ? \"true\" : \"false\";\n  }\n  if (userAdminElements.accessSave) {\n    userAdminElements.accessSave.disabled = userAdminBusy || !snapshot?.editable || changes === 0;\n  }\n}\n\nfunction applyUserAdminPermissionProfile() {"
    ],
    [
      "      select.value = selections.get(select.dataset.userAccessModule);\n    }\n  }\n}\n\nasync function saveUserAdminAccess(event) {",
      "      select.value = selections.get(select.dataset.userAccessModule);\n    }\n  }\n  refreshUserAdminAccessPending();\n}\n\nasync function saveUserAdminAccess(event) {"
    ],
    [
      "  if (userAdminElements.accessSave) userAdminElements.accessSave.disabled = userAdminBusy;",
      "  if (userAdminElements.accessSave) userAdminElements.accessSave.disabled = userAdminBusy || !userAdminAccessSnapshot?.editable || !userAdminAccessHasChanges();"
    ]
  ]
});
