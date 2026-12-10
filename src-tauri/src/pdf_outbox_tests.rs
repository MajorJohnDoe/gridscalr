use super::*;
use std::sync::atomic::{AtomicU64, Ordering};

static COUNTER: AtomicU64 = AtomicU64::new(0);

struct TestDir(PathBuf);

impl TestDir {
    fn new() -> Self {
        let counter = COUNTER.fetch_add(1, Ordering::Relaxed);
        let stamp = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .map(|value| value.as_nanos())
            .unwrap_or(0);
        let path = std::env::temp_dir().join(format!(
            "gridscalr-pdf-outbox-{}-{counter}-{stamp}",
            std::process::id()
        ));
        fs::create_dir_all(&path).expect("create test directory");
        Self(path)
    }

    fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for TestDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn builds_a_safe_pdf_leaf_name() {
    assert_eq!(safe_pdf_file_name("Plan.pdf"), "Plan.pdf");
    assert_eq!(safe_pdf_file_name("../../Plan.pdf"), "Plan.pdf");
    assert_eq!(safe_pdf_file_name("a b?.pdf"), "a_b.pdf");
    assert_eq!(safe_pdf_file_name("drawing.txt"), "drawing.pdf");
    assert_eq!(safe_pdf_file_name(""), "drawing.pdf");
    assert_eq!(safe_pdf_file_name(".."), "drawing.pdf");
    assert_eq!(safe_pdf_file_name("Plan – rev A.pdf"), "Plan___rev_A.pdf");
}

#[test]
fn prunes_a_folder_to_the_newest_pdfs() {
    let directory = TestDir::new();
    for index in 0..12 {
        fs::write(
            directory.path().join(format!("print-{index:02}.pdf")),
            b"pdf",
        )
        .expect("write pdf");
    }
    fs::write(directory.path().join("notes.txt"), b"text").expect("write unrelated file");
    assert_eq!(prune_pdf_folder(directory.path(), 5), 7);
    let remaining = fs::read_dir(directory.path())
        .expect("read folder")
        .flatten()
        .filter(|entry| {
            entry
                .file_name()
                .to_string_lossy()
                .to_ascii_lowercase()
                .ends_with(".pdf")
        })
        .count();
    assert_eq!(remaining, 5);
    assert!(directory.path().join("notes.txt").exists());
}

#[test]
fn mail_outbox_keeps_ten_pdfs() {
    // #446/#454: the mail outbox retention is ten files (`OUTBOX_KEEP`), a
    // different window from the print outbox's five. Pin it through the shared
    // prune helper so a silent change to either constant fails here.
    assert_eq!(crate::mail_send::OUTBOX_KEEP, 10);
    let directory = TestDir::new();
    for index in 0..12 {
        fs::write(
            directory.path().join(format!("mail-{index:02}.pdf")),
            b"pdf",
        )
        .expect("write pdf");
    }
    assert_eq!(
        prune_pdf_folder(directory.path(), crate::mail_send::OUTBOX_KEEP),
        2
    );
    let remaining = fs::read_dir(directory.path())
        .expect("read folder")
        .flatten()
        .filter(|entry| {
            entry
                .file_name()
                .to_string_lossy()
                .to_ascii_lowercase()
                .ends_with(".pdf")
        })
        .count();
    assert_eq!(remaining, 10);
}

#[test]
fn pruning_to_zero_removes_every_pdf_and_keeps_other_files() {
    let directory = TestDir::new();
    fs::write(directory.path().join("a.pdf"), b"pdf").expect("write pdf");
    fs::write(directory.path().join("b.PDF"), b"pdf").expect("write pdf");
    fs::write(directory.path().join("keep.txt"), b"text").expect("write text");
    assert_eq!(prune_pdf_folder(directory.path(), 0), 2);
    assert!(!directory.path().join("a.pdf").exists());
    assert!(!directory.path().join("b.PDF").exists());
    assert!(directory.path().join("keep.txt").exists());
    assert_eq!(prune_pdf_folder(&directory.path().join("missing"), 0), 0);
}
