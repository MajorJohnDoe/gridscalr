//! Resolved usvg tree guard limits, size helpers and inspect/render fit rules
//! for the raw SVG fallback renderer (ADR 0021). The explicit tree walk lives in
//! `svg_raw_limits_walk`.

use crate::svg_raw_guard::{fail, SvgResult};

pub(crate) use crate::svg_raw_limits_walk::guard_tree;

pub(crate) const RAW_SVG_MAX_RESOLVED_NODES: usize = 50_000;
pub(crate) const RAW_SVG_MAX_FILTER_WORK_UNITS: usize = 8;
pub(crate) const RAW_SVG_MAX_FILTER_LAYER_FACTOR: u64 = 2;
pub(crate) const RAW_SVG_MAX_ISOLATION_DEPTH: usize = 8;
pub(crate) const RAW_SVG_MAX_ISOLATED_LAYER_FACTOR: u64 = 4;
pub(crate) const RAW_SVG_MAX_INTRINSIC_SIDE: u32 = 1_000_000;
pub(crate) const RAW_SVG_MAX_SIDE: u32 = 4096;
pub(crate) const RAW_SVG_MAX_PIXELS: u64 = 16_777_216;
pub(crate) const RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE: u64 = 4000;
pub(crate) const RAW_SVG_MAX_EMBEDDED_IMAGE_PIXELS: u64 = 16_000_000;

pub(crate) fn raw_size(tree: &resvg::usvg::Tree) -> SvgResult<(f32, f32)> {
    let size = tree.size();
    let (width, height) = (size.width(), size.height());
    let max = RAW_SVG_MAX_INTRINSIC_SIDE as f32;
    if !width.is_finite()
        || !height.is_finite()
        || width <= 0.0
        || height <= 0.0
        || width > max
        || height > max
    {
        return Err(fail("svgInvalidSize", "size"));
    }
    Ok((width, height))
}

/// Rounded intrinsic CSS-pixel dimensions, 1..=1,000,000.
pub(crate) fn intrinsic_size(tree: &resvg::usvg::Tree) -> SvgResult<(u32, u32)> {
    let (width, height) = raw_size(tree)?;
    let max = RAW_SVG_MAX_INTRINSIC_SIDE as f32;
    let rounded = |value: f32| value.round().clamp(1.0, max) as u32;
    Ok((rounded(width), rounded(height)))
}

fn fit_box(width: f32, height: f32, scale: f32) -> SvgResult<(u32, u32)> {
    let max = RAW_SVG_MAX_SIDE as f32;
    let out_w = width * scale;
    let out_h = height * scale;
    if !scale.is_finite()
        || !out_w.is_finite()
        || !out_h.is_finite()
        || out_w <= 0.0
        || out_h <= 0.0
    {
        return Err(fail("svgOutputTooLarge", "output"));
    }
    let rounded_w = out_w.round().max(1.0);
    let rounded_h = out_h.round().max(1.0);
    if rounded_w > max
        || rounded_h > max
        || (rounded_w as u64).saturating_mul(rounded_h as u64) > RAW_SVG_MAX_PIXELS
    {
        return Err(fail("svgOutputTooLarge", "output"));
    }
    Ok((rounded_w as u32, rounded_h as u32))
}

/// Maximum 4096 px fit used by `svg_inspect_raw` to run the resolved guards
/// exactly as the largest supported render would.
pub(crate) fn inspect_output(tree: &resvg::usvg::Tree) -> SvgResult<(u32, u32)> {
    let (width, height) = raw_size(tree)?;
    let max = RAW_SVG_MAX_SIDE as f32;
    let scale = (max / width).min(max / height);
    fit_box(width, height, scale)
}

/// Fitted output dimensions for `svg_render_raw`, preserving SVG aspect.
pub(crate) fn render_output(
    tree: &resvg::usvg::Tree,
    target_w: u32,
    target_h: u32,
) -> SvgResult<(u32, u32)> {
    if !(1..=RAW_SVG_MAX_SIDE).contains(&target_w) || !(1..=RAW_SVG_MAX_SIDE).contains(&target_h) {
        return Err(fail("svgOutputTooLarge", "target"));
    }
    let (width, height) = raw_size(tree)?;
    let scale = (target_w as f32 / width).min(target_h as f32 / height);
    fit_box(width, height, scale)
}

#[cfg(test)]
#[path = "svg_raw_limits_tests.rs"]
mod tests;
