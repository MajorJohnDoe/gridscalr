# Releasing GridScalr

Releases are cut manually by the maintainer. One tag builds Windows, macOS and
Linux artifacts with checksums; no release job runs on a schedule and the GitHub
Release is still published by hand from tested artifacts. Do not add an
automatic release job or automatic GitHub Release publishing without an explicit
decision; tags and publication remain human-only.

**Windows is the supported 1.0 platform and its artifacts are mandatory. macOS
and Linux are best-effort, unverified downloads.** A failed or lost macOS or
Linux job is recorded and named, but it does not block the Windows artifacts or
the merged checksum file. A failed Windows job fails the release. A partial
release is never marked complete: the release notes name every platform that was
actually published.

## 1. Prepare the version

Create or update `docs/release-notes/<version>.md`. It is used for the GitHub
Release notes and linked from the landing site. Start from
[`release-notes/TEMPLATE.md`](release-notes/TEMPLATE.md) and complete its
**Published platforms** section with the platforms the release run actually
produced; name a missing best-effort platform instead of omitting it.

The app version must match in all three files:

- `package.json`
- `src-tauri/tauri.conf.json`
- `src-tauri/Cargo.toml`

After changing the Rust crate version, run `cargo check --manifest-path
src-tauri/Cargo.toml` and commit the resulting `src-tauri/Cargo.lock` change.

The project-file `schemaVersion` is independent of the app version. Do not bump
the schema because the app version changed. Routine feature work does not need
a version bump.

Update the current version line at the top of `docs/roadmap.md`.

## 2. Documentation pass

```bash
npm run docs:demo
npm run docs:capture
GRIDSCALR_DOCS_STRICT=1 npm run check:docs
```

`docs:capture` writes the app version into `docs/screenshots/manifest.json` and
regenerates the seven `theme-*.png` images used by the README and the landing
site, so run it after the version bump. Review the screenshots for a previous
interface and confirm that every theme is still visible and correctly named.
Deferred documentation is cleared before a release tag, or earlier when the
user asks for a documentation pass.

## 3. Checks

```bash
npm run check:versions
npm run check:actions
npm run check:dependencies
npm run check:docs
npm run format:check
npm run lint
npm run check:i18n
npx tsc --noEmit
npm test -- --run
npm run build
npm run test:a11y
npm run test:touch-targets
npm run test:ui-scale
GRIDSCALR_PERF_PROFILE=reference npm run check:performance
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo check --manifest-path src-tauri/Cargo.toml
npm run site:build
npm run site:check
```

