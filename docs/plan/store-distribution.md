# Store distribution and the update model

**Status:** plan. **Packaging exists; nothing is published.** An unsigned MSIX
can be assembled by `scripts/build-msix.mjs` and built on `windows-latest` by
`.github/workflows/msix.yml` (issue
[#431](https://github.com/MajorJohnDoe/gridscalr/issues/431)). The Partner Center
identity is configured as GitHub Actions repository variables
(`MSIX_IDENTITY_NAME`, `MSIX_PUBLISHER`, `MSIX_PUBLISHER_DISPLAY_NAME`) and the
`v*` tag build consumes it with `--release`; the clean-machine install and the
Store submission remain pending, and there is no published Store build. This
document records the decisions and the exact user-facing copy so the
distribution model is settled before the first Store submission.
When the first Store build is published, the "Copy to add at release" section
below moves into the user guide, `README.md` and
[`limitations.md`](../limitations.md), and this document becomes the record.

**Scope:** distribution channels, how updates reach an installation, and what
happens when two installations claim the same file association.
**Related:** epic [#433](https://github.com/MajorJohnDoe/gridscalr/issues/433),
MSIX and Store identity [#431](https://github.com/MajorJohnDoe/gridscalr/issues/431),
signing for direct downloads [#56](https://github.com/MajorJohnDoe/gridscalr/issues/56),
the 1.0 gate [#59](https://github.com/MajorJohnDoe/gridscalr/issues/59).

If the code and this plan disagree, stop and surface the conflict rather than
silently choosing one.

## Channels

| Channel | Artifact | Signed by | Updates arrive |
| --- | --- | --- | --- |
| Microsoft Store | MSIX | Microsoft Store | Microsoft Store, automatically |
| Direct download | NSIS, MSI | Nobody today ([#56](https://github.com/MajorJohnDoe/gridscalr/issues/56)) | The user downloads the new installer |
| Portable | `gridscalr.exe`, AppImage, `.app.zip`, `.tar.gz` | Nobody | The user replaces the files |

## Update model

**Store.** A packaged app is updated by Microsoft Store. GridScalr ships no
updater for this channel and must not: a packaged app cannot replace its own
package, and a Store app that updates itself outside the Store is against the
Store policy. Updates are not instant — certification takes days, rollout can be
staged, users can pause app updates, and managed devices can block them.

**Direct and portable.** There is no automatic update check. The installed
version is shown in **Help → About**, and the release notes on the site name the
new version. The roadmap lists an update check as a candidate that needs an
explicit local-first decision, because it is a network call. If it is ever
added, it is opt-in, manual, signed and never installs silently.

**Version skew is handled, not avoided.** A staggered rollout means an older
build will eventually meet a project file written by a newer one. That is
refused, not guessed: `src/io/projectFile/parse.ts` throws
`projectFile.newerVersion` when `schemaVersion > SCHEMA_VERSION`, and the load
report names the reason. This is the mechanism that makes Store updates safe;
it is also why a silent in-app updater is not worth the risk.

## WebView2 Runtime on the Store channel

A WebView2 runtime dependency declared with
`win32dependencies:ExternalDependency Name="Microsoft.WebView2"` is honoured
only for installs performed by **App Installer**, not by Microsoft Store. The
MSIX cannot rely on the Store installing the runtime, so GridScalr checks before
it creates the webview: it reads the documented Evergreen registry values, and
when the runtime is missing or older than Microsoft's General Availability floor
(86.0.616.0) it shows a native English/Swedish message with Microsoft's download
page and exits with a non-zero code. It does not download the runtime, open the
page or call the network. The direct NSIS/MSI installers keep solving this at
install time. The runtime is inbox on Windows 11 and present on the vast majority
of Windows 10 devices; LTSC and managed images are the real exceptions.

## Two installations, one file association

The Store MSIX and the NSIS installer both register `.gridscalr`. Windows keeps
one association; when both exist it may launch either, and the older build then
refuses a newer project with the message above. Nothing is corrupted, but the
result is confusing.

Decisions:

- The user-facing rule is **keep one installation**. The exact wording is in the
  copy below.
- The NSIS installer should detect an existing Store package and warn before it
  adds a second association. Tauri 2 exposes `bundle.windows.nsis.installerHooks`
  with an `NSIS_HOOK_PREINSTALL` macro, so the concrete proposal is a small
  `.nsh` hook that runs `Get-AppxPackage -Name <identity>` (or reads the package
  registry key) and shows a bilingual `MessageBox` before the installer writes
  the association. It is not implemented: it needs Windows hardware and the real
  Partner Center identity, so no untested hook is shipped. The unsigned MSIX
  packaging now exists, but the clean-machine install test and the identity are
  still open in [#431](https://github.com/MajorJohnDoe/gridscalr/issues/431).
- An MSIX uninstall cannot show a warning, so the Store side stays documentation.
- The portable builds claim no association at all, so they never compete.

## Copy to add at release

These sentences are written now, and go into the public documents only when the
Store build is live.

**`README.md`, under the download table:**

> Installing from the Microsoft Store and installing the direct download both
> claim `.gridscalr`. Keep one of them: uninstall the other, or Windows may open
> a project with the older build. Store installations update through Microsoft
> Store; direct and portable installations are updated by downloading the new
> installer.

**`docs/user-guide.md`, a short "Updates" section after Quick start:**

> **Updates.** A Store installation updates through Microsoft Store, which may
> take a few days and can be paused in the Store settings. A direct or portable
> installation is updated by downloading the new version; **Help → About** shows
> the version you are running. GridScalr itself never checks for updates or
> contacts the network. If a project was saved by a newer version than the one
> you are running, GridScalr refuses to open it and says so instead of dropping
> data.

**`docs/limitations.md`, extending the file-association bullet:**

> The Microsoft Store package and the direct installer both claim `.gridscalr`;
> Windows may launch either when both are installed. The older build refuses a
> project from a newer one rather than opening it partially. Keep one
> installation.

## Store listing copy

Reusable for the listing's description field, in both languages.

**English.** GridScalr measures PDF and TIF drawings on your own computer. No
account, no cloud and no telemetry: drawings are read from disk and never
uploaded. Scale a plan once and measure lengths, areas, counts and volumes;
mark up revisions; and export quantities, a marked-up drawing or a project
package. Updates are delivered by Microsoft Store.

**Swedish.** GridScalr mäter PDF- och TIF-ritningar på din egen dator. Inget
konto, inget moln och ingen telemetri: ritningarna läses från disken och laddas
aldrig upp. Kalibrera en ritning en gång och mät längder, areor, antal och
volymer; markera revideringar; och exportera mängder, en markerad ritning eller
ett projektpaket. Uppdateringar levereras via Microsoft Store.

## Release line

**Settled: the first Store version is `1.0.0`.** Microsoft's *App package
requirements* states that the fourth section of a package version is reserved
for the Store and must be 0, and that the first section **cannot be 0**. A
`0.37` package is therefore not publishable, whatever the packaging does. The
earlier idea of de-risking with a pre-1.0 Store build is not available.

The de-risking moves instead to three places that do not need a second version:

1. **`0.37.0` is a direct-download test build**, built from the hardened state
   and published only as NSIS, MSI and portable archives. It never goes to the
   Store, and it carries its own version number, so no artifact has two.
2. **Early certification.** Once the publisher identity exists, submit `1.0.0`
   with **manual publishing**: Microsoft certifies it while the 1.0 gate closes,
   and nothing becomes public until it is published deliberately.
3. **Local installation** through `--dev-unsigned` (Windows 11, elevated) or a
   self-signed certificate, as documented in [`releasing.md`](../releasing.md).

The version rules are enforced in code: `scripts/msix-rules.mjs` rejects a
non-zero revision in any mode, and a zero major in release mode.

## Open decisions

- The publisher identity chosen at Partner Center, which becomes the MSIX
  `Publisher` and cannot be changed without a new account.
- Whether direct downloads ever get an opt-in update check, and if so in which
  release.
