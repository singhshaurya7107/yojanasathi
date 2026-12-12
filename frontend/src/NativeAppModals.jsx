import React, { useState } from 'react';
import {
  ArrowLeft, Bell, BellOff, Bookmark, Calendar, Check, CheckCircle2,
  ExternalLink, FileCheck2, FolderCheck, Globe, Moon, RefreshCw, Share2,
  ShieldCheck, Sparkles, Square, Sun, UserCheck, Volume2, Wifi, WifiOff
} from 'lucide-react';
import { schemePath } from './slug.js';
import {
  hapticTap, openExternalPortal, shareSchemeNative,
  scheduleSchemeReminder, cancelSchemeReminder
} from './native.js';

export const STANDARD_DOCUMENTS = [
  { id: 'aadhaar', en: 'Aadhaar Card', hi: 'आधार कार्ड', match: ['aadhaar', 'aadhar'] },
  { id: 'pan', en: 'PAN Card', hi: 'पैन कार्ड', match: ['pan'] },
  { id: 'bank', en: 'Bank Passbook (Aadhaar Linked)', hi: 'बैंक पासबुक (आधार लिंक)', match: ['bank', 'passbook', 'account'] },
  { id: 'income', en: 'Income Certificate', hi: 'आय प्रमाण पत्र', match: ['income'] },
  { id: 'caste', en: 'Caste / Category Certificate', hi: 'जाति प्रमाण पत्र', match: ['caste', 'sc', 'st', 'obc', 'ews', 'minority'] },
  { id: 'domicile', en: 'Domicile / Residence Proof', hi: 'निवास प्रमाण पत्र', match: ['domicile', 'residence', 'ration'] },
  { id: 'student_id', en: 'College / School ID or .edu Email', hi: 'कॉलेज / स्कूल आईडी', match: ['college', 'school', 'student id', 'edu', 'bonafide', 'university'] },
  { id: 'marksheet', en: 'Latest Marksheet / Degree', hi: 'ताज़ा मार्कशीट / डिग्री', match: ['marksheet', 'certificate', 'degree', 'educational'] },
  { id: 'resume', en: 'Resume / CV', hi: 'रिज़्यूमे / CV', match: ['resume', 'cv'] },
  { id: 'land', en: 'Land Records (Khatauni / 7-12)', hi: 'भूमि रिकॉर्ड (खतौनी / 7-12)', match: ['land', 'khatauni', '7-12', 'kisan'] },
  { id: 'senior', en: 'Senior Citizen Card / Pension PPO', hi: 'वरिष्ठ नागरिक कार्ड / पेंशन PPO', match: ['senior', 'ppo', 'pension', 'age proof'] },
  { id: 'udid', en: 'UDID Disability Certificate', hi: 'UDID दिव्यांग प्रमाण पत्र', match: ['udid', 'disability', 'pwd'] },
  { id: 'udyam', en: 'Udyam / DPIIT Startup Registration', hi: 'उद्यम / स्टार्टअप पंजीकरण', match: ['udyam', 'dpiit', 'startup', 'msme', 'gst'] },
  { id: 'abha', en: 'ABHA Health ID / Ration Card', hi: 'आभा हेल्थ आईडी / राशन कार्ड', match: ['abha', 'health', 'ration', 'prescription', 'medical'] }
];

export function isDocReadyInVault(docLabel, vaultMap = {}) {
  const low = String(docLabel || '').toLowerCase();
  for (const std of STANDARD_DOCUMENTS) {
    if (vaultMap[std.id] && std.match.some(k => low.includes(k))) {
      return true;
    }
  }
  return false;
}

export function computeDocReadiness(scheme, vaultMap = {}, checkedDocs = {}) {
  const docs = Array.isArray(scheme?.eligibility?.requiredDocuments) ? scheme.eligibility.requiredDocuments : [];
  if (docs.length === 0) return { ready: 0, total: 0, missing: [] };
  let ready = 0;
  const missing = [];
  for (const d of docs) {
    if (checkedDocs[`${scheme.id}::${d}`] || isDocReadyInVault(d, vaultMap)) {
      ready++;
    } else {
      missing.push(d);
    }
  }
  return { ready, total: docs.length, missing };
}

