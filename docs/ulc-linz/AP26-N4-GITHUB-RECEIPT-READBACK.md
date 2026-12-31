# AP26.N4.2b — latest attested receipt and GitHub run evidence

Source-only extension of N4.2a. No production/provider/DB mutation, no new
workflow or environment, no write of the existing deployment ledger. It
does not authenticate live Cloudflare/Neon state or grant release admission.

## Durable receipt and authenticated readback

Use the existing GitHub repository and durable
ulc-linz-production-only-evidence deployment environment. The future reviewed
writer must publish a deployment for the exact application source SHA with
a new deliberately incompatible payload kind, ulc-generic-release-live-v1:
kind, receiptSha256, previousReceiptSha256, sourceSha, targetSha256,
activeWorkerVersion, runId. The separate keyless signed receipt subject from
N4.2a binds the receipt digest, entire identity, predecessor and run ID.
Latest status must be bot-authored success in the existing environment with
the exact production URL, run log link and description
"ULC generic release LIVE verified". Legacy receipts and partial/failed
latest records are not silently converted or skipped.

A trusted protected context supplies an independently accepted anchor
(deployment ID and exact receipt SHA-256), plus the N4.2a approved signer/target
policy and exact receipt/build workflow ID, event, actor, required job names
and ordered successful steps. This is not candidate-controlled input.
An already accepted anchor or exactly one direct signed successor is allowed.
No replay of every historical PR or release run is required. Any chain gap,
reordering, rollback, foreign target, missing anchor or mismatching digest
stops. The previous anchor's earlier chain must already have been verified;
initial bootstrap, independently protected anchor storage and atomic advance
are separate future operations. The adapter never establishes or advances
an anchor itself.

The real adapter invokes the N4.2a real signature verifier and reads only
the fixed GitHub REST repository via HTTPS GET with an authorized read
token. It reconstructs:
- the newest one or two deployments and exact current status;
- both signed run IDs, matching repository ID, reviewed controller commit,
  workflow path/ID, main branch, event, actor, first attempt and completed
  success;
- complete bounded job inventories with exact run, attempt and controller
  binding; required job success and ordered, unambiguous successful steps;
- chronology of signed claims, deployment and status against their run
  boundaries (GitHub REST second precision tolerated within that second);
- a second latest deployment/status readback and current build expiry.

Eight bounded metadata GETs on the normal path, no history pagination or
old PR replay. Each decoded response stream is limited to 4 MiB before
JSON decoding; an oversized advertised length is rejected before reading,
and the first excess byte stops and aborts the stream and sibling requests.
No unbounded response.text()/json() buffering. A protected context must supply read access and trusted
GitHub CLI/fetch runtime independent of candidate code. The receipt and
build signer workflows must themselves enforce truthful claim/run bindings;
their real protected configuration, signing and genuine positive pilot
remain mandatory. The shared GitHub bot identity alone is not trusted as
proof of a signed receipt. Pure record inspection accepts fixture JSON and
sets verification flags false; only the real wrapper obtains its own
signature verifier output and authenticated REST data.

A successful adapter result is a point-in-time readback, not a reservation
or pre-mutation fence. It is not transferable authorization, never sets
allowsRelease or deploymentAuthorized true, and cannot authorize a provider
read/write or a production rollout. No actual current legacy receipt is
accepted by this new source-only contract. Next: protected bootstrap,
genuine signing/pilot, source/CI evidence integration and live preflight.

## Tests

Real semantic tests cover exact anchor/successor, legacy or partial records,
payload changes, wrong target, chain gaps, ambiguous/missing status, foreign
run/workflow/repository/actor, failed or incomplete jobs, missing/reordered
steps, chronology, expiry and moving latest state. An explicitly synthetic
transport fixture uses fake gh and fetch to check fixed GET paths, no
redirects, exact byte-limit boundary, oversized advertised/chunked bodies,
immediate cancellation of concurrent reads, invalid UTF-8 and error handling;
it does not verify a genuine signature or
call GitHub. All tests are added to the existing CI entry.
