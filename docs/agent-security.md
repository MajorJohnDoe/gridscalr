# Agent workflow security

This document covers the **agent development workflow** for GridScalr
(conductor, worker and reviewer), not the shipped desktop app's WebView
security policy. The desktop CSP, capabilities and dependency policy remain in
[`security-policy.md`](security-policy.md) and
[`../security/policy.json`](../security/policy.json).

**A worktree is working isolation, not a security boundary.** An OpenCode shell
runs with the host user's filesystem, process and network authority. The
configured allowlist, pre-execution hook and Git hardening are defence in depth;
the container recipe and separate least-privilege GitHub identities are the
real isolation controls. The guard does not pretend to sandbox an allowed `node`
script, `npm` lifecycle or repository toolchain: those run with the same host
authority, so keep untrusted work in the container and keep host credentials out
of the agent environment.

## Verified OpenCode 2.1.4 surface

The installed client is OpenCode `2.1.4` (`opencode --version`). The supported
surfaces used here were checked against the 2.1.4 client and its configuration
schema (`https://opencode.ai/config.json`):

- `permissions` rules (`action`, `resource`, `effect`) with ordered matching and
  last-match-wins semantics, including the built-in shell scanner that extracts
  compound commands, subshells and command substitutions into resources;
- top-level `policies` with `tool.use` hard-deny rules evaluated after rules and
  saved approvals, so a repository allow/approve rule cannot weaken them;
- project plugins discovered under `.opencode/plugins/`; `setup(ctx)` registers
  `ctx.permission.hook("evaluate", event => ...)` where setting
  `event.effect = "deny"` and `event.message` rejects a resource-scanned call
  before it executes, `ctx.tool.hook("execute.before", event => ...)` throws to
  stop a tool call before execution, and `ctx.shell.hook("create.before", event
  => ...)` mutates the command environment before a shell process starts;
- agent Markdown frontmatter with `permissions` and explicit model pin.

The 2.1.4 shell permission scanner emits command nodes as resources but skips
declaration commands such as `export`, `declare`, `readonly` and `cd`, so the
permission-evaluate hook alone cannot see the complete command string. The
plugin therefore enforces the role-aware policy on the full shell command in
`tool.hook("execute.before")`, where missing or malformed command input fails
closed; it also refuses to load if that pre-execution hook is unavailable. The
permission hook remains in place for file resources and defence in depth, and
the allowlist/policies remain a fail-closed fallback if the plugin fails.

The plugin is `.opencode/plugins/agent-shell-guard.js`. It imports the pure
validator in [`../scripts/agent-shell-policy.mjs`](../scripts/agent-shell-policy.mjs),
which is shared by the tests. A parse error, unknown command, encoded payload,
unknown agent role or thrown exception returns a deny; the tool hook throws
`GridScalr agent guard: …` and the permission hook sets `effect = "deny"`.

## Roles and least privilege

| Role | Purpose | Edit | Shell | Subagents | Merge |
| --- | --- | --- | --- | --- | --- |
| `conductor` | plans phases, runs review, verifies CI, merges after human gate | only `docs/*`, `README.md`, `AGENTS.md` | worktree lifecycle, `gh pr merge`/comment, issue create/comment/edit, strict failed-run rerun, exact clean-main fast-forward, exact owner-requested `release.yml` dispatch on `main` and `gridscalr-windows` download into `exports/`, common allowlist | only `worker`, `reviewer`, `explore` | only role intended to merge under the exact-SHA or scoped-batch Meta gate; exact `git merge --ff-only origin/main` cleanup only |
| `worker` | implements one issue on one branch, commits, pushes branch, opens ready PR | yes, including Meta paths (human gate decides merge) | branch work and branch push only, common allowlist; no rerun, workflow dispatch, artifact download or issue creation | denied | denied |
| `reviewer` | read-only two-axis review of an exact commit | denied | read-only Git/gh views and `pwd`/`cd` only; no write, comment, issue creation, rerun, push or merge | denied | denied |

The explicit model pin is `opencode-go/deepseek-v4.1-flash` in all three files.
Conductor, worker and reviewer independence comes from fresh contexts, the
reviewer's separated Standards/Spec axes and mechanical CI gates, not model
routing. This phase does not change `experimental.subagent_depth`, effort or the
model pin. Protected Meta paths stay editable by an authorised worker PR: the
controls are `CODEOWNERS`, the Meta tier and explicit human approval (exact head
SHA by default, or a covering scoped batch approval) — not an Edit-deny that
would make Meta work impossible.

