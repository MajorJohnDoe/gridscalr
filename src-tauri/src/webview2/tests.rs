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
fn override_wins_above_the_floor() {
    assert_eq!(
        effective_minimum(Some("9999.0.0.0")),
        version(9999, 0, 0, 0)
    );
}

#[test]
fn override_wins_below_the_floor() {
    assert_eq!(effective_minimum(Some("1.2.3.4")), version(1, 2, 3, 4));
}

#[test]
fn malformed_override_falls_back_to_the_floor() {
    for text in ["", "not-a-version", "9999.0.0", "9999.0.0.0.0"] {
        assert_eq!(
            effective_minimum(Some(text)),
            MINIMUM_RUNTIME,
            "{text:?} must be ignored"
        );
    }
}

#[test]
fn absent_override_falls_back_to_the_floor() {
    assert_eq!(effective_minimum(None), MINIMUM_RUNTIME);
}

#[test]
fn override_changes_the_comparison() {
    let installed = [Some(version(141, 0, 3537, 85))];
    assert!(runtime_is_supported(
        &installed,
        effective_minimum(Some("1.0.0.0"))
    ));
    assert!(!runtime_is_supported(
        &installed,
        effective_minimum(Some("9999.0.0.0"))
    ));
    assert!(runtime_is_supported(&installed, effective_minimum(None)));
}

#[test]
fn accepts_the_documented_general_availability_floor() {
    assert!(runtime_is_supported(
        &[Some(version(86, 0, 616, 0))],
        MINIMUM_RUNTIME
    ));
    assert!(runtime_is_supported(
        &[Some(version(141, 0, 3537, 85))],
        MINIMUM_RUNTIME
    ));
}

#[test]
fn rejects_an_outdated_runtime() {
    assert!(!runtime_is_supported(
        &[Some(version(86, 0, 615, 9999))],
        MINIMUM_RUNTIME
    ));
    assert!(!runtime_is_supported(
        &[Some(version(85, 9999, 9999, 9999))],
        MINIMUM_RUNTIME
    ));
}

#[test]
fn zero_version_counts_as_absent() {
    assert_eq!(Version::parse("0.0.0.0"), Some(version(0, 0, 0, 0)));
    assert!(!runtime_is_supported(
        &[Some(version(0, 0, 0, 0))],
        MINIMUM_RUNTIME
    ));
}

#[test]
fn treats_missing_locations_as_empty() {
    assert!(!runtime_is_supported(&[], MINIMUM_RUNTIME));
    assert!(!runtime_is_supported(&[None, None, None], MINIMUM_RUNTIME));
}

#[test]
fn one_supported_location_is_enough() {
    assert!(runtime_is_supported(
        &[None, Some(version(86, 0, 616, 0)), None],
        MINIMUM_RUNTIME
    ));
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
fn message_names_the_floor_and_puts_the_download_page_on_its_own_line() {
    let body = message_body(MINIMUM_RUNTIME);
    let floor = MINIMUM_RUNTIME.to_string();
    assert!(body.contains("WebView2 Runtime"));
    assert!(body.contains("not installed"));
    assert!(body.contains("inte installerad"));
    assert_eq!(
        body.matches(&floor).count(),
        2,
        "both languages name {floor}"
    );

    let lines: Vec<&str> = body.lines().collect();
    let url_lines: Vec<usize> = lines
        .iter()
        .enumerate()
        .filter(|(_, line)| line.contains(DOWNLOAD_PAGE))
        .map(|(index, _)| index)
        .collect();
    assert_eq!(url_lines.len(), 2, "both languages show {DOWNLOAD_PAGE}");
    for index in url_lines {
        assert_eq!(
            lines[index], DOWNLOAD_PAGE,
            "no sentence text shares the URL line"
        );
        assert!(index > 0, "the URL cannot be the first line");
        assert_eq!(
            lines[index - 1],
            "",
            "a blank line separates the paragraph from the URL"
        );
    }

    assert!(MESSAGE_TITLE.contains("WebView2 Runtime"));
}

#[test]
fn message_names_the_overridden_minimum() {
    let body = message_body(version(9999, 0, 0, 0));
    assert_eq!(body.matches("9999.0.0.0").count(), 2);
    assert!(!body.contains(&MINIMUM_RUNTIME.to_string()));
}
