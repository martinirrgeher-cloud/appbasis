import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {parseAdditiveColumns,verifyReusableAdditive,verifyV23Bootstrap,verifyAppliedAdditiveMigration,
  assertAdditiveState,verifyAppendOnlySchemaSource,V23_DISTANCE_READY_SQL,ADDITIVE_COLUMN_PROBE_SQL,V23_BASELINE,V23_MAIN,V23_HEAD,V23_BRANCH,V23_POLICY_BRANCH,V23_PATHS,V23_POLICY_PATHS,V23_MIGRATION,V23_BOOTSTRAP_MODE,ADDITIVE_MODE,
  V24_BASELINE,V24_MAIN,V24_HEAD,V24_BRANCH,V24_POLICY_BRANCH,V24_PATHS,V24_POLICY_PATHS,V24_MIGRATION,V24_BOOTSTRAP_MODE,V24_PROFILE_READY_SQL,verifyV24ProfileReady,isV24BackupCandidate,V24_BACKUP_NOT_BEFORE,V24_POLICY_MAIN,V24_POLICY_HEAD,V24_RESTORE_RECOVERY_BRANCH,V24_RESTORE_RECOVERY_PATHS,V24_RESTORE_RECOVERY_MAIN,V24_RESTORE_RECOVERY_HEAD,V24_PRIVACY_BRANCH,V24_PRIVACY_PATHS,V24_PRIVACY_MAIN,V24_PRIVACY_HEAD,V24_WORKER_RECOVERY_BRANCH,V24_WORKER_RECOVERY_PATHS,V24_FAILED_PREFLIGHT_RUN,V24_FAILED_PREFLIGHT_JOB,isV24OldWorkerRecovery,isV24OldWorkerDenied}
  from "./ulc-linz-production-only-additive.mjs";
import {admitV2Release} from "./ulc-linz-release-v2-admission.mjs";
import {projectReviewedV23HistoricalManifest} from "./test-fixtures/ulc-linz-reviewed-lifecycle.mjs";
const sha="a".repeat(40),head="b".repeat(40),main="c".repeat(40);
const trusted=(number,merge_commit_sha,sha,ref)=>({number,merged:true,merged_at:"2026-12-16T21:00:00Z",merge_commit_sha,base:{ref:"main"},
  head:{sha,ref,repo:{full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}}},user:{login:"martinirrgeher-cloud"}});