`.opencode/opencode.json` sets `default_agent: conductor`, so a new session
starts as the conductor instead of `build`. `default_agent` applies to new
sessions only; an open session keeps the agent it started with. When a session
deliberately wants to edit directly, it switches agent — that is an explicit
exception, not the default.

### Shell allowlist and fail-closed parser

`.opencode/opencode.json` denies all shell commands by default and allows only
the narrow command families needed for local verification, Git branch work,
`gh` read/PR creation/verification, conductor-only `gh issue create`, Cargo/Rust
commands, `cd`, `mkdir -p` and the documented `export PATH=…`/`PATH=…`
environment prefixes. The common allowlist is refined by each agent's
frontmatter: conductor-only merge/comment/issue-creation/worktree/branch cleanup
rules, the single exact clean-main fast-forward allow, the strict failed-run
rerun allow and the narrow owner-requested Release build dispatch/download
allows are added there, worker shell denies cover merge, comment, issue
creation, main/tag, release, workflow dispatch, rerun, artifact download, config
and worktree removal, and the reviewer's shell is read-only.

`scripts/agent-shell-parse.mjs` parses the command before it runs. It handles
quoting, chains (`;`, `&&`, `||`, `|`), subshells and brace groups, redirections,
environment prefixes, variable expansion and base64-like encoded payloads. It
fails closed on malformed syntax, command substitution, backticks, here-docs,
special parameter expansion, background operators and encoded command text; a
base64-like token that decodes to command text is rejected even when wrapped in
a harmless-looking command. `scripts/agent-shell-common.mjs`,
`scripts/agent-shell-git-commands.mjs`, `scripts/agent-shell-git-options.mjs`,
`scripts/agent-shell-gh.mjs` and `scripts/agent-shell-commands.mjs` own the path,
redirection, environment, Git option, package-manager, Cargo, `gh` and role
checks.

Blocked categories include:

- pushes to `main`/`master`, force pushes, deleting refspecs and tags;
- tag creation/push, local `git merge` except the conductor-only exact
  `git merge --ff-only origin/main` fast-forward below, rebase/reset/clean and
  branch switching;
- `gh api`, workflow dispatch other than the conductor's exact `release.yml`
  exception below, `gh run rerun` for non-conductor roles or non-strict forms,
  `gh issue create` for non-conductor roles, release/publish, `gh pr review`,
  `gh auth token`, `gh auth status --show-token`/`-t` and GitHub settings
  commands;
- `.git` writes and explicit `.git` access, Git config/hooks/fsmonitor/filter
  changes including `-c` overrides and dangerous `GIT_*` environment prefixes;
- force worktree/branch removal and worker/reviewer worktree mutation;
- secret-path reading/exfiltration (`.ssh`, `.aws`, `.config/gh`,
  `.git-credentials`, `.env*`, keys, process environments), including attached
  short flags, digit-prefixed clusters, `--flag=value` forms and long-option
  abbreviations such as `-F.env`, `-1f.env`, `--contents=.env` and
  `--cont=/etc/passwd`;
- read-only Git options that run a pager/external program or read/write
  arbitrary files (`--open-files-in-pager`/`-O`, `--ext-diff`, `--textconv`,
  `--output`, `--no-index`, `--show-signature`, blame/grep/ls-files file
  options including Git abbreviations), plus workflows that remove or
  force-delete branches;
- network tools and environment dumps;
- shell interpreters, inline `node -e`/`python -c`, `base64`/`xxd` and arbitrary
  unlisted executables.

The single local merge exception is the conductor's session-start sync of a
clean primary checkout that is on `main`, behind `origin/main` only and
fast-forwardable (`main` is an ancestor of `origin/main`): exactly
`git merge --ff-only origin/main` (optionally with the global `--no-pager`
handling above). The guard requires role `conductor` and exactly the two
arguments `--ff-only`, `origin/main` in that order after `merge`. Every other
merge form — no arguments, another ref/remote, extra flags such as `--no-ff`,
`--squash`, `--ff`, `--no-edit`, `--continue`/`--abort`, `-m`/`-s`/`-X`,
`-c` overrides, quoted/pathspec forms or any helper/alias/shell chain — stays
blocked for conductor, worker and reviewer. `.opencode/opencode.json` keeps the
default shell deny, hard-denies the dangerous merge variants without matching
the exact command, and `.opencode/agents/conductor.md` places the exact allow
after its `git merge *` deny; worker and reviewer cannot run it. The conductor
still verifies the primary checkout is clean, on `main`, only behind and
fast-forwardable (`main` is an ancestor of `origin/main`) before syncing and
stops otherwise.

