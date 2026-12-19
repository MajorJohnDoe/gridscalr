use super::*;
use base64::Engine;

fn encode(bytes: &[u8]) -> (String, String) {
    let url = format!(
        "{RAW_SVG_DATA_URL_PREFIX}{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    );
    let digest = Sha256::digest(bytes);
    let mut sha = String::with_capacity(64);
    for byte in digest {
        sha.push_str(&format!("{byte:02x}"));
    }
    (url, sha)
}

fn validate_bytes(bytes: &[u8]) -> SvgResult<String> {
    let (url, sha) = encode(bytes);
    validate_data_url(&url, &sha)
}

fn validate_svg(svg: &str) -> SvgResult<String> {
    validate_bytes(svg.as_bytes())
}

fn error(svg: &str) -> (String, String) {
    match validate_svg(svg) {
        Ok(_) => ("ok".to_string(), String::new()),
        Err(err) => (err.code.to_string(), err.detail),
    }
}

fn svg(body: &str) -> String {
    format!(r###"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">{body}</svg>"###)
}

fn png_data() -> String {
    format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(b"not-a-real-png-but-base64")
    )
}

#[test]
fn accepts_the_data_url_channel_and_rejects_bad_inputs() {
    assert!(validate_svg(&svg(r###"<rect width="100" height="100"/>"###)).is_ok());
    let (url, sha) = encode(b"<svg xmlns='http://www.w3.org/2000/svg'/>");
    let wrong = "0".repeat(64);
    assert_eq!(
        validate_data_url(&url, &wrong).unwrap_err().code,
        "svgHashMismatch"
    );
    assert_eq!(
        validate_data_url(&url, &sha.to_uppercase())
            .unwrap_err()
            .code,
        "svgHashMismatch"
    );
    assert_eq!(
        validate_data_url("data:image/png;base64,PHN2Zy8+", &sha)
            .unwrap_err()
            .code,
        "svgInvalidData"
    );
    assert_eq!(
        validate_data_url("data:image/svg+xml;base64,***", &sha)
            .unwrap_err()
            .code,
        "svgInvalidData"
    );
    let (empty_url, empty_sha) = encode(b"");
    assert_eq!(
        validate_data_url(&empty_url, &empty_sha).unwrap_err().code,
        "svgInvalidData"
    );
    assert_eq!(
        validate_bytes(&[0x1f, 0x8b, 0x08]).unwrap_err().code,
        "svgInvalidData"
    );
    assert_eq!(
        validate_bytes(&[0xff, 0xfe, 0xfd]).unwrap_err().code,
        "svgInvalidData"
    );
    let huge_url = "A".repeat(RAW_SVG_DATA_URL_MAX_CHARS + 1);
    assert_eq!(
        validate_data_url(&huge_url, &wrong).unwrap_err().code,
        "svgTooLarge"
    );
    let raw_too_large = vec![b' '; RAW_SVG_MAX_BYTES + 1];
    assert_eq!(
        validate_bytes(&raw_too_large).unwrap_err().code,
        "svgTooLarge"
    );
}

#[test]
fn prolog_accepts_only_the_standard_svg_11_doctype_without_entities() {
    let standard = "<?xml version=\"1.0\"?><!DOCTYPE svg PUBLIC \"-//W3C//DTD SVG 1.1//EN\" \"http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd\"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\"/>";
    assert!(validate_svg(standard).is_ok());
    let bom_comment = "\u{feff}<?xml version='1.0'?><!-- lead --><!-- before --><!DOCTYPE svg PUBLIC '-//W3C//DTD SVG 1.1//EN' 'http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd'><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\"/>";
    assert!(validate_svg(bom_comment).is_ok());
    let wrong = standard.replace("-//W3C//DTD SVG 1.1//EN", "-//W3C//DTD SVG 2.0//EN");
    assert_eq!(error(&wrong).0, "svgDoctypeForbidden");
    let internal = standard.replace("svg11.dtd\">", "svg11.dtd\" [<!ENTITY x \"y\">]>");
    assert_eq!(error(&internal).0, "svgEntityForbidden");
    let empty_subset = standard.replace("svg11.dtd\">", "svg11.dtd\" []>");
    assert_eq!(error(&empty_subset).0, "svgEntityForbidden");
    let entity_in_comment = format!(
        "<!-- <!ENTITY x \"y\"> -->{}",
        &standard[standard.find("<svg").unwrap()..]
    );
    assert_eq!(error(&entity_in_comment).0, "svgEntityForbidden");
    let pi = "<?xml-stylesheet href=\"https://example.com/x.css\"?><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\"/>";
    assert_eq!(error(pi).0, "svgInvalidData");
}

#[test]
fn xml_root_depth_and_node_caps() {
    assert_eq!(
        error("<svg xmlns=\"http://www.w3.org/2000/svg\"><g></svg>").0,
        "svgInvalidData"
    );
    assert_eq!(error("<html/>").0, "svgInvalidData");
    assert_eq!(
        error("<svg xmlns=\"http://example.com/ns\" width=\"10\" height=\"10\"/>").0,
        "svgInvalidData"
    );
    let deep = format!(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">{}<rect/>{}</svg>"###,
        "<g>".repeat(65),
        "</g>".repeat(65)
    );
    assert_eq!(error(&deep).0, "svgDepthLimit");
    let ok_depth = format!(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">{}<rect/>{}</svg>"###,
        "<g>".repeat(63),
        "</g>".repeat(63)
    );
    assert!(validate_svg(&ok_depth).is_ok());
    let many = format!(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">{}</svg>"###,
        "<rect/>".repeat(50_001)
    );
    assert_eq!(error(&many).0, "svgNodeLimit");
}

#[test]
fn rejects_scripts_foreign_objects_and_external_references() {
    assert_eq!(
        error(&svg("<script>alert(1)</script>")).0,
        "svgScriptForbidden"
    );
    assert_eq!(
        error(&svg(r###"<rect onclick="x" width="1" height="1"/>"###)).0,
        "svgScriptForbidden"
    );
    assert_eq!(
        error(&svg("<foreignObject></foreignObject>")).0,
        "svgForeignObjectForbidden"
    );
    assert!(validate_svg(&svg(
        r###"<a href="https://example.com/"><rect width="10" height="10"/></a>"###
    ))
    .is_ok());
    for bad in [
        r###"<use href="https://example.com/a.svg#x"/>"###,
        r###"<use href="other.svg#x"/>"###,
        r###"<use href="file:///tmp/a.svg#x"/>"###,
        r###"<use href="#"/>"###,
        r###"<use href=" #x"/>"###,
        r###"<linearGradient id="g" href="https://example.com/g.svg#x"/>"###,
        r###"<pattern id="p" href="p.svg#x"/>"###,
        r###"<mask id="m" href="file:///tmp/m.svg#x"/>"###,
    ] {
        assert_eq!(error(&svg(bad)).0, "svgExternalReference", "{bad}");
    }
    for bad in [
        r###"<rect style="fill:url(https://example.com/x.svg#p)" width="10" height="10"/>"###,
        r###"<rect fill="url(file:///tmp/x.svg#p)" width="10" height="10"/>"###,
        r###"<rect filter="URL( #x )" width="10" height="10"/>"###,
        r###"<style>@import url("https://example.com/x.css");</style>"###,
        r###"<style>.a { fill: u\72l(https://example.com/x); }</style>"###,
        r###"<rect style="fill:url(&quot;https://example.com/x&quot;)" width="10" height="10"/>"###,
    ] {
        assert_eq!(error(&svg(bad)).0, "svgExternalReference", "{bad}");
    }
    assert!(validate_svg(&svg(
        r###"<defs><linearGradient id="g"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/>"###
    ))
    .is_ok());
    assert!(validate_svg(&svg(
        r###"<style><![CDATA[.a { fill: url(#g); }]]></style><defs><linearGradient id="g"/></defs><rect class="a" width="10" height="10"/>"###
    ))
    .is_ok());
}

#[test]
fn embedded_image_policy_and_contexts() {
    let image = png_data();
    assert!(validate_svg(&svg(&format!(
        r###"<image width="10" height="10" href="{image}"/>"###
    )))
    .is_ok());
    assert_eq!(
        error(&svg(
            r###"<image width="10" height="10" href="https://example.com/a.png"/>"###
        ))
        .0,
        "svgExternalReference"
    );
    assert_eq!(
        error(&svg(r###"<image width="10" height="10" href="#shape"/>"###)).0,
        "svgExternalReference"
    );
    for bad in [
        "data:image/svg+xml;base64,PHN2Zy8+",
        "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
        "data:image/webp;base64,UklGRg==",
        "data:text/plain;base64,aGVsbG8=",
    ] {
        assert_eq!(
            error(&svg(&format!(
                r###"<image width="10" height="10" href="{bad}"/>"###
            )))
            .0,
            "svgImageRejected",
            "{bad}"
        );
    }
    assert_eq!(
        error(&svg(
            r###"<image width="10" height="10" href="data:image/png;base64,***"/>"###
        ))
        .0,
        "svgImageRejected"
    );
    for context in [
        "defs", "symbol", "mask", "clipPath", "pattern", "marker", "filter",
    ] {
        let content = if context == "filter" {
            format!(r###"<filter id="f"><image width="10" height="10" href="{image}"/></filter>"###)
        } else if context == "pattern" {
            format!(
                r###"<pattern id="p" width="10" height="10"><image width="10" height="10" href="{image}"/></pattern>"###
            )
        } else if context == "clipPath" {
            format!(
                r###"<clipPath id="c"><image width="10" height="10" href="{image}"/></clipPath>"###
            )
        } else {
            format!(
                r###"<{context} id="x"><image width="10" height="10" href="{image}"/></{context}>"###
            )
        };
        let (code, detail) = error(&svg(&content));
        assert_eq!(code, "svgImageRejected", "{context}");
        assert_eq!(detail, "imageContext", "{context}");
    }
    let (code, detail) = error(&svg(&format!(
        r###"<g id="i"><image width="10" height="10" href="{image}"/></g><use href="#i"/>"###
    )));
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgImageRejected", "imageUse")
    );
    let nine = format!(
        "{}{}",
        r###"<image width="1" height="1" href="data:image/png;base64,AAAA"/>"###.repeat(9),
        ""
    );
    let (code, detail) = error(&svg(&nine));
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgImageRejected", "imageNodes")
    );
    let (code, detail) = error(&svg(
        r###"<defs><filter id="f"><feImage href="file:///tmp/x"/></filter></defs>"###,
    ));
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgImageRejected", "feImage")
    );
    let dual = format!(
        r###"<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="10" height="10">{}<image width="1" height="1" href="{image}" xlink:href="{image}"/></svg>"###,
        r###"<image width="1" height="1" href="data:image/png;base64,AAAA"/>"###.repeat(7)
    );
    assert!(
        validate_svg(&dual).is_ok(),
        "dual href counts once per image element"
    );
}

#[test]
fn filter_primitive_and_pattern_definition_caps() {
    let turbulence = r###"<defs><filter id="f"><feTurbulence baseFrequency="0.1" numOctaves="99"/></filter></defs>"###;
    let (code, detail) = error(&svg(turbulence));
    assert_eq!(
        (code.as_str(), detail.as_str()),
        ("svgComplexityLimit", "feTurbulence")
    );
    let many = format!(
        r###"<defs><filter id="f">{}</filter></defs>"###,
        "<feGaussianBlur stdDeviation=\"1\"/>".repeat(9)
    );
    assert_eq!(error(&svg(&many)).0, "svgComplexityLimit");
    let eight = format!(
        r###"<defs><filter id="f">{}</filter></defs>"###,
        "<feGaussianBlur stdDeviation=\"1\"/>".repeat(8)
    );
    assert!(validate_svg(&svg(&eight)).is_ok());
    for order in ["4 2", "2 4", "3", "3 3 3", "a b", "0 3"] {
        let convolve = format!(
            r###"<defs><filter id="f"><feConvolveMatrix order="{order}" kernelMatrix="1"/></filter></defs>"###
        );
        let (code, detail) = error(&svg(&convolve));
        assert_eq!(
            (code.as_str(), detail.as_str()),
            ("svgComplexityLimit", "feConvolveMatrix"),
            "{order}"
        );
    }
    for order in ["\"3 3\"", "\"1 2\"", "missing"] {
        let attr = if order == "missing" {
            String::new()
        } else {
            format!("order={order}")
        };
        let convolve = format!(
            r###"<defs><filter id="f"><feConvolveMatrix {attr} kernelMatrix="1"/></filter></defs>"###
        );
        assert!(validate_svg(&svg(&convolve)).is_ok(), "{order}");
    }
    for bad in [
        r###"<defs><pattern id="p" width="10" height="10"><filter id="f"/></pattern></defs>"###,
        r###"<defs><pattern id="p" width="10" height="10"><mask id="m"/></pattern></defs>"###,
        r###"<defs><pattern id="p" width="10" height="10"><pattern id="q" width="1" height="1"/></pattern></defs>"###,
    ] {
        let (code, detail) = error(&svg(bad));
        assert_eq!(
            (code.as_str(), detail.as_str()),
            ("svgComplexityLimit", "pattern"),
            "{bad}"
        );
    }
    assert!(validate_svg(&svg(
        r###"<defs><pattern id="p" width="10" height="10"><rect width="2" height="2" fill="#f00"/><linearGradient id="g"/><clipPath id="c"><circle r="2"/></clipPath></pattern></defs><rect width="100" height="100" fill="url(#p)"/>"###
    ))
    .is_ok());
}

#[test]
fn mutated_inputs_never_panic() {
    let base = br###"<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient></defs><rect width="80" height="60" fill="url(#g)"/><text x="5" y="20" font-size="12">Hi</text></svg>"###;
    let mut seed = 0x5eed_1234u32;
    for case in 0..40u32 {
        let mut bytes = base.to_vec();
        for _ in 0..(1 + case % 5) {
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            let index = (seed as usize) % bytes.len();
            let byte = (seed >> 16) as u8;
            match case % 4 {
                0 => bytes[index] = byte,
                1 => bytes.insert(index, byte),
                2 => {
                    bytes.remove(index);
                }
                _ => bytes[index] ^= byte,
            }
        }
        let _ = validate_bytes(&bytes);
    }
}
