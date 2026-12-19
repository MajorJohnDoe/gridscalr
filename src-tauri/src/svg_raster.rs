//! Bounded native raw SVG renderer and Tauri commands (ADR 0021, Phase 2).
//!
//! The only code that parses raw SVG bytes is this module and its guards:
//! - `svg_raw_guard` gates the opaque data URL, hash, prolog, entities and
//!   physical document (scripts, external references, image policy, filters);
//! - `svg_raw_paint` applies the Rust-only paint default pre-pass;
//! - `svg_raw_limits` bounds the resolved usvg tree before allocation;
//! - this module owns the bundled Liberation Sans 2.1.5 font database, the
//!   bounded image/font resolvers, single-flight render mutex, panic
//!   containment, PNG output and the two async commands.
//!
//! No path is accepted, no network or filesystem resolver exists, and both
//! commands run CPU work on a blocking worker thread.

use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, OnceLock};

use resvg::tiny_skia::{Pixmap, Transform};
use resvg::usvg::{self, ImageHrefResolver, ImageKind};

use crate::commands::CommandError;
use crate::svg_raw_guard::{fail, validate_data_url, SvgResult, RAW_SVG_MAX_IMAGE_NODES};
use crate::svg_raw_limits::{
    guard_tree, inspect_output, intrinsic_size, render_output, RAW_SVG_MAX_EMBEDDED_IMAGE_PIXELS,
    RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE,
};
use crate::svg_raw_paint::rewrite_paint;

pub(crate) const RAW_SVG_MAX_PNG_BYTES: usize = 33_554_432;
pub(crate) const RAW_SVG_RENDERER_VERSION: &str = "resvg-0.51.0-liberation-2.1.5-1";

const LIBERATION_REGULAR: &[u8] = include_bytes!("../assets/fonts/LiberationSans-Regular.ttf");
const LIBERATION_BOLD: &[u8] = include_bytes!("../assets/fonts/LiberationSans-Bold.ttf");
const LIBERATION_ITALIC: &[u8] = include_bytes!("../assets/fonts/LiberationSans-Italic.ttf");
const LIBERATION_BOLD_ITALIC: &[u8] =
    include_bytes!("../assets/fonts/LiberationSans-BoldItalic.ttf");

static FONT_DB: OnceLock<Arc<usvg::fontdb::Database>> = OnceLock::new();
static RENDER_MUTEX: Mutex<()> = Mutex::new(());

fn font_db() -> Arc<usvg::fontdb::Database> {
    FONT_DB
        .get_or_init(|| {
            let mut database = usvg::fontdb::Database::new();
            for data in [
                LIBERATION_REGULAR,
                LIBERATION_BOLD,
                LIBERATION_ITALIC,
                LIBERATION_BOLD_ITALIC,
            ] {
                database.load_font_data(data.to_vec());
            }
            database.set_serif_family("Liberation Sans");
            database.set_sans_serif_family("Liberation Sans");
            database.set_monospace_family("Liberation Sans");
            database.set_cursive_family("Liberation Sans");
            database.set_fantasy_family("Liberation Sans");
            Arc::new(database)
        })
        .clone()
}

#[derive(Default)]
struct ImageState {
    rejected: AtomicBool,
    external: AtomicBool,
    calls: AtomicUsize,
    pixels: AtomicU64,
}

fn validate_image(state: &ImageState, mime: &str, data: Arc<Vec<u8>>) -> Option<ImageKind> {
    let call = state.calls.fetch_add(1, Ordering::SeqCst) + 1;
    if call > RAW_SVG_MAX_IMAGE_NODES {
        return None;
    }
    let lower = mime.to_ascii_lowercase();
    let expected = match lower.as_str() {
        "image/png" => imagesize::ImageType::Png,
        "image/jpeg" | "image/jpg" => imagesize::ImageType::Jpeg,
        _ => return None,
    };
    if imagesize::image_type(data.as_slice()).ok()? != expected {
        return None;
    }
    let size = imagesize::blob_size(data.as_slice()).ok()?;
    let width = size.width as u64;
    let height = size.height as u64;
    if width == 0
        || height == 0
        || width > RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE
        || height > RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE
    {
        return None;
    }
    let pixels = width.checked_mul(height)?;
    if pixels > RAW_SVG_MAX_EMBEDDED_IMAGE_PIXELS {
        return None;
    }
    let total = state
        .pixels
        .fetch_add(pixels, Ordering::SeqCst)
        .saturating_add(pixels);
    if total > RAW_SVG_MAX_EMBEDDED_IMAGE_PIXELS {
        return None;
    }
    Some(match lower.as_str() {
        "image/png" => ImageKind::PNG(data),
        _ => ImageKind::JPEG(data),
    })
}

fn map_usvg_error(error: usvg::Error) -> CommandError {
    match error {
        usvg::Error::ElementsLimitReached => fail("svgNodeLimit", "use"),
        usvg::Error::InvalidSize => fail("svgInvalidSize", "size"),
        usvg::Error::ParsingFailed(inner) => match inner {
            usvg::roxmltree::Error::NodesLimitReached => fail("svgNodeLimit", "use"),
            _ => fail("svgInvalidData", "xml"),
        },
        usvg::Error::NotAnUtf8Str => fail("svgInvalidData", "utf8"),
        usvg::Error::SvgzFeatureNotEnabled | usvg::Error::MalformedGZip => {
            fail("svgInvalidData", "svgz")
        }
    }
}

