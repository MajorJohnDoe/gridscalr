//! Explicit resolved-tree walk for the raw SVG fallback caps: resolved node
//! count, embedded images, applied filter work, filtered and isolated layer
//! pixel areas, isolation nesting/work and pattern tile/work per application.

use resvg::tiny_skia::Transform;
use resvg::usvg::{self, ImageKind, Node, Paint};

use crate::svg_raw_guard::{fail, SvgResult, RAW_SVG_MAX_IMAGE_NODES};
use crate::svg_raw_limits::{
    raw_size, RAW_SVG_MAX_EMBEDDED_IMAGE_PIXELS, RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE,
    RAW_SVG_MAX_FILTER_LAYER_FACTOR, RAW_SVG_MAX_FILTER_WORK_UNITS,
    RAW_SVG_MAX_ISOLATED_LAYER_FACTOR, RAW_SVG_MAX_ISOLATION_DEPTH, RAW_SVG_MAX_PIXELS,
    RAW_SVG_MAX_RESOLVED_NODES,
};

struct State {
    nodes: usize,
    images: usize,
    image_pixels: f64,
    filter_units: usize,
    isolation_pixels: f64,
    pattern_pixels: f64,
    output_pixels: f64,
    out_w: f32,
    out_h: f32,
}

impl State {
    fn bump_node(&mut self) -> SvgResult<()> {
        self.nodes += 1;
        if self.nodes > RAW_SVG_MAX_RESOLVED_NODES {
            return Err(fail("svgNodeLimit", "nodes"));
        }
        Ok(())
    }
}

enum Work<'a> {
    Group {
        group: &'a usvg::Group,
        parent_ts: Transform,
        iso_depth: usize,
        inside_pattern: bool,
        count: bool,
    },
    Node {
        node: &'a usvg::Node,
        parent_ts: Transform,
        iso_depth: usize,
        inside_pattern: bool,
    },
}

fn group_layer_area(
    group: &usvg::Group,
    transform: Transform,
    state: &State,
    filtered: bool,
) -> SvgResult<f64> {
    let Some(layer) = group.layer_bounding_box() else {
        return Ok(0.0);
    };
    let detail = if filtered { "filterLayer" } else { "isolation" };
    let Some(pixel_rect) = layer.transform(transform) else {
        return Err(fail("svgComplexityLimit", detail));
    };
    let width = pixel_rect.width() as f64;
    let height = pixel_rect.height() as f64;
    if !width.is_finite() || !height.is_finite() || width < 0.0 || height < 0.0 {
        return Err(fail("svgComplexityLimit", detail));
    }
    if filtered {
        let area = width * height;
        if area > state.output_pixels * RAW_SVG_MAX_FILTER_LAYER_FACTOR as f64 {
            return Err(fail("svgComplexityLimit", detail));
        }
        return Ok(area);
    }
    let x0 = (pixel_rect.left() as f64).max(0.0);
    let y0 = (pixel_rect.top() as f64).max(0.0);
    let x1 = (pixel_rect.right() as f64).min(state.out_w as f64);
    let y1 = (pixel_rect.bottom() as f64).min(state.out_h as f64);
    if x1 <= x0 || y1 <= y0 {
        return Ok(0.0);
    }
    Ok((x1 - x0) * (y1 - y0))
}

fn push_group_work<'a>(
    stack: &mut Vec<Work<'a>>,
    group: &'a usvg::Group,
    transform: Transform,
    iso_depth: usize,
    inside_pattern: bool,
    state: &mut State,
) -> SvgResult<()> {
    let child_ts = transform.pre_concat(group.transform());
    let mut depth = iso_depth;
    let filtered = !group.filters().is_empty();
    if group.should_isolate() {
        depth += 1;
        if depth > RAW_SVG_MAX_ISOLATION_DEPTH {
            return Err(fail("svgComplexityLimit", "isolation"));
        }
        state.isolation_pixels += group_layer_area(group, child_ts, state, filtered)?;
        if state.isolation_pixels > state.output_pixels * RAW_SVG_MAX_ISOLATED_LAYER_FACTOR as f64 {
            return Err(fail("svgComplexityLimit", "isolation"));
        }
    }
    if filtered {
        let mut units = 0usize;
        for filter in group.filters() {
            units = units.saturating_add(filter.nodes().len().max(1));
        }
        state.filter_units = state.filter_units.saturating_add(units);
        if state.filter_units > RAW_SVG_MAX_FILTER_WORK_UNITS {
            return Err(fail("svgComplexityLimit", "filter"));
        }
    }
    if let Some(mut clip) = group.clip_path() {
        let mut steps = 0usize;
        loop {
            steps += 1;
            if steps > 65 {
                return Err(fail("svgComplexityLimit", "clip"));
            }
            stack.push(Work::Group {
                group: clip.root(),
                parent_ts: child_ts.pre_concat(clip.transform()),
                iso_depth: depth,
                inside_pattern,
                count: false,
            });
            match clip.clip_path() {
                Some(next) => clip = next,
                None => break,
            }
        }
    }
    if let Some(mut mask) = group.mask() {
        let mut steps = 0usize;
        loop {
            steps += 1;
            if steps > 65 {
                return Err(fail("svgComplexityLimit", "mask"));
            }
            stack.push(Work::Group {
                group: mask.root(),
                parent_ts: child_ts,
                iso_depth: depth,
                inside_pattern,
                count: false,
            });
            match mask.mask() {
                Some(next) => mask = next,
                None => break,
            }
        }
    }
    for child in group.children().iter().rev() {
        stack.push(Work::Node {
            node: child,
            parent_ts: child_ts,
            iso_depth: depth,
            inside_pattern,
        });
    }
    Ok(())
}

