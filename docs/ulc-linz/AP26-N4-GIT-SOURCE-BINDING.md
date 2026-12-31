# AP26.N4.1 – exact Git source binding for the shadow release planner

Source-only. No production admission, provider calls, remote fetch, release
receipt changes or Git writes. Existing release procedure remains mandatory.

## Scope

The N3.3 planner accepted reported changed files and source readers. The new
adapter accepts the two reported identities and a local repository directory,
then constructs the planner input itself using exact immutable Git commit IDs.
No caller-supplied changed-file list or SQL reader is accepted.

- Verify exact 40-character commit IDs and associated tree IDs, never a branch
  or working-tree snapshot. Disallow replacement refs and inherited Git
  redirection/config environment variables. Disable lazy-fetch/transports,
  external Git configuration, prompts and optional locks in the reader.
- Compare the complete flattened source trees of the receipt and candidate
  directly, not the merge base. A divergent candidate therefore includes
  removals of changes on the receipt side. No rename heuristics or path filter.
- Read binary Git objects by ID, checking type, size, order and Git object
  digest. Verify commit, root and nested trees and every changed blob. Read
  both exact committed registry files and all registered/replay SQL bytes.
  A bounded batch reader avoids launching a process per migration; unchanged
  objects are cached only for this invocation.
- Reject changed non-regular paths, new executable sources, mode changes and
  unsupported changed paths rather than risking a false FAST classification.
  These conservative cases require a separately designed source scope.
- Pass the derived inventory and exact byte readers to the existing planner.
  Its SHA-256 plan digest and append-only checks remain unchanged.

## Boundary

A controlled local Git object database and trusted Git executable are required.
Local Git content integrity is not proof of repository origin, signed review,
receipt completeness/latestness, build provenance, live Worker, schema, ACL
or provider state. A trusted adapter must obtain the exact source identities
from authenticated evidence and a controlled checkout. The adapter does not
resolve refs, verify signatures, query GitHub, fetch missing objects, read the
mutable working tree or run a build. Git SHA-256 repositories, unsupported
path/mode transitions, oversize batches and missing objects fail closed.
It returns a local-source-bound shadow plan only; receiptAuthenticated,
buildAuthenticated, allowsRelease and deploymentAuthorized are always false.

## Verification

The existing CI entry runs new tests using isolated temporary Git repositories
with the actual replay inventory, not mocks of Git. Tests exercise dirty and
staged changes, replacement refs, inherited redirection, exact commit/tree
binding, a divergent direct diff, real registered migration, unregistered SQL,
historical SQL rewriting, file modes, symlinks, invalid paths and no mutation.
No production workflow or existing test is removed or replaced.

Next slice: authenticated receipt and candidate/build evidence, freshness,
scope and exact candidate binding; only then read-only live preflight and
resumable execution can be developed. No silent bootstrap or production GO.