The single issue-creation exception is conductor-only and strict. Only
`gh issue create` accepts a required non-empty `--title`, exactly one non-empty
`--body` or `--body-file` (validated as a worktree-safe path), optional `--repo`
strictly `MajorJohnDoe/gridscalr` and optional comma-separated non-empty
`--label` values in one flag. Every other flag (including `--web`, `--editor`,
`--template`, `--assignee`, `--milestone`), duplicate/empty options, short
options, secrets, unsafe paths and chains containing a blocked command or
injected/encoded forms stay blocked; worker and reviewer are role-denied, and the
command is never in the common allowlist.

The single failed-run rerun exception is narrow and conductor-only. Only
`gh run rerun <numeric-run-id>` with at most optional `--failed` and optional
`--repo MajorJohnDoe/gridscalr` (as separate arguments, run id first) is
allowed. Non-numeric ids, other flags/subcommands (including `--debug` and
`--job`), short forms, option abbreviations, attached/equals values such as
`--failed=...` or `--repo=...`, duplicate flags, missing values, other repos,
extra positional arguments and chains that reach any other `gh` surface or
blocked command stay denied. Worker and reviewer are role-denied, and
`gh run rerun` is never in the common allowlist. Before rerunning, the conductor
must inspect the run's workflow and event with `gh run view` and may rerun only
a failed or cancelled CI/CodeQL/Dependency-review run on a pull request or
`main` for an infrastructure flake; never rerun the Release build or any
workflow that publishes or uses release secrets, and stop if the run is one. A
rerun does not change the reviewed head SHA and never bypasses review, approval
or required checks; tags, releases and GitHub settings remain human-only.

The single Release build exception is narrow and conductor-only, on an explicit
owner request for a Release/test build. Only `gh workflow run release.yml --ref
main` (optionally with `--repo MajorJohnDoe/gridscalr`) is allowed, on `main`
after the relevant change is merged and `main` CI is green; every other
workflow, `--ref`, flag, extra argument or repo stays blocked, and `gh workflow
view`, `list`, `disable` and `enable` remain hard-denied. Only the conductor may
then run `gh run download <numeric-run-id> --name gridscalr-windows --dir exports`
or `--dir exports/<safe-label>` (optionally with `--repo
MajorJohnDoe/gridscalr`) to land the Windows artifact inside the workspace
`exports/` directory; other artifact names, run ids, flags, plain forward-slash
path requirements, absolute or escaping paths, backslash/Windows-ambiguous
paths, `.env`/secret paths, globs and directories outside `exports/` stay
blocked. Worker and reviewer cannot dispatch or download the artifact, tags and
releases/publishing remain human-only, and GitHub settings/API stay blocked.

`policies` adds hard-deny rules that cannot be lifted by saved approvals:
prohibited shell command families, `edit`/`read` on `.git` internals and common
secret paths. `permissions` and `policies` also leave `.github/**`,
`.opencode/**`, `AGENTS.md`, `docs/evals/**`, `docs/reliability-checklist.md`,
`security/**`, `scripts/**` and `tests/**` editable by an authorised worker PR,
relying on `CODEOWNERS`, the Meta tier and the human approval gate instead of a
false Edit-deny.

**Honest limits:** an allowed `npm run` script, `node` repository script,
`cargo` build script or compiled tool executes arbitrary code with the same
host rights. The parser blocks the direct command surface, not arbitrary code
inside trusted repository tooling. Use the sandbox and no host credentials when
that distinction matters.

## Git hardening and worktree safety

`scripts/agent-git-hardening.mjs` builds the hardening used by both the OpenCode
shell hook and the helper:

- `git --no-pager` and `GIT_PAGER=cat`/`PAGER=cat` (no pager execution);
- `-c core.fsmonitor=false` (no repository fsmonitor command);
- `-c safe.bareRepository=explicit` (no implicit bare-repository discovery);
- `-c core.hooksPath=/dev/null` (`NUL` on Windows) and `GIT_CONFIG_NOSYSTEM=1`
  (no repo/system hook execution); the guard accepts only the platform null
  device for an explicit `-c core.hooksPath=...` override;
