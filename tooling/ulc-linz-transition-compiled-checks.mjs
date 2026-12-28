// Stable check IDs are also used by the shared transition evaluator. These
// are source/test observations only; never generate protected evidence IDs.
export function compiledTransitionCheckIds(compatibility){
  if(compatibility?.scope!=="isolated-compiled-http"||compatibility.allowsRelease!==false)return [];
  return [
    ...(compatibility.historicalPreCompatible===true?["pre:legacy-runtime"]:[]),
    ...(compatibility.candidatePostCompatible===true?["post:compatible-runtime"]:[]),
    ...(compatibility.candidateRestoredPostCompatible===true?["restore:compatible-runtime"]:[]),
    ...(compatibility.candidateRestoredPostCompatible===true&&compatibility.restoredAclAndTenantFence===true?["restore:acl-and-tenant-fence"]:[]),
  ];
}

// Sole software CI exit contract. A successful diagnostic execution alone is
// insufficient: the pre/post/reversed/restored candidate and ACL fence must
// actually pass. The historically incompatible old worker on the new schema
// is expected, and never authorizes rollback. Operational admission is
// explicitly blocked independently of this exit status.
export function transitionSoftwareExitCode(report){
  const c=report?.compatibility;
  return report?.software==="PASS"&&report.infrastructure==="PASS"&&report.compiled==="PASS"&&
    report.releaseAdmission==="BLOCKED"&&report.allowsRelease===false&&report.allowsMigration===false&&
    report.allowsRestorePromotion===false&&c?.scope==="isolated-compiled-http"&&c.sourceSha===report.sourceSha&&
    c.allowsRelease===false&&c.verifiedRecoveryBuild===false&&c.evidenceAuthenticated===false&&
    ["historicalPreCompatible","candidatePreCompatible","candidatePostCompatible","candidatePreAfterReversal",
      "candidateRestoredPostCompatible","restoredAclAndTenantFence"].every(k=>c[k]===true)?0:1;
}
