use super::*;
use base64::Engine;
use resvg::tiny_skia::Pixmap;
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

fn svg(body: &str) -> String {
    format!(
        r###"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">{body}</svg>"###
    )
}

fn rewrite(svg_text: &str, color: &str) -> String {
    crate::svg_raw_paint::rewrite_paint(svg_text, color).expect("paint rewrite")
}

fn center(svg_text: &str, color: &str) -> [u8; 4] {
    let (url, sha) = encode(svg_text.as_bytes());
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
fn rewrites_style_attribute_values_after_comments_and_preserves_comments() {
    for (input, expected) in [
        (
            r###"fill: /* bad */ bad"###,
            r###"fill: /* bad */ #112233"###,
        ),
        (
            r###"fill: /* bad bad currentColor */ bad"###,
            r###"fill: /* bad bad currentColor */ #112233"###,
        ),
        (
            r###"/* bad */ fill /* bad */ : bad"###,
            r###"/* bad */ fill /* bad */ : #112233"###,
        ),
        (
            r###"fill: bad /* bad */ !important"###,
            r###"fill: #112233 /* bad */ !important"###,
        ),
        (
            r###"fill: bad /* ; */; color: /* bad */ bad"###,
            r###"fill: #112233 /* ; */; color: /* bad */ #112233"###,
        ),
    ] {
        let source = svg(&format!(
            r###"<rect width="100" height="100" style="{input}"/>"###
        ));
        let out = rewrite(&source, "#112233");
        assert!(out.contains(expected), "missing {expected} in {out}");
        assert_eq!(center(&source, "#112233"), DEFAULT, "{input}");
    }
    for (input, expected_pixel) in [
        (r###"fill: /* notorious bad */ #00ff00"###, GREEN),
        (r###"fill: /* authored black */ #000"###, BLACK),
    ] {
        let source = svg(&format!(
            r###"<rect width="100" height="100" style="{input}"/>"###
        ));
        let out = rewrite(&source, "#112233");
        assert!(out.contains(input), "valid style changed: {out}");
        assert_eq!(center(&source, "#112233"), expected_pixel, "{input}");
    }
}

#[test]
fn rewrites_stylesheet_values_after_comments_and_preserves_comments() {
    for (rule, expected) in [
        (
            r###".a { fill: /* bad */ bad }"###,
            r###".a { fill: /* bad */ #112233 }"###,
        ),
        (
            r###".a { fill: /* bad currentColor */ bad }"###,
            r###".a { fill: /* bad currentColor */ #112233 }"###,
        ),
        (
            r###".a { fill: /* bad */ bad /* still bad */ }"###,
            r###".a { fill: /* bad */ #112233 /* still bad */ }"###,
        ),
        (
            r###"/* bad */ .a { /* } */ fill /* bad */ : bad }"###,
            r###"/* bad */ .a { /* } */ fill /* bad */ : #112233 }"###,
        ),
        (
            r###".a { fill: bad /* ; */; color: /* bad */ bad }"###,
            r###".a { fill: #112233 /* ; */; color: /* bad */ #112233 }"###,
        ),
    ] {
        let source = svg(&format!(
            r###"<style>{rule}</style><rect class="a" width="100" height="100"/>"###
        ));
        let out = rewrite(&source, "#112233");
        assert!(out.contains(expected), "missing {expected} in {out}");
        assert_eq!(center(&source, "#112233"), DEFAULT, "{rule}");
    }
    let valid = r###".a { fill: /* authored */ #00ff00 }"###;
    let source = svg(&format!(
        r###"<style>{valid}</style><rect class="a" width="100" height="100"/>"###
    ));
    let out = rewrite(&source, "#112233");
    assert!(out.contains(valid), "valid stylesheet changed: {out}");
    assert_eq!(center(&source, "#112233"), GREEN);
    let black = r###".a { fill: #000 }"###;
    let source = svg(&format!(
        r###"<style>{black}</style><rect class="a" width="100" height="100"/>"###
    ));
    assert!(rewrite(&source, "#112233").contains(black));
    assert_eq!(center(&source, "#112233"), BLACK);
}

#[test]
fn comma_selectors_and_comment_brace_content_rewrite_without_duplicate_edits() {
    let comma = r###".a, .b { fill: /* bad */ bad }"###;
    let source = svg(&format!(
        r###"<style>{comma}</style><rect class="b" width="100" height="100"/>"###
    ));
    let out = rewrite(&source, "#112233");
    assert!(out.contains(r###".a, .b { fill: /* bad */ #112233 }"###));
    assert_eq!(center(&source, "#112233"), DEFAULT);

    let brace_comment = r###".a { fill: bad } /* } .b { fill: bad } */"###;
    let source = svg(&format!(
        r###"<style>{brace_comment}</style><rect class="a" width="100" height="100"/>"###
    ));
    let out = rewrite(&source, "#112233");
    assert!(
        out.contains(r###".a { fill: #112233 } /* } .b { fill: bad } */"###),
        "{out}"
    );
    assert_eq!(center(&source, "#112233"), DEFAULT);
}

#[test]
fn parser_recovered_at_rule_and_quote_declarations_cannot_escape_as_black() {
    let quoted = r###"@foo "x;.a{fill:bad}""###;
    let source = svg(&format!(
        r###"<style>{quoted}</style><rect class="a" width="100" height="100"/>"###
    ));
    let out = rewrite(&source, "#112233");
    assert!(
        out.contains(r###"@foo "x;.a{fill:#112233}""###),
        "parser-recovered declaration was not rewritten: {out}"
    );
    assert!(!out.contains("fill:bad"), "{out}");
    assert_eq!(center(&source, "#112233"), DEFAULT);

    let mixed = r###"@foo "x;.a{fill:bad}" .b { fill: #00ff00 }"###;
    let out = rewrite_stylesheet(mixed, "#112233").expect("stylesheet").0;
    assert_eq!(out, r###"@foo "x;.a{fill:#112233}" .b { fill: #00ff00 }"###);

    for css in [
        r###"@foo 'x;.a{fill:bad}'"###,
        r###"@foo "x;.a{fill:bad; color:bad}""###,
        r###"@foo "x;.a{fill:bad}"###,
        r###"@foo "x;" .a { fill: bad }"###,
        r###"@foo; .a { fill: bad }"###,
        r###"@foo { .a { fill: bad } } .a { fill: /* bad */ bad }"###,
        r###"@foo "}" .a { fill: bad }"###,
        r###"@foo { "x;.a{fill:bad}" } .a { fill: /* bad */ bad }"###,
        r###"@foo;.a{fill:bad}"###,
        r###".a { fill: "bad}; color: bad" }"###,
        r###".a { fill: bad; content: "}"; }"###,
        r###"@x "y;.a{fill:bad}" @y 'z;.a{color:bad}'"###,
    ] {
        let out = rewrite_stylesheet(css, "#112233").expect("stylesheet rewrite");
        let sheet = simplecss::StyleSheet::parse(&out.0);
        for rule in &sheet.rules {
            for declaration in &rule.declarations {
                if is_target_property(declaration.name) {
                    assert!(
                        valid_property_value(declaration.name, declaration.value),
                        "invalid target survived {css} -> {} ({})",
                        out.0,
                        declaration.name
                    );
                }
            }
        }
        let source = svg(&format!(
            r###"<style>{css}</style><rect class="a" width="100" height="100"/>"###
        ));
        assert_eq!(center(&source, "#112233"), DEFAULT, "{css} -> {}", out.0);
    }
}
