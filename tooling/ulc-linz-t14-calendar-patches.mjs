/**
 * Squash-safe byte-for-byte reconstruction of the reviewed T14 Worker source.
 * These patches are applied ONLY to an isolated build worktree, never main.
 * Old and new Git blob SHAs are checked before/after each exact replacement.
 */
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {resolve,sep} from "node:path";

export const PINNED_CALENDAR_PATCHES=Object.freeze([
  {
    "path": "apps/ulc-linz/worker/index.ts",
    "beforeHash": "5e228ac39fc8b1bc3b3dce7275a73d89de6742a4",
    "afterHash": "d6759991b53a4aa5a9392571d91c8102d0b09724",
    "replacements": [
      [
        "import { registrationCalendarHttpResponse } from \"./registration-calendar-http\";",
        "import { registrationCalendarHttpResponse } from \"./registration-calendar-http\";\nimport { isUlcG04ProtectedProductionOrigin } from \"./registration-calendar-activation\";"
      ],
      [
        "    // Explicit two-key release gate plus DB identity/trigger/privileges\n    // attestation at runtime. No v17 access for existing Preview/Production.\n    ...(env.APPBASIS_REGISTRATION_CALENDAR_V17 === \"enabled\" &&\n        env.APPBASIS_RUNTIME_ENVIRONMENT === \"generated-preview-ulc-linz\" &&\n        env.APPBASIS_GENERATED_APP_ID === \"ulc-linz\"\n      ? { registrationCalendarActivation: \"isolated-preview-v17\" as const }\n      : {}),",
        "    // Preserve the existing Preview-only flag. The separately released\n    // production origin uses its OWN exact database-role/SQL-trigger fence;\n    // no extra binding, global setting, or generic Worker activation.\n    ...(env.APPBASIS_REGISTRATION_CALENDAR_V17 === \"enabled\" &&\n        env.APPBASIS_RUNTIME_ENVIRONMENT === \"generated-preview-ulc-linz\" &&\n        env.APPBASIS_GENERATED_APP_ID === \"ulc-linz\"\n      ? { registrationCalendarActivation: \"isolated-preview-v17\" as const }\n      : isUlcG04ProtectedProductionOrigin(baseURL, env)\n        ? { registrationCalendarActivation: \"protected-production-v17\" as const }\n        : {}),"
      ]
    ]
  },
  {
    "path": "apps/ulc-linz/worker/postgres.ts",
    "beforeHash": "bc5e22aaef1305d0cbae0820aacacf70c57d46a1",
    "afterHash": "7adc5da50e9f5aadd2f90ea471c7f67fc86d4c63",
    "replacements": [
      [
        "import { verifyUlcG04PreviewCalendarReadiness } from \"./registration-calendar-activation\";",
        "import { verifyUlcG04PreviewCalendarReadiness, verifyUlcG04ProductionCalendarReadiness } from \"./registration-calendar-activation\";"
      ],
      [
        "  /** Explicit isolated-preview-only activation, never the default. */\n  registrationCalendarActivation?: \"isolated-preview-v17\";",
        "  /** Both modes independently attest database name, exact application role, and SQL guard. */\n  registrationCalendarActivation?: \"isolated-preview-v17\" | \"protected-production-v17\";"
      ],
      [
        "    // This branch does not turn on v17. Only the separately approved Preview\n    // Worker flag can request activation, and the DB attestation fails closed.\n    const registrationCalendar =\n      options.registrationCalendarActivation === \"isolated-preview-v17\"\n        ? await (async () => {\n            await verifyUlcG04PreviewCalendarReadiness(applicationSql);\n            return new PostgresUlcRegistrationCalendarRepository(applicationSql);\n          })()\n        : null;",
        "    // Never infer calendar access from existing tables. The explicitly selected\n    // Preview/Production mode must pass its own current DB, app-role, privilege\n    // and enabled-trigger attestation before exposing any calendar API/writes.\n    const calendarMode = options.registrationCalendarActivation;\n    const registrationCalendar =\n      calendarMode === \"isolated-preview-v17\" || calendarMode === \"protected-production-v17\"\n        ? await (async () => {\n            if (calendarMode === \"isolated-preview-v17\") {\n              await verifyUlcG04PreviewCalendarReadiness(applicationSql);\n            } else {\n              await verifyUlcG04ProductionCalendarReadiness(applicationSql);\n            }\n            return new PostgresUlcRegistrationCalendarRepository(applicationSql);\n          })()\n        : null;"
      ]
    ]
  }
]);

function blobHash(buffer) {
  return createHash("sha1").update("blob "+buffer.length+"\\0","utf8").update(buffer).digest("hex");
}
function must(ok,message){if(!ok)throw new Error("T14 calendar overlay denied: "+message)}
export async function overlayReviewedUlcT14CalendarRuntime(buildRoot) {
  must(typeof buildRoot==="string"&&buildRoot.startsWith("/"),"absolute isolated root required");
  const root=resolve(buildRoot),output=[];
  for(const entry of PINNED_CALENDAR_PATCHES){
    const path=resolve(root,entry.path);
    must(path.startsWith(root+sep),"path escapes isolated root");
    const oldBytes=await readFile(path);
    must(blobHash(oldBytes)===entry.beforeHash,"original live blob drift: "+entry.path);
    let content=oldBytes.toString("utf8");
    for(const [from,to] of entry.replacements){
      must(typeof from==="string"&&typeof to==="string"&&from.length>0&&content.split(from).length===2,
        "exact reviewed replacement not found once: "+entry.path);
      content=content.replace(from,to);
    }
    const bytes=Buffer.from(content,"utf8");
    must(blobHash(bytes)===entry.afterHash,"reviewed replacement bytes differ: "+entry.path);
    await writeFile(path,bytes,{mode:0o644});
    output.push(Object.freeze({path:entry.path,sha:entry.afterHash}));
  }
  return Object.freeze(output);
}
