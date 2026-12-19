use super::*;
use crate::svg_raw_guard::{SVG_NAMESPACE, XLINK_NAMESPACE, XML_NAMESPACE};
use base64::Engine;
use resvg::tiny_skia::Pixmap;
use resvg::usvg::roxmltree::Document;
use sha2::{Digest, Sha256};

const ROOT_NS: &str = r###"xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="http://www.w3.org/2000/svg" xmlns:xml="http://www.w3.org/XML/1998/namespace" xmlns:foo="http://example.com/other" width="100" height="100" viewBox="0 0 100 100""###;

fn root(attrs: &str, body: &str) -> String {
    format!(r###"<svg {ROOT_NS} {attrs}>{body}</svg>"###)
}

fn rewrite(svg: &str, color: &str) -> String {
    rewrite_paint(svg, color).expect("paint rewrite")
}

fn values(xml: &str, element: &str, local: &str, ns: Option<&str>) -> Vec<String> {
    let doc = Document::parse(xml).expect("rewritten XML");
    doc.descendants()
        .filter(|node| node.is_element() && node.tag_name().name() == element)
        .flat_map(|node| {
            node.attributes()
                .filter(|attr| attr.name() == local && attr.namespace() == ns)
                .map(|attr| attr.value().to_owned())
                .collect::<Vec<_>>()
        })
        .collect()
}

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

fn center(svg: &str, color: &str) -> [u8; 4] {
    let (url, sha) = encode(svg.as_bytes());
    let png = crate::svg_raster::render_svg(&url, &sha, 32, 32, color).expect("render");
    let pixmap = Pixmap::decode_png(&png).expect("valid PNG");
    let index = ((16 * pixmap.width() + 16) * 4) as usize;
    let data = pixmap.data();
    [
        data[index],
        data[index + 1],
        data[index + 2],
        data[index + 3],
    ]
}

const DEFAULT: [u8; 4] = [0x11, 0x22, 0x33, 0xff];
const GREEN: [u8; 4] = [0, 255, 0, 255];
const BLACK: [u8; 4] = [0, 0, 0, 255];

#[test]
fn rewrites_invalid_namespaced_presentation_and_style_attributes() {
    let out = rewrite(
        &root(
            "",
            r###"<rect width="10" height="10" xlink:fill="notacolor" xml:color="bad" svg:fill="nope" xlink:style="fill:notacolor;color:bad" xml:style="fill:bad" foo:style="fill:bad"/><stop xlink:stop-color="bad"/><feFlood xml:flood-color="bad"/><feDiffuseLighting xlink:style="lighting-color:bad"/>"###,
        ),
        "#112233",
    );
    assert_eq!(
        values(&out, "rect", "fill", Some(XLINK_NAMESPACE)),
        vec!["#112233".to_string()]
    );
    assert_eq!(
        values(&out, "rect", "color", Some(XML_NAMESPACE)),
        vec!["#112233".to_string()]
    );
    assert_eq!(
        values(&out, "rect", "fill", Some(SVG_NAMESPACE)),
        vec!["#112233".to_string()]
    );
    assert_eq!(
        values(&out, "rect", "style", Some(XLINK_NAMESPACE)),
        vec!["fill:#112233;color:#112233".to_string()]
    );
    assert_eq!(
        values(&out, "rect", "style", Some(XML_NAMESPACE)),
        vec!["fill:#112233".to_string()]
    );
    assert_eq!(
        values(&out, "rect", "style", Some("http://example.com/other")),
        vec!["fill:#112233".to_string()]
    );
    assert_eq!(
        values(&out, "stop", "stop-color", Some(XLINK_NAMESPACE)),
        vec!["#112233".to_string()]
    );
    assert_eq!(
        values(&out, "feFlood", "flood-color", Some(XML_NAMESPACE)),
        vec!["#112233".to_string()]
    );
    assert_eq!(
        values(&out, "feDiffuseLighting", "style", Some(XLINK_NAMESPACE)),
        vec!["lighting-color:#112233".to_string()]
    );
}

#[test]
fn preserves_valid_namespaced_paints_and_style_declarations() {
    let out = rewrite(
        &root(
            "",
            r###"<rect width="10" height="10" xlink:fill="#00ff00" xml:fill="#00ff00" svg:fill="currentColor" xlink:color="#00ff00" xlink:style="fill:inherit;color:currentColor"/><stop xlink:stop-color="currentColor"/>"###,
        ),
        "#112233",
    );
    assert_eq!(
        values(&out, "rect", "fill", Some(XLINK_NAMESPACE)),
        vec!["#00ff00".to_string()]
    );
    assert_eq!(
        values(&out, "rect", "fill", Some(XML_NAMESPACE)),
        vec!["#00ff00".to_string()]
    );
    assert_eq!(
        values(&out, "rect", "fill", Some(SVG_NAMESPACE)),
        vec!["currentColor".to_string()]
    );
    assert_eq!(
        values(&out, "rect", "color", Some(XLINK_NAMESPACE)),
        vec!["#00ff00".to_string()]
    );
    assert_eq!(
        values(&out, "rect", "style", Some(XLINK_NAMESPACE)),
        vec!["fill:inherit;color:currentColor".to_string()]
    );
    assert_eq!(
        values(&out, "stop", "stop-color", Some(XLINK_NAMESPACE)),
        vec!["currentColor".to_string()]
    );
}

#[test]
fn namespaced_root_paints_shadow_injected_defaults_and_render_authored() {
    for (attrs, expected) in [
        (r###"xlink:fill="#000""###, BLACK),
        (r###"xml:fill="#000""###, BLACK),
        (r###"svg:fill="#000""###, BLACK),
    ] {
        let xml = root(attrs, r###"<rect width="100" height="100"/>"###);
        let out = rewrite(&xml, "#ff0000");
        assert!(
            values(&out, "svg", "fill", None).is_empty(),
            "unprefixed root fill must not be injected for {attrs}"
        );
        assert_eq!(center(&out, "#ff0000"), expected, "{attrs}");
    }
    let color = root(
        r###"xml:color="#00ff00""###,
        r###"<rect width="100" height="100" fill="currentColor"/>"###,
    );
    let out = rewrite(&color, "#ff0000");
    assert!(
        values(&out, "svg", "color", None).is_empty(),
        "unprefixed root color must not be injected"
    );
    assert_eq!(center(&out, "#ff0000"), GREEN);
    let invalid_root = root(
        r###"xlink:fill="notacolor""###,
        r###"<rect width="100" height="100"/>"###,
    );
    let out = rewrite(&invalid_root, "#112233");
    assert!(values(&out, "svg", "fill", None).is_empty());
    assert_eq!(
        values(&out, "svg", "fill", Some(XLINK_NAMESPACE)),
        vec!["#112233".to_string()]
    );
    assert_eq!(center(&out, "#112233"), DEFAULT);
}

#[test]
fn namespaced_invalid_paints_render_default_instead_of_black() {
    for (attrs, ns) in [
        (r###"xlink:fill="notacolor""###, Some(XLINK_NAMESPACE)),
        (r###"xml:fill="notacolor""###, Some(XML_NAMESPACE)),
        (r###"svg:fill="notacolor""###, Some(SVG_NAMESPACE)),
        (r###"xlink:style="fill:notacolor""###, None),
        (r###"foo:style="fill:notacolor""###, None),
    ] {
        let xml = root(
            "",
            &format!(r###"<rect width="100" height="100" {attrs}/>"###),
        );
        let out = rewrite(&xml, "#112233");
        if let Some(ns) = ns {
            assert_eq!(
                values(&out, "rect", "fill", Some(ns)),
                vec!["#112233".to_string()],
                "{attrs}"
            );
        }
        assert_eq!(center(&out, "#112233"), DEFAULT, "{attrs}");
    }
}

#[test]
fn namespaced_valid_paints_render_as_authored() {
    for body in [
        r###"<rect width="100" height="100" xlink:fill="#00ff00"/>"###,
        r###"<rect width="100" height="100" xml:fill="#00ff00"/>"###,
        r###"<rect width="100" height="100" svg:fill="#00ff00"/>"###,
        r###"<rect width="100" height="100" xlink:style="fill:#00ff00"/>"###,
        r###"<g xlink:color="#00ff00"><rect width="100" height="100" fill="currentColor"/></g>"###,
        r###"<rect width="100" height="100" xlink:fill="currentColor" xlink:color="#00ff00"/>"###,
    ] {
        assert_eq!(center(&root("", body), "#ff0000"), GREEN, "{body}");
    }
}
