**Status:** G1, G2A, G2B, G3A, G3B-1, G3B-2, G3C, G3D, G3E, G3F and G4 are merged to `main`. G3F merged in PR #51 as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`; exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318), including TypeScript, configured test suites and production builds. No separate post-merge CI run was returned by GitHub. Desktop/runtime acceptance remains deferred until the complete roadmap build.

**Status:** G1, G2A, G2B, G3A, G3B-1, G3B-2, G3C, G3D, G3E and G4 are merged to `main`. G3E merged in PR #50 as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`; exact PR head `2e90b3ea66fa0322f9cdad3aadced0eda1ed2ea5` passed Ubuntu/Windows hosted CI run [50414944813](https://github.com/Whippet-UK/PanelForge/actions/runs/50414944813). G3F approval-gated direct fast-forward delivery is implemented on `phase-23/jinky-git-fast-forward-delivery`; PR #51 is open and hosted validation is pending. Direct delivery is restricted to a confirmed unprotected default branch with no active rulesets; protected/unknown policy uses the PR route.

## Objective

Add a separate, approval-gated Git delivery capability to Jinky. Keep the existing GitHub research inspector read-only. Git operations must act only on an explicitly linked, user-authorised local repository; a managed Jinky project folder is not automatically a Git repository.

## Current architectural finding

The current project workspace services resolve UUID-scoped folders under the configured Jinky project storage root. They provide bounded text/file operations and one-use approvals, but they do not establish a trusted local repository checkout, inspect a Git worktree, resolve remotes, or hold a Git credential context. The GitHub research service is intentionally read-only. Do not treat either service as an existing Git delivery implementation.

## Delivery stages

### G1 — Repository binding and read-only preflight

- Introduce an explicit repository binding record, separate from a Jinky project record. Store only a canonical local path, repository identity, selected remote name, default branch and timestamps; never store credentials or token values.
- Bind only the exact user-selected Git repository root folder; reject subfolder selections. Resolve the real path and reject symlink/junction escape, sensitive locations, managed application directories and paths outside the user's explicitly granted roots.
- Invoke Git only through a fixed executable with argument arrays using execFile or an equivalent API; never use a shell, model-generated command strings, aliases, hooks or arbitrary Git config execution.
- Disable interactive prompts and system/global config where practical. Bound stdout/stderr, execution time, process count and cancellation.
- Preflight reports: canonical repository root, worktree state, current branch/HEAD, remotes (redacted URLs), upstream, default branch, ahead/behind counts, staged/unstaged/untracked summaries, merge/rebase/cherry-pick state, shallow status, and branch protection/remote capability where available.
- Do not expose credential-bearing remote URLs, environment variables, config secrets or file contents.
- Read-only operations only in G1. No fetch, checkout, stash, commit, push, PR, merge, reset, clean, rebase, branch deletion or hook execution.

### G2 — Reviewable change preparation

- Generate a bounded diff preview from tracked changes and explicitly selected untracked text files; omit secrets/binaries and enforce per-file/total byte limits.
- Bind preview to repository ID, HEAD SHA, index/worktree fingerprints and expiry. Invalidate on any mismatch.
- Require explicit one-use approval for staging and commit preparation. Never stage all files implicitly; never include ignored files or secrets.
- Commit message is user-visible and reviewed. No automatic amend or history rewrite.

### G3 — Remote delivery

- Revalidate repository identity, branch, HEAD, worktree, remote URL identity, credentials availability, remote HEAD and protection before every write.
- Never force-push, discard user changes, reset destructively or silently resolve conflicts.
- Push to the default branch only when remote policy permits and the update is a verified safe fast-forward. Otherwise create/update a clearly named delivery branch and open a PR.
- Re-fetch and recompute after stale refs or non-fast-forward rejection. Retry only bounded transient/idempotent operations; never blindly retry a push or other non-idempotent write.
- Monitor required checks and review state. Merge only when repository policy and required checks permit it; verify the resulting default-branch SHA and report it.
- Branch deletion is a separate, explicit cleanup approval after merge verification. Never delete branches with unique commits.

### G4 — Recovery

- Capture a bounded pre-operation snapshot of HEAD, branch, index state and worktree fingerprint before each mutation.
- Provide non-destructive recovery guidance first. Any restore/stash/apply operation requires a fresh preview and one-use approval.
- Never claim recovery from a Git operation unless the resulting refs and worktree are re-read and verified.

## Security and reliability invariants

