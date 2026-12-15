/** F2 exact reviewed source-chain admission, single signed v22 production baseline.
 * Preserve all independent PR/main checks, CRITICAL classification, live/provider
 * fences and operator approval. No generic maintenance or protected-path exception.
 * This branch cannot admit a subsequent release after the signed baseline advances.
 */
export const F2_MODE="reviewed-f2-frontend-after-test-maintenance";
export const F2_BASE=Object.freeze({"sourceSha":"98998967b9e8860e6b0c498eddeff82ff64d6386","productionVersion":"4a6c0002-c145-43eb-a6ea-fd4ea96914aa","deploymentReceiptId":8577530679,"runId":49618784849,"environment":"ulc-linz-production-only-evidence"});
const SHA=/^[a-f0-9]{40}$/;
const must=(v,s)=>{if(!v)throw Error("F2 RELEASE STOP: "+s);};
const ordered=xs=>Array.isArray(xs)?xs.map(x=>({path:x.path,status:x.status})).sort((a,b)=>a.path.localeCompare(b.path)):null;
const eq=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
const freezePaths=xs=>Object.freeze(xs.map(Object.freeze));
export const F2_PREDECESSORS=Object.freeze([
  {
    "number": 990,
    "merge": "1187edbe5463619fcca2753a709cab6da6ce3530",
    "head": "69b4ee5eae1de71b9d7e21ad073f4a08794cc05b",
    "changes": [
      {
        "path": ".github/workflows/ci.yml",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/athletes-restore-reconciliation.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/canonical-test-schema.ts",
        "status": "A"
      },
      {
        "path": "apps/ulc-linz/test/data-export.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/fixtures/schema-v19-69-tables.historical.json",
        "status": "A"
      },
      {
        "path": "apps/ulc-linz/test/kindertraining.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/lifecycle-persistence.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/lifecycle.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/p03-draft-subject-write-fence.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/p03-live-training-session-actor-permission.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/p03-live-training-session-writer-guard.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/p03-live-training-session-writer-scope.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/p06-fresh-restore-fence-v19.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/p07-catalog-erasure-fence.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/p3-cross-owner-current69.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/p4-documentation-real-membership.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/p4-three-protected-modules-real-role.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/p5-one-pass-http-functional.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/privacy-schema-manifest-coverage.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/registration-calendar.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/trainer-identity.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-e2b-masterdata.postgres.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-g04-calendar-v17-preview.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-g04-calendar-v17-preview.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-g04-v17-activation-readiness.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-p24-favorites-deadlock-safe.postgres.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-p24-lock-order-concurrency.postgres.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-retired-oneoff-production-releases.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-stage-production-parity.test.mjs",
        "status": "D"
      },
      {
        "path": "tooling/ulc-linz-t52-individual-sets.test.mjs",
        "status": "M"
      }
    ]
  },
  {
    "number": 991,
    "merge": "5b6623c0382401709bfedbb71cb8bc90db4cc277",
    "head": "edbbfa464606d3c2306ba8cb76ff38a27d50e1aa",
    "changes": [
      {
        "path": ".github/workflows/ci.yml",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/privacy-schema-manifest-coverage.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/retention-claim.postgres.e2e.test.ts",
        "status": "M"
      },
      {
        "path": "tooling/module-update-plan.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/test-fixtures/ulc-linz-reviewed-lifecycle.mjs",
        "status": "A"
      },
      {
        "path": "tooling/ulc-linz-app-generation.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-d4-preview-contract.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-lifecycle-schema-reconcile.postgres.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-m5-permission-provisioning.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-m5-principal-access-orchestration.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-m5-principal-permission-mapping.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-p02-h-application-acl.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-p02-j-manifest-reconciliation.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-p02-j-manifest-reconciliation.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-p03-d-subject-fence.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-p03-e-marked-erasure.test.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-p3-release-inventory.mjs",
        "status": "M"
      },
      {
        "path": "tooling/ulc-linz-p3-release-inventory.test.mjs",
        "status": "M"
      }
    ]
  },
  {
    "number": 992,
    "merge": "656659e62fc3adf702bdec515d79e660603cf362",
    "head": "a46be913a08781b4238d620c5eba139dfacffc9e",
    "changes": [
      {
        "path": "apps/ulc-linz/test/b06-deferred-view-css.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/b09-youth-shared-pure.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/u12-statistics-export.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/u12-statistics.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/ui-disclosures.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/youth-attendance-status-g01.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/youth-statistics-a042.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/test/youth-trainer-statistics.test.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/worker/u12-ui.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/worker/ui.ts",
        "status": "M"
      },
      {
        "path": "apps/ulc-linz/worker/youth-shared-script.ts",
        "status": "M"
      }
    ]
  }
].map(x=>Object.freeze({...x,changes:freezePaths(x.changes)})));
export const F2_POLICY_PATHS=freezePaths([{"path":"tooling/ulc-linz-production-only-f2.mjs","status":"A"},{"path":"tooling/ulc-linz-release-v2-admission.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-release.mjs","status":"M"},{"path":"tooling/ulc-linz-release-v2-admission.test.mjs","status":"M"}]);
export const F2_CUMULATIVE_PATHS=freezePaths([{"path":".github/workflows/ci.yml","status":"M"},{"path":"apps/ulc-linz/test/athletes-restore-reconciliation.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/b06-deferred-view-css.test.ts","status":"M"},{"path":"apps/ulc-linz/test/b09-youth-shared-pure.test.ts","status":"M"},{"path":"apps/ulc-linz/test/canonical-test-schema.ts","status":"A"},{"path":"apps/ulc-linz/test/data-export.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/fixtures/schema-v19-69-tables.historical.json","status":"A"},{"path":"apps/ulc-linz/test/kindertraining.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/lifecycle-persistence.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/lifecycle.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p03-draft-subject-write-fence.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p03-live-training-session-actor-permission.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p03-live-training-session-writer-guard.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p03-live-training-session-writer-scope.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p06-fresh-restore-fence-v19.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p07-catalog-erasure-fence.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p3-cross-owner-current69.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p4-documentation-real-membership.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p4-three-protected-modules-real-role.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p5-one-pass-http-functional.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/privacy-schema-manifest-coverage.test.ts","status":"M"},{"path":"apps/ulc-linz/test/registration-calendar.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/retention-claim.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/trainer-identity.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/u12-statistics-export.test.ts","status":"M"},{"path":"apps/ulc-linz/test/u12-statistics.test.ts","status":"M"},{"path":"apps/ulc-linz/test/ui-disclosures.test.ts","status":"M"},{"path":"apps/ulc-linz/test/youth-attendance-status-g01.test.ts","status":"M"},{"path":"apps/ulc-linz/test/youth-statistics-a042.test.ts","status":"M"},{"path":"apps/ulc-linz/test/youth-trainer-statistics.test.ts","status":"M"},{"path":"apps/ulc-linz/worker/u12-ui.ts","status":"M"},{"path":"apps/ulc-linz/worker/ui.ts","status":"M"},{"path":"apps/ulc-linz/worker/youth-shared-script.ts","status":"M"},{"path":"tooling/module-update-plan.test.mjs","status":"M"},{"path":"tooling/test-fixtures/ulc-linz-reviewed-lifecycle.mjs","status":"A"},{"path":"tooling/ulc-linz-app-generation.test.mjs","status":"M"},{"path":"tooling/ulc-linz-d4-preview-contract.test.mjs","status":"M"},{"path":"tooling/ulc-linz-e2b-masterdata.postgres.test.mjs","status":"M"},{"path":"tooling/ulc-linz-g04-calendar-v17-preview.mjs","status":"M"},{"path":"tooling/ulc-linz-g04-calendar-v17-preview.test.mjs","status":"M"},{"path":"tooling/ulc-linz-g04-v17-activation-readiness.test.mjs","status":"M"},{"path":"tooling/ulc-linz-lifecycle-schema-reconcile.postgres.test.mjs","status":"M"},{"path":"tooling/ulc-linz-m5-permission-provisioning.test.mjs","status":"M"},{"path":"tooling/ulc-linz-m5-principal-access-orchestration.test.mjs","status":"M"},{"path":"tooling/ulc-linz-m5-principal-permission-mapping.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p02-h-application-acl.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p02-j-manifest-reconciliation.mjs","status":"M"},{"path":"tooling/ulc-linz-p02-j-manifest-reconciliation.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p03-d-subject-fence.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p03-e-marked-erasure.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p24-favorites-deadlock-safe.postgres.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p24-lock-order-concurrency.postgres.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p3-release-inventory.mjs","status":"M"},{"path":"tooling/ulc-linz-p3-release-inventory.test.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-f2.mjs","status":"A"},{"path":"tooling/ulc-linz-production-only-release.mjs","status":"M"},{"path":"tooling/ulc-linz-release-v2-admission.mjs","status":"M"},{"path":"tooling/ulc-linz-release-v2-admission.test.mjs","status":"M"},{"path":"tooling/ulc-linz-retired-oneoff-production-releases.test.mjs","status":"M"},{"path":"tooling/ulc-linz-stage-production-parity.test.mjs","status":"D"},{"path":"tooling/ulc-linz-t52-individual-sets.test.mjs","status":"M"}]);
const trusted=p=>p?.merged===true&&typeof p.merged_at==="string"&&p.base?.ref==="main"&&
  p.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
  p.head.repo.owner?.login==="martinirrgeher-cloud"&&p.user?.login==="martinirrgeher-cloud";