- `GIT_TERMINAL_PROMPT=0`, `GIT_EDITOR=true` and the config entries exported via
  `GIT_CONFIG_COUNT` so an interactive prompt or editor cannot run.

The plugin's `shell.hook("create.before")` injects that environment for every
shell command; `node scripts/agent-git.mjs [--agent <role>] <git arguments>` is
the explicit helper for shells without the hook. The helper defaults to the
worker role (pass `--agent conductor` for conductor worktree/branch cleanup or
`--agent reviewer` for read-only use), applies the selected role allowlist
before spawning Git, and fails closed on an unknown role. The OpenCode shell
guard binds helper invocations to the active agent role: any `--agent` value
that differs from the event role is denied, and `GRIDSCALR_AGENT_ROLE` is
blocked in environment prefixes and ignored by the helper. Script path aliases
(duplicate slashes, `.`/`..` segments, leading `./`, backslashes and absolute
worktree paths) are normalized before this helper binding, while malformed,
glob and escaping paths fail closed.
`unsafeGitConfigLines()` is the pure audit used by the tests for repo-controlled
`filter.*`, `include.path`, `core.fsmonitor`, `core.hooksPath`, `core.sshCommand`,
shell aliases, external diff/textconv and credential helpers. Avoid
repo-controlled hooks and filter drivers; the guard blocks writes to `.git` and
Git config changes, and the hardening neutralises the hook/fsmonitor/pager
surfaces that remain.

### Worktree lock, locked run and cleanup

The conductor and worker follow the same sequence as
[`plan/conductor-prompt.md`](plan/conductor-prompt.md):

```bash
git worktree add ../gridscalr-<slug> -b <branch> origin/main
git worktree lock --reason "phase #<issue>" <path>
git worktree list --porcelain   # verify the phase worktree reports locked
npm run setup:worktree
# worker runs only inside <path>; never switch or commit in the primary checkout
git worktree unlock <path>
git worktree remove <path>
git branch -d <branch>
git worktree prune
```

Never use `--force` for worktree or branch removal. Inspect the worktree for
uncommitted or untracked files and stop and ask before removing anything dirty.
The guard blocks `git worktree remove --force`/`-f`, `git branch -D`/force delete,
`git worktree` changes for non-conductor roles and explicit `.git` writes.

## Container sandbox recipe

Use the sandbox for untrusted or high-risk work. It is the real isolation
control, not the worktree path or the shell parser. The recipe is:

- [`../sandbox/agent/Dockerfile`](../sandbox/agent/Dockerfile) — Node 24.11.0
  Debian slim, Git, ripgrep, the pinned host `opencode` and `gh` binaries with
  SHA-256 build-argument verification, an unprivileged `agent` user and no
  credentials. Build it from a temporary context outside the repository:

  ```bash
  mkdir -p /tmp/gridscalr-sandbox-context
  cp "$(command -v opencode)" /tmp/gridscalr-sandbox-context/opencode
  cp "$(command -v gh)" /tmp/gridscalr-sandbox-context/gh
  docker build -f sandbox/agent/Dockerfile \
    --build-arg OPENCODE_SHA256="$(sha256sum /tmp/gridscalr-sandbox-context/opencode | cut -d' ' -f1)" \
    --build-arg GH_SHA256="$(sha256sum /tmp/gridscalr-sandbox-context/gh | cut -d' ' -f1)" \
    -t gridscalr-agent-sandbox:opencode-2.1.4 /tmp/gridscalr-sandbox-context
  ```

- `node scripts/agent-sandbox.mjs --worktree <path>` prints the `docker run`
  invocation. It mounts **only** the phase worktree at `/worktree` read-write,
  uses a read-only root filesystem with tmpfs `/home/agent` and `/tmp`, drops all
  capabilities, sets `no-new-privileges`, limits pids, runs as uid 1000 and
  defaults to `--network none`. It never mounts home, SSH, gh configuration,
  the Docker socket or the primary checkout and never passes an env file or host
  credentials. It refuses `/`, `/root`, `/home`, the `host`/`bridge` networks
  and unknown network names.
