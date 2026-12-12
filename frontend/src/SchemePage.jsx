import { useEffect, useState } from 'react';
import {
  ArrowLeft, Calendar, CheckCircle2, ExternalLink, FileCheck2,
  Globe, Moon, Share2, ShieldAlert, ShieldCheck, Square, Sun, Users, Volume2
} from 'lucide-react';
import { schemePath, idFromPath } from './slug.js';
import { PUBLIC_WEB_ORIGIN, openExternalPortal, shareSchemeNative } from './native.js';

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const DOCS_KEY = 'ys_checked_docs';

const T = {
  en: {
    home: 'All Schemes',
    who: 'Who Can Apply',
    docs: 'Documents Checklist',
    docsSub: 'Tap each document you already have ready',
    ready: (a, b) => `${a} of ${b} ready`,
    last: 'Deadline',
    source: 'Official Portal',
    verified: d => `Verified live ${d}`,
    listen: 'Listen Aloud',
    stop: 'Stop Audio',
    share: 'Share on WhatsApp',
    open: 'Apply on Official Website',
    check: 'Confirm final details on this official portal before applying. Never pay any agent to apply.',
    gone: 'This scheme is no longer active or has been removed.',
    wait: 'Loading scheme details…',
    fail: 'Could not load right now. Please check your internet and reload.',
    openOngoing: 'Open / Ongoing'
  },
  hi: {
    home: 'सभी योजनाएं',
    who: 'कौन आवेदन कर सकता है',
    docs: 'ज़रूरी कागज़ात की सूची',
    docsSub: 'जो कागज़ आपके पास तैयार हैं उन पर टिक करें',
    ready: (a, b) => `${b} में से ${a} तैयार`,
    last: 'आखिरी तारीख',
    source: 'आधिकारिक वेबसाइट',
    verified: d => `जांचा गया: ${d}`,
    listen: 'सुनें (आवाज़ में)',
    stop: 'आवाज़ रोकें',
    share: 'WhatsApp पर भेजें',
    open: 'आधिकारिक वेबसाइट खोलें',
    check: 'आवेदन से पहले इस आधिकारिक वेबसाइट पर पूरी जानकारी जांच लें। आवेदन के लिए किसी को पैसे न दें।',
    gone: 'यह योजना अब सक्रिय नहीं है या हटा दी गई है।',
    wait: 'योजना की जानकारी खुल रही है…',
    fail: 'अभी लोड नहीं हो सका। इंटरनेट जांचकर दोबारा खोलें।',
    openOngoing: 'खुला है / चालू'
  }
};

const read = (k, d) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; }
};

