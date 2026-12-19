//! Physical XML document scan for raw SVG input: scripts, event attributes,
//! `foreignObject`, external references, CSS URLs, embedded images, filter
//! primitives, pattern definitions and nesting depth.

use base64::Engine;
use resvg::usvg::roxmltree::{Document, Node};

use crate::svg_raw_guard::{
    fail, is_usvg_attribute_namespace, SvgResult, RAW_SVG_MAX_CONVOLVE_ORDER, RAW_SVG_MAX_DEPTH,
    RAW_SVG_MAX_FILTER_PRIMITIVES, RAW_SVG_MAX_IMAGE_NODES,
};
use crate::svg_raw_guard_href::check_href_chains;
use crate::svg_raw_guard_prolog::{ascii_contains, find_ascii_ci};

const FILTER_PRIMITIVES: &[&str] = &[
    "feblend",
    "fecolormatrix",
    "fecomponenttransfer",
    "fecomposite",
    "feconvolvematrix",
    "fediffuselighting",
    "fedisplacementmap",
    "fedistantlight",
    "fedropshadow",
    "feflood",
    "fefunca",
    "fefuncb",
    "fefuncg",
    "fefuncr",
    "fegaussianblur",
    "feimage",
    "femerge",
    "femergenode",
    "femorphology",
    "feoffset",
    "fepointlight",
    "fespecularlighting",
    "fespotlight",
    "fetile",
    "feturbulence",
];

const RESOURCE_ELEMENTS: &[&str] = &[
    "feimage",
    "use",
    "pattern",
    "lineargradient",
    "radialgradient",
    "filter",
    "mask",
    "clippath",
];

const CSS_ATTRIBUTES: &[&str] = &[
    "style",
    "fill",
    "stroke",
    "color",
    "stop-color",
    "flood-color",
    "lighting-color",
    "filter",
    "clip-path",
    "mask",
    "marker",
    "marker-start",
    "marker-mid",
    "marker-end",
    "cursor",
    "font",
    "font-family",
];

struct Frame<'a, 'input> {
    node: Node<'a, 'input>,
    depth: usize,
    in_pattern: bool,
    in_image_context: bool,
}

fn is_local_fragment(value: &str) -> bool {
    value.strip_prefix('#').is_some_and(|fragment| {
        !fragment.is_empty()
            && fragment.bytes().all(|byte| {
                !byte.is_ascii_whitespace()
                    && !byte.is_ascii_control()
                    && !matches!(byte, b'\\' | b'"' | b'\'')
            })
    })
}

fn is_local_url_inner(inner: &str) -> bool {
    inner.strip_prefix('#').is_some_and(|fragment| {
        !fragment.is_empty()
            && fragment.bytes().all(|byte| {
                !byte.is_ascii_whitespace()
                    && !byte.is_ascii_control()
                    && !matches!(byte, b'\\' | b'"' | b'\'' | b'(' | b')' | b';' | b',')
            })
    })
}

fn check_css_value(value: &str) -> SvgResult<()> {
    let bytes = value.as_bytes();
    if bytes.contains(&b'\\') {
        return Err(fail("svgExternalReference", "escape"));
    }
    if ascii_contains(bytes, b"@import") {
        return Err(fail("svgExternalReference", "import"));
    }
    let mut i = 0;
    while let Some(position) = find_ascii_ci(bytes, b"url", i) {
        let mut j = position + 3;
        while matches!(bytes.get(j), Some(b' ' | b'\t' | b'\r' | b'\n')) {
            j += 1;
        }
        if bytes.get(j) != Some(&b'(') {
            i = position + 3;
            continue;
        }
        let start = j + 1;
        let end = bytes[start..]
            .iter()
            .position(|&byte| byte == b')')
            .map(|offset| start + offset)
            .ok_or_else(|| fail("svgExternalReference", "url"))?;
        if !is_local_url_inner(&value[start..end]) {
            return Err(fail("svgExternalReference", "url"));
        }
        i = end + 1;
    }
    Ok(())
}

fn validate_image_href(value: &str) -> SvgResult<()> {
    if !value.starts_with("data:") {
        return Err(fail("svgExternalReference", "image"));
    }
    if !value.starts_with("data:image/png;base64,") && !value.starts_with("data:image/jpeg;base64,")
    {
        return Err(fail("svgImageRejected", "imageMime"));
    }
    let payload = value.split_once(',').map_or("", |(_, payload)| payload);
    base64::engine::general_purpose::STANDARD
        .decode(payload)
        .map_err(|_| fail("svgImageRejected", "imageData"))?;
    Ok(())
}

fn valid_convolve_order(value: &str) -> bool {
    let mut parts = value.split_whitespace();
    let first = parts.next().and_then(|value| value.parse::<i32>().ok());
    let second = parts.next().and_then(|value| value.parse::<i32>().ok());
    parts.next().is_none()
        && matches!(
            (first, second),
            (Some(x), Some(y))
                if (1..=RAW_SVG_MAX_CONVOLVE_ORDER).contains(&x)
                    && (1..=RAW_SVG_MAX_CONVOLVE_ORDER).contains(&y)
        )
}

