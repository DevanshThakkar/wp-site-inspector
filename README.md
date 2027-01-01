# WP Site Inspector

A small Chrome extension that shows how the site in your current tab is built. Click the icon and you get the WordPress version, theme, page builder, plugins, cache setup, SEO basics and security headers in one panel.

I built it because the first ten minutes of most WordPress jobs go to the same questions: which builder, which cache plugin, is the page cache actually hitting, is the child theme real. This answers them without opening DevTools.

## What it shows

| Area | Details |
|---|---|
| Platform | WordPress yes or no, version, theme and child theme, WooCommerce |
| Page builder | Elementor, Divi, Bricks, Beaver Builder, WPBakery, Oxygen, Breakdance, Thrive Architect, Brizy, block editor |
| SEO plugin | Yoast SEO, Rank Math, All in One SEO, SEOPress, The SEO Framework, Slim SEO |
| Cache and speed | LiteSpeed Cache, WP Rocket, W3 Total Cache, WP Super Cache, WP Fastest Cache, Autoptimize, Perfmatters, NitroPack, SiteGround Speed Optimizer, FlyingPress, Hummingbird, Breeze, Jetpack Boost, Cache Enabler |
| Server | Hosting and CDN hints (Cloudflare, LiteSpeed, SiteGround, Hostinger, Kinsta, WP Engine and more), page cache HIT or MISS, compression |
| SEO basics | Title and length, meta description length, H1, canonical, noindex, lang, OG image, schema types, images without alt |
| Page weight | Compressed size and request count |
| Security headers | HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy |

**Copy report** puts the whole result on your clipboard as plain text, ready for a ticket or a client email.

## How detection works

It reads signals that only the site's code produces:

- asset paths (`/wp-content/plugins/{slug}/`, `/wp-content/themes/{slug}/`), including escaped paths inside inline JSON
- HTML comments left by plugins (for example "Page optimized by LiteSpeed Cache")
- generator meta tags and body classes (`wp-theme-*`, `wp-child-theme-*`, builder classes)
- the response headers of the page, from one re-request to the same URL

It never reads visible page text. A blog post that mentions WP Rocket 91 times does not report WP Rocket (tested on a real WP Rocket tutorial).

## Install

From source, until the Chrome Web Store listing is live:

1. Download or clone this repo.
2. Open `chrome://extensions` and switch on **Developer mode**.
3. Click **Load unpacked** and pick the repo folder.
4. Open any site and click the extension icon.

## Privacy

- Permissions: `activeTab` and `scripting` only. It can read the tab you click on, and only when you click.
- No data leaves your browser. No analytics, no remote code, no external requests apart from the one re-request to the page you are already on.

## Limits

- Only plugins that load files on the current page show up. Admin-only plugins, and plugins that a cache or optimisation plugin has merged into one file, stay invisible.
- The version is hidden on many hardened sites. When there is no generator tag, the version is an estimate from core asset versions.
- If you are logged in to the site, cache results show your logged-in view. Use a private window to see what visitors get.
- Chrome blocks extensions on some pages, such as the Chrome Web Store and `chrome://` pages.

## Development

```bash
npm install   # jsdom, for tests only
npm test
```

`inspect.js` holds all detection logic in one function, `wpsiInspect()`, which Chrome runs in the tab. `test/detect.test.js` has fixture tests for the false positives found on real sites. Pull requests with new detections are welcome; please add a fixture that proves it does not fire on plain text.

## Author

Made by Devansh Thakkar, a freelance WordPress developer in Surat, India. If the report shows a slow or misconfigured cache and you want it fixed, that is the kind of work I do as [WordPress speed optimization](https://devanshthakkar.com/services/wordpress-speed-optimization/).

## Licence

[MIT](LICENSE)
