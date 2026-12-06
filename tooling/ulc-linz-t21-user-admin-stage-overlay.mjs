/** T21 UI-only patch applied exclusively to the isolated Stage build.
 * Main's byte-pinned T11/T19 production sources must never be edited.
 * Both the unchanged source and exact target are verified as Git blobs.
 * The existing T18 hide of ulc.production.admin is preserved verbatim.
 */
export const T21_USER_ADMIN_OVERLAY = Object.freeze({
  "path": "apps/ulc-linz/worker/user-admin-ui.ts",
  "t19Blob": "61155b7021b1da87cb918a100d3587b4ccb17485",
  "reviewedBlob": "a292d29a69a6d0d2bb5f5b639dda12ab1538739a",
  "patches": [
    [
      "      <div class=\"user-admin-access-list\" id=\"user-admin-access-list\"></div>\n      <div class=\"user-admin-dialog__footer\">",
      "      <div class=\"user-admin-access-list\" id=\"user-admin-access-list\"></div>\n      <p class=\"user-admin-pending\" id=\"user-admin-access-pending\" role=\"status\" aria-live=\"polite\">Keine ungespeicherten Änderungen.</p>\n      <div class=\"user-admin-dialog__footer\">"
    ],
    [
      ".user-admin-filters input, .user-admin-filters select { width: 100%; min-width: 0; min-height: 40px; font-size: 16px; }\n.user-admin-list { display: grid; gap: 0; min-width: 0; }",
      ".user-admin-filters input, .user-admin-filters select { width: 100%; min-width: 0; min-height: 40px; font-size: 16px; }\n.user-admin-pending { margin: 10px 0 0; color: var(--secondary); font-size: .84rem; }\n.user-admin-pending[data-dirty=\"true\"] { font-weight: 700; color: var(--text); }\n.user-admin-list { display: grid; gap: 0; min-width: 0; }"
    ],
    [
      "  accessList: document.querySelector(\"#user-admin-access-list\"),\n  accessForm: document.querySelector(\"#user-admin-access-form\"),",
      "  accessList: document.querySelector(\"#user-admin-access-list\"),\n  accessPending: document.querySelector(\"#user-admin-access-pending\"),\n  accessForm: document.querySelector(\"#user-admin-access-form\"),"
    ],
    [
      "userAdminElements.statusFilter?.addEventListener(\"change\", renderUserAdminList);\nuserAdminElements.role?.addEventListener(\"change\", renderUserAdminTargets);",
      "userAdminElements.statusFilter?.addEventListener(\"change\", renderUserAdminList);\nuserAdminElements.accessList?.addEventListener(\"change\", (event) => {\n  if (event.target?.matches?.(\"[data-user-access-module]\")) refreshUserAdminAccessPending();\n});\nuserAdminElements.role?.addEventListener(\"change\", renderUserAdminTargets);"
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
