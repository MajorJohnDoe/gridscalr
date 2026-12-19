//! Rust-only paint default pre-pass for the raw SVG fallback renderer (ADR 0021).
//!
//! Before usvg parses the already guarded XML, this pass validates
//! `default_color` and rewrites the raw XML text using roxmltree byte ranges,
//! svgtypes paint/colour parsing and simplecss declarations:
//! - omitted root `fill`/`color` and `stop-color`/`flood-color`/`lighting-color`
//!   defaults are inserted as presentation attributes;
//! - unparseable paint values in presentation attributes, `style` attributes
//!   and `<style>` stylesheet declarations are replaced in place with the
//!   request default colour;
//! - authored paints (including `#000`, `none`, `currentColor`, gradients and
//!   local `url(#id)`) and declaration order/`!important` are preserved.
//! The rewritten XML is bounded to 4 MiB and never becomes browser markup.

use resvg::usvg::roxmltree::Node;

use crate::svg_raw_guard::{
    fail, is_usvg_attribute_namespace, parse_xml, SvgResult, RAW_SVG_MAX_REWRITTEN_BYTES,
};
use crate::svg_raw_paint_css::{
    apply_edits, is_target_property, rewrite_declaration_list, rewrite_stylesheet,
    valid_property_value, Edit,
};

pub(crate) fn validate_default_color(value: &str) -> SvgResult<String> {
    let bytes = value.as_bytes();
    if bytes.len() != 7
        || bytes[0] != b'#'
        || !bytes[1..].iter().all(|byte| byte.is_ascii_hexdigit())
    {
        return Err(fail("svgInvalidColor", "default_color"));
    }
    Ok(value.to_ascii_lowercase())
}

fn escape_attr(value: &str) -> String {
    let mut output = String::with_capacity(value.len());
    for character in value.chars() {
        match character {
            '&' => output.push_str("&amp;"),
            '<' => output.push_str("&lt;"),
            '>' => output.push_str("&gt;"),
            '"' => output.push_str("&quot;"),
            '\'' => output.push_str("&apos;"),
            _ => output.push(character),
        }
    }
    output
}

fn escape_xml_text(value: &str) -> String {
    let mut output = String::with_capacity(value.len());
    for character in value.chars() {
        match character {
            '&' => output.push_str("&amp;"),
            '<' => output.push_str("&lt;"),
            '>' => output.push_str("&gt;"),
            _ => output.push(character),
        }
    }
    output
}

fn tag_end(text: &str, start: usize) -> Option<(usize, bool)> {
    let bytes = text.as_bytes();
    let mut i = start;
    let mut quote: Option<u8> = None;
    while i < bytes.len() {
        let byte = bytes[i];
        if let Some(open) = quote {
            if byte == open {
                quote = None;
            }
        } else if byte == b'"' || byte == b'\'' {
            quote = Some(byte);
        } else if byte == b'>' {
            return Some((i, i > start && bytes[i - 1] == b'/'));
        }
        i += 1;
    }
    None
}

fn start_tag_insert_position(text: &str, element_start: usize) -> Option<usize> {
    let (gt, self_closing) = tag_end(text, element_start)?;
    Some(if self_closing { gt - 1 } else { gt })
}

fn style_inner(node: &Node<'_, '_>, text: &str) -> Option<(usize, usize, String, bool)> {
    let range = node.range();
    let (gt, self_closing) = tag_end(text, range.start)?;
    if self_closing {
        return None;
    }
    let inner_start = gt + 1;
    let close_rel = text[range.clone()].rfind("</")?;
    let inner_end = range.start + close_rel;
    if inner_end < inner_start {
        return None;
    }
    let raw = &text[inner_start..inner_end];
    let was_cdata = raw.trim_start().starts_with("<![CDATA[");
    let css = node
        .children()
        .filter(|child| child.is_text())
        .filter_map(|child| child.text())
        .collect::<String>();
    Some((inner_start, inner_end, css, was_cdata))
}