- Local-only routes; validate the local request boundary on every route.
- Repository binding and approval tickets are user/project-bound, one-use, short-lived and invalidated by repository-state changes.
- No model-generated shell commands, arbitrary executable invocation, hooks, filters, credential helpers or remote URL changes.
- No secrets in logs, UI, diffs, telemetry, errors or audit records.
- Treat repository files, commit messages, branch names and remote responses as untrusted data.
- Use a per-repository mutation lock; re-check HEAD and index/worktree fingerprints immediately before and after writes.
- Fail closed on ambiguous repository identity, dirty-state mismatch, detached HEAD, active merge/rebase, unknown remote, unavailable protection data or insufficient permission.
- GitHub research remains read-only and separate from this capability.

## Test and delivery gates

1. Unit tests for path canonicalisation, repository identity, redaction, argument construction, timeout/cancellation, output bounds and failure classification.
2. Temporary-repository integration tests for clean/dirty/untracked states, detached HEAD, missing remote, divergent branches, stale preview, active merge/rebase, symlink escape and concurrent mutation.
3. Mock remote tests for fast-forward, non-fast-forward, protected branch, auth failure, rate limiting, transient network failure and PR/check gating.
4. Ubuntu and Windows hosted CI must pass before merge.
5. Actual Windows acceptance must verify the installed Git executable, user-selected folder grant, safe preflight and redaction. Do not claim remote push/merge acceptance from mock tests alone.

## Initial G1 coding increment (completed)

G1 repository binding and read-only preflight was implemented and merged. It deliberately excludes push/merge and local shell access. The UI identifies the repository and remote being inspected and distinguishes unknown protection/permission state from a confirmed allow.

## G1 implementation checkpoint — v1.6.192 (2026-12-18)

- Added a separate local repository binding registry, keyed to a Jinky project but independent of its managed workspace files. The binding stores canonical repository path, repository identity, selected remote name, default branch and timestamps; it stores no credential values.
- Added local-only bind, read-binding, read-only preflight and unlink routes. The user pastes an absolute folder path; only the current user's home directory and administrator-configured `JINKY_GIT_ALLOWED_ROOTS` are allowed. The PanelForge application folder, its parent, sensitive system/credential paths, final-component symlinks and folders outside the allowed roots are rejected.
- Git is called only through the configured fixed executable and fixed argument arrays via `execFile`; no shell, model-generated command, hooks, fetch or network request is used. Interactive prompts and global/system config are disabled, optional locks are disabled, and command time/output/concurrency are bounded, and a disconnected client cancels the active Git child process.
- Preflight reports branch/HEAD, remotes with userinfo/query/hash redacted, upstream, local ahead/behind counts, staged/unstaged/untracked/conflict counts, shallow state and active merge/rebase/cherry-pick state. Protection and remote permission are explicitly Unknown.
- Added the Jinky Local Git Repository panel, project-history events and an in-panel Live Action Feed. Removing a binding removes only the registry entry.
- Added Ubuntu/Windows CI coverage for local repository setup, credential redaction, branch/status reporting, path restrictions and local-only API access.
- **Status:** Source written to the feature branch; GitHub Actions validation and PR review pending. No local lint/build or Windows desktop runtime test has been performed in this session.
- **Not implemented:** G2 diff preview/staging approval, G3 push/PR/merge, G4 recovery. No dependencies, models, downloads or external transfers added.

## G1 delivery and acceptance checkpoint — v1.6.194 (2026-12-18)