const summary=commit=>({user:{login:"chatgpt-codex-connector[bot]"},body:"<!-- codex-review-state:v1 "+JSON.stringify({code_review:{commit_sha:commit,status:"completed",has_any_findings:false,has_unresolved_findings:false}})+" -->"});
const migrationPath="apps/ulc-linz/migrations/0023_ulc_linz_example.sql";
const declarationPath="apps/ulc-linz/release-admissions/v24.json";
const migrationText="-- additive\nALTER TABLE public.ulc_linz_training_plan ADD COLUMN new_note text;\nALTER TABLE public.ulc_linz_training_plan ADD COLUMN new_data jsonb NULL;\n";
const baseManifest={manifestVersion:1,application:"ulc-linz",dialect:"postgresql",owners:[{id:"ulc-linz-lifecycle",root:"apps/ulc-linz",schemaVersion:23,migrations:Array.from({length:23},(_,i)=>"apps/ulc-linz/migrations/"+String(i).padStart(4,"0")+"_ulc_linz_test.sql")}]};
const targetManifest={...baseManifest,owners:[{...baseManifest.owners[0],schemaVersion:24,migrations:[...baseManifest.owners[0].migrations,migrationPath]}]};
const declaration={version:1,kind:"ulc-additive-column-v1",fromSchemaVersion:23,toSchemaVersion:24,migrationPath,migrationSha256:createHash("sha256").update(migrationText).digest("hex")};
const evidence={declarationPath,declaration,baseManifest,targetManifest,migrationText,verifiedSourceTree:true};
const changes=[{path:declarationPath,status:"A"},{path:migrationPath,status:"A"},{path:"apps/ulc-linz/appbasis.database.json",status:"M"},{path:"apps/ulc-linz/worker/training-plan-ui.ts",status:"M"}];
const baseline={...V23_BASELINE,sourceSha:sha};
const compare={status:"ahead",total_commits:1,commits:[{sha:main}]};
const finalPr=trusted(1100,main,head,"feat/test");
const input={baseline,compare,mainSha:main,pr:finalPr,changes,reviews:[],comments:[],issueComments:[summary(head)],mainCiPassed:true,additiveEvidence:evidence};
const fail=x=>assert.throws(()=>admitV2Release(x),/ULC RELEASE V2 STOP/);
test("reusable next-version additive lane: immutable source, owner append, CRITICAL risk and independent review",()=>{
  const plan=admitV2Release(input);
  assert.equal(plan.sourceMode,ADDITIVE_MODE);assert.equal(plan.risk,"CRITICAL");
  assert.equal(plan.additiveMigration.columns.length,2);
  assert.deepEqual(plan.additiveMigration.columns[0],{table:"ulc_linz_training_plan",column:"new_note",type:"text"});
  for(const extra of ["tooling/ulc-linz-production-only-release.mjs","tooling/ulc-linz-production-only-workflow.test.mjs","tooling/ulc-linz-release-v2-admission.test.mjs","tooling/generated-database-manifest.mjs",".github/workflows/ci.yml","apps/ulc-linz/worker/ui.ts","apps/ulc-linz/worker/user-admin.ts","apps/ulc-linz/migrations/0022_ulc_linz_videolab_distance.sql"])fail({...input,changes:[...changes,{path:extra,status:"M"}]});
  fail({...input,changes:changes.map(x=>x.path===migrationPath?{...x,status:"M"}:x)});
  fail({...input,changes:changes.map(x=>x.path===declarationPath?{...x,status:"M"}:x)});
  fail({...input,additiveEvidence:{...evidence,verifiedSourceTree:false}});
  fail({...input,additiveEvidence:{...evidence,migrationText:migrationText+"-- drift"}});
  fail({...input,additiveEvidence:{...evidence,targetManifest:{...targetManifest,owners:[...targetManifest.owners,{id:"foreign"}]}}});
  fail({...input,mainCiPassed:false});fail({...input,issueComments:[]});
  fail({...input,additiveEvidence:undefined});
});
test("strict additive grammar refuses writes, defaults, old definitions, ACL, security tables, multiple SQL shapes",()=>{
  assert.equal(parseAdditiveColumns(migrationText).length,2);
  for(const sql of ["DROP TABLE public.ulc_linz_training_plan;","ALTER TABLE public.ulc_linz_training_plan ADD COLUMN v text DEFAULT 'x';",
    "ALTER TABLE public.ulc_linz_training_plan ADD COLUMN IF NOT EXISTS v text;","ALTER TABLE public.ulc_linz_training_plan ADD COLUMN v text NOT NULL;",
    "ALTER TABLE public.ulc_linz_user_permissions ADD COLUMN v text;","ALTER TABLE public.ulc_linz_training_plan ADD COLUMN role_id text;",
    "ALTER TABLE public.appbasis_training_plan ADD COLUMN v text;","ALTER TABLE public.ulc_linz_video_measurement ADD COLUMN v text;","ALTER TABLE public.ulc_linz_training_plan ADD COLUMN v text; UPDATE public.ulc_linz_training_plan SET v='x';",
    "CREATE TABLE public.ulc_linz_new (id text);","ALTER TABLE public.ulc_linz_training_plan ADD COLUMN v text /* x */;",
    "ALTER TABLE public.ulc_linz_training_plan ADD COLUMN v text; ALTER TABLE public.ulc_linz_training_plan ADD COLUMN v text;",
    "ALTER TABLE public.ulc_linz_training_plan ADD COLUMN v text","ALTER TABLE public.ulc_linz_training_plan ADD COLUMN v text, ADD COLUMN w text;"])assert.throws(()=>parseAdditiveColumns(sql),/ULC RELEASE V2 STOP/);
});
test("V23 transition is exact one-use signed base, two independently reviewed trees and exact path/status scope",()=>{
  const finalPr=trusted(1101,main,head,V23_POLICY_BRANCH);
  const pr=trusted(1002,V23_MAIN,V23_HEAD,V23_BRANCH);
  const segment={pr,previousSha:V23_BASELINE.sourceSha,verifiedPRGates:true,verifiedMainCI:true,verifiedReview:true,verifiedSourceTree:true,changes:V23_PATHS};
  const ev={mode:V23_BOOTSTRAP_MODE,segments:[segment],finalChanges:V23_POLICY_PATHS,verifiedFinalSourceTree:true};
  const x={...input,baseline:V23_BASELINE,pr:finalPr,compare:{status:"ahead",total_commits:2,commits:[{sha:V23_MAIN},{sha:main}]},changes:[...new Map([...V23_POLICY_PATHS,...V23_PATHS].map(x=>[x.path,x])).values()],maintenanceEvidence:ev,additiveEvidence:undefined};
  assert.equal(admitV2Release(x).sourceMode,V23_BOOTSTRAP_MODE);
  assert.deepEqual(admitV2Release(x).additiveMigration,V23_MIGRATION);
  fail({...x,baseline:{...V23_BASELINE,sourceSha:sha}});
  fail({...x,changes:[...x.changes,{path:"apps/ulc-linz/migrations/0023_unreviewed.sql",status:"A"}]});
  for(const flag of ["verifiedPRGates","verifiedMainCI","verifiedReview","verifiedSourceTree"])fail({...x,maintenanceEvidence:{...ev,segments:[{...segment,[flag]:false}]}});
  fail({...x,maintenanceEvidence:{...ev,verifiedFinalSourceTree:false}});
  fail({...x,pr:{...finalPr,head:{...finalPr.head,ref:"other"}}});
  fail({...x,issueComments:[]});
});
test("database proof is fixed read-only SQL, exact v23, strict nullable columns and bound preflight state",async()=>{
  const worker=readFileSync(new URL("../apps/ulc-linz/worker/videolab-postgres.ts",import.meta.url),"utf8");
  assert.ok(worker.includes(V23_DISTANCE_READY_SQL),"shared V23 attestation must match runtime");
  const migration=admitV2Release(input).additiveMigration;
  const calls=[];const tx={unsafe:async(sql,params)=>{calls.push({sql,params});return [{ready:true}];}};
  assert.equal(await verifyAppliedAdditiveMigration(tx,{migration,tableCount:75}),true);
  assert.deepEqual(calls.map(x=>x.sql),[V23_DISTANCE_READY_SQL,ADDITIVE_COLUMN_PROBE_SQL,ADDITIVE_COLUMN_PROBE_SQL]);
  assert.deepEqual(calls[1].params,["ulc_linz_training_plan","new_note","text"]);
  await assert.rejects(verifyAppliedAdditiveMigration(tx,{migration,tableCount:74}),/ULC RELEASE V2 STOP/);
  let count=0;await assert.rejects(verifyAppliedAdditiveMigration({unsafe:async()=>[{ready:++count===1}]},{migration,tableCount:75}),/live migration attestation failed/);
  await assert.rejects(verifyAppliedAdditiveMigration({unsafe:async()=>[{ready:false}]},{migration:V23_MIGRATION,tableCount:75}),/live migration attestation failed/);
  assert.equal(assertAdditiveState({additiveMigration:migration},{additiveMigration:migration,additiveMigrationVerified:true}),true);
  assert.throws(()=>assertAdditiveState({additiveMigration:migration},{additiveMigration:migration}),/ULC RELEASE V2 STOP/);
  assert.throws(()=>assertAdditiveState({additiveMigration:migration},{additiveMigration:{...migration,toSchemaVersion:99},additiveMigrationVerified:true}),/ULC RELEASE V2 STOP/);
});