- **Linked-worktree caveat:** a `git worktree` `.git` file points at the primary
  checkout's common Git dir, which is deliberately not mounted. For Git work
  inside the sandbox, create a self-contained clone/copy of the phase branch as
  the mounted workspace (or accept that only the worktree directory is shared);
  never mount the primary checkout or its `.git` to make Git work.
- **Network:** `--network none` is the default and is the right choice for
  offline verification. For model/GitHub access create an internal network and
  an allowlisting egress proxy, then pass
  `--network gridscalr-agent-internal --proxy http://proxy:3128`; do not use
  host networking or the default bridge as a substitute for a restriction.
- **Credentials:** the container starts with no host credentials. If a phase
  needs a GitHub push or PR, the human injects only that role's short-lived
  minimal token from an external password manager or `--env-file` outside the
  repository for that step; never mount `~/.config/gh`, `~/.ssh`, `~/.gitconfig`
  or an SSH agent, and never commit or log the token. The model-provider
  credential is handled the same way.

The script also documents the honest boundary: a container with a token or a
mounted socket is only as strong as those choices; check the printed invocation
before running it and never add a host mount.

## Human settings checklist (not performed by an agent)

The agent never creates tokens, changes GitHub settings or commits secrets. The
human owner performs these steps outside the repository. Current repository
facts (2026-12-20): the repository has one owner account (`MajorJohnDoe`);
legacy branch protection on `main` requires the checks `Frontend tests and
build` and `Rust format and check` (strict, admin bypass still allowed); there
are no rulesets and no merge queue configured; the review verdict check is in
observe mode; the Verification evidence and Reliability checklist jobs are
advisory observe jobs and not required.

### 1. Separate identities and minimal tokens

Prefer GitHub Apps (distinct bot audit identity and short-lived installation
tokens) over personal fine-grained tokens; both are stored outside the
repository.

1. **Worker identity** — Settings → Developer settings → GitHub Apps → **New
   GitHub App**, name it e.g. `gridscalr-worker-agent`, homepage the repository,
   webhook inactive. Repository permissions: **Metadata: Read-only**,
   **Contents: Read and write** (branch work), **Pull requests: Read and write**
   (create a ready PR), **Issues: Read-only**, **Actions: Read-only**,
   **Checks: Read-only**. Add **Workflows: Read and write** only when the phase
   is allowed to touch `.github/workflows` (Meta/B3/B4); grant no
   **Administration**, **Secrets**, **Variables**, **Environments**, **Pages**
   or **Actions: write**. Install the app only on `MajorJohnDoe/gridscalr`.
   Generate a private key and installation ID and store them in the OS keychain
   or external secret manager; do not put them in the repository or an agent
   prompt. The worker must not be able to run workflows (`Actions: write` is
   absent), change settings, merge, or push `main` (protected below).
2. **Conductor identity** — a second GitHub App `gridscalr-conductor-agent` (or
   a separate short-lived fine-grained token) with **Metadata: Read-only**,
   **Contents: Read and write** (required to merge), **Pull requests: Read and
   write**, **Issues: Read and write** (verdict comments/epic updates),
   **Actions: Read and write** (required for the guarded, owner-requested
   `release.yml` dispatch and `gridscalr-windows` artifact download; keep it
   short-lived because the GitHub permission does not inspect the workflow name),
   **Checks: Read-only**. No Administration, Secrets,
   Variables, Environments or Workflows write; no branch bypass. Only the
   conductor should hold merge capability.
3. **Reviewer identity** — no write token. Prefer no token at all; the conductor
   supplies the exact commit, diff point, issue/acceptance criteria and evidence
   pack. If `gh` read access is needed, use a separate fine-grained token with
   Metadata/Contents/Issues/Pull requests/Actions read-only and a very short
   expiry stored outside the repository; never a write token.
4. **Fine-grained PAT alternative** — Settings → Developer settings → Personal
   access tokens → Fine-grained tokens → **Generate new token**; Resource owner
   `MajorJohnDoe`; Repository access: **Only select repositories** →
   `MajorJohnDoe/gridscalr`; choose the same minimal permission sets above;
   expiry 7–30 days. A PAT belongs to the single owner account, so audit
   attribution is weaker than a GitHub App. Store it in the OS credential
   manager or an external secret manager; never in `.env`, the repository,
   shell history or a committed script.
5. **Use outside the repository** — for each role use a separate `GH_CONFIG_DIR`
   or keychain entry, e.g. `GH_CONFIG_DIR="$XDG_CONFIG_HOME/gh-worker"
   gh auth login --with-token < /run/secrets/worker-token` (read from a secret
   manager, not the repository), then `gh auth status`. Never reuse the broad
   local `gh` token with `workflow` scope; never copy tokens into the sandbox or
   logs; revoke the token/key after the phase. The guard blocks `gh auth token`,
  `gh auth status --show-token` and its `-t` short form (including combined
  short flags)
   so a token cannot be printed into the session.

### 2. Ruleset, branch protection, merge queue and required checks

GitHub UI: Repository → **Settings** → **Rules** → **Rulesets** → **New branch
ruleset** (target `main`, Enforcement **Active**). Leave the bypass list empty;
do not grant administrators an agent bypass. Rules:

- **Restrict deletions** and **Block force pushes**.
- **Require a pull request before merging**; dismiss stale approvals when new
  commits are pushed; require conversation resolution. Require Code Owners
  review once a second independent approving identity exists. With one owner
  account, required approvals cannot be met by the owner's own PR — do not
  pretend a bot approval or a chat message is a GitHub review; keep the Meta
  chat approval below as the human gate.
- **Require status checks to pass** and **Require branches to be up to date**:
  add `Frontend tests and build` and `Rust format and check` (the two current
  required checks). Keep `Review verdict` in observe mode until a few PRs are
  observed; then set the repository variable
  (`gh variable set REVIEW_VERDICT_ENFORCE --body true --repo MajorJohnDoe/gridscalr`)
  and add `Review verdict` as a required check. The check fails closed and runs
  on `pull_request` and `merge_group`. The `Verification evidence` job is also
  observe-only in this rollout (`VERIFICATION_EVIDENCE_MODE` unset defaults to
  observe; `off` disables it and `enforce` fails closed). After observing it on
  several PRs, the human sets
  `gh variable set VERIFICATION_EVIDENCE_MODE --body enforce --repo MajorJohnDoe/gridscalr`
  and adds `Verification evidence` as a required check. `Reliability checklist`
  stays advisory observe output and is never required. Both new jobs run on
  `pull_request`/`merge_group` with no path filter and run the script from the
  base commit, never from the PR under test.
- **Require merge queue** for `main` (squash merge; CI already handles
  `merge_group`). Merge queue must run the same required checks on the combined
  group; never merge a stale verdict or an unreviewed head SHA.
- After the ruleset is active, remove or tighten the legacy branch protection
  rule with `gh api repos/MajorJohnDoe/gridscalr/branches/main/protection`
  (inspect read-only) so there is one enforced policy. Existing legacy rule:
  two required checks, strict, admin bypass allowed; close that gap by using the
  ruleset with no bypass.

### 3. Tags, releases, labels and environments

- Create a tag ruleset for `v*`: Settings → Rules → Rulesets → New tag ruleset,
  target `v*`, restrict creations/updates/deletions to the owner so an agent or
  release workflow cannot create release tags. Release tags and
  `gh release create` remain human-only.
- Create or verify labels in Settings → Labels (or from the human shell with
  `gh label create`): `desktop-build` (manual Windows debug build opt-in and
  best-effort macOS desktop job opt-in on a Rust/schema PR), `docs-capture`
  (optional documentation capture dry run), and `meta` for Meta tier PRs,
  alongside existing `tooling`, `security`, `bug`, `enhancement`, `refactor`,
  `tech-debt`, `tests`, `documentation`.
- Create Settings → Environments → **New environment** `release` with a
  deployment branch/tag rule limited to `main` and `v*` and the owner as
  required reviewer. Environments only gate workflows that reference them; the
  current release workflow does not, so adding the reference is a separate Meta
  PR and never an agent side change. Never store repository secrets in agent
  config; release credentials stay in the human secret manager/environment.
- Keep `.github/CODEOWNERS` protecting `.github/`, `.opencode/`, `AGENTS.md`,
  `docs/plan/conductor-prompt.md`, `docs/plan/agent-workflow-handover.md`,
  `docs/agent-security.md`, `docs/evals/`, `docs/reliability-checklist.md`,
  `security/`, `scripts/`, `tests/` and `sandbox/`, and keep the Meta tier
  defined in `AGENTS.md`. The policy tests in
  `tests/agentSecurityPolicy.test.ts` and `tests/agentSecurityHardening.test.ts`
  pin this coverage and prove the review/evidence gates load their rules from
  the base/main commit while authorised Meta PRs remain editable.

