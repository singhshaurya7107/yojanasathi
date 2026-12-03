import React, { useState, useEffect, useRef, useMemo } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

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
  { id: 'student', icon: '🎓', en: 'Student', hi: 'छात्र / छात्रा', descEn: 'Scholarships, Hackathons, IIT/NIT, AWS', descHi: 'छात्रवृत्ति, हैकथॉन, IIT/NIT, AWS' },
  { id: 'farmer', icon: '🌾', en: 'Farmer', hi: 'किसान', descEn: 'PM-KISAN, Crop Insurance, Solar Pump', descHi: 'पीएम-किसान, फसल बीमा, सोलर पंप' },
  { id: 'teacher', icon: '👩‍🏫', en: 'Teacher / Faculty', hi: 'शिक्षक / प्रोफेसर', descEn: 'NPTEL FDPs, UGC MMTTP, DIKSHA', descHi: 'NPTEL कोर्स, UGC प्रशिक्षण, दीक्षा' },
  { id: 'medical', icon: '🏥', en: 'Medical / Health', hi: 'मेडिकल / स्वास्थ्य', descEn: 'Ayushman ₹5L, ICMR STS, Jan Aushadhi', descHi: 'आयुष्मान ₹5L, ICMR, जन औषधि' },
  { id: 'senior_citizen', icon: '🧓', en: 'Senior Citizen', hi: 'वरिष्ठ नागरिक', descEn: '70+ Free Health, Old Age Pension, SCSS', descHi: '70+ मुफ्त इलाज, पेंशन, SCSS' },
  { id: 'job_seeker', icon: '💼', en: 'Jobs & Internships', hi: 'नौकरी / इंटर्नशिप', descEn: 'PM Internship, Skill India, Internshala', descHi: 'पीएम इंटर्नशिप, स्किल इंडिया, नौकरी' },
  { id: 'working_professional', icon: '🚀', en: 'Business / Startup', hi: 'व्यापार / स्टार्टअप', descEn: 'Mudra Loan, Startup Fund, PMEGP', descHi: 'मुद्रा लोन, स्टार्टअप फंड, PMEGP' },
  { id: 'other', icon: '🏛️', en: 'Women / PwD / All', hi: 'महिला / दिव्यांग / सभी', descEn: 'Girl Child Savings, PwD Aids, Welfare', descHi: 'सुकन्या समृद्धि, दिव्यांग मदद, सभी' }
];

const TYPE_FILTERS = [
  { id: 'all', en: 'All Types', hi: 'सभी' },
  { id: 'hackathon', en: '🏆 Hackathons', hi: '🏆 हैकथॉन' },
  { id: 'internship', en: '💻 Internships', hi: '💻 इंटर्नशिप' },
  { id: 'scholarship', en: '🎓 Scholarships', hi: '🎓 छात्रवृत्ति' },
  { id: 'course_fdp', en: '📚 Courses & FDPs', hi: '📚 कोर्स / FDP' },
  { id: 'govt_scheme', en: '🏛️ Govt Schemes', hi: '🏛️ सरकारी योजना' },
  { id: 'loan_grant', en: '💰 Loans & Subsidies', hi: '💰 लोन / सब्सिडी' }
];

const SPECIAL_CHIPS = [
  { id: 'woman', en: 'Woman / Girl', hi: 'महिला / बालिका' },
  { id: 'sc_st_obc_minority', en: 'SC / ST / OBC / Minority', hi: 'SC / ST / OBC / अल्पसंख्यक' },
  { id: 'disability', en: 'Person with Disability (PwD)', hi: 'दिव्यांगजन (PwD)' }
];