test("schema generator code cannot be smuggled through append-only support",()=>{
  const previousMigration=baseManifest.owners[0].migrations.at(-1);
  const before='  schemaVersion: 23,\n  migrations: [\n    "'+previousMigration+'",\n  ],\n';
  const after=before.replace("schemaVersion: 23,","schemaVersion: 24,").replace('"'+previousMigration+'",','"'+previousMigration+'",\n    "'+migrationPath+'",');
  const args={...declaration,previousMigration,before,after};
  assert.equal(verifyAppendOnlySchemaSource(args),true);
  assert.throws(()=>verifyAppendOnlySchemaSource({...args,after:after+"console.log('unrelated');"}),/ULC RELEASE V2 STOP/);
  const path="tooling/generated-database-manifest.mjs";
  const modified={...input,changes:[...changes,{path,status:"M"}],additiveEvidence:{...evidence,schemaSources:{[path]:{before,after}}}};
  assert.equal(admitV2Release(modified).sourceMode,ADDITIVE_MODE);
  fail({...modified,additiveEvidence:{...modified.additiveEvidence,schemaSources:{[path]:{before,after:after+"// unrelated change"}}}});
});

test("historical fixture projects only verified current inventory with exact V23 owner prefixes",()=>{
  const historical=JSON.parse(readFileSync(new URL("./test-fixtures/ulc-linz-v23-historical-manifest.json",import.meta.url),"utf8"));
  const app=structuredClone(historical);const o=app.owners.at(-1);
  o.schemaVersion++;o.migrations.push(migrationPath);
  const inventory={application:"ulc-linz",persistentOwners:structuredClone(app.owners),
    repositorySchemaReview:{declaredMigrationCount:53,expectedLifecycleSchemaVersion:24}};
  assert.deepEqual(projectReviewedV23HistoricalManifest({app,inventory,historical}),{manifest:historical,laterMigrations:[migrationPath]});
  assert.throws(()=>projectReviewedV23HistoricalManifest({app,inventory:{...inventory,repositorySchemaReview:{...inventory.repositorySchemaReview,declaredMigrationCount:52}},historical}));
  const drift=structuredClone(app);drift.owners.at(-1).migrations[0]="apps/ulc-linz/migrations/0000_ulc_linz_unreviewed.sql";
  assert.throws(()=>projectReviewedV23HistoricalManifest({app:drift,inventory:{...inventory,persistentOwners:drift.owners},historical}));
});