- **Merged:** PR #35 merged to `main` as `453e86671df922c56601b46ffd930e1a35abaad9`.
- **Tested head:** `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- **Hosted CI:** [Run 50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed both Ubuntu and Windows jobs on that exact head, including TypeScript, dedicated G1 preflight tests, configured regression suites and production build.
- **Still required:** Actual Windows desktop runtime acceptance of Git executable discovery, explicit allowed-root repository binding, read-only preflight, credential redaction, path privacy and Live Action Feed. Hosted CI does not replace this manual/runtime check.
- **Gate:** G2 must not start until actual Windows G1 acceptance is recorded. G2 is bounded diff preview/review and approval-controlled staging only; it must not silently expand into G3 push/PR/merge or G4 recovery.
- **Current status:** G1 implementation merged and hosted-CI validated; full user-visible G1 acceptance pending. G2–G4 not implemented.

## G1 acceptance sequencing decision — v1.6.195 (2026-12-18)

The user explicitly deferred all hands-on desktop/runtime testing until the complete PanelForge roadmap build is finished. This includes the outstanding G1 Windows desktop acceptance. It is a sequencing decision, not a test failure, and does not block proceeding with approved implementation phases.

- G1 remains implemented and hosted-CI validated: PR #35 merged as `453e86671df922c56601b46ffd930e1a35abaad9`; exact tested head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu/Windows run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650).
- Proceed to G2 bounded diff preview/review and explicit one-use approval-controlled staging/commit preparation.
- Keep G2 separate from G3 remote push/PR/merge and G4 recovery. No force-push, destructive reset/clean, implicit stage-all, shell or arbitrary command execution.
- Keep automated tests and Ubuntu/Windows CI mandatory for every relevant increment.
- Perform the consolidated desktop acceptance after the full roadmap build; do not claim it has already passed.

### G2 implementation constraints (from approved plan)
- Preview only bounded tracked changes and explicitly selected untracked UTF-8 text files; exclude secrets, binaries, ignored files and oversized content.
- Bind preview to repository ID, HEAD, index/worktree fingerprints and expiry; invalidate on any state mismatch.
- Require explicit one-use, project/repository-bound approval for each staging/commit-preparation operation. Never stage all files implicitly.
- Show and review commit message before commit preparation. No automatic amend or history rewrite.

## G2A — bounded local diff preview (v1.6.196)

- Added local-only candidate discovery for tracked changed paths and untracked files.
- Users explicitly select eligible tracked changes and untracked UTF-8 text files for preview; no file is included implicitly.
- Exclude hidden/secret/credential paths, likely credential/private-key content, unsupported extensions, binary files, symlinks, non-portable paths and oversized content.
- Enforce 20-file, 64 KB/file, 256 KB total and 128 KB selected-untracked source limits.
- Bind the two-minute preview record to repository ID, binding ID, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. Recheck state after preview generation.
- Use fixed Git argument arrays; no shell, external diff, textconv, hooks, network, staging or commit. Detect local clean/smudge/process filter configuration by key name only and fail closed before Git status/diff inspection.
- UI displays candidate files, explicit selection controls and expandable diff text. Activity event records repository ID, HEAD, relative file paths, byte counts and writePerformed=false; no absolute local path or file contents are persisted.
- Dedicated G2A tests and Ubuntu/Windows CI step added; hosted CI pending.
- **Not implemented:** G2B stage approval/commit preparation, G3 remote delivery, G4 recovery.

### Next G2B increment
Implement separate one-use project/repository-bound approval for explicitly selected paths only. Revalidate preview expiry, repository identity, HEAD, index/worktree fingerprints and selected file hashes immediately before staging. Use literal pathspecs, never stage-all, never commit automatically, and require a reviewed commit message for commit preparation.

## G2A — bounded local diff preview (v1.6.196)

- Added local-only candidate discovery for tracked changed paths and untracked files.
- Preview includes eligible tracked text changes; untracked UTF-8 text files require explicit user selection.
- Exclude hidden/secret/credential paths, unsupported extensions, binary files, symlinks, non-portable paths and oversized content.
- Enforce 20-file, 64 KB/file, 256 KB total and 128 KB selected-untracked source limits.
- Bind the two-minute preview record to repository ID, binding ID, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. Recheck state after preview generation.
- Use fixed Git argument arrays; no shell, external diff, textconv, hooks, network, staging or commit.
- UI displays candidate files and expandable diff text. Activity event records repository ID, HEAD, relative file paths, byte counts and writePerformed=false; no absolute local path or file contents are persisted.
- Dedicated G2A tests and Ubuntu/Windows CI step added; hosted CI pending.
- **Not implemented:** G2B stage approval/commit preparation, G3 remote delivery, G4 recovery.

### Next G2B increment
Implement separate one-use project/repository-bound approval for explicitly selected paths only. Revalidate preview expiry, repository identity, HEAD, index/worktree fingerprints and selected file hashes immediately before staging. Use literal pathspecs, never stage-all, never commit automatically, and require a reviewed commit message for commit preparation.

## G2B — explicit staging approval and commit preparation (v1.6.197)

- Added a separate prepare/approve workflow. The first endpoint creates a pending one-use ticket; no repository write occurs. The user must explicitly approve or decline the ticket in the UI.
- Ticket is bound to project ID, repository ID, local binding ID, preview ID, HEAD, index/worktree fingerprints, exact selected paths, selected file snapshots and a one-line commit subject. Expiry cannot exceed the two-minute diff preview.
- Before staging, revalidate repository identity, named branch/HEAD, no active merge/rebase/cherry-pick/conflicts, no configured external content filters, index/worktree fingerprints, selected path eligibility and file snapshots.
- Stage only the exact approved paths with `git add -- :(literal)<path>`. Never use stage-all. No commit command is executed.
- Tracked selected files are limited to 5 MB each; selected staging payload is limited to 20 MB total. Untracked source remains limited to 128 KB.
- A 10-minute in-memory commit-preparation draft records the reviewed subject and staged paths; response explicitly sets `commitCreated: false`.
- Declined tickets are consumed without writes. Approved tickets are consumed once. Stale tickets are rejected; user must regenerate preview and approval.
- Dedicated tests and Ubuntu/Windows workflow step added; hosted CI pending.

### G2B safety boundary
Only `git add` for explicitly approved literal paths mutates the index. No `git commit`, amend, fetch, push, PR creation, merge, reset, clean, branch deletion, shell, hooks or arbitrary command execution. G3 and G4 remain separate increments.


## G2B hosted validation and merge checkpoint — v1.6.198 (2026-12-18)

- **Merged:** PR #38 merged to `main` as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Tested head:** `a6253398f8399e7818f9f16d0bc85620120e434f`.
- **Hosted CI:** [Run 50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556) passed both Ubuntu and Windows jobs, including TypeScript validation, all configured test suites and production build.
- **Correction history:** The first run identified two test assertions that consumed a response body before subsequently parsing it as JSON. The test assertions were corrected; the exact corrected head passed both platforms.
- **Current status:** G1, G2A and G2B are merged and hosted-CI validated. Interactive desktop acceptance remains deferred until the complete roadmap build.
- **Next:** G3 remote delivery under the approved constraints above. G4 recovery remains a separate later increment.


## v1.6.199 — G3A remote preflight implementation

- Added a local-only G3 remote preflight endpoint for public GitHub remotes. It canonicalizes HTTPS/SSH/SCP remote identity and inspects symbolic remote HEAD with bounded anonymous HTTPS `git ls-remote`.
- Remote transport denies credential helpers and all non-HTTPS protocols, forces TLS verification and disables redirects. Embedded URL credentials and unsafe local HTTP/rewrite/include config are rejected.
- The UI displays remote owner/repository, default branch, remote HEAD and local HEAD comparison. Activity records only repository ID, canonical remote name, branch, SHA and `writePerformed: false`.
- Branch protection and remote permission remain Unknown; no write capabilities are exposed. Private repositories, push, PR, merge and cleanup remain out of scope pending a secure authenticated credential model.
- Dedicated G3A coverage is added to the existing local Git repository test suite and Ubuntu/Windows validation step.


## G3A hosted validation and merge checkpoint — v1.6.200 (2026-12-18)

- **Merged:** PR #40 to `main` as `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- **Tested head:** `0d3dfd8a5a809499953d2d20e8963a42cf7222a8`.
- **Hosted CI:** [Run 50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324) passed both Ubuntu and Windows jobs, including TypeScript, all configured tests and production build.
- **Current Phase 23 state:** G1, G2A, G2B and G3A are merged and hosted-CI validated. G3B authenticated remote writes and G4 recovery remain unimplemented.
- **Security gate:** Remote permission and branch protection remain Unknown. Do not add push/PR/merge until a short-lived credential flow and authenticated policy checks are in place.

