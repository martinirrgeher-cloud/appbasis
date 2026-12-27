import {it} from "vitest";
import * as runtime from "../worker/videolab-schema-readiness";
import {assertHistoricalAp15Admission,assertDeclaredInventoryAdmission,assertAdmissionPrerequisites}
  from "./support/schema-admission-contract.ts";

it("preserves V25 and rejects partial or unknown AP15 states",()=>assertHistoricalAp15Admission(runtime));
it("requires the exact declared schema identity and isolates preview",()=>assertDeclaredInventoryAdmission(runtime));
it("requires every existing structure and ACL proof for each profile",()=>assertAdmissionPrerequisites(runtime));