test("AP5.1 V24 critical transition is exact one-use and preserves all predecessor and policy gates",()=>{
  const finalPr=trusted(1102,main,head,V24_POLICY_BRANCH);
  const pr=trusted(1004,V24_MAIN,V24_HEAD,V24_BRANCH);
  const segment={pr,previousSha:V24_BASELINE.sourceSha,verifiedPRGates:true,verifiedMainCI:true,verifiedReview:true,verifiedSourceTree:true,changes:V24_PATHS};
  const ev={mode:V24_BOOTSTRAP_MODE,segments:[segment],finalChanges:V24_POLICY_PATHS,verifiedFinalSourceTree:true};
  const x={...input,baseline:V24_BASELINE,pr:finalPr,compare:{status:"ahead",total_commits:2,commits:[{sha:V24_MAIN},{sha:main}]},
    changes:[...new Map([...V24_POLICY_PATHS,...V24_PATHS].map(x=>[x.path,x])).values()],maintenanceEvidence:ev,additiveEvidence:undefined};
  const plan=admitV2Release(x);
  assert.equal(plan.sourceMode,V24_BOOTSTRAP_MODE);assert.equal(plan.risk,"CRITICAL");assert.deepEqual(plan.additiveMigration,V24_MIGRATION);
  fail({...x,baseline:{...V24_BASELINE,sourceSha:sha}});
  fail({...x,compare:{...x.compare,commits:[{sha},{sha:main}]}});
  fail({...x,changes:[...x.changes,{path:"apps/ulc-linz/migrations/0024_ulc_linz_unreviewed.sql",status:"A"}]});
  for(const flag of ["verifiedPRGates","verifiedMainCI","verifiedReview","verifiedSourceTree"])
    fail({...x,maintenanceEvidence:{...ev,segments:[{...segment,[flag]:false}]}});
  fail({...x,maintenanceEvidence:{...ev,verifiedFinalSourceTree:false}});
  fail({...x,maintenanceEvidence:{...ev,finalChanges:V24_POLICY_PATHS.slice(1)}});
  fail({...x,pr:{...finalPr,head:{...finalPr.head,ref:"other"}}});
  fail({...x,issueComments:[]});fail({...x,mainCiPassed:false});
  const sql=readFileSync(new URL("../"+V24_MIGRATION.migrationPath,import.meta.url));
  assert.equal(createHash("sha1").update("blob "+sql.length+"\0").update(sql).digest("hex"),V24_MIGRATION.migrationBlob);
});
test("V24 requires exact migration object, 76 tables and fixed metadata ACL proof",async()=>{
  const calls=[];const tx={unsafe:async(sql,params)=>{calls.push({sql,params});return [{ready:true}];}};
  assert.equal(await verifyAppliedAdditiveMigration(tx,{migration:V24_MIGRATION,tableCount:76}),true);
  assert.deepEqual(calls.map(x=>x.sql),[V24_PROFILE_READY_SQL]);
  for(const tableCount of [74,75,77])await assert.rejects(verifyAppliedAdditiveMigration(tx,{migration:V24_MIGRATION,tableCount}),/ULC RELEASE V2 STOP/);
  await assert.rejects(verifyAppliedAdditiveMigration(tx,{migration:{...V24_MIGRATION,migrationBlob:sha},tableCount:76}),/ULC RELEASE V2 STOP/);
  await assert.rejects(verifyV24ProfileReady({unsafe:async()=>[{ready:false}]}),/ULC RELEASE V2 STOP/);
  await assert.rejects(verifyV24ProfileReady({unsafe:async()=>[]}),/ULC RELEASE V2 STOP/);
  assert.equal(await verifyV24ProfileReady(tx),true);
  assert.match(V24_PROFILE_READY_SQL,/neondb_owner/);assert.match(V24_PROFILE_READY_SQL,/attacl IS NOT NULL/);
  assert.match(V24_PROFILE_READY_SQL,/NOT a.is_grantable/);assert.match(V24_PROFILE_READY_SQL,/relrowsecurity/);
  assert.throws(()=>assertAdditiveState({additiveMigration:V24_MIGRATION},{additiveMigration:V24_MIGRATION,additiveMigrationVerified:false}),/ULC RELEASE V2 STOP/);
});