## G3B-1 — short-lived GitHub authentication and policy preflight (v1.6.201)

- A fine-grained GitHub personal access token is submitted only to a local-only PanelForge endpoint. Only the `github_pat_` token family is accepted; classic tokens and credential-bearing remote URLs are rejected.
- The token is retained only in a process-memory session bound to the current project, repository binding and canonical GitHub repository. Sessions expire and are automatically deleted after 10 minutes; an explicit clear endpoint revokes them earlier. Restarting the server clears all sessions.
- Token values are never returned to the UI, persisted to disk, written to project history, settings, Git config, remote URLs, activity feed or error messages. Authentication responses use no-store headers. The request is bounded, HTTPS-only to api.github.com, redirect-disabled and time-limited.
- Authenticated preflight verifies the exact repository identity, default branch, active/non-archived status and authenticated account push permission.
- The authenticated branches API supplies the default-branch SHA directly; G3B-1 does not depend on anonymous `git ls-remote`, so authenticated public and private GitHub repositories are supported.
- It reads legacy branch protection and active branch rulesets. A policy response that is unavailable, denied or 404 is treated as Unknown and blocks the session; 404 is not interpreted as proof that a branch is unprotected because it can also indicate insufficient token permission.
- The token setup guidance lists Metadata read, Contents read/write, Pull requests read/write and Administration read. The non-mutating API cannot prove the token's Pull requests write grant; that remains an explicit prerequisite to the later PR operation and must fail safely if denied.
- **No remote writes are enabled in G3B-1:** no commit, push, branch creation, PR, merge or branch deletion. The authenticated session reports `writeEnabled: false` and all write capabilities false.
- **Next:** G3B-2 must add a separate one-use delivery approval, exact staged/index snapshot verification, safe branch creation and push, then PR creation with post-write verification. It must not merge or delete branches in that increment.
- GitHub API references: [Get branch protection](https://docs.github.com/en/rest/branches/branch-protection) and [Get rules for a branch](https://docs.github.com/en/rest/repos/rules).

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

## G3B-1 merge checkpoint — v1.6.202 (2026-12-18)

- **Merged:** PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Exact tested head:** `bdf533c302a8d6c0bc40a4d1c205c3387275bc67`; Ubuntu and Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019) passed TypeScript, all configured test suites and production build.
- **Delivered:** Local-only fine-grained PAT session, server-memory-only 10-minute TTL, authenticated repository/branch/policy reads, fail-closed policy handling, private GitHub remote support, UI and tests.
- **Write boundary:** No commit, push, PR, merge or branch deletion capability was enabled. Contents write and Pull requests write token grants remain unverified by non-mutating checks.
- **Next:** G3B-2 safe delivery branch push and PR creation under separate one-use approval. Keep merge and branch cleanup disabled until a separate increment.

