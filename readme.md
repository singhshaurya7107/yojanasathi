&lt;p align=&quot;center&quot;&gt;
  &lt;img src=&quot;frontend/public/logo.png&quot; alt=&quot;YojanaSathi Logo&quot; width=&quot;84&quot; /&gt;
&lt;/p&gt;

&lt;h1 align=&quot;center&quot;&gt;YojanaSathi&lt;/h1&gt;

&lt;p align=&quot;center&quot;&gt;
  &lt;strong&gt;Verified Government Schemes, Scholarships, Hackathons, Courses &amp;amp; Opportunities — All in One Place.&lt;/strong&gt;
&lt;/p&gt;

&lt;p align=&quot;center&quot;&gt;
  &lt;a href=&quot;https://yojanasathi.ssingh7.workers.dev/&quot;&gt;&lt;strong&gt;Live Website ↗&lt;/strong&gt;&lt;/a&gt; ·
  &lt;a href=&quot;https://www.google.com/search?q=https://yojanasathi-qid8.onrender.com/api/health&quot;&gt;API Health&lt;/a&gt; ·
  &lt;a href=&quot;#tech-stack&quot;&gt;Tech Stack&lt;/a&gt; ·
  &lt;a href=&quot;#local-setup&quot;&gt;Run Locally&lt;/a&gt;
&lt;/p&gt;

&lt;p align=&quot;center&quot;&gt;
  &lt;img src=&quot;frontend/public/hero-banner.png&quot; alt=&quot;YojanaSathi for Farmers, Students, Teachers, Doctors, and Senior Citizens&quot; width=&quot;680&quot; /&gt;
&lt;/p&gt;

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