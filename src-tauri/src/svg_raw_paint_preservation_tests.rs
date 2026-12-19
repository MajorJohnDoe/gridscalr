use super::*;
use base64::Engine;
use resvg::tiny_skia::Pixmap;
use resvg::usvg::roxmltree::Document;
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

fn rewrite(svg: &str, color: &str) -> String {
    rewrite_paint(svg, color).expect("paint rewrite")
}

fn svg(body: &str) -> String {
    format!(
        r###"<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="100" height="100" viewBox="0 0 100 100">{body}</svg>"###
    )
}

fn attr_values(xml: &str, element: &str, name: &str) -> Vec<String> {
    let doc = Document::parse(xml).expect("rewritten XML");
    doc.descendants()
        .filter(|node| node.is_element() && node.tag_name().name() == element)
        .filter_map(|node| node.attribute(name).map(str::to_owned))
        .collect()
}

fn render(svg: &str, color: &str) -> Pixmap {
    let (url, sha) = encode(svg.as_bytes());
    let png = crate::svg_raster::render_svg(&url, &sha, 32, 32, color).expect("render");
    Pixmap::decode_png(&png).expect("valid PNG")
}

fn center(svg: &str, color: &str) -> [u8; 4] {
    let pixmap = render(svg, color);
    let index = ((16 * pixmap.width() + 16) * 4) as usize;
    let data = pixmap.data();
    [
        data[index],
        data[index + 1],
        data[index + 2],
        data[index + 3],
    ]
}

const GREEN: [u8; 4] = [0, 255, 0, 255];

fn flood_filter(extra: &str) -> String {
    format!(
        r###"<filter id="f"><feFlood {extra} x="0" y="0" width="100" height="100"/></filter><rect width="100" height="100" filter="url(#f)"/>"###
    )
}

fn lighting_filter(attrs: &str) -> String {
    format!(
        r###"<filter id="f"><feDiffuseLighting {attrs} surfaceScale="1" diffuseConstant="1"><feDistantLight azimuth="45" elevation="45"/></feDiffuseLighting></filter><rect width="100" height="100" filter="url(#f)"/>"###
    )
}

#[test]
fn preserves_current_color_and_inherit_in_attributes_and_css() {
    let out = rewrite(
        &svg(
            r###"<g color="currentColor" fill="inherit"><rect width="10" height="10" color="currentColor" style="color:inherit;fill:inherit"/><rect width="10" height="10" color="inherit" fill="currentColor"/><stop offset="0" stop-color="currentColor"/><stop offset="1" stop-color="inherit"/><feFlood flood-color="currentColor"/><feDropShadow flood-color="inherit"/><feDiffuseLighting lighting-color="currentColor"/><feSpecularLighting lighting-color="inherit" color="#00ff00"/></g><style>.a { color: currentColor; fill: inherit; color: inherit; stop-color: currentColor; stop-color: inherit; flood-color: currentColor; flood-color: inherit; lighting-color: currentColor; lighting-color: inherit; fill: currentColor }</style>"###,
        ),
        "#112233",
    );
    for expected in [
        r###"color="currentColor""###,
        r###"fill="inherit""###,
        r###"color="inherit""###,
        r###"fill="currentColor""###,
        r###"style="color:inherit;fill:inherit""###,
        r###"stop-color="currentColor""###,
        r###"stop-color="inherit""###,
        r###"flood-color="currentColor""###,
        r###"flood-color="inherit""###,
        r###"lighting-color="currentColor""###,
        r###".a { color: currentColor; fill: inherit; color: inherit; stop-color: currentColor; stop-color: inherit; flood-color: currentColor; flood-color: inherit; lighting-color: currentColor; lighting-color: #112233; fill: currentColor }"###,
    ] {
        assert!(out.contains(expected), "missing {expected} in {out}");
    }
    assert_eq!(
        attr_values(&out, "feSpecularLighting", "lighting-color"),
        vec!["#112233".to_string()]
    );
}