## G3B-2 — one-use approved delivery branch and pull request (merged and hosted-CI validated)

### Bounded delivery model
- The operation is available only through local-only project Git routes and uses the existing short-lived, project/repository-bound fine-grained PAT session.
- The current increment requires the named local default branch HEAD to equal the exact authenticated GitHub default-branch SHA. Diverged/local-only commits are rejected rather than silently omitted or replayed.
- A delivery approval is one-use, project/repository/binding/session/commit-preparation bound, expires within two minutes and includes the exact generated branch, base branch, reviewed commit subject and selected staged paths. It is invalidated by expiry, repository/session changes or any HEAD/index/worktree fingerprint mismatch.
- The approved remote commit is assembled from the exact Git index blobs through GitHub's Git Data API. It includes only the paths recorded by the G2 staging approval; any extra staged path fails closed. Local HEAD is not committed or moved.
- Regular UTF-8 text files only; existing G2 allowlist/secret screening applies, with a 5 MB per-file and 20 MB aggregate delivery bound. Symlinks, submodules, special modes and binary/secret-like content are rejected.
- The operation creates a dedicated `panelforge/delivery/...` ref based on the authenticated default-branch SHA and opens a PR against that default branch. It does not push to or update the default branch.
- Repository identity, account push role, default-branch SHA, branch protection, active rulesets, delivery-branch rules, remote identity, local state and the exact staged index are revalidated immediately before remote writes. Any active rule matching the generated delivery branch currently fails closed.
- Fine-grained PAT `Contents: write` and `Pull requests: write` remain unverified by read-only preflight. The corresponding API operations are attempted only after one-use approval; permission denial is reported without blind retry. If branch creation succeeds but PR creation cannot be confirmed, the branch is retained and a compare link is returned.
- GitHub object/ref/PR writes are never blindly retried. Ref creation and PR creation are reconciled with read-only lookups. A partial remote result is reported; no automatic branch deletion or rollback occurs.
- A per-repository mutation lock serializes approved staging and delivery operations. Binding changes, token revocation and unlink invalidate pending delivery approvals.

### Explicitly out of scope
- No default-branch push, force-push, local commit, merge, PR merge, branch deletion, destructive recovery or G4 recovery.
- No model-generated shell, arbitrary executable, Git hooks, filters, credential helpers, remote URL mutation or token persistence.
- No desktop/runtime acceptance in this increment; all hands-on desktop checks remain deferred until the complete roadmap build.

### Validation and delivery state
- Added mock GitHub API and temporary-repository coverage for successful branch/PR creation, exact staged-index transfer, one-use replay rejection, stale local-state rejection, Contents write denial, PR write denial/partial delivery and non-local route rejection.
- Hosted Ubuntu/Windows CI, review and merge are pending. No local test/build or desktop runtime acceptance is claimed.
- No dependencies, models, downloads or cross-project transfers changed.

