// Fixture tests for inspect.js. Run: npm test (needs jsdom, dev only).
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'inspect.js'), 'utf8');

async function run(html) {
  const dom = new JSDOM(html, { url: 'https://example.test/', runScripts: 'outside-only' });
  const w = dom.window;
  w.fetch = () => Promise.reject(new Error('offline test'));
  w.eval(src.replace(/if \(typeof module[\s\S]*$/, '') + '; window.__r = wpsiInspect();');
  return JSON.parse(JSON.stringify(await w.__r)); // plain objects from the jsdom realm
}

const cases = [
  {
    name: 'hello-elementor-default body class is not Elementor; body classes give parent and child theme',
    html: `<html><head><link rel="stylesheet" href="/wp-content/themes/my-child/style.css?ver=1"></head>
      <body class="home wp-theme-hello-elementor wp-child-theme-my-child hello-elementor-default"><h1>Hi</h1></body></html>`,
    check: (r) => {
      assert.deepStrictEqual(r.builders, []);
      assert.strictEqual(r.theme.theme, 'hello-elementor');
      assert.strictEqual(r.theme.childTheme, 'my-child');
      assert.strictEqual(r.wordpress.detected, true);
    },
  },
  {
    name: 'article text that mentions WP Rocket and Yoast SEO does not detect them',
    html: `<html><head><script src="/wp-includes/js/jquery/jquery.min.js?ver=3.7.1"></script>
      <link rel="stylesheet" href="/wp-includes/css/dist/block-library/style.min.css?ver=6.8.2"></head>
      <body><p>We removed WP Rocket and Yoast SEO and switched to LiteSpeed Cache.</p></body></html>`,
    check: (r) => {
      assert.deepStrictEqual(r.speedPlugins, []);
      assert.deepStrictEqual(r.seoPlugins, []);
      assert.strictEqual(r.wordpress.version, '6.8.2');
    },
  },
  {
    name: 'real plugin signals: Elementor, WooCommerce, Rank Math comment, LiteSpeed comment, escaped JSON paths',
    html: `<html><head><!-- Search Engine Optimization by Rank Math - https://rankmath.com/ -->
      <link rel="stylesheet" href="/wp-content/plugins/elementor/assets/css/frontend.min.css">
      <script>var wc={"url":"https:\\/\\/example.test\\/wp-content\\/plugins\\/woocommerce\\/assets\\/"};</script></head>
      <body class="woocommerce-page elementor-default"><div data-elementor-type="wp-page"></div>
      <!-- Page optimized by LiteSpeed Cache @2027-01-01 --></body></html>`,
    check: (r) => {
      assert.deepStrictEqual(r.builders, ['Elementor']);
      assert.strictEqual(r.woocommerce, true);
      assert.deepStrictEqual(r.seoPlugins, ['Rank Math']);
      assert.deepStrictEqual(r.speedPlugins, ['LiteSpeed Cache']);
      assert.ok(r.plugins.includes('woocommerce'));
    },
  },
  {
    name: 'non-WordPress page reports nothing WordPress related',
    html: `<html lang="en"><head><title>Plain</title><script src="/static/app.js"></script></head><body><h1>x</h1><img src="a.png"></body></html>`,
    check: (r) => {
      assert.strictEqual(r.wordpress.detected, false);
      assert.deepStrictEqual(r.builders, []);
      assert.strictEqual(r.seoBasics.imagesWithoutAlt, 1);
      assert.ok(r.headerNote);
    },
  },
];

(async () => {
  let failed = 0;
  for (const c of cases) {
    try { c.check(await run(c.html)); console.log('ok   ' + c.name); }
    catch (e) { failed++; console.log('FAIL ' + c.name + '\n     ' + e.message); }
  }
  process.exit(failed ? 1 : 0);
})();