#[test]
fn rewrites_invalid_colour_values_while_keeping_valid_keywords() {
    let out = rewrite(
        &svg(
            r###"<g color="currentcolor" fill="bad"><rect width="10" height="10" color="notacolor" stop-color="bad" flood-color="bad" lighting-color="inherit"/><style>.b { color: currentcolor; fill: bad; stop-color: bad; flood-color: bad; lighting-color: inherit; color: currentColor; fill: inherit; stop-color: inherit; flood-color: inherit }</style></g>"###,
        ),
        "#445566",
    );
    for expected in [
        r###"color="#445566""###,
        r###"fill="#445566""###,
        r###".b { color: #445566; fill: #445566; stop-color: #445566; flood-color: #445566; lighting-color: #445566; color: currentColor; fill: inherit; stop-color: inherit; flood-color: inherit }"###,
    ] {
        assert!(out.contains(expected), "missing {expected} in {out}");
    }
    assert!(!out.contains("notacolor"));
    assert!(!out.contains("currentcolor"));
    assert!(!out.contains("lighting-color: inherit"));
}

#[test]
fn renders_current_color_and_inherit_attributes_as_authored() {
    for body in [
        r###"<g color="#00ff00"><rect width="100" height="100" color="currentColor" fill="currentColor"/></g>"###,
        r###"<g color="#00ff00" fill="#00ff00"><rect width="100" height="100" color="inherit" fill="inherit"/></g>"###,
    ] {
        assert_eq!(center(&svg(body), "#ff0000"), GREEN, "{body}");
    }
    let stop = r###"<defs><linearGradient id="g"><stop offset="0" color="#00ff00" stop-color="currentColor"/><stop offset="1" color="#00ff00" stop-color="currentColor"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/>"###;
    assert_eq!(center(&svg(stop), "#ff0000"), GREEN);
    let flood = flood_filter(r###"color="#00ff00" flood-color="currentColor""###);
    assert_eq!(center(&svg(&flood), "#ff0000"), GREEN);
    let light = lighting_filter(r###"color="#00ff00" lighting-color="currentColor""###);
    let pixel = center(&svg(&light), "#ff0000");
    assert!(
        pixel[3] > 0 && pixel[1] > 0 && pixel[0] == 0 && pixel[2] == 0,
        "{pixel:?}"
    );
}

#[test]
fn renders_current_color_and_inherit_css_declarations_as_authored() {
    for body in [
        r###"<style>.c { color: currentColor; fill: currentColor }</style><g color="#00ff00"><rect class="c" width="100" height="100"/></g>"###,
        r###"<style>.c { color: inherit; fill: inherit }</style><g color="#00ff00" fill="#00ff00"><rect class="c" width="100" height="100"/></g>"###,
    ] {
        assert_eq!(center(&svg(body), "#ff0000"), GREEN, "{body}");
    }
    let stop = r###"<style>.s { color: #00ff00; stop-color: currentColor }</style><defs><linearGradient id="g"><stop class="s" offset="0"/><stop class="s" offset="1"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/>"###;
    assert_eq!(center(&svg(stop), "#ff0000"), GREEN);
    let flood = r###"<style>.f { color: #00ff00; flood-color: currentColor }</style><filter id="f"><feFlood class="f" x="0" y="0" width="100" height="100"/></filter><rect width="100" height="100" filter="url(#f)"/>"###;
    assert_eq!(center(&svg(flood), "#ff0000"), GREEN);
    let light = format!(
        "<style>.l {{ color: #00ff00; lighting-color: currentColor }}</style>{}",
        lighting_filter(r###"class="l""###)
    );
    let pixel = center(&svg(&light), "#ff0000");
    assert!(
        pixel[3] > 0 && pixel[1] > 0 && pixel[0] == 0 && pixel[2] == 0,
        "{pixel:?}"
    );
}