fn parse_tree(text: &str, state: &Arc<ImageState>) -> SvgResult<usvg::Tree> {
    let doc = crate::svg_raw_guard::parse_xml(text)?;
    let mut options = usvg::Options::default();
    options.resources_dir = None;
    options.dpi = 96.0;
    options.font_family = "Liberation Sans".to_owned();
    options.font_size = 12.0;
    options.languages = vec!["en".to_owned()];
    options.shape_rendering = usvg::ShapeRendering::GeometricPrecision;
    options.text_rendering = usvg::TextRendering::OptimizeLegibility;
    options.image_rendering = usvg::ImageRendering::OptimizeQuality;
    options.max_depth = 64;
    options.style_sheet = None;

    let font = usvg::FontdbResolver::new(font_db);
    let data_state = state.clone();
    let external_state = state.clone();
    let resolvers = usvg::Resolvers {
        image_href: ImageHrefResolver {
            resolve_data: Box::new(move |mime, data, _opts, _resolvers| {
                let result = validate_image(&data_state, mime, data);
                if result.is_none() {
                    data_state.rejected.store(true, Ordering::SeqCst);
                }
                result
            }),
            resolve_string: Box::new(move |_href, _opts, _resolvers| {
                external_state.external.store(true, Ordering::SeqCst);
                None
            }),
        },
        font: &font,
    };
    let result = usvg::Tree::from_xmltree(&doc, &options, &resolvers);
    if state.external.load(Ordering::SeqCst) {
        return Err(fail("svgExternalReference", "image"));
    }
    if state.rejected.load(Ordering::SeqCst) {
        return Err(fail("svgImageRejected", "image"));
    }
    result.map_err(map_usvg_error)
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RawSvgInfo {
    pub width: u32,
    pub height: u32,
    pub renderer: String,
}

pub(crate) fn inspect_svg(data: &str, sha256: &str) -> SvgResult<RawSvgInfo> {
    let text = validate_data_url(data, sha256)?;
    // Exercise the same paint pre-pass validity and rewritten-XML cap as a
    // render so intake cannot store bytes that every render would reject.
    rewrite_paint(&text, "#000000")?;
    let state = Arc::new(ImageState::default());
    let tree = parse_tree(&text, &state)?;
    let (width, height) = intrinsic_size(&tree)?;
    let (out_w, out_h) = inspect_output(&tree)?;
    guard_tree(&tree, out_w, out_h)?;
    Ok(RawSvgInfo {
        width,
        height,
        renderer: RAW_SVG_RENDERER_VERSION.to_owned(),
    })
}

pub(crate) fn render_svg(
    data: &str,
    sha256: &str,
    target_width: u32,
    target_height: u32,
    default_color: &str,
) -> SvgResult<Vec<u8>> {
    let text = validate_data_url(data, sha256)?;
    let rewritten = rewrite_paint(&text, default_color)?;
    let state = Arc::new(ImageState::default());
    let tree = parse_tree(&rewritten, &state)?;
    let (out_w, out_h) = render_output(&tree, target_width, target_height)?;
    guard_tree(&tree, out_w, out_h)?;
    let size = tree.size();
    let intrinsic_w = size.width();
    let intrinsic_h = size.height();
    let mut pixmap = Pixmap::new(out_w, out_h).ok_or_else(|| fail("svgRenderFailed", "alloc"))?;
    resvg::render(
        &tree,
        Transform::from_scale(out_w as f32 / intrinsic_w, out_h as f32 / intrinsic_h),
        &mut pixmap.as_mut(),
    );
    let png = pixmap
        .encode_png()
        .map_err(|_| fail("svgRenderFailed", "encode"))?;
    check_png_size(png.len())?;
    Ok(png)
}

/// Enforces the 32 MiB PNG output cap (separate from the render encode path
/// so the branch can be tested without allocating a huge image).
pub(crate) fn check_png_size(png_bytes: usize) -> SvgResult<()> {
    if png_bytes > RAW_SVG_MAX_PNG_BYTES {
        return Err(fail("svgOutputTooLarge", "png"));
    }
    Ok(())
}

/// Catches panics inside parse/render/encode and turns them into a structured
/// `svgRenderFailed` error; process state (and the render mutex) survives.
pub(crate) fn guard_panics<T>(work: impl FnOnce() -> SvgResult<T>) -> SvgResult<T> {
    match catch_unwind(AssertUnwindSafe(work)) {
        Ok(result) => result,
        Err(_) => Err(fail("svgRenderFailed", "panic")),
    }
}

/// Validates the guard and returns trusted intrinsic size; never allocates a
/// pixmap.
#[tauri::command]
pub async fn svg_inspect_raw(data: String, sha256: String) -> Result<RawSvgInfo, CommandError> {
    let result =
        tauri::async_runtime::spawn_blocking(move || guard_panics(|| inspect_svg(&data, &sha256)))
            .await;
    match result {
        Ok(outcome) => outcome,
        Err(_) => Err(fail("svgRenderFailed", "task")),
    }
}

/// Renders to PNG bytes returned as a binary Tauri response, serialized
/// process-wide with all other renders.
#[tauri::command]
pub async fn svg_render_raw(
    data: String,
    sha256: String,
    target_width: u32,
    target_height: u32,
    default_color: String,
) -> Result<tauri::ipc::Response, CommandError> {
    let result = tauri::async_runtime::spawn_blocking(move || {
        let _lock = RENDER_MUTEX
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        guard_panics(|| render_svg(&data, &sha256, target_width, target_height, &default_color))
    })
    .await;
    match result {
        Ok(Ok(png)) => Ok(tauri::ipc::Response::new(png)),
        Ok(Err(error)) => Err(error),
        Err(_) => Err(fail("svgRenderFailed", "task")),
    }
}

#[cfg(test)]
#[path = "svg_raster_tests.rs"]
mod tests;
