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