export function DocumentVaultView({ language, docVault, onToggleVaultDoc }) {
  const readyCount = STANDARD_DOCUMENTS.filter(d => docVault[d.id]).length;
  const pct = Math.round((readyCount / STANDARD_DOCUMENTS.length) * 100);

  return (
    <section className="ys-app-panel">
      <div className="ys-panel-hero">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <span className="ys-badge ys-badge-green" style={{ marginBottom: 6 }}>
              <FolderCheck size={13} /> {language === 'hi' ? 'ऑफलाइन डॉक्यूमेंट वॉल्ट' : 'Offline Document Vault'}
            </span>
            <h2 style={{ margin: '4px 0', fontSize: 22 }}>
              {language === 'hi' ? 'अपने तैयार कागज़ात चुनें' : 'Your Document Readiness'}
            </h2>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
              {language === 'hi'
                ? 'एक बार टिक करें — हर योजना कार्ड पर तुरंत दिखेगा कि आप आवेदन के लिए तैयार हैं या नहीं। डेटा केवल आपके फोन में रहता है।'
                : 'Check off documents you already have once — every scheme card instantly shows your readiness. Stored 100% locally on your phone.'}
            </p>
          </div>
          <div className="ys-vault-ring">
            <strong>{pct}%</strong>
            <span>{readyCount}/{STANDARD_DOCUMENTS.length}</span>
          </div>
        </div>
        <div className="ys-progress-track" style={{ marginTop: 14 }}>
          <div className="ys-progress-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="ys-vault-grid">
        {STANDARD_DOCUMENTS.map(doc => {
          const on = Boolean(docVault[doc.id]);
          return (
            <button
              key={doc.id}
              type="button"
              className={`ys-vault-item ${on ? 'is-ready' : ''}`}
              onClick={() => { hapticTap('LIGHT'); onToggleVaultDoc(doc.id); }}
            >
              <span className={`ys-vault-check ${on ? 'on' : ''}`}>
                {on && <Check size={14} strokeWidth={3} />}
              </span>
              <span className="ys-vault-label">{language === 'hi' ? doc.hi : doc.en}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function CitizenProfileView({
  language, setLanguage, theme, setTheme, voiceOn, setVoiceOn,
  selectedCategory, setSelectedCategory, age, setAge, stateName, setStateName,
  crossTags, setCrossTags, audiences, indianStates, specialChips,
  isOnline, offlineCount, onApplyProfile, onRefreshCatalog
}) {
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    await hapticTap('MEDIUM');
    await onRefreshCatalog();
    setTimeout(() => setRefreshing(false), 600);
  };

  return (
    <section className="ys-app-panel">
      <div className="ys-panel-hero">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="ys-badge ys-badge-green" style={{ marginBottom: 6 }}>
              <UserCheck size={13} /> {language === 'hi' ? 'मेरी प्रोफ़ाइल' : 'Smart Citizen Profile'}
            </span>
            <h2 style={{ margin: '4px 0', fontSize: 22 }}>
              {language === 'hi' ? 'अपनी जानकारी सेव करें' : 'Personalize YojanaSathi'}
            </h2>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
              {language === 'hi'
                ? 'आपकी प्रोफ़ाइल फोन में सुरक्षित रहती है — बार-बार फ़िल्टर चुनने की ज़रूरत नहीं।'
                : 'Saved locally on your device so you get instant, accurate matches every time you open the app.'}
            </p>
          </div>
          <span className={`ys-net-pill ${isOnline ? 'online' : 'offline'}`}>
            {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
            {isOnline
              ? (language === 'hi' ? `ऑनलाइन · ${offlineCount} ऑफलाइन सेव` : `Online · ${offlineCount} cached offline`)
              : (language === 'hi' ? `ऑफलाइन मोड (${offlineCount} योजनाएं)` : `Offline Mode (${offlineCount} schemes)`)}
          </span>
        </div>
      </div>

      <div className="ys-profile-card">
        <label className="ys-field-label">{language === 'hi' ? 'आप कौन हैं?' : 'Your Primary Role'}</label>
        <div className="ys-chip-row" style={{ flexWrap: 'wrap', marginBottom: 14 }}>
          {audiences.map(a => (
            <button
              key={a.id}
              type="button"
              className={`ys-chip ${selectedCategory === a.id ? 'active' : ''}`}
              onClick={() => { hapticTap('LIGHT'); setSelectedCategory(a.id); }}
            >
              {language === 'hi' ? a.hi : a.en}
            </button>
          ))}
        </div>

        <div className="ys-profile-row">
          <div>
            <label className="ys-field-label">{language === 'hi' ? 'उम्र (Age)' : 'Age'}</label>
            <input
              type="number"
              className="ys-mini-input"
              placeholder="e.g. 21"
              value={age}
              onChange={e => setAge(e.target.value)}
            />
          </div>
          <div>
            <label className="ys-field-label">{language === 'hi' ? 'राज्य (State)' : 'State / UT'}</label>
            <select className="ys-mini-select" value={stateName} onChange={e => setStateName(e.target.value)}>
              {indianStates.map(st => <option key={st} value={st}>{st}</option>)}
            </select>
          </div>
        </div>

        <label className="ys-field-label" style={{ marginTop: 14 }}>
          {language === 'hi' ? 'विशेष श्रेणी (वैकल्पिक)' : 'Special Eligibility Tags (Optional)'}
        </label>
        <div className="ys-chip-row" style={{ flexWrap: 'wrap', marginBottom: 18 }}>
          {specialChips.map(c => {
            const on = crossTags.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                className={`ys-chip ${on ? 'active' : ''}`}
                onClick={() => {
                  hapticTap('LIGHT');
                  setCrossTags(prev => on ? prev.filter(x => x !== c.id) : [...prev, c.id]);
                }}
              >
                {on ? '✓ ' : ''}{language === 'hi' ? c.hi : c.en}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="ys-btn ys-btn-primary"
          style={{ width: '100%', gap: 8, height: 44 }}
          onClick={() => { hapticTap('MEDIUM'); onApplyProfile(); }}
        >
          <Sparkles size={16} />
          {language === 'hi' ? 'मेरी पात्र योजनाएं देखें' : 'Show My Eligible Schemes'}
        </button>
      </div>

      <div className="ys-profile-card">
        <div className="ys-setting-row">
          <span>{language === 'hi' ? 'भाषा (Language)' : 'App Language'}</span>
          <button type="button" className="ys-btn ys-btn-sm" onClick={() => { hapticTap('LIGHT'); setLanguage(language === 'en' ? 'hi' : 'en'); }}>
            {language === 'en' ? 'Switch to हिंदी' : 'Switch to English'}
          </button>
        </div>
        <div className="ys-setting-row">
          <span>{language === 'hi' ? 'थीम (Dark / Light)' : 'Appearance'}</span>
          <button type="button" className="ys-btn ys-btn-sm" style={{ gap: 6 }} onClick={() => { hapticTap('LIGHT'); setTheme(theme === 'light' ? 'dark' : 'light'); }}>
            {theme === 'light' ? <><Moon size={14} /> Dark</> : <><Sun size={14} /> Light</>}
          </button>
        </div>
        <div className="ys-setting-row">
          <span>{language === 'hi' ? 'आवाज़ में पढ़ें (Voice)' : 'Voice Read-Aloud'}</span>
          <button type="button" className="ys-btn ys-btn-sm" onClick={() => { hapticTap('LIGHT'); setVoiceOn(!voiceOn); }}>
            {voiceOn ? (language === 'hi' ? 'चालू (ON)' : 'ON') : (language === 'hi' ? 'बंद (OFF)' : 'OFF')}
          </button>
        </div>
        <div className="ys-setting-row" style={{ borderBottom: 'none' }}>
          <span>{language === 'hi' ? 'ऑफलाइन डेटा सिंक करें' : 'Sync Live Schemes'}</span>
          <button type="button" className="ys-btn ys-btn-sm" style={{ gap: 6 }} disabled={!isOnline || refreshing} onClick={handleRefresh}>
            <RefreshCw size={14} className={refreshing ? 'ys-spin' : ''} />
            {refreshing ? 'Syncing...' : 'Refresh'}
          </button>
        </div>
      </div>
    </section>
  );
}

export function InAppSchemeModal({
  scheme, language, docVault, checkedDocs, onToggleSchemeDoc,
  isSaved, onToggleSave, appStatus, onSetAppStatus,
  reminder, onSetReminder, onClearReminder,
  isSpeaking, onSpeak, onStopSpeak, onClose
}) {
  const [remFeedback, setRemFeedback] = useState('');
  if (!scheme) return null;

  const e = scheme.eligibility || {};
  const docs = Array.isArray(e.requiredDocuments) ? e.requiredDocuments : [];
  const perks = Array.isArray(e.perks) ? e.perks : [];
  const readiness = computeDocReadiness(scheme, docVault, checkedDocs);
  const pct = readiness.total ? Math.round((readiness.ready / readiness.total) * 100) : 100;
  const host = (() => { try { return scheme.link ? new URL(scheme.link).hostname.replace(/^www\./, '') : ''; } catch { return ''; } })();

  const handleRemind = async (days) => {
    const res = await scheduleSchemeReminder({ id: scheme.id, title: scheme.title, daysFromNow: days, lang: language });
    if (res.ok) {
      onSetReminder(scheme.id, { days, triggerAt: res.triggerAt, native: res.native });
      setRemFeedback(language === 'hi'
        ? `${days} दिन बाद रिमाइंडर सेट हो गया!`
        : `Reminder set for ${days} days from now!`);
    } else {
      setRemFeedback(language === 'hi'
        ? 'नोटिफिकेशन अनुमति नहीं मिली।'
        : 'Enable notification permission in Android settings.');
    }
    setTimeout(() => setRemFeedback(''), 3500);
  };

  const handleCancelRemind = async () => {
    await cancelSchemeReminder(scheme.id);
    onClearReminder(scheme.id);
  };

  return (
    <div className="ys-sheet-backdrop" onClick={onClose}>
      <div className="ys-sheet" onClick={ev => ev.stopPropagation()}>
        <div className="ys-sheet-header">
          <button type="button" className="ys-btn ys-btn-sm" style={{ gap: 6 }} onClick={onClose}>
            <ArrowLeft size={16} /> {language === 'hi' ? 'वापस' : 'Back'}
          </button>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`ys-btn ys-btn-icon ${isSaved ? 'is-saved' : ''}`}
              aria-label="Bookmark"
              onClick={() => { hapticTap('LIGHT'); onToggleSave(scheme); }}
            >
              <Bookmark size={17} fill={isSaved ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              className="ys-btn ys-btn-icon"
              aria-label="Share"
              onClick={() => shareSchemeNative({ title: scheme.title, text: scheme.description?.slice(0, 110), path: schemePath(scheme) })}
            >
              <Share2 size={17} />
            </button>
            <button
              type="button"
              className="ys-btn ys-btn-icon"
              aria-label="Listen"
              onClick={() => (isSpeaking ? onStopSpeak() : onSpeak(e.interactiveSummary || `${scheme.title}. ${scheme.description}`))}
            >
              {isSpeaking ? <Square size={16} /> : <Volume2 size={17} />}
            </button>
          </div>
        </div>

        <div className="ys-sheet-body">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            <span className="ys-badge ys-badge-green">{(scheme.opportunityType || scheme.category || 'scheme').replace(/_/g, ' ')}</span>
            <span className="ys-badge ys-badge-amber"><Calendar size={12} /> {e.deadline || 'Open'}</span>
            {e.state && String(e.state).toLowerCase() !== 'all' && (
              <span className="ys-badge">{e.state}</span>
            )}
          </div>

          <h2 style={{ margin: '0 0 8px', fontSize: 21, lineHeight: 1.3 }}>{scheme.title}</h2>
          <p style={{ margin: '0 0 14px', fontSize: 14.5, lineHeight: 1.6, color: 'var(--text-muted)' }}>{scheme.description}</p>

          {perks.length > 0 && (
            <div className="ys-sheet-section">
              <h4>{language === 'hi' ? 'मुख्य लाभ' : 'Key Benefits'}</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {perks.map((p, i) => (
                  <div key={i} className="ys-benefit-pill" style={{ margin: 0 }}>✓ {p}</div>
                ))}
              </div>
            </div>
          )}

          {/* Application Tracker */}
          <div className="ys-sheet-section">
            <h4>{language === 'hi' ? 'आवेदन स्थिति (Tracker)' : 'Application Tracker'}</h4>
            <div className="ys-chip-row" style={{ flexWrap: 'wrap' }}>
              {[
                { id: 'saved', en: 'Saved', hi: 'सेव किया' },
                { id: 'docs_ready', en: 'Docs Ready', hi: 'कागज़ तैयार' },
                { id: 'applied', en: 'Applied ✓', hi: 'आवेदन किया ✓' }
              ].map(st => (
                <button
                  key={st.id}
                  type="button"
                  className={`ys-chip ${appStatus === st.id ? 'active' : ''}`}
                  onClick={() => { hapticTap('LIGHT'); onSetAppStatus(scheme, st.id); }}
                >
                  {language === 'hi' ? st.hi : st.en}
                </button>
              ))}
            </div>
          </div>

          {/* Native Deadline Reminder */}
          <div className="ys-sheet-section">
            <h4>{language === 'hi' ? 'रिमाइंडर नोटिफिकेशन' : 'Deadline Reminder'}</h4>
            {reminder ? (
              <div className="ys-reminder-active">
                <span><Bell size={14} /> {language === 'hi' ? 'रिमाइंडर चालू है' : `Reminder scheduled (${reminder.days}d)`}</span>
                <button type="button" className="ys-btn ys-btn-sm" onClick={handleCancelRemind}>
                  <BellOff size={13} /> {language === 'hi' ? 'हटाएं' : 'Cancel'}
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="ys-btn ys-btn-sm" style={{ gap: 5 }} onClick={() => handleRemind(3)}>
                  <Bell size={14} /> {language === 'hi' ? '3 दिन में याद दिलाएं' : 'Remind in 3 days'}
                </button>
                <button type="button" className="ys-btn ys-btn-sm" style={{ gap: 5 }} onClick={() => handleRemind(7)}>
                  <Bell size={14} /> {language === 'hi' ? '7 दिन में याद दिलाएं' : 'Remind in 7 days'}
                </button>
              </div>
            )}
            {remFeedback && <div style={{ marginTop: 6, fontSize: 12.5, color: 'var(--primary)', fontWeight: 600 }}>{remFeedback}</div>}
          </div>

          {/* Document Readiness Checklist synced with Vault */}
          {docs.length > 0 && (
            <div className="ys-sheet-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <h4 style={{ margin: 0 }}>{language === 'hi' ? 'ज़रूरी कागज़ात' : 'Required Documents'}</h4>
                <span className="ys-badge ys-badge-green"><FileCheck2 size={12} /> {readiness.ready}/{readiness.total} ({pct}%)</span>
              </div>
              <div className="ys-progress-track" style={{ marginBottom: 10 }}>
                <div className="ys-progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {docs.map(d => {
                  const inVault = isDocReadyInVault(d, docVault);
                  const isChecked = Boolean(checkedDocs[`${scheme.id}::${d}`] || inVault);
                  return (
                    <button
                      key={d}
                      type="button"
                      className={`ys-vault-item ${isChecked ? 'is-ready' : ''}`}
                      onClick={() => { hapticTap('LIGHT'); onToggleSchemeDoc(scheme.id, d); }}
                    >
                      <span className={`ys-vault-check ${isChecked ? 'on' : ''}`}>
                        {isChecked && <Check size={14} strokeWidth={3} />}
                      </span>
                      <span className="ys-vault-label">
                        {d} {inVault && <small style={{ opacity: 0.75 }}>(Vault ✓)</small>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {host && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-muted)', marginTop: 8 }}>
              <ShieldCheck size={14} className="ys-trust-ok" />
              <span>{language === 'hi' ? 'आधिकारिक पोर्टल:' : 'Official Portal:'} <strong>{host}</strong></span>
            </div>
          )}
        </div>

        <div className="ys-sheet-footer">
          <button
            type="button"
            className="ys-btn ys-btn-primary"
            style={{ width: '100%', height: 46, gap: 8, fontSize: 15 }}
            onClick={() => openExternalPortal(scheme.link)}
          >
            <span>{language === 'hi' ? 'आधिकारिक वेबसाइट खोलें' : 'Apply on Official Portal'}</span>
            <ExternalLink size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
