use super::*;
use std::fs;
use std::sync::atomic::{AtomicU64, Ordering};

static COUNTER: AtomicU64 = AtomicU64::new(0);

struct TestDir(PathBuf);

impl TestDir {
    fn new() -> Self {
        let counter = COUNTER.fetch_add(1, Ordering::Relaxed);
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|value| value.as_nanos())
            .unwrap_or(0);
        let path = std::env::temp_dir().join(format!(
            "gridscalr-print-{}-{counter}-{stamp}",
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
fn every_platform_plan_is_one_program_and_one_literal_path() {
    let file = Path::new("/tmp/print-outbox/Plan – rev A.pdf");

    let windows = windows_open_plan(file);
    assert_eq!(windows.program, "explorer.exe");
    assert_eq!(windows.args, vec!["/tmp/print-outbox/Plan – rev A.pdf"]);

    let macos = macos_open_plan(file);
    assert_eq!(macos.program, "open");
    assert_eq!(macos.args, vec!["/tmp/print-outbox/Plan – rev A.pdf"]);

    let linux = linux_open_plan(file);
    assert_eq!(linux.program, "xdg-open");
    assert_eq!(linux.args, vec!["/tmp/print-outbox/Plan – rev A.pdf"]);
}

#[test]
fn a_path_with_spaces_and_shell_characters_stays_one_argument() {
    let file = Path::new("/tmp/print outbox/a b; rm -rf /.pdf");
    let plan = linux_open_plan(file);
    assert_eq!(plan.args.len(), 1);
    assert_eq!(plan.args[0], "/tmp/print outbox/a b; rm -rf /.pdf");
    assert!(!plan.program.contains(' '));
}

#[test]
fn names_a_unique_pdf_with_an_app_owned_leaf() {
    assert_eq!(print_file_name("Plan.pdf", 1234), "Plan-print-1234.pdf");
    assert_eq!(print_file_name("../../Plan.pdf", 7), "Plan-print-7.pdf");
    assert_eq!(print_file_name("a b?.pdf", 9), "a_b-print-9.pdf");
    assert_eq!(print_file_name("", 1), "drawing-print-1.pdf");
}

#[test]
fn writes_the_pdf_into_the_outbox() {
    let directory = TestDir::new();
    let target =
        write_print_file(directory.path(), "Plan.pdf", b"%PDF-1.7", 42).expect("write print file");
    assert_eq!(target, directory.path().join("Plan-print-42.pdf"));
    assert_eq!(fs::read(&target).expect("read target"), b"%PDF-1.7");
}

#[test]
fn keeps_the_print_limit_at_the_boundary() {
    assert!(ensure_print_size(MAX_PRINT_BYTES).is_ok());
    assert_eq!(
        ensure_print_size(MAX_PRINT_BYTES + 1)
            .expect_err("over the limit")
            .code,
        "fileTooLarge"
    );
}

#[test]
fn a_successful_handoff_keeps_the_file_for_the_reader() {
    let directory = TestDir::new();
    let target = directory.path().join("Plan-print-1.pdf");
    fs::write(&target, b"pdf").expect("write target");
    let outcome = outcome_for_launch(&target, Ok("open".to_string()));
    assert_eq!(outcome.status, PrintStatus::Opened);
    assert_eq!(outcome.detail, "open");
    assert!(target.exists());
}

#[test]
fn a_missing_handler_removes_the_file_and_reports_it() {
    let directory = TestDir::new();
    let target = directory.path().join("Plan-print-2.pdf");
    fs::write(&target, b"pdf").expect("write target");
    let outcome = outcome_for_launch(&target, Err(LaunchFailure::NoHandler));
    assert_eq!(outcome.status, PrintStatus::NoHandler);
    assert!(!target.exists());
}

#[test]
fn a_failed_launch_removes_the_file_and_keeps_the_detail() {
    let directory = TestDir::new();
    let target = directory.path().join("Plan-print-3.pdf");
    fs::write(&target, b"pdf").expect("write target");
    let outcome = outcome_for_launch(
        &target,
        Err(LaunchFailure::Failed("permission denied".to_string())),
    );
    assert_eq!(outcome.status, PrintStatus::Failed);
    assert_eq!(outcome.detail, "permission denied");
    assert!(!target.exists());
}

#[test]
fn a_missing_program_is_reported_as_no_handler() {
    let directory = TestDir::new();
    let target = directory.path().join("Plan-print-4.pdf");
    fs::write(&target, b"pdf").expect("write target");
    assert_eq!(
        outcome_for_launch(&target, Err(LaunchFailure::NotFound)).status,
        PrintStatus::NoHandler
    );
    assert!(!target.exists());
}

#[test]
fn maps_the_windows_association_result() {
    assert!(association_succeeded(0, 12));
    assert!(!association_succeeded(0, 0));
    assert!(!association_succeeded(0, 1));
    assert!(!association_succeeded(-2147467259, 260));
}

#[test]
fn recognizes_platform_messages_for_a_missing_reader() {
    assert!(looks_like_missing_handler(
        "No application knows how to open this file."
    ));
    assert!(looks_like_missing_handler(
        "xdg-open: no method available for opening the file"
    ));
    assert!(looks_like_missing_handler("failed to find a default PDF"));
    assert!(!looks_like_missing_handler("permission denied"));
}
