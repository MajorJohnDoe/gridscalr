//! In-place CSS declaration rewriting for the raw SVG paint pre-pass.
//!
//! `style` attribute declaration lists and `<style>` stylesheet blocks are
//! walked with byte edits: only unparseable values of `fill`, `color`,
//! `stop-color`, `flood-color` and `lighting-color` are replaced with the
//! default colour. Comments, selectors, declaration order and `!important`
//! are preserved. At-rules are skipped exactly as simplecss/usvg skips them.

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

fn skip_quoted(bytes: &[u8], start: usize) -> usize {
    let quote = bytes[start];
    let mut i = start + 1;
    while i < bytes.len() {
        if bytes[i] == b'\\' && i + 1 < bytes.len() {
            i += 2;
            continue;
        }
        if bytes[i] == quote {
            return i + 1;
        }
        i += 1;
    }
    bytes.len()
}

fn skip_comment(bytes: &[u8], start: usize) -> Option<usize> {
    if bytes.get(start..start + 2) != Some(b"/*") {
        return None;
    }
    let end = bytes[start + 2..]
        .windows(2)
        .position(|window| window == b"*/")?;
    Some(start + 2 + end + 2)
}

fn find_matching_brace(bytes: &[u8], open: usize) -> Option<usize> {
    let mut depth = 0usize;
    let mut i = open;
    while i < bytes.len() {
        if bytes[i] == b'/' && bytes.get(i + 1) == Some(&b'*') {
            i = skip_comment(bytes, i)?;
            continue;
        }
        if bytes[i] == b'"' || bytes[i] == b'\'' {
            i = skip_quoted(bytes, i);
            continue;
        }
        if bytes[i] == b'{' {
            depth += 1;
        } else if bytes[i] == b'}' {
            depth = depth.saturating_sub(1);
            if depth == 0 {
                return Some(i);
            }
        }
        i += 1;
    }
    None
}

fn skip_at_rule(bytes: &[u8], start: usize) -> usize {
    let mut i = start + 1;
    let mut parens = 0usize;
    while i < bytes.len() {
        if bytes[i] == b'/' && bytes.get(i + 1) == Some(&b'*') {
            if let Some(next) = skip_comment(bytes, i) {
                i = next;
                continue;
            }
            return bytes.len();
        }
        if bytes[i] == b'"' || bytes[i] == b'\'' {
            i = skip_quoted(bytes, i);
            continue;
        }
        match bytes[i] {
            b'(' => parens += 1,
            b')' => parens = parens.saturating_sub(1),
            b';' if parens == 0 => return i + 1,
            b'{' if parens == 0 => {
                return find_matching_brace(bytes, i).map_or(bytes.len(), |close| close + 1);
            }
            _ => {}
        }
        i += 1;
    }
    bytes.len()
}

fn declaration_edit(segment: &str, default: &str) -> Option<Edit> {
    let mut tokenizer = simplecss::DeclarationTokenizer::from(segment);
    if let Some(declaration) = tokenizer.next() {
        if !is_target_property(declaration.name)
            || valid_property_value(declaration.name, declaration.value)
        {
            return None;
        }
        let colon = segment.find(':')?;
        let offset = segment[colon + 1..].find(declaration.value)?;
        let start = colon + 1 + offset;
        return Some(Edit {
            start,
            end: start + declaration.value.len(),
            text: default.to_owned(),
        });
    }
    // simplecss stops at malformed declarations such as an empty value; still
    // replace a target property's unparseable value in place.
    let colon = segment.find(':')?;
    let name = segment[..colon].trim();
    if !is_target_property(name) {
        return None;
    }
    let after = &segment[colon + 1..];
    let bang = after.find('!').unwrap_or(after.len());
    let raw_value = &after[..bang];
    let trimmed = raw_value.trim();
    if valid_property_value(name, trimmed) {
        return None;
    }
    let offset = raw_value.find(trimmed).unwrap_or(raw_value.len());
    let start = colon + 1 + offset;
    Some(Edit {
        start,
        end: start + trimmed.len(),
        text: default.to_owned(),
    })
}

fn collect_declaration_edits(input: &str, default: &str, edits: &mut Vec<Edit>) {
    let bytes = input.as_bytes();
    let mut i = 0usize;
    let mut segment_start = 0usize;
    let mut nesting = 0i32;
    while i < bytes.len() {
        if bytes[i] == b'/' && bytes.get(i + 1) == Some(&b'*') {
            if let Some(next) = skip_comment(bytes, i) {
                i = next;
                continue;
            }
            break;
        }
        if bytes[i] == b'"' || bytes[i] == b'\'' {
            i = skip_quoted(bytes, i);
            continue;
        }
        match bytes[i] {
            b'(' | b'[' | b'{' => nesting += 1,
            b')' | b']' | b'}' => nesting -= 1,
            b';' if nesting <= 0 => {
                if let Some(mut edit) = declaration_edit(&input[segment_start..i], default) {
                    edit.start += segment_start;
                    edit.end += segment_start;
                    edits.push(edit);
                }
                segment_start = i + 1;
            }
            _ => {}
        }
        i += 1;
    }
    if segment_start < input.len() {
        if let Some(mut edit) = declaration_edit(&input[segment_start..], default) {
            edit.start += segment_start;
            edit.end += segment_start;
            edits.push(edit);
        }
    }
}

pub(crate) fn rewrite_declaration_list(css: &str, default: &str) -> SvgResult<(String, bool)> {
    let mut edits = Vec::new();
    collect_declaration_edits(css, default, &mut edits);
    if edits.is_empty() {
        return Ok((css.to_owned(), false));
    }
    let output = apply_edits(css, edits)?;
    Ok((output, true))
}

pub(crate) fn rewrite_stylesheet(css: &str, default: &str) -> SvgResult<(String, bool)> {
    let bytes = css.as_bytes();
    let mut edits = Vec::new();
    let mut i = 0usize;
    while i < bytes.len() {
        if bytes[i] == b'/' && bytes.get(i + 1) == Some(&b'*') {
            if let Some(next) = skip_comment(bytes, i) {
                i = next;
                continue;
            }
            break;
        }
        if bytes[i] == b'"' || bytes[i] == b'\'' {
            i = skip_quoted(bytes, i);
            continue;
        }
        if bytes[i] == b'@' {
            i = skip_at_rule(bytes, i);
            continue;
        }
        if bytes[i] == b'{' {
            let Some(close) = find_matching_brace(bytes, i) else {
                break;
            };
            let (rewritten, changed) = rewrite_declaration_list(&css[i + 1..close], default)?;
            if changed {
                edits.push(Edit {
                    start: i + 1,
                    end: close,
                    text: rewritten,
                });
            }
            i = close + 1;
            continue;
        }
        i += 1;
    }
    if edits.is_empty() {
        return Ok((css.to_owned(), false));
    }
    let output = apply_edits(css, edits)?;
    Ok((output, true))
}