test("V24 cannot reuse a successful backup created before signed V23 production",()=>{
  assert.equal(isV24BackupCandidate({conclusion:"success",created_at:"2026-12-16T14:28:26Z"}),false);
  assert.equal(isV24BackupCandidate({conclusion:"success",created_at:V24_BACKUP_NOT_BEFORE}),false);
  assert.equal(isV24BackupCandidate({conclusion:"success",created_at:"2026-12-17T06:00:00Z"}),true);
  assert.equal(isV24BackupCandidate({conclusion:"failure",created_at:"2026-12-17T06:00:00Z"}),false);
  assert.equal(isV24BackupCandidate({conclusion:"success",created_at:"invalid"}),false);
});

test("AP5.1 offline restore recovery admits exactly three reviewed squashes, not any extra policy or workflow",()=>{
  const finalPr=trusted(1103,main,head,V24_RESTORE_RECOVERY_BRANCH);
  const pr=trusted(1004,V24_MAIN,V24_HEAD,V24_BRANCH);
  const policy=trusted(1007,V24_POLICY_MAIN,V24_POLICY_HEAD,V24_POLICY_BRANCH);
  const gate={verifiedPRGates:true,verifiedMainCI:true,verifiedReview:true,verifiedSourceTree:true};
  const first={pr,previousSha:V24_BASELINE.sourceSha,...gate,changes:V24_PATHS};
  const second={pr:policy,previousSha:V24_MAIN,...gate,changes:V24_POLICY_PATHS};
  const ev={mode:V24_BOOTSTRAP_MODE,segments:[first,second],finalChanges:V24_RESTORE_RECOVERY_PATHS,verifiedFinalSourceTree:true};
  const x={...input,baseline:V24_BASELINE,pr:finalPr,compare:{status:"ahead",total_commits:3,commits:[{sha:V24_MAIN},{sha:V24_POLICY_MAIN},{sha:main}]},
    changes:[...new Map([...V24_PATHS,...V24_POLICY_PATHS,...V24_RESTORE_RECOVERY_PATHS].map(y=>[y.path,y])).values()],maintenanceEvidence:ev,additiveEvidence:undefined};
  assert.equal(admitV2Release(x).sourceMode,V24_BOOTSTRAP_MODE);
  for(const flag of Object.keys(gate))fail({...x,maintenanceEvidence:{...ev,segments:[first,{...second,[flag]:false}]}});
  fail({...x,maintenanceEvidence:{...ev,segments:[first,{...second,pr:{...policy,head:{...policy.head,sha:head}}}]}});
  fail({...x,maintenanceEvidence:{...ev,finalChanges:V24_RESTORE_RECOVERY_PATHS.slice(1)}});
  fail({...x,compare:{...x.compare,commits:[{sha:V24_MAIN},{sha},{sha:main}]}});
  fail({...x,changes:[...x.changes,{path:".github/workflows/another.yml",status:"M"}]});
  fail({...x,issueComments:[]});
});

