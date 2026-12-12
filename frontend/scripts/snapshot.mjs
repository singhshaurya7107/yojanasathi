import { mkdir, writeFile } from 'node:fs/promises';
import { schemePath } from '../src/slug.js';

const API = process.env.VITE_API_URL || 'https://yojanasathi-qid8.onrender.com';
const SITE = 'https://yojanasathi.ssingh7.workers.dev';
try {
  const res = await fetch(`${API}/api/schemes`, { signal: AbortSignal.timeout(90000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const list = await res.json();
  await mkdir('dist/data/s', { recursive: true });
  await Promise.all(list.map(s => writeFile(`dist/data/s/${s.id}.json`, JSON.stringify(s))));
  // Bundled offline catalog for instant zero-blank-screen Android & PWA offline mode
  await writeFile('dist/data/offline-catalog.json', JSON.stringify(list));
  const urls = ['/', ...list.map(schemePath)].map(p => `<url><loc>${SITE}${p}</loc></url>`).join('');
  await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
  await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
  console.log(`Snapshot: ${list.length} schemes (+ offline-catalog.json)`);
} catch (e) {
  console.warn('Snapshot skipped:', e.message);
}
