import { idFromPath, schemePath } from './src/slug.js';

const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isJson = r => r.ok && r.headers.get('content-type')?.includes('json');

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const shell = await env.ASSETS.fetch(new URL('/', url));
    const id = idFromPath(url.pathname);
    if (!id) return shell;
    let s = null;
    try {
      let r = await env.ASSETS.fetch(new URL(`/data/s/${id}.json`, url));
      if (!isJson(r)) r = await fetch(`${env.API_URL}/api/schemes/${id}`, { signal: AbortSignal.timeout(8000) });
      if (isJson(r)) s = await r.json();
    } catch { /* the page retries in the browser */ }
    if (!s) return shell;

    const title = `${s.title} | YojanaSathi`;
    const desc = String(s.description).slice(0, 180);
    const canonical = url.origin + schemePath(s);
    const ogImg = `${url.origin}/hero-banner.png`;
    const meta = Object.entries({ 'og:title': s.title, 'og:description': desc, 'og:url': canonical, 'og:image': ogImg, 'og:type': 'article', 'og:site_name': 'YojanaSathi', 'twitter:card': 'summary_large_image' })
      .map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`).join('');
    const data = JSON.stringify(s).replace(/</g, '\\u003c');
    return new HTMLRewriter()
      .on('title', { element: e => { e.setInnerContent(title); } })
      .on('meta[name="description"], meta[property^="og:"]', { element: e => { e.remove(); } })
      .on('head', { element: e => { e.append(`<meta name="description" content="${esc(desc)}">${meta}<link rel="canonical" href="${esc(canonical)}"><script>window.__SCHEME__=${data}</script>`, { html: true }); } })
      .on('#root', { element: e => { e.setInnerContent(`<h1>${esc(s.title)}</h1><p>${esc(s.description)}</p>`, { html: true }); } })
      .transform(shell);
  }
};
