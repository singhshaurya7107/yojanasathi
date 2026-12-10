import { useEffect, useState } from 'react';
import { schemePath, idFromPath } from './slug.js';

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const DOCS_KEY = 'ys_checked_docs';
const T = {
  en: { home: 'All schemes', who: 'Who can apply', docs: 'Documents you need', last: 'Last date', listen: 'Listen', stop: 'Stop', share: 'Share on WhatsApp', open: 'Open application website', check: 'Check details on this website before applying. Never pay anyone to apply for you.', gone: 'This scheme is no longer listed.', wait: 'Loading…', fail: 'Could not load. Check your internet and reload.' },
  hi: { home: 'सभी योजनाएं', who: 'कौन आवेदन कर सकता है', docs: 'ज़रूरी कागज़', last: 'आखिरी तारीख', listen: 'सुनें', stop: 'रोकें', share: 'WhatsApp पर भेजें', open: 'आवेदन वेबसाइट खोलें', check: 'आवेदन से पहले इस वेबसाइट पर जानकारी जांचें। आवेदन के लिए किसी को पैसे न दें।', gone: 'यह योजना अब सूची में नहीं है।', wait: 'खुल रहा है…', fail: 'नहीं खुला। इंटरनेट जांचकर दोबारा खोलें।' }
};
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

export default function SchemePage() {
  const id = idFromPath(window.location.pathname);
  const [s, setS] = useState(window.__SCHEME__ || null);
  const [status, setStatus] = useState(id ? 'wait' : 'gone');
  const [lang, setLang] = useState(() => read('ys_lang', 'en'));
  const [checked, setChecked] = useState(() => read(DOCS_KEY, {}));
  const [speaking, setSpeaking] = useState(false);
  const t = T[lang];

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', localStorage.getItem('ys_theme') || 'light');
    if (id) fetch(`${API}/api/schemes/${id}`).then(async r => {
      if (r.status === 404) { setS(null); setStatus('gone'); }
      else if (r.ok) setS(await r.json());
      else setStatus('fail');
    }).catch(() => setStatus('fail'));
    return () => window.speechSynthesis?.cancel();
  }, [id]);

  if (!s) return <main className="ys-detail"><p>{t[status]}</p><a href="/">{t.home}</a></main>;

  const e = s.eligibility || {};
  const docs = e.requiredDocuments || [];
  const link = /^https?:\/\//i.test(s.link) ? s.link : null;
  const host = (() => { try { return link ? new URL(link).hostname : ''; } catch { return ''; } })();
  const who = [e.state, e.minAge && `Age ${e.minAge}+`, e.maxAge && `Age up to ${e.maxAge}`, ...(e.eligibleRoles || [])].filter(Boolean).join(', ');
  const toggle = d => setChecked(prev => {
    const next = { ...prev, [`${s.id}::${d}`]: !prev[`${s.id}::${d}`] };
    localStorage.setItem(DOCS_KEY, JSON.stringify(next));
    return next;
  });
  const listen = () => {
    window.speechSynthesis.cancel();
    if (speaking) return setSpeaking(false);
    const u = new SpeechSynthesisUtterance([s.title, s.description, ...docs].join('. '));
    u.lang = /[\u0900-\u097F]/.test(s.description) ? 'hi-IN' : 'en-IN';
    u.onend = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
    setSpeaking(true);
  };
  const share = `https://wa.me/?text=${encodeURIComponent(`${s.title}\n${window.location.origin}${schemePath(s)}`)}`;

  return (
    <main className="ys-detail">
      <nav><a href="/">{t.home}</a><button className="ys-btn" onClick={() => { const l = lang === 'en' ? 'hi' : 'en'; setLang(l); localStorage.setItem('ys_lang', JSON.stringify(l)); }}>{lang === 'en' ? 'हिंदी' : 'English'}</button></nav>
      <h1>{s.title}</h1>
      {'speechSynthesis' in window && <button className="ys-btn" onClick={listen}>🔊 {speaking ? t.stop : t.listen}</button>}
      <p>{s.description}</p>
      {e.deadline && <p><strong>{t.last}: {e.deadline}</strong></p>}
      {who && <><h2>{t.who}</h2><p>{who}</p></>}
      {docs.length > 0 && <><h2>{t.docs}</h2>{docs.map(d => <label key={d}><input type="checkbox" checked={!!checked[`${s.id}::${d}`]} onChange={() => toggle(d)} />{d}</label>)}</>}
      {link && <><a className="ys-btn ys-btn-primary" href={link} target="_blank" rel="noopener noreferrer">{t.open}</a><small>{host ? `${host}. ` : ''}{t.check}</small></>}
      <a className="ys-btn" href={share} target="_blank" rel="noopener noreferrer">{t.share}</a>
    </main>
  );
}
