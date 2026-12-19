use super::*;
use base64::Engine;

fn validate_svg(svg: &str) -> SvgResult<String> {
    let bytes = svg.as_bytes();
    let url = format!(
        "{RAW_SVG_DATA_URL_PREFIX}{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    );
    let digest = Sha256::digest(bytes);
    let mut sha = String::with_capacity(64);
    for byte in digest {
        sha.push_str(&format!("{byte:02x}"));
    }
    validate_data_url(&url, &sha)
}

fn error(svg: &str) -> (String, String) {
    match validate_svg(svg) {
        Ok(_) => ("ok".to_string(), String::new()),
        Err(err) => (err.code.to_string(), err.detail),
    }
}

const DOC_NS: &str = r###"xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="http://www.w3.org/2000/svg" width="100" height="100""###;

fn doc(body: &str) -> String {
    format!(r###"<svg {DOC_NS}>{body}</svg>"###)
}

fn href_error(body: &str) -> (String, String) {
    error(&doc(body))
}

fn chain_defs(tag: &str, prefix: &str, depth: usize, href_attr: &str) -> String {
    let extra = if tag == "pattern" {
        r###" width="4" height="4""###
    } else {
        ""
    };
    let mut defs = String::new();
    for i in 0..=depth {
        let id = format!("{prefix}{i}");
        if i < depth {
            let target = format!("{prefix}{}", i + 1);
            defs.push_str(&format!(
                r###"<{tag} id="{id}" {href_attr}="#{target}"{extra}/>"###
            ));
        } else {
            defs.push_str(&format!(r###"<{tag} id="{id}"{extra}/>"###));
        }
    }
    defs
}

#[test]
fn convolve_order_is_bounded_in_every_usvg_attribute_namespace() {
    for prefix in ["", "svg:", "xlink:", "xml:"] {
        for order in ["4 2", "2 4", "7 7", "3", "3 3 3", "a b", "0 3"] {
            let body = format!(
                r###"<defs><filter id="f"><feConvolveMatrix {prefix}order="{order}" kernelMatrix="1"/></filter></defs>"###
            );
            assert_eq!(
                error(&doc(&body)),
                (
                    "svgComplexityLimit".to_string(),
                    "feConvolveMatrix".to_string()
                ),
                "{prefix}order={order}"
            );
        }
        for order in ["3 3", "1 2"] {
            let body = format!(
                r###"<defs><filter id="f"><feConvolveMatrix {prefix}order="{order}" kernelMatrix="1"/></filter></defs>"###
            );
            assert!(validate_svg(&doc(&body)).is_ok(), "{prefix}order={order}");
        }
    }
    let conflicting = r###"<defs><filter id="f"><feConvolveMatrix order="2 2" xml:order="4 4" kernelMatrix="1"/></filter></defs>"###;
    assert_eq!(
        error(&doc(conflicting)),
        (
            "svgComplexityLimit".to_string(),
            "feConvolveMatrix".to_string()
        )
    );
}

#[test]
fn style_direct_text_is_concatenated_before_css_url_and_import_checks() {
    for (body, detail) in [
        (
            r###"<style>.a{fill:u<!--x-->rl(https://example.com/x)}</style><rect class="a" width="1" height="1"/>"###,
            "url",
        ),
        (
            r###"<style>@im<!--x-->port "https://example.com/x.css";</style>"###,
            "import",
        ),
        (
            r###"<style>.a{fill:u<!--x-->rl(f<!--y-->ile:///tmp/x)}</style>"###,
            "url",
        ),
    ] {
        assert_eq!(
            href_error(body),
            ("svgExternalReference".to_string(), detail.to_string()),
            "{body}"
        );
    }
    for body in [
        r###"<style>.a{fill:u<!--x-->rl(#g)}</style><defs><linearGradient id="g"/></defs><rect class="a" width="1" height="1"/>"###,
        r###"<style>.a{fill:#f00;<!--c-->stroke:#0f0}</style><rect class="a" width="1" height="1"/>"###,
    ] {
        assert!(validate_svg(&doc(body)).is_ok(), "{body}");
    }
}

#[test]
fn href_chains_accept_normal_links_and_bound_depth_for_all_resource_kinds() {
    for tag in ["linearGradient", "radialGradient", "pattern", "filter"] {
        for href_attr in ["href", "xlink:href"] {
            let two = chain_defs(tag, "n", 2, href_attr);
            assert!(
                validate_svg(&doc(&format!("<defs>{two}</defs>"))).is_ok(),
                "{tag} {href_attr}"
            );
        }
        let max = chain_defs(tag, "n", RAW_SVG_MAX_HREF_CHAIN_DEPTH, "href");
        assert!(
            validate_svg(&doc(&format!("<defs>{max}</defs>"))).is_ok(),
            "{tag} at cap"
        );
        let over = chain_defs(tag, "n", RAW_SVG_MAX_HREF_CHAIN_DEPTH + 1, "xlink:href");
        assert_eq!(
            href_error(&format!("<defs>{over}</defs>")),
            ("svgComplexityLimit".to_string(), "href".to_string()),
            "{tag} over cap"
        );
    }
}

#[test]
fn href_cycles_and_ambiguous_chain_ids_are_rejected() {
    for body in [
        r###"<defs><linearGradient id="a" href="#b"/><linearGradient id="b" href="#a"/></defs>"###,
        r###"<defs><linearGradient id="a" xlink:href="#a"/></defs>"###,
        r###"<defs><pattern id="p" href="#q" width="4" height="4"/><pattern id="q" xlink:href="#p" width="4" height="4"/></defs>"###,
        r###"<defs><filter id="f" href="#h"/><filter id="h" href="#f"/></defs>"###,
        r###"<defs><linearGradient id="g" href="#h"/><linearGradient id="g"/></defs>"###,
    ] {
        assert_eq!(
            href_error(body),
            ("svgComplexityLimit".to_string(), "href".to_string()),
            "{body}"
        );
    }
}

#[test]
fn href_total_traversal_budget_bounds_many_short_chains() {
    let depth = RAW_SVG_MAX_HREF_CHAIN_DEPTH;
    let per_chain = depth * (depth + 1) / 2;
    let max_chains = RAW_SVG_MAX_HREF_TRAVERSALS / per_chain;
    let mut accepted = String::new();
    for chain in 0..max_chains {
        accepted.push_str(&chain_defs(
            "linearGradient",
            &format!("c{chain}_"),
            depth,
            "href",
        ));
    }
    assert!(
        validate_svg(&doc(&format!("<defs>{accepted}</defs>"))).is_ok(),
        "worst allowed traversal total should pass"
    );
    let rejected = format!(
        "{accepted}{}",
        chain_defs("linearGradient", "over_", depth, "href")
    );
    assert_eq!(
        href_error(&format!("<defs>{rejected}</defs>")),
        ("svgComplexityLimit".to_string(), "href".to_string())
    );
}