test("AP5.1 privacy maintenance admits only the pinned fourth independently reviewed squash",()=>{
  const finalPr=trusted(1104,main,head,V24_PRIVACY_BRANCH);
  const gate={verifiedPRGates:true,verifiedMainCI:true,verifiedReview:true,verifiedSourceTree:true};
  const first={pr:trusted(1004,V24_MAIN,V24_HEAD,V24_BRANCH),previousSha:V24_BASELINE.sourceSha,...gate,changes:V24_PATHS};
  const second={pr:trusted(1007,V24_POLICY_MAIN,V24_POLICY_HEAD,V24_POLICY_BRANCH),previousSha:V24_MAIN,...gate,changes:V24_POLICY_PATHS};
  const third={pr:trusted(1008,V24_RESTORE_RECOVERY_MAIN,V24_RESTORE_RECOVERY_HEAD,V24_RESTORE_RECOVERY_BRANCH),previousSha:V24_POLICY_MAIN,...gate,changes:V24_RESTORE_RECOVERY_PATHS};
  const ev={mode:V24_BOOTSTRAP_MODE,segments:[first,second,third],finalChanges:V24_PRIVACY_PATHS,verifiedFinalSourceTree:true};
  const x={...input,baseline:V24_BASELINE,pr:finalPr,compare:{status:"ahead",total_commits:4,commits:[{sha:V24_MAIN},{sha:V24_POLICY_MAIN},{sha:V24_RESTORE_RECOVERY_MAIN},{sha:main}]},
    changes:[...new Map([...V24_PATHS,...V24_POLICY_PATHS,...V24_RESTORE_RECOVERY_PATHS,...V24_PRIVACY_PATHS].map(y=>[y.path,y])).values()],maintenanceEvidence:ev,additiveEvidence:undefined};
  assert.equal(admitV2Release(x).sourceMode,V24_BOOTSTRAP_MODE);
  for(const flag of Object.keys(gate))fail({...x,maintenanceEvidence:{...ev,segments:[first,second,{...third,[flag]:false}]}});
  fail({...x,maintenanceEvidence:{...ev,segments:[first,second,{...third,pr:{...third.pr,head:{...third.pr.head,sha:head}}}]}});
  fail({...x,maintenanceEvidence:{...ev,finalChanges:V24_PRIVACY_PATHS.slice(1)}});
  fail({...x,compare:{...x.compare,commits:[{sha:V24_MAIN},{sha:V24_POLICY_MAIN},{sha},{sha:main}]}});
  fail({...x,changes:[...x.changes,{path:".github/workflows/another.yml",status:"M"}]});
  fail({...x,issueComments:[]});
});