## G3B-2 merge checkpoint — v1.6.203 (2026-12-18)

- **Merged:** PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Exact tested PR head:** `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e`; Ubuntu and Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394) passed TypeScript, all configured test suites and production build.
- **Delivered:** Local-only one-use two-minute delivery approval; exact selected staged content hash verification; GitHub Git Data commit and dedicated `panelforge/delivery/...` ref creation; PR creation and partial-result reconciliation; UI and mock API tests.
- **Boundary:** Requires local default-branch HEAD to equal authenticated remote default-branch SHA. No local commit or default-branch update. No merge or branch deletion capability in PanelForge. Contents/PR write permissions are tested only by their explicitly approved API calls; no blind retries.
- **Post-merge:** Main push CI run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed on Ubuntu and Windows, including TypeScript, all configured tests and production build.
- **Next G3 work:** Safe default-branch fast-forward delivery where policy permits; required-check/review-aware PR merge with verified resulting SHA; branch cleanup under separate approval. G4 recovery remains separate.


## G3C — read-only delivery pull-request checks and review inspection (v1.6.204)

### Scope
- Add a local-only inspection route for a pull request created and verified by the current authenticated delivery session. Bind the PR number to the in-memory project, repository, auth session, generated delivery branch, default branch and exact delivered commit SHA.
- Re-read the PR and verify its base repository/branch and head repository/branch/SHA still match the recorded delivery.
- Read branch protection and applicable rulesets, required status-check contexts, check runs, legacy commit statuses, required approval count and submitted reviews.
- Derive the latest submitted review state per reviewer so a later changes-requested/dismissed review supersedes an earlier approval. Return bounded, sanitised metadata only; never return review bodies, tokens or credential data.
- Cap each GitHub collection at 100 items and disclose truncation. Fail closed when PR, checks, reviews or policy data cannot be read completely.
- Store verified PR references only in memory, bound to the existing 10-minute authentication session. Clear them on session expiry/revocation, re-authentication and repository unlink.
- Show the inspection in the Local Git panel and record only bounded check/review metadata in project history.

### Explicit boundary
- This increment is read-only. It does not create approvals, merge PRs, push to the default branch, delete branches, resolve review threads or claim merge eligibility.
- Merge and branch-cleanup capabilities remain false. Conversation-resolution state and every repository merge rule are not fully evaluated; a future merge gate must perform a fresh, complete policy/check/review preflight and require separate one-use approval.
- No dependency, model, download or cross-project transfer changes.

### Validation and delivery
- Added tests for exact PR/repository/branch/commit binding, required check extraction, pending/success check states, latest reviewer aggregation, local-only route enforcement and proof inspection makes GET requests only.
- Merged: PR #46 as e7690193d69a243d1406c8b22211f4eaf9507f1c. Exact tested head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121); post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed Ubuntu/Windows.
- No local tests/build or desktop runtime acceptance is claimed. Desktop/runtime acceptance remains deferred until the complete roadmap build.


## G3C merge checkpoint — v1.6.204 (2026-12-18)

- PR #46 merged to main as e7690193d69a243d1406c8b22211f4eaf9507f1c.
- Exact tested PR head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows hosted CI run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121).
- Post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed Ubuntu and Windows, including TypeScript, all configured tests and production build.
- G3C is complete. The next planned increment is a separately approved PR merge gate. Default-branch fast-forward delivery and branch cleanup remain distinct gates; G4 recovery remains unimplemented.



## G3D — separately approved pull-request merge gate (v1.6.205 implementation complete; hosted validation passed)

### Scope and approval model
- Add a merge capability only for the exact delivery PR recorded by the active 10-minute in-memory GitHub authentication session. Never accept an arbitrary PR number or repository from the client.
- Add a read-only merge assessment followed by a separate local-only, one-use approval that expires within two minutes. Bind the approval to project, repository binding, auth session, PR number, exact PR head SHA, target default-branch SHA, selected merge method and a fingerprint of the assessed state.
- On approval, repeat the full assessment and require the exact fingerprint, head SHA and base SHA to remain unchanged. Consume the approval before any write; decline, expiry, replay, rebind, unlink, session expiry/revocation and re-authentication cannot produce a merge.
- Revalidate the selected remote identity and repository binding immediately before the write. Serialize the operation with the existing per-repository mutation lock.

