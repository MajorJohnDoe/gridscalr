use super::*;
use crate::svg_raw_guard::SvgResult;
use base64::Engine;
use resvg::usvg;

fn parse(svg: &str) -> usvg::Tree {
    usvg::Tree::from_str(svg, &usvg::Options::default(), &usvg::Resolvers::default())
        .expect("test SVG should convert")
}

fn tree_guard(svg: &str, target: u32) -> SvgResult<()> {
    let tree = parse(svg);
    let (out_w, out_h) = render_output(&tree, target, target)?;
    guard_tree(&tree, out_w, out_h)
}

fn error(svg: &str, target: u32) -> (String, String) {
    match tree_guard(svg, target) {
        Ok(()) => ("ok".to_string(), String::new()),
        Err(error) => (error.code.to_string(), error.detail),
    }
}

fn wrap(body: &str) -> String {
    format!(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">{body}</svg>"###
    )
}

fn png_header(width: u32, height: u32) -> Vec<u8> {
    let mut bytes = vec![137, 80, 78, 71, 13, 10, 26, 10];
    bytes.extend_from_slice(&[0, 0, 0, 13]);
    bytes.extend_from_slice(b"IHDR");
    bytes.extend_from_slice(&width.to_be_bytes());
    bytes.extend_from_slice(&height.to_be_bytes());
    bytes.extend_from_slice(&[8, 6, 0, 0, 0, 0, 0, 0, 0]);
    bytes.extend_from_slice(&[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    bytes
}

fn png_url(width: u32, height: u32) -> String {
    format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(png_header(width, height))
    )
}

#[test]
fn accepts_representative_complex_documents_at_supported_targets() {
    let complex = r###"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
        <defs>
            <linearGradient id="g"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient>
            <pattern id="p" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#0f0"/></pattern>
            <clipPath id="c"><circle cx="50" cy="50" r="40"/></clipPath>
            <mask id="m"><rect width="100" height="100" fill="#fff"/></mask>
            <filter id="f"><feGaussianBlur stdDeviation="1"/></filter>
        </defs>
        <g clip-path="url(#c)" mask="url(#m)" opacity="0.9">
            <rect width="100" height="100" fill="url(#g)"/>
            <rect x="10" y="10" width="40" height="40" fill="url(#p)"/>
            <circle cx="60" cy="60" r="15" fill="#ff0" filter="url(#f)"/>
        </g>
    </svg>"###;
    for target in [256, 1024, 4096] {
        assert!(tree_guard(complex, target).is_ok(), "target {target}");
    }
}

#[test]
fn resolved_node_limit_rejects_explosive_use_expansion() {
    let mut body =
        String::from(r###"<defs><g id="g0"><rect width="1" height="1" fill="#123"/></g>"###);
    for level in 1..=15 {
        body.push_str(&format!(
            r###"<g id="g{level}"><use href="#g{}"/><use href="#g{}" x="1"/></g>"###,
            level - 1,
            level - 1
        ));
    }
    body.push_str(r###"</defs><use href="#g15"/>"###);
    let (code, _) = error(&wrap(&body), 100);
    assert_eq!(code, "svgNodeLimit");
}

#[test]
fn resolved_image_count_and_aggregate_pixels_are_capped() {
    let tiny = png_url(1, 1);
    let nine = format!(
        "{}",
        format!("<image width=\"1\" height=\"1\" href=\"{tiny}\"/>").repeat(9)
    );
    let (code, detail) = error(&wrap(&nine), 100);
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgImageRejected", "imageNodes")
    );

    let huge = png_url(4000, 4000);
    let two = format!(
        "<image width=\"100\" height=\"100\" href=\"{huge}\"/><image width=\"100\" height=\"100\" href=\"{huge}\"/>"
    );
    let (code, detail) = error(&wrap(&two), 100);
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgImageRejected", "imagePixels")
    );

    let oversized = png_url(4001, 10);
    let (code, detail) = error(
        &wrap(&format!(
            "<image width=\"10\" height=\"10\" href=\"{oversized}\"/>"
        )),
        100,
    );
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgImageRejected", "imageSize")
    );
}

#[test]
fn filter_work_units_and_filter_layer_area_are_capped() {
    let filter = r###"<defs><filter id="f"><feGaussianBlur stdDeviation="1"/></filter></defs>"###;
    let eight = format!(
        "{filter}{}",
        (0..8)
            .map(|i| format!("<rect x=\"{i}\" y=\"0\" width=\"5\" height=\"5\" fill=\"#f00\" filter=\"url(#f)\"/>"))
            .collect::<String>()
    );
    assert!(tree_guard(&wrap(&eight), 100).is_ok());
    let nine = format!(
        "{filter}{}",
        (0..9)
            .map(|i| format!("<rect x=\"{i}\" y=\"0\" width=\"5\" height=\"5\" fill=\"#f00\" filter=\"url(#f)\"/>"))
            .collect::<String>()
    );
    let (code, detail) = error(&wrap(&nine), 100);
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgComplexityLimit", "filter")
    );

    let huge_region = r###"<defs><filter id="f" filterUnits="userSpaceOnUse" x="-100" y="-100" width="300" height="300"><feGaussianBlur stdDeviation="1"/></filter></defs><rect width="10" height="10" fill="#f00" filter="url(#f)"/>"###;
    let (code, detail) = error(&wrap(huge_region), 100);
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgComplexityLimit", "filterLayer")
    );
}