const TEXT = {
  en: {
    tagline: 'Verified Schemes, Courses, Hackathons & Docs in One Place',
    heroTitle: 'Find what you need. Check if you qualify. Apply with confidence.',
    heroSub: 'Unlike generic AI chat, every link here is verified, eligibility is rule-checked, and you can track your required documents.',
    searchPlaceholder: 'Search e.g. "hackathons", "NPTEL courses", "farmer loan", "ICMR"...',
    speak: 'Speak',
    listening: 'Listening...',
    searchBtn: 'Search',
    whoAreYou: 'Step 1: Choose who you are',
    showAllBtn: 'Browse All',
    optionalDetails: 'Step 2: Optional details for exact eligibility',
    ageLabel: 'Age (Optional)',
    stateLabel: 'State',
    findNow: 'Show Exact Matches →',
    backHome: '← Home',
    exactHeading: 'Exact Matches for You',
    alsoHeading: 'Also Eligible For You (Based on Your Profile)',
    alsoSub: 'We found these verified opportunities that also match your age, state, or role:',
    listen: 'Listen',
    stop: 'Stop',
    detailsBtn: 'Docs & Apply',
    applyBtn: 'Open Official Site ↗',
    askBtn: 'Ask Helper',
    guideTitle: 'YojanaSathi Helper',
    guideFab: 'Ask Helper',
    guidePlaceholder: 'Ask in simple words (e.g. what docs do I need?)...',
    alerts: 'Alerts',
    savedBtn: 'Saved',
    emptyMsg: 'No exact match for this specific filter. Check "Also Eligible For You" below or tap Browse All.'
  },
  hi: {
    tagline: 'सभी सत्यापित योजनाएं, कोर्स, हैकथॉन और कागज़ एक जगह',
    heroTitle: 'अपने लिए सही योजना खोजें, पात्रता जांचें और आसानी से आवेदन करें।',
    heroSub: 'सामान्य AI से अलग—यहाँ हर लिंक सत्यापित है, पात्रता नियम से जांची जाती है, और आप अपने कागज़ों की लिस्ट चेक कर सकते हैं।',
    searchPlaceholder: 'खोजें जैसे: "hackathons", "NPTEL", "किसान लोन", "पेंशन"...',
    speak: 'बोलें',
    listening: 'सुन रहे हैं...',
    searchBtn: 'खोजें',
    whoAreYou: 'कदम 1: आप कौन हैं? चुनें',
    showAllBtn: 'सभी देखें',
    optionalDetails: 'कदम 2: सही पात्रता के लिए जानकारी (वैकल्पिक)',
    ageLabel: 'उम्र (वैकल्पिक)',
    stateLabel: 'राज्य',
    findNow: 'सटीक योजनाएं देखें →',
    backHome: '← होम',
    exactHeading: 'आपके लिए सटीक परिणाम',
    alsoHeading: 'आप इनके लिए भी पात्र हैं (आपके प्रोफ़ाइल के आधार पर)',
    alsoSub: 'आपकी उम्र, राज्य या श्रेणी के अनुसार ये सत्यापित अवसर भी आपके लिए खुले हैं:',
    listen: 'सुनें',
    stop: 'रोकें',
    detailsBtn: 'कागज़ और लिंक',
    applyBtn: 'आधिकारिक वेबसाइट खोलें ↗',
    askBtn: 'मदद लें',
    guideTitle: 'YojanaSathi मददगार',
    guideFab: 'मददगार से पूछें',
    guidePlaceholder: 'सरल शब्दों में पूछें (जैसे: कौन से कागज़ लगेंगे?)...',
    alerts: 'अलर्ट',
    savedBtn: 'सहेजे गए',
    emptyMsg: 'इस फ़िल्टर से कोई सीधा परिणाम नहीं मिला। नीचे "आप इनके लिए भी पात्र हैं" देखें या सभी देखें दबाएं।'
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

  // Unique Workspace Features: Saved Bookmarks + Interactive Document Readiness Checklist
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
  const [stats, setStats] = useState({ totalSchemes: 0, trackedSources: 0 });

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [activeModel, setActiveModel] = useState('YojanaSathi Helper');
  const [chatMessages, setChatMessages] = useState([
    {
      sender: 'bot',
      text: 'Namaste! Ask me anything in simple English or Hindi—like "what should I apply for first?" or "which documents do I need for PM-KISAN?".',
      modelLabel: 'Helper'
    }
  ]);

  const chatEndRef = useRef(null);
  const sessionId = useMemo(() => getSessionId(), []);
  const t = TEXT[language];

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
    fetch(`${API_BASE}/api/news-ticker`)
      .then(r => r.json())
      .then(d => Array.isArray(d?.items) && setNewsItems(d.items))
      .catch(() => {});

    fetch(`${API_BASE}/api/stats`)
      .then(r => r.json())
      .then(d => d && typeof d.totalSchemes === 'number' && setStats(d))
      .catch(() => {});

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
    setSavedSchemes(prev => {
      const exists = prev.some(s => s.id === scheme.id);
      return exists ? prev.filter(s => s.id !== scheme.id) : [scheme, ...prev];
    });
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
      setErrorMsg(language === 'hi' ? 'बैकएंड से संपर्क नहीं हो सका।' : 'Could not connect to server.js on port 5000.');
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
          formData: {
            category: selectedCategory || 'all',
            age: age ? Number(age) : null,
            state: stateName === 'All India' ? '' : stateName,
            crossTags,
            freeText: queryText
          },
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
      setChatMessages(p => [...p, { sender: 'bot', text: language === 'hi' ? 'अभी संपर्क नहीं हो पाया।' : 'Helper is offline right now.', modelLabel: 'Offline' }]);
    } finally {
      setChatLoading(false);
    }
  };

  const shareOnWhatsApp = scheme => {
    const docs = (scheme.eligibility?.requiredDocuments || []).join(', ');
    const msg = `*${scheme.title}*\n${scheme.description}\nLast Date: ${scheme.eligibility?.deadline || 'Open'}\nDocuments: ${docs}\nOfficial Link: ${scheme.link}\n(Found via YojanaSathi)`;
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
    const deadline = scheme.eligibility?.deadline || 'Open Now';
    const firstPerk = scheme.eligibility?.perks?.[0];
    const isSaved = savedSchemes.some(s => s.id === scheme.id);
    const docs = scheme.eligibility?.requiredDocuments || [];
    const readyCount = docs.filter(d => checkedDocs[`${scheme.id}::${d}`]).length;

    return (
      <article key={scheme.id} className="ys-scheme-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="ys-badge ys-badge-green">{(scheme.opportunityType || scheme.category).replace('_', ' ')}</span>
            <span className="ys-badge ys-badge-amber">📅 {deadline}</span>
          </div>
          <button
            type="button"
            className="ys-btn"
            style={{ minHeight: 32, padding: '2px 10px', fontSize: 13 }}
            onClick={() => toggleSaveScheme(scheme)}
            title="Save to My Checklist"
          >
            {isSaved ? '★ Saved' : '☆ Save'}
          </button>
        </div>

        <h3 className="ys-scheme-title">{scheme.title}</h3>
        <p className="ys-scheme-desc">{scheme.description}</p>

        {Array.isArray(scheme.matchReasons) && scheme.matchReasons.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {scheme.matchReasons.map((r, i) => (
              <span key={i} className="ys-badge ys-badge-blue">✓ {r}</span>
            ))}
          </div>
        )}

        {firstPerk && (
          <div className="ys-benefit-box">
            <strong>Benefit:</strong> {firstPerk}
          </div>
        )}

        {docs.length > 0 && (
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            📋 Docs ready: <strong>{readyCount}/{docs.length}</strong>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
          <button className="ys-btn ys-btn-primary" style={{ flex: 1 }} onClick={() => setSelectedScheme(scheme)}>
            {t.detailsBtn}
          </button>
          <button
            className="ys-btn"
            onClick={() => (isSpeaking ? stopSpeech() : speakText(scheme.eligibility?.interactiveSummary || `${scheme.title}. ${scheme.description}`))}
          >
            🔊 {isSpeaking ? t.stop : t.listen}
          </button>
        </div>
      </article>
    );
  };

  const quickQuestions = language === 'hi'
    ? ['मेरे लिए सबसे पहले क्या सही है?', 'कौन से कागज़ तैयार रखूं?', 'आवेदन कैसे करें?']
    : ['What should I apply for first?', 'What documents do I need?', 'How do I apply step by step?'];

  const tickerLine = newsItems.length > 0
    ? newsItems.map(n => n.text).join('   •   ')
    : 'Welcome to YojanaSathi — Verified Schemes, Hackathons, NPTEL Courses, Jobs & Farmers Support in One Place';

  return (
    <div className="ys-app">
      <div className="ys-ticker" role="button" tabIndex={0} onClick={() => setIsNewsOpen(true)} onKeyDown={e => e.key === 'Enter' && setIsNewsOpen(true)}>
        <span className="ys-ticker-tag">LIVE</span>
        <div className="ys-ticker-scroll"><div className="ys-ticker-text">{tickerLine}</div></div>
        <strong style={{ fontSize: 12.5, color: 'var(--secondary)', flexShrink: 0 }}>{t.alerts} ({newsItems.length}) ↗</strong>
      </div>

      <header className="ys-header">
        <div className="ys-header-inner">
          <button className="ys-logo-btn" onClick={() => setView('home')}>
            <span className="ys-logo-badge">Y</span>
            <span>
              <span className="ys-logo-name">YojanaSathi</span>
              <span className="ys-logo-tag">{t.tagline}</span>
            </span>
          </button>

          <div className="ys-nav-actions">
            <button className="ys-btn" onClick={() => setView('saved')}>
              ★ {t.savedBtn} ({savedSchemes.length})
            </button>
            <button className="ys-btn ys-btn-primary" onClick={() => setLanguage(l => (l === 'en' ? 'hi' : 'en'))}>
              🌐 {language === 'en' ? 'हिंदी' : 'English'}
            </button>
            <button className="ys-btn" onClick={() => { if (isSpeaking) stopSpeech(); setVoiceOn(v => !v); }}>
              {voiceOn ? '🔊' : '🔇'}
            </button>
            <button className="ys-btn" onClick={() => setTheme(th => (th === 'light' ? 'dark' : 'light'))}>
              {theme === 'light' ? '🌙' : '☀️'}
            </button>
          </div>
        </div>
      </header>

      <main className="ys-main">
        {/* HOME VIEW */}
        {view === 'home' && (
          <>
            <section className="ys-hero">
              <h1>{t.heroTitle}</h1>
              <p>{t.heroSub}</p>

              <form
                className="ys-search-box"
                onSubmit={e => {
                  e.preventDefault();
                  runMatch({ categoryOverride: selectedCategory || 'all' });
                }}
              >
                <input
                  className="ys-search-input"
                  type="text"
                  placeholder={t.searchPlaceholder}
                  value={queryText}
                  onChange={e => setQueryText(e.target.value)}
                />
                <button type="button" className="ys-btn ys-btn-blue" onClick={() => startVoiceInput('search')}>
                  🎤 {isListening ? t.listening : t.speak}
                </button>
                <button type="submit" className="ys-btn ys-btn-primary" disabled={loading}>
                  {t.searchBtn}
                </button>
              </form>

              <div className="ys-chip-row" style={{ justifyContent: 'center', marginTop: 12 }}>
                {TYPE_FILTERS.map(tf => (
                  <button
                    key={tf.id}
                    type="button"
                    className={`ys-chip ${opportunityType === tf.id ? 'active' : ''}`}
                    onClick={() => setOpportunityType(tf.id)}
                  >
                    {language === 'hi' ? tf.hi : tf.en}
                  </button>
                ))}
              </div>
            </section>

            <section style={{ marginTop: 22 }}>
              <div className="ys-section-title">
                <span>{t.whoAreYou}</span>
                <button className="ys-btn" onClick={() => { setSelectedCategory('all'); setOpportunityType('all'); runMatch({ categoryOverride: 'all', typeOverride: 'all' }); }}>
                  📋 {t.showAllBtn} ({stats.totalSchemes || 'All'})
                </button>
              </div>

              <div className="ys-audience-grid">
                {AUDIENCES.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className={`ys-audience-card ${selectedCategory === item.id ? 'selected' : ''}`}
                    onClick={() => setSelectedCategory(item.id)}
                  >
                    <span className="ys-audience-icon">{item.icon}</span>
                    <span className="ys-audience-name">{language === 'hi' ? item.hi : item.en}</span>
                    <span className="ys-audience-desc">{language === 'hi' ? item.descHi : item.descEn}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="ys-filter-card">
              <div style={{ fontSize: 16, fontWeight: 700 }}>{t.optionalDetails}</div>
              <div className="ys-filter-row">
                <div>
                  <label className="ys-label" htmlFor="ys-age">{t.ageLabel}</label>
                  <input id="ys-age" className="ys-input" type="number" min="1" max="110" placeholder="e.g., 21 or 65" value={age} onChange={e => setAge(e.target.value)} />
                </div>
                <div>
                  <label className="ys-label" htmlFor="ys-state">{t.stateLabel}</label>
                  <select id="ys-state" className="ys-select" value={stateName} onChange={e => setStateName(e.target.value)}>
                    {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              <div className="ys-chip-row">
                {SPECIAL_CHIPS.map(chip => (
                  <button key={chip.id} type="button" className={`ys-chip ${crossTags.includes(chip.id) ? 'active' : ''}`} onClick={() => toggleTag(chip.id)}>
                    {crossTags.includes(chip.id) ? '✓ ' : '+ '}{language === 'hi' ? chip.hi : chip.en}
                  </button>
                ))}
              </div>

              {errorMsg && <p style={{ color: 'var(--danger)', marginTop: 10, fontWeight: 600 }}>{errorMsg}</p>}

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
                <button type="button" className="ys-btn ys-btn-primary ys-btn-lg" style={{ flex: 1, minWidth: 200 }} onClick={() => runMatch()} disabled={loading}>
                  {loading ? 'Checking Eligibility...' : t.findNow}
                </button>
                <button type="button" className="ys-btn ys-btn-blue ys-btn-lg" onClick={() => setIsChatOpen(true)}>
                  🗣️ {t.guideFab}
                </button>
              </div>
            </section>
          </>
        )}

        {/* RESULTS VIEW: SECTION 1 (EXACT MATCHES) + SECTION 2 (ALSO ELIGIBLE FOR YOU) */}
        {view === 'results' && (
          <section>
            <div className="ys-section-title">
              <div>
                <h1 style={{ fontSize: 22, fontWeight: 800 }}>
                  {t.exactHeading} ({exactMatches.length})
                </h1>
                {detectedIntent && (
                  <span className="ys-badge ys-badge-blue" style={{ marginTop: 4 }}>
                    Strict Filter: {detectedIntent.replace('_', ' ').toUpperCase()} ONLY
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="ys-btn" onClick={() => setView('home')}>{t.backHome}</button>
                <button className="ys-btn ys-btn-blue" onClick={() => setIsChatOpen(true)}>🗣️ {t.askBtn}</button>
              </div>
            </div>

            {/* Quick Search + Type Filter Bar on Results */}
            <form
              className="ys-search-box"
              style={{ margin: '0 0 12px 0', maxWidth: '100%' }}
              onSubmit={e => { e.preventDefault(); runMatch(); }}
            >
              <input className="ys-search-input" type="text" placeholder={t.searchPlaceholder} value={queryText} onChange={e => setQueryText(e.target.value)} />
              <button type="button" className="ys-btn ys-btn-blue" onClick={() => startVoiceInput('search')}>🎤</button>
              <button type="submit" className="ys-btn ys-btn-primary">{t.searchBtn}</button>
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
              <div className="ys-filter-card" style={{ textAlign: 'center', padding: 28 }}>
                <p style={{ marginBottom: 14 }}>{t.emptyMsg}</p>
                <button className="ys-btn ys-btn-primary" onClick={() => { setQueryText(''); setOpportunityType('all'); runMatch({ queryOverride: '', typeOverride: 'all' }); }}>
                  {t.showAllBtn}
                </button>
              </div>
            ) : (
              <div className="ys-results-grid">
                {exactMatches.map(renderSchemeCard)}
              </div>
            )}

            {/* SEPARATE SECTION: WHAT WE FOUND YOU ARE ALSO ELIGIBLE FOR */}
            {alsoEligible.length > 0 && (
              <div className="ys-also-section">
                <h2 style={{ fontSize: 20, fontWeight: 800, color: 'var(--primary)' }}>
                  ✨ {t.alsoHeading} ({alsoEligible.length})
                </h2>
                <p style={{ fontSize: 14, color: 'var(--text-body)', marginTop: 4, marginBottom: 12 }}>
                  {t.alsoSub}
                </p>
                <div className="ys-results-grid">
                  {alsoEligible.map(renderSchemeCard)}
                </div>
              </div>
            )}
          </section>
        )}

        {/* SAVED SCHEMES & PERSONAL WORKSPACE VIEW */}
        {view === 'saved' && (
          <section>
            <div className="ys-section-title">
              <h1 style={{ fontSize: 22, fontWeight: 800 }}>★ My Saved Schemes &amp; Document Checklist ({savedSchemes.length})</h1>
              <button className="ys-btn" onClick={() => setView('home')}>{t.backHome}</button>
            </div>
            {savedSchemes.length === 0 ? (
              <div className="ys-filter-card" style={{ textAlign: 'center', padding: 32 }}>
                <p>Tap "☆ Save" on any scheme card to track your required documents and deadlines here.</p>
              </div>
            ) : (
              <div className="ys-results-grid">{savedSchemes.map(renderSchemeCard)}</div>
            )}
          </section>
        )}
      </main>

      {/* BOTTOM SHEET WITH INTERACTIVE DOCUMENT CHECKLIST + WHATSAPP SHARE */}
      {selectedScheme && (() => {
        const docs = selectedScheme.eligibility?.requiredDocuments || [];
        const ready = docs.filter(d => checkedDocs[`${selectedScheme.id}::${d}`]).length;
        return (
          <div className="ys-overlay" onClick={() => setSelectedScheme(null)}>
            <div className="ys-sheet" onClick={e => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <h2 style={{ fontSize: 20, fontWeight: 800 }}>{selectedScheme.title}</h2>
                <button className="ys-btn" onClick={() => setSelectedScheme(null)}>✕</button>
              </div>
              <p style={{ marginTop: 10, fontSize: 15, color: 'var(--text-body)' }}>{selectedScheme.description}</p>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
                <a href={selectedScheme.link} target="_blank" rel="noopener noreferrer" className="ys-btn ys-btn-primary" onClick={() => sendFeedback(selectedScheme.id, 'helpful', 'pre_redirect')}>
                  {t.applyBtn}
                </a>
                <button className="ys-btn ys-btn-blue" onClick={() => shareOnWhatsApp(selectedScheme)}>
                  📲 Share on WhatsApp
                </button>
                <button className="ys-btn" onClick={() => { setSelectedScheme(null); setIsChatOpen(true); sendChat(`Explain "${selectedScheme.title}" simply and tell me how to apply.`); }}>
                  🗣️ {t.askBtn}
                </button>
              </div>

              {Array.isArray(selectedScheme.eligibility?.perks) && selectedScheme.eligibility.perks.length > 0 && (
                <div style={{ marginTop: 18 }}>
                  <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Benefits</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {selectedScheme.eligibility.perks.map((p, i) => (
                      <div key={i} className="ys-benefit-box">✓ {p}</div>
                    ))}
                  </div>
                </div>
              )}

              {docs.length > 0 && (
                <div style={{ marginTop: 18 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <h4 style={{ fontSize: 14, fontWeight: 700 }}>Interactive Document Checklist (Tap what you have)</h4>
                    <span className="ys-badge ys-badge-green">{ready}/{docs.length} Ready</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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

              <div style={{ marginTop: 20, paddingTop: 12, borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>Was this match accurate?</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className={`ys-btn ${feedbackMap[selectedScheme.id] === 'helpful' ? 'ys-btn-primary' : ''}`} onClick={() => sendFeedback(selectedScheme.id, 'helpful')}>👍 Yes</button>
                  <button className={`ys-btn ${feedbackMap[selectedScheme.id] === 'not_helpful' ? 'ys-btn-blue' : ''}`} onClick={() => sendFeedback(selectedScheme.id, 'not_helpful')}>👎 No</button>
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
              <h2 style={{ fontSize: 19, fontWeight: 800 }}>🔔 Live Alerts &amp; Deadlines</h2>
              <button className="ys-btn" onClick={() => setIsNewsOpen(false)}>✕</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {newsItems.map((n, i) => (
                <div key={n.id || i} className="ys-filter-card" style={{ marginTop: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span className="ys-badge ys-badge-amber">{n.badge || 'OPEN'}</span>
                    <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{n.deadline}</span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{n.title}</div>
                  {n.link && n.link !== '#' && (
                    <a href={n.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, fontWeight: 700, display: 'inline-block', marginTop: 6 }}>Open Official Notice ↗</a>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* HELPER CHAT */}
      {!isChatOpen ? (
        <button className="ys-chat-fab" onClick={() => setIsChatOpen(true)}>🗣️ {t.guideFab}</button>
      ) : (
        <aside className="ys-chat-drawer">
          <div className="ys-chat-head">
            <div>
              <div style={{ fontWeight: 800, fontSize: 15.5 }}>🗣️ {t.guideTitle}</div>
              <div style={{ fontSize: 11.5, opacity: 0.9 }}>{activeModel}</div>
            </div>
            <button style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: '#fff', padding: '6px 12px', borderRadius: 8, cursor: 'pointer', fontWeight: 700 }} onClick={() => setIsChatOpen(false)}>✕</button>
          </div>

          <div className="ys-chat-body">
            {chatMessages.map((m, idx) => (
              <div key={idx} className={`ys-bubble ${m.sender === 'user' ? 'ys-bubble-user' : 'ys-bubble-bot'}`}>
                <div>{m.text}</div>
                {m.sender === 'bot' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
                    <span>{m.modelLabel}</span>
                    <button type="button" style={{ background: 'none', border: 'none', color: 'var(--secondary)', fontWeight: 700, cursor: 'pointer' }} onClick={() => (isSpeaking ? stopSpeech() : speakText(m.text))}>
                      🔊 {isSpeaking ? t.stop : t.listen}
                    </button>
                  </div>
                )}
              </div>
            ))}
            {chatLoading && <div className="ys-bubble ys-bubble-bot">Checking verified schemes...</div>}
            <div ref={chatEndRef} />
          </div>

          <div className="ys-chat-quick">
            {quickQuestions.map((q, i) => (
              <button key={i} className="ys-chip" style={{ minHeight: 32, fontSize: 12.5 }} onClick={() => sendChat(q)}>{q}</button>
            ))}
          </div>

          <form className="ys-chat-foot" onSubmit={e => { e.preventDefault(); sendChat(); }}>
            <button type="button" className="ys-btn" style={{ minHeight: 40, padding: '0 10px' }} onClick={() => startVoiceInput('chat')}>🎤</button>
            <input className="ys-input" style={{ minHeight: 40 }} type="text" placeholder={t.guidePlaceholder} value={chatInput} onChange={e => setChatInput(e.target.value)} />
            <button type="submit" className="ys-btn ys-btn-primary" style={{ minHeight: 40 }} disabled={chatLoading || !chatInput.trim()}>Send</button>
          </form>
        </aside>
      )}

      <footer className="ys-footer">
        YojanaSathi · {stats.totalSchemes} Verified Opportunities · {stats.trackedSources || 65} Tracked Portals
      </footer>
    </div>
  );
}
