/*
 * WP Site Inspector - inspection function.
 * Runs inside the inspected tab (chrome.scripting.executeScript) and returns
 * a plain object. It only reads the page and its own response headers.
 * Nothing is sent anywhere.
 *
 * Detection rule: look at asset paths, HTML comments, generator tags, body
 * classes and response headers. Never at visible page text, so an article
 * that mentions "WP Rocket" does not report WP Rocket.
 */
async function wpsiInspect() {
  const doc = document;

  // ---------- raw signals ----------
  const assetUrls = [];
  doc.querySelectorAll('script[src], link[href], img[src], img[srcset], source[srcset], iframe[src]').forEach((el) => {
    ['src', 'href', 'srcset'].forEach((a) => {
      const v = el.getAttribute(a);
      if (v) assetUrls.push(v);
    });
  });
  // Paths inside inline scripts and styles (JSON config often holds plugin URLs).
  // Unescape "\/" so "wp-content\/plugins\/x" matches too.
  const inlineCode = [...doc.querySelectorAll('script:not([src]), style')]
    .map((n) => n.textContent || '')
    .join('\n')
    .replace(/\\\//g, '/');
  const pathText = (assetUrls.join('\n') + '\n' + inlineCode).toLowerCase();

  const comments = [];
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT);
  while (walker.nextNode()) comments.push(walker.currentNode.nodeValue || '');
  const commentText = comments.join('\n').toLowerCase();

  const generators = [...doc.querySelectorAll('meta[name="generator" i]')].map((m) => m.content || '');
  const genText = generators.join('\n').toLowerCase();
  const bodyClass = ((doc.body && doc.body.className) || '') + ' ' + (doc.documentElement.className || '');
  const bodyClassL = typeof bodyClass === 'string' ? bodyClass.toLowerCase() : '';
  const has = (sel) => {
    try { return !!doc.querySelector(sel); } catch (e) { return false; }
  };

  const slugs = (re) => {
    const out = new Set();
    let m;
    while ((m = re.exec(pathText)) !== null) out.add(decodeURIComponent(m[1]));
    return [...out];
  };
  const plugins = slugs(/\/wp-content\/plugins\/([a-z0-9._-]+)\//g);
  const themes = slugs(/\/wp-content\/themes\/([a-z0-9._-]+)\//g);
  const muPlugins = slugs(/\/wp-content\/mu-plugins\/([a-z0-9._-]+)/g);
  const hasPlugin = (...names) => names.some((n) => plugins.includes(n));
  const hasTheme = (...names) => names.some((n) => themes.some((t) => t === n || t.startsWith(n + '-')));

  // ---------- WordPress ----------
  const wpSignals = [];
  if (/\/wp-(content|includes)\//.test(pathText)) wpSignals.push('wp-content / wp-includes paths');
  if (genText.includes('wordpress')) wpSignals.push('generator tag');
  if (has('link[rel="https://api.w.org/"]')) wpSignals.push('REST API link');
  if (has('link[rel="EditURI"]')) wpSignals.push('EditURI link');
  const isWordPress = wpSignals.length > 0;

  let wpVersion = null;
  let wpVersionSource = null;
  const genMatch = genText.match(/wordpress\s+([0-9]+\.[0-9]+(?:\.[0-9]+)?)/);
  if (genMatch) {
    wpVersion = genMatch[1];
    wpVersionSource = 'generator tag';
  } else {
    // Core files carry ?ver={WP version}; bundled libraries (jQuery, React,
    // hoverIntent) carry their own, so skip those and take the most common.
    const counts = {};
    const re = /\/wp-includes\/([^"'\s?]+)\?ver=([0-9]+\.[0-9]+(?:\.[0-9]+)?)(?=["'&\s]|$)/gm;
    let vm;
    while ((vm = re.exec(pathText)) !== null) {
      if (/jquery|vendor\/|hoverintent|imagesloaded|masonry|underscore|backbone|mediaelement|tinymce|clipboard/.test(vm[1])) continue;
      counts[vm[2]] = (counts[vm[2]] || 0) + 1;
    }
    const best = Object.keys(counts).sort((x, y) => counts[y] - counts[x])[0];
    if (best) {
      wpVersion = best;
      wpVersionSource = 'estimated from wp-includes assets';
    }
  }

  // ---------- theme ----------
  // WordPress 6.x+ prints wp-theme-{parent} and wp-child-theme-{child} body classes.
  let theme = null;
  let childTheme = null;
  let themeSource = 'asset paths';
  const bodyTheme = bodyClassL.match(/(?:^|\s)wp-theme-([a-z0-9._-]+)/);
  const bodyChild = bodyClassL.match(/(?:^|\s)wp-child-theme-([a-z0-9._-]+)/);
  const knownParents = ['hello-elementor', 'hello-biz', 'astra', 'generatepress', 'kadence', 'oceanwp', 'divi', 'extra', 'bricks', 'blocksy', 'neve', 'storefront', 'flatsome', 'avada', 'enfold', 'the7', 'betheme', 'salient', 'porto', 'woodmart', 'genesis'];
  if (bodyTheme) {
    theme = bodyTheme[1];
    childTheme = bodyChild ? bodyChild[1] : null;
    themeSource = 'body classes';
  } else if (themes.length === 1) {
    theme = themes[0];
  } else if (themes.length > 1) {
    const parent = themes.find((t) => knownParents.includes(t) || /^twenty/.test(t));
    const child = themes.find((t) => /child/.test(t)) || (parent && themes.length === 2 ? themes.find((t) => t !== parent) : null);
    if (child) {
      childTheme = child;
      theme = themes.find((t) => t !== child) || null;
    } else {
      theme = themes.join(', ');
    }
  }

  // ---------- page builders ----------
  const builders = [];
  const addB = (name, cond) => { if (cond) builders.push(name); };
  addB('Elementor', hasPlugin('elementor', 'elementor-pro') || has('[data-elementor-type]') || /(?:^|\s)elementor-(?:page|default|kit-\d+)(?:\s|$)/.test(bodyClassL));
  addB('Divi', hasTheme('divi') || hasPlugin('divi-builder') || /(?:^|\s)(?:et_divi_theme|et-db|et_pb_pagebuilder_layout)(?:\s|$)/.test(bodyClassL) || has('.et_pb_section'));
  addB('Bricks', hasTheme('bricks') || /(?:^|\s)bricks-is-frontend(?:\s|$)/.test(bodyClassL) || has('[class*="brxe-"]'));
  addB('Beaver Builder', hasPlugin('bb-plugin', 'beaver-builder-lite-version') || /(?:^|\s)fl-builder(?:\s|$)/.test(bodyClassL));
  addB('WPBakery', hasPlugin('js_composer') || has('.vc_row') || /(?:^|\s)wpb-js-composer/.test(bodyClassL));
  addB('Oxygen', hasPlugin('oxygen') || has('.ct-section') || /(?:^|\s)oxygen-body(?:\s|$)/.test(bodyClassL));
  addB('Breakdance', hasPlugin('breakdance') || has('.breakdance') || /(?:^|\s)breakdance(?:\s|$)/.test(bodyClassL));
  addB('Thrive Architect', hasPlugin('thrive-visual-editor') || has('.tve_flt'));
  addB('Brizy', hasPlugin('brizy', 'brizy-pro') || has('.brz-root__container'));
  if (isWordPress && builders.length === 0 && has('[class*="wp-block-"]')) builders.push('Block editor (Gutenberg)');

  // ---------- WooCommerce ----------
  const woo = hasPlugin('woocommerce') || /(^|\s)woocommerce(-page|-js|\s|$)/.test(bodyClassL) || has('.woocommerce, [class*="wc-block-"]');

  // ---------- SEO plugin ----------
  const seo = [];
  const addS = (name, cond) => { if (cond) seo.push(name); };
  addS('Yoast SEO', commentText.includes('yoast seo') || hasPlugin('wordpress-seo', 'wordpress-seo-premium') || has('script.yoast-schema-graph'));
  addS('Rank Math', commentText.includes('rank math') || hasPlugin('seo-by-rank-math', 'seo-by-rank-math-pro') || has('script.rank-math-schema, script.rank-math-schema-pro'));
  addS('All in One SEO', commentText.includes('all in one seo') || hasPlugin('all-in-one-seo-pack', 'all-in-one-seo-pack-pro') || has('script.aioseo-schema'));
  addS('SEOPress', commentText.includes('seopress') || hasPlugin('wp-seopress', 'wp-seopress-pro'));
  addS('The SEO Framework', commentText.includes('the seo framework') || hasPlugin('autodescription'));
  addS('Slim SEO', hasPlugin('slim-seo'));

  // ---------- cache / speed plugins ----------
  const speed = [];
  const addC = (name, cond) => { if (cond) speed.push(name); };
  addC('LiteSpeed Cache', /litespeed cache|page optimized by litespeed/.test(commentText) || hasPlugin('litespeed-cache') || /\/wp-content\/litespeed\//.test(pathText));
  addC('WP Rocket', /wp rocket|this website is like a rocket/.test(commentText) || hasPlugin('wp-rocket') || /\/wp-content\/cache\/(min|busting|background-css)\//.test(pathText) || has('[data-rocket-lazy], script[data-rocket-src], [data-wpr-lazyrender]'));
  addC('W3 Total Cache', /w3 total cache/.test(commentText) || hasPlugin('w3-total-cache'));
  addC('WP Super Cache', /wp-super-cache|wp super cache/.test(commentText) || hasPlugin('wp-super-cache'));
  addC('WP Fastest Cache', /wp fastest cache/.test(commentText) || hasPlugin('wp-fastest-cache') || /\/wp-content\/cache\/wpfc-minified\//.test(pathText));
  addC('Autoptimize', /autoptimize/.test(commentText) || hasPlugin('autoptimize') || /\/wp-content\/cache\/autoptimize\//.test(pathText));
  addC('Perfmatters', hasPlugin('perfmatters') || has('script[data-perfmatters-type]'));
  addC('NitroPack', /nitropack/.test(commentText) || /nitro(cdn|pack)/.test(pathText));
  addC('SiteGround Speed Optimizer', /sg optimizer|siteground optimizer|speed optimizer by siteground/.test(commentText) || hasPlugin('sg-cachepress') || /\/wp-content\/uploads\/siteground-optimizer-assets\//.test(pathText));
  addC('FlyingPress', /flyingpress/.test(commentText) || hasPlugin('flying-press') || /\/wp-content\/cache\/flying-press\//.test(pathText));
  addC('Hummingbird', /hummingbird/.test(commentText) || hasPlugin('hummingbird-performance') || /\/wp-content\/uploads\/hummingbird-assets\//.test(pathText));
  addC('Breeze', /breeze/.test(commentText) || hasPlugin('breeze'));
  addC('Jetpack Boost', hasPlugin('jetpack-boost') || has('#jetpack-boost-critical-css'));
  addC('Cache Enabler', /cache enabler/.test(commentText) || hasPlugin('cache-enabler'));

  // ---------- response headers (re-request of this URL) ----------
  let headers = {};
  let headerNote = null;
  try {
    const res = await fetch(location.href, { method: 'GET', cache: 'no-store', credentials: 'same-origin', redirect: 'follow' });
    res.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
  } catch (e) {
    headerNote = 'Could not re-request the page to read headers (' + (e && e.message ? e.message : 'blocked') + ').';
  }
  const h = (k) => headers[k] || null;

  const hosting = [];
  const addH = (name, cond) => { if (cond) hosting.push(name); };
  const server = h('server');
  addH('Cloudflare', !!h('cf-ray') || /cloudflare/i.test(server || ''));
  addH('LiteSpeed server', /litespeed/i.test(server || '') || !!h('x-litespeed-cache'));
  addH('Nginx', /nginx/i.test(server || ''));
  addH('Apache', /apache/i.test(server || ''));
  addH('SiteGround', !!h('x-proxy-cache') && !!h('x-cache-enabled') || /siteground/i.test(server || ''));
  addH('Hostinger', /hostinger/i.test(h('platform') || '') || !!h('x-hcdn-request-id') || !!h('x-hcdn-cache-status'));
  addH('Kinsta', !!h('x-kinsta-cache') || /kinsta/i.test(h('x-edge-location-klb') || ''));
  addH('WP Engine', !!h('wpe-backend') || /wpengine/i.test(h('x-powered-by') || ''));
  addH('Pressable / WordPress.com', !!h('x-ac') || /wordpress\.com/i.test(h('host-header') || ''));
  addH('Sucuri firewall', !!h('x-sucuri-id') || !!h('x-sucuri-cache'));
  addH('Fastly', !!h('x-served-by') && /cache-/.test(h('x-served-by') || ''));
  addH('Vercel', !!h('x-vercel-id'));
  addH('Netlify', !!h('x-nf-request-id'));
  addH('Amazon CloudFront', !!h('x-amz-cf-id'));

  const cacheHeaders = {};
  ['cf-cache-status', 'x-litespeed-cache', 'x-proxy-cache', 'x-cache', 'x-kinsta-cache', 'x-sucuri-cache', 'x-hcdn-cache-status', 'x-vercel-cache', 'x-nginx-cache', 'x-fastcgi-cache', 'age', 'cache-control']
    .forEach((k) => { if (h(k)) cacheHeaders[k] = h(k); });
  const hitVals = ['cf-cache-status', 'x-litespeed-cache', 'x-proxy-cache', 'x-cache', 'x-kinsta-cache', 'x-sucuri-cache', 'x-hcdn-cache-status', 'x-vercel-cache', 'x-nginx-cache', 'x-fastcgi-cache']
    .map((k) => h(k)).filter(Boolean).join(' ').toLowerCase();
  let cacheHit = null;
  if (hitVals) cacheHit = /\bhit\b/.test(hitVals) ? 'HIT' : (/miss|bypass|dynamic|expired/.test(hitVals) ? 'MISS / BYPASS' : 'unclear');
  if (cacheHit === 'HIT' && /private/.test(hitVals)) cacheHit = 'HIT (private, per-user cache)';
  const loggedIn = /(?:^|\s)(?:logged-in|admin-bar)(?:\s|$)/.test(bodyClassL) || has('#wpadminbar');

  const securityHeaders = {};
  ['strict-transport-security', 'content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'permissions-policy']
    .forEach((k) => { securityHeaders[k] = h(k) ? 'present' : 'missing'; });

  // ---------- SEO basics ----------
  const title = (doc.title || '').trim();
  const descEl = doc.querySelector('meta[name="description" i]');
  const description = descEl ? (descEl.content || '').trim() : null;
  const h1s = [...doc.querySelectorAll('h1')].map((n) => (n.textContent || '').replace(/\s+/g, ' ').trim());
  const canonicalEl = doc.querySelector('link[rel="canonical" i]');
  const robotsEl = doc.querySelector('meta[name="robots" i]');
  const robots = robotsEl ? (robotsEl.content || '') : null;
  const xRobots = h('x-robots-tag');
  const ogImage = doc.querySelector('meta[property="og:image"]');
  const schemaTypes = new Set();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    const t = node['@type'];
    if (t) (Array.isArray(t) ? t : [t]).forEach((x) => schemaTypes.add(String(x)));
    Object.keys(node).forEach((k) => { if (k !== '@context') walk(node[k]); });
  };
  let schemaErrors = 0;
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try { walk(JSON.parse(s.textContent)); } catch (e) { schemaErrors++; }
  });
  const imgs = [...doc.querySelectorAll('img')];
  const imgsNoAlt = imgs.filter((i) => !i.hasAttribute('alt')).length;

  // ---------- page weight ----------
  // encodedBodySize is the compressed size and stays the same when a file
  // comes from the browser cache (transferSize is 0 then). Cross-origin files
  // without Timing-Allow-Origin report 0 and are counted as unknown.
  let bytes = 0;
  let requests = 0;
  let unknownSize = 0;
  try {
    const entries = performance.getEntriesByType('navigation').concat(performance.getEntriesByType('resource'));
    entries.forEach((r) => {
      requests++;
      const size = r.encodedBodySize || r.transferSize || 0;
      if (size) bytes += size;
      else unknownSize++;
    });
  } catch (e) { /* ignore */ }

  return {
    url: location.href,
    checkedAt: new Date().toISOString(),
    wordpress: { detected: isWordPress, signals: wpSignals, version: wpVersion, versionSource: wpVersionSource },
    theme: { theme, childTheme, source: themeSource, allSlugs: themes },
    loggedIn,
    builders,
    woocommerce: woo,
    seoPlugins: seo,
    speedPlugins: speed,
    plugins: plugins.sort(),
    muPlugins,
    generators,
    hosting,
    server,
    poweredBy: h('x-powered-by'),
    cacheHit,
    cacheHeaders,
    compression: h('content-encoding'),
    headerNote,
    seoBasics: {
      title, titleLength: title.length,
      description, descriptionLength: description ? description.length : 0,
      h1Count: h1s.length, h1s: h1s.slice(0, 3),
      canonical: canonicalEl ? canonicalEl.href : null,
      noindex: /noindex/i.test(robots || '') || /noindex/i.test(xRobots || ''),
      robots, xRobots,
      lang: doc.documentElement.getAttribute('lang'),
      ogImage: ogImage ? ogImage.content : null,
      schemaTypes: [...schemaTypes].sort(),
      schemaErrors,
      images: imgs.length, imagesWithoutAlt: imgsNoAlt,
    },
    weight: { compressedKB: Math.round(bytes / 1024), requests, unknownSize },
    securityHeaders,
  };
}

if (typeof module !== 'undefined') module.exports = { wpsiInspect };
