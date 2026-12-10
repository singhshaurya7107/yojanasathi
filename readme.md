<p align="center">
<img src="frontend/public/logo.png" alt="YojanaSathi Logo" width="84" />
</p>

<h1 align="center">YojanaSathi</h1>

<p align="center">
<strong>Verified Government Schemes, Scholarships, Hackathons, Courses &amp; Opportunities — All in One Place.</strong>
</p>

<p align="center">
<a href="https://yojanasathi.ssingh7.workers.dev/"><strong>Live Website ↗</strong></a> ·
<a href="https://www.google.com/search?q=https://yojanasathi-qid8.onrender.com/api/health">API Health</a> ·
<a href="#tech-stack">Tech Stack</a> ·
<a href="#local-setup">Run Locally</a>
</p>

<p align="center">
<img src="frontend/public/hero-banner.png" alt="YojanaSathi for Farmers, Students, Teachers, Doctors, and Senior Citizens" width="680" />
</p>

---

## Why YojanaSathi?

Across India, welfare schemes, scholarships, research internships (IITs/NITs/ISRO/ICMR), teacher FDPs (NPTEL/UGC/DIKSHA), and private programs (AWS, Google, Meta) are scattered across dozens of disconnected portals. Generic AI chats hallucinate broken links, miss deadlines, and don't track your documents.

**YojanaSathi** solves this in one mobile-first, bilingual platform built for everyone—from a farmer or senior citizen to an engineering or NEET student:

- **Verified Portals Only:** Tracks **60+ official public & private sources** with direct `.gov.in`, `.ac.in`, and corporate links.
- **4-Layer Precision Persona Sorting:** Strictly isolates results by persona and intent—searching `"hackathons"` returns only hackathons; selecting **Farmer** shows only agriculture schemes; **NEET / Medical** shows medical study & fellowships; **Teacher** surfaces NPTEL/SWAYAM/UGC FDPs—with a separate **"Suggested & Also Eligible"** section below.
- **Voice-First Bilingual UX (EN / हिंदी):** Native `en-IN` and `hi-IN` speech-to-text microphone search, voice readout on every card, daylight/dark mode, and a native-style mobile bottom navigation bar.
- **Interactive Document Checklist & WhatsApp Share:** Tick off required documents (`Aadhaar`, `Income Certificate`, `Bonafide`) per scheme, bookmark favorites locally, and share full scheme summaries to WhatsApp in one tap.
- **7-Tier Free LLM Failover Helper:** Conversational guide that routes automatically across **Groq, Google Gemini, Cerebras, OpenRouter, and Mistral** with cooldown circuit breakers and a deterministic local fallback—zero downtime from single-API rate limits.
- **Admin-Managed Dynamic Scraper + Weekly Automation:** Admins can paste any new webpage URL in the Admin Portal and trigger 1-click AI extraction, while a **GitHub Actions workflow** automatically wakes the API and scrapes fresh listings every week.

---

## Architecture

```text
yojanasathi/
├── frontend/                  # React + Vite mobile-first citizen app (Cloudflare Workers)
├── admin-portal/              # React + Vite Admin Control & Dynamic Scraper UI
├── core-engine/               # Node.js + Express + Prisma 7 API + 7-tier AI Router (Render)
│   └── prisma/schema.prisma   # PostgreSQL schema (Neon.tech)
├── data-collection/           # Python multi-source + AI HTML/RSS scraper (scraper.py)
└── .github/workflows/         # Weekly GitHub Actions auto-scraper
```

---

## Tech Stack

| Layer | Technologies | Hosting (Free Tier) |
| :--- | :--- | :--- |
| **Frontend & Admin** | React 19, Vite, Web Speech API (STT/TTS), CSS Variables | Cloudflare Workers Static Assets |
| **Backend API** | Node.js, Express, Prisma 7, JWT Auth, Native Fetch | Render.com |
| **Database** | PostgreSQL (`Scheme`, `Feedback`, `IngestionLog`, `AdminUser`) | Neon.tech |
| **AI & Matching** | Gemini Embeddings + 7-Tier Free LLM Failover (Groq, Gemini, Cerebras, OpenRouter, Mistral) | Free-tier APIs |
| **Data Pipeline** | Python 3, `requests`, `BeautifulSoup4`, RSS/Atom + AI HTML Extractor | GitHub Actions (Weekly Cron) |

---

## Local Setup

### 1. Clone & Configure Backend
```bash
git clone https://github.com/singhshaurya7107/yojanasathi.git
cd yojanasathi/core-engine
npm install
cp .env.example .env   # Add DATABASE_URL, JWT_SECRET, ADMIN_PASSWORD & free AI keys
npx prisma db push
node server.js
```

### 2. Run Frontend & Admin Portal
```bash
# Citizen Frontend
cd ../frontend && npm install && npm run dev

# Admin Portal (in a new terminal)
cd ../admin-portal && npm install && npm run dev
```

### 3. Populate Verified Catalog & Live Scrapes
```bash
cd ../data-collection
pip install requests beautifulsoup4
python scraper.py --mode all --auto-approve
```

---

## Author

Designed, architected, and built solo by **Shaurya Singh** ([@singhshaurya7107](https://github.com/singhshaurya7107)) — end-to-end across frontend, mobile UX, backend API, PostgreSQL schema, multi-LLM failover routing, and automated web scraping.
