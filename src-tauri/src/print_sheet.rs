//! Hand an exported drawing PDF to the operating system's PDF reader for
//! printing.
//!
//! Tauri 2 has no print API, and `window.print()` would print the shell rather
//! than the drawing. The app therefore builds the same drawing PDF as
//! **File -> Export -> Drawing PDF**, writes it into an app-owned
//! `print-outbox/` in the cache directory and hands that file to the PDF reader
//! associated with `.pdf` files. The reader owns the print dialog; the app
//! never selects a printer, chooses a copy count or prints silently.
//!
//! Every handoff is a fixed program with the path as its own argument:
//! `explorer.exe` on Windows, `open` on macOS and `xdg-open` on Linux. Windows
//! additionally asks the shell whether a `.pdf` association exists with
//! `AssocQueryStringW`, so "no PDF reader" is a localized message instead of a
//! silent nothing. No plan uses a shell string, interpolation or the opener
//! plugin.
//!
//! The file must outlive the command because the reader opens it
//! asynchronously. A failed handoff removes it at once; the next launch prunes
//! what is left, and each later print keeps only the newest few.

use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::{SystemTime, UNIX_EPOCH};

use base64::Engine;
use serde::Serialize;
use tauri::Manager;

use crate::commands::{atomic_write, CommandError};
use crate::pdf_outbox::{prune_pdf_folder, safe_pdf_file_name};

/// Folder inside the app cache that holds a PDF waiting for its reader.
pub(crate) const OUTBOX_FOLDER: &str = "print-outbox";

/// Print copies kept including the one being written. The reader opens the
/// newest asynchronously, so a small window stays behind until the next launch.
pub(crate) const PRINT_KEEP: usize = 5;

/// Absolute memory guard. A drawing that cannot fit the project limit cannot be
/// part of a saveable project either.
pub(crate) const MAX_PRINT_BYTES: u64 = 256 * 1024 * 1024;

/// The structured handoff outcome the frontend maps to a localized message.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum PrintStatus {
    Opened,
    NoHandler,
    Failed,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintOutcome {
    pub status: PrintStatus,
    pub detail: String,
}

/// One program and its literal arguments. Building a plan never touches a shell.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct LaunchPlan {
    pub program: String,
    pub args: Vec<String>,
}

#[derive(Debug)]
pub(crate) enum LaunchFailure {
    NotFound,
    NoHandler,
    Failed(String),
}

fn plan(program: &str, args: Vec<String>) -> LaunchPlan {
    LaunchPlan {
        program: program.to_string(),
        args,
    }
}