The accessibility, touch-target, UI-scale and performance commands need the
browser installed (`npx playwright install chromium`, or
`npm run setup:worktree -- --browser`). CI runs the same four gates in the full
lane when a frontend file changes. Before the tag, complete the manual canvas and
keyboard checklist in [`testing.md`](testing.md#manual-accessibility-checklist-canvas-and-keyboard)
on the desktop build and record the date, Windows edition/build, app version and
result in the release pull request using
[`plan/1.0-release-checklist.md`](plan/1.0-release-checklist.md).

## 3a. Record the accessibility and performance baseline

The release pull request and the release notes record the baseline the gates
produced, so a number is never claimed without a run behind it:

- the 21 accessibility surfaces across the seven palettes, and the count of
  serious/critical and lower-impact findings;
- the number of controls measured by the touch-target check;
- the three UI scales and the smallest canvas width;
- every performance row from the reference profile, with the profile shape and
  the measured serialized project size.

A lower-impact accessibility finding that is deferred needs a row in
[`plan/foundation-findings.md`](plan/foundation-findings.md) with severity and an
owner issue. Do not add an allowlist or lower a threshold to make a release pass.

`npm run check:dependencies` runs `npm audit` and `cargo audit` against
`security/dependency-allowlist.json`. A new unaccepted advisory at or above
moderate, an expired review date, or a stale allowlist entry blocks the release.
Fix the advisory or renew the entry as described in
[`security-policy.md`](security-policy.md).

Commit and push `main`, then confirm that CI is green before tagging. CI builds
the desktop shell on Ubuntu, Windows and macOS, so platform-specific code is
compiled before the tag exists. The macOS entry is best-effort
(`continue-on-error`) and cannot fail the CI run; the Windows and Ubuntu entries
stay strict.

## 4. Cross-platform build

Push the tag (the **Release build** workflow starts on `v*`), or run the same
workflow manually when rehearsing. The workflow runs the dependency and advisory
gate first and the build jobs depend on it, so a tag with an unaccepted or
expired advisory produces no artifacts.

```bash
VERSION=0.18.0
git tag "v$VERSION"
git push origin "v$VERSION"
gh run list --repo MajorJohnDoe/gridscalr --workflow "Release build"
```

One run produces up to five artifacts from the same commit:

| Artifact | Policy | Contents |
| --- | --- | --- |
| `gridscalr-windows` | **mandatory** | `gridscalr.exe` (portable), `GridScalr_<version>_x64-setup.exe` (NSIS), `GridScalr_<version>_x64_en-US.msi` |
| `gridscalr-macos` | best-effort | `GridScalr_<version>_universal.dmg`, `GridScalr_<version>_universal.app.zip` |
| `gridscalr-linux` | best-effort | `GridScalr_<version>_amd64.AppImage`, `GridScalr_<version>_amd64.deb`, `gridscalr_<version>_amd64.tar.gz` |
| `gridscalr-checksums` | derived | `SHA256SUMS.txt`, merged from the platform files that were produced |
| `gridscalr-sbom` | derived | `sbom.spdx.json`, SPDX JSON SBOM generated and attested in the checksums job |

The Windows build job carries no `continue-on-error`, so a Windows failure fails
the run and no release is published. macOS and Linux are best-effort
(`continue-on-error` on their matrix entries): a lost runner or a build failure
does not deny the Windows artifacts, and the platform's artifact is simply
absent. The `checksums` job runs after the matrix regardless and names every
missing best-effort platform in its log, its warning annotations and the job
summary. The platform table is the record of a partial release; do not describe
an absent platform as published.

Every job in the release workflow has a job-level `timeout-minutes`
(`dependencies` and `checksums` 30, `build` 180), so a lost runner cannot hold
a job to GitHub's 360-minute default. Every checkout uses
`persist-credentials: false`; only the `checksums` job adds `id-token: write`,
`attestations: write` and `artifact-metadata: write` for attestations. One
honest caveat, from GitHub's
workflow-syntax documentation rather than a test dispatch (no release build
was triggered to check this): `continue-on-error` is documented for a job that
*fails* ("Prevents a workflow run from failing when a job fails") and GitHub
does not state that it converts a *cancelled* job. A best-effort leg that is
cancelled — a whole-run cancel, runner loss, or the new job timeout — makes
`needs.build.result` `cancelled`; the `checksums` job still runs (its condition
is `always() && needs.build.result != 'skipped'`) and names the missing
platform, and the Windows artifacts remain downloadable, but the run
conclusion is not guaranteed green. Treat a cancelled best-effort leg as a
cancelled run to be re-run, not as a masked success.

The macOS job builds `universal-apple-darwin`, so one DMG runs on Intel and
Apple Silicon. Linux packages are built on Ubuntu 22.04 and the AppImage is a
portable x86_64 build. No artifact is code-signed or notarized.

The release job does **not** launch the packaged app. The smoke commands are
compiled into debug builds only, so a release binary ignores `--smoke-test` and
opens a window that never closes (F-037, F-074). The launch proof for the shell
stays the packaged smoke test in `ci.yml`, which runs the debug build on macOS
when a change touches Rust, workflow or toolchain files, including a merge to
`main`; a docs-only push does not run it. The release job proves the artifacts
instead: the macOS job
mounts and inspects the DMG (section 4a) and the `checksums` job proves the
merged checksum file covers every artifact (section 5).

Download the artifacts:

```bash
gh run download <run-id> --repo MajorJohnDoe/gridscalr
```

## 4a. Automated macOS artifact verification

There is no Mac hardware and no signing identity, so the macOS job proves what
the runner can prove from the artifacts it just built. The step
`Verify the macOS disk image and app bundle` runs
`node scripts/verify-macos-bundle.mjs --release release`; the decisions live in
`scripts/release-artifact-rules.mjs` and are unit-tested in
`tests/releaseArtifactCheck.test.ts`.

It fails the job unless all of this holds:

- both staged names exist: `GridScalr_<version>_universal.dmg` and
  `GridScalr_<version>_universal.app.zip`;
- `SHA256SUMS-macos.txt` lists exactly those two files, with the SHA-256
  recomputed from their bytes;
- `hdiutil attach` mounts the DMG at a temporary mount point and the image
  contains `GridScalr.app` with `Contents/MacOS/gridscalr`. The image carries the
  MIT license as its license agreement (`bundle.licenseFile` in
  `src-tauri/tauri.conf.json`), so the step answers that prompt on stdin — the
  same thing `yes | hdiutil attach` does — and `-noverify` skips the checksum
  pass because the SHA-256 check covers the file;
- `lipo -info` on that executable reports both `x86_64` and `arm64`;
- `CFBundleShortVersionString` equals the `package.json` version and
  `CFBundleIdentifier` is `com.gridscalr.desktop`;
- the `.app.zip`, extracted with `ditto -x -k`, passes the same bundle,
  architecture, identity and version checks.

The image is detached in a cleanup block even when a check fails, and every
failure is an `::error::` annotated log line, so a thin binary, a renamed or
missing bundle, a stale version or an incomplete checksum file stops the job
before the artifact is uploaded. A broken bundle cannot reach a release.

The check runs only when the macOS job reaches staging. If the macOS build
fails before that, macOS is best-effort: no macOS artifact is uploaded, the
`checksums` job names macOS as not published, and the Windows release continues.
The failure is still visible in the run and must be named in the release notes;
it is not turned into a passing macOS verification.

The check proves the artifact on GitHub's macOS runner. It does **not** prove a
physical install: Gatekeeper acceptance through **System Settings → Privacy &
Security**, dragging the app to Applications, a Finder double-click and the
`.gridscalr` association on macOS are unverified. That gap is recorded in
[`limitations.md`](limitations.md); never describe the macOS artifact as
hardware-tested.

## 4b. Build the unsigned MSIX (Store channel)

Tauri 2 does not produce MSIX, so the Store package is built separately from the
NSIS/MSI artifacts. `.github/workflows/msix.yml` builds the release executable
with `npm run tauri build -- --no-bundle`, runs `node scripts/build-msix.mjs`,
prints the package size, unpacks the package and verifies the payload and
manifest identity, then uploads the package. It runs on `workflow_dispatch`, on
1.x tags (`v[1-9]*` — a pre-1.0 tag deliberately does not trigger it, because
the release guard rejects a zero major, and the release workflow still builds
that tag's direct downloads) and on pull requests that touch the packaging
files.

**Release-tag MSIX.** On a 1.x tag the workflow passes the three **repository
variables** `MSIX_IDENTITY_NAME`, `MSIX_PUBLISHER` and
`MSIX_PUBLISHER_DISPLAY_NAME` to the build and adds `--release`, so the release
guard refuses a placeholder identity, a zero major or a non-zero revision. The
tag artifact is named `gridscalr-msix-<tag>` and is retained for 90 days; it is
the file the maintainer uploads to Partner Center. A missing or empty variable
fails the job before the build with an error that names the variable; it never
falls back to the placeholder. The preflight also validates the variables'
shape (identity-name pattern and `CN=` publisher, no `placeholder` anywhere)
and that the tag matches `package.json`, so a malformed value fails before the
long Tauri build instead of after it. The three values are repository variables, not
secrets, and are never committed to the repository. Set them once under
**GitHub → Settings → Secrets and variables → Actions → Variables**.

A manual dispatch **on a branch** or a packaging pull request is a rehearsal:
it removes the repository variables from the build environment, uses the
placeholder identity without `--release`, and uploads `gridscalr-msix-unsigned`
for 14 days. That keeps the rehearsal honest instead of producing a package
that looks like a Store candidate. A manual dispatch **on a tag ref** is not a
rehearsal: the workflow keys on `github.ref_type == 'tag'`, so it takes the
release path (repository variables, `--release`, `gridscalr-msix-<tag>`
artifact) exactly like a tag push, and its variables/version preflight applies.

The uploaded CI artifact is **unsigned and cannot be installed**. Windows only
deploys signed packages, so `Add-AppxPackage` refuses it with
`TRUST_E_NOSIGNATURE`. It exists for payload inspection with
`makeappx unpack /p <file>.msix /d <folder>`, and for a tag build it exists so
the maintainer can upload the unchanged package to Partner Center. The Store
re-signs the submitted package; this repository does not sign, submit or publish
it.

On Windows with the Windows 10/11 SDK (`makeappx.exe`), build locally:

```powershell
npm run tauri build -- --no-bundle
$env:MSIX_IDENTITY_NAME = "MajorJohnDoe.GridScalr"
$env:MSIX_PUBLISHER = "CN=00000000-0000-0000-0000-000000000000"
$env:MSIX_PUBLISHER_DISPLAY_NAME = "MajorJohnDoe"
node scripts/build-msix.mjs
```

The output is `src-tauri/target/msix/GridScalr_<version>_x64_unsigned.msix`.
The script searches `PATH` and then the newest installed Windows SDK for
`makeappx.exe`, refuses to run when it is missing, and runs `makeappx pack` and
`makeappx unpack` before comparing the layout with the unpacked package.

Three identity parameters:

- `MSIX_IDENTITY_NAME` (or `--identity`): the package identity name assigned in
  Partner Center.
- `MSIX_PUBLISHER` (or `--publisher`): the Partner Center publisher
  distinguished name, for example `CN=00000000-0000-0000-0000-000000000000`.
- `MSIX_PUBLISHER_DISPLAY_NAME` (or `--publisher-display-name`): the publisher
  display name shown in the package properties.

The version comes from `package.json`; `1.0.0` becomes the four-part
`1.0.0.0`. A prerelease suffix is rejected because the Store refuses a
prerelease package identity version, a non-zero revision is rejected because
the Store reserves the fourth section and requires 0, and a **release** build
rejects a major of 0 because the Store rejects a first identity-version section
of 0. A release MSIX therefore needs an app version of at least `1.0.0`; an
unsigned rehearsal of the current `0.x` version is still possible.

**Placeholder rule.** Without the three variables the script uses the identity
`GridScalr`, the publisher `CN=GridScalrPlaceholder` and the publisher display
name `GridScalrPlaceholder`. That is allowed only for a rehearsal such as this
workflow's pull-request build. `--release`, or a tag build detected through
`GITHUB_REF`, refuses the placeholder identity name, publisher and publisher
display name, and exits before `makeappx` runs. The identity-name check is
case-insensitive, so `gridscalr`, `GRIDSCALR` and mixed-case variants are
refused as well, and so is any identity name containing the word
"placeholder" (for example `GridScalrPlaceholder`), matching the publisher
and display-name checks. Pass `--release` only once the real Partner Center identity is
known. A tag build must fail loudly rather than upload a package the Store
would reject.

**Tag flow.** Once the three repository variables are set:

1. Set the app version to `1.0.0` in the three version files and run the checks
   above.
2. Push a `v1.0.0` tag. `.github/workflows/msix.yml` validates the variables,
   builds with `--release` and uploads `gridscalr-msix-v1.0.0`.
3. Download that artifact from the run and upload the `.msix` to Partner Center.
   The Store signs it; do not sign, re-pack or otherwise modify it locally.
4. Record the run and artifact name with the Store submission. The tag build
   does not create a GitHub Release or publish anything.

A failed tag build is a release failure: fix the variables or the package and
cut a new tag; do not move a published tag onto a different commit.

The three logos under `src-tauri/msix/assets/` are copies of the Tauri-generated
icons from `src-tauri/icons/` (`Square44x44Logo.png`, `Square150x150Logo.png`
and `StoreLogo.png`). `npm run icons` regenerates `src-tauri/icons/` from
`src-tauri/icons/app-icon.svg` with the pinned Tauri CLI, but it does not write
`src-tauri/msix/assets/`: copy the three files there by hand after regenerating
the icon set. The copy is manual and not automated by the script.

**Manual verification (not automated).** Windows only deploys signed packages,
so there are three real install paths. The certificate and Store steps are
theirs to perform; this repository does not automate signing or submission.

**Windows 11, unsigned dev package (testing only).** Microsoft's
[Create an unsigned MSIX package](https://learn.microsoft.com/windows/msix/package/unsigned-package)
allows an unsigned install on Windows 11 when the manifest carries a special
OID in `Identity/@Publisher` and the package is installed with `-AllowUnsigned`
from an **elevated** PowerShell. Build that package with:

```powershell
$env:MSIX_IDENTITY_NAME = "GridScalr"
$env:MSIX_PUBLISHER = "CN=GridScalrPlaceholder"
$env:MSIX_PUBLISHER_DISPLAY_NAME = "GridScalrPlaceholder"
node scripts/build-msix.mjs --dev-unsigned
```

The output is
`src-tauri/target/msix/GridScalr_<version>_x64_unsigned-dev.msix` and its
publisher is
`CN=GridScalrPlaceholder, OID.2.25.311729368913984317654407730594956997722=1`.
Install it as administrator:

```powershell
Add-AppxPackage -Path .\GridScalr_<version>_x64_unsigned-dev.msix -AllowUnsigned
```

This is a test-only path. Microsoft says not to distribute an unsigned package;
remove the OID before signing because a signed package must carry the
certificate subject as its publisher. `--dev-unsigned` is refused together with
`--release`. A release build also refuses a publisher that already carries the
unsigned-package OID, whether `--dev-unsigned` added it or it was passed
directly through `MSIX_PUBLISHER`/`--publisher`; the `publisher-unsigned-oid`
guard exits before `makeappx` runs.

**Any supported Windows, signed test package.** Build with `MSIX_PUBLISHER` set
to the subject of a self-signed certificate, sign the package with that
certificate (for example `signtool sign /fd SHA256 /a /f <cert>.pfx <msix>`),
import the certificate into **Trusted People** on the test machine, and then run
`Add-AppxPackage -Path .\GridScalr_<version>_x64_unsigned.msix`. The certificate
must match the publisher exactly; the certificate creation, signing and
Trusted People import are manual steps and are not automated here.

**Store channel.** The Store re-signs the uploaded package and delivers its own
signed copy. Installation comes from the Store, not from a downloaded artifact,
so neither `--dev-unsigned` nor a self-signed certificate is involved.

On a clean Windows 11 machine (and a Windows 10 22H2 image where available),
install through one of the two test paths above and record these five checks in
issue [#431](https://github.com/MajorJohnDoe/gridscalr/issues/431):

1. Launch GridScalr and open the bundled demo.
2. Save the project and reopen it.
3. Open a `.gridscalr` file from Explorer and confirm GridScalr handles it.
4. With the app already running, open another `.gridscalr` from Explorer and
   confirm the single instance path focuses the existing window instead of
   starting a second process.
5. Confirm the packaged build resolves the demo and app-data paths the same way
   as the NSIS build.

The Store signs the submitted package; this job produces an unsigned candidate
only. Nothing is published, so `README.md` and the user guide do not name the
Store yet.

## 5. Checksums

Each platform job that succeeds writes `SHA256SUMS-windows.txt`,
`SHA256SUMS-macos.txt` or `SHA256SUMS-linux.txt` covering exactly its own files.
The `checksums` job merges whichever files were produced into one
`SHA256SUMS.txt` that is published with the release, so a user can verify any
download from the same file. The merged file always covers the Windows artifacts
because Windows is mandatory; it covers the best-effort platforms only when they
actually produced artifacts.

Before the merged file is uploaded, the `checksums` job runs
`node scripts/verify-release-checksums.mjs --sums SHA256SUMS.txt --artifacts
artifacts` against the downloaded artifacts. Every line must match a downloaded
file's SHA-256, every downloaded file must have exactly one line, and the three
Windows names are always required. The DMG and `.app.zip` names are required
whenever macOS produced artifacts, so a macOS success cannot publish a renamed or
dropped file. A missing best-effort platform is named as a warning and in the
job summary instead of failing the merge; a missing Windows artifact fails the
release.

Download the `gridscalr-checksums` artifact and compare it with the artifacts
that were actually published. A partial release is verified against its own
files, not against the full-platform list. To verify a download:

```powershell
Get-FileHash .\GridScalr_<version>_x64-setup.exe -Algorithm SHA256
```

```bash
shasum -a 256 GridScalr_<version>_universal.dmg
sha256sum GridScalr_<version>_amd64.AppImage
```

Compare the values with `SHA256SUMS.txt`. The builds are unsigned, so the
checksum is the only integrity check a user has; the README explains why.

## 5a. Build provenance, SBOM and immutable releases

The `checksums` job in `.github/workflows/release.yml` now also proves the
supply chain of the release artifacts:

- `anchore/sbom-action` (pinned `v0.24.4`) generates a repository SPDX JSON SBOM
  (`sbom.spdx.json`) without uploading a release asset itself.
- `actions/attest` (pinned `v4.2.2`) creates a SLSA build-provenance attestation
  for every downloaded artifact plus `SHA256SUMS.txt`, and an SBOM attestation
  (`sbom-path: sbom.spdx.json`) for the same subjects. Attestations are stored in
  GitHub's attestations API for this repository and commit.
- The job then runs `gh attestation verify` for every subject twice: default
  provenance verification and SBOM verification with
  `--predicate-type https://spdx.dev/Document`. A failed attestation or
  verification stops the job before `gridscalr-checksums` and `gridscalr-sbom`
  are uploaded.
- Only the `checksums` job receives `id-token: write`, `attestations: write` and
  `artifact-metadata: write`; top-level permissions remain `contents: read`.
  Every checkout uses `persist-credentials: false`, and every workflow job has a
  `timeout-minutes` cap.

Verify a downloaded artifact locally or before publishing with:

```bash
gh attestation verify <artifact> --repo MajorJohnDoe/gridscalr
gh attestation verify <artifact> --repo MajorJohnDoe/gridscalr \
  --predicate-type https://spdx.dev/Document
```

**Immutable releases (human setting).** Before publishing, the maintainer
enables **Settings → General → Releases → Enable immutable releases**. The
release flow is then **draft → upload all assets → publish**: create a draft
release, upload every final asset (including `SHA256SUMS.txt`, and the SBOM if
you publish it), verify the downloaded assets and attestations, then publish.
Once published, the tag and assets are immutable; never try to replace or
re-upload an asset. If a correction is needed, bump the patch version and cut a
new release. Draft assets can still be changed before publishing.

Code scanning and dependency security are configured as workflows plus
human-only GitHub settings:

- `.github/workflows/codeql.yml` analyses `javascript-typescript` and `rust`
  with `build-mode: none` using pinned `github/codeql-action` v4.39.7; it runs on
  pushes/PRs to `main`, weekly and manually. Enable the repository's Code
  scanning/CodeQL availability in **Settings → Code security** (or let the
  workflow upload SARIF when enabled).
- `.github/workflows/dependency-review.yml` runs the pinned
  `actions/dependency-review-action` v5.0.1 on pull requests and fails new
  moderate-or-higher advisories; keep the Dependency graph enabled and keep
  `npm run check:dependencies` as the allowlist gate for npm and Cargo.
- The optional OpenSSF Scorecard workflow (`.github/workflows/scorecard.yml`)
  runs the pinned `ossf/scorecard-action` v2.6.0 on the default branch
  weekly/on push and uploads SARIF. Publishing Scorecard results requires the
  repository's Code scanning/Scorecard setting; it is advisory and not a
  required check.
- **Secret scanning push protection** and Dependabot alerts/security updates are
  repository settings only (a workflow cannot enable them): enable **Secret
  scanning** and **Push protection** in **Settings → Code security**, plus
  Dependabot alerts and security updates, and complete the human-only checklist
  in [`agent-security.md`](agent-security.md). No agent changes these settings,
  tokens or secrets.

## 6. Publish

Set `VERSION` to the version in `package.json`. The Windows artifacts are
mandatory; add the macOS and Linux files only when those jobs produced them, so
a partial release can still be published without a missing asset. Publish as a
**draft**, upload every asset, verify the attestations/checksums, then publish
the immutable release:

```bash
VERSION=0.18.0
assets=(
  gridscalr.exe
  "GridScalr_${VERSION}_x64-setup.exe"
  "GridScalr_${VERSION}_x64_en-US.msi"
)
for file in \
  "GridScalr_${VERSION}_universal.dmg" \
  "GridScalr_${VERSION}_universal.app.zip" \
  "GridScalr_${VERSION}_amd64.AppImage" \
  "GridScalr_${VERSION}_amd64.deb" \
  "gridscalr_${VERSION}_amd64.tar.gz"; do
  [ -f "$file" ] && assets+=("$file")
done

gh release create "v$VERSION" \
  --repo MajorJohnDoe/gridscalr \
  --draft \
  --title "GridScalr $VERSION" \
  --notes-file "docs/release-notes/$VERSION.md" \
  "${assets[@]}" SHA256SUMS.txt

# Verify every asset and both attestations before publishing:
for file in "${assets[@]}" SHA256SUMS.txt; do
  gh attestation verify "$file" --repo MajorJohnDoe/gridscalr
  gh attestation verify "$file" --repo MajorJohnDoe/gridscalr \
    --predicate-type https://spdx.dev/Document
done

# Upload any late asset while the release is still a draft (never after publish),
# then publish the immutable release:
gh release upload "v$VERSION" <late-asset> --repo MajorJohnDoe/gridscalr
gh release edit "v$VERSION" --draft=false --repo MajorJohnDoe/gridscalr
```

The pipeline does not create tags or GitHub Releases; a tag is pushed only by
the maintainer after CI is green, and release publication stays manual. If the
workflow produced `gridscalr-sbom` (`sbom.spdx.json`), download and include it
as an asset while the release is a draft if you want the SBOM beside the
binaries; the attestation already binds it to each artifact.

`docs/release-notes/$VERSION.md` must name the platforms in `assets` under
**Published platforms** and name every missing best-effort platform with its
reason. A Windows-only release is a valid release; silently omitting a missing
platform is not. Mark the newest release as latest
(`gh release edit "v$VERSION" --latest`) if an older tag was published
afterwards; this does not change the immutable tag or assets.

## 7. Verify a clean install (Windows and Linux; macOS is unverified)

- **Windows 10/11:** run the NSIS installer, confirm SmartScreen explains the
  unsigned build, then check that the Start menu entry, `.gridscalr` association
  and uninstall work. Also run the portable executable once.
- **macOS:** **unverified on hardware.** No Mac is available, so the physical
  install is a known gap: CI mounts the DMG, proves the bundle is universal,
  matches the version and verifies the hashes (section 4a), but Gatekeeper
  acceptance, the drag to Applications and a Finder launch of a `.gridscalr` are
  not tested. If a Mac becomes available, open the DMG, drag GridScalr to
  Applications, approve the unsigned app through **System Settings → Privacy &
  Security → Open Anyway**, confirm Finder opens a `.gridscalr` project and
  confirm the binary is universal (`file` or **About This Mac** on Apple
  Silicon), then record the result here. Do not mark the release as
  hardware-tested before that.
- **Linux x86_64:** install the `.deb` with `sudo apt install
  ./GridScalr_<version>_amd64.deb`, run the AppImage after `chmod +x`, and
  unpack the tarball. Confirm that the desktop entry passes the file to
  GridScalr when opening a `.gridscalr` from the file manager.

### Simulate a missing WebView2 Runtime

The pre-start check exits with a native message box and code 1 when the
Evergreen WebView2 Runtime is absent or older than `86.0.616.0`. The real
condition needs a Windows machine or VM that has never had the runtime
installed. A debug build adds a one-command way to simulate the same path
without uninstalling anything: `GRIDSCALR_WEBVIEW2_MIN` replaces the minimum
the check compares against and prints.

PowerShell:

```powershell
$env:GRIDSCALR_WEBVIEW2_MIN="9999.0.0.0"; npm run tauri dev
```

cmd.exe:

```bat
set GRIDSCALR_WEBVIEW2_MIN=9999.0.0.0 && npm run tauri dev
```

An installed runtime such as `141.0.3537.85` is then reported as too old, and
the dialog names `9999.0.0.0` because the message interpolates the effective
minimum. Expected result: one dialog titled `GridScalr — WebView2 Runtime
required / WebView2 Runtime krävs` with the English and Swedish text and the
Microsoft download URL, then exit code 1. A debug build also prints one line to
stderr naming the override so the tester can see that it took effect.

The variable is read only by debug builds. A release build contains no
environment read and neither the constant nor the override affects an installed
or packaged app. This switch only simulates the failure path; still test the
real condition once on a machine or VM without the runtime and record that run
in the issue.

```bash
gh release view "v$VERSION" --repo MajorJohnDoe/gridscalr
```

Open the release page, check that every asset downloads, and compare one file
per platform with `SHA256SUMS.txt`.

## 8. Update the landing site

The landing site is updated for every tagged release, not for ordinary pull
requests. Do this after the GitHub Release is published so the site never links
to a missing asset. The site must never name a version that is not published,
and ordinary pull requests or commits that do not change the released version
must not change the version shown on the site.

1. Update `site/release.json` with `version`, `releasedAt`, `tag`, `releaseUrl`,
   `notesUrl` and the Windows `installerUrl`, `msiUrl`, `portableUrl` and
   `checksumsUrl`.
2. Add the platform-specific fields for the published assets. The site only
   renders them when they are present, so a Windows-only release stays valid:
   - `macosDmgUrl`, `macosZipUrl`
   - `linuxAppImageUrl`, `linuxDebUrl`, `linuxTarballUrl`
3. Review any release-specific copy on `site/index.html`, `site/sv/index.html`
   and the feature pages. Version text is injected from `site/release.json`.
4. Run:

   ```bash
   npm run site:build
   npm run site:check
   ```

5. Commit and push `main`, then confirm that the **Pages** workflow succeeded.
6. Verify the live pages and the download links:

   ```text
   https://majorjohndoe.github.io/gridscalr/
   https://majorjohndoe.github.io/gridscalr/sv/
   https://majorjohndoe.github.io/gridscalr/features/
   https://majorjohndoe.github.io/gridscalr/sv/funktioner/
   ```

   Both language pairs should load, the language switch should work, the version
   should match the release, and every download button should open a published
   asset.

## Pinned GitHub Actions

Every remote `uses:` reference in `.github/workflows/` is a full 40-character
commit SHA with the release in a trailing comment:

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```

A tag or branch is a lookup that can be repointed, and the release workflow
builds the Windows, macOS and Linux artifacts, so a moved tag would change what
runs in the build that produces them. A short SHA is rejected for the same
reason. A local action (`./…`) needs no pin, and a container action must be
pinned by `@sha256:` digest.

`npm run check:actions` enforces this and runs in CI. It also fails when one
action release is pinned to two different SHAs, which is how a copy-pasted pin
drifts out of date, and when a pinned line has no `# <version>` comment.

The pins are not updated automatically: there is no Dependabot or Renovate rule
for workflows. Review them before a release and when a security advisory names an
action. Supply-chain actions added in Phase C are pinned the same way:
`actions/attest` v4.2.2, `anchore/sbom-action` v0.24.4, `github/codeql-action`
v4.39.7, `actions/dependency-review-action` v5.0.1 and
`ossf/scorecard-action` v2.6.0; `npm run check:actions` rejects a missing comment
or one release pinned to two SHAs.

### Bump a pin

1. Pick the release you want. Prefer the newest patch of the major the workflow
   already uses; the pin check does not upgrade anything for you.

   ```bash
   gh api repos/actions/checkout/releases/latest --jq .tag_name
   ```

2. Resolve the tag to the commit it points at. Annotated tags resolve to a tag
   object, so ask a second time when the type is `tag`:

   ```bash
   gh api repos/actions/checkout/git/ref/tags/v7 --jq '.object.sha + " " + .object.type'
   # type "commit" -> that SHA is the pin
   # type "tag"    -> resolve the tag object to its commit
   gh api repos/actions/checkout/git/tags/<tag-object-sha> --jq .object.sha
   ```

   Never type a SHA from memory or copy it from a blog post. Confirm the commit
   is on the action's default branch, otherwise it can be garbage-collected and
   the workflow fails later with a confusing checkout error:

   ```bash
   gh api repos/actions/checkout/compare/main...<sha> --jq .status
   ```

   `behind` or `identical` means the commit is contained in the default branch;
   `ahead` or `diverged` means it is not, and the pin can be garbage-collected.

3. Replace the SHA in every workflow that uses it and update the `# <version>`
   comment. Grep first so no file is missed:

   ```bash
   grep -rn "actions/checkout@" .github/workflows
   ```

4. Run the check, then read the diff before committing:

   ```bash
   npm run check:actions
   git diff .github/workflows
   ```

5. Commit with the reason, for example
   `chore: bump the checkout pin to v7.0.1`.

### The `dtolnay/rust-toolchain` exception

This action selects a toolchain from its ref name and publishes no per-release
tags beyond `v1`, so it is pinned to a commit on its `master` branch with the
toolchain named explicitly:

```yaml
- uses: dtolnay/rust-toolchain@683b588c487a69d01f6c6ddf40f036ff682cc2c8 # master 2026-10-16
  with:
    toolchain: stable
```

Keep the `with: toolchain:` input when bumping the SHA: the ref no longer carries
the toolchain name, and the action has no default for a pinned commit. Resolve
the new pin from `master` and keep the comment format `# master <date>`.

## Notes

- Never publish a release from a working tree with uncommitted changes.
- Never overwrite a published release asset silently; cut a new patch version
  instead.
- Artifacts from the workflow are kept for 14 days. Publish the GitHub Release
  from them within that window, or re-run the workflow for the same tag.
- The tags `v0.1.1`, `v0.1.2`, `v0.2.0`, `v0.3.0`, `v0.4.0`, `v0.6.1` and `v0.7.1`
  predate this document. Some of them have no GitHub Release.