#[test]
fn isolation_depth_and_total_layer_work_are_capped() {
    let nested = |levels: usize| {
        let open = "<g opacity=\"0.5\">".repeat(levels);
        let close = "</g>".repeat(levels);
        wrap(&format!(
            "{open}<rect width=\"10\" height=\"10\" fill=\"#0f0\"/>{close}"
        ))
    };
    assert!(tree_guard(&nested(8), 100).is_ok());
    let (code, detail) = error(&nested(9), 100);
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgComplexityLimit", "isolation")
    );

    let siblings = |count: usize| {
        let groups = "<g opacity=\"0.5\"><rect width=\"100\" height=\"100\" fill=\"#0f0\"/></g>"
            .repeat(count);
        wrap(&groups)
    };
    assert!(tree_guard(&siblings(4), 100).is_ok());
    let (code, detail) = error(&siblings(5), 100);
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgComplexityLimit", "isolation")
    );
}

#[test]
fn pattern_tile_accumulated_transform_total_work_and_nesting_are_capped() {
    let pattern = |width: u32| {
        format!(
            r###"<defs><pattern id="p" width="{width}" height="{width}" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#f00"/></pattern></defs>"###
        )
    };
    let allowed = format!(
        "{}<rect width=\"100\" height=\"100\" fill=\"url(#p)\"/>",
        pattern(70)
    );
    assert!(tree_guard(&wrap(&allowed), 100).is_ok());
    let too_large = format!(
        "{}<rect width=\"100\" height=\"100\" fill=\"url(#p)\"/>",
        pattern(120)
    );
    let (code, detail) = error(&wrap(&too_large), 100);
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgComplexityLimit", "pattern")
    );

    let scaled = format!(
        r###"{}<g transform="scale(20)"><rect width="1" height="1" fill="url(#p)"/></g>"###,
        pattern(10)
    );
    let (code, detail) = error(&wrap(&scaled), 100);
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgComplexityLimit", "pattern")
    );

    let two = format!(
        "{}<rect width=\"10\" height=\"10\" fill=\"url(#p)\"/><rect x=\"20\" width=\"10\" height=\"10\" fill=\"url(#p)\"/>",
        pattern(70)
    );
    assert!(tree_guard(&wrap(&two), 100).is_ok());
    let three = format!(
        "{}<rect width=\"10\" height=\"10\" fill=\"url(#p)\"/><rect x=\"20\" width=\"10\" height=\"10\" fill=\"url(#p)\"/><rect x=\"40\" width=\"10\" height=\"10\" fill=\"url(#p)\"/>",
        pattern(70)
    );
    let (code, detail) = error(&wrap(&three), 100);
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgComplexityLimit", "pattern")
    );

    let nested = r###"<defs>
        <pattern id="p" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="url(#q)"/></pattern>
        <pattern id="q" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#0f0"/></pattern>
    </defs><rect width="10" height="10" fill="url(#p)"/>"###;
    let (code, detail) = error(&wrap(nested), 100);
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgComplexityLimit", "pattern")
    );
}

#[test]
fn inspect_runs_guards_at_the_4096_fit_and_output_rules_are_explicit() {
    let valid = parse(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#000"/></svg>"###,
    );
    assert_eq!(intrinsic_size(&valid).unwrap(), (200, 100));
    assert_eq!(inspect_output(&valid).unwrap(), (4096, 2048));
    let (out_w, out_h) = inspect_output(&valid).unwrap();
    assert!(guard_tree(&valid, out_w, out_h).is_ok());

    let huge_filter = parse(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><defs><filter id="f" filterUnits="userSpaceOnUse" x="-1000" y="-1000" width="3000" height="3000"><feGaussianBlur stdDeviation="1"/></filter></defs><rect width="10" height="10" fill="#f00" filter="url(#f)"/></svg>"###,
    );
    let (out_w, out_h) = inspect_output(&huge_filter).unwrap();
    let error = guard_tree(&huge_filter, out_w, out_h).unwrap_err();
    assert_eq!(
        (error.code, error.detail.as_str()),
        ("svgComplexityLimit", "filterLayer")
    );

    let target_error = render_output(&valid, 0, 100).unwrap_err();
    assert_eq!(target_error.code, "svgOutputTooLarge");
    assert_eq!(
        render_output(&valid, 4097, 100).unwrap_err().code,
        "svgOutputTooLarge"
    );
}

#[test]
fn panics_become_structured_errors_and_the_release_profile_unwinds() {
    let panic_result: SvgResult<()> = crate::svg_raster::guard_panics(|| panic!("probe panic"));
    let error = panic_result.unwrap_err();
    assert_eq!(
        (error.code, error.detail.as_str()),
        ("svgRenderFailed", "panic")
    );
    assert!(crate::svg_raster::guard_panics(|| Ok(42)).is_ok());

    let manifest = include_str!("../Cargo.toml");
    assert!(manifest.contains("panic = \"unwind\""));
    assert!(!manifest.contains("panic = \"abort\""));
}
