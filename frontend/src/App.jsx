import { schemePath } from './slug.js';
import { GraduationCap, Sprout, BookOpen, Stethoscope, HeartHandshake, Briefcase, Store, Users, Calendar, Bookmark, FileCheck2, Volume2, Square, ShieldCheck, Globe, ArrowUpRight, Mic, SlidersHorizontal, Sparkles, CheckCircle2, Compass, Home, Search, FolderCheck, UserCheck, Bell, WifiOff } from 'lucide-react';
import { isNativeAndroid, hapticTap, syncStatusBar, hideSplash, openExternalPortal, shareSchemeNative, subscribeNetwork, registerAndroidBackButton, loadOfflineCatalog, matchOfflineSchemes } from './native.js';
import { DocumentVaultView, CitizenProfileView, InAppSchemeModal, computeDocReadiness } from './NativeAppModals.jsx';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import './index.css';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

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
  { id: 'student', icon: GraduationCap, en: 'Student', hi: 'छात्र', hintEn: 'Engg, NEET & School', hintHi: 'इंजीनियरिंग, NEET, स्कूल' },
  { id: 'farmer', icon: Sprout, en: 'Farmer', hi: 'किसान', hintEn: 'PM-KISAN & Crops', hintHi: 'पीएम-किसान व फसल' },
  { id: 'teacher', icon: BookOpen, en: 'Teacher', hi: 'शिक्षक', hintEn: 'NPTEL, UGC & DIKSHA', hintHi: 'NPTEL व प्रशिक्षण' },
  { id: 'medical', icon: Stethoscope, en: 'Medical', hi: 'मेडिकल', hintEn: 'MBBS, ICMR & Health', hintHi: 'MBBS, ICMR, आयुष्मान' },
  { id: 'senior_citizen', icon: HeartHandshake, en: 'Senior (60+)', hi: 'वरिष्ठ (60+)', hintEn: '70+ Health & Pension', hintHi: 'मुफ्त इलाज व पेंशन' },
  { id: 'job_seeker', icon: Briefcase, en: 'Jobs', hi: 'नौकरी', hintEn: 'Internships & Skills', hintHi: 'इंटर्नशिप व कौशल' },
  { id: 'working_professional', icon: Store, en: 'Business', hi: 'व्यापार', hintEn: 'Mudra & Startup', hintHi: 'मुद्रा व स्टार्टअप' },
  { id: 'other', icon: Users, en: 'Women / PwD', hi: 'महिला / दिव्यांग', hintEn: 'Family & Welfare', hintHi: 'परिवार व कल्याण' }
];

// Precision Sub-Track Chips so Engineers, NEET students, and Tech Teachers see ONLY their exact world!
const SUB_TRACKS = {
  student: [
    { id: 'all', en: 'All Students', hi: 'सभी छात्र' },
    { id: 'engineering', en: 'Engineering / Tech', hi: 'इंजीनियरिंग / टेक' },
    { id: 'medical_neet', en: 'NEET / MBBS', hi: 'NEET / मेडिकल' },
    { id: 'school', en: 'School (6–12)', hi: 'स्कूल (6–12)' }
  ],
  teacher: [
    { id: 'teacher', en: 'All Teachers', hi: 'सभी शिक्षक' },
    { id: 'tech_teacher', en: 'Tech / NPTEL Faculty', hi: 'टेक / NPTEL शिक्षक' }
  ],
  medical: [
    { id: 'medical_neet', en: 'NEET / MBBS Study', hi: 'NEET / मेडिकल पढ़ाई' },
    { id: 'medical', en: 'Citizen Healthcare', hi: 'स्वास्थ्य योजनाएं' }
  ]
};

const TYPE_FILTERS = [
  { id: 'all', en: 'All', hi: 'सभी' },
  { id: 'hackathon', en: 'Hackathons', hi: 'हैकथॉन' },
  { id: 'internship', en: 'Internships', hi: 'इंटर्नशिप' },
  { id: 'scholarship', en: 'Scholarships', hi: 'छात्रवृत्ति' },
  { id: 'student_perk', en: 'Student Perks', hi: 'छात्र छूट' },
  { id: 'course_fdp', en: 'Courses / FDP', hi: 'कोर्स / FDP' },
  { id: 'govt_scheme', en: 'Govt Schemes', hi: 'सरकारी योजना' },
  { id: 'loan_grant', en: 'Loans / Subsidy', hi: 'लोन / सब्सिडी' }
];

const SPECIAL_CHIPS = [
  { id: 'woman', en: 'Woman', hi: 'महिला' },
  { id: 'sc_st_obc_minority', en: 'SC/ST/OBC', hi: 'SC/ST/OBC' },
  { id: 'disability', en: 'PwD', hi: 'दिव्यांग' }
];

const COPY = {
  en: {
    heroTitle: 'Schemes & Help. One Place.',
    heroSub: 'Verified links, exact eligibility, and voice support.',
    searchPh: 'Try "hackathons", "NEET", "NPTEL", "PM-KISAN"...',
    search: 'Go',
    chooseRole: 'Choose who you are',
    filterBtn: 'Filter',
    exactTitle: 'Exact Matches',
    alsoTitle: 'Suggested & Also Eligible',
    alsoSub: 'Related opportunities based on your profile:',
    docsApply: 'Docs & Apply',
    applyBtn: 'Open Official Site ↗',
    helper: 'Helper',
    helperPh: 'Ask simply...',
    home: 'Home',
    explore: 'Explore',
    saved: 'Saved',
    alerts: 'Alerts',
    feat1Title: 'Speak or Listen (EN / हिंदी)',
    feat1Sub: 'Tap mic to search or listen to any scheme aloud.',
    feat2Title: 'Verified Docs & WhatsApp',
    feat2Sub: 'Tick ready papers and share schemes in 1 tap.'
  },
  hi: {
    heroTitle: 'हर योजना, एक ही जगह।',
    heroSub: 'सत्यापित लिंक, सटीक पात्रता और बोलकर खोजने की सुविधा।',
    searchPh: 'खोजें "hackathons", "NEET", "NPTEL", "किसान"...',
    search: 'खोजें',
    chooseRole: 'आप कौन हैं? चुनें',
    filterBtn: 'फ़िल्टर',
    exactTitle: 'सटीक परिणाम',
    alsoTitle: 'आपके लिए अन्य सुझाव',
    alsoSub: 'आपके प्रोफ़ाइल के अनुसार अन्य सत्यापित अवसर:',
    docsApply: 'कागज़ व लिंक',
    applyBtn: 'आधिकारिक वेबसाइट ↗',
    helper: 'मददगार',
    helperPh: 'सरल शब्दों में पूछें...',
    home: 'होम',
    explore: 'खोजें',
    saved: 'सहेजे',
    alerts: 'अलर्ट',
    feat1Title: 'हिंदी व अंग्रेज़ी में बोलें / सुनें',
    feat1Sub: 'माइक दबाकर खोजें या किसी भी योजना को सुनें।',
    feat2Title: 'कागज़ लिस्ट व WhatsApp शेयर',
    feat2Sub: 'तैयार कागज़ टिक करें और 1 क्लिक में शेयर करें।'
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

// Ultra-lightweight Web Audio feedback chime (zero external files, respects mute)
function playSoftChime(enabled, freq = 660) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  } catch { /* ignore */ }
}