function formatVerifiedDate(iso, lang) {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  const diffDays = Math.floor((Date.now() - dt.getTime()) / 86400000);
  if (diffDays <= 0) return lang === 'hi' ? 'आज' : 'today';
  if (diffDays === 1) return lang === 'hi' ? 'कल' : 'yesterday';
  if (diffDays < 30) return lang === 'hi' ? `${diffDays} दिन पहले` : `${diffDays}d ago`;
  return dt.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function SchemePage() {
  const id = idFromPath(window.location.pathname);
  const [s, setS] = useState(window.__SCHEME__ || null);
  const [status, setStatus] = useState(id ? 'wait' : 'gone');
  const [lang, setLang] = useState(() => read('ys_lang', 'en'));
  const [theme, setTheme] = useState(() => localStorage.getItem('ys_theme') || 'light');
  const [checked, setChecked] = useState(() => read(DOCS_KEY, {}));
  const [speaking, setSpeaking] = useState(false);
  const t = T[lang] || T.en;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ys_theme', theme);
  }, [theme]);

  useEffect(() => {
    if (id) {
      fetch(`${API}/api/schemes/${id}`).then(async r => {
        if (r.status === 404) { setS(null); setStatus('gone'); }
        else if (r.ok) setS(await r.json());
        else setStatus('fail');
      }).catch(() => setStatus('fail'));
    }
    return () => window.speechSynthesis?.cancel();
  }, [id]);

  const toggleLang = () => {
    const next = lang === 'en' ? 'hi' : 'en';
    setLang(next);
    localStorage.setItem('ys_lang', JSON.stringify(next));
  };

  if (!s) {
    return (
      <div className="ys-detail-shell">
        <header className="ys-detail-topbar">
          <a className="ys-detail-back" href="/"><ArrowLeft size={18} /> {t.home}</a>
          <button type="button" className="ys-btn ys-btn-sm" onClick={toggleLang}>{lang === 'en' ? 'हिंदी' : 'English'}</button>
        </header>
        <main className="ys-detail">
          <div className="ys-detail-card" style={{ textAlign: 'center', padding: '36px 20px' }}>
            <p style={{ fontSize: 17, marginBottom: 16 }}>{t[status]}</p>
            <a className="ys-btn ys-btn-primary" href="/">{t.home}</a>
          </div>
        </main>
      </div>
    );
  }

  const e = s.eligibility || {};
  const docs = Array.isArray(e.requiredDocuments) ? e.requiredDocuments : [];
  const readyCount = docs.filter(d => checked[`${s.id}::${d}`]).length;
  const pct = docs.length ? Math.round((readyCount / docs.length) * 100) : 0;
  const link = /^https?:\/\//i.test(s.link || '') ? s.link : null;
  const host = (() => { try { return link ? new URL(link).hostname.replace(/^www\./, '') : ''; } catch { return ''; } })();
  const verifiedLabel = formatVerifiedDate(e.lastVerifiedAt, lang);
  const who = [
    e.state && !['all', 'all india', 'pan india'].includes(String(e.state).trim().toLowerCase()) ? e.state : null,
    e.minAge ? `Age ${e.minAge}+` : null,
    e.maxAge ? `Up to ${e.maxAge} yrs` : null,
    ...(Array.isArray(e.eligibleRoles) ? e.eligibleRoles.map(r => String(r).replace(/_/g, ' ')) : [])
  ].filter(Boolean).join(' • ');

  const toggleDoc = d => setChecked(prev => {
    const next = { ...prev, [`${s.id}::${d}`]: !prev[`${s.id}::${d}`] };
    localStorage.setItem(DOCS_KEY, JSON.stringify(next));
    return next;
  });

  const listen = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (speaking) return setSpeaking(false);
    const u = new SpeechSynthesisUtterance([s.title, s.description, ...docs].join('. '));
    u.lang = /[\u0900-\u097F]/.test(s.description || '') ? 'hi-IN' : 'en-IN';
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
    setSpeaking(true);
  };

  const shareUrl = `https://wa.me/?text=${encodeURIComponent(`${s.title}\n${PUBLIC_WEB_ORIGIN}${schemePath(s)}`)}`;

  return (
    <div className="ys-detail-shell">
      <header className="ys-detail-topbar">
        <a className="ys-detail-back" href="/"><ArrowLeft size={18} /> <span>{t.home}</span></a>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="ys-btn ys-btn-sm" onClick={toggleLang}>
            {lang === 'en' ? 'हिंदी' : 'English'}
          </button>
          <button
            type="button"
            className="ys-btn ys-btn-icon"
            aria-label="Toggle theme"
            onClick={() => setTheme(th => (th === 'dark' ? 'light' : 'dark'))}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      <main className="ys-detail">
        <section className="ys-detail-hero">
          <div className="ys-detail-badges">
            <span className="ys-badge ys-badge-green">{String(s.category || 'scheme').replace(/_/g, ' ')}</span>
            {verifiedLabel ? (
              <span className="ys-badge ys-badge-verified">
                <ShieldCheck size={14} /> {t.verified(verifiedLabel)}
              </span>
            ) : host ? (
              <span className="ys-badge ys-badge-blue">
                <Globe size={14} /> {host}
              </span>
            ) : null}
          </div>

          <h1>{s.title}</h1>
          <p className="ys-detail-desc">{s.description}</p>

          {'speechSynthesis' in window && (
            <button type="button" className={`ys-btn ys-audio-btn ${speaking ? 'is-playing' : ''}`} onClick={listen}>
              {speaking ? <Square size={16} /> : <Volume2 size={18} />}
              <span>{speaking ? t.stop : t.listen}</span>
            </button>
          )}
        </section>

        <section className="ys-detail-facts">
          <div className="ys-fact-tile">
            <span className="ys-fact-label"><Calendar size={15} /> {t.last}</span>
            <strong className="ys-fact-val">{e.deadline || t.openOngoing}</strong>
          </div>
          {host && (
            <div className="ys-fact-tile">
              <span className="ys-fact-label"><Globe size={15} /> {t.source}</span>
              <strong className="ys-fact-val">{host}</strong>
            </div>
          )}
          {who && (
            <div className="ys-fact-tile ys-fact-wide">
              <span className="ys-fact-label"><Users size={15} /> {t.who}</span>
              <strong className="ys-fact-val" style={{ textTransform: 'capitalize' }}>{who}</strong>
            </div>
          )}
        </section>

        {docs.length > 0 && (
          <section className="ys-detail-card">
            <div className="ys-docs-head">
              <div>
                <h2><FileCheck2 size={19} /> {t.docs}</h2>
                <p className="ys-docs-sub">{t.docsSub}</p>
              </div>
              <span className="ys-docs-count">{t.ready(readyCount, docs.length)}</span>
            </div>
            <div className="ys-progress-track" aria-hidden="true">
              <div className="ys-progress-fill" style={{ width: `${pct}%` }} />
            </div>
            <div className="ys-docs-list">
              {docs.map(d => {
                const isDone = !!checked[`${s.id}::${d}`];
                return (
                  <label key={d} className={`ys-doc-row ${isDone ? 'is-done' : ''}`}>
                    <input type="checkbox" checked={isDone} onChange={() => toggleDoc(d)} />
                    <CheckCircle2 size={19} className="ys-doc-check" aria-hidden="true" />
                    <span>{d}</span>
                  </label>
                );
              })}
            </div>
          </section>
        )}

        <section className="ys-detail-actions">
          {link && (
            <a className="ys-btn ys-btn-primary ys-cta-lg" href={link} target="_blank" rel="noopener noreferrer">
              <span>{t.open}</span>
              <ExternalLink size={18} />
            </a>
          )}
          <a className="ys-btn ys-btn-wa ys-cta-lg" href={shareUrl} target="_blank" rel="noopener noreferrer">
            <Share2 size={18} />
            <span>{t.share}</span>
          </a>
        </section>

        {link && (
          <aside className="ys-safety-note">
            <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <p>{host ? `${host} — ` : ''}{t.check}</p>
          </aside>
        )}
      </main>
    </div>
  );
}
