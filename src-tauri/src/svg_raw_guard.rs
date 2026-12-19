//! Ordered input gate for the raw SVG fallback renderer (ADR 0021).
//!
//! The gate runs before any usvg conversion, pixmap allocation or network /
//! filesystem access: exact base64 data URL, byte cap, SHA-256, UTF-8 and SVGZ
//! rejection, a deterministic XML prolog / DOCTYPE / entity gate, then a
//! physical document scan for scripts, `foreignObject`, event attributes,
//! external references, embedded-image policy, filter primitives and pattern
//! definitions. Error details are short technical tokens, never markup or paths.
//! Prolog parsing lives in `svg_raw_guard_prolog` and the document walk in
//! `svg_raw_guard_walk` to keep each Rust module within the line budget.

use base64::Engine;
use resvg::usvg::roxmltree::{self, Document};
use sha2::{Digest, Sha256};

use crate::commands::CommandError;
use crate::svg_raw_guard_prolog::check_prolog;
use crate::svg_raw_guard_walk::scan_document;

pub(crate) type SvgResult<T> = Result<T, CommandError>;

pub(crate) fn fail(code: &'static str, detail: impl Into<String>) -> CommandError {
    CommandError::new(code, detail)
}

pub(crate) const RAW_SVG_MAX_BYTES: usize = 2_097_152;
pub(crate) const RAW_SVG_DATA_URL_PREFIX: &str = "data:image/svg+xml;base64,";
pub(crate) const RAW_SVG_DATA_URL_MAX_CHARS: usize = 2_796_230;
pub(crate) const RAW_SVG_MAX_REWRITTEN_BYTES: usize = 4_194_304;
pub(crate) const RAW_SVG_MAX_XML_NODES: u32 = 50_000;
pub(crate) const RAW_SVG_MAX_DEPTH: usize = 64;
pub(crate) const RAW_SVG_MAX_FILTER_PRIMITIVES: usize = 8;
pub(crate) const RAW_SVG_MAX_CONVOLVE_ORDER: i32 = 3;
pub(crate) const RAW_SVG_MAX_IMAGE_NODES: usize = 8;
pub(crate) const RAW_SVG_MAX_HREF_CHAIN_DEPTH: usize = 16;
pub(crate) const RAW_SVG_MAX_HREF_TRAVERSALS: usize = 4096;

pub(crate) const SVG_NAMESPACE: &str = "http://www.w3.org/2000/svg";
pub(crate) const XLINK_NAMESPACE: &str = "http://www.w3.org/1999/xlink";
pub(crate) const XML_NAMESPACE: &str = "http://www.w3.org/XML/1998/namespace";

/// The attribute namespaces usvg 0.51 copies by local name. Presentation and
/// style attributes in these namespaces are parsed exactly like unprefixed
/// attributes, so guards and the paint pre-pass must treat them the same way.
pub(crate) fn is_usvg_attribute_namespace(namespace: Option<&str>) -> bool {
    match namespace {
        None => true,
        Some(namespace) => {
            namespace == SVG_NAMESPACE || namespace == XLINK_NAMESPACE || namespace == XML_NAMESPACE
        }
    }
}

/// Decodes the opaque data URL, verifies its hash, runs the prolog gate,
/// parses XML and scans the physical document. Returns the validated text.
pub(crate) fn validate_data_url(data: &str, sha256: &str) -> SvgResult<String> {
    if data.len() > RAW_SVG_DATA_URL_MAX_CHARS {
        return Err(fail("svgTooLarge", "dataUrl"));
    }
    let payload = data
        .strip_prefix(RAW_SVG_DATA_URL_PREFIX)
        .ok_or_else(|| fail("svgInvalidData", "channel"))?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(payload)
        .map_err(|_| fail("svgInvalidData", "base64"))?;
    if bytes.is_empty() {
        return Err(fail("svgInvalidData", "empty"));
    }
    if bytes.len() > RAW_SVG_MAX_BYTES {
        return Err(fail("svgTooLarge", "bytes"));
    }
    if sha256.len() != 64
        || !sha256
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
    {
        return Err(fail("svgHashMismatch", "sha256"));
    }
    let digest = Sha256::digest(&bytes);
    let mut hex = String::with_capacity(64);
    for byte in digest {
        hex.push_str(&format!("{byte:02x}"));
    }
    if hex != sha256 {
        return Err(fail("svgHashMismatch", "sha256"));
    }
    if bytes.starts_with(&[0x1f, 0x8b]) {
        return Err(fail("svgInvalidData", "svgz"));
    }
    let text = std::str::from_utf8(&bytes).map_err(|_| fail("svgInvalidData", "utf8"))?;
    let text = text.strip_prefix('\u{feff}').unwrap_or(text).to_owned();
    let doc = parse_xml(&text)?;
    scan_document(&doc)?;
    Ok(text)
}

/// Runs the prolog / DOCTYPE / entity gate and parses bounded XML with
/// roxmltree. Used for the original input, the paint-rewritten text and the
/// final usvg hand-off.
pub(crate) fn parse_xml<'a>(text: &'a str) -> SvgResult<Document<'a>> {
    check_prolog(text)?;
    let options = roxmltree::ParsingOptions {
        allow_dtd: true,
        nodes_limit: RAW_SVG_MAX_XML_NODES,
        entity_resolver: None,
    };
    let doc = Document::parse_with_options(text, options).map_err(|error| match error {
        roxmltree::Error::NodesLimitReached => fail("svgNodeLimit", "xmlNodes"),
        _ => fail("svgInvalidData", "xml"),
    })?;
    let root = doc
        .root()
        .descendants()
        .find(|node| node.is_element())
        .ok_or_else(|| fail("svgInvalidData", "root"))?;
    if root.tag_name().name() != "svg"
        || !matches!(root.tag_name().namespace(), None | Some(SVG_NAMESPACE))
    {
        return Err(fail("svgInvalidData", "root"));
    }
    if doc.descendants().any(|node| node.is_pi()) {
        return Err(fail("svgInvalidData", "pi"));
    }
    Ok(doc)
}

#[cfg(test)]
#[path = "svg_raw_guard_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "svg_raw_guard_hardening_tests.rs"]
mod hardening_tests;
