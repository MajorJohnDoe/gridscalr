use super::*;
use base64::Engine;
use sha2::{Digest, Sha256};

fn encode(bytes: &[u8]) -> (String, String) {
    let url = format!(
        "data:image/svg+xml;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    );
    let digest = Sha256::digest(bytes);
    let mut sha = String::with_capacity(64);
    for byte in digest {
        sha.push_str(&format!("{byte:02x}"));
    }
    (url, sha)
}

fn encode_svg(svg: &str) -> (String, String) {
    encode(svg.as_bytes())
}

fn render(svg: &str, width: u32, height: u32, color: &str) -> Vec<u8> {
    let (url, sha) = encode_svg(svg);
    render_svg(&url, &sha, width, height, color).expect("render should succeed")
}

fn render_code(svg: &str, width: u32, height: u32, color: &str) -> (String, String) {
    let (url, sha) = encode_svg(svg);
    match render_svg(&url, &sha, width, height, color) {
        Ok(_) => ("ok".to_string(), String::new()),
        Err(error) => (error.code.to_string(), error.detail),
    }
}

fn inspect(svg: &str) -> SvgResult<RawSvgInfo> {
    let (url, sha) = encode_svg(svg);
    inspect_svg(&url, &sha)
}

fn decode(png: &[u8]) -> Pixmap {
    Pixmap::decode_png(png).expect("valid PNG")
}

fn pixel(pixmap: &Pixmap, x: u32, y: u32) -> [u8; 4] {
    let index = ((y * pixmap.width() + x) * 4) as usize;
    let data = pixmap.data();
    [
        data[index],
        data[index + 1],
        data[index + 2],
        data[index + 3],
    ]
}

fn svg(body: &str) -> String {
    format!(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">{body}</svg>"###
    )
}

fn center_color(body: &str, default_color: &str) -> [u8; 4] {
    let png = render(&svg(body), 32, 32, default_color);
    let pixmap = decode(&png);
    pixel(&pixmap, 16, 16)
}

#[test]
fn renders_png_with_transparent_background_and_fitted_dimensions() {
    let png = render(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect x="100" y="50" width="100" height="50" fill="#ff0000"/></svg>"###,
        256,
        256,
        "#000000",
    );
    assert_eq!(
        imagesize::image_type(&png).unwrap(),
        imagesize::ImageType::Png
    );
    let size = imagesize::blob_size(&png).unwrap();
    assert_eq!((size.width, size.height), (256, 128));
    let pixmap = decode(&png);
    assert_eq!(pixel(&pixmap, 10, 10), [0, 0, 0, 0]);
    assert_eq!(pixel(&pixmap, 200, 100), [255, 0, 0, 255]);
    let larger = render(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#000"/></svg>"###,
        1024,
        1024,
        "#000000",
    );
    let size = imagesize::blob_size(&larger).unwrap();
    assert_eq!((size.width, size.height), (1024, 512));
}

#[test]
fn inspect_returns_trusted_intrinsic_size_and_renderer_version() {
    let info = inspect(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="100" height="100"/></svg>"###,
    )
    .unwrap();
    assert_eq!((info.width, info.height), (200, 100));
    assert_eq!(info.renderer, RAW_SVG_RENDERER_VERSION);
    let defaulted = inspect(
        r###"<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>"###,
    )
    .unwrap();
    assert_eq!((defaulted.width, defaulted.height), (10, 10));
    let width_only = inspect(r###"<svg xmlns="http://www.w3.org/2000/svg" width="200"><rect width="200" height="100"/></svg>"###).unwrap();
    assert_eq!((width_only.width, width_only.height), (200, 100));
    for invalid in [
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="1000001" height="10"><rect width="10" height="10"/></svg>"###,
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="0" height="10"><rect width="10" height="10"/></svg>"###,
    ] {
        assert_eq!(inspect(invalid).unwrap_err().code, "svgInvalidSize");
    }
}

#[test]
fn invalid_input_and_over_limit_requests_return_structured_errors() {
    assert_eq!(render_code("<svg", 16, 16, "#000000").0, "svgInvalidData");
    assert_eq!(
        render_code(&svg(r###"<script>x</script>"###), 16, 16, "#000000").0,
        "svgScriptForbidden"
    );
    assert_eq!(
        render_code(
            &svg(r###"<image href="file:///etc/passwd" width="1" height="1"/>"###),
            16,
            16,
            "#000000"
        )
        .0,
        "svgExternalReference"
    );
    assert_eq!(
        render_code(&svg(r###"<rect width="10" height="10"/>"###), 16, 16, "bad").0,
        "svgInvalidColor"
    );
    assert_eq!(
        render_code(
            &svg(r###"<rect width="10" height="10"/>"###),
            5000,
            16,
            "#000000"
        )
        .0,
        "svgOutputTooLarge"
    );
    let (url, _sha) = encode_svg(&svg(r###"<rect width="10" height="10"/>"###));
    let wrong = "f".repeat(64);
    let error = inspect_svg(&url, &wrong).unwrap_err();
    assert_eq!(error.code, "svgHashMismatch");
    assert_eq!(
        render_svg(&url, &wrong, 16, 16, "#000000")
            .unwrap_err()
            .code,
        "svgHashMismatch"
    );
}

#[test]
fn paint_defaults_keep_authored_paints_and_missing_local_urls() {
    assert_eq!(
        center_color(r###"<rect width="100" height="100"/>"###, "#112233"),
        [0x11, 0x22, 0x33, 0xff]
    );
    assert_eq!(
        center_color(
            r###"<rect width="100" height="100" fill="notacolor"/>"###,
            "#112233"
        ),
        [0x11, 0x22, 0x33, 0xff]
    );
    assert_eq!(
        center_color(
            r###"<rect width="100" height="100" fill="#000"/>"###,
            "#ff0000"
        ),
        [0, 0, 0, 255]
    );
    for root in [
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100" fill="#000"><rect width="100" height="100"/></svg>"###,
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100" style="fill:#000"><rect width="100" height="100"/></svg>"###,
    ] {
        assert_eq!(
            pixel(&decode(&render(root, 32, 32, "#ff0000")), 16, 16),
            [0, 0, 0, 255]
        );
    }
    let stylesheet =
        r###"<style>.a { fill: #000 }</style><rect class="a" width="100" height="100"/>"###;
    assert_eq!(center_color(stylesheet, "#ff0000"), [0, 0, 0, 255]);
    assert_eq!(
        center_color(
            r###"<rect width="100" height="100" fill="currentColor"/>"###,
            "#112233"
        ),
        [0x11, 0x22, 0x33, 0xff]
    );
    assert_eq!(
        center_color(
            r###"<rect width="100" height="100" fill="currentColor" color="#00ff00"/>"###,
            "#ff0000"
        ),
        [0, 255, 0, 255]
    );
    let missing = center_color(
        r###"<rect width="100" height="100" fill="url(#missing)"/>"###,
        "#112233",
    );
    assert_eq!(missing[3], 0);
    let stroke_invalid = render(
        &svg(
            r###"<rect x="20" y="20" width="60" height="60" fill="none" stroke="notacolor" stroke-width="10"/>"###,
        ),
        50,
        50,
        "#112233",
    );
    let stroke_pixmap = decode(&stroke_invalid);
    assert_eq!(pixel(&stroke_pixmap, 25, 25), [0, 0, 0, 0]);
    assert_eq!(pixel(&stroke_pixmap, 10, 25), [0, 0, 0, 0]);
    let gradient = center_color(
        r###"<defs><linearGradient id="g"><stop offset="0" stop-color="#ff0000"/><stop offset="1" stop-color="#0000ff"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/>"###,
        "#00ff00",
    );
    assert_eq!(gradient[3], 255);
    assert!(gradient[0] > 40 && gradient[2] > 40 && gradient[1] < 180);
}

#[test]
fn text_uses_the_bundled_font_and_missing_glyphs_render_deterministically() {
    let text_svg = |content: &str, family: &str| {
        svg(&format!(
            r###"<text x="5" y="70" font-size="60" font-family="{family}" fill="#000">{content}</text>"###
        ))
    };
    let render_text = |content: &str, family: &str| {
        let png = render(&text_svg(content, family), 100, 100, "#000000");
        let pixmap = decode(&png);
        let opaque = pixmap
            .data()
            .chunks_exact(4)
            .filter(|pixel| pixel[3] > 0)
            .count();
        (png, opaque)
    };
    let (a_png, a_opaque) = render_text("A", "Liberation Sans");
    let (a_again, _) = render_text("A", "Liberation Sans");
    assert_eq!(a_png, a_again);
    assert!(
        a_opaque > 100,
        "A should paint glyph pixels, got {a_opaque}"
    );
    let (fallback_png, fallback_opaque) = render_text("A", "NoSuchFontAtAll");
    assert_eq!(fallback_png, a_png);
    assert_eq!(fallback_opaque, a_opaque);
    let (serif_png, _) = render_text("A", "serif");
    assert_eq!(serif_png, a_png);
    let (missing_png, missing_opaque) = render_text("中", "Liberation Sans");
    let (missing_again, _) = render_text("中", "Liberation Sans");
    assert!(
        missing_opaque > 50,
        "missing glyph should draw .notdef, got {missing_opaque}"
    );
    assert_eq!(missing_png, missing_again);
    assert_ne!(missing_png, a_png);
}

#[test]
fn embedded_png_and_jpeg_data_urls_render_inside_policy() {
    let mut image = Pixmap::new(2, 2).unwrap();
    image.fill(resvg::tiny_skia::Color::from_rgba8(255, 0, 0, 255));
    let png_bytes = image.encode_png().unwrap();
    let png_url = format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(png_bytes)
    );
    let png_svg = svg(&format!(
        r###"<image x="50" y="50" width="50" height="50" href="{png_url}"/>"###
    ));
    let png = render(&png_svg, 64, 64, "#000000");
    let pixmap = decode(&png);
    assert_eq!(pixel(&pixmap, 10, 10), [0, 0, 0, 0]);
    assert_eq!(pixel(&pixmap, 50, 50), [255, 0, 0, 255]);

    // A synthetic 1x1 baseline JPEG data URL.
    let jpeg_b64 = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==";
    let jpeg_svg = svg(&format!(
        r###"<image width="100" height="100" href="data:image/jpeg;base64,{jpeg_b64}"/>"###
    ));
    let (url, sha) = encode_svg(&jpeg_svg);
    let jpeg_png = render_svg(&url, &sha, 16, 16, "#000000").expect("valid embedded JPEG");
    let jpeg_pixmap = decode(&jpeg_png);
    assert!(jpeg_pixmap.data().chunks_exact(4).any(|pixel| pixel[3] > 0));

    let malformed = render_code(
        &svg(r###"<image width="10" height="10" href="data:image/png;base64,***"/>"###),
        16,
        16,
        "#000000",
    );
    assert_eq!(
        (malformed.0.as_str(), malformed.1.as_str()),
        ("svgImageRejected", "imageData")
    );
    let huge_header = {
        let mut bytes = vec![137, 80, 78, 71, 13, 10, 26, 10];
        bytes.extend_from_slice(&[0, 0, 0, 13]);
        bytes.extend_from_slice(b"IHDR");
        bytes.extend_from_slice(&5000u32.to_be_bytes());
        bytes.extend_from_slice(&5000u32.to_be_bytes());
        bytes.extend_from_slice(&[8, 6, 0, 0, 0, 0, 0, 0, 0]);
        bytes.extend_from_slice(&[0; 12]);
        format!(
            "data:image/png;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(bytes)
        )
    };
    let oversized = render_code(
        &svg(&format!(
            r###"<image width="10" height="10" href="{huge_header}"/>"###
        )),
        16,
        16,
        "#000000",
    );
    assert_eq!(oversized.0, "svgImageRejected");
}

#[test]
fn deterministic_output_panics_are_contained_and_fuzzed_inputs_do_not_panic() {
    let sample = r###"<svg xmlns="http://www.w3.org/2000/svg" width="60" height="40"><defs><pattern id="p" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#f00"/></pattern></defs><rect width="60" height="40" fill="url(#p)"/><circle cx="30" cy="20" r="10" fill="#00f"/></svg>"###;
    let first = render(sample, 128, 128, "#336699");
    let second = render(sample, 128, 128, "#336699");
    assert_eq!(first, second);

    let panic_result: SvgResult<()> = guard_panics(|| panic!("contained"));
    assert_eq!(panic_result.unwrap_err().code, "svgRenderFailed");
    assert!(!render(sample, 64, 64, "#336699").is_empty());

    let mut seed = 0xdecafbadu32;
    for case in 0..24u32 {
        let mut bytes = sample.as_bytes().to_vec();
        for _ in 0..1 + case % 4 {
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            let index = seed as usize % bytes.len();
            match case % 3 {
                0 => bytes[index] = (seed >> 16) as u8,
                1 => bytes[index] ^= (seed >> 24) as u8,
                _ => bytes.truncate(index),
            }
        }
        let (mutated_url, mutated_sha) = encode(&bytes);
        let _ = inspect_svg(&mutated_url, &mutated_sha);
        let _ = render_svg(&mutated_url, &mutated_sha, 32, 32, "#336699");
    }
}

#[test]
fn bundled_fonts_match_the_pinned_hashes_and_licence() {
    let hash = |bytes: &[u8]| {
        let digest = Sha256::digest(bytes);
        let mut hex = String::with_capacity(64);
        for byte in digest {
            hex.push_str(&format!("{byte:02x}"));
        }
        hex
    };
    for (bytes, expected) in [
        (
            LIBERATION_REGULAR,
            "76d04c18ea243f426b7de1f3ad208e927008f961dc5945e5aad352d0dfde8ee8",
        ),
        (
            LIBERATION_BOLD,
            "788abee4c806d660e8aee46689dd8540cd4bb98da03dcc9d171ce3efd99a9173",
        ),
        (
            LIBERATION_ITALIC,
            "e5bae5c4cde31f22142753855f4f8fb86da6ff39955ed3c0a11248b0d16948b0",
        ),
        (
            LIBERATION_BOLD_ITALIC,
            "698da70fc191cc5f33ad4d6d3fe830fe4624b898ea2e3169955928b7c491f1ee",
        ),
    ] {
        assert_eq!(hash(bytes), expected);
    }
    let license = include_bytes!("../assets/fonts/LICENSE");
    assert_eq!(license.len(), 4_414);
    assert_eq!(
        hash(license),
        "93fed46019c38bbe566b479d22148e2e8a1e85ada614accb0211c37b2c61c19b"
    );
}
