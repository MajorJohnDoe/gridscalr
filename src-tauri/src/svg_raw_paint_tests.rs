use super::*;
use resvg::usvg::roxmltree::Document;

fn rewrite(svg: &str, color: &str) -> String {
    rewrite_paint(svg, color).expect("paint rewrite")
}

fn root_attr(xml: &str, name: &str) -> Option<String> {
    let doc = Document::parse(xml).expect("rewritten XML");
    doc.root_element().attribute(name).map(str::to_owned)
}

fn root_attr_count(xml: &str, name: &str) -> usize {
    let doc = Document::parse(xml).expect("rewritten XML");
    doc.root_element()
        .attributes()
        .filter(|attr| attr.name() == name)
        .count()
}

fn element_attr(xml: &str, element: &str, name: &str) -> Option<String> {
    let doc = Document::parse(xml).expect("rewritten XML");
    doc.descendants()
        .find(|node| node.is_element() && node.tag_name().name() == element)
        .and_then(|node| node.attribute(name))
        .map(str::to_owned)
}

fn svg(body: &str) -> String {
    format!(r###"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">{body}</svg>"###)
}

#[test]
fn default_color_must_be_an_exact_hex_colour() {
    assert_eq!(validate_default_color("#AbCdEf").unwrap(), "#abcdef");
    for bad in [
        "red", "#fff", "#12345", "#gggggg", "#1234567", "", " #112233",
    ] {
        let error = validate_default_color(bad).unwrap_err();
        assert_eq!(error.code, "svgInvalidColor", "{bad}");
    }
    let error = rewrite_paint(&svg(""), "not-a-colour").unwrap_err();
    assert_eq!(error.code, "svgInvalidColor");
}

#[test]
fn inserts_missing_defaults_and_preserves_explicit_root_paints() {
    let out = rewrite(&svg(r###"<rect width="100" height="100"/>"###), "#A1B2C3");
    assert_eq!(root_attr(&out, "fill").as_deref(), Some("#a1b2c3"));
    assert_eq!(root_attr(&out, "color").as_deref(), Some("#a1b2c3"));
    assert_eq!(root_attr_count(&out, "fill"), 1);
    assert_eq!(root_attr_count(&out, "color"), 1);

    let explicit = rewrite(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" fill="#000" color="#111111"><rect width="10" height="10"/></svg>"###,
        "#ff0000",
    );
    assert_eq!(root_attr(&explicit, "fill").as_deref(), Some("#000"));
    assert_eq!(root_attr(&explicit, "color").as_deref(), Some("#111111"));
    assert_eq!(root_attr_count(&explicit, "fill"), 1);
    assert_eq!(root_attr_count(&explicit, "color"), 1);

    let invalid_root = rewrite(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" fill="bad"><rect width="10" height="10"/></svg>"###,
        "#112233",
    );
    assert_eq!(root_attr(&invalid_root, "fill").as_deref(), Some("#112233"));
    assert_eq!(root_attr_count(&invalid_root, "fill"), 1);

    let styled = rewrite(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" style="fill:#000"><rect width="10" height="10"/></svg>"###,
        "#112233",
    );
    assert_eq!(root_attr(&styled, "fill").as_deref(), Some("#112233"));
    assert!(styled.contains(r#"style="fill:#000""#));
}

#[test]
fn replaces_invalid_paints_in_attributes_and_inserts_element_defaults() {
    let out = rewrite(
        &svg(
            r###"<rect width="10" height="10" fill="bad" color="bad" stroke="notacolor"/><stop offset="0"/><stop offset="1" stop-color="bad"/><feFlood/><feDropShadow/><feDiffuseLighting/><feSpecularLighting/>"###,
        ),
        "#112233",
    );
    assert_eq!(
        element_attr(&out, "rect", "fill").as_deref(),
        Some("#112233")
    );
    assert_eq!(
        element_attr(&out, "rect", "color").as_deref(),
        Some("#112233")
    );
    assert_eq!(
        element_attr(&out, "rect", "stroke").as_deref(),
        Some("notacolor")
    );
    let doc = Document::parse(&out).unwrap();
    let stops: Vec<_> = doc
        .descendants()
        .filter(|node| node.is_element() && node.tag_name().name() == "stop")
        .collect();
    assert_eq!(stops[0].attribute("stop-color"), Some("#112233"));
    assert_eq!(stops[1].attribute("stop-color"), Some("#112233"));
    assert_eq!(
        element_attr(&out, "feFlood", "flood-color").as_deref(),
        Some("#112233")
    );
    assert_eq!(
        element_attr(&out, "feDropShadow", "flood-color").as_deref(),
        Some("#112233")
    );
    assert_eq!(
        element_attr(&out, "feDiffuseLighting", "lighting-color").as_deref(),
        Some("#112233")
    );
    assert_eq!(
        element_attr(&out, "feSpecularLighting", "lighting-color").as_deref(),
        Some("#112233")
    );
}

#[test]
fn rewrites_style_attributes_and_stylesheet_declarations_in_place() {
    let sheet = rewrite(
        &svg(
            r###"<style>.a { fill: notacolor !important; stroke: notacolor; fill: #000 } .b { stop-color: bad }</style><rect class="a" width="10" height="10" style="fill: notacolor !important; stroke: notacolor; color: bad; fill: #000"/>"###,
        ),
        "#112233",
    );
    assert!(sheet.contains(
        r###".a { fill: #112233 !important; stroke: notacolor; fill: #000 } .b { stop-color: #112233 }"###
    ));
    assert!(sheet.contains(
        r###"style="fill: #112233 !important; stroke: notacolor; color: #112233; fill: #000""###
    ));

    let cdata = rewrite(
        &svg(
            r###"<style><![CDATA[.a { fill: bad; color: #000 }]]></style><rect class="a" width="10" height="10"/>"###,
        ),
        "#445566",
    );
    assert!(cdata.contains(r###"<![CDATA[.a { fill: #445566; color: #000 }]]>"###));
}

#[test]
fn honours_authored_paints_and_keeps_missing_local_urls_and_invalid_strokes() {
    let out = rewrite(
        &svg(
            r###"<defs><linearGradient id="grad"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><rect width="10" height="10" fill="url(#grad)"/><rect x="10" width="10" height="10" fill="#000"/><rect x="20" width="10" height="10" fill="none"/><rect x="30" width="10" height="10" fill="currentColor" color="#00ff00"/><rect x="40" width="10" height="10" fill="url(#missing)"/><rect x="50" width="10" height="10" fill="none" stroke="notacolor"/>"###,
        ),
        "#123456",
    );
    for expected in [
        r###"fill="url(#grad)""###,
        r###"fill="#000""###,
        r###"fill="none""###,
        r###"fill="currentColor""###,
        r###"color="#00ff00""###,
        r###"fill="url(#missing)""###,
        r###"stroke="notacolor""###,
    ] {
        assert!(out.contains(expected), "missing {expected} in {out}");
    }
    assert!(out.contains(r###"<stop offset="0" stop-color="#000"/>"###));
    assert!(out.contains(r###"<stop offset="1" stop-color="#fff"/>"###));
}

#[test]
fn rewritten_xml_is_capped_at_four_mib() {
    let mut style = String::with_capacity(900_000);
    for _ in 0..440_000 {
        style.push_str("''");
    }
    style.push_str(";fill:bad");
    let large = format!(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" style="fill:bad;{style}"/></svg>"###
    );
    assert!(large.len() < 2_000_000);
    let error = rewrite_paint(&large, "#112233").unwrap_err();
    assert_eq!(error.code, "svgTooLarge");
    assert_eq!(error.detail, "rewritten");
}