### 4. Supply chain, releases and scanning settings (human only)

These are repository settings and cannot be changed by an agent or a workflow:

- **Immutable releases:** Settings → General → Releases → enable **Immutable
  releases**. Create the GitHub Release as a draft, upload every final asset and
  `SHA256SUMS.txt` (and `sbom.spdx.json` if published), verify with
  `gh attestation verify` and `--predicate-type https://spdx.dev/Document`, then
  publish. Never replace an asset or move a tag after publishing; cut a new patch
  version. Release tags and `gh release create` remain human-only (tag ruleset
  above).
- **Provenance and SBOM:** `.github/workflows/release.yml` must keep its
  `checksums` job as the only job with `id-token: write`, `attestations: write`
  and `artifact-metadata: write`; it attests every release artifact
  (`actions/attest` provenance and SBOM via `sbom-path`) and runs
  `gh attestation verify` before uploading the checksum/SBOM artifacts. Keep
  checkouts on `persist-credentials: false` and every job capped by
  `timeout-minutes`.
- **Code scanning / CodeQL:** enable Code scanning in Settings → Code security
  and let `.github/workflows/codeql.yml` upload SARIF for `javascript-typescript`
  and `rust` (or configure GitHub default setup with the same languages). Keep
  the workflow's pinned `github/codeql-action` refs and its
  `security-events: write` permission scoped to the analysis job. The workflow
  is advisory until the human adds it as a required check.
- **Dependency review and Dependabot:** keep the dependency graph enabled and
  let `.github/workflows/dependency-review.yml` run the pinned
  `actions/dependency-review-action` on pull requests (fail on moderate or
  higher); keep Dependabot alerts and security updates on, and keep
  `npm run check:dependencies` plus `security/dependency-allowlist.json` as the
  advisory allowlist gate.
- **Secret scanning and push protection:** enable **Secret scanning** and
  **Push protection** in Settings → Code security. This is a repository setting
  only; no workflow can enable it. Do not add credential-shaped strings or
  tokens to workflows, docs, tests or `security/` files.
- **OpenSSF Scorecard (optional):** `.github/workflows/scorecard.yml` runs the
  pinned `ossf/scorecard-action` on the default branch; enable its SARIF/publish
  setting if you want the public score. It stays advisory and is not a required
  check.
- **Protected release environment:** create the `release` environment with a
  deployment branch/tag rule limited to `main` and `v*` and the owner as
  required reviewer (section 3). The current release workflow does not reference
  that environment yet; adding the reference is a separate Meta PR, never an
  agent side change.

### 5. Meta approval: exact-SHA default and scoped batch approval

With one owner account, GitHub cannot enforce an independent second human
reviewer: the owner can change rulesets, and the same account cannot approve its
own PR as a different reviewer. The owner's explicit approval in the conductor
chat is therefore the Meta human gate.

- **Default (exact head SHA):** the conductor posts the PR link and head SHA and
  waits for the owner's explicit approval of that exact SHA; a new commit cancels
  the approval and needs a new one.
- **Scoped batch approval:** an explicit owner chat message naming the effort
  and/or phase range and scope (for example a phase range, a named scope or a
  named list of Meta changes). For a covered Meta PR, after independent review
  is `pass` or `pass-with-findings` with no open P1/P2 and required checks plus
  full CI are green on the exact head SHA, the conductor posts the PR link and
  exact head SHA as a record and may merge without another reply. A new commit
  inside that named scope stays covered only when it stays within the stated
  scope/acceptance criteria and review/CI are redone on the new SHA. A new phase
  outside the named scope, any scope/acceptance-criteria change, a `fail`
  verdict or an ambiguous/expired approval needs fresh explicit owner approval.
  Any Meta PR not covered by a scoped batch approval uses the strict default.

Never auto-merge without the human gate; never merge a stale verdict or a head
SHA without fresh review and CI in its named scope. Test-build gating,
review-before-push, required checks, role boundaries and human-only GitHub
settings are unchanged.
Adding a second trusted maintainer or approved GitHub App reviewer later can
enable required independent approval, but that is a human settings decision, not
something this repository or an agent performs.
