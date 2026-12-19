//! Deterministic XML prolog / DOCTYPE / entity gate for raw SVG input.

use crate::svg_raw_guard::{fail, SvgResult};

const STANDARD_DOCTYPE_PUBLIC: &str = "-//W3C//DTD SVG 1.1//EN";
const STANDARD_DOCTYPE_SYSTEM: &str = "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd";

pub(crate) fn ascii_contains(haystack: &[u8], needle: &[u8]) -> bool {
    find_ascii_ci(haystack, needle, 0).is_some()
}

pub(crate) fn find_ascii_ci(haystack: &[u8], needle: &[u8], from: usize) -> Option<usize> {
    if needle.is_empty() || haystack.len() < needle.len() {
        return None;
    }
    let last = haystack.len() - needle.len();
    if from > last {
        return None;
    }
    (from..=last).find(|&index| {
        haystack[index..index + needle.len()]
            .iter()
            .zip(needle)
            .all(|(left, right)| left.eq_ignore_ascii_case(right))
    })
}

fn starts_ci(bytes: &[u8], at: usize, needle: &[u8]) -> bool {
    bytes
        .get(at..at.saturating_add(needle.len()))
        .is_some_and(|slice| slice.len() == needle.len() && slice.eq_ignore_ascii_case(needle))
}

fn find_bytes(haystack: &[u8], needle: &[u8], from: usize) -> Option<usize> {
    if from > haystack.len() || needle.is_empty() {
        return None;
    }
    haystack[from..]
        .windows(needle.len())
        .position(|window| window == needle)
        .map(|offset| offset + from)
}

fn skip_ws(bytes: &[u8], index: &mut usize) {
    while matches!(bytes.get(*index), Some(b' ' | b'\t' | b'\r' | b'\n')) {
        *index += 1;
    }
}

fn take(bytes: &[u8], index: &mut usize, token: &[u8]) -> bool {
    if bytes
        .get(*index..)
        .is_some_and(|rest| rest.starts_with(token))
    {
        *index += token.len();
        true
    } else {
        false
    }
}

fn take_ws(bytes: &[u8], index: &mut usize) -> bool {
    let before = *index;
    skip_ws(bytes, index);
    *index > before
}

fn take_quoted(bytes: &[u8], index: &mut usize, expected: &str) -> bool {
    let Some(&quote) = bytes.get(*index) else {
        return false;
    };
    if quote != b'"' && quote != b'\'' {
        return false;
    }
    *index += 1;
    let Some(rest) = bytes.get(*index..) else {
        return false;
    };
    let Some(end) = rest.iter().position(|&byte| byte == quote) else {
        return false;
    };
    if &rest[..end] != expected.as_bytes() {
        return false;
    }
    *index += end + 1;
    true
}

fn is_standard_doctype(raw: &str) -> bool {
    let bytes = raw.as_bytes();
    let mut i = 0;
    let valid = take(bytes, &mut i, b"<!DOCTYPE")
        && take_ws(bytes, &mut i)
        && take(bytes, &mut i, b"svg")
        && take_ws(bytes, &mut i)
        && take(bytes, &mut i, b"PUBLIC")
        && take_ws(bytes, &mut i)
        && take_quoted(bytes, &mut i, STANDARD_DOCTYPE_PUBLIC)
        && take_ws(bytes, &mut i)
        && take_quoted(bytes, &mut i, STANDARD_DOCTYPE_SYSTEM);
    if !valid {
        return false;
    }
    skip_ws(bytes, &mut i);
    take(bytes, &mut i, b">") && i == bytes.len()
}

pub(crate) fn check_prolog(text: &str) -> SvgResult<()> {
    let bytes = text.as_bytes();
    if ascii_contains(bytes, b"<!ENTITY") {
        return Err(fail("svgEntityForbidden", "entity"));
    }
    let mut i = if bytes.starts_with(&[0xef, 0xbb, 0xbf]) {
        3
    } else {
        0
    };
    if bytes.get(i..).is_some_and(|rest| rest.starts_with(b"<?")) {
        let end =
            find_bytes(bytes, b"?>", i + 2).ok_or_else(|| fail("svgInvalidData", "declaration"))?;
        let header = &text[i + 2..end];
        if !header.starts_with("xml")
            || header
                .as_bytes()
                .get(3)
                .is_some_and(|byte| !byte.is_ascii_whitespace())
        {
            return Err(fail("svgInvalidData", "pi"));
        }
        if header.contains("<!") || header.contains("<?") {
            return Err(fail("svgInvalidData", "declaration"));
        }
        i = end + 2;
    }
    let mut doctype_seen = false;
    loop {
        skip_ws(bytes, &mut i);
        if i >= bytes.len() {
            break;
        }
        if bytes.get(i..).is_some_and(|rest| rest.starts_with(b"<!--")) {
            let end = find_bytes(bytes, b"-->", i + 4)
                .ok_or_else(|| fail("svgInvalidData", "comment"))?;
            i = end + 3;
            continue;
        }
        if bytes.get(i..).is_some_and(|rest| rest.starts_with(b"<!")) {
            if starts_ci(bytes, i, b"<!DOCTYPE") {
                if doctype_seen {
                    return Err(fail("svgDoctypeForbidden", "doctype"));
                }
                let mut j = i + 9;
                let mut quote: Option<u8> = None;
                let mut end = None;
                while j < bytes.len() {
                    let byte = bytes[j];
                    if let Some(open) = quote {
                        if byte == open {
                            quote = None;
                        }
                    } else if byte == b'"' || byte == b'\'' {
                        quote = Some(byte);
                    } else if byte == b'[' {
                        return Err(fail("svgEntityForbidden", "subset"));
                    } else if byte == b'>' {
                        end = Some(j);
                        break;
                    }
                    j += 1;
                }
                let end = end.ok_or_else(|| fail("svgDoctypeForbidden", "doctype"))?;
                if !is_standard_doctype(&text[i..=end]) {
                    return Err(fail("svgDoctypeForbidden", "doctype"));
                }
                doctype_seen = true;
                i = end + 1;
                continue;
            }
            if starts_ci(bytes, i, b"<!ENTITY") {
                return Err(fail("svgEntityForbidden", "entity"));
            }
            return Err(fail("svgInvalidData", "declaration"));
        }
        if bytes.get(i..).is_some_and(|rest| rest.starts_with(b"<?")) {
            return Err(fail("svgInvalidData", "pi"));
        }
        break;
    }
    Ok(())
}
