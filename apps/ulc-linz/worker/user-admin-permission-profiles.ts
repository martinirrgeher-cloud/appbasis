/**
 * Reusable, auditable ULC module-permission presets.
 *
 * A permission profile is NOT a technical identity role. In particular,
 * "Funktionär" cannot grant organization-admin authority or bypass the
 * membership/subject authorization checks.
 */
export const ULC_USER_ACCESS_MODULES = Object.freeze([
  { key: "kindertraining", label: "Kindertraining" },
  { key: "u12", label: "U12" },
  { key: "u14", label: "U14" },
  { key: "irrgeher", label: "Irrgeher" },
  { key: "athletes", label: "Stammdaten" },
  { key: "exercise_catalog", label: "Übungskatalog" },
  { key: "training_blocks", label: "Trainingsblöcke" },
  { key: "training_planning", label: "Trainingsplanung" },
  { key: "training_documentation", label: "Trainingsdokumentation" },
  { key: "countdown", label: "Countdown" },
  { key: "videolab_statistics", label: "Statistik · Zeitmessung" },
] as const);

export type UlcUserSourceRole = "admin" | "trainer" | "athlete" | "parent" | "functionary";
export type UlcUserAccessChoice = "none" | "view" | "edit";

export interface UlcPermissionPreset {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly sourceRole: UlcUserSourceRole;
  readonly modules: readonly { readonly key: string; readonly level: UlcUserAccessChoice }[];
}

const MODULE_KEYS = ULC_USER_ACCESS_MODULES.map(module => module.key);

// Organization-level module APIs are deliberately inaccessible to athlete/parent
// identities, even if someone gives them a capability. Only expose the
// subject-safe athlete documentation module and personal countdown as editable.
// Parent documentation currently has no subject-safe runtime endpoint.
export const ULC_PERMISSION_EDITABLE_BY_ROLE: Readonly<Record<UlcUserSourceRole, readonly string[]>> =
  Object.freeze({
    // The user-administration access service requires athletes:edit. Keep
    // this single administrative capability non-revocable to prevent lockout.
    admin: Object.freeze(MODULE_KEYS.filter(key => key !== "athletes")),
    trainer: Object.freeze([...MODULE_KEYS]),
    functionary: Object.freeze(["athletes", "exercise_catalog", "training_blocks",
      "training_planning", "training_documentation", "countdown", "videolab_statistics"]),
    athlete: Object.freeze(["training_documentation", "countdown"]),
    parent: Object.freeze(["countdown"]),
  });

function preset(
  id: string,
  name: string,
  description: string,
  sourceRole: UlcPermissionPreset["sourceRole"],
  levels: Readonly<Partial<Record<(typeof MODULE_KEYS)[number], UlcUserAccessChoice>>>,
): UlcPermissionPreset {
  const editable = ULC_PERMISSION_EDITABLE_BY_ROLE[sourceRole];
  return Object.freeze({
    id, name, description, sourceRole,
    modules: Object.freeze(ULC_USER_ACCESS_MODULES.map(({ key }) => Object.freeze({
      key, level: editable.includes(key) ? (levels[key] ?? "none") : "none",
    }))),
  });
}

export const ULC_PERMISSION_PRESETS: readonly UlcPermissionPreset[] = Object.freeze([
  preset("administrator", "Administrator", "Alle App-Module, technische Administratorrolle bleibt separat", "admin", {
    kindertraining: "edit", u12: "edit", u14: "edit", irrgeher: "edit", athletes: "edit",
    exercise_catalog: "edit", training_blocks: "edit", training_planning: "edit",
    training_documentation: "edit", countdown: "edit", videolab_statistics: "edit",
  }),
  preset("kindertrainer", "Kindertrainer", "Kindertraining, U12 und U14 betreuen", "trainer", {
    kindertraining: "edit", u12: "edit", u14: "edit", irrgeher: "edit", countdown: "edit",
  }),
  preset("leistungstrainer", "Leistungstrainer", "Planung, Katalog und Training", "trainer", {
    kindertraining: "view", athletes: "edit", exercise_catalog: "edit",
    training_blocks: "edit", training_planning: "edit",
    training_documentation: "edit", countdown: "edit", videolab_statistics: "edit",
  }),
  preset("funktionaer", "Funktionär", "Vereinsorganisation und Einsicht – ohne Systemadministration", "functionary", {
    athletes: "view", exercise_catalog: "view", training_blocks: "view",
    training_planning: "view", training_documentation: "view", countdown: "view", videolab_statistics: "view",
  }),
  preset("athlet", "Athlet", "Persönliche Trainingsdokumentation und Countdown", "athlete", {
    training_documentation: "view", countdown: "edit",
  }),
  preset("eltern", "Eltern", "Countdown lesen; Eltern-Doku derzeit nicht verfügbar", "parent", {
    countdown: "view",
  }),
]);

export function permissionPresetsForRole(sourceRole: UlcUserSourceRole): readonly UlcPermissionPreset[] {
  return ULC_PERMISSION_PRESETS.filter(profile => profile.sourceRole === sourceRole);
}
