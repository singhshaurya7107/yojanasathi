import React, { useState, useEffect, useRef, useMemo } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// Exact paths inside frontend/public/ — edit here if any filename differs
const ASSETS = {
  logo: '/logo.png',
  hero: '/hero-banner.png',
  helper: '/helper-avatar.png',
  voice: '/voice-guide.png',
  docs: '/verified-docs.png'
};

const INDIAN_STATES = [
  'All India',
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Chandigarh', 'Puducherry',
  'Andaman and Nicobar Islands', 'Dadra and Nagar Haveli and Daman and Diu', 'Lakshadweep'
];

const AUDIENCES = [
  { id: 'student', icon: '🎓', en: 'Student', hi: 'छात्र', hintEn: 'Scholarships & IIT/NIT', hintHi: 'छात्रवृत्ति व IIT/NIT' },
  { id: 'farmer', icon: '🌾', en: 'Farmer', hi: 'किसान', hintEn: 'PM-KISAN & Insurance', hintHi: 'पीएम-किसान व बीमा' },
  { id: 'teacher', icon: '👩‍🏫', en: 'Teacher', hi: 'शिक्षक', hintEn: 'NPTEL, UGC & DIKSHA', hintHi: 'NPTEL व प्रशिक्षण' },
  { id: 'medical', icon: '🏥', en: 'Medical', hi: 'मेडिकल', hintEn: 'Ayushman & ICMR', hintHi: 'आयुष्मान व ICMR' },
  { id: 'senior_citizen', icon: '🧓', en: 'Senior (60+)', hi: 'वरिष्ठ (60+)', hintEn: '70+ Health & Pension', hintHi: 'मुफ्त इलाज व पेंशन' },
  { id: 'job_seeker', icon: '💼', en: 'Jobs', hi: 'नौकरी', hintEn: 'Internships & Skills', hintHi: 'इंटर्नशिप व कौशल' },
  { id: 'working_professional', icon: '🚀', en: 'Business', hi: 'व्यापार', hintEn: 'Mudra & Startup Fund', hintHi: 'मुद्रा व स्टार्टअप' },
  { id: 'other', icon: '🏛️', en: 'Women / All', hi: 'महिला / सभी', hintEn: 'Family, PwD & Welfare', hintHi: 'परिवार व दिव्यांग' }
];

const TYPE_FILTERS = [
  { id: 'all', en: 'All', hi: 'सभी' },
  { id: 'hackathon', en: '🏆 Hackathons', hi: '🏆 हैकथॉन' },
  { id: 'internship', en: '💻 Internships', hi: '💻 इंटर्नशिप' },
  { id: 'scholarship', en: '🎓 Scholarships', hi: '🎓 छात्रवृत्ति' },
  { id: 'course_fdp', en: '📚 Courses / FDP', hi: '📚 कोर्स / FDP' },
  { id: 'govt_scheme', en: '🏛️ Govt Schemes', hi: '🏛️ सरकारी योजना' },
  { id: 'loan_grant', en: '💰 Loans / Subsidy', hi: '💰 लोन / सब्सिडी' }
];

const SPECIAL_CHIPS = [
  { id: 'woman', en: 'Woman', hi: 'महिला' },
  { id: 'sc_st_obc_minority', en: 'SC/ST/OBC', hi: 'SC/ST/OBC' },
  { id: 'disability', en: 'PwD', hi: 'दिव्यांग' }
];

