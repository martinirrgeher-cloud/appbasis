/** Test-only source selection for the immutable V27 contract.
 * All pins except the exact archived V27 workflow still read the checkout.
 * Never use this mapping for live release or migration admission. */
type Pin = Readonly<{path:string;sha256:string}>;
type HistoricalV27Contract = Readonly<{
  canonicalManifest:Pin; independentInventory:Pin;
  predecessorContracts:readonly Pin[]; predecessorOverlays:readonly Pin[];
  migration:Pin; aclContract:Pin; privacyOverlay:Pin; restoreStructure:Pin;
  runtimeSchemaContract:Pin; releaseReadiness:Pin; protectedAclPlan:Pin;
  retentionBinding:Pin; retentionHyperdrive:Pin; retentionWorkflow:Pin;
}>;

export const V27_HISTORICAL_WORKFLOW = Object.freeze({
  path:".github/workflows/m5-ulc-protected-lifecycle-operations.yml",
  sha256:"cb849c5866d2724066865af605e5e7aae501c9637a70c402cf12b8fcc3efeff5",
  archive:"tooling/test-fixtures/ulc-linz-v27-lifecycle-workflow.yml.txt",
});

export function historicalV27PinnedEntries(c:HistoricalV27Contract):readonly Pin[]{
  if(c.retentionWorkflow.path!==V27_HISTORICAL_WORKFLOW.path||
     c.retentionWorkflow.sha256!==V27_HISTORICAL_WORKFLOW.sha256)
    throw Error("V27 historical workflow pin drift");
  return [c.canonicalManifest,c.independentInventory,...c.predecessorContracts,
    ...c.predecessorOverlays,c.migration,c.aclContract,c.privacyOverlay,c.restoreStructure,
    c.runtimeSchemaContract,c.releaseReadiness,c.protectedAclPlan,c.retentionBinding,
    c.retentionHyperdrive,c.retentionWorkflow];
}

export function historicalV27SourcePath(entry:Pin):string{
  if(entry.path!==V27_HISTORICAL_WORKFLOW.path)return entry.path;
  if(entry.sha256!==V27_HISTORICAL_WORKFLOW.sha256)throw Error("V27 historical workflow pin drift");
  return V27_HISTORICAL_WORKFLOW.archive;
}
