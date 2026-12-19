//! In-place CSS declaration rewriting for the raw SVG paint pre-pass.
//!
//! `style` attribute declaration lists and `<style>` stylesheet blocks are
//! walked with byte edits driven by simplecss's own public parsers — the same
//! `DeclarationTokenizer` and `StyleSheet::parse` usvg calls — so comments,
//! quoting, at-rules and declaration boundaries match usvg exactly. Only
//! unparseable values of `fill`, `color`, `stop-color`, `flood-color` and
//! `lighting-color` are replaced with the default colour; comments, selectors,
//! declaration order and `!important` are preserved. A post-check re-parses the
//! result and rejects any invalid target value that could not be rewritten.

use std::str::FromStr;

use crate::svg_raw_guard::{fail, SvgResult};

#[derive(Debug)]
pub(crate) struct Edit {
    pub(crate) start: usize,
    pub(crate) end: usize,
    pub(crate) text: String,
}

pub(crate) fn apply_edits(text: &str, mut edits: Vec<Edit>) -> SvgResult<String> {
    edits.sort_by_key(|edit| (edit.start, edit.end));
    let mut output = String::with_capacity(text.len() + 64);
    let mut cursor = 0usize;
    for edit in edits {
        if edit.start < cursor || edit.end < edit.start || edit.end > text.len() {
            return Err(fail("svgRenderFailed", "paint"));
        }
        output.push_str(&text[cursor..edit.start]);
        output.push_str(&edit.text);
        cursor = edit.end;
    }
    output.push_str(&text[cursor..]);
    Ok(output)
}

pub(crate) fn is_target_property(name: &str) -> bool {
    matches!(
        name,
        "fill" | "color" | "stop-color" | "flood-color" | "lighting-color"
    )
}

pub(crate) fn valid_property_value(name: &str, value: &str) -> bool {
    if name == "fill" {
        return svgtypes::Paint::from_str(value).is_ok();
    }
    // Match usvg 0.51's `FromValue for svgtypes::Color` and inherit handling
    // exactly: `currentColor` is an exact keyword for every colour property,
    // `Color::from_str` is the same parser usvg calls, and `inherit` is
    // resolved by usvg's attribute insertion for every colour property except
    // `lighting-color` (which is absent from `allows_inherit_value`).
    if value == "currentColor" {
        return true;
    }
    if value == "inherit" {
        return name != "lighting-color";
    }
    svgtypes::Color::from_str(value).is_ok()
}

fn value_edit(
    source: &str,
    declaration: &simplecss::Declaration<'_>,
    default: &str,
) -> SvgResult<Option<Edit>> {
    if !is_target_property(declaration.name)
        || valid_property_value(declaration.name, declaration.value)
    {
        return Ok(None);
    }
    // `declaration.value` is a trimmed subslice of `source` produced by
    // simplecss, so its pointer identifies the real value token after any
    // comments or whitespace following the colon and before `!important`.
    let source_start = source.as_ptr() as usize;
    let value_start = declaration.value.as_ptr() as usize;
    let start = value_start
        .checked_sub(source_start)
        .ok_or_else(|| fail("svgRenderFailed", "paint"))?;
    let end = start
        .checked_add(declaration.value.len())
        .ok_or_else(|| fail("svgRenderFailed", "paint"))?;
    if source.get(start..end) != Some(declaration.value) {
        return Err(fail("svgRenderFailed", "paint"));
    }
    Ok(Some(Edit {
        start,
        end,
        text: default.to_owned(),
    }))
}

fn sorted_unique_edits(mut edits: Vec<Edit>) -> Vec<Edit> {
    edits.sort_by_key(|edit| (edit.start, edit.end));
    edits.dedup_by(|left, right| left.start == right.start && left.end == right.end);
    edits
}

fn check_declarations(css: &str) -> SvgResult<()> {
    for declaration in simplecss::DeclarationTokenizer::from(css) {
        if is_target_property(declaration.name)
            && !valid_property_value(declaration.name, declaration.value)
        {
            return Err(fail("svgRenderFailed", "paint"));
        }
    }
    Ok(())
}

fn check_stylesheet(css: &str) -> SvgResult<()> {
    let sheet = simplecss::StyleSheet::parse(css);
    for rule in &sheet.rules {
        for declaration in &rule.declarations {
            if is_target_property(declaration.name)
                && !valid_property_value(declaration.name, declaration.value)
            {
                return Err(fail("svgRenderFailed", "paint"));
            }
        }
    }
    Ok(())
}

pub(crate) fn rewrite_declaration_list(css: &str, default: &str) -> SvgResult<(String, bool)> {
    let mut edits = Vec::new();
    for declaration in simplecss::DeclarationTokenizer::from(css) {
        if let Some(edit) = value_edit(css, &declaration, default)? {
            edits.push(edit);
        }
    }
    let edits = sorted_unique_edits(edits);
    if edits.is_empty() {
        return Ok((css.to_owned(), false));
    }
    let output = apply_edits(css, edits)?;
    check_declarations(&output)?;
    Ok((output, true))
}

pub(crate) fn rewrite_stylesheet(css: &str, default: &str) -> SvgResult<(String, bool)> {
    let sheet = simplecss::StyleSheet::parse(css);
    let mut edits = Vec::new();
    for rule in &sheet.rules {
        for declaration in &rule.declarations {
            if let Some(edit) = value_edit(css, declaration, default)? {
                edits.push(edit);
            }
        }
    }
    let edits = sorted_unique_edits(edits);
    if edits.is_empty() {
        return Ok((css.to_owned(), false));
    }
    let output = apply_edits(css, edits)?;
    check_stylesheet(&output)?;
    Ok((output, true))
}

#[cfg(test)]
#[path = "svg_raw_paint_css_tests.rs"]
mod tests;
