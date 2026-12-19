//! Local paint-server href chain bound for the raw SVG input gate.
//!
//! usvg follows local `href` chains for gradients, patterns and filters with
//! `href_iter` during conversion and resolves attributes by walking the chain
//! for every converted definition. A file with many referenced chains can
//! therefore scale quadratically before the resolved-tree guard runs. This
//! pre-parse pass bounds every chain's depth and the total chain traversal
//! work, and rejects local cycles deterministically.

use std::collections::HashMap;

use resvg::usvg::roxmltree::{Document, Node};

use crate::svg_raw_guard::{
    fail, is_usvg_attribute_namespace, SvgResult, RAW_SVG_MAX_HREF_CHAIN_DEPTH,
    RAW_SVG_MAX_HREF_TRAVERSALS, SVG_NAMESPACE, XLINK_NAMESPACE,
};

#[derive(Clone, Copy, PartialEq, Eq)]
enum ChainKind {
    Gradient,
    Pattern,
    Filter,
}

fn chain_kind(node: &Node<'_, '_>) -> Option<ChainKind> {
    let name = node.tag_name();
    if !(name.namespace().is_none() || name.namespace() == Some(SVG_NAMESPACE)) {
        return None;
    }
    match name.name() {
        "linearGradient" | "radialGradient" => Some(ChainKind::Gradient),
        "pattern" => Some(ChainKind::Pattern),
        "filter" => Some(ChainKind::Filter),
        _ => None,
    }
}

fn compatible(from: ChainKind, to: ChainKind) -> bool {
    matches!(
        (from, to),
        (ChainKind::Gradient, ChainKind::Gradient)
            | (ChainKind::Pattern, ChainKind::Pattern)
            | (ChainKind::Filter, ChainKind::Filter)
    )
}

fn element_id<'a>(node: &Node<'a, '_>) -> Option<&'a str> {
    node.attributes()
        .find(|attr| attr.name() == "id" && is_usvg_attribute_namespace(attr.namespace()))
        .map(|attr| attr.value())
}

fn local_href_target<'a>(node: &Node<'a, '_>) -> Option<&'a str> {
    let value = node
        .attributes()
        .find(|attr| attr.name() == "href" && attr.namespace().is_none())
        .or_else(|| {
            node.attributes()
                .find(|attr| attr.name() == "href" && attr.namespace() == Some(XLINK_NAMESPACE))
        })
        .map(|attr| attr.value())?;
    let target = svgtypes::IRI::from_str(value).ok()?.0;
    (!target.is_empty()).then_some(target)
}

pub(crate) fn check_href_chains(doc: &Document<'_>) -> SvgResult<()> {
    let mut entries: Vec<(ChainKind, Option<&str>, Option<&str>)> = Vec::new();
    for node in doc.descendants().filter(|node| node.is_element()) {
        let Some(kind) = chain_kind(&node) else {
            continue;
        };
        entries.push((kind, element_id(&node), local_href_target(&node)));
    }
    if entries.is_empty() {
        return Ok(());
    }

    let mut by_id: HashMap<&str, usize> = HashMap::with_capacity(entries.len());
    for (index, (_, id, _)) in entries.iter().enumerate() {
        if let Some(id) = id {
            if by_id.insert(*id, index).is_some() {
                // Duplicate paint-server IDs make the resolved chain ambiguous.
                return Err(fail("svgComplexityLimit", "href"));
            }
        }
    }
    let mut edges = vec![None; entries.len()];
    for (index, (kind, _, target)) in entries.iter().enumerate() {
        let Some(target) = target else {
            continue;
        };
        if let Some(&target_index) = by_id.get(target) {
            if compatible(*kind, entries[target_index].0) {
                edges[index] = Some(target_index);
            }
        }
    }

    let count = entries.len();
    let mut depths = vec![0usize; count];
    let mut state = vec![0u8; count];
    let mut path = Vec::with_capacity(count.min(64));
    for start in 0..count {
        if state[start] == 2 {
            continue;
        }
        path.clear();
        let mut current = Some(start);
        let mut terminal_depth = None;
        while let Some(index) = current {
            if state[index] == 2 {
                terminal_depth = Some(depths[index]);
                break;
            }
            if state[index] == 1 {
                return Err(fail("svgComplexityLimit", "href"));
            }
            state[index] = 1;
            path.push(index);
            current = edges[index];
        }
        let mut carried = terminal_depth;
        for &index in path.iter().rev() {
            let depth = carried.map_or(0, |parent| parent.saturating_add(1));
            if depth > RAW_SVG_MAX_HREF_CHAIN_DEPTH {
                return Err(fail("svgComplexityLimit", "href"));
            }
            depths[index] = depth;
            state[index] = 2;
            carried = Some(depth);
        }
    }

    let mut total = 0usize;
    for depth in depths {
        total = total.saturating_add(depth);
        if total > RAW_SVG_MAX_HREF_TRAVERSALS {
            return Err(fail("svgComplexityLimit", "href"));
        }
    }
    Ok(())
}
