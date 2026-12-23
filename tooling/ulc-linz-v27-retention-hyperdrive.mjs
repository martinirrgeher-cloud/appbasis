import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {parseUlcLinzProductionDatabaseUrl,resolveUlcLinzProductionHyperdrive} from "./ulc-linz-m6-production-hyperdrive.mjs";
import {defineGeneratedPreviewHyperdriveTarget,resolveGeneratedPreviewHyperdrive} from "./generated-preview-hyperdrive.mjs";
import {V27_PROTECTED_RETENTION_ROLE} from "./ulc-linz-v27-protected-acl.mjs";

export const RETENTION_TARGET=defineGeneratedPreviewHyperdriveTarget({appId:"ulc-linz",environment:"production",name:"appbasis-ulc-linz-production-retention",database:"neondb"});
export function validateRetentionUrls(applicationUrl,retentionUrl){
  const app=parseUlcLinzProductionDatabaseUrl(applicationUrl);
  const retention=parseUlcLinzProductionDatabaseUrl(retentionUrl);
  if(retention.user!==V27_PROTECTED_RETENTION_ROLE||app.user===retention.user||! /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,62}$/.test(app.user))throw Error("Distinct canonical lifecycle database roles required");
  return app.user;
}
export async function resolveRetentionBindings({applicationUrl,retentionUrl,...common}){
  const runtimeRole=validateRetentionUrls(applicationUrl,retentionUrl);
  const app=await resolveUlcLinzProductionHyperdrive({...common,databaseUrl:applicationUrl});
  const retention=await resolveGeneratedPreviewHyperdrive({...common,target:RETENTION_TARGET,databaseUrl:retentionUrl});
  if(app.id===retention.id)throw Error("Distinct lifecycle Hyperdrive bindings required");
  return {applicationId:app.id,retentionId:retention.id,runtimeRole};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{const result=await resolveRetentionBindings({applicationUrl:process.env.ULC_LINZ_PRODUCTION_DATABASE_URL,retentionUrl:process.env.ULC_LINZ_PROTECTED_RETENTION_DATABASE_URL,accountId:process.env.CLOUDFLARE_ACCOUNT_ID,apiToken:process.env.CLOUDFLARE_API_TOKEN});process.stdout.write(JSON.stringify(result)+"\n");}
  catch{console.error("Protected lifecycle bindings could not be verified.");process.exitCode=1;}
}
