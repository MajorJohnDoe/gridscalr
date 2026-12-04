//! Pre-start check for the Evergreen Microsoft Edge WebView2 Runtime.
//!
//! A Microsoft Store build cannot declare a WebView2 dependency that the Store
//! will install, so a missing runtime would otherwise show a blank window with
//! no explanation. The check reads the registry values Microsoft documents for
//! runtime detection and compares the newest one with the General Availability
//! floor. It runs before Tauri creates the webview, so a missing runtime is a
//! native message and a non-zero exit instead of an empty window.
//!
//! Detection keys and the "at least one location, version above 0.0.0.0" rule:
//! <https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution#detect-if-a-webview2-runtime-is-already-installed>
//!
//! The minimum is Microsoft's documented WebView2 General Availability release
//! (SDK build 616), the oldest runtime that can instantiate a WebView2:
//! <https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/versioning#minimum-version-and-build-number-to-instantiate-webview2>

/// The WebView2 General Availability release (SDK build 616). Microsoft
/// documents this as the minimum Runtime version that can instantiate a
/// WebView2, so anything older is treated as missing.
#[cfg(any(windows, test))]
pub const MINIMUM_RUNTIME: Version = Version::new(86, 0, 616, 0);

/// Microsoft's end-user download page for the Evergreen Runtime.
#[cfg(any(windows, test))]
const DOWNLOAD_PAGE: &str = "https://developer.microsoft.com/microsoft-edge/webview2/consumer/";

#[cfg(any(windows, test))]
const MESSAGE_TITLE: &str = "GridScalr — WebView2 Runtime required / WebView2 Runtime krävs";

/// The frontend is not loaded at this point, so the notice is a Rust string
/// in both languages rather than an entry in the JSON message catalogs. The
/// floor and the URL are interpolated from their constants, so changing either
/// is one edit.
#[cfg(any(windows, test))]
fn message_body() -> String {
    format!(
        "GridScalr needs the Microsoft Edge WebView2 Runtime to show its window, \
but the runtime is not installed or is older than version {MINIMUM_RUNTIME}. \
Install the free runtime from Microsoft and start GridScalr again:\n\
{DOWNLOAD_PAGE}\n\n\
GridScalr behöver Microsoft Edge WebView2 Runtime för att visa sitt fönster, \
men runtime-komponenten är inte installerad eller är äldre än version {MINIMUM_RUNTIME}. \
Installera den kostnadsfria komponenten från Microsoft och starta GridScalr igen:\n\
{DOWNLOAD_PAGE}"
    )
}

/// A four-part WebView2 runtime version, ordered as it is written.
#[cfg(any(windows, test))]
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Version {
    major: u32,
    minor: u32,
    build: u32,
    patch: u32,
}

#[cfg(any(windows, test))]
impl Version {
    pub const fn new(major: u32, minor: u32, build: u32, patch: u32) -> Self {
        Self {
            major,
            minor,
            build,
            patch,
        }
    }

    /// Parses the `pv` registry value. Exactly four dot-separated decimal
    /// components are accepted; surrounding whitespace is trimmed.
    pub fn parse(text: &str) -> Option<Self> {
        let mut parts = text.trim().split('.');
        let major = component(parts.next()?)?;
        let minor = component(parts.next()?)?;
        let build = component(parts.next()?)?;
        let patch = component(parts.next()?)?;
        if parts.next().is_some() {
            return None;
        }
        Some(Self::new(major, minor, build, patch))
    }
}

#[cfg(any(windows, test))]
impl std::fmt::Display for Version {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            formatter,
            "{}.{}.{}.{}",
            self.major, self.minor, self.build, self.patch
        )
    }
}

#[cfg(any(windows, test))]
fn component(text: &str) -> Option<u32> {
    if text.is_empty() || !text.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    text.parse().ok()
}

/// The newest parsed runtime among the documented registry locations.
#[cfg(any(windows, test))]
pub fn newest(candidates: &[Option<Version>]) -> Option<Version> {
    candidates.iter().flatten().copied().max()
}

/// True when at least one documented location holds a runtime at or above the
/// General Availability floor. `0.0.0.0` parses but counts as absent.
#[cfg(any(windows, test))]
pub fn runtime_is_supported(candidates: &[Option<Version>]) -> bool {
    newest(candidates).is_some_and(|version| version >= MINIMUM_RUNTIME)
}

/// Reads the runtime before Tauri creates a webview and exits with a native
/// message when it is missing or too old. A no-op on every other platform.
#[cfg(windows)]
pub fn ensure_webview2_runtime() {
    platform::ensure();
}

#[cfg(not(windows))]
pub fn ensure_webview2_runtime() {}

#[cfg(windows)]
mod platform {
    use super::{message_body, runtime_is_supported, Version, MESSAGE_TITLE};
    use std::ptr;
    use windows_sys::Win32::Foundation::ERROR_SUCCESS;
    use windows_sys::Win32::System::Registry::{
        RegGetValueW, HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ,
        RRF_SUBKEY_WOW6464KEY,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        MessageBoxW, MB_ICONERROR, MB_OK, MB_SETFOREGROUND, MB_TOPMOST,
    };

    /// Microsoft's EdgeUpdate client id for the Evergreen WebView2 Runtime.
    const CLIENTS: &str = r"Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
    const VALUE: &str = "pv";