test("AP5.1 Worker recovery admits exactly the fifth independently reviewed squash",()=>{
  const finalPr=trusted(1105,main,head,V24_WORKER_RECOVERY_BRANCH);
  const gate={verifiedPRGates:true,verifiedMainCI:true,verifiedReview:true,verifiedSourceTree:true};
  const first={pr:trusted(1004,V24_MAIN,V24_HEAD,V24_BRANCH),previousSha:V24_BASELINE.sourceSha,...gate,changes:V24_PATHS};
  const second={pr:trusted(1007,V24_POLICY_MAIN,V24_POLICY_HEAD,V24_POLICY_BRANCH),previousSha:V24_MAIN,...gate,changes:V24_POLICY_PATHS};
  const third={pr:trusted(1008,V24_RESTORE_RECOVERY_MAIN,V24_RESTORE_RECOVERY_HEAD,V24_RESTORE_RECOVERY_BRANCH),previousSha:V24_POLICY_MAIN,...gate,changes:V24_RESTORE_RECOVERY_PATHS};
  const fourth={pr:trusted(1009,V24_PRIVACY_MAIN,V24_PRIVACY_HEAD,V24_PRIVACY_BRANCH),previousSha:V24_RESTORE_RECOVERY_MAIN,...gate,changes:V24_PRIVACY_PATHS};
  const ev={mode:V24_BOOTSTRAP_MODE,segments:[first,second,third,fourth],finalChanges:V24_WORKER_RECOVERY_PATHS,verifiedFinalSourceTree:true};
  const x={...input,baseline:V24_BASELINE,pr:finalPr,compare:{status:"ahead",total_commits:5,commits:[{sha:V24_MAIN},{sha:V24_POLICY_MAIN},{sha:V24_RESTORE_RECOVERY_MAIN},{sha:V24_PRIVACY_MAIN},{sha:main}]},
    changes:[...new Map([...V24_PATHS,...V24_POLICY_PATHS,...V24_RESTORE_RECOVERY_PATHS,...V24_PRIVACY_PATHS,...V24_WORKER_RECOVERY_PATHS].map(y=>[y.path,y])).values()],maintenanceEvidence:ev,additiveEvidence:undefined};
  assert.equal(admitV2Release(x).sourceMode,V24_BOOTSTRAP_MODE);
  for(const flag of Object.keys(gate))fail({...x,maintenanceEvidence:{...ev,segments:[first,second,third,{...fourth,[flag]:false}]}});
  fail({...x,maintenanceEvidence:{...ev,segments:[first,second,third,{...fourth,pr:{...fourth.pr,head:{...fourth.pr.head,sha:head}}}]}});
  fail({...x,maintenanceEvidence:{...ev,finalChanges:V24_WORKER_RECOVERY_PATHS.slice(1)}});
  fail({...x,compare:{...x.compare,commits:[{sha:V24_MAIN},{sha:V24_POLICY_MAIN},{sha:V24_RESTORE_RECOVERY_MAIN},{sha},{sha:main}]}});
  fail({...x,changes:[...x.changes,{path:".github/workflows/another.yml",status:"M"}]});
  fail({...x,issueComments:[]});
});

