//! Shared safety rules for an app-owned folder of temporary PDFs.
//!
//! The mail and print handoffs both write an exported drawing PDF into an
//! app-cache folder that the renderer cannot choose. This module owns the two
//! rules they share: a leaf name that can only become a `.pdf` file, and a
//! retention prune that removes only regular PDFs and keeps the newest ones.
//! The folder itself is resolved by each caller, so neither can be pointed at a
//! user folder.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

/// Keeps only a safe leaf stem, so a caller cannot choose a directory or an
/// extension other than `.pdf`.
pub(crate) fn safe_pdf_file_name(requested: &str) -> String {
    let leaf = Path::new(requested)
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("");
    let stem = leaf.rsplit_once('.').map(|(stem, _)| stem).unwrap_or(leaf);
    let cleaned: String = stem
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() || matches!(character, '-' | '_' | '.') {
                character
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches(|character| matches!(character, '.' | '_' | '-'));
    let stem = if trimmed.is_empty() {
        "drawing"
    } else {
        trimmed
    };
    format!("{stem}.pdf")
}

/// Keeps the newest `keep` PDFs and removes the rest. The folder is app-owned,
/// so no user file ever lives there. A locked file on Windows is left alone.
pub(crate) fn prune_pdf_folder(folder: &Path, keep: usize) -> usize {
    let Ok(entries) = fs::read_dir(folder) else {
        return 0;
    };
    let mut files: Vec<(SystemTime, PathBuf)> = entries
        .flatten()
        .filter(|entry| {
            entry
                .file_type()
                .map(|kind| kind.is_file())
                .unwrap_or(false)
        })
        .filter(|entry| {
            entry
                .file_name()
                .to_string_lossy()
                .to_ascii_lowercase()
                .ends_with(".pdf")
        })
        .map(|entry| {
            let modified = entry
                .metadata()
                .and_then(|metadata| metadata.modified())
                .unwrap_or(SystemTime::UNIX_EPOCH);
            (modified, entry.path())
        })
        .collect();
    files.sort_by(|left, right| right.0.cmp(&left.0).then_with(|| right.1.cmp(&left.1)));
    let mut removed = 0;
    for (_, path) in files.into_iter().skip(keep) {
        if fs::remove_file(path).is_ok() {
            removed += 1;
        }
    }
    removed
}

#[cfg(test)]
#[path = "pdf_outbox_tests.rs"]
mod tests;