export function isExactF2Chain({baseline,compare,mainSha}={}){
  return Object.entries(F2_BASE).every(([key,value])=>baseline?.[key]===value)&&
    SHA.test(mainSha||"")&&mainSha!==F2_BASE.sourceSha&&
    !F2_PREDECESSORS.some(x=>x.merge===mainSha)&&
    compare?.status==="ahead"&&compare.total_commits===4&&
    Array.isArray(compare.commits)&&compare.commits.length===4&&
    F2_PREDECESSORS.every((x,i)=>compare.commits[i]?.sha===x.merge)&&
    compare.commits[3]?.sha===mainSha;
}
export function verifyF2ReviewedChain({baseline,compare,mainSha,segments,finalChanges,finalPr,changes}={}){
  must(isExactF2Chain({baseline,compare,mainSha})&&Array.isArray(segments)&&segments.length===3,
    "signed base or exact four-squash source history differs");
  let previous=F2_BASE.sourceSha;
  for(let i=0;i<3;i++){
    const pin=F2_PREDECESSORS[i],s=segments[i],p=s?.pr;
    must(trusted(p)&&p.number===pin.number&&p.merge_commit_sha===pin.merge&&
      p.head.sha===pin.head&&s.previousSha===previous&&s.verifiedPRGates===true&&
      s.verifiedMainCI===true&&s.verifiedReview===true&&eq(s.changes,pin.changes),
      "exact reviewed predecessor differs: #"+pin.number);
    previous=pin.merge;
  }
  must(trusted(finalPr)&&finalPr.number>992&&Number.isSafeInteger(finalPr.number)&&
    finalPr.merge_commit_sha===mainSha&&SHA.test(finalPr.head?.sha||"")&&
    eq(finalChanges,F2_POLICY_PATHS),"final reviewed policy-only source differs");
  must(eq(changes,F2_CUMULATIVE_PATHS),"unexpected cumulative change, migration or workflow");
  return Object.freeze({sourceMode:F2_MODE,noProviderMutation:true,strictSourceReview:true});
}