test("old V23 fail-closed preflight requires exact V24 proof, signed baseline, no earlier upload",()=>{
  const plan={sourceMode:V24_BOOTSTRAP_MODE,baseline:V24_BASELINE,additiveMigration:V24_MIGRATION,reviewed:{sourceSha:main}};
  const run={id:V24_FAILED_PREFLIGHT_RUN,head_sha:V24_PRIVACY_MAIN,path:".github/workflows/ulc-linz-production-only-release.yml",repository:{full_name:"martinirrgeher-cloud/appbasis"},head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure"};
  const steps=[
    [6,"Offline Admission, source pins, exact permanent tests and Wrangler CLI syntax","success"],
    [7,"READ-ONLY live Production latest signed Production baseline, source+main-CI, auth, Hyperdrives, G04-v17 Neon70 and existing K2 backup","failure"],
    [8,"OFFLINE build reviewed permanent canonical JS for both Stage and Production; byte-identical with route ON (NO PROVIDER WRITE)","skipped"],
    [9,"Upload single NEW Production Worker version WITHOUT changing traffic; recheck every binding (NO STAGE)","skipped"],
    [10,"Immutable pre-deploy source/live fence; deploy ONLY checked Production version to 100%; smoke and URL ON","skipped"],
    [11,"Sign independent Permanent Production-only LIVE receipt; user Fachabnahme and Stage mirroring still separate","skipped"],
  ].map(([number,name,conclusion])=>({number,name,conclusion,status:"completed"}));
  const job={id:V24_FAILED_PREFLIGHT_JOB,run_id:run.id,head_sha:V24_PRIVACY_MAIN,name:"production-only-worker",status:"completed",conclusion:"failure",steps};
  const x={plan,live:{productionVersion:V24_BASELINE.productionVersion},dbEvidence:{tableCount:76,role:"ulc_linz_application",additiveMigrationVerified:true},previousMainSha:V24_PRIVACY_MAIN,run,jobs:{total_count:1,jobs:[job]}};
  assert.equal(isV24OldWorkerRecovery(x),true);
  for(const bad of [
    {...x,plan:{...plan,sourceMode:ADDITIVE_MODE}},
    {...x,plan:{...plan,baseline:{...V24_BASELINE,sourceSha:sha}}},
    {...x,plan:{...plan,additiveMigration:{...V24_MIGRATION,kind:"wrong"}}},
    {...x,previousMainSha:sha},
    {...x,live:{productionVersion:"wrong"}},
    {...x,dbEvidence:{...x.dbEvidence,tableCount:75}},
    {...x,dbEvidence:{...x.dbEvidence,additiveMigrationVerified:false}},
    {...x,run:{...run,run_attempt:2}},
    {...x,run:{...run,head_sha:sha}},
    {...x,jobs:{total_count:2,jobs:[job,job]}},
    {...x,jobs:{total_count:1,jobs:[{...job,steps:steps.map(s=>s.number===9?{...s,conclusion:"success"}:s)}]}},
    {...x,jobs:{total_count:1,jobs:[{...job,steps:steps.slice(0,-1)}]}},
  ])assert.equal(isV24OldWorkerRecovery(bad),false);
});
test("only exact old fail-closed JSON may pass one-time preflight; new Worker is always strict",()=>{
  const body={error:{code:"INTERNAL_ERROR",message:"The generated application request failed."}};
  assert.equal(isV24OldWorkerDenied({status:500,body,recovery:true}),true);
  assert.equal(isV24OldWorkerDenied({status:500,body}),false);
  assert.equal(isV24OldWorkerDenied({status:500,body,recovery:true,expectNew:true}),false);
  for(const status of [200,204,302,404,502,503,504])assert.equal(isV24OldWorkerDenied({status,body,recovery:true}),false);
  for(const wrong of [null,{}, {error:{code:"OTHER",message:body.error.message}}, {error:{...body.error,secret:"unexpected"}}, {...body,data:[]}])
    assert.equal(isV24OldWorkerDenied({status:500,body:wrong,recovery:true}),false);
  for(const status of [401,403])assert.equal(isV24OldWorkerDenied({status,expectNew:true}),true);
});