const COPY = {
  en: {
    brandSub: 'Schemes, Courses & Jobs',
    heroTitle: 'Schemes & Help. All in One Place.',
    heroSub: 'Verified links, exact eligibility checks, and voice support in English & Hindi.',
    searchPh: 'Search "hackathons", "NPTEL", "PM-KISAN", "ICMR"...',
    speak: 'Speak',
    listening: 'Listening...',
    search: 'Search',
    chooseRole: 'Tap your category',
    browseAll: 'Browse All',
    agePh: 'Age',
    exactTitle: 'Exact Matches',
    alsoTitle: 'Also Eligible For You',
    alsoSub: 'Verified opportunities that also match your profile:',
    docsApply: 'Docs & Apply',
    applyBtn: 'Open Official Site ↗',
    helper: 'Helper',
    helperPh: 'Ask in simple words...',
    saved: 'Saved',
    alerts: 'Alerts',
    feat1Title: 'Speak or Listen in Hindi & English',
    feat1Sub: 'Built for farmers, seniors, and students—zero typing needed.',
    feat2Title: 'Verified Links & Document Checklist',
    feat2Sub: 'Track required papers and share to WhatsApp in one tap.'
  },
  hi: {
    brandSub: 'योजनाएं, कोर्स और नौकरी',
    heroTitle: 'हर योजना और मदद, एक ही जगह।',
    heroSub: 'सत्यापित लिंक, सटीक पात्रता जांच और हिंदी-अंग्रेज़ी में बोलकर खोजें।',
    searchPh: 'खोजें "hackathons", "NPTEL", "किसान", "पेंशन"...',
    speak: 'बोलें',
    listening: 'सुन रहे हैं...',
    search: 'खोजें',
    chooseRole: 'अपनी श्रेणी चुनें',
    browseAll: 'सभी देखें',
    agePh: 'उम्र',
    exactTitle: 'सटीक परिणाम',
    alsoTitle: 'आप इनके लिए भी पात्र हैं',
    alsoSub: 'आपके प्रोफ़ाइल के अनुसार अन्य सत्यापित अवसर:',
    docsApply: 'कागज़ व लिंक',
    applyBtn: 'आधिकारिक वेबसाइट ↗',
    helper: 'मददगार',
    helperPh: 'सरल शब्दों में पूछें...',
    saved: 'सहेजे',
    alerts: 'अलर्ट',
    feat1Title: 'हिंदी और अंग्रेज़ी में बोलकर खोजें',
    feat1Sub: 'किसानों, बुजुर्गों और छात्रों के लिए बिल्कुल आसान।',
    feat2Title: 'सत्यापित लिंक और कागज़ों की लिस्ट',
    feat2Sub: 'जरूरी कागज़ टिक करें और WhatsApp पर शेयर करें।'
  }
};

function getSessionId() {
  let sid = localStorage.getItem('ys_session_id');
  if (!sid) {
    sid = 'ys_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem('ys_session_id', sid);
  }
  return sid;
}

