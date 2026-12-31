# AP26.N4.3a — composed source preflight (read-only)

The first N4.3 slice combines N4.2 authenticated receipt/build readback and
N4.1 exact local Git object/replay planning, then checks the exact candidate's
latest main push CI. Existing production gates remain unchanged.

## Flow

1. Invoke the real keyless attestation and latest receipt/build GitHub adapter
   directly. Caller-supplied "verified" status or alternate transport is
   not accepted by the real wrapper.
2. Reconstruct the direct receipt-to-candidate diff, committed SQL inventory
   and deterministic plan from exact Git objects in a controlled clone.
3. Read the latest source CI for precisely the candidate commit in the
   existing GitHub CI workflow on main (not the signer/build controller
   commit, previous PR, or an arbitrary older green run). Require exact
   repository/workflow/commit/event/actor/first attempt, completed success,
   full bounded job inventory and explicit required successful ordered
   steps. The latest failed, incomplete, rerun or mismatched run stops.
   Uses the same bounded authenticated GET reader as N4.2b, two extra
   metadata reads (ten normal reads in total; no historical PR loop).
4. Produce a deterministic digest of the phase-level report tied to the
   exact plan, baseline receipt, build evidence and CI/readback evidence
   identities and actual observation times. Use stable check IDs from the
   shadow plan rather than recreating risk decisions.

The controlled environment supplies the independently approved CI workflow
ID/event/actor and required jobs/steps. The current Main CI workflow has
job names PR scope, Quality gate and Identity PostgreSQL E2E; the chosen
required step inventory must be independently approved when activating
the integration. A successful CI metadata read proves the named run/jobs,
not independent review of its code or correctness of arbitrary candidate CI.
No user-supplied CI status or source SHA override is accepted. A changed
CI implementation still requires the existing CRITICAL review gate.
The adapter does not require the exact candidate to remain the latest
Main head; immutable source identity and a subsequently rechecked live
baseline are the intended boundaries. Other source paths/hotfix approval
remain outside this slice.

## Report boundary and outstanding gates

The actual wrapper records the four source checks as VERIFIED only after
the real reads and signature validation succeed; a pure fixture inspection
cannot emit authenticated source results. All other required preflight
checks, including live target/schema/ACL, stage, compatibility, recovery
and independent exact-scope review where applicable, remain BLOCKED.
Later operation phases and personal approval remain BLOCKED / not reached.
Even an identical-artifact/no-mutation plan cannot conclude that the live
runtime is unchanged. The report always has status BLOCKED, preflightReady,
allowsRelease and deploymentAuthorized false. No actual provider calls,
production verification, mutation or approval is performed here.

The result is a point-in-time source evidence report, never a reusable
authorization document or a short pre-mutation fence. Protected signing,
receipt bootstrap/anchor storage, real positive attestation pilot and CI
trust policy activation still require separate approval and genuine
evidence. N4.3b must obtain actual read-only provider/database observations
and remaining preflight proofs; it must never accept caller PASS booleans.

## Tests

The existing GitHub evidence tests additionally exercise exact-candidate CI
identity, failed/retried CI, skipped/incomplete jobs, an actual disposable Git
repository with the real SQL source inventory, synthetic gh/REST transport,
ten fixed metadata reads, digest/identity binding, and blocked live and
CRITICAL review/recovery gates. No genuine signature verification or
production access is simulated as an operational pass.