export default function App() {
  const [language, setLanguage] = useState('en');
  const [theme, setTheme] = useState(() => localStorage.getItem('ys_theme') || 'light');
  const [voiceOn, setVoiceOn] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const [view, setView] = useState('home'); // home | results | saved
  const [selectedCategory, setSelectedCategory] = useState(() => localStorage.getItem('ys_profile_cat') || '');
  const [subTrack, setSubTrack] = useState('all');
  const [opportunityType, setOpportunityType] = useState('all');
  const [age, setAge] = useState(() => localStorage.getItem('ys_profile_age') || '');
  const [stateName, setStateName] = useState(() => localStorage.getItem('ys_profile_state') || 'All India');
  const [crossTags, setCrossTags] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ys_profile_tags') || '[]'); } catch { return []; }
  });
  const [docVault, setDocVault] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ys_doc_vault') || '{}'); } catch { return {}; }
  });
  const [appStatuses, setAppStatuses] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ys_app_statuses') || '{}'); } catch { return {}; }
  });
  const [reminders, setReminders] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ys_reminders') || '{}'); } catch { return {}; }
  });
  const [activeSchemeModal, setActiveSchemeModal] = useState(null);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [offlineCatalog, setOfflineCatalog] = useState([]);
  const [exitToast, setExitToast] = useState(false);
  const lastBackRef = useRef(0);
  const [queryText, setQueryText] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const [exactMatches, setExactMatches] = useState([]);
  const [alsoEligible, setAlsoEligible] = useState([]);
  const [totalExact, setTotalExact] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [detectedIntent, setDetectedIntent] = useState(null);
  const [detectedDomain, setDetectedDomain] = useState(null);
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
  const [stats, setStats] = useState({ totalSchemes: 0, trackedSources: 61 });

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [activeModel, setActiveModel] = useState('Helper');
  const [chatMessages, setChatMessages] = useState([
    { sender: 'bot', text: 'Namaste! Ask me simply—like "best scheme for a farmer?" or "NEET medical fellowships".', modelLabel: 'Helper' }
  ]);

  const chatEndRef = useRef(null);
  const sessionId = useMemo(() => getSessionId(), []);
  const t = COPY[language];

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ys_theme', theme);
    syncStatusBar(theme);
  }, [theme]);

  useEffect(() => { localStorage.setItem('ys_saved_schemes', JSON.stringify(savedSchemes)); }, [savedSchemes]);
  useEffect(() => { localStorage.setItem('ys_checked_docs', JSON.stringify(checkedDocs)); }, [checkedDocs]);
  useEffect(() => { localStorage.setItem('ys_doc_vault', JSON.stringify(docVault)); }, [docVault]);
  useEffect(() => { localStorage.setItem('ys_app_statuses', JSON.stringify(appStatuses)); }, [appStatuses]);
  useEffect(() => { localStorage.setItem('ys_reminders', JSON.stringify(reminders)); }, [reminders]);
  useEffect(() => { localStorage.setItem('ys_profile_cat', selectedCategory || ''); }, [selectedCategory]);
  useEffect(() => { localStorage.setItem('ys_profile_age', age || ''); }, [age]);
  useEffect(() => { localStorage.setItem('ys_profile_state', stateName || 'All India'); }, [stateName]);
  useEffect(() => { localStorage.setItem('ys_profile_tags', JSON.stringify(crossTags)); }, [crossTags]);

  const refreshLiveData = async () => {
    fetch(`${API_BASE}/api/health`).catch(() => {});
    fetch(`${API_BASE}/api/news-ticker`).then(r => r.json()).then(d => Array.isArray(d?.items) && setNewsItems(d.items)).catch(() => {});
    fetch(`${API_BASE}/api/stats`).then(r => r.json()).then(d => d && typeof d.totalSchemes === 'number' && setStats(d)).catch(() => {});
    try {
      const r = await fetch(`${API_BASE}/api/schemes`);
      if (r.ok) {
        const list = await r.json();
        if (Array.isArray(list) && list.length > 0) {
          setOfflineCatalog(list);
          try { localStorage.setItem('ys_offline_catalog', JSON.stringify(list)); } catch { /* quota */ }
        }
      }
    } catch { /* keep bundled/cached catalog */ }
  };

  useEffect(() => {
    hideSplash();
    // Instant offline catalog hydration (zero-blank-screen on Android & poor networks)
    try {
      const cachedCat = JSON.parse(localStorage.getItem('ys_offline_catalog') || '[]');
      if (Array.isArray(cachedCat) && cachedCat.length > 0) setOfflineCatalog(cachedCat);
    } catch { /* ignore */ }
    loadOfflineCatalog().then(list => {
      if (Array.isArray(list) && list.length > 0) {
        setOfflineCatalog(prev => (prev.length >= list.length ? prev : list));
        setStats(prev => (prev.totalSchemes > 0 ? prev : { ...prev, totalSchemes: list.length }));
      }
    });
    const unsubNet = subscribeNetwork(online => setIsOnline(online));
    refreshLiveData();
    return () => { unsubNet(); stopSpeech(); };
  }, []);

  useEffect(() => {
    return registerAndroidBackButton(() => {
      if (activeSchemeModal) { setActiveSchemeModal(null); return true; }
      if (selectedScheme) { setSelectedScheme(null); return true; }
      if (isChatOpen) { setIsChatOpen(false); return true; }
      if (isFilterOpen) { setIsFilterOpen(false); return true; }
      if (isNewsOpen) { setIsNewsOpen(false); return true; }
      if (view !== 'home') { setView('home'); return true; }
      const now = Date.now();
      if (now - lastBackRef.current < 2000) return false;
      lastBackRef.current = now;
      setExitToast(true);
      setTimeout(() => setExitToast(false), 2000);
      return true;
    });
  }, [activeSchemeModal, selectedScheme, isChatOpen, isFilterOpen, isNewsOpen, view]);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chatMessages, isChatOpen]);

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
    if (!SpeechRec) { alert('Voice input works in Chrome / Edge.'); return; }
    playSoftChime(voiceOn, 740);
    const rec = new SpeechRec();
    rec.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    setIsListening(true);
    rec.onresult = e => {
      const spoken = e.results?.[0]?.[0]?.transcript || '';
      if (target === 'search') {
        setQueryText(spoken);
        runMatch({ categoryOverride: selectedCategory || 'all', queryOverride: spoken, pageNum: 1 });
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
    playSoftChime(voiceOn, 820);
    setSavedSchemes(prev => (prev.some(s => s.id === scheme.id) ? prev.filter(s => s.id !== scheme.id) : [scheme, ...prev]));
  };

  const toggleDocCheck = (schemeId, docName) => {
    playSoftChime(voiceOn, 880);
    const key = `${schemeId}::${docName}`;
    setCheckedDocs(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const runMatch = async ({ categoryOverride = null, subTrackOverride = null, queryOverride = null, typeOverride = null, pageNum = 1, append = false } = {}) => {
    const cat = categoryOverride !== null ? categoryOverride : (selectedCategory || 'all');
    const st = subTrackOverride !== null ? subTrackOverride : subTrack;
    const q = queryOverride !== null ? queryOverride : queryText;
    const oType = typeOverride !== null ? typeOverride : opportunityType;

    setLoading(true);
    setErrorMsg('');
    stopSpeech();

    try {
      const body = JSON.stringify({
        category: cat,
        subTrack: st,
        age: age ? Number(age) : null,
        state: stateName === 'All India' ? '' : stateName,
        crossTags,
        freeText: q,
        opportunityType: oType,
        page: pageNum,
        limit: 18
      });
      const cacheKey = `ys_match:${body}`;
      const apply = data => {
        const incoming = Array.isArray(data.exactMatches) ? data.exactMatches : (data.matches || []);
        setExactMatches(prev => (append ? [...prev, ...incoming] : incoming));
        setTotalExact(data.totalExact ?? incoming.length);
        setHasMore(Boolean(data.hasMore));
        setPage(pageNum);
        if (!append) {
          setAlsoEligible(Array.isArray(data.alsoEligible) ? data.alsoEligible : []);
          setDetectedIntent(data.detectedIntent || null);
          setDetectedDomain(data.detectedDomain || null);
        }
        setView('results');
      };
      let cached = null;
      try { cached = JSON.parse(localStorage.getItem(cacheKey)); } catch { /* no cache */ }
      if (cached && !append) apply(cached); // show last results while the server wakes
      try {
        const res = await fetch(`${API_BASE}/api/match`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
        if (!res.ok) throw new Error('Match failed');
        const data = await res.json();
        apply(data);
        try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch { /* storage full */ }
      } catch (err) {
        if (offlineCatalog.length > 0 && !append) {
          const localHits = matchOfflineSchemes(offlineCatalog, { category: cat, freeText: q, opportunityType: oType, state: stateName, crossTags });
          apply({ exactMatches: localHits, totalExact: localHits.length, hasMore: false, alsoEligible: [] });
        } else if (cached) {
          if (append) apply(cached);
        } else {
          throw err;
        }
      }
    } catch {
      setErrorMsg(language === 'hi' ? 'सर्वर अभी शुरू हो रहा है—5 सेकंड बाद फिर दबाएं।' : 'Server is waking up—tap Search again in a few seconds.');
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
          formData: { category: selectedCategory || 'all', subTrack, age: age ? Number(age) : null, state: stateName === 'All India' ? '' : stateName, crossTags, freeText: queryText },
          resultsContext: exactMatches.slice(0, 6),
          chatHistory: nextHistory.slice(-6),
          language
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error('Chat failed');
      if (data.modelLabel) setActiveModel(data.modelLabel);
      setChatMessages(p => [...p, { sender: 'bot', text: data.reply, modelLabel: data.modelLabel || 'Helper' }]);
    } catch {
      setChatMessages(p => [...p, { sender: 'bot', text: 'Helper is waking up—try again in a moment.', modelLabel: 'Offline' }]);
    } finally {
      setChatLoading(false);
    }
  };

  const shareOnWhatsApp = scheme => {
    shareSchemeNative({ title: scheme.title, text: scheme.description?.slice(0, 110), path: schemePath(scheme) });
  };

  const toggleVaultDoc = docId => setDocVault(prev => ({ ...prev, [docId]: !prev[docId] }));
  const setSchemeAppStatus = (scheme, st) => {
    setAppStatuses(prev => ({ ...prev, [scheme.id]: st }));
    if (!savedSchemes.some(x => x.id === scheme.id)) {
      setSavedSchemes(prev => [scheme, ...prev]);
    }
  };

  const sendFeedback = async (schemeId, rating, stage = 'post_summary') => {
    setFeedbackMap(prev => ({ ...prev, [schemeId]: rating }));
    try {
      await fetch(`${API_BASE}/api/feedback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ schemeId, sessionId, rating, stage }) });
    } catch { /* ignore */ }
  };

  const formatVerifiedShort = iso => {
    if (!iso) return null;
    const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (Number.isNaN(d) || d < 0) return null;
    if (d === 0) return language === 'hi' ? 'आज जांचा गया' : 'Verified today';
    if (d === 1) return language === 'hi' ? 'कल जांचा गया' : 'Verified 1d ago';
    return language === 'hi' ? `${d} दिन पहले जांचा` : `Verified ${d}d ago`;
  };

  const renderSchemeCard = scheme => {
    const deadline = scheme.eligibility?.deadline || 'Open';
    const firstPerk = scheme.eligibility?.perks?.[0];
    const isSaved = savedSchemes.some(s => s.id === scheme.id);
    const docs = scheme.eligibility?.requiredDocuments || [];
    const readiness = computeDocReadiness(scheme, docVault, checkedDocs);
    const readyCount = readiness.ready;
    const schemeStatus = appStatuses[scheme.id];
    const hasReminder = Boolean(reminders[scheme.id]);
    const verifiedText = formatVerifiedShort(scheme.eligibility?.lastVerifiedAt);
    const host = (() => { try { return scheme.link ? new URL(scheme.link).hostname.replace(/^www\./, '') : ''; } catch { return ''; } })();

    return (
      <article key={scheme.id} className="ys-scheme-card">
        <div className="ys-card-top">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="ys-badge ys-badge-green">{(scheme.opportunityType || scheme.category).replace(/_/g, ' ')}</span>
            <span className="ys-badge ys-badge-amber"><Calendar size={12} /> {deadline}</span>
          </div>
          <button
            type="button"
            className={`ys-save-btn ${isSaved ? 'is-saved' : ''}`}
            aria-label={isSaved ? 'Remove bookmark' : 'Save scheme'}
            onClick={() => toggleSaveScheme(scheme)}
          >
            <Bookmark size={16} fill={isSaved ? 'currentColor' : 'none'} />
          </button>
        </div>

        <h3 className="ys-scheme-title">{scheme.title}</h3>
        <p className="ys-scheme-desc">{scheme.description}</p>
        {firstPerk && <div className="ys-benefit-pill">✓ {firstPerk}</div>}

        <div className="ys-card-meta">
          <span className="ys-meta-trust">
            {verifiedText ? (
              <><ShieldCheck size={14} className="ys-trust-ok" /> {verifiedText}</>
            ) : scheme.matchReasons?.[0] ? (
              <>✓ {scheme.matchReasons[0]}</>
            ) : host ? (
              <><Globe size={13} /> {host}</>
            ) : null}
          </span>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {hasReminder && <span className="ys-meta-docs" title="Reminder set"><Bell size={13} /></span>}
            {schemeStatus === 'applied' && <span className="ys-badge ys-badge-green" style={{ padding: '2px 7px', fontSize: 10.5 }}>Applied ✓</span>}
            {docs.length > 0 && (
              <span className={`ys-meta-docs ${readyCount === docs.length ? 'is-all-ready' : ''}`}>
                <FileCheck2 size={14} /> {readyCount}/{docs.length}
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button className="ys-btn ys-btn-primary" style={{ flex: 1, gap: 6 }} onClick={() => { hapticTap('LIGHT'); if (isNativeAndroid()) setActiveSchemeModal(scheme); else setActiveSchemeModal(scheme); }}>
            <span>{t.docsApply}</span>
            <ArrowUpRight size={16} />
          </button>
          <button
            className="ys-btn ys-btn-icon"
            aria-label={isSpeaking ? 'Stop audio' : 'Listen aloud'}
            onClick={() => (isSpeaking ? stopSpeech() : speakText(scheme.eligibility?.interactiveSummary || `${scheme.title}. ${scheme.description}`))}
          >
            {isSpeaking ? <Square size={16} /> : <Volume2 size={18} />}
          </button>
        </div>
      </article>
    );
  };

  const activeSubTracks = SUB_TRACKS[selectedCategory] || [];
  const activeFilterCount = (age ? 1 : 0) + (stateName !== 'All India' ? 1 : 0) + crossTags.length;

  const tickerLine = newsItems.length > 0
    ? newsItems.map(n => n.text).join('   •   ')
    : 'YojanaSathi — Verified Schemes, Hackathons, NPTEL Courses, NEET & Farmer Support';

  return (
    <div className="ys-app">
      {/* SLIM TICKER */}
      <div className="ys-ticker" role="button" tabIndex={0} onClick={() => setIsNewsOpen(true)} onKeyDown={e => e.key === 'Enter' && setIsNewsOpen(true)}>
        <span className="ys-ticker-tag">LIVE</span>
        <div className="ys-ticker-scroll"><div className="ys-ticker-text">{tickerLine}</div></div>
        <strong style={{ fontSize: 11.5, color: 'var(--primary)', flexShrink: 0 }}>{t.alerts} ({newsItems.length}) ↗</strong>
      </div>

      {/* CLEAN TOP HEADER (NEVER WRAPS ON MOBILE) */}
      <header className="ys-header">
        <div className="ys-header-inner">
          <button className="ys-brand" onClick={() => setView('home')}>
            <span className="ys-logo-wrap">
              <img src={ASSETS.logo} alt="YojanaSathi" style={{ width: 28, height: 28, objectFit: 'contain' }} onError={e => { e.currentTarget.style.display = 'none'; }} />
            </span>
            <span className="ys-brand-name">YojanaSathi</span>
          </button>

          <div className="ys-nav-actions">
            <button className="ys-btn ys-desktop-only" onClick={() => setView('saved')}>★ {savedSchemes.length}</button>
            <button className="ys-btn ys-btn-primary" onClick={() => setLanguage(l => (l === 'en' ? 'hi' : 'en'))}>
              {language === 'en' ? 'हिंदी' : 'EN'}
            </button>
            <button className="ys-btn ys-btn-icon" title="Sound" onClick={() => { if (isSpeaking) stopSpeech(); setVoiceOn(v => !v); }}>
              {voiceOn ? '🔊' : '🔇'}
            </button>
            <button className="ys-btn ys-btn-icon" title="Theme" onClick={() => setTheme(th => (th === 'light' ? 'dark' : 'light'))}>
              {theme === 'light' ? '🌙' : '☀️'}
            </button>
          </div>
        </div>
      </header>

      <main className="ys-main">
        {!isOnline && (
          <div className="ys-offline-banner" role="status">
            <WifiOff size={15} />
            <span>
              {language === 'hi'
                ? `ऑफलाइन मोड — ${offlineCatalog.length} योजनाएं बिना इंटरनेट के उपलब्ध हैं`
                : `Offline Mode — Browsing ${offlineCatalog.length} saved schemes without internet`}
            </span>
          </div>
        )}
        {/* HOME VIEW */}
        {view === 'home' && (
          <>
            <section className="ys-hero-grid ys-hero-flagship">
              <div className="ys-hero-copy">
                <div className="ys-live-pill">
                  <span className="ys-pulse-dot" aria-hidden="true" />
                  <span>
                    {language === 'hi'
                      ? `${stats.totalSchemes || '400+'} सक्रिय योजनाएं • आधिकारिक पोर्टल`
                      : `${stats.totalSchemes || '400+'} Live Schemes • Official Portals Only`}
                  </span>
                </div>
                <h1 className="ys-hero-title">
                  {language === 'hi' ? (
                    <>योजनाएं और अवसर। <span className="ys-text-accent">एक भरोसेमंद जगह।</span></>
                  ) : (
                    <>Schemes &amp; Opportunities. <span className="ys-text-accent">One Trusted Place.</span></>
                  )}
                </h1>
                <p className="ys-hero-sub">{t.heroSub}</p>

                <form className="ys-search-bar ys-search-elevated" onSubmit={e => { e.preventDefault(); runMatch({ categoryOverride: selectedCategory || 'all', pageNum: 1 }); }}>
                  <input
                    id="ys-main-search"
                    name="search"
                    className="ys-search-input"
                    type="text"
                    placeholder={t.searchPh}
                    value={queryText}
                    onChange={e => setQueryText(e.target.value)}
                  />
                  <button type="button" className={`ys-btn ys-btn-soft ys-btn-icon ${isListening ? 'is-recording' : ''}`} onClick={() => startVoiceInput('search')} title="Speak" aria-label="Voice search">
                    <Mic size={18} />
                  </button>
                  <button type="submit" className="ys-btn ys-btn-primary ys-search-go" disabled={loading}>
                    {loading ? '...' : t.search}
                  </button>
                </form>

                {/* HORIZONTAL SCROLLABLE TYPE CHIPS WITH CLEAN EDGE FADE */}
                <div className="ys-chip-scroll-wrap">
                  <div className="ys-chip-scroll">
                    {TYPE_FILTERS.map(tf => (
                      <button
                        key={tf.id}
                        type="button"
                        className={`ys-chip ${opportunityType === tf.id ? 'active' : ''}`}
                        onClick={() => {
                          setOpportunityType(tf.id);
                          if (tf.id !== 'all') runMatch({ categoryOverride: selectedCategory || 'all', typeOverride: tf.id, pageNum: 1 });
                        }}
                      >
                        {language === 'hi' ? tf.hi : tf.en}
                      </button>
                    ))}
                  </div>
                </div>
                {errorMsg && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 6, fontWeight: 600 }}>{errorMsg}</p>}
              </div>

              <div className="ys-hero-preview" aria-label="Featured opportunities">
                <div className="ys-hp-head">
                  <span className="ys-hp-dot" />
                  <span>{language === 'hi' ? 'सत्यापित आधिकारिक पोर्टल' : 'Verified Official Portals'}</span>
                  <span className="ys-hp-tag">.gov.in ✓</span>
                </div>
                <div className="ys-hp-list">
                  <button
                    type="button"
                    className="ys-hp-item"
                    onClick={() => { hapticTap('LIGHT'); setSelectedCategory('student'); setOpportunityType('student_perk'); runMatch({ categoryOverride: 'student', typeOverride: 'student_perk', pageNum: 1 }); }}
                  >
                    <span className="ys-hp-ico ys-hp-ico-blue"><GraduationCap size={17} /></span>
                    <div className="ys-hp-txt">
                      <strong>{language === 'hi' ? 'छात्र छूट व हैकथॉन' : 'Student Perks & Hackathons'}</strong>
                      <span>Spotify, GitHub Pack, SIH, IIT Internships</span>
                    </div>
                    <ArrowUpRight size={15} className="ys-hp-arr" />
                  </button>
                  <button
                    type="button"
                    className="ys-hp-item"
                    onClick={() => { hapticTap('LIGHT'); setSelectedCategory('farmer'); runMatch({ categoryOverride: 'farmer', pageNum: 1 }); }}
                  >
                    <span className="ys-hp-ico ys-hp-ico-green"><Sprout size={17} /></span>
                    <div className="ys-hp-txt">
                      <strong>{language === 'hi' ? 'पीएम-किसान व कृषि सहायता' : 'PM-KISAN & Farmer Schemes'}</strong>
                      <span>₹6,000/yr · Solar Pump · Crop Insurance</span>
                    </div>
                    <ArrowUpRight size={15} className="ys-hp-arr" />
                  </button>
                  <button
                    type="button"
                    className="ys-hp-item"
                    onClick={() => { hapticTap('LIGHT'); setSelectedCategory('senior_citizen'); runMatch({ categoryOverride: 'senior_citizen', pageNum: 1 }); }}
                  >
                    <span className="ys-hp-ico ys-hp-ico-amber"><HeartHandshake size={17} /></span>
                    <div className="ys-hp-txt">
                      <strong>{language === 'hi' ? 'आयुष्मान 70+ व वरिष्ठ पेंशन' : 'Ayushman 70+ & Senior Care'}</strong>
                      <span>₹5L Free Health Cover · SCSS · Pension</span>
                    </div>
                    <ArrowUpRight size={15} className="ys-hp-arr" />
                  </button>
                </div>
                <div className="ys-hp-foot">
                  <span><ShieldCheck size={13} /> {language === 'hi' ? '100% मुफ्त व सीधा लिंक' : 'Zero Middlemen'}</span>
                  <button type="button" className="ys-hp-vault-btn" onClick={() => { hapticTap('LIGHT'); setView('vault'); }}>
                    <FolderCheck size={13} /> {language === 'hi' ? 'डॉक्यूमेंट वॉल्ट' : 'Doc Vault'}
                  </button>
                </div>
              </div>
            </section>

            {/* COMPACT LIVE STATS STRIP */}
            <section className="ys-stats-bar" aria-label="Platform highlights">
              <div className="ys-stat-item">
                <strong>{stats.totalSchemes ? `${stats.totalSchemes}+` : '400+'}</strong>
                <span>{language === 'hi' ? 'सक्रिय योजनाएं' : 'Live Schemes'}</span>
              </div>
              <div className="ys-stat-item">
                <strong>{stats.trackedSources ? `${stats.trackedSources}+` : '260+'}</strong>
                <span>{language === 'hi' ? 'आधिकारिक पोर्टल' : 'Official Portals'}</span>
              </div>
              <div className="ys-stat-item">
                <strong>EN / हिंदी</strong>
                <span>{language === 'hi' ? 'आवाज़ से खोजें' : 'Voice + Audio'}</span>
              </div>
              <div className="ys-stat-item">
                <strong>100%</strong>
                <span>{language === 'hi' ? 'मुफ़्त व सीधा लिंक' : 'Free & Direct'}</span>
              </div>
            </section>

            {/* PERSONA GRID + COMPACT FILTER BUTTON */}
            <div className="ys-section-head">
              <div>
                <h2>{t.chooseRole}</h2>
                <p className="ys-section-sub">
                  {language === 'hi' ? 'अपनी श्रेणी चुनें — केवल आपके काम की योजनाएं दिखेंगी' : 'Pick your category to see only offers built for you'}
                </p>
              </div>
              <button type="button" className="ys-btn ys-filter-btn" onClick={() => setIsFilterOpen(true)}>
                <SlidersHorizontal size={16} />
                <span>{t.filterBtn}{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
              </button>
            </div>

            <div className="ys-audience-grid">
              {AUDIENCES.map(item => (
                <button
                  key={item.id}
                  type="button"
                  data-role={item.id}
                  className={`ys-audience-tile ${selectedCategory === item.id ? 'selected' : ''}`}
                  onClick={() => {
                    const defaultSub = item.id === 'medical' ? 'medical_neet' : 'all';
                    setSelectedCategory(item.id);
                    setSubTrack(defaultSub);
                    setOpportunityType('all');
                    runMatch({ categoryOverride: item.id, subTrackOverride: defaultSub, typeOverride: 'all', pageNum: 1 });
                  }}
                >
                  <span className="ys-tile-icon"><item.icon size={22} aria-hidden="true" /></span>
                  <span style={{ minWidth: 0 }}>
                    <span className="ys-tile-name">{language === 'hi' ? item.hi : item.en}</span>
                    <span className="ys-tile-hint">{language === 'hi' ? item.hintHi : item.hintEn}</span>
                  </span>
                </button>
              ))}
            </div>

            {/* LIVE & TRENDING NOW SHOWCASE */}
            {newsItems.length > 0 && (
              <section className="ys-trending-section">
                <div className="ys-section-head">
                  <div>
                    <h2><Sparkles size={18} style={{ color: 'var(--primary)', verticalAlign: '-3px', marginRight: 6 }} />{language === 'hi' ? 'अभी खुले प्रमुख अवसर' : 'Live & Trending Now'}</h2>
                    <p className="ys-section-sub">
                      {language === 'hi' ? 'सीधे आधिकारिक लिंक व कागज़ात की सूची देखने के लिए टैप करें' : 'Tap any card for eligibility, document checklist & official link'}
                    </p>
                  </div>
                  <button type="button" className="ys-btn ys-btn-soft" onClick={() => runMatch({ categoryOverride: 'all', pageNum: 1 })}>
                    <span>{language === 'hi' ? 'सभी देखें' : 'Browse All'}</span>
                    <ArrowUpRight size={15} />
                  </button>
                </div>

                <div className="ys-trending-grid">
                  {newsItems.slice(0, 6).map(item => (
                    <a key={item.id} href={schemePath(item)} className="ys-trending-card">
                      <div className="ys-trending-top">
                        <span className={`ys-badge ${item.badge === 'DEADLINE' ? 'ys-badge-amber' : 'ys-badge-green'}`}>
                          {item.badge === 'DEADLINE' ? item.deadline : (language === 'hi' ? 'खुला है' : 'Open')}
                        </span>
                        <ArrowUpRight size={16} className="ys-trending-arrow" />
                      </div>
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                    </a>
                  ))}
                </div>
              </section>
            )}

            {/* 3-STEP HOW IT WORKS TRUST STRIP */}
            <section className="ys-how-strip">
              <div className="ys-how-card">
                <span className="ys-how-num">01</span>
                <div>
                  <h3>{language === 'hi' ? 'श्रेणी चुनें या बोलें' : 'Pick a Role or Speak'}</h3>
                  <p>{language === 'hi' ? 'हिंदी या अंग्रेजी में बोलकर तुरंत अपने काम की योजना खोजें।' : 'Tap your role or use voice search in Hindi or English.'}</p>
                </div>
              </div>
              <div className="ys-how-card">
                <span className="ys-how-num">02</span>
                <div>
                  <h3>{language === 'hi' ? 'कागज़ात तैयार करें' : 'Check Your Documents'}</h3>
                  <p>{language === 'hi' ? 'आधार, आय प्रमाण पत्र आदि की चेकलिस्ट पर टिक करें और WhatsApp पर भेजें।' : 'Tick off Aadhaar, income proof, or bonafide and share on WhatsApp.'}</p>
                </div>
              </div>
              <div className="ys-how-card">
                <span className="ys-how-num">03</span>
                <div>
                  <h3>{language === 'hi' ? 'सीधा आधिकारिक आवेदन' : 'Apply Direct & Free'}</h3>
                  <p>{language === 'hi' ? 'कोई बिचौलिया नहीं — सीधे .gov.in या आधिकारिक पोर्टल पर आवेदन करें।' : 'Zero middlemen — jump straight to verified .gov.in & official portals.'}</p>
                </div>
              </div>
            </section>

            {/* CLEAN FLAGSHIP FOOTER */}
            <footer className="ys-footer">
              <div className="ys-footer-brand">
                <ShieldCheck size={17} style={{ color: 'var(--primary)' }} />
                <span><strong>YojanaSathi</strong> — {language === 'hi' ? 'हर भारतीय के लिए सरल व भरोसेमंद योजना पोर्टल' : 'Built for every Indian citizen, from farmers to students.'}</span>
              </div>
              <div className="ys-footer-links">
                <a href="/sitemap.xml">Sitemap</a>
                <span>•</span>
                <button type="button" className="ys-link-btn" onClick={() => setIsNewsOpen(true)}>
                  {language === 'hi' ? `अलर्ट (${newsItems.length})` : `Live Alerts (${newsItems.length})`}
                </button>
              </div>
            </footer>
          </>
        )}

        {/* RESULTS VIEW */}
        {view === 'results' && (
          <section>
            <div className="ys-section-head" style={{ marginTop: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <button className="ys-btn ys-btn-icon" onClick={() => setView('home')}>←</button>
                <h1 style={{ fontSize: 18, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {t.exactTitle} ({totalExact})
                </h1>
              </div>
              <button className="ys-btn" onClick={() => setIsFilterOpen(true)}>
                ⚙️ {t.filterBtn}{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </button>
            </div>

            {/* Search Bar */}
            <form className="ys-search-bar" onSubmit={e => { e.preventDefault(); runMatch({ pageNum: 1 }); }}>
              <input id="ys-res-search" name="resSearch" className="ys-search-input" type="text" placeholder={t.searchPh} value={queryText} onChange={e => setQueryText(e.target.value)} />
              <button type="button" className="ys-btn ys-btn-soft ys-btn-icon" onClick={() => startVoiceInput('search')}>🎤</button>
              <button type="submit" className="ys-btn ys-btn-primary">{t.search}</button>
            </form>

            {/* Precision Sub-Track Pills (e.g. Engineering vs NEET vs School / Tech Teacher) */}
            {activeSubTracks.length > 0 && (
              <div className="ys-chip-scroll">
                {activeSubTracks.map(st => (
                  <button
                    key={st.id}
                    className={`ys-chip ${subTrack === st.id ? 'active' : ''}`}
                    onClick={() => { setSubTrack(st.id); runMatch({ subTrackOverride: st.id, pageNum: 1 }); }}
                  >
                    {language === 'hi' ? st.hi : st.en}
                  </button>
                ))}
              </div>
            )}

            {/* Type Pills */}
            <div className="ys-chip-scroll" style={{ marginBottom: 10 }}>
              {TYPE_FILTERS.map(tf => (
                <button
                  key={tf.id}
                  className={`ys-chip ${opportunityType === tf.id ? 'active' : ''}`}
                  onClick={() => { setOpportunityType(tf.id); runMatch({ typeOverride: tf.id, pageNum: 1 }); }}
                >
                  {language === 'hi' ? tf.hi : tf.en}
                </button>
              ))}
            </div>

            {(detectedDomain || detectedIntent) && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {detectedDomain && detectedDomain !== 'all' && (
                  <span className="ys-badge ys-badge-green">Persona: {detectedDomain.replace('_', ' ')}</span>
                )}
                {detectedIntent && (
                  <span className="ys-badge ys-badge-blue">Only: {detectedIntent.replace('_', ' ')}</span>
                )}
              </div>
            )}

            {exactMatches.length === 0 ? (
              <div className="ys-scheme-card" style={{ textAlign: 'center', padding: 24 }}>
                <p style={{ fontSize: 14, marginBottom: 10 }}>No exact matches for this strict filter.</p>
                <button className="ys-btn ys-btn-primary" onClick={() => { setQueryText(''); setOpportunityType('all'); setSubTrack('all'); runMatch({ queryOverride: '', typeOverride: 'all', subTrackOverride: 'all', pageNum: 1 }); }}>
                  Show All in Category
                </button>
              </div>
            ) : (
              <>
                <div className="ys-results-grid">{exactMatches.map(renderSchemeCard)}</div>
                {hasMore && (
                  <div style={{ textAlign: 'center', marginTop: 14 }}>
                    <button className="ys-btn" disabled={loading} onClick={() => runMatch({ pageNum: page + 1, append: true })}>
                      {loading ? 'Loading...' : 'Load More Opportunities ↓'}
                    </button>
                  </div>
                )}
              </>
            )}

            {alsoEligible.length > 0 && (
              <div className="ys-also-section">
                <h2 style={{ fontSize: 17, fontWeight: 800, color: 'var(--primary)' }}>✨ {t.alsoTitle} ({alsoEligible.length})</h2>
                <p style={{ fontSize: 13, color: 'var(--text-body)', margin: '2px 0 10px' }}>{t.alsoSub}</p>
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
              <button className="ys-btn" onClick={() => setView('home')}>← {t.home}</button>
            </div>
            {savedSchemes.length === 0 ? (
              <div className="ys-scheme-card" style={{ textAlign: 'center', padding: 24 }}>
                Tap ☆ on any scheme to bookmark it and track your required documents here.
              </div>
            ) : (
              <div className="ys-results-grid">{savedSchemes.map(renderSchemeCard)}</div>
            )}
          </section>
        )}

        {view === 'vault' && (
          <DocumentVaultView
            language={language}
            docVault={docVault}
            onToggleVaultDoc={toggleVaultDoc}
          />
        )}

        {view === 'profile' && (
          <CitizenProfileView
            language={language} setLanguage={setLanguage}
            theme={theme} setTheme={setTheme}
            voiceOn={voiceOn} setVoiceOn={setVoiceOn}
            selectedCategory={selectedCategory} setSelectedCategory={setSelectedCategory}
            age={age} setAge={setAge}
            stateName={stateName} setStateName={setStateName}
            crossTags={crossTags} setCrossTags={setCrossTags}
            audiences={AUDIENCES} indianStates={INDIAN_STATES} specialChips={SPECIAL_CHIPS}
            isOnline={isOnline} offlineCount={offlineCatalog.length}
            onApplyProfile={() => runMatch({ categoryOverride: selectedCategory || 'all', pageNum: 1 })}
            onRefreshCatalog={refreshLiveData}
          />
        )}
      </main>

      {/* FILTER BOTTOM SHEET (AGE / STATE / TAGS) */}
      {isFilterOpen && (
        <div className="ys-overlay" onClick={() => setIsFilterOpen(false)}>
          <div className="ys-sheet" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800 }}>⚙️ {t.filterBtn} Profile</h2>
              <button className="ys-btn ys-btn-icon" onClick={() => setIsFilterOpen(false)}>✕</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>Age</label>
                <input id="ys-age" name="age" className="ys-mini-input" type="number" min="1" max="110" placeholder="e.g. 21" value={age} onChange={e => setAge(e.target.value)} />
              </div>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>State</label>
                <select id="ys-state" name="state" className="ys-mini-select" value={stateName} onChange={e => setStateName(e.target.value)}>
                  {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
              {SPECIAL_CHIPS.map(chip => (
                <button key={chip.id} type="button" className={`ys-chip ${crossTags.includes(chip.id) ? 'active' : ''}`} onClick={() => toggleTag(chip.id)}>
                  {crossTags.includes(chip.id) ? '✓ ' : '+ '}{language === 'hi' ? chip.hi : chip.en}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
              <button className="ys-btn" style={{ flex: 1 }} onClick={() => { setAge(''); setStateName('All India'); setCrossTags([]); }}>Reset</button>
              <button className="ys-btn ys-btn-primary" style={{ flex: 2 }} onClick={() => { setIsFilterOpen(false); runMatch({ pageNum: 1 }); }}>Apply Filters</button>
            </div>
          </div>
        </div>
      )}

      {/* DETAILS & CHECKLIST BOTTOM SHEET */}
      {selectedScheme && (() => {
        const docs = selectedScheme.eligibility?.requiredDocuments || [];
        const ready = docs.filter(d => checkedDocs[`${selectedScheme.id}::${d}`]).length;
        return (
          <div className="ys-overlay" onClick={() => setSelectedScheme(null)}>
            <div className="ys-sheet" onClick={e => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <h2 style={{ fontSize: 18, fontWeight: 800 }}>{selectedScheme.title}</h2>
                <button className="ys-btn ys-btn-icon" onClick={() => setSelectedScheme(null)}>✕</button>
              </div>
              <p style={{ marginTop: 8, fontSize: 14, color: 'var(--text-body)' }}>{selectedScheme.description}</p>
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
                <div style={{ marginTop: 14 }}>
                  <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Benefits</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {selectedScheme.eligibility.perks.map((p, i) => <div key={i} className="ys-benefit-pill">✓ {p}</div>)}
                  </div>
                </div>
              )}
              {docs.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <h4 style={{ fontSize: 13, fontWeight: 700 }}>Document Checklist</h4>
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
            </div>
          </div>
        );
      })()}

      {/* ALERTS MODAL */}
      {isNewsOpen && (
        <div className="ys-overlay" onClick={() => setIsNewsOpen(false)}>
          <div className="ys-sheet" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 style={{ fontSize: 17, fontWeight: 800 }}>🔔 Live Alerts</h2>
              <button className="ys-btn ys-btn-icon" onClick={() => setIsNewsOpen(false)}>✕</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {newsItems.map((n, i) => (
                <div key={n.id || i} className="ys-scheme-card" style={{ padding: 11 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="ys-badge ys-badge-amber">{n.badge || 'OPEN'}</span>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{n.deadline}</span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{n.title}</div>
                  {n.link && n.link !== '#' && <a href={n.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12.5, fontWeight: 600 }}>Open Notice ↗</a>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* DESKTOP HELPER FAB */}
      {!isChatOpen && (
        <button className="ys-chat-fab" onClick={() => setIsChatOpen(true)}>
          <span className="ys-avatar-circle">
            <img src={ASSETS.helper} alt="Helper" style={{ width: 30, height: 30, objectFit: 'contain' }} onError={e => { e.currentTarget.style.display = 'none'; }} />
          </span>
          <span>{t.helper}</span>
        </button>
      )}

      {/* HELPER CHAT DRAWER */}
      {isChatOpen && (
        <aside className="ys-chat-drawer">
          <div className="ys-chat-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="ys-avatar-circle" style={{ width: 32, height: 32 }}>
                <img src={ASSETS.helper} alt="Helper" style={{ width: 26, height: 26, objectFit: 'contain' }} onError={e => { e.currentTarget.style.display = 'none'; }} />
              </span>
              <div>
                <div style={{ fontWeight: 800, fontSize: 14 }}>YojanaSathi {t.helper}</div>
                <div style={{ fontSize: 10.5, opacity: 0.9 }}>{activeModel}</div>
              </div>
            </div>
            <button style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: '#fff', padding: '5px 10px', borderRadius: 8, cursor: 'pointer', fontWeight: 700 }} onClick={() => setIsChatOpen(false)}>✕</button>
          </div>
          <div className="ys-chat-body">
            {chatMessages.map((m, idx) => (
              <div key={idx} className={`ys-bubble ${m.sender === 'user' ? 'ys-bubble-user' : 'ys-bubble-bot'}`}>
                <div>{m.text}</div>
                {m.sender === 'bot' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 5, fontSize: 11, color: 'var(--text-muted)' }}>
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
          <form className="ys-chat-foot" onSubmit={e => { e.preventDefault(); sendChat(); }}>
            <button type="button" className="ys-btn ys-btn-icon" onClick={() => startVoiceInput('chat')}>🎤</button>
            <input id="ys-chat-input" name="chatInput" className="ys-mini-input" style={{ height: 36 }} type="text" placeholder={t.helperPh} value={chatInput} onChange={e => setChatInput(e.target.value)} />
            <button type="submit" className="ys-btn ys-btn-primary" disabled={chatLoading || !chatInput.trim()}>Send</button>
          </form>
        </aside>
      )}

      {/* IN-APP SCHEME DETAIL SHEET (INSTANT, OFFLINE-CAPABLE, REMINDERS & TRACKER) */}
      <InAppSchemeModal
        scheme={activeSchemeModal}
        language={language}
        docVault={docVault}
        checkedDocs={checkedDocs}
        onToggleSchemeDoc={toggleDocCheck}
        isSaved={Boolean(activeSchemeModal && savedSchemes.some(x => x.id === activeSchemeModal.id))}
        onToggleSave={toggleSaveScheme}
        appStatus={activeSchemeModal ? (appStatuses[activeSchemeModal.id] || '') : ''}
        onSetAppStatus={setSchemeAppStatus}
        reminder={activeSchemeModal ? reminders[activeSchemeModal.id] : null}
        onSetReminder={(id, info) => setReminders(prev => ({ ...prev, [id]: info }))}
        onClearReminder={id => setReminders(prev => { const n = { ...prev }; delete n[id]; return n; })}
        isSpeaking={isSpeaking}
        onSpeak={speakText}
        onStopSpeak={stopSpeech}
        onClose={() => setActiveSchemeModal(null)}
      />

      {exitToast && (
        <div className="ys-exit-toast">
          {language === 'hi' ? 'बाहर निकलने के लिए फिर से Back दबाएं' : 'Press Back again to exit YojanaSathi'}
        </div>
      )}

      {/* NATIVE-APP 5-TAB BOTTOM NAVIGATION BAR */}
      <nav className="ys-bottom-nav ys-bottom-nav-5" aria-label="Mobile navigation">
        <button className={`ys-bnav-item ${view === 'home' && !isChatOpen ? 'active' : ''}`} onClick={() => { hapticTap('LIGHT'); setIsChatOpen(false); setView('home'); }}>
          <Home size={20} className="ys-bnav-svg" />
          <span>{t.home}</span>
        </button>
        <button className={`ys-bnav-item ${view === 'results' && !isChatOpen ? 'active' : ''}`} onClick={() => { hapticTap('LIGHT'); setIsChatOpen(false); if (exactMatches.length === 0) runMatch({ categoryOverride: selectedCategory || 'all', pageNum: 1 }); else setView('results'); }}>
          <Search size={20} className="ys-bnav-svg" />
          <span>{t.explore}</span>
        </button>
        <button className={`ys-bnav-item ${view === 'vault' && !isChatOpen ? 'active' : ''}`} onClick={() => { hapticTap('LIGHT'); setIsChatOpen(false); setView('vault'); }}>
          <FolderCheck size={20} className="ys-bnav-svg" />
          <span>{language === 'hi' ? 'वॉल्ट' : 'Vault'}</span>
        </button>
        <button className={`ys-bnav-item ${view === 'saved' && !isChatOpen ? 'active' : ''}`} onClick={() => { hapticTap('LIGHT'); setIsChatOpen(false); setView('saved'); }}>
          <Bookmark size={20} className="ys-bnav-svg" />
          <span>{t.saved}{savedSchemes.length > 0 ? ` (${savedSchemes.length})` : ''}</span>
        </button>
        <button className={`ys-bnav-item ${view === 'profile' && !isChatOpen ? 'active' : ''}`} onClick={() => { hapticTap('LIGHT'); setIsChatOpen(false); setView('profile'); }}>
          <UserCheck size={20} className="ys-bnav-svg" />
          <span>{language === 'hi' ? 'प्रोफ़ाइल' : 'Profile'}</span>
        </button>
      </nav>

      {/* DESKTOP FOOTER */}
      <footer className="ys-footer">
        <img src={ASSETS.logo} alt="" style={{ width: 18, height: 18, objectFit: 'contain' }} onError={e => { e.currentTarget.style.display = 'none'; }} />
        <span>YojanaSathi · {stats.totalSchemes} Verified Schemes · {stats.trackedSources || 61} Tracked Portals</span>
      </footer>
    </div>
  );
}