fn check_convolve_order(node: &Node<'_, '_>) -> SvgResult<()> {
    // usvg copies attributes by local name from the unprefixed, SVG, XLink and
    // XML namespaces, so every accepted `order` spelling must meet the cap.
    for attribute in node.attributes() {
        if attribute.name() == "order"
            && is_usvg_attribute_namespace(attribute.namespace())
            && !valid_convolve_order(attribute.value())
        {
            return Err(fail("svgComplexityLimit", "feConvolveMatrix"));
        }
    }
    Ok(())
}

pub(crate) fn scan_document(doc: &Document<'_>) -> SvgResult<()> {
    let root = doc
        .root()
        .descendants()
        .find(|node| node.is_element())
        .ok_or_else(|| fail("svgInvalidData", "root"))?;
    let mut stack = vec![Frame {
        node: root,
        depth: 0,
        in_pattern: false,
        in_image_context: false,
    }];
    let mut filter_primitives = 0usize;
    let mut image_count = 0usize;
    let mut has_use = false;
    let mut has_data_image = false;
    while let Some(frame) = stack.pop() {
        if frame.depth > RAW_SVG_MAX_DEPTH {
            return Err(fail("svgDepthLimit", "depth"));
        }
        let node = frame.node;
        let local = node.tag_name().name().to_ascii_lowercase();
        if local == "script" {
            return Err(fail("svgScriptForbidden", "script"));
        }
        if local == "foreignobject" {
            return Err(fail("svgForeignObjectForbidden", "foreignObject"));
        }
        if frame.in_pattern && matches!(local.as_str(), "filter" | "mask" | "pattern") {
            return Err(fail("svgComplexityLimit", "pattern"));
        }
        if local == "feimage" {
            return Err(fail("svgImageRejected", "feImage"));
        }
        if local == "use" {
            has_use = true;
        }
        for attribute in node.attributes() {
            let name = attribute.name();
            if name.len() >= 2
                && name.as_bytes()[..2]
                    .iter()
                    .zip(b"on")
                    .all(|(left, right)| left.eq_ignore_ascii_case(right))
            {
                return Err(fail("svgScriptForbidden", "event"));
            }
            if name.eq_ignore_ascii_case("href")
                && local != "image"
                && RESOURCE_ELEMENTS.contains(&local.as_str())
                && !is_local_fragment(attribute.value())
            {
                return Err(fail("svgExternalReference", "href"));
            }
            if CSS_ATTRIBUTES.contains(&name) {
                check_css_value(attribute.value())?;
            }
        }
        if local == "image" {
            let mut has_href = false;
            for attribute in node
                .attributes()
                .filter(|attr| attr.name().eq_ignore_ascii_case("href"))
            {
                has_href = true;
                validate_image_href(attribute.value())?;
            }
            if has_href {
                if frame.in_image_context {
                    return Err(fail("svgImageRejected", "imageContext"));
                }
                image_count += 1;
                if image_count > RAW_SVG_MAX_IMAGE_NODES {
                    return Err(fail("svgImageRejected", "imageNodes"));
                }
                has_data_image = true;
            }
        }
        if local == "style" {
            // usvg concatenates all direct text children of one style element
            // into a single stylesheet before simplecss parses it. Concatenate
            // the same way so comment-split `url`/`@import` tokens are seen.
            let mut css = String::new();
            for child in node.children().filter(|child| child.is_text()) {
                if let Some(text) = child.text() {
                    css.push_str(text);
                }
            }
            if !css.is_empty() {
                check_css_value(&css)?;
            }
        }
        if FILTER_PRIMITIVES.contains(&local.as_str()) {
            if local == "feturbulence" {
                return Err(fail("svgComplexityLimit", "feTurbulence"));
            }
            if local == "feconvolvematrix" {
                check_convolve_order(&node)?;
            }
            filter_primitives += 1;
            if filter_primitives > RAW_SVG_MAX_FILTER_PRIMITIVES {
                return Err(fail("svgComplexityLimit", "filter"));
            }
        }
        let next_depth = frame.depth + 1;
        let next_in_pattern = frame.in_pattern || local == "pattern";
        let next_image_context = frame.in_image_context
            || matches!(
                local.as_str(),
                "defs" | "symbol" | "mask" | "clippath" | "pattern" | "marker" | "filter"
            );
        for child in node.children().rev() {
            if child.is_element() {
                stack.push(Frame {
                    node: child,
                    depth: next_depth,
                    in_pattern: next_in_pattern,
                    in_image_context: next_image_context,
                });
            }
        }
    }
    if has_use && has_data_image {
        return Err(fail("svgImageRejected", "imageUse"));
    }
    check_href_chains(doc)?;
    Ok(())
}