### Merge eligibility
- Read the exact PR, repository settings, target branch SHA, branch protection, active rulesets, check runs, legacy statuses and submitted reviews using authenticated GET requests.
- Require the PR to remain open, non-draft, unmerged, exactly bound to the recorded delivery branch/head and target repository/default branch. Require GitHub mergeability to be explicitly true and mergeable state to be clean.
- Derive required status contexts from branch protection and supported active ruleset requirements. Every required context must be present and successful; pending, failed, missing, truncated or unreadable results block the merge.
- Aggregate the latest submitted review per reviewer, exclude the PR author, apply stale-review dismissal against the exact PR head SHA, require the configured approval count and block active changes-requested reviews.
- If conversation resolution is required by branch protection or a supported ruleset parameter, query review threads through GraphQL and fail closed on unresolved, truncated or unreadable threads.
- Fail closed on unknown active ruleset enforcement modes and rule types the merge gate does not independently evaluate. GitHub protected-branch enforcement remains the final authority for code-owner, deployment, signature and other server-enforced rules.
- Require the selected merge method to be enabled in repository settings; enforce linear-history restrictions when reported. No bypass or administrator override is used.

### Remote write and verification
- Use one SHA-pinned GitHub merge request with the approved PR head SHA and selected merge method. Never retry a merge write, even after timeout or ambiguous response.
- Reconcile uncertain outcomes using GET-only reads. Confirm the PR reports merged, its merge commit SHA matches the result, and the merge commit is an ancestor of the current target default-branch HEAD using GitHub compare.
- Report merge performed and merge verified as separate states. If verification is incomplete, state the ambiguity and require manual inspection; never claim success or retry automatically.
- Do not push directly to the default branch, force-push, delete branches, clean up refs, resolve review threads, or implement G4 recovery in G3D.

### Validation
- Add mock API coverage for eligible merge, required-check blocking, stale/replayed approval, changed head/base/review/policy between preparation and approval, local-only route enforcement, exactly one PUT request, ambiguous response reconciliation and default-branch ancestry verification.
- Hosted Ubuntu and Windows TypeScript, configured test suites and production build passed in run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) on source commit `c53debeaf30e378c1ded93246d3d4435bbf47651`. PR review and merge remain pending. Actual Windows desktop acceptance remains deferred until the complete roadmap build.
- Dependencies, models, downloads and cross-project transfers: none.


## G4 — approval-gated local Git recovery (implementation checkpoint)

### Scope delivered in this increment
- Before approved staging mutates the Git index, capture a bounded exact copy of the pre-operation index plus branch, HEAD, index fingerprint and worktree fingerprint.
- The recovery snapshot is project-, binding- and repository-bound, retained in server memory for up to 30 minutes, capped at 20 snapshots, and limited to a 16 MB Git index and 64 MB aggregate retained snapshot memory.
- Read-only recovery inspection reports whether the exact post-staging repository state still matches. A changed branch, HEAD, index or worktree blocks recovery.
- Recovery preparation creates a separate two-minute, one-use approval. The approval route revalidates the binding and all captured state immediately before the write.
- Approved recovery atomically restores only the saved Git index through Git's index lock-file convention, then re-reads and verifies the exact pre-staging index. The working tree is never restored, discarded or overwritten.
- Declined, expired, replayed, stale or non-local requests perform no write. Rebinding and unlinking clear snapshots and approvals.

### Explicit limits
- This first G4 increment recovers the local index mutation introduced by G2 staging. It does not implement worktree restore, stash/apply, reset, clean, checkout, branch movement, commit undo, remote rollback or destructive conflict resolution.
- Snapshots are memory-only and are lost when PanelForge restarts; this is stated in the UI. Recovery is unavailable if the index is not a regular file or exceeds 16 MB.
- If repository state changes after preparation, the operation fails closed and requires manual inspection. If post-write verification is incomplete, the UI reports that state and never retries automatically.
- No dependency, model, download, credential or cross-project transfer changes.