fn path_text(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

/// The Windows launcher opens the associated reader through File Explorer. The
/// path is one argument, so spaces, commas and Unicode never split it.
#[cfg_attr(not(test), allow(dead_code))]
pub(crate) fn windows_open_plan(file: &Path) -> LaunchPlan {
    plan("explorer.exe", vec![path_text(file)])
}

#[cfg_attr(not(test), allow(dead_code))]
pub(crate) fn macos_open_plan(file: &Path) -> LaunchPlan {
    plan("open", vec![path_text(file)])
}

#[cfg_attr(not(test), allow(dead_code))]
pub(crate) fn linux_open_plan(file: &Path) -> LaunchPlan {
    plan("xdg-open", vec![path_text(file)])
}

/// The result of `AssocQueryStringW` is the one Windows-specific rule in the
/// handoff. Kept pure so the mapping is testable without a shell or a reader.
#[cfg_attr(not(test), allow(dead_code))]
pub(crate) fn association_succeeded(result: i32, length: u32) -> bool {
    result >= 0 && length > 1
}

/// A launch that exits non-zero may mean the platform has no reader for a
/// `.pdf`, not that the file is bad. These are the messages the platform
/// launchers use; anything else stays a failure with its own detail.
///
/// Accepted limit (#446/#454): the phrases are English. A launcher that
/// reports a missing handler in another locale falls through to the generic
/// `failed` outcome with the launcher's own detail attached — a clear warning,
/// just not the specific "no PDF reader" message, which Windows gets from
/// `AssocQueryStringW` instead.
#[cfg_attr(not(test), allow(dead_code))]
pub(crate) fn looks_like_missing_handler(detail: &str) -> bool {
    let lower = detail.to_lowercase();
    [
        "no application knows how to open",
        "no application is associated",
        "no default application",
        "no method available",
        "failed to find",
        "couldn't find an application",
        "could not find an application",
        "no pdf reader",
    ]
    .iter()
    .any(|phrase| lower.contains(phrase))
}

#[cfg(unix)]
fn run_to_completion(plan: &LaunchPlan) -> Result<(), LaunchFailure> {
    let output = std::process::Command::new(&plan.program)
        .args(&plan.args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .output();
    match output {
        Ok(output) if output.status.success() => Ok(()),
        Ok(output) => {
            let detail = String::from_utf8_lossy(&output.stderr).trim().to_string();
            Err(LaunchFailure::Failed(if detail.is_empty() {
                format!("{} exited with {}", plan.program, output.status)
            } else {
                detail
            }))
        }
        Err(error) if error.kind() == ErrorKind::NotFound => Err(LaunchFailure::NotFound),
        Err(error) => Err(LaunchFailure::Failed(error.to_string())),
    }
}

/// The reader may stay open, so a successful spawn counts as handed off.
#[cfg(windows)]
fn spawn_detached(plan: &LaunchPlan) -> Result<(), LaunchFailure> {
    match std::process::Command::new(&plan.program)
        .args(&plan.args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
    {
        Ok(_) => Ok(()),
        Err(error) if error.kind() == ErrorKind::NotFound => Err(LaunchFailure::NotFound),
        Err(error) => Err(LaunchFailure::Failed(error.to_string())),
    }
}

#[cfg(unix)]
fn open_with_plan(plan: LaunchPlan, label: &str) -> Result<String, LaunchFailure> {
    match run_to_completion(&plan) {
        Ok(()) => Ok(label.to_string()),
        Err(LaunchFailure::NotFound) => Err(LaunchFailure::NoHandler),
        Err(LaunchFailure::Failed(detail)) if looks_like_missing_handler(&detail) => {
            Err(LaunchFailure::NoHandler)
        }
        Err(other) => Err(other),
    }
}

#[cfg(windows)]
fn has_pdf_handler() -> bool {
    use windows_sys::Win32::UI::Shell::{AssocQueryStringW, ASSOCF_NONE, ASSOCSTR_EXECUTABLE};

    fn wide(value: &str) -> Vec<u16> {
        value.encode_utf16().chain(std::iter::once(0)).collect()
    }

    let extension = wide(".pdf");
    let verb = wide("open");
    let mut buffer = [0u16; 260];
    let mut length = buffer.len() as u32;
    let result = unsafe {
        AssocQueryStringW(
            ASSOCF_NONE,
            ASSOCSTR_EXECUTABLE,
            extension.as_ptr(),
            verb.as_ptr(),
            buffer.as_mut_ptr(),
            &mut length,
        )
    };
    association_succeeded(result, length)
}

#[cfg(windows)]
fn launch_reader(file: &Path) -> Result<String, LaunchFailure> {
    if !has_pdf_handler() {
        return Err(LaunchFailure::NoHandler);
    }
    spawn_detached(&windows_open_plan(file))?;
    Ok("explorer.exe".to_string())
}

#[cfg(target_os = "macos")]
fn launch_reader(file: &Path) -> Result<String, LaunchFailure> {
    open_with_plan(macos_open_plan(file), "open")
}

#[cfg(all(unix, not(target_os = "macos")))]
fn launch_reader(file: &Path) -> Result<String, LaunchFailure> {
    open_with_plan(linux_open_plan(file), "xdg-open")
}

#[cfg(not(any(unix, windows)))]
fn launch_reader(_file: &Path) -> Result<String, LaunchFailure> {
    Err(LaunchFailure::NoHandler)
}

/// The file name is unique so a new print never overwrites a PDF a reader is
/// still loading. The shared leaf rule keeps it a `.pdf` in the outbox.
pub(crate) fn print_file_name(requested: &str, stamp: u128) -> String {
    let safe = safe_pdf_file_name(requested);
    let stem = safe.strip_suffix(".pdf").unwrap_or(&safe);
    format!("{stem}-print-{stamp}.pdf")
}

pub(crate) fn ensure_print_size(bytes: u64) -> Result<(), CommandError> {
    if bytes > MAX_PRINT_BYTES {
        return Err(CommandError::new(
            "fileTooLarge",
            format!("{bytes} bytes exceeds the {MAX_PRINT_BYTES} byte print limit"),
        ));
    }
    Ok(())
}

pub(crate) fn write_print_file(
    outbox: &Path,
    file_name: &str,
    bytes: &[u8],
    stamp: u128,
) -> Result<PathBuf, CommandError> {
    let target = outbox.join(print_file_name(file_name, stamp));
    atomic_write(&target, bytes)?;
    Ok(target)
}

/// A successful handoff keeps the file for the reader. A failure removes it at
/// once, so a missing reader never leaves a stale copy behind.
pub(crate) fn outcome_for_launch(
    target: &Path,
    launch: Result<String, LaunchFailure>,
) -> PrintOutcome {
    match launch {
        Ok(detail) => PrintOutcome {
            status: PrintStatus::Opened,
            detail,
        },
        Err(LaunchFailure::NotFound | LaunchFailure::NoHandler) => {
            let _ = std::fs::remove_file(target);
            PrintOutcome {
                status: PrintStatus::NoHandler,
                detail: String::new(),
            }
        }
        Err(LaunchFailure::Failed(detail)) => {
            let _ = std::fs::remove_file(target);
            PrintOutcome {
                status: PrintStatus::Failed,
                detail,
            }
        }
    }
}

fn print_outbox<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<PathBuf, CommandError> {
    let cache = app
        .path()
        .app_cache_dir()
        .map_err(|error| CommandError::new("createFolderFailed", error.to_string()))?;
    let folder = cache.join(OUTBOX_FOLDER);
    std::fs::create_dir_all(&folder)
        .map_err(|error| CommandError::new("createFolderFailed", error.to_string()))?;
    Ok(folder)
}

/// Removes print copies left by a previous session, before the first new print.
pub(crate) fn prune_print_outbox_at_start<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    if let Ok(cache) = app.path().app_cache_dir() {
        prune_pdf_folder(&cache.join(OUTBOX_FOLDER), 0);
    }
}

/// Writes the drawing PDF, prunes the outbox and hands the file to the reader.
/// `(async)` keeps the launch off the UI thread.
#[tauri::command(async)]
pub fn print_sheet(
    app: tauri::AppHandle,
    file_name: String,
    pdf_base64: String,
) -> Result<PrintOutcome, CommandError> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(pdf_base64.as_bytes())
        .map_err(|error| CommandError::new("invalidPayload", error.to_string()))?;
    ensure_print_size(bytes.len() as u64)?;
    let outbox = print_outbox(&app)?;
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_nanos())
        .unwrap_or(0);
    // Prune before the write so the new file can never be the one removed, even
    // on a file system with a coarse modified time.
    prune_pdf_folder(&outbox, PRINT_KEEP.saturating_sub(1));
    let target = write_print_file(&outbox, &file_name, &bytes, stamp)?;
    Ok(outcome_for_launch(&target, launch_reader(&target)))
}

#[cfg(test)]
#[path = "print_sheet_tests.rs"]
mod tests;