export default function App() {
  const [language, setLanguage] = useState('en');
  const [theme, setTheme] = useState(() => localStorage.getItem('ys_theme') || 'light');
  const [voiceOn, setVoiceOn] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const [view, setView] = useState('home'); // home | results | saved
  const [selectedCategory, setSelectedCategory] = useState('');
  const [opportunityType, setOpportunityType] = useState('all');
  const [age, setAge] = useState('');
  const [stateName, setStateName] = useState('All India');
  const [crossTags, setCrossTags] = useState([]);
  const [queryText, setQueryText] = useState('');

  const [exactMatches, setExactMatches] = useState([]);
  const [alsoEligible, setAlsoEligible] = useState([]);
  const [detectedIntent, setDetectedIntent] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [savedSchemes, setSavedSchemes] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ys_saved_schemes') || '[]'); } catch { return []; }
  });
  const [checkedDocs, setCheckedDocs] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ys_checked_docs') || '{}'); } catch { return {}; }
  });

  const [newsItems, setNewsItems] = useState([]);
  const [isNewsOpen, setIsNewsOpen] = useState(false);
  const [selectedScheme, setSelectedScheme] = useState(null);
  const [feedbackMap, setFeedbackMap] = useState({});
  const [stats, setStats] = useState({ totalSchemes: 0, trackedSources: 65 });

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [activeModel, setActiveModel] = useState('YojanaSathi Helper');
  const [chatMessages, setChatMessages] = useState([
    {
      sender: 'bot',
      text: 'Namaste! Ask me anything simply—like "what should I apply for first?" or "which documents do I need?".',
      modelLabel: 'Helper'
    }
  ]);

  const chatEndRef = useRef(null);
  const sessionId = useMemo(() => getSessionId(), []);
  const t = COPY[language];

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ys_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('ys_saved_schemes', JSON.stringify(savedSchemes));
  }, [savedSchemes]);

  useEffect(() => {
    localStorage.setItem('ys_checked_docs', JSON.stringify(checkedDocs));
  }, [checkedDocs]);

  useEffect(() => {
    fetch(`${API_BASE}/api/news-ticker`).then(r => r.json()).then(d => Array.isArray(d?.items) && setNewsItems(d.items)).catch(() => {});
    fetch(`${API_BASE}/api/stats`).then(r => r.json()).then(d => d && typeof d.totalSchemes === 'number' && setStats(d)).catch(() => {});
    return () => stopSpeech();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isChatOpen]);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  const speakText = text => {
    if (!voiceOn || typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const clean = String(text).replace(/[*#`_]/g, '').replace(/https?:\/\/\S+/g, '').trim();
    if (!clean) return;
    const utter = new SpeechSynthesisUtterance(clean);
    const targetLang = language === 'hi' ? 'hi-IN' : 'en-IN';
    utter.lang = targetLang;
    const voices = window.speechSynthesis.getVoices();
    const match = voices.find(v => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find(v => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2)));
    if (match) utter.voice = match;
    utter.onstart = () => setIsSpeaking(true);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utter);
  };

  const startVoiceInput = target => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert(language === 'hi' ? 'वॉइस इनपुट Chrome/Edge में चलता है।' : 'Voice input is supported in Chrome/Edge.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    setIsListening(true);
    rec.onresult = e => {
      const spoken = e.results?.[0]?.[0]?.transcript || '';
      if (target === 'search') {
        setQueryText(spoken);
        runMatch({ categoryOverride: selectedCategory || 'all', queryOverride: spoken });
      } else {
        setChatInput(spoken);
      }
      setIsListening(false);
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    rec.start();
  };

  const toggleTag = id => setCrossTags(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));

  const toggleSaveScheme = scheme => {
    setSavedSchemes(prev => (prev.some(s => s.id === scheme.id) ? prev.filter(s => s.id !== scheme.id) : [scheme, ...prev]));
  };

  const toggleDocCheck = (schemeId, docName) => {
    const key = `${schemeId}::${docName}`;
    setCheckedDocs(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const runMatch = async ({ categoryOverride = null, queryOverride = null, typeOverride = null } = {}) => {
    const cat = categoryOverride !== null ? categoryOverride : (selectedCategory || 'all');
    const q = queryOverride !== null ? queryOverride : queryText;
    const oType = typeOverride !== null ? typeOverride : opportunityType;

    setLoading(true);
    setErrorMsg('');
    stopSpeech();

    try {
      const res = await fetch(`${API_BASE}/api/match`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: cat,
          age: age ? Number(age) : null,
          state: stateName === 'All India' ? '' : stateName,
          crossTags,
          freeText: q,
          opportunityType: oType
        })
      });
      if (!res.ok) throw new Error('Match failed');
      const data = await res.json();
      setExactMatches(Array.isArray(data.exactMatches) ? data.exactMatches : (data.matches || []));
      setAlsoEligible(Array.isArray(data.alsoEligible) ? data.alsoEligible : []);
      setDetectedIntent(data.detectedIntent || null);
      setView('results');
    } catch {
      setErrorMsg(language === 'hi' ? 'सर्वर अभी शुरू हो रहा है, कृपया 10 सेकंड बाद फिर कोशिश करें।' : 'Server is waking up—please tap Search again in a few seconds.');
    } finally {
      setLoading(false);
    }
  };

  const sendChat = async (customText = null) => {
    const msg = (customText ?? chatInput).trim();
    if (!msg || chatLoading) return;
    const nextHistory = [...chatMessages, { sender: 'user', text: msg }];
    setChatMessages(nextHistory);
    if (!customText) setChatInput('');
    setChatLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/bot-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: msg,
          formData: { category: selectedCategory || 'all', age: age ? Number(age) : null, state: stateName === 'All India' ? '' : stateName, crossTags, freeText: queryText },
          resultsContext: exactMatches.slice(0, 8),
          chatHistory: nextHistory.slice(-6),
          language
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat failed');
      if (data.modelLabel) setActiveModel(data.modelLabel);
      setChatMessages(p => [...p, { sender: 'bot', text: data.reply, modelLabel: data.modelLabel || 'Helper' }]);
    } catch {
      setChatMessages(p => [...p, { sender: 'bot', text: language === 'hi' ? 'अभी संपर्क नहीं हो पाया।' : 'Helper is waking up—please try again.', modelLabel: 'Offline' }]);
    } finally {
      setChatLoading(false);
    }
  };

  const shareOnWhatsApp = scheme => {
    const docs = (scheme.eligibility?.requiredDocuments || []).join(', ');
    const msg = `*${scheme.title}*\n${scheme.description}\nLast Date: ${scheme.eligibility?.deadline || 'Open'}\nDocuments: ${docs}\nOfficial Link: ${scheme.link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const sendFeedback = async (schemeId, rating, stage = 'post_summary') => {
    setFeedbackMap(prev => ({ ...prev, [schemeId]: rating }));
    try {
      await fetch(`${API_BASE}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schemeId, sessionId, rating, stage })
      });
    } catch { /* ignore */ }
  };

  const renderSchemeCard = scheme => {
    const deadline = scheme.eligibility?.deadline || 'Open';
    const firstPerk = scheme.eligibility?.perks?.[0];
    const isSaved = savedSchemes.some(s => s.id === scheme.id);
    const docs = scheme.eligibility?.requiredDocuments || [];
    const readyCount = docs.filter(d => checkedDocs[`${scheme.id}::${d}`]).length;

    return (
      <article key={scheme.id} className="ys-scheme-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            <span className="ys-badge ys-badge-green">{(scheme.opportunityType || scheme.category).replace('_', ' ')}</span>
            <span className="ys-badge ys-badge-amber">📅 {deadline}</span>
          </div>
          <button
            type="button"
            className="ys-btn"
            style={{ minHeight: 30, padding: '2px 8px', fontSize: 12 }}
            onClick={() => toggleSaveScheme(scheme)}
          >
            {isSaved ? '★' : '☆'}
          </button>
        </div>

        <h3 className="ys-scheme-title">{scheme.title}</h3>
        <p className="ys-scheme-desc">{scheme.description}</p>

        {firstPerk && <div className="ys-benefit-pill">✓ {firstPerk}</div>}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
          <span>{scheme.matchReasons?.[0] ? `✓ ${scheme.matchReasons[0]}` : 'Verified Portal'}</span>
          {docs.length > 0 && <span>📋 {readyCount}/{docs.length}</span>}
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button className="ys-btn ys-btn-primary" style={{ flex: 1 }} onClick={() => setSelectedScheme(scheme)}>
            {t.docsApply}
          </button>
          <button
            className="ys-btn ys-btn-icon"
            title="Listen"
            onClick={() => (isSpeaking ? stopSpeech() : speakText(scheme.eligibility?.interactiveSummary || `${scheme.title}. ${scheme.description}`))}
          >
            {isSpeaking ? '⏹' : '🔊'}
          </button>
        </div>
      </article>
    );
  };

  const quickQuestions = language === 'hi'
    ? ['पहले किसमें आवेदन करूं?', 'कौन से कागज़ चाहिए?', 'आवेदन कैसे करें?']
    : ['What to apply first?', 'Documents needed?', 'How to apply?'];

  const tickerLine = newsItems.length > 0
    ? newsItems.map(n => n.text).join('   •   ')
    : 'YojanaSathi — Verified Government Schemes, Hackathons, NPTEL Courses, Internships & Farmer Support';

  return (
    <div className="ys-app">
      {/* SLIM LIVE TICKER */}
      <div className="ys-ticker" role="button" tabIndex={0} onClick={() => setIsNewsOpen(true)} onKeyDown={e => e.key === 'Enter' && setIsNewsOpen(true)}>
        <span className="ys-ticker-tag">LIVE</span>
        <div className="ys-ticker-scroll"><div className="ys-ticker-text">{tickerLine}</div></div>
        <strong style={{ fontSize: 12, color: 'var(--primary)', flexShrink: 0 }}>{t.alerts} ({newsItems.length}) ↗</strong>
      </div>

      {/* COMPACT HEADER WITH TRANSPARENT LOGO */}
      <header className="ys-header">
        <div className="ys-header-inner">
          <button className="ys-brand" onClick={() => setView('home')}>
            <span className="ys-logo-wrap">
              <img
                src={ASSETS.logo}
                alt="YojanaSathi"
                className="ys-logo-img"
                onError={e => { e.currentTarget.style.display = 'none'; }}
              />
            </span>
            <span>
              <span className="ys-brand-name">YojanaSathi</span>
              <span className="ys-brand-sub">{t.brandSub}</span>
            </span>
          </button>

          <div className="ys-nav-actions">
            <button className="ys-btn" onClick={() => setView('saved')}>
              ★ {savedSchemes.length}
            </button>
            <button className="ys-btn ys-btn-primary" onClick={() => setLanguage(l => (l === 'en' ? 'hi' : 'en'))}>
              {language === 'en' ? 'हिंदी' : 'EN'}
            </button>
            <button className="ys-btn ys-btn-icon" title="Voice" onClick={() => { if (isSpeaking) stopSpeech(); setVoiceOn(v => !v); }}>
              {voiceOn ? '🔊' : '🔇'}
            </button>
            <button className="ys-btn ys-btn-icon" title="Theme" onClick={() => setTheme(th => (th === 'light' ? 'dark' : 'light'))}>
              {theme === 'light' ? '🌙' : '☀️'}
            </button>
          </div>
        </div>
      </header>

      <main className="ys-main">
        {/* HOME VIEW — COMPACT, VISUAL, ZERO BLOAT */}
        {view === 'home' && (
          <>
            <section className="ys-hero-grid">
              <div className="ys-hero-copy">
                <h1>{t.heroTitle}</h1>
                <p>{t.heroSub}</p>

                <form className="ys-search-bar" onSubmit={e => { e.preventDefault(); runMatch({ categoryOverride: selectedCategory || 'all' }); }}>
                  <input
                    id="ys-main-search"
                    name="search"
                    className="ys-search-input"
                    type="text"
                    placeholder={t.searchPh}
                    value={queryText}
                    onChange={e => setQueryText(e.target.value)}
                  />
                  <button type="button" className="ys-btn ys-btn-soft" onClick={() => startVoiceInput('search')}>
                    🎤 {isListening ? t.listening : t.speak}
                  </button>
                  <button type="submit" className="ys-btn ys-btn-primary" disabled={loading}>
                    {loading ? '...' : t.search}
                  </button>
                </form>

                <div className="ys-chip-row">
                  {TYPE_FILTERS.map(tf => (
                    <button
                      key={tf.id}
                      type="button"
                      className={`ys-chip ${opportunityType === tf.id ? 'active' : ''}`}
                      onClick={() => {
                        setOpportunityType(tf.id);
                        if (tf.id !== 'all') runMatch({ categoryOverride: selectedCategory || 'all', typeOverride: tf.id });
                      }}
                    >
                      {language === 'hi' ? tf.hi : tf.en}
                    </button>
                  ))}
                </div>
                {errorMsg && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 8, fontWeight: 600 }}>{errorMsg}</p>}
              </div>

              <div className="ys-art-stage">
                <img
                  src={ASSETS.hero}
                  alt="Farmers, students, teachers, doctors, and seniors using YojanaSathi"
                  className="ys-hero-art"
                  onError={e => { e.currentTarget.parentElement.style.display = 'none'; }}
                />
              </div>
            </section>

            {/* COMPACT 1-ROW OPTIONAL PROFILE FILTER */}
            <div className="ys-profile-strip">
              <div className="ys-profile-inputs">
                <input
                  id="ys-age"
                  name="age"
                  className="ys-mini-input"
                  style={{ width: 84 }}
                  type="number"
                  min="1"
                  max="110"
                  placeholder={t.agePh}
                  value={age}
                  onChange={e => setAge(e.target.value)}
                />
                <select
                  id="ys-state"
                  name="state"
                  className="ys-mini-select"
                  value={stateName}
                  onChange={e => setStateName(e.target.value)}
                >
                  {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                {SPECIAL_CHIPS.map(chip => (
                  <button
                    key={chip.id}
                    type="button"
                    className={`ys-chip ${crossTags.includes(chip.id) ? 'active' : ''}`}
                    onClick={() => toggleTag(chip.id)}
                  >
                    {crossTags.includes(chip.id) ? '✓ ' : ''}{language === 'hi' ? chip.hi : chip.en}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="ys-btn"
                onClick={() => { setSelectedCategory('all'); setOpportunityType('all'); runMatch({ categoryOverride: 'all', typeOverride: 'all' }); }}
              >
                {t.browseAll} ({stats.totalSchemes || 'All'}) →
              </button>
            </div>

            {/* 1-TAP 8-AUDIENCE GRID */}
            <div className="ys-section-head">
              <h2>{t.chooseRole}</h2>
            </div>

            <div className="ys-audience-grid">
              {AUDIENCES.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className={`ys-audience-tile ${selectedCategory === item.id ? 'selected' : ''}`}
                  onClick={() => {
                    setSelectedCategory(item.id);
                    runMatch({ categoryOverride: item.id });
                  }}
                >
                  <span className="ys-tile-icon">{item.icon}</span>
                  <span>
                    <span className="ys-tile-name">{language === 'hi' ? item.hi : item.en}</span>
                    <span className="ys-tile-hint">{language === 'hi' ? item.hintHi : item.hintEn}</span>
                  </span>
                </button>
              ))}
            </div>

            {/* COMPACT 2-CARD VISUAL FEATURE STRIP */}
            <section className="ys-feature-grid">
              <div className="ys-feature-card">
                <div className="ys-art-mini">
                  <img src={ASSETS.voice} alt="Voice support" onError={e => { e.currentTarget.parentElement.style.display = 'none'; }} />
                </div>
                <div>
                  <h3>{t.feat1Title}</h3>
                  <p>{t.feat1Sub}</p>
                </div>
              </div>
              <div className="ys-feature-card">
                <div className="ys-art-mini">
                  <img src={ASSETS.docs} alt="Verified documents" onError={e => { e.currentTarget.parentElement.style.display = 'none'; }} />
                </div>
                <div>
                  <h3>{t.feat2Title}</h3>
                  <p>{t.feat2Sub}</p>
                </div>
              </div>
            </section>
          </>
        )}

        {/* RESULTS VIEW */}
        {view === 'results' && (
          <section>
            <div className="ys-section-head" style={{ marginTop: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button className="ys-btn" onClick={() => setView('home')}>← Home</button>
                <h1 style={{ fontSize: 20, fontWeight: 800 }}>
                  {t.exactTitle} ({exactMatches.length})
                </h1>
                {detectedIntent && (
                  <span className="ys-badge ys-badge-blue">{detectedIntent.replace('_', ' ')} only</span>
                )}
              </div>
              <button className="ys-btn ys-btn-soft" onClick={() => setIsChatOpen(true)}>🗣️ {t.helper}</button>
            </div>

            <form className="ys-search-bar" style={{ marginBottom: 10 }} onSubmit={e => { e.preventDefault(); runMatch(); }}>
              <input id="ys-res-search" name="resSearch" className="ys-search-input" type="text" placeholder={t.searchPh} value={queryText} onChange={e => setQueryText(e.target.value)} />
              <button type="button" className="ys-btn ys-btn-soft ys-btn-icon" onClick={() => startVoiceInput('search')}>🎤</button>
              <button type="submit" className="ys-btn ys-btn-primary">{t.search}</button>
            </form>

            <div className="ys-chip-row" style={{ marginBottom: 14 }}>
              {TYPE_FILTERS.map(tf => (
                <button
                  key={tf.id}
                  className={`ys-chip ${opportunityType === tf.id ? 'active' : ''}`}
                  onClick={() => { setOpportunityType(tf.id); runMatch({ typeOverride: tf.id }); }}
                >
                  {language === 'hi' ? tf.hi : tf.en}
                </button>
              ))}
            </div>

            {exactMatches.length === 0 ? (
              <div className="ys-profile-strip" style={{ justifyContent: 'center', padding: 24 }}>
                <span>No exact matches for this filter.</span>
                <button className="ys-btn ys-btn-primary" onClick={() => { setQueryText(''); setOpportunityType('all'); runMatch({ queryOverride: '', typeOverride: 'all' }); }}>
                  {t.browseAll}
                </button>
              </div>
            ) : (
              <div className="ys-results-grid">{exactMatches.map(renderSchemeCard)}</div>
            )}

            {alsoEligible.length > 0 && (
              <div className="ys-also-section">
                <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--primary)' }}>
                  ✨ {t.alsoTitle} ({alsoEligible.length})
                </h2>
                <p style={{ fontSize: 13.5, color: 'var(--text-body)', margin: '3px 0 12px' }}>{t.alsoSub}</p>
                <div className="ys-results-grid">{alsoEligible.map(renderSchemeCard)}</div>
              </div>
            )}
          </section>
        )}

        {/* SAVED VIEW */}
        {view === 'saved' && (
          <section>
            <div className="ys-section-head" style={{ marginTop: 0 }}>
              <h2>★ {t.saved} ({savedSchemes.length})</h2>
              <button className="ys-btn" onClick={() => setView('home')}>← Home</button>
            </div>
            {savedSchemes.length === 0 ? (
              <div className="ys-profile-strip" style={{ justifyContent: 'center', padding: 24 }}>
                Tap ☆ on any card to bookmark it and track your required documents.
              </div>
            ) : (
              <div className="ys-results-grid">{savedSchemes.map(renderSchemeCard)}</div>
            )}
          </section>
        )}
      </main>

      {/* SCHEME DETAILS + INTERACTIVE CHECKLIST SHEET */}
      {selectedScheme && (() => {
        const docs = selectedScheme.eligibility?.requiredDocuments || [];
        const ready = docs.filter(d => checkedDocs[`${selectedScheme.id}::${d}`]).length;
        return (
          <div className="ys-overlay" onClick={() => setSelectedScheme(null)}>
            <div className="ys-sheet" onClick={e => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <h2 style={{ fontSize: 19, fontWeight: 800 }}>{selectedScheme.title}</h2>
                <button className="ys-btn ys-btn-icon" onClick={() => setSelectedScheme(null)}>✕</button>
              </div>
              <p style={{ marginTop: 8, fontSize: 14.5, color: 'var(--text-body)' }}>{selectedScheme.description}</p>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                <a href={selectedScheme.link} target="_blank" rel="noopener noreferrer" className="ys-btn ys-btn-primary" onClick={() => sendFeedback(selectedScheme.id, 'helpful', 'pre_redirect')}>
                  {t.applyBtn}
                </a>
                <button className="ys-btn ys-btn-soft" onClick={() => shareOnWhatsApp(selectedScheme)}>📲 WhatsApp</button>
                <button className="ys-btn" onClick={() => { setSelectedScheme(null); setIsChatOpen(true); sendChat(`Explain "${selectedScheme.title}" simply and tell me how to apply.`); }}>
                  🗣️ {t.helper}
                </button>
              </div>

              {Array.isArray(selectedScheme.eligibility?.perks) && selectedScheme.eligibility.perks.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <h4 style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 6 }}>Benefits</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {selectedScheme.eligibility.perks.map((p, i) => <div key={i} className="ys-benefit-pill">✓ {p}</div>)}
                  </div>
                </div>
              )}

              {docs.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <h4 style={{ fontSize: 13.5, fontWeight: 700 }}>Document Checklist</h4>
                    <span className="ys-badge ys-badge-green">{ready}/{docs.length} Ready</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {docs.map((doc, i) => {
                      const isChecked = Boolean(checkedDocs[`${selectedScheme.id}::${doc}`]);
                      return (
                        <label key={i} className={`ys-doc-check ${isChecked ? 'checked' : ''}`}>
                          <input type="checkbox" checked={isChecked} onChange={() => toggleDocCheck(selectedScheme.id, doc)} />
                          <span>{doc}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Accurate match?</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className={`ys-btn ${feedbackMap[selectedScheme.id] === 'helpful' ? 'ys-btn-primary' : ''}`} onClick={() => sendFeedback(selectedScheme.id, 'helpful')}>👍 Yes</button>
                  <button className={`ys-btn ${feedbackMap[selectedScheme.id] === 'not_helpful' ? 'ys-btn-soft' : ''}`} onClick={() => sendFeedback(selectedScheme.id, 'not_helpful')}>👎 No</button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ALERTS MODAL */}
      {isNewsOpen && (
        <div className="ys-overlay" onClick={() => setIsNewsOpen(false)}>
          <div className="ys-sheet" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800 }}>🔔 Live Alerts</h2>
              <button className="ys-btn ys-btn-icon" onClick={() => setIsNewsOpen(false)}>✕</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {newsItems.map((n, i) => (
                <div key={n.id || i} className="ys-scheme-card" style={{ padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="ys-badge ys-badge-amber">{n.badge || 'OPEN'}</span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{n.deadline}</span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>{n.title}</div>
                  {n.link && n.link !== '#' && (
                    <a href={n.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12.5, fontWeight: 600 }}>Open Notice ↗</a>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* HELPER BOT WITH TRANSPARENT AVATAR */}
      {!isChatOpen ? (
        <button className="ys-chat-fab" onClick={() => setIsChatOpen(true)}>
          <span className="ys-avatar-circle">
            <img src={ASSETS.helper} alt="Helper" onError={e => { e.currentTarget.style.display = 'none'; }} />
          </span>
          <span>{t.helper}</span>
        </button>
      ) : (
        <aside className="ys-chat-drawer">
          <div className="ys-chat-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <span className="ys-avatar-circle" style={{ width: 34, height: 34 }}>
                <img src={ASSETS.helper} alt="Helper" onError={e => { e.currentTarget.style.display = 'none'; }} />
              </span>
              <div>
                <div style={{ fontWeight: 800, fontSize: 14.5 }}>YojanaSathi {t.helper}</div>
                <div style={{ fontSize: 11, opacity: 0.9 }}>{activeModel}</div>
              </div>
            </div>
            <button style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: '#fff', padding: '5px 10px', borderRadius: 8, cursor: 'pointer', fontWeight: 700 }} onClick={() => setIsChatOpen(false)}>✕</button>
          </div>

          <div className="ys-chat-body">
            {chatMessages.map((m, idx) => (
              <div key={idx} className={`ys-bubble ${m.sender === 'user' ? 'ys-bubble-user' : 'ys-bubble-bot'}`}>
                <div>{m.text}</div>
                {m.sender === 'bot' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 11, color: 'var(--text-muted)' }}>
                    <span>{m.modelLabel}</span>
                    <button type="button" style={{ background: 'none', border: 'none', color: 'var(--secondary)', fontWeight: 700, cursor: 'pointer' }} onClick={() => (isSpeaking ? stopSpeech() : speakText(m.text))}>
                      {isSpeaking ? '⏹' : '🔊'}
                    </button>
                  </div>
                )}
              </div>
            ))}
            {chatLoading && <div className="ys-bubble ys-bubble-bot">Checking schemes...</div>}
            <div ref={chatEndRef} />
          </div>

          <div className="ys-chat-quick">
            {quickQuestions.map((q, i) => (
              <button key={i} className="ys-chip" onClick={() => sendChat(q)}>{q}</button>
            ))}
          </div>

          <form className="ys-chat-foot" onSubmit={e => { e.preventDefault(); sendChat(); }}>
            <button type="button" className="ys-btn ys-btn-icon" onClick={() => startVoiceInput('chat')}>🎤</button>
            <input id="ys-chat-input" name="chatInput" className="ys-mini-input" style={{ flex: 1, height: 38 }} type="text" placeholder={t.helperPh} value={chatInput} onChange={e => setChatInput(e.target.value)} />
            <button type="submit" className="ys-btn ys-btn-primary" disabled={chatLoading || !chatInput.trim()}>Send</button>
          </form>
        </aside>
      )}

      <footer className="ys-footer">
        <img src={ASSETS.logo} alt="" style={{ width: 20, height: 20, objectFit: 'contain', borderRadius: 4, background: '#fff', padding: 1 }} onError={e => { e.currentTarget.style.display = 'none'; }} />
        <span>YojanaSathi · {stats.totalSchemes} Verified Schemes · {stats.trackedSources || 65} Tracked Portals</span>
      </footer>
    </div>
  );
}