    pub fn ensure() {
        // The product ships x64 only, so the two locations Microsoft documents
        // for 64-bit Windows are checked: the per-user key and the per-machine
        // key in the 32-bit registry view under `WOW6432Node`. The 32-bit-Windows
        // key (`HKLM\SOFTWARE\Microsoft\EdgeUpdate\Clients\{...}`) is omitted.
        // The machine-wide read forces the 64-bit view so the explicit
        // `WOW6432Node` path is not redirected a second time by a 32-bit host.
        let candidates = [
            read_version(HKEY_CURRENT_USER, &format!(r"Software\{CLIENTS}"), 0),
            read_version(
                HKEY_LOCAL_MACHINE,
                &format!(r"SOFTWARE\WOW6432Node\{CLIENTS}"),
                RRF_SUBKEY_WOW6464KEY,
            ),
        ];
        if runtime_is_supported(&candidates) {
            return;
        }
        show_missing_runtime();
        std::process::exit(1);
    }

    fn read_version(root: HKEY, subkey: &str, extra_flags: u32) -> Option<Version> {
        let text = read_string(root, subkey, extra_flags)?;
        Version::parse(&text)
    }

    fn read_string(root: HKEY, subkey: &str, extra_flags: u32) -> Option<String> {
        let subkey = wide(subkey);
        let value = wide(VALUE);
        let flags = RRF_RT_REG_SZ | extra_flags;

        // First call asks for the byte size; the second fills the buffer.
        let mut size = 0u32;
        let status = unsafe {
            RegGetValueW(
                root,
                subkey.as_ptr(),
                value.as_ptr(),
                flags,
                ptr::null_mut(),
                ptr::null_mut(),
                &mut size,
            )
        };
        if status != ERROR_SUCCESS || size < 2 {
            return None;
        }

        let mut buffer = vec![0u16; (size as usize).div_ceil(2)];
        let status = unsafe {
            RegGetValueW(
                root,
                subkey.as_ptr(),
                value.as_ptr(),
                flags,
                ptr::null_mut(),
                buffer.as_mut_ptr().cast(),
                &mut size,
            )
        };
        if status != ERROR_SUCCESS {
            return None;
        }

        let length = buffer
            .iter()
            .position(|&unit| unit == 0)
            .unwrap_or(buffer.len());
        String::from_utf16(&buffer[..length]).ok()
    }

    fn show_missing_runtime() {
        let title = wide(MESSAGE_TITLE);
        let body = wide(&message_body());
        unsafe {
            MessageBoxW(
                ptr::null_mut(),
                body.as_ptr(),
                title.as_ptr(),
                MB_OK | MB_ICONERROR | MB_SETFOREGROUND | MB_TOPMOST,
            );
        }
    }

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain(std::iter::once(0)).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn version(major: u32, minor: u32, build: u32, patch: u32) -> Version {
        Version::new(major, minor, build, patch)
    }

    #[test]
    fn parses_a_four_part_runtime_version() {
        assert_eq!(
            Version::parse("141.0.3537.85"),
            Some(version(141, 0, 3537, 85))
        );
    }

    #[test]
    fn trims_surrounding_whitespace() {
        assert_eq!(
            Version::parse(" 86.0.616.0\n"),
            Some(version(86, 0, 616, 0))
        );
    }

    #[test]
    fn rejects_malformed_versions() {
        for text in [
            "",
            "86",
            "86.0.616",
            "86.0.616.0.1",
            "86..616.0",
            "86.0.x.0",
            "+86.0.616.0",
            "86.0.616.-1",
            "86.0.616.0 trailing",
        ] {
            assert_eq!(Version::parse(text), None, "{text:?} must not parse");
        }
    }

    #[test]
    fn accepts_the_documented_general_availability_floor() {
        assert!(runtime_is_supported(&[Some(version(86, 0, 616, 0))]));
        assert!(runtime_is_supported(&[Some(version(141, 0, 3537, 85))]));
    }

    #[test]
    fn rejects_an_outdated_runtime() {
        assert!(!runtime_is_supported(&[Some(version(86, 0, 615, 9999))]));
        assert!(!runtime_is_supported(&[Some(version(
            85, 9999, 9999, 9999
        ))]));
    }

    #[test]
    fn zero_version_counts_as_absent() {
        assert_eq!(Version::parse("0.0.0.0"), Some(version(0, 0, 0, 0)));
        assert!(!runtime_is_supported(&[Some(version(0, 0, 0, 0))]));
    }

    #[test]
    fn treats_missing_locations_as_empty() {
        assert!(!runtime_is_supported(&[]));
        assert!(!runtime_is_supported(&[None, None, None]));
    }

    #[test]
    fn one_supported_location_is_enough() {
        assert!(runtime_is_supported(&[
            None,
            Some(version(86, 0, 616, 0)),
            None
        ]));
    }

    #[test]
    fn newest_picks_the_highest_location() {
        let candidates = [
            Some(version(90, 0, 0, 0)),
            Some(version(141, 0, 3537, 85)),
            None,
        ];
        assert_eq!(newest(&candidates), Some(version(141, 0, 3537, 85)));
    }

    #[test]
    fn version_renders_as_four_parts() {
        assert_eq!(MINIMUM_RUNTIME.to_string(), "86.0.616.0");
    }

    #[test]
    fn message_names_the_floor_and_the_download_page_in_both_languages() {
        let body = message_body();
        let floor = MINIMUM_RUNTIME.to_string();
        assert!(body.contains("WebView2 Runtime"));
        assert!(body.contains("not installed"));
        assert!(body.contains("inte installerad"));
        assert_eq!(
            body.matches(&floor).count(),
            2,
            "both languages name {floor}"
        );
        assert_eq!(
            body.matches(DOWNLOAD_PAGE).count(),
            2,
            "both languages link {DOWNLOAD_PAGE}"
        );
        assert!(MESSAGE_TITLE.contains("WebView2 Runtime"));
    }
}
