# GridScalr <version>

<One-paragraph summary. State whether the project-file schema changed.>

## Published platforms

Name every platform the release run actually produced. Windows is mandatory;
delete its line only if the release is not being published. For a best-effort
platform that did not produce artifacts, keep the line and say **not published**
with the reason (failed job, lost runner or omitted). Never omit a missing
platform.

- **Windows (mandatory):** published — `gridscalr.exe`,
  `GridScalr_<version>_x64-setup.exe`, `GridScalr_<version>_x64_en-US.msi`.
- **macOS (best-effort):** published | not published — <reason>.
  `GridScalr_<version>_universal.dmg`, `GridScalr_<version>_universal.app.zip`.
- **Linux (best-effort):** published | not published — <reason>.
  `GridScalr_<version>_amd64.AppImage`, `GridScalr_<version>_amd64.deb`,
  `gridscalr_<version>_amd64.tar.gz`.

The merged `SHA256SUMS.txt` covers exactly the files listed above.

## Changes

- <User-facing change with its issue link.>

## Follow-ups

- <Known issue or deferred work.>

## State

- App version <version>; project-file schema <schema>.
- Builds are unsigned and not notarized.
- A physical macOS install remains unverified unless this release records a
  hardware run. Do not describe macOS or Linux as supported or hardware-tested.

## Verification

- <The accessibility, touch-target, UI-scale and performance baseline, plus the
  manual checks that were actually run.>

## Verify

<The shortest steps a user can follow to see the main change.>