### Validation
- Added temporary-repository tests for exact index restore, unchanged worktree, one-use replay rejection, stale worktree blocking and local-only route enforcement.
- Hosted Ubuntu/Windows CI run [50409400879](https://github.com/Whippet-UK/PanelForge/actions/runs/50409400879) passed on exact PR head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084. PR #49 is open; review/merge is pending. Desktop acceptance remains deferred until the complete roadmap build.


## G4 hosted validation checkpoint — v1.6.206
- PR #49 is open from phase-23/jinky-git-recovery.
- Exact tested head: 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084.
- Hosted Ubuntu and Windows TypeScript, configured tests and production builds passed in run [50409400879](https://github.com/Whippet-UK/PanelForge/actions/runs/50409400879).
- Recovery snapshots are limited to 16 MB per index, 64 MB aggregate retained bytes, 20 records and 30 minutes. Snapshots are memory-only.
- PR review/merge is pending. No local tests/build or desktop runtime acceptance is claimed.


## G3E — approval-gated cleanup of a merged delivery branch (merged in PR #50)

- Add cleanup only for the exact generated `panelforge/delivery/...` branch recorded by the active authenticated delivery session. Never accept an arbitrary branch name.
- Require the exact PR to be closed and merged; re-read its head/base identity, require the remote branch head to remain the exact delivered SHA, require exactly one PR commit matching that SHA, reject protected branches and any other open PR using the branch, and verify the merge commit is an ancestor of the current default-branch head.
- Prepare a separate short-lived, one-use approval bound to project/session/repository/PR/branch/head/merge/default-branch state. Repeat all checks and compare the assessment fingerprint immediately before deletion.
- Use one authenticated HTTPS Git push deletion with `--force-with-lease=refs/heads/<branch>:<approved-head-sha>`. The server atomically rejects deletion if the branch head moved. Never retry. Reconcile by GET-only read-back; distinguish verified absence from whether this request performed the deletion.
- The action deletes only the remote generated delivery branch. It does not delete a local branch, touch the default branch, alter working files or remove branches with additional commits.
- Tests cover successful cleanup, stale branch SHA blocking, approval replay, pre-merge blocking, exact one lease-protected deletion attempt and local-only route enforcement. Exact PR head 9c800ef9dc081d98f15c362c0fec0bd0ec508dcd passed hosted Ubuntu/Windows CI run [50414447301](https://github.com/Whippet-UK/PanelForge/actions/runs/50414447301); PR #50 merged as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`; exact PR head passed Ubuntu/Windows hosted CI run [50414944813](https://github.com/Whippet-UK/PanelForge/actions/runs/50414944813).


## G3F — separately approved default-branch fast-forward delivery (merged in PR #51, v1.6.209)

- Add a distinct local-only prepare/approve flow for direct delivery to the authenticated repository default branch.
- Authentication accepts an unprotected branch only when branch metadata explicitly reports protected=false, the branch-protection endpoint returns the expected 404, and the complete active-ruleset query succeeds. Protected or ambiguous policy remains fail-closed.
- Direct delivery additionally requires an empty active-ruleset list, exact local HEAD = authenticated remote default-branch SHA, exact repository identity, unchanged staged index/worktree, and a verified parent commit/tree.
- Build the exact staged tree locally with git write-tree and create a local commit object with git commit-tree, using the authenticated GitHub user's verified noreply identity and the exact remote default-branch SHA as the sole parent. This ensures the commit and its objects exist in the local object database for Git transport. No local ref/branch is created or moved; HEAD and the index remain unchanged.
- Revalidate staged content, local fingerprints, repository binding, session, branch policy and remote HEAD immediately before one normal HTTPS Git push. No force option is used; Git receive-pack enforces fast-forward semantics and rejects a concurrent/non-fast-forward update.
- Read the branch back and use GitHub compare to verify the exact commit is reachable. Never retry a push; distinguish confirmed update from unknown attribution or incomplete reconciliation.
- No local branch commit, branch/ref update, HEAD or index movement, PR creation, branch creation, force-push, branch cleanup or policy bypass. The temporary commit object is unreferenced locally after the push attempt. The index remains staged; fetch and fast-forward the local branch before another delivery. Protected or unknown policy uses the existing delivery-branch/PR route.
- Fast-forward and branch/PR approvals for the same commit preparation are mutually exclusive: approving one consumes the other pending approval; declining preserves the alternate route.
- Tests cover explicit unprotected-branch authentication, active-ruleset blocking, one-use approval, exact commit ancestry, one push callback, unchanged local HEAD/index, policy-error handling and approval replay. Hosted runs [50416885672](https://github.com/Whippet-UK/PanelForge/actions/runs/50416885672) and [50418159219](https://github.com/Whippet-UK/PanelForge/actions/runs/50418159219) exposed three test-only defects (policy-message assertion, fixture URL collision, and diff-preview HTTP 200 expectation), all corrected. Run [50418440941](https://github.com/Whippet-UK/PanelForge/actions/runs/50418440941) then exposed an incorrectly escaped whitespace parser in the commit-parent verification; the parser and test are corrected to split the exact Git output safely. Exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318); PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`. No separate post-merge CI run was returned. No local test/build or desktop runtime acceptance is claimed.
