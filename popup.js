/* WP Site Inspector popup. Runs wpsiInspect() (inspect.js) in the active tab and renders the result.
 * Page values are inserted with textContent only, never innerHTML. */
const out = document.getElementById('out');
const copyBtn = document.getElementById('copy');
let reportText = '';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
};

function section(title, rows) {
  const frag = document.createDocumentFragment();
  frag.appendChild(el('h2', null, title));
  const dl = el('dl');
  rows.forEach(([label, value, cls]) => {
    dl.appendChild(el('dt', null, label));
    const dd = el('dd', cls || null);
    if (Array.isArray(value)) {
      if (!value.length) { dd.textContent = 'none seen'; dd.className = 'muted'; }
      else {
        const wrap = el('div', 'chips');
        value.forEach((v) => wrap.appendChild(el('span', 'chip', v)));
        dd.appendChild(wrap);
      }
    } else {
      dd.textContent = value === null || value === undefined || value === '' ? 'not found' : String(value);
      if (value === null || value === undefined || value === '') dd.className = 'muted';
    }
    dl.appendChild(dd);
  });
  frag.appendChild(dl);
  reportText += '\n' + title.toUpperCase() + '\n' + rows.map(([l, v]) => '- ' + l + ': ' + (Array.isArray(v) ? (v.join(', ') || 'none seen') : (v === null || v === undefined || v === '' ? 'not found' : v))).join('\n') + '\n';
  return frag;
}

const lenClass = (n, lo, hi) => (n === 0 ? 'bad' : (n < lo || n > hi ? 'warn' : 'ok'));

function render(r) {
  out.textContent = '';
  reportText = 'WP Site Inspector report\n' + r.url + '\n' + r.checkedAt + '\n';
  const wp = r.wordpress;

  out.appendChild(section('Platform', [
    ['WordPress', wp.detected ? 'Yes' : 'Not detected', wp.detected ? 'ok' : 'muted'],
    ['Version', wp.version ? wp.version + ' (' + wp.versionSource + ')' : (wp.detected ? 'hidden' : null)],
    ['Theme', r.theme.theme],
    ['Child theme', r.theme.childTheme],
    ['Page builder', r.builders],
    ['WooCommerce', r.woocommerce ? 'Yes' : 'No'],
    ['SEO plugin', r.seoPlugins],
    ['Cache / speed', r.speedPlugins],
  ]));

  out.appendChild(section('Server and cache', [
    ['Hosting / CDN', r.hosting],
    ['Server', r.server],
    ['PHP / powered by', r.poweredBy],
    ['Page cache', r.cacheHit, r.cacheHit && r.cacheHit.startsWith('HIT') ? 'ok' : 'warn'],
    ['Compression', r.compression || 'none', /^(br|gzip|zstd|deflate)$/i.test(r.compression || '') ? 'ok' : 'warn'],
  ]));
  if (r.loggedIn) out.appendChild(el('p', 'note', 'You are logged in to this site, so cache results show the logged-in view. Check again in a private window for what visitors get.'));
  if (r.headerNote) out.appendChild(el('p', 'note', r.headerNote));

  const s = r.seoBasics;
  out.appendChild(section('SEO basics', [
    ['Title', s.title ? s.title + ' (' + s.titleLength + ' chars)' : null, lenClass(s.titleLength, 30, 60)],
    ['Meta description', s.description ? s.descriptionLength + ' chars' : null, lenClass(s.descriptionLength, 120, 160)],
    ['H1', s.h1Count === 1 ? s.h1s[0] : s.h1Count + ' found', s.h1Count === 1 ? 'ok' : 'warn'],
    ['Canonical', s.canonical],
    ['Indexing', s.noindex ? 'noindex' : 'indexable', s.noindex ? 'bad' : 'ok'],
    ['Language', s.lang],
    ['OG image', s.ogImage ? 'set' : null, s.ogImage ? 'ok' : 'warn'],
    ['Schema types', s.schemaTypes],
    ['Images without alt', s.imagesWithoutAlt + ' of ' + s.images, s.imagesWithoutAlt ? 'warn' : 'ok'],
  ]));

  out.appendChild(section('Page weight', [
    ['Compressed size', r.weight.compressedKB + ' KB'],
    ['Requests', r.weight.requests + (r.weight.unknownSize ? ' (' + r.weight.unknownSize + ' cross-origin, size unknown)' : '')],
  ]));

  const sec = Object.entries(r.securityHeaders).map(([k, v]) => [k, v, v === 'present' ? 'ok' : 'warn']);
  out.appendChild(section('Security headers', sec));

  if (r.plugins.length || r.muPlugins.length) {
    out.appendChild(section('Plugins seen in source', [['Plugins', r.plugins], ['Must-use', r.muPlugins]]));
    out.appendChild(el('p', 'note', 'Only plugins that load files on this page show up. Admin-only plugins stay invisible.'));
  }
  copyBtn.disabled = false;
}

copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(reportText.trim());
    copyBtn.textContent = 'Copied';
    setTimeout(() => { copyBtn.textContent = 'Copy report'; }, 1500);
  } catch (e) {
    copyBtn.textContent = 'Copy failed';
  }
});

(async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !/^https?:/.test(tab.url || '')) {
      out.textContent = '';
      out.appendChild(el('p', 'muted', 'Open a normal http or https page, then click the icon again.'));
      return;
    }
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: wpsiInspect });
    if (!res || !res.result) throw new Error('No result from the page.');
    render(res.result);
  } catch (e) {
    out.textContent = '';
    out.appendChild(el('p', 'bad', 'Could not inspect this page: ' + (e && e.message ? e.message : e)));
    out.appendChild(el('p', 'note', 'Chrome blocks extensions on some pages, such as the Chrome Web Store and browser settings.'));
  }
})();
