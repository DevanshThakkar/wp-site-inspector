# Changelog

## 1.0.0 (2027-01-01)

First public release.

- Detects WordPress and its version (generator tag, or estimated from core asset versions while skipping bundled jQuery and React versions).
- Theme and child theme from the `wp-theme-*` and `wp-child-theme-*` body classes, with an asset path fallback.
- Page builders: Elementor, Divi, Bricks, Beaver Builder, WPBakery, Oxygen, Breakdance, Thrive Architect, Brizy, block editor.
- WooCommerce, SEO plugins (Yoast, Rank Math, AIOSEO, SEOPress, The SEO Framework, Slim SEO) and 14 cache and speed plugins.
- Hosting and CDN hints, page cache HIT or MISS, compression, six security headers.
- SEO basics: title, meta description, H1, canonical, noindex, lang, OG image, schema types, images without alt.
- Page weight from compressed sizes, so a warm browser cache does not hide it.
- Copy report button. Light and dark mode.
- Fixture tests (`npm test`) for the false positives found while testing on real sites: the `hello-elementor-default` body class no longer reports Elementor, and article text that names a plugin never counts as detection.
