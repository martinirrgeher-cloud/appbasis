// Shadow-only planner. Never use this output to skip an existing required job.
import { classifyUlcScope } from "./ci-ulc-scope.mjs";
export function previewScope(input){
  const full={scope:"full",reason:"unproven or nonlocal change",required:["all"],activation:false};
  try {
    if(classifyUlcScope(input)!=="ulc-local")return full;
    return {scope:"ulc-local-candidate",reason:"existing exact local allowlist; indirect dependencies not yet certified",
      required:["all"],candidate:["ulc","shared-dependencies","all-security","all-postgres","all-browser","release-contracts"],
      activation:false};
  } catch {return full;}
}