fn push_pattern_work<'a>(
    stack: &mut Vec<Work<'a>>,
    paint: &'a Paint,
    parent_ts: Transform,
    iso_depth: usize,
    inside_pattern: bool,
    state: &mut State,
) -> SvgResult<()> {
    let Paint::Pattern(pattern) = paint else {
        return Ok(());
    };
    if inside_pattern {
        return Err(fail("svgComplexityLimit", "pattern"));
    }
    let rect = pattern.rect();
    let (sx, sy) = parent_ts.pre_concat(pattern.transform()).get_scale();
    let tile_w = (rect.width() as f64 * sx as f64).round();
    let tile_h = (rect.height() as f64 * sy as f64).round();
    if !tile_w.is_finite() || !tile_h.is_finite() || tile_w < 0.0 || tile_h < 0.0 {
        return Err(fail("svgComplexityLimit", "pattern"));
    }
    let area = tile_w * tile_h;
    if area > state.output_pixels || state.pattern_pixels + area > state.output_pixels {
        return Err(fail("svgComplexityLimit", "pattern"));
    }
    state.pattern_pixels += area;
    if tile_w >= 1.0 && tile_h >= 1.0 {
        let scale_x = (tile_w as f32) / rect.width();
        let scale_y = (tile_h as f32) / rect.height();
        if !scale_x.is_finite() || !scale_y.is_finite() || scale_x <= 0.0 || scale_y <= 0.0 {
            return Err(fail("svgComplexityLimit", "pattern"));
        }
        stack.push(Work::Group {
            group: pattern.root(),
            parent_ts: Transform::from_scale(scale_x, scale_y),
            iso_depth,
            inside_pattern: true,
            count: false,
        });
    }
    Ok(())
}

/// Validates the resolved tree against every post-conversion cap.
pub(crate) fn guard_tree(tree: &usvg::Tree, out_w: u32, out_h: u32) -> SvgResult<()> {
    let (width, height) = raw_size(tree)?;
    if out_w == 0 || out_h == 0 || out_w as u64 * out_h as u64 > RAW_SVG_MAX_PIXELS {
        return Err(fail("svgOutputTooLarge", "output"));
    }
    let mut state = State {
        nodes: 0,
        images: 0,
        image_pixels: 0.0,
        filter_units: 0,
        isolation_pixels: 0.0,
        pattern_pixels: 0.0,
        output_pixels: out_w as f64 * out_h as f64,
        out_w: out_w as f32,
        out_h: out_h as f32,
    };
    let root_ts = Transform::from_scale(out_w as f32 / width, out_h as f32 / height);
    let mut stack = vec![Work::Group {
        group: tree.root(),
        parent_ts: root_ts,
        iso_depth: 0,
        inside_pattern: false,
        count: false,
    }];
    while let Some(work) = stack.pop() {
        match work {
            Work::Group {
                group,
                parent_ts,
                iso_depth,
                inside_pattern,
                count,
            } => {
                if count {
                    state.bump_node()?;
                }
                push_group_work(
                    &mut stack,
                    group,
                    parent_ts,
                    iso_depth,
                    inside_pattern,
                    &mut state,
                )?;
            }
            Work::Node {
                node,
                parent_ts,
                iso_depth,
                inside_pattern,
            } => match node {
                Node::Group(group) => stack.push(Work::Group {
                    group,
                    parent_ts,
                    iso_depth,
                    inside_pattern,
                    count: true,
                }),
                Node::Path(path) => {
                    state.bump_node()?;
                    for paint in [
                        path.fill().map(|fill| fill.paint()),
                        path.stroke().map(|stroke| stroke.paint()),
                    ]
                    .into_iter()
                    .flatten()
                    {
                        push_pattern_work(
                            &mut stack,
                            paint,
                            parent_ts,
                            iso_depth,
                            inside_pattern,
                            &mut state,
                        )?;
                    }
                }
                Node::Image(image) => {
                    state.bump_node()?;
                    state.images += 1;
                    if state.images > RAW_SVG_MAX_IMAGE_NODES {
                        return Err(fail("svgImageRejected", "imageNodes"));
                    }
                    match image.kind() {
                        ImageKind::PNG(_) | ImageKind::JPEG(_) => {}
                        _ => return Err(fail("svgImageRejected", "imageKind")),
                    }
                    let w = image.size().width() as f64;
                    let h = image.size().height() as f64;
                    if !w.is_finite()
                        || !h.is_finite()
                        || w <= 0.0
                        || h <= 0.0
                        || w > RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE as f64
                        || h > RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE as f64
                    {
                        return Err(fail("svgImageRejected", "imageSize"));
                    }
                    state.image_pixels += w * h;
                    if state.image_pixels > RAW_SVG_MAX_EMBEDDED_IMAGE_PIXELS as f64 {
                        return Err(fail("svgImageRejected", "imagePixels"));
                    }
                }
                Node::Text(text) => {
                    state.bump_node()?;
                    stack.push(Work::Group {
                        group: text.flattened(),
                        parent_ts,
                        iso_depth,
                        inside_pattern,
                        count: false,
                    });
                }
            },
        }
    }
    Ok(())
}
