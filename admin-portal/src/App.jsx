import React, { useState, useEffect, useMemo } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const CATEGORIES = [
  'student',
  'teacher',
  'farmer',
  'medical',
  'senior_citizen',
  'job_seeker',
  'working_professional',
  'other'
];

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('ys_admin_token') || '');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState('sources'); // sources | pending | live | expired | manual | health
  const [searchQuery, setSearchQuery] = useState('');
  const [statusBanner, setStatusBanner] = useState('');
  const [scrapingId, setScrapingId] = useState(null);

  const [sources, setSources] = useState([]);
  const [pendingSchemes, setPendingSchemes] = useState([]);
  const [liveSchemes, setLiveSchemes] = useState([]);
  const [expiredSchemes, setExpiredSchemes] = useState([]);
  const [logs, setLogs] = useState([]);
  const [feedback, setFeedback] = useState({ total: 0, helpful: 0, notHelpful: 0 });
  const [aiStatus, setAiStatus] = useState({ activeProvidersCount: 0, readyProvidersCount: 0, providers: [] });
  const [loading, setLoading] = useState(false);

  // Add New Website to Scrape Form
  const [newSource, setNewSource] = useState({
    name: '',
    url: '',
    category: 'student',
    sector: 'Public / Govt',
    parserType: 'html_ai',
    scrapeImmediately: true
  });

  // Manual Creation Form
  const [manualForm, setManualForm] = useState({
    title: '',
    description: '',
    category: 'student',
    subCategory: '',
    state: 'all',
    minAge: '',
    maxAge: '',
    deadline: 'Open All Year',
    perks: '',
    requiredDocuments: 'Aadhaar Card, Bank Passbook',
    link: ''
  });

  const handleLogout = (reason = '') => {
    localStorage.removeItem('ys_admin_token');
    setToken('');
    if (reason) setLoginError(reason);
  };

  const authFetch = async (path, options = {}) => {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {})
      }
    });
    if (res.status === 401) {
      handleLogout('Session expired. Please sign in again.');
      throw new Error('Unauthorized');
    }
    return res;
  };

  const fetchAllData = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [sRes, pRes, lRes, eRes, logRes, fbRes, aiRes] = await Promise.all([
        authFetch('/api/admin/sources'),
        authFetch('/api/admin/pending-schemes'),
        authFetch('/api/admin/live-schemes'),
        authFetch('/api/admin/expired-schemes'),
        authFetch('/api/admin/ingestion-logs'),
        authFetch('/api/admin/feedback-summary'),
        fetch(`${API_BASE}/api/ai/status`)
      ]);

      const [s, p, l, e, lg, fb, ai] = await Promise.all([
        sRes.json(), pRes.json(), lRes.json(), eRes.json(), logRes.json(), fbRes.json(), aiRes.json()
      ]);

      setSources(Array.isArray(s) ? s : []);
      setPendingSchemes(Array.isArray(p) ? p : []);
      setLiveSchemes(Array.isArray(l) ? l : []);
      setExpiredSchemes(Array.isArray(e) ? e : []);
      setLogs(Array.isArray(lg) ? lg : []);
      if (fb && typeof fb.total === 'number') setFeedback(fb);
      if (ai && Array.isArray(ai.providers)) setAiStatus(ai);
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        setStatusBanner('Could not reach backend on port 5000.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) fetchAllData();
  }, [token]);

  const handleLogin = async e => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await fetch(`${API_BASE}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        setLoginError(data.error || 'Invalid credentials');
        return;
      }
      localStorage.setItem('ys_admin_token', data.token);
      setToken(data.token);
      setPassword('');
    } catch {
      setLoginError('Cannot reach backend on port 5000.');
    }
  };

  // ==========================================
  // DYNAMIC WEBSITE SCRAPER ACTIONS
  // ==========================================
  const handleAddSource = async e => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/sources', {
        method: 'POST',
        body: JSON.stringify({
          name: newSource.name,
          url: newSource.url,
          category: newSource.category,
          sector: newSource.sector,
          parserType: newSource.parserType
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusBanner(data.error || 'Failed to add website.');
        return;
      }

      setStatusBanner(`Added "${data.source.name}" to scraper list!`);
      const addedId = data.source.id;
      setNewSource({ name: '', url: '', category: 'student', sector: 'Public / Govt', parserType: 'html_ai', scrapeImmediately: true });
      await fetchAllData();

      if (newSource.scrapeImmediately) {
        handleScrapeSourceNow(addedId, data.source.name);
      }
    } catch {
      // handled
    }
  };

  const handleScrapeSourceNow = async (sourceId, label = '') => {
    setScrapingId(sourceId);
    setStatusBanner(`Scraping "${label || sourceId}" with AI extractor...`);
    try {
      const res = await authFetch('/api/admin/scrape-url-now', {
        method: 'POST',
        body: JSON.stringify({ sourceId })
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusBanner(`Scrape warning for "${label}": ${data.error}`);
      } else {
        setStatusBanner(
          `Scraped "${data.sourceName}" via ${data.provider}: +${data.processed} new item(s) added to Pending Review (${data.skipped} duplicates skipped).`
        );
      }
      fetchAllData();
    } catch {
      setStatusBanner('Instant scrape request failed.');
    } finally {
      setScrapingId(null);
    }
  };

  const handleToggleSource = async src => {
    try {
      await authFetch(`/api/admin/sources/${src.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !src.enabled })
      });
      fetchAllData();
    } catch {
      // handled
    }
  };

  const handleDeleteSource = async src => {
    if (!window.confirm(`Remove "${src.name}" from tracked websites?`)) return;
    try {
      await authFetch(`/api/admin/sources/${src.id}`, { method: 'DELETE' });
      setStatusBanner(`Removed "${src.name}" from tracked websites.`);
      fetchAllData();
    } catch {
      // handled
    }
  };

  // ==========================================
  // SCHEME REVIEW ACTIONS
  // ==========================================
  const handleReviewScheme = async (schemeId, approve) => {
    try {
      await authFetch('/api/admin/approve-scheme', {
        method: 'POST',
        body: JSON.stringify({ schemeId, approve })
      });
      setStatusBanner(approve ? 'Published live!' : 'Rejected and removed.');
      fetchAllData();
    } catch {
      // handled
    }
  };

  const handleBulkApprove = async approve => {
    if (!window.confirm(`${approve ? 'APPROVE ALL' : 'DELETE ALL'} ${pendingSchemes.length} pending schemes?`)) return;
    try {
      const res = await authFetch('/api/admin/approve-bulk', {
        method: 'POST',
        body: JSON.stringify({ approve })
      });
      const data = await res.json();
      setStatusBanner(`${approve ? 'Approved' : 'Removed'} ${data.count || 0} pending schemes.`);
      fetchAllData();
    } catch {
      // handled
    }
  };

  const handleDeleteScheme = async id => {
    if (!window.confirm('Delete this scheme permanently?')) return;
    try {
      await authFetch(`/api/admin/scheme/${id}`, { method: 'DELETE' });
      fetchAllData();
    } catch {
      // handled
    }
  };

  const handleCreateManual = async e => {
    e.preventDefault();
    try {
      const payload = {
        title: manualForm.title.trim(),
        description: manualForm.description.trim(),
        category: manualForm.category,
        subCategory: manualForm.subCategory.trim() || null,
        link: manualForm.link.trim() || 'https://www.myscheme.gov.in/',
        source: 'manual_admin',
        eligibility: {
          state: manualForm.state.trim() || 'all',
          minAge: manualForm.minAge ? Number(manualForm.minAge) : null,
          maxAge: manualForm.maxAge ? Number(manualForm.maxAge) : null,
          requiredTags: [],
          deadline: manualForm.deadline.trim() || 'Open All Year',
          perks: manualForm.perks.split(',').map(s => s.trim()).filter(Boolean),
          requiredDocuments: manualForm.requiredDocuments.split(',').map(s => s.trim()).filter(Boolean),
          interactiveSummary: manualForm.description.trim()
        }
      };
      const res = await authFetch('/api/admin/manual-scheme', { method: 'POST', body: JSON.stringify(payload) });
      if (!res.ok) throw new Error('Failed to create scheme');
      setStatusBanner(`Published "${payload.title}" directly to Live.`);
      setManualForm({ title: '', description: '', category: 'student', subCategory: '', state: 'all', minAge: '', maxAge: '', deadline: 'Open All Year', perks: '', requiredDocuments: 'Aadhaar Card, Bank Passbook', link: '' });
      fetchAllData();
      setActiveTab('live');
    } catch (err) {
      setStatusBanner(err.message);
    }
  };

  const filterList = list => {
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(i => `${i.title || i.name} ${i.description || i.url} ${i.category || ''} ${i.sector || ''}`.toLowerCase().includes(q));
  };

  const visibleSources = useMemo(() => filterList(sources), [sources, searchQuery]);
  const visiblePending = useMemo(() => filterList(pendingSchemes), [pendingSchemes, searchQuery]);
  const visibleLive = useMemo(() => filterList(liveSchemes), [liveSchemes, searchQuery]);

  if (!token) {
    return (
      <div className="adm-login-wrap">
        <form className="adm-login-card" onSubmit={handleLogin}>
          <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 6 }}>YojanaSathi Admin</h1>
          <p style={{ fontSize: 13.5, color: 'var(--text-body)', marginBottom: 18 }}>
            Add new websites to scrape, review extracted schemes, and monitor AI models.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Username</label>
              <input className="adm-input" value={username} onChange={e => setUsername(e.target.value)} required />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Password</label>
              <input className="adm-input" type="password" value={password} onChange={e => setPassword(e.target.value)} required />
            </div>
          </div>
          {loginError && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 10 }}>{loginError}</p>}
          <button type="submit" className="adm-btn adm-btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: 18 }}>
            Sign In
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="adm-shell">
      <header className="adm-header">
        <div className="adm-header-inner">
          <div>
            <div style={{ fontWeight: 800, fontSize: 18 }}>YojanaSathi · Admin Portal</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Dynamic Web Scraper &amp; Multi-Model AI Control</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="adm-btn" onClick={fetchAllData} disabled={loading}>{loading ? 'Syncing...' : '↻ Refresh'}</button>
            <button className="adm-btn adm-btn-danger" onClick={() => handleLogout()}>Sign Out</button>
          </div>
        </div>
      </header>

      <main className="adm-main">
        {statusBanner && (
          <div className="adm-card" style={{ borderColor: 'var(--primary)', background: 'var(--primary-soft)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 13.5, color: 'var(--primary)' }}>{statusBanner}</strong>
            <button className="adm-btn" style={{ minHeight: 30, padding: '2px 8px' }} onClick={() => setStatusBanner('')}>✕</button>
          </div>
        )}

        {/* KPIs */}
        <section className="adm-kpi-grid">
          <div className="adm-kpi">
            <div className="adm-kpi-label">Tracked Websites</div>
            <div className="adm-kpi-val" style={{ color: 'var(--secondary)' }}>{sources.filter(s => s.enabled).length}/{sources.length}</div>
          </div>
          <div className="adm-kpi">
            <div className="adm-kpi-label">Pending Review</div>
            <div className="adm-kpi-val" style={{ color: 'var(--amber)' }}>{pendingSchemes.length}</div>
          </div>
          <div className="adm-kpi">
            <div className="adm-kpi-label">Live Schemes</div>
            <div className="adm-kpi-val" style={{ color: 'var(--primary)' }}>{liveSchemes.length}</div>
          </div>
          <div className="adm-kpi">
            <div className="adm-kpi-label">AI Models Ready</div>
            <div className="adm-kpi-val">{aiStatus.readyProvidersCount}/{aiStatus.activeProvidersCount}</div>
          </div>
        </section>

        {/* TABS */}
        <nav className="adm-tabs">
          <button className={`adm-btn ${activeTab === 'sources' ? 'adm-btn-primary' : ''}`} onClick={() => setActiveTab('sources')}>
            🌐 Websites &amp; Scraper ({sources.length})
          </button>
          <button className={`adm-btn ${activeTab === 'pending' ? 'adm-btn-primary' : ''}`} onClick={() => setActiveTab('pending')}>
            ⏳ Pending Review ({pendingSchemes.length})
          </button>
          <button className={`adm-btn ${activeTab === 'live' ? 'adm-btn-primary' : ''}`} onClick={() => setActiveTab('live')}>
            ✅ Live ({liveSchemes.length})
          </button>
          <button className={`adm-btn ${activeTab === 'manual' ? 'adm-btn-primary' : ''}`} onClick={() => setActiveTab('manual')}>
            + Add Manually
          </button>
          <button className={`adm-btn ${activeTab === 'health' ? 'adm-btn-primary' : ''}`} onClick={() => setActiveTab('health')}>
            🤖 AI Router &amp; Logs
          </button>
        </nav>

        {/* TAB 1: DYNAMIC WEBSITES & 1-CLICK SCRAPER MANAGER */}
        {activeTab === 'sources' && (
          <div>
            <form className="adm-card" onSubmit={handleAddSource}>
              <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>+ Add Any Website to Scrape (Public or Private)</h2>
              <p style={{ fontSize: 13.5, color: 'var(--text-body)', marginBottom: 14 }}>
                Paste any webpage URL (IIT/NIT internship page, AIIMS notice, AWS/Google/Meta program, State Govt scheme page, or RSS feed). YojanaSathi will save it for <code>scraper.py</code> AND can scrape it immediately right here.
              </p>

              <div className="adm-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Website Name *</label>
                  <input className="adm-input" required placeholder="e.g., IIT Delhi Summer Research Fellowship" value={newSource.name} onChange={e => setNewSource(p => ({ ...p, name: e.target.value }))} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Page URL *</label>
                  <input className="adm-input" type="url" required placeholder="https://..." value={newSource.url} onChange={e => setNewSource(p => ({ ...p, url: e.target.value }))} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Target Audience</label>
                  <select className="adm-select" value={newSource.category} onChange={e => setNewSource(p => ({ ...p, category: e.target.value }))}>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Scraper Mode</label>
                  <select className="adm-select" value={newSource.parserType} onChange={e => setNewSource(p => ({ ...p, parserType: e.target.value }))}>
                    <option value="html_ai">Universal AI Page Extractor (Works on Any Webpage)</option>
                    <option value="rss">RSS / XML News Feed</option>
                    <option value="internshala">Internshala Structured Parser</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 14 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={newSource.scrapeImmediately}
                    onChange={e => setNewSource(p => ({ ...p, scrapeImmediately: e.target.checked }))}
                  />
                  Scrape this page immediately after adding
                </label>
                <button type="submit" className="adm-btn adm-btn-primary">
                  Save Website &amp; Sync Scraper
                </button>
              </div>
            </form>

            <div style={{ marginBottom: 14 }}>
              <input
                className="adm-input"
                style={{ maxWidth: 400 }}
                type="search"
                placeholder="Filter tracked websites (AWS, IIT, AIIMS, Farmer, Teacher)..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
            </div>

            {visibleSources.map(src => (
              <div key={src.id} className="adm-card" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', opacity: src.enabled ? 1 : 0.6 }}>
                <div style={{ flex: 1, minWidth: 260 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                    <span className="adm-badge adm-badge-blue">{src.sector || 'Tracked'}</span>
                    <span className="adm-badge adm-badge-green">{src.category}</span>
                    <span className="adm-badge">{src.parserType}</span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 15.5 }}>{src.name}</div>
                  <a href={src.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12.5, wordBreak: 'break-all' }}>
                    {src.url} ↗
                  </a>
                  {src.lastScrapedAt && (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                      Last scraped: {new Date(src.lastScrapedAt).toLocaleString()} (+{src.lastCount || 0} items)
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    className="adm-btn adm-btn-blue"
                    disabled={scrapingId === src.id}
                    onClick={() => handleScrapeSourceNow(src.id, src.name)}
                  >
                    {scrapingId === src.id ? 'Scraping...' : '⚡ Scrape Now'}
                  </button>
                  <button className="adm-btn" onClick={() => handleToggleSource(src)}>
                    {src.enabled ? 'Pause' : 'Enable'}
                  </button>
                  <button className="adm-btn adm-btn-danger" onClick={() => handleDeleteSource(src)}>
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 2: PENDING REVIEW */}
        {activeTab === 'pending' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
              <input className="adm-input" style={{ maxWidth: 360 }} type="search" placeholder="Search pending..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
              {pendingSchemes.length > 0 && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="adm-btn adm-btn-primary" onClick={() => handleBulkApprove(true)}>✓ Bulk Approve All ({pendingSchemes.length})</button>
                  <button className="adm-btn adm-btn-danger" onClick={() => handleBulkApprove(false)}>✕ Reject All</button>
                </div>
              )}
            </div>
            {visiblePending.length === 0 ? (
              <div className="adm-card" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                Queue is empty. Click "⚡ Scrape Now" on any website or run <code>python scraper.py</code>.
              </div>
            ) : (
              visiblePending.map(item => (
                <div key={item.id} className="adm-card" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                      <span className="adm-badge adm-badge-amber">{item.category}</span>
                      <span className="adm-badge">Source: {item.source}</span>
                    </div>
                    <h3 style={{ fontSize: 16, fontWeight: 700 }}>{item.title}</h3>
                    <p style={{ fontSize: 13.5, color: 'var(--text-body)', marginTop: 4 }}>{item.description}</p>
                    <a href={item.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12.5 }}>{item.link} ↗</a>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <button className="adm-btn adm-btn-primary" onClick={() => handleReviewScheme(item.id, true)}>✓ Approve</button>
                    <button className="adm-btn adm-btn-danger" onClick={() => handleReviewScheme(item.id, false)}>✕ Reject</button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: LIVE SCHEMES */}
        {activeTab === 'live' && (
          <div>
            <input className="adm-input" style={{ maxWidth: 360, marginBottom: 14 }} type="search" placeholder="Search live schemes..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
            {visibleLive.map(item => (
              <div key={item.id} className="adm-card" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                    <span className="adm-badge adm-badge-green">LIVE</span>
                    <span className="adm-badge">{item.category}</span>
                  </div>
                  <h3 style={{ fontSize: 16, fontWeight: 700 }}>{item.title}</h3>
                  <p style={{ fontSize: 13.5, color: 'var(--text-body)', marginTop: 4 }}>{item.description}</p>
                </div>
                <button className="adm-btn adm-btn-danger" onClick={() => handleDeleteScheme(item.id)}>Delete</button>
              </div>
            ))}
          </div>
        )}

        {/* TAB 4: MANUAL ADD */}
        {activeTab === 'manual' && (
          <form className="adm-card" onSubmit={handleCreateManual}>
            <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 14 }}>Publish New Opportunity Manually</h2>
            <div className="adm-grid-2">
              <div><label style={{ fontSize: 12, fontWeight: 600 }}>Title *</label><input className="adm-input" required value={manualForm.title} onChange={e => setManualForm(p => ({ ...p, title: e.target.value }))} /></div>
              <div><label style={{ fontSize: 12, fontWeight: 600 }}>Official URL *</label><input className="adm-input" type="url" required value={manualForm.link} onChange={e => setManualForm(p => ({ ...p, link: e.target.value }))} /></div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Audience Category</label>
                <select className="adm-select" value={manualForm.category} onChange={e => setManualForm(p => ({ ...p, category: e.target.value }))}>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div><label style={{ fontSize: 12, fontWeight: 600 }}>Deadline</label><input className="adm-input" value={manualForm.deadline} onChange={e => setManualForm(p => ({ ...p, deadline: e.target.value }))} /></div>
            </div>
            <div style={{ marginTop: 12 }}>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Simple Description *</label>
              <textarea className="adm-textarea" required value={manualForm.description} onChange={e => setManualForm(p => ({ ...p, description: e.target.value }))} />
            </div>
            <div className="adm-grid-2" style={{ marginTop: 12 }}>
              <div><label style={{ fontSize: 12, fontWeight: 600 }}>Benefits (comma-separated)</label><input className="adm-input" value={manualForm.perks} onChange={e => setManualForm(p => ({ ...p, perks: e.target.value }))} /></div>
              <div><label style={{ fontSize: 12, fontWeight: 600 }}>Documents Needed (comma-separated)</label><input className="adm-input" value={manualForm.requiredDocuments} onChange={e => setManualForm(p => ({ ...p, requiredDocuments: e.target.value }))} /></div>
            </div>
            <button type="submit" className="adm-btn adm-btn-primary" style={{ marginTop: 16 }}>Publish Live</button>
          </form>
        )}

        {/* TAB 5: AI ROUTER & LOGS */}
        {activeTab === 'health' && (
          <div>
            <div className="adm-card">
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Multi-Model Free AI Failover Status</h2>
              <div className="adm-grid-2">
                {aiStatus.providers.map(p => (
                  <div key={p.id} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--border-color)', background: 'var(--bg-page)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <strong>{p.label}</strong>
                      <span className={`adm-badge ${p.status === 'ready' ? 'adm-badge-green' : p.status === 'cooldown' ? 'adm-badge-amber' : ''}`}>
                        {p.status.toUpperCase()}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{p.model}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-body)', marginTop: 4 }}>
                      Success: {p.successCount} · Errors: {p.errorCount}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="adm-card">
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>Recent Scraper &amp; Ingestion Logs</h2>
              {logs.map(log => (
                <div key={log.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border-color)', fontSize: 13 }}>
                  <span><strong>{log.source}</strong> — {log.details}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{new Date(log.scannedAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