fn process_element(
    node: &Node<'_, '_>,
    text: &str,
    default: &str,
    edits: &mut Vec<Edit>,
) -> SvgResult<()> {
    let mut present_fill = false;
    let mut present_color = false;
    let mut present_stop = false;
    let mut present_flood = false;
    let mut present_lighting = false;
    for attribute in node.attributes() {
        let name = attribute.name();
        if name == "style" {
            // usvg splits the first local-name `style` attribute regardless of
            // its namespace; rewrite every local style attribute in place.
            let (rewritten, changed) = rewrite_declaration_list(attribute.value(), default)?;
            if changed {
                let value_range = attribute.range_value();
                edits.push(Edit {
                    start: value_range.start,
                    end: value_range.end,
                    text: escape_attr(&rewritten),
                });
            }
            continue;
        }
        if !is_usvg_attribute_namespace(attribute.namespace()) {
            continue;
        }
        match name {
            "fill" => present_fill = true,
            "color" => present_color = true,
            "stop-color" => present_stop = true,
            "flood-color" => present_flood = true,
            "lighting-color" => present_lighting = true,
            _ => {}
        }
        if is_target_property(name) && !valid_property_value(name, attribute.value()) {
            let value_range = attribute.range_value();
            edits.push(Edit {
                start: value_range.start,
                end: value_range.end,
                text: default.to_owned(),
            });
        }
    }

    let local = node.tag_name().name();
    let mut insertion = String::new();
    let mut add_default = |name: &str, present: bool| {
        if !present {
            insertion.push(' ');
            insertion.push_str(name);
            insertion.push_str("=\"");
            insertion.push_str(default);
            insertion.push('"');
        }
    };
    if node.parent_element().is_none() && local == "svg" {
        add_default("fill", present_fill);
        add_default("color", present_color);
    }
    match local {
        "stop" => add_default("stop-color", present_stop),
        "feFlood" | "feDropShadow" => add_default("flood-color", present_flood),
        "feDiffuseLighting" | "feSpecularLighting" => {
            add_default("lighting-color", present_lighting)
        }
        _ => {}
    }
    if !insertion.is_empty() {
        let position = start_tag_insert_position(text, node.range().start)
            .ok_or_else(|| fail("svgInvalidData", "paint"))?;
        edits.push(Edit {
            start: position,
            end: position,
            text: insertion,
        });
    }

    if local == "style" {
        if let Some((start, end, css, was_cdata)) = style_inner(node, text) {
            let (rewritten, changed) = rewrite_stylesheet(&css, default)?;
            if changed {
                let serialized = if was_cdata && !rewritten.contains("]]>") {
                    format!("<![CDATA[{rewritten}]]>")
                } else {
                    escape_xml_text(&rewritten)
                };
                edits.push(Edit {
                    start,
                    end,
                    text: serialized,
                });
            }
        }
    }
    Ok(())
}

/// Rewrites validated SVG text with the paint default pre-pass. `default_color`
/// must be an exact `#rrggbb`; the result is capped at 4 MiB.
pub(crate) fn rewrite_paint(text: &str, default_color: &str) -> SvgResult<String> {
    let default = validate_default_color(default_color)?;
    let doc = parse_xml(text)?;
    let mut edits = Vec::new();
    for node in doc.descendants().filter(|node| node.is_element()) {
        process_element(&node, text, &default, &mut edits)?;
    }
    let rewritten = apply_edits(text, edits)?;
    if rewritten.len() > RAW_SVG_MAX_REWRITTEN_BYTES {
        return Err(fail("svgTooLarge", "rewritten"));
    }
    Ok(rewritten)
}

#[cfg(test)]
#[path = "svg_raw_paint_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "svg_raw_paint_preservation_tests.rs"]
mod preservation_tests;

#[cfg(test)]
#[path = "svg_raw_paint_namespace_tests.rs"]
mod namespace_tests;
