const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config();

// ==========================================
// SECURITY BOOTSTRAP CHECKS
// ==========================================
if (!process.env.JWT_SECRET) {
  console.error('FATAL ERROR: JWT_SECRET environment variable is missing.');
  console.error('Please set it in your .env file to secure admin tokens.');
  process.exit(1);
}

if (!process.env.ADMIN_PASSWORD) {
  console.error('FATAL ERROR: ADMIN_PASSWORD environment variable is missing.');
  console.error('Please set it in your .env file to secure the Admin Portal.');
  process.exit(1);
}

const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false }
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const genAI = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// ==========================================
// FAST IN-MEMORY CACHE FOR APPROVED SCHEMES (SCALES TO 1000s OF ROWS)
// ==========================================
let approvedCache = { data: null, expiresAt: 0 };
const CACHE_TTL_MS = 60 * 1000;

async function getApprovedSchemesCached() {
  const now = Date.now();
  if (approvedCache.data && now < approvedCache.expiresAt) {
    return approvedCache.data;
  }
  const rows = await prisma.scheme.findMany({ where: { status: 'approved' } });
  approvedCache = { data: rows, expiresAt: now + CACHE_TTL_MS };
  return rows;
}

function invalidateSchemesCache() {
  approvedCache = { data: null, expiresAt: 0 };
}

// ==========================================
// DYNAMIC SCRAPE SOURCES REGISTRY (60+ PUBLIC & PRIVATE PORTALS)
// Stored in scrape-sources.json so zero Prisma migration is required
// ==========================================
const SOURCES_FILE = path.join(__dirname, 'scrape-sources.json');

const DEFAULT_SCRAPE_SOURCES = [
  // --- GOVERNMENT & CITIZEN WELFARE ---
  { id: 'pib-rss', name: 'PIB India Press Releases (Govt Schemes RSS)', url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3', parserType: 'rss', category: 'other', sector: 'Public / Govt', enabled: true },
  { id: 'myscheme', name: 'MyScheme — Govt of India Portal', url: 'https://www.myscheme.gov.in/', parserType: 'html_ai', category: 'other', sector: 'Public / Govt', enabled: true },
  { id: 'indiagov-schemes', name: 'India.gov.in — National Schemes Directory', url: 'https://www.india.gov.in/my-government/schemes', parserType: 'html_ai', category: 'other', sector: 'Public / Govt', enabled: true },
  { id: 'umang', name: 'UMANG — Unified Citizen Services', url: 'https://web.umang.gov.in/', parserType: 'html_ai', category: 'other', sector: 'Public / Govt', enabled: true },
  { id: 'nsp', name: 'National Scholarship Portal (NSP)', url: 'https://scholarships.gov.in/', parserType: 'html_ai', category: 'student', sector: 'Public / Govt', enabled: true },
  { id: 'vidyalakshmi', name: 'Vidya Lakshmi Education Loan Portal', url: 'https://www.vidyalakshmi.co.in/', parserType: 'html_ai', category: 'student', sector: 'Public / Govt', enabled: true },
  { id: 'wep-niti', name: 'NITI Aayog Women Entrepreneurship Platform', url: 'https://wep.gov.in/', parserType: 'html_ai', category: 'other', sector: 'Public / Govt', enabled: true },
  { id: 'swavlamban', name: 'UDID Swavlamban Portal (PwD Schemes)', url: 'https://www.swavlambancard.gov.in/', parserType: 'html_ai', category: 'other', sector: 'Public / Govt', enabled: true },

  // --- FARMERS (AGRICULTURE) ---
  { id: 'pmkisan', name: 'PM-KISAN Samman Nidhi Portal', url: 'https://pmkisan.gov.in/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },
  { id: 'pmfby', name: 'PM Fasal Bima Yojana (Crop Insurance)', url: 'https://pmfby.gov.in/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },
  { id: 'enam', name: 'e-NAM National Agriculture Market', url: 'https://www.enam.gov.in/web/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },
  { id: 'pmkusum', name: 'PM-KUSUM Solar Pump Portal (MNRE)', url: 'https://pmkusum.mnre.gov.in/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },
  { id: 'soilhealth', name: 'Soil Health Card Portal (MoA&FW)', url: 'https://soilhealth.dac.gov.in/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },
  { id: 'agricoop', name: 'Ministry of Agriculture Farmer Welfare Schemes', url: 'https://agriwelfare.gov.in/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },

  // --- TEACHERS, FACULTY & ONLINE COURSES ---
  { id: 'nptel-courses', name: 'NPTEL Online Courses & Faculty FDPs', url: 'https://nptel.ac.in/courses', parserType: 'html_ai', category: 'teacher', sector: 'Teacher / Courses', enabled: true },
  { id: 'swayam', name: 'SWAYAM — Govt Free Courses & ARPIT for Teachers', url: 'https://swayam.gov.in/', parserType: 'html_ai', category: 'teacher', sector: 'Teacher / Courses', enabled: true },
  { id: 'ugc-mmttp', name: 'UGC Malaviya Mission Teacher Training (MMTTP)', url: 'https://mmc.ugc.ac.in/', parserType: 'html_ai', category: 'teacher', sector: 'Teacher / Courses', enabled: true },
  { id: 'diksha', name: 'DIKSHA — PM e-Vidya School Teacher Portal', url: 'https://pmevidya.education.gov.in/diksha.html', parserType: 'html_ai', category: 'teacher', sector: 'Teacher / Courses', enabled: true },
  { id: 'aicte-atal', name: 'AICTE ATAL Academy (Faculty FDPs)', url: 'https://atalacademy.aicte-india.org/', parserType: 'html_ai', category: 'teacher', sector: 'Teacher / Courses', enabled: true },
  { id: 'aws-academy', name: 'AWS Academy — Free Educator Cloud Curriculum', url: 'https://aws.amazon.com/training/awsacademy/', parserType: 'html_ai', category: 'teacher', sector: 'Private / Big Tech', enabled: true },
  { id: 'google-edu', name: 'Google for Education — Teacher Training & Certs', url: 'https://edu.google.com/for-educators/training-and-certification/', parserType: 'html_ai', category: 'teacher', sector: 'Private / Big Tech', enabled: true },

  // --- MEDICAL / AIIMS / ICMR / HEALTHCARE ---
  { id: 'pmjay', name: 'Ayushman Bharat PM-JAY (₹5L Health Cover)', url: 'https://pmjay.gov.in/', parserType: 'html_ai', category: 'medical', sector: 'Medical / Health', enabled: true },
  { id: 'icmr-sts', name: 'ICMR Short-Term Studentship (MBBS/BDS)', url: 'https://www.icmr.gov.in/short-term-studentship-sts', parserType: 'html_ai', category: 'medical', sector: 'Medical / Research', enabled: true },
  { id: 'icmr-proposals', name: 'ICMR Call for Proposals & Medical Fellowships', url: 'https://www.icmr.gov.in/call-for-proposals', parserType: 'html_ai', category: 'medical', sector: 'Medical / Research', enabled: true },
  { id: 'aiims-delhi', name: 'AIIMS New Delhi Research & Academic Notices', url: 'https://www.aiims.edu/en/notices/academics.html', parserType: 'html_ai', category: 'medical', sector: 'Medical / Research', enabled: true },
  { id: 'janaushadhi', name: 'PM Bhartiya Janaushadhi Pariyojana (Medicines)', url: 'https://janaushadhi.gov.in/', parserType: 'html_ai', category: 'medical', sector: 'Medical / Health', enabled: true },
  { id: 'esanjeevani', name: 'eSanjeevani — Free Govt Telemedicine', url: 'https://esanjeevani.mohfw.gov.in/', parserType: 'html_ai', category: 'medical', sector: 'Medical / Health', enabled: true },
  { id: 'dhr-schemes', name: 'Dept of Health Research (DHR) Fellowships', url: 'https://dhr.gov.in/schemes', parserType: 'html_ai', category: 'medical', sector: 'Medical / Research', enabled: true },

  // --- SENIOR CITIZENS (60+ / 70+) ---
  { id: 'nsap', name: 'NSAP — Old Age, Widow & Disability Pensions', url: 'https://nsap.nic.in/', parserType: 'html_ai', category: 'senior_citizen', sector: 'Senior Citizens', enabled: true },
  { id: 'ayushman-70', name: 'Ayushman Vaya Vandana (70+ Free Health)', url: 'https://beneficiary.nha.gov.in/', parserType: 'html_ai', category: 'senior_citizen', sector: 'Senior Citizens', enabled: true },
  { id: 'indiapost-scss', name: 'India Post Senior Citizens Savings Scheme', url: 'https://www.indiapost.gov.in/Financial/Pages/Content/Post-Office-Saving-Schemes.aspx', parserType: 'html_ai', category: 'senior_citizen', sector: 'Senior Citizens', enabled: true },
  { id: 'alimco', name: 'ALIMCO — Rashtriya Vayoshri & ADIP Aids', url: 'https://www.alimco.in/', parserType: 'html_ai', category: 'senior_citizen', sector: 'Senior Citizens', enabled: true },
  { id: 'socialjustice-senior', name: 'Ministry of Social Justice Senior Welfare (AVYAY)', url: 'https://socialjustice.gov.in/schemes/43', parserType: 'html_ai', category: 'senior_citizen', sector: 'Senior Citizens', enabled: true },

  // --- HACKATHONS & CODING COMPETITIONS ---
  { id: 'sih', name: 'Smart India Hackathon (MoE & AICTE)', url: 'https://www.sih.gov.in/', parserType: 'html_ai', category: 'student', sector: 'Hackathons', enabled: true },
  { id: 'unstop-hack', name: 'Unstop — Live Hackathons & Challenges', url: 'https://unstop.com/hackathons', parserType: 'html_ai', category: 'student', sector: 'Hackathons', enabled: true },
  { id: 'devfolio-hack', name: 'Devfolio — Open Web3 & AI Hackathons', url: 'https://devfolio.co/hackathons', parserType: 'html_ai', category: 'student', sector: 'Hackathons', enabled: true },
  { id: 'hackerearth', name: 'HackerEarth — Coding & Hiring Hackathons', url: 'https://www.hackerearth.com/challenges/', parserType: 'html_ai', category: 'student', sector: 'Hackathons', enabled: true },
  { id: 'mlh', name: 'Major League Hacking (MLH) Global Schedule', url: 'https://mlh.io/seasons/2026/events', parserType: 'html_ai', category: 'student', sector: 'Hackathons', enabled: true },
  { id: 'meta-hackercup', name: 'Meta Hacker Cup — Algorithmic Competition', url: 'https://www.facebook.com/codingcompetitions/hacker-cup/', parserType: 'html_ai', category: 'student', sector: 'Hackathons', enabled: true },

  // --- IITs / NITs / ISRO / DRDO / NATIONAL INTERNSHIPS ---
  { id: 'iitb-intern', name: 'IIT Bombay IRCC Research Internships', url: 'https://www.ircc.iitb.ac.in/IRCC-Webpage/IITBInternship/', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'iitm-sfp', name: 'IIT Madras Summer Fellowship Programme', url: 'https://ssp.iitm.ac.in/summer-fellowship-registration', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'iitk-surge', name: 'IIT Kanpur SURGE Summer Research', url: 'https://surge.iitk.ac.in/', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'iitr-spark', name: 'IIT Roorkee SPARK Summer Internship', url: 'https://spark.iitr.ac.in/', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'nptel-intern', name: 'NPTEL IIT/IISc Summer & Winter Internships', url: 'https://nptel.ac.in/internship', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'nitrkl-intern', name: 'NIT Rourkela Summer Internship Programme', url: 'https://eapplication.nitrkl.ac.in/internship/', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'nitc-intern', name: 'NIT Calicut Summer Internship Portal', url: 'https://placement.nitc.ac.in/sip', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'isro-intern', name: 'ISRO Student Internships & Project Trainees', url: 'https://www.isro.gov.in/InternshipAndProjects.html', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'drdo-intern', name: 'DRDO Student Paid Internship & Training', url: 'https://www.drdo.gov.in/drdo/student-internships', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'isti-intern', name: 'ISTI Portal — India Science & Tech Internships', url: 'https://www.indiascienceandtechnology.gov.in/listingpage/internships', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'aicte-intern', name: 'AICTE National Internship Portal', url: 'https://internship.aicte-india.org/', parserType: 'html_ai', category: 'student', sector: 'Public / Education', enabled: true },
  { id: 'meity-intern', name: 'Digital India Internship Portal (MeitY)', url: 'https://intern.meity.gov.in/', parserType: 'html_ai', category: 'student', sector: 'Public / Govt', enabled: true },

  // --- PRIVATE TECH GIANTS & SCHOLARSHIP HUBS ---
  { id: 'aws-educate', name: 'AWS Educate — Free Cloud Training & Labs', url: 'https://aws.amazon.com/education/awseducate/', parserType: 'html_ai', category: 'student', sector: 'Private / Big Tech', enabled: true },
  { id: 'google-gsoc', name: 'Google Summer of Code (GSoC)', url: 'https://summerofcode.withgoogle.com/', parserType: 'html_ai', category: 'student', sector: 'Private / Big Tech', enabled: true },
  { id: 'google-scholarships', name: 'Google Build Your Future Scholarships', url: 'https://www.google.com/about/careers/applications/buildyourfuture/scholarships', parserType: 'html_ai', category: 'student', sector: 'Private / Big Tech', enabled: true },
  { id: 'meta-opensource', name: 'Meta Open Source & Research Programs', url: 'https://opensource.fb.com/', parserType: 'html_ai', category: 'student', sector: 'Private / Big Tech', enabled: true },
  { id: 'github-edu', name: 'GitHub Education Student Developer Pack', url: 'https://education.github.com/pack', parserType: 'html_ai', category: 'student', sector: 'Private / Big Tech', enabled: true },
  { id: 'ms-learn', name: 'Microsoft Learn Student Ambassadors', url: 'https://mvp.microsoft.com/studentambassadors', parserType: 'html_ai', category: 'student', sector: 'Private / Big Tech', enabled: true },
  { id: 'buddy4study', name: 'Buddy4Study — Private & Govt Scholarships', url: 'https://www.buddy4study.com/scholarships', parserType: 'html_ai', category: 'student', sector: 'Scholarships', enabled: true },

  // --- JOB SEEKERS, SKILLS & STARTUPS ---
  { id: 'internshala-live', name: 'Internshala Live Internships', url: 'https://internshala.com/internships/', parserType: 'internshala', category: 'job_seeker', sector: 'Private / Jobs', enabled: true },
  { id: 'pminternship', name: 'PM Internship Scheme (Top 500 Companies)', url: 'https://pminternship.mca.gov.in/', parserType: 'html_ai', category: 'job_seeker', sector: 'Public / Govt', enabled: true },
  { id: 'skillindia', name: 'Skill India Digital Hub (PMKVY Free Courses)', url: 'https://www.skillindiadigital.gov.in/', parserType: 'html_ai', category: 'job_seeker', sector: 'Jobs & Skills', enabled: true },
  { id: 'ncs-portal', name: 'National Career Service (NCS) Job Portal', url: 'https://www.ncs.gov.in/', parserType: 'html_ai', category: 'job_seeker', sector: 'Jobs & Skills', enabled: true },
  { id: 'startupindia', name: 'Startup India Seed Fund Scheme', url: 'https://seedfund.startupindia.gov.in/', parserType: 'html_ai', category: 'working_professional', sector: 'Startups / MSME', enabled: true },
  { id: 'jansamarth', name: 'JanSamarth — Mudra, Education & Agri Loans', url: 'https://www.jansamarth.in/', parserType: 'html_ai', category: 'working_professional', sector: 'Startups / MSME', enabled: true },
  { id: 'pmegp', name: 'PMEGP — KVIC Business Subsidy Portal', url: 'https://www.kviconline.gov.in/pmegpeportal/', parserType: 'html_ai', category: 'working_professional', sector: 'Startups / MSME', enabled: true }
];

function loadScrapeSources() {
  try {
    if (!fs.existsSync(SOURCES_FILE)) {
      fs.writeFileSync(SOURCES_FILE, JSON.stringify(DEFAULT_SCRAPE_SOURCES, null, 2), 'utf8');
      return [...DEFAULT_SCRAPE_SOURCES];
    }
    const raw = fs.readFileSync(SOURCES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_SCRAPE_SOURCES];
    // Auto-merge any newly added default sources that aren't in the user's file yet
    const existingIds = new Set(parsed.map(s => s.id));
    let merged = [...parsed];
    let changed = false;
    for (const def of DEFAULT_SCRAPE_SOURCES) {
      if (!existingIds.has(def.id)) {
        merged.push(def);
        changed = true;
      }
    }
    if (changed) saveScrapeSources(merged);
    return merged;
  } catch (err) {
    console.warn('⚠️ Failed to read scrape-sources.json, using defaults:', err.message);
    return [...DEFAULT_SCRAPE_SOURCES];
  }
}

function saveScrapeSources(sources) {
  fs.writeFileSync(SOURCES_FILE, JSON.stringify(sources, null, 2), 'utf8');
}

loadScrapeSources();

// ==========================================
// MULTI-PROVIDER FREE AI ROUTER (NOV/DEC 2026)
// ==========================================
const AI_PROVIDERS = [
  {
    id: 'groq-primary',
    provider: 'Groq',
    type: 'openai-compat',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    apiKeyEnv: 'GROQ_API_KEY',
    model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
    label: 'Groq · GPT-OSS 120B'
  },
  {
    id: 'gemini-primary',
    provider: 'Google Gemini',
    type: 'gemini',
    apiKeyEnv: 'GEMINI_API_KEY',
    model: process.env.GEMINI_MODEL || 'gemini-3.6-flash',
    label: 'Gemini · 3.6 Flash'
  },
  {
    id: 'groq-fast',
    provider: 'Groq',
    type: 'openai-compat',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    apiKeyEnv: 'GROQ_API_KEY',
    model: process.env.GROQ_FAST_MODEL || 'openai/gpt-oss-20b',
    label: 'Groq · GPT-OSS 20B'
  },
  {
    id: 'gemini-lite',
    provider: 'Google Gemini',
    type: 'gemini',
    apiKeyEnv: 'GEMINI_API_KEY',
    model: process.env.GEMINI_LITE_MODEL || 'gemini-3.5-flash-lite',
    label: 'Gemini · 3.5 Flash Lite'
  },
  {
    id: 'cerebras-primary',
    provider: 'Cerebras',
    type: 'openai-compat',
    baseUrl: 'https://api.cerebras.ai/v1/chat/completions',
    apiKeyEnv: 'CEREBRAS_API_KEY',
    model: process.env.CEREBRAS_MODEL || 'gpt-oss-120b',
    label: 'Cerebras · GPT-OSS 120B'
  },
  {
    id: 'openrouter-free',
    provider: 'OpenRouter',
    type: 'openai-compat',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    apiKeyEnv: 'OPENROUTER_API_KEY',
    model: process.env.OPENROUTER_MODEL || 'openrouter/free',
    label: 'OpenRouter · Free Auto-Router',
    extraHeaders: {
      'HTTP-Referer': process.env.APP_URL || 'http://localhost:5173',
      'X-Title': 'YojanaSathi'
    }
  },
  {
    id: 'mistral-free',
    provider: 'Mistral AI',
    type: 'openai-compat',
    baseUrl: 'https://api.mistral.ai/v1/chat/completions',
    apiKeyEnv: 'MISTRAL_API_KEY',
    model: process.env.MISTRAL_MODEL || 'mistral-small-latest',
    label: 'Mistral · Small Latest'
  }
];

const providerState = {};
for (const p of AI_PROVIDERS) {
  providerState[p.id] = {
    cooldownUntil: 0,
    lastError: null,
    successCount: 0,
    errorCount: 0,
    lastUsedAt: null
  };
}

let embeddingCooldownUntil = 0;

function isProviderConfigured(p) {
  const key = process.env[p.apiKeyEnv];
  return Boolean(key && key.trim() && !key.includes('your_') && !key.includes('REPLACE_ME'));
}

function setCooldown(providerId, statusCode, message) {
  const st = providerState[providerId];
  st.errorCount += 1;
  st.lastError = message ? String(message).slice(0, 180) : `HTTP ${statusCode}`;
  if (statusCode === 429) st.cooldownUntil = Date.now() + 2 * 60 * 1000;
  else if (statusCode === 401 || statusCode === 403 || statusCode === 404) st.cooldownUntil = Date.now() + 10 * 60 * 1000;
  else st.cooldownUntil = Date.now() + 30 * 1000;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 18000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callSingleProvider(p, systemPrompt, messages, options = {}) {
  const apiKey = process.env[p.apiKeyEnv];
  const temperature = options.temperature ?? 0.4;
  const maxTokens = options.maxTokens ?? 650;

  if (p.type === 'gemini') {
    if (!genAI) throw Object.assign(new Error('GEMINI_API_KEY not configured'), { status: 401 });
    const model = genAI.getGenerativeModel({ model: p.model, systemInstruction: systemPrompt });
    const formattedHistory = messages.slice(0, -1).map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }));
    const latestUserMsg = messages[messages.length - 1]?.content || '';
    const chat = model.startChat({ history: formattedHistory, generationConfig: { temperature, maxOutputTokens: maxTokens } });
    const result = await Promise.race([
      chat.sendMessage(latestUserMsg),
      new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('Gemini timeout'), { status: 504 })), 20000))
    ]);
    const text = result?.response?.text?.();
    if (!text) throw Object.assign(new Error('Empty Gemini response'), { status: 502 });
    return text.trim();
  }

  const payload = {
    model: p.model,
    messages: [
      { role: 'system', content: systemPrompt },
      ...messages.map(m => ({ role: m.role === 'model' ? 'assistant' : m.role, content: m.content }))
    ],
    temperature,
    max_tokens: maxTokens
  };

  const resp = await fetchWithTimeout(p.baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, ...(p.extraHeaders || {}) },
    body: JSON.stringify(payload)
  }, 20000);

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const err = new Error(`${p.provider} (${p.model}) HTTP ${resp.status}: ${errText.slice(0, 160)}`);
    err.status = resp.status;
    throw err;
  }

  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw Object.assign(new Error(`Empty response from ${p.provider}`), { status: 502 });
  return content.trim();
}

async function callAIWithFallback(systemPrompt, messages, options = {}) {
  const now = Date.now();
  const configured = AI_PROVIDERS.filter(isProviderConfigured);
  let ordered = configured;
  if (options.preferredProvider) {
    const pref = configured.find(p => p.id === options.preferredProvider);
    if (pref) ordered = [pref, ...configured.filter(p => p.id !== pref.id)];
  }
  const ready = ordered.filter(p => providerState[p.id].cooldownUntil <= now);
  const candidates = ready.length > 0 ? ready : [...ordered].sort((a, b) => providerState[a.id].cooldownUntil - providerState[b.id].cooldownUntil);

  const failures = [];
  for (const p of candidates) {
    try {
      const text = await callSingleProvider(p, systemPrompt, messages, options);
      providerState[p.id].successCount += 1;
      providerState[p.id].lastUsedAt = new Date().toISOString();
      providerState[p.id].lastError = null;
      providerState[p.id].cooldownUntil = 0;
      return { text, provider: p.provider, providerId: p.id, model: p.model, label: p.label, fallbackUsed: failures.length > 0 };
    } catch (err) {
      const status = err.status || (String(err.message).includes('429') ? 429 : 500);
      setCooldown(p.id, status, err.message);
      failures.push(`${p.id}: ${err.message}`);
    }
  }
  return { text: null, provider: 'Local Guide Engine', providerId: 'local-fallback', model: 'deterministic-rules', label: 'YojanaSathi Local Guide', fallbackUsed: true, failures };
}

function safeParseJSON(rawText) {
  if (!rawText) return null;
  let cleaned = rawText.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(cleaned); } catch {
    const aStart = cleaned.indexOf('['), aEnd = cleaned.lastIndexOf(']');
    if (aStart !== -1 && aEnd > aStart) { try { return JSON.parse(cleaned.slice(aStart, aEnd + 1)); } catch { /* ignore */ } }
    const oStart = cleaned.indexOf('{'), oEnd = cleaned.lastIndexOf('}');
    if (oStart !== -1 && oEnd > oStart) { try { return JSON.parse(cleaned.slice(oStart, oEnd + 1)); } catch { /* ignore */ } }
    return null;
  }
}

// ==========================================
// HTML -> CLEAN TEXT EXTRACTOR
// ==========================================
function stripHtmlToCleanText(html, baseUrl) {
  let text = String(html || '');
  text = text.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  text = text.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  text = text.replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ');
  text = text.replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
  text = text.replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, label) => {
    const cleanLabel = label.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleanLabel) return '';
    let resolved = href;
    try { resolved = new URL(href, baseUrl).href; } catch { /* keep */ }
    return ` ${cleanLabel} (${resolved}) `;
  });
  text = text.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
  return text.slice(0, 12000);
}

async function extractAndInsertFromText({ rawUnstructuredText, sourceName, fallbackUrl, defaultCategory, autoApprove = false }) {
  const extractSystemPrompt = `You are a strict JSON data extractor for YojanaSathi. Return ONLY a valid JSON array with no markdown fences.`;
  const extractUserPrompt = `Extract all real schemes, scholarships, hackathons, internships, fellowships, online courses/FDPs, or welfare programs in the text below.
JSON schema per item:
{
  "title": "Official title",
  "description": "Simple 2-sentence explanation of benefit and who should apply",
  "category": "One of strictly: student, teacher, farmer, medical, senior_citizen, job_seeker, working_professional, other",
  "subCategory": "undergraduate, postgraduate, school, faculty, course_fdp, hackathon, healthcare, startup, pensioner, etc. (or null)",
  "eligibility": {
    "opportunityType": "One of strictly: hackathon, internship, scholarship, course_fdp, govt_scheme, loan_grant, job",
    "eligibleRoles": ["list any applicable roles e.g. student, teacher"],
    "state": "all",
    "minAge": null,
    "maxAge": null,
    "requiredTags": [],
    "deadline": "Exact last date if mentioned, else Open All Year",
    "perks": ["Key benefit 1", "Key benefit 2"],
    "requiredDocuments": ["Aadhaar Card", "Relevant certificate"],
    "interactiveSummary": "Friendly 2-sentence summary for voice readout."
  },
  "link": "${fallbackUrl || 'https://www.myscheme.gov.in/'}"
}
Default category hint: ${defaultCategory || 'other'}.
Content:
${String(rawUnstructuredText).slice(0, 11500)}`;

  const aiRes = await callAIWithFallback(extractSystemPrompt, [{ role: 'user', content: extractUserPrompt }], { temperature: 0.1, maxTokens: 2200 });
  let entries = [];
  if (aiRes.text) {
    const parsed = safeParseJSON(aiRes.text);
    if (parsed) entries = Array.isArray(parsed) ? parsed : [parsed];
  }

  let processed = 0, skipped = 0;
  for (const entry of entries) {
    if (!entry || !entry.title || !entry.description) continue;
    const cleanTitle = String(entry.title).trim();
    const cleanLink = entry.link && entry.link !== '#' ? String(entry.link).trim() : (fallbackUrl || 'https://www.myscheme.gov.in/');
    const existing = await prisma.scheme.findFirst({
      where: { OR: [{ title: cleanTitle }, ...(cleanLink && cleanLink !== fallbackUrl ? [{ link: cleanLink }] : [])] }
    });
    if (existing) { skipped++; continue; }

    await prisma.scheme.create({
      data: {
        title: cleanTitle,
        description: String(entry.description).trim(),
        category: String(entry.category || defaultCategory || 'other').trim(),
        subCategory: entry.subCategory ? String(entry.subCategory).trim() : null,
        eligibility: entry.eligibility || {},
        link: cleanLink,
        source: sourceName || 'web_ai_scraper',
        status: autoApprove ? 'approved' : 'pending'
      }
    });
    processed++;
  }

  invalidateSchemesCache();
  await prisma.ingestionLog.create({
    data: {
      source: sourceName || 'web_ai_scraper',
      status: processed > 0 ? 'success' : 'warning',
      itemsCount: processed,
      details: `Extracted ${processed} new, skipped ${skipped} duplicate(s) via ${aiRes.label}.`
    }
  });
  return { processed, skipped, provider: aiRes.label, extractedCount: entries.length };
}

// ==========================================
// EMBEDDING & INTENT-AWARE ACCURACY ENGINE
// ==========================================
async function generateEmbedding(text) {
  if (!genAI || Date.now() < embeddingCooldownUntil) return null;
  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-embedding-001' });
    const result = await Promise.race([
      model.embedContent(text),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Embedding timeout')), 4000))
    ]);
    return result?.embedding?.values || null;
  } catch (error) {
    if (String(error.message).includes('429')) embeddingCooldownUntil = Date.now() + 3 * 60 * 1000;
    return null;
  }
}

function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  return (normA === 0 || normB === 0) ? 0 : dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Infer opportunityType from metadata or title/description so legacy DB rows also classify accurately
function inferOpportunityType(scheme) {
  const explicit = scheme.eligibility?.opportunityType;
  if (explicit) return explicit;
  const hay = `${scheme.title} ${scheme.description} ${scheme.subCategory || ''}`.toLowerCase();
  if (/\b(hackathon|hack-a-thon|hacker cup|coding competition|buildathon|ideathon)\b/.test(hay)) return 'hackathon';
  if (/\b(internship|intern|summer fellowship|project trainee|apprenticeship|surge|spark)\b/.test(hay)) return 'internship';
  if (/\b(scholarship|fellowship|studentship|sts|nmms|inspire|pragati)\b/.test(hay)) return 'scholarship';
  if (/\b(nptel|swayam|course|fdp|faculty development|training|diksha|nishtha|mmttp|aws educate|aws academy)\b/.test(hay)) return 'course_fdp';
  if (/\b(loan|mudra|seed fund|subsidy|credit card|kcc|pmegp|grant)\b/.test(hay)) return 'loan_grant';
  if (/\b(job|career|ncs|rozgar|recruitment)\b/.test(hay)) return 'job';
  return 'govt_scheme';
}

// Detect strict search intent from user's query or UI type filter
function detectSearchIntent(freeText, opportunityTypeFilter) {
  if (opportunityTypeFilter && opportunityTypeFilter !== 'all') {
    return opportunityTypeFilter;
  }
  if (!freeText || !freeText.trim()) return null;
  const q = freeText.toLowerCase();
  if (/\b(hackathon|hackathons|ideathon|coding competition|sih|devfolio)\b/.test(q)) return 'hackathon';
  if (/\b(internship|internships|intern|summer fellowship|apprentice)\b/.test(q)) return 'internship';
  if (/\b(scholarship|scholarships|fellowship|fellowships|छात्रवृत्ति)\b/.test(q)) return 'scholarship';
  if (/\b(nptel|swayam|course|courses|fdp|faculty development|training|certification)\b/.test(q)) return 'course_fdp';
  if (/\b(loan|loans|mudra|subsidy|seed fund|grant|credit|ऋण|लोन)\b/.test(q)) return 'loan_grant';
  if (/\b(job|jobs|rozgar|employment|नौकरी)\b/.test(q)) return 'job';
  return null;
}

function evaluateSchemeForProfile(scheme, profile) {
  const {
    category = '',
    subCategory = '',
    age = null,
    state = '',
    incomeOrLandholding = null,
    crossTags = [],
    freeText = ''
  } = profile || {};

  const numericAge = age !== '' && age !== null && age !== undefined && !isNaN(Number(age)) ? Number(age) : null;
  const userState = String(state || '').trim().toLowerCase();
  const tags = Array.isArray(crossTags) ? crossTags : [];
  const elig = scheme.eligibility || {};
  const reasons = [];
  const matchReasons = [];

  if (elig.minAge != null && numericAge !== null && numericAge < Number(elig.minAge)) {
    reasons.push(`Minimum age is ${elig.minAge} (your age: ${numericAge})`);
  }
  if (elig.maxAge != null && numericAge !== null && numericAge > Number(elig.maxAge)) {
    reasons.push(`Maximum age is ${elig.maxAge} (your age: ${numericAge})`);
  }
  if (elig.state && userState && userState !== 'all india') {
    const schemeState = String(elig.state).trim().toLowerCase();
    if (schemeState !== 'all' && schemeState !== 'pan india' && schemeState !== userState) {
      reasons.push(`Only for ${elig.state} residents (your state: ${state})`);
    } else if (schemeState === userState) {
      matchReasons.push(`State match: ${state}`);
    }
  }
  if (incomeOrLandholding && incomeOrLandholding.value) {
    if (incomeOrLandholding.type === 'landholding' && elig.landholdingSize && elig.landholdingSize !== 'any' && elig.landholdingSize !== incomeOrLandholding.value) {
      reasons.push(`Requires landholding "${elig.landholdingSize}"`);
    }
    if (incomeOrLandholding.type === 'income' && elig.incomeBracket && elig.incomeBracket !== 'any' && elig.incomeBracket !== incomeOrLandholding.value) {
      reasons.push(`Requires income bracket "${elig.incomeBracket}"`);
    }
  }
  if (Array.isArray(elig.requiredTags) && elig.requiredTags.length > 0) {
    const missingTags = elig.requiredTags.filter(t => !tags.includes(t));
    if (missingTags.length > 0) {
      reasons.push(`Requires tag: ${missingTags.join(', ')}`);
    } else {
      matchReasons.push(`Matches ${elig.requiredTags.join(', ')}`);
    }
  }

  // Multi-role support: e.g. NPTEL courses are eligible for BOTH 'student' and 'teacher'
  const eligibleRoles = Array.isArray(elig.eligibleRoles) ? elig.eligibleRoles : [];
  const roleMatches = !category || category === 'all' || scheme.category === category || eligibleRoles.includes(category);

  let matchScore = scheme.similarityScore || 0;
  if (category && category !== 'all') {
    if (scheme.category === category) {
      matchScore += 3.0;
      matchReasons.push(`Built for ${category.replace('_', ' ')}`);
    } else if (eligibleRoles.includes(category)) {
      matchScore += 2.6;
      matchReasons.push(`Also open to ${category.replace('_', ' ')}`);
    }
  }
  if (subCategory && scheme.subCategory && scheme.subCategory === subCategory) {
    matchScore += 1.2;
  }

  // Keyword relevance
  let keywordHits = 0;
  if (freeText && freeText.trim()) {
    const q = freeText.toLowerCase().trim();
    const corpus = `${scheme.title} ${scheme.description} ${scheme.category} ${scheme.subCategory || ''} ${(elig.perks || []).join(' ')} ${scheme.source || ''}`.toLowerCase();
    if (corpus.includes(q)) {
      matchScore += 3.0;
      keywordHits += 2;
      matchReasons.push(`Direct match for "${freeText.trim()}"`);
    } else {
      const stopWords = new Set(['for', 'and', 'the', 'with', 'from', 'that', 'this', 'near', 'free', 'show', 'find', 'want', 'need']);
      const words = q.split(/\s+/).filter(w => w.length > 2 && !stopWords.has(w)).map(w => w.replace(/e?s$/, ''));
      const matchedWords = words.filter(w => corpus.includes(w));
      keywordHits = matchedWords.length;
      if (keywordHits > 0) {
        matchScore += Math.min(2.5, keywordHits * 0.9);
        matchReasons.push(`Matches: ${matchedWords.slice(0, 3).join(', ')}`);
      }
    }
  }

  if (matchReasons.length === 0 && reasons.length === 0) {
    matchReasons.push(elig.state && elig.state !== 'all' ? `${elig.state} Eligible` : 'All India Eligible');
  }

  return {
    eligible: reasons.length === 0,
    roleMatches,
    keywordHits,
    opportunityType: inferOpportunityType(scheme),
    disqualificationReasons: reasons,
    matchReasons: matchReasons.slice(0, 3),
    matchScore
  };
}

function buildLocalGuideFallback(formData, eligibleSchemes, nearMissSchemes, language) {
  const isHi = language === 'hi';
  const top3 = eligibleSchemes.slice(0, 3);
  if (top3.length === 0) {
    return isHi
      ? 'अभी कोई सीधी योजना नहीं मिली। कृपया "सभी योजनाएं देखें" दबाएं या अपनी उम्र/राज्य बदलकर देखें।'
      : 'No exact match found for those filters. Tap "Show All Schemes" or tell me what you need (e.g., farmer loan, hackathon, NPTEL course).';
  }
  if (isHi) {
    return 'आपके लिए 3 सबसे काम की योजनाएं:\n\n' + top3.map((s, i) =>
      `${i + 1}. ${s.title}\n• अंतिम तिथि: ${s.eligibility?.deadline || 'खुला है'}\n• कागज़: ${(s.eligibility?.requiredDocuments || ['आधार कार्ड']).slice(0, 2).join(', ')}\n• लिंक: ${s.link}`
    ).join('\n\n');
  }
  return 'Here are the top 3 steps you can take right now:\n\n' + top3.map((s, i) =>
    `${i + 1}. ${s.title}\n• Last Date: ${s.eligibility?.deadline || 'Open Now'}\n• Keep ready: ${(s.eligibility?.requiredDocuments || ['Aadhaar Card']).slice(0, 2).join(', ')}\n• Link: ${s.link}`
  ).join('\n\n');
}

// ==========================================
// AUTH MIDDLEWARE
// ==========================================
const requireAdminAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing or invalid token format' });
  }
  try {
    req.admin = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Unauthorized: Token expired or invalid signature' });
  }
};

// ==========================================
// PUBLIC & SCRAPER ENDPOINTS
// ==========================================
app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'YojanaSathi Core Engine', timestamp: new Date().toISOString() });
});

app.get('/api/scraper/sources', (req, res) => {
  const sources = loadScrapeSources().filter(s => s.enabled);
  res.json({ sources });
});

app.get('/api/ai/status', (req, res) => {
  const now = Date.now();
  const providers = AI_PROVIDERS.map(p => {
    const configured = isProviderConfigured(p);
    const st = providerState[p.id];
    const coolingDown = st.cooldownUntil > now;
    return {
      id: p.id, provider: p.provider, model: p.model, label: p.label, configured,
      status: !configured ? 'unconfigured' : coolingDown ? 'cooldown' : 'ready',
      cooldownRemainingSec: coolingDown ? Math.ceil((st.cooldownUntil - now) / 1000) : 0,
      successCount: st.successCount, errorCount: st.errorCount, lastError: st.lastError, lastUsedAt: st.lastUsedAt
    };
  });
  res.json({
    activeProvidersCount: providers.filter(p => p.configured).length,
    readyProvidersCount: providers.filter(p => p.status === 'ready').length,
    providers
  });
});

app.get('/api/news-ticker', async (req, res) => {
  try {
    const activeSchemes = (await getApprovedSchemesCached()).slice(0, 60);
    const datedItems = activeSchemes
      .filter(s => s.eligibility?.deadline && s.eligibility.deadline !== 'N/A' && !/rolling|open/i.test(s.eligibility.deadline))
      .slice(0, 8)
      .map(s => ({
        id: s.id, title: s.title, category: s.category, badge: 'DEADLINE', urgency: 'high',
        deadline: s.eligibility.deadline, description: s.description, link: s.link,
        text: `Last Date: "${s.title}" — ${s.eligibility.deadline}`
      }));

    const rollingHighlights = activeSchemes
      .filter(s => !datedItems.some(d => d.id === s.id))
      .slice(0, 5)
      .map(s => ({
        id: s.id, title: s.title, category: s.category, badge: 'OPEN', urgency: 'normal',
        deadline: s.eligibility?.deadline || 'Open Now', description: s.description, link: s.link,
        text: `Open Now: "${s.title}"`
      }));

    const items = [...datedItems, ...rollingHighlights];
    res.json({ items, headlines: items.map(i => i.text) });
  } catch {
    res.status(500).json({ error: 'Failed to fetch ticker data.' });
  }
});

// ==========================================
// HUMAN-LIKE, CONCISE HELPER BOT (/api/bot-chat)
// ==========================================
app.post('/api/bot-chat', async (req, res) => {
  try {
    const { message, formData = {}, resultsContext = [], chatHistory = [], language = 'en', preferredProvider = null } = req.body;
    if (!message || !String(message).trim()) return res.status(400).json({ error: 'Message cannot be empty.' });

    const allApproved = await getApprovedSchemesCached();
    const profileWithMessage = { ...formData, freeText: [formData.freeText, message].filter(Boolean).join(' ') };
    const evaluated = allApproved.map(scheme => ({ ...scheme, ...evaluateSchemeForProfile(scheme, profileWithMessage) }));

    const eligibleSchemes = evaluated.filter(s => s.eligible).sort((a, b) => b.matchScore - a.matchScore);
    const nearMissSchemes = evaluated
      .filter(s => !s.eligible && (s.roleMatches || s.matchScore > 0.5))
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, 5);

    const compactScheme = s => ({
      title: s.title, category: s.category, type: s.opportunityType,
      benefit: s.eligibility?.perks?.[0] || s.description.slice(0, 120),
      deadline: s.eligibility?.deadline || 'Open',
      docs: (s.eligibility?.requiredDocuments || []).slice(0, 4),
      link: s.link
    });

    const langRule = language === 'hi'
      ? 'Reply in very simple, warm everyday Hindi (like a helpful neighbour or village CSC guide). Use simple words, never heavy Sanskritized Hindi.'
      : 'Reply in very simple, warm everyday English (like a helpful friend). No corporate jargon, no long lectures.';

    const systemPrompt = `You are YojanaSathi Helper, a warm, human-like personal guide.
Your goal: Give a SHORT, crystal-clear answer that even a farmer, school student, or elderly person can read in 10 seconds.

USER PROFILE:
- Role: ${formData.category || 'Citizen'} | Age: ${formData.age || 'Not given'} | State: ${formData.state || 'All India'}
- Question: ${message}
- On screen right now: ${(resultsContext || []).slice(0, 5).map(r => r.title).join(', ') || 'Home'}

VERIFIED MATCHES IN DATABASE (${eligibleSchemes.length} total):
${JSON.stringify(eligibleSchemes.slice(0, 15).map(compactScheme))}

MISSED SCHEMES (explain simply if asked why):
${JSON.stringify(nearMissSchemes.map(s => ({ title: s.title, reason: s.disqualificationReasons[0] })))}

STRICT STYLE RULES:
1. ${langRule}
2. Keep replies CONCISE: 3 to 6 short lines max (unless user asks for full steps).
3. Recommend at most 2–3 exact schemes from the list above with: what you get, documents needed, and the official link.
4. Never say "Based on your profile parameters" or sound like a robot. Talk naturally and directly.
5. Never invent fake schemes or URLs.`;

    const recentHistory = (chatHistory || [])
      .slice(-6)
      .map(msg => ({ role: msg.sender === 'user' ? 'user' : 'assistant', content: String(msg.text || '') }))
      .filter(m => m.content.trim().length > 0);

    const aiResult = await callAIWithFallback(systemPrompt, [...recentHistory, { role: 'user', content: String(message).trim() }], {
      temperature: 0.35,
      maxTokens: 520,
      preferredProvider
    });

    const reply = aiResult.text || buildLocalGuideFallback(formData, eligibleSchemes, nearMissSchemes, language);
    res.json({
      reply,
      provider: aiResult.provider,
      model: aiResult.model,
      modelLabel: aiResult.label,
      fallbackUsed: aiResult.fallbackUsed,
      matchedCount: eligibleSchemes.length
    });
  } catch (error) {
    console.error('Bot Chat Error:', error);
    res.status(500).json({ error: 'Failed to process helper chat.' });
  }
});

// ==========================================
// TWO-BUCKET INTENT-ACCURATE MATCHING ENGINE (/api/match)
// Returns:
//   1. exactMatches: Strict matches for what user searched (e.g. ONLY hackathons if searching hackathons, or NPTEL courses for teachers)
//   2. alsoEligible: "Also Eligible For You" — other verified schemes matching user's profile!
// ==========================================
app.post('/api/match', async (req, res) => {
  try {
    let { category, subCategory, age, state, incomeOrLandholding, crossTags, freeText, opportunityType } = req.body;
    let allSchemes = await getApprovedSchemesCached();
    crossTags = Array.isArray(crossTags) ? [...crossTags] : [];

    if (freeText && freeText.trim() !== '') {
      const q = freeText.toLowerCase();
      if (q.match(/\b(woman|women|girl|girls|female|mahila)\b/) && !crossTags.includes('woman')) crossTags.push('woman');
      if (q.match(/\b(disabled|disability|handicap|divyang|pwd)\b/) && !crossTags.includes('disability')) crossTags.push('disability');
      if (q.match(/\b(sc|st|obc|minority|ews)\b/) && !crossTags.includes('sc_st_obc_minority')) crossTags.push('sc_st_obc_minority');

      const userEmbedding = await generateEmbedding(freeText);
      if (userEmbedding) {
        allSchemes = allSchemes.map(scheme => ({
          ...scheme,
          similarityScore: scheme.embedding && scheme.embedding.length > 0 ? cosineSimilarity(userEmbedding, scheme.embedding) : 0
        }));
      }
    }

    const detectedIntent = detectSearchIntent(freeText, opportunityType);
    const hasSearchQuery = Boolean(freeText && freeText.trim().length > 0) || Boolean(detectedIntent);
    const profile = { category, subCategory, age, state, incomeOrLandholding, crossTags, freeText };

    const evaluated = allSchemes.map(scheme => {
      const ev = evaluateSchemeForProfile(scheme, profile);
      const { embedding, ...clean } = scheme;
      return {
        ...clean,
        opportunityType: ev.opportunityType,
        matchReasons: ev.matchReasons,
        matchScore: Number(ev.matchScore.toFixed(3)),
        _eligible: ev.eligible,
        _roleMatches: ev.roleMatches,
        _keywordHits: ev.keywordHits
      };
    });

    const eligiblePool = evaluated.filter(s => s._eligible);
    let exactMatches = [];
    let alsoEligible = [];

    if (hasSearchQuery) {
      // Strict primary bucket: MUST match the requested opportunityType (if detected) OR direct keyword hits
      exactMatches = eligiblePool.filter(s => {
        if (detectedIntent) {
          // If user searched "hackathons", ONLY hackathons go into Exact Matches!
          if (s.opportunityType !== detectedIntent) return false;
          // If a specific category is also selected (e.g. teacher + NPTEL courses), check roleMatches or keywordHits
          if (category && category !== 'all' && !s._roleMatches && s._keywordHits === 0) return false;
          return true;
        }
        // General keyword search (e.g. "solar pump" or "NPTEL"): require keyword or strong semantic hit
        return s._keywordHits > 0 || s.matchScore >= 1.5;
      });

      const exactIds = new Set(exactMatches.map(s => s.id));
      // Secondary bucket: "What we found that you are ALSO eligible for" based on profile
      alsoEligible = eligiblePool.filter(s => {
        if (exactIds.has(s.id)) return false;
        if (category && category !== 'all') return s._roleMatches;
        return true;
      });
    } else {
      // Browsing by category (no search query): Exact matches = roleMatches, Also Eligible = universal 'other' schemes
      exactMatches = eligiblePool.filter(s => !category || category === 'all' || s._roleMatches);
      const exactIds = new Set(exactMatches.map(s => s.id));
      alsoEligible = eligiblePool.filter(s => !exactIds.has(s.id) && (s.category === 'other' || s.category === 'medical'));
    }

    const sortByScore = (a, b) => (b.matchScore || 0) - (a.matchScore || 0);
    exactMatches.sort(sortByScore);
    alsoEligible.sort(sortByScore);

    const stripInternal = ({ _eligible, _roleMatches, _keywordHits, ...rest }) => rest;

    res.json({
      matches: exactMatches.map(stripInternal), // backwards compatible
      exactMatches: exactMatches.map(stripInternal),
      alsoEligible: alsoEligible.slice(0, 12).map(stripInternal),
      detectedIntent,
      totalCatalogSize: allSchemes.length
    });
  } catch (error) {
    console.error('Match Engine Error:', error);
    res.status(500).json({ error: 'Matching engine encountered an error.' });
  }
});

app.post('/api/feedback', async (req, res) => {
  try {
    const { schemeId, sessionId, rating, stage } = req.body;
    await prisma.feedback.create({ data: { schemeId, sessionId, rating, stage } });
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to record feedback.' });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const [helpfulCount, totalSchemes, pendingSchemes] = await Promise.all([
      prisma.feedback.count({ where: { rating: 'helpful' } }),
      prisma.scheme.count({ where: { status: 'approved' } }),
      prisma.scheme.count({ where: { status: 'pending' } })
    ]);
    const trackedSources = loadScrapeSources().filter(s => s.enabled).length;
    res.json({ helpfulCount, totalSchemes, pendingSchemes, trackedSources });
  } catch {
    res.status(500).json({ error: 'Failed to retrieve stats' });
  }
});

// ==========================================
// DATA INGESTION PIPELINE
// ==========================================
app.post('/api/ingest', async (req, res) => {
  const { source, rawEntries, rawUnstructuredText, sourceUrl, defaultCategory, autoApprove = false } = req.body;
  let processed = 0, skipped = 0;

  try {
    if (rawEntries && Array.isArray(rawEntries)) {
      for (const entry of rawEntries) {
        if (!entry || !entry.title || !entry.description || !entry.category) continue;
        const cleanTitle = String(entry.title).trim();
        const cleanLink = entry.link && entry.link !== '#' ? String(entry.link).trim() : null;
        const existing = await prisma.scheme.findFirst({
          where: { OR: [{ title: cleanTitle }, ...(cleanLink ? [{ link: cleanLink }] : [])] }
        });
        if (existing) { skipped++; continue; }

        await prisma.scheme.create({
          data: {
            title: cleanTitle,
            description: String(entry.description).trim(),
            category: String(entry.category).trim(),
            subCategory: entry.subCategory ? String(entry.subCategory).trim() : null,
            eligibility: entry.eligibility || {},
            link: cleanLink || 'https://www.myscheme.gov.in/',
            source: entry.source || source || 'scraper',
            status: autoApprove ? 'approved' : 'pending'
          }
        });
        processed++;
      }

      invalidateSchemesCache();
      await prisma.ingestionLog.create({
        data: {
          source: source || 'scraper',
          status: processed > 0 ? 'success' : 'warning',
          itemsCount: processed,
          details: `Inserted ${processed} new item(s). Skipped ${skipped} duplicate(s).`
        }
      });
    }

    if (rawUnstructuredText && String(rawUnstructuredText).trim()) {
      const aiRes = await extractAndInsertFromText({
        rawUnstructuredText, sourceName: source || 'ai_web_extractor', fallbackUrl: sourceUrl, defaultCategory, autoApprove
      });
      processed += aiRes.processed;
      skipped += aiRes.skipped;
    }

    res.json({ success: true, processed, skipped });
  } catch (error) {
    console.error('Ingest Error:', error);
    res.status(500).json({ error: 'Failed to process ingested schemes.' });
  }
});

// ==========================================
// ADMIN ENDPOINTS
// ==========================================
app.post('/api/admin/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const admin = await prisma.adminUser.findUnique({ where: { username } });
    if (!admin) return res.status(401).json({ error: 'Invalid username or password' });
    const isValid = await bcrypt.compare(password, admin.passwordHash);
    if (!isValid) return res.status(401).json({ error: 'Invalid username or password' });
    const token = jwt.sign({ id: admin.id, username: admin.username }, process.env.JWT_SECRET, { expiresIn: '12h' });
    res.json({ token });
  } catch {
    res.status(500).json({ error: 'Login service failed' });
  }
});

app.get('/api/admin/sources', requireAdminAuth, (req, res) => res.json(loadScrapeSources()));

app.post('/api/admin/sources', requireAdminAuth, (req, res) => {
  try {
    const { name, url, parserType = 'html_ai', category = 'other', sector = 'Custom / Added' } = req.body;
    if (!name || !url || !/^https?:\/\//i.test(url)) {
      return res.status(400).json({ error: 'Please enter a valid website name and http(s) URL.' });
    }
    const sources = loadScrapeSources();
    const newSource = {
      id: 'src_' + Date.now().toString(36),
      name: String(name).trim(), url: String(url).trim(),
      parserType, category, sector, enabled: true, lastScrapedAt: null, lastCount: 0
    };
    sources.unshift(newSource);
    saveScrapeSources(sources);
    res.json({ success: true, source: newSource });
  } catch {
    res.status(500).json({ error: 'Failed to add scrape source.' });
  }
});

app.patch('/api/admin/sources/:id', requireAdminAuth, (req, res) => {
  try {
    const sources = loadScrapeSources();
    const idx = sources.findIndex(s => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Source not found.' });
    sources[idx] = { ...sources[idx], ...req.body, id: sources[idx].id };
    saveScrapeSources(sources);
    res.json({ success: true, source: sources[idx] });
  } catch {
    res.status(500).json({ error: 'Failed to update scrape source.' });
  }
});

app.delete('/api/admin/sources/:id', requireAdminAuth, (req, res) => {
  try {
    saveScrapeSources(loadScrapeSources().filter(s => s.id !== req.params.id));
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete scrape source.' });
  }
});

app.post('/api/admin/scrape-url-now', requireAdminAuth, async (req, res) => {
  try {
    const { sourceId, url: directUrl, name: directName, category: directCategory = 'other', autoApprove = false } = req.body;
    const sources = loadScrapeSources();
    const matchedIdx = sourceId ? sources.findIndex(s => s.id === sourceId) : -1;
    const target = matchedIdx !== -1 ? sources[matchedIdx] : null;
    const targetUrl = target ? target.url : directUrl;
    const targetName = target ? target.name : (directName || targetUrl);
    const targetCategory = target ? target.category : directCategory;

    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      return res.status(400).json({ error: 'Valid http(s) URL is required.' });
    }

    const pageResp = await fetchWithTimeout(targetUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36' }
    }, 18000);

    if (!pageResp.ok) return res.status(502).json({ error: `Website returned HTTP ${pageResp.status}.` });

    const cleanText = stripHtmlToCleanText(await pageResp.text(), targetUrl);
    if (cleanText.length < 60) return res.status(422).json({ error: 'Page returned minimal static text (may require JS).' });

    const result = await extractAndInsertFromText({
      rawUnstructuredText: cleanText, sourceName: target ? target.id : 'admin_instant_scrape',
      fallbackUrl: targetUrl, defaultCategory: targetCategory, autoApprove
    });

    if (matchedIdx !== -1) {
      sources[matchedIdx].lastScrapedAt = new Date().toISOString();
      sources[matchedIdx].lastCount = result.processed;
      saveScrapeSources(sources);
    }
    res.json({ success: true, sourceName: targetName, ...result });
  } catch (error) {
    res.status(500).json({ error: `Scrape failed: ${error.message}` });
  }
});

app.get('/api/admin/pending-schemes', requireAdminAuth, async (req, res) => {
  try { res.json(await prisma.scheme.findMany({ where: { status: 'pending' }, orderBy: { id: 'desc' } })); }
  catch { res.status(500).json({ error: 'Failed to fetch pending schemes' }); }
});

app.get('/api/admin/live-schemes', requireAdminAuth, async (req, res) => {
  try { res.json(await prisma.scheme.findMany({ where: { status: 'approved' }, orderBy: { id: 'desc' } })); }
  catch { res.status(500).json({ error: 'Failed to fetch live schemes' }); }
});

app.get('/api/admin/expired-schemes', requireAdminAuth, async (req, res) => {
  try { res.json(await prisma.scheme.findMany({ where: { status: 'expired' }, orderBy: { id: 'desc' } })); }
  catch { res.status(500).json({ error: 'Failed to fetch expired schemes' }); }
});

app.post('/api/admin/approve-scheme', requireAdminAuth, async (req, res) => {
  try {
    const { schemeId, approve, edits } = req.body;
    if (!approve) {
      await prisma.feedback.deleteMany({ where: { schemeId } });
      await prisma.scheme.delete({ where: { id: schemeId } });
      invalidateSchemesCache();
      return res.json({ success: true });
    }
    const updated = await prisma.scheme.update({
      where: { id: schemeId },
      data: {
        ...(edits?.title ? { title: edits.title } : {}),
        ...(edits?.description ? { description: edits.description } : {}),
        ...(edits?.category ? { category: edits.category } : {}),
        ...(edits?.subCategory !== undefined ? { subCategory: edits.subCategory } : {}),
        ...(edits?.eligibility ? { eligibility: edits.eligibility } : {}),
        ...(edits?.link ? { link: edits.link } : {}),
        status: 'approved'
      }
    });
    invalidateSchemesCache();
    res.json({ success: true, scheme: updated });
  } catch { res.status(500).json({ error: 'Failed to update scheme status' }); }
});

app.post('/api/admin/approve-bulk', requireAdminAuth, async (req, res) => {
  try {
    const { schemeIds, approve = true } = req.body;
    const whereClause = Array.isArray(schemeIds) && schemeIds.length > 0 ? { id: { in: schemeIds }, status: 'pending' } : { status: 'pending' };
    if (!approve) {
      const ids = (await prisma.scheme.findMany({ where: whereClause, select: { id: true } })).map(t => t.id);
      await prisma.feedback.deleteMany({ where: { schemeId: { in: ids } } });
      const deleted = await prisma.scheme.deleteMany({ where: { id: { in: ids } } });
      invalidateSchemesCache();
      return res.json({ success: true, count: deleted.count });
    }
    const updated = await prisma.scheme.updateMany({ where: whereClause, data: { status: 'approved' } });
    invalidateSchemesCache();
    res.json({ success: true, count: updated.count });
  } catch { res.status(500).json({ error: 'Failed to bulk update schemes' }); }
});

app.delete('/api/admin/scheme/:id', requireAdminAuth, async (req, res) => {
  try {
    await prisma.feedback.deleteMany({ where: { schemeId: req.params.id } });
    await prisma.scheme.delete({ where: { id: req.params.id } });
    invalidateSchemesCache();
    res.json({ success: true });
  } catch { res.status(500).json({ error: 'Failed to delete scheme' }); }
});

app.delete('/api/admin/nuke-database', requireAdminAuth, async (req, res) => {
  try {
    await prisma.feedback.deleteMany({});
    await prisma.scheme.deleteMany({});
    await prisma.ingestionLog.deleteMany({});
    invalidateSchemesCache();
    res.json({ success: true });
  } catch { res.status(500).json({ error: 'Failed to wipe database' }); }
});

app.get('/api/admin/feedback-summary', requireAdminAuth, async (req, res) => {
  try {
    const [total, helpful, notHelpful, preRedirect, postSummary] = await Promise.all([
      prisma.feedback.count(),
      prisma.feedback.count({ where: { rating: 'helpful' } }),
      prisma.feedback.count({ where: { rating: 'not_helpful' } }),
      prisma.feedback.count({ where: { stage: 'pre_redirect' } }),
      prisma.feedback.count({ where: { stage: 'post_summary' } })
    ]);
    res.json({ total, helpful, notHelpful, preRedirect, postSummary });
  } catch { res.status(500).json({ error: 'Failed to fetch feedback summary' }); }
});

app.get('/api/admin/ingestion-logs', requireAdminAuth, async (req, res) => {
  try { res.json(await prisma.ingestionLog.findMany({ orderBy: { scannedAt: 'desc' }, take: 30 })); }
  catch { res.status(500).json({ error: 'Failed to fetch ingestion logs' }); }
});

app.post('/api/admin/manual-scheme', requireAdminAuth, async (req, res) => {
  try {
    const { title, description, category, subCategory, eligibility, link, source } = req.body;
    const embedding = await generateEmbedding(`${title}: ${description}`);
    const newScheme = await prisma.scheme.create({
      data: {
        title, description, category, subCategory: subCategory || null,
        eligibility: eligibility || {}, ...(embedding ? { embedding } : {}),
        link: link || 'https://www.myscheme.gov.in/', source: source || 'manual_entry', status: 'approved'
      }
    });
    invalidateSchemesCache();
    res.json({ success: true, scheme: newScheme });
  } catch { res.status(500).json({ error: 'Failed to create scheme manually' }); }
});

// ==========================================
// BACKGROUND WORKERS
// ==========================================
let embeddingWorkerRunning = false;
const processEmbeddings = async () => {
  if (embeddingWorkerRunning || !genAI || Date.now() < embeddingCooldownUntil) return;
  embeddingWorkerRunning = true;
  try {
    const schemes = await prisma.scheme.findMany({ where: { status: 'approved' }, select: { id: true, title: true, description: true, embedding: true } });
    const pendingItems = schemes.filter(s => !s.embedding || (Array.isArray(s.embedding) && s.embedding.length === 0)).slice(0, 8);
    for (const item of pendingItems) {
      if (Date.now() < embeddingCooldownUntil) break;
      const newEmbedding = await generateEmbedding(`${item.title}: ${item.description}`);
      if (newEmbedding) {
        await prisma.scheme.update({ where: { id: item.id }, data: { embedding: newEmbedding } });
      }
    }
    if (pendingItems.length > 0) invalidateSchemesCache();
  } catch { /* ignore */ } finally { embeddingWorkerRunning = false; }
};
setInterval(processEmbeddings, 60000);

const checkExpirations = async () => {
  try {
    const activeSchemes = await prisma.scheme.findMany({ where: { status: 'approved' }, select: { id: true, eligibility: true } });
    const now = new Date();
    const skipPatterns = /rolling|annual|open|n\/a|ongoing|year-round|always|seasonal/i;
    let expiredAny = false;
    for (const scheme of activeSchemes) {
      const deadlineStr = scheme.eligibility?.deadline;
      if (!deadlineStr || skipPatterns.test(String(deadlineStr))) continue;
      const parsed = Date.parse(String(deadlineStr));
      if (!isNaN(parsed) && parsed + 24 * 60 * 60 * 1000 < now.getTime()) {
        await prisma.scheme.update({ where: { id: scheme.id }, data: { status: 'expired' } });
        expiredAny = true;
      }
    }
    if (expiredAny) invalidateSchemesCache();
  } catch { /* ignore */ }
};
setTimeout(checkExpirations, 5000);
setInterval(checkExpirations, 12 * 60 * 60 * 1000);

async function ensureAdminUser() {
  try {
    const adminPass = process.env.ADMIN_PASSWORD;
    const existingAdmin = await prisma.adminUser.findUnique({ where: { username: 'admin' } });
    if (!existingAdmin) {
      await prisma.adminUser.create({ data: { username: 'admin', passwordHash: await bcrypt.hash(adminPass, 10) } });
    } else if (!(await bcrypt.compare(adminPass, existingAdmin.passwordHash))) {
      await prisma.adminUser.update({ where: { username: 'admin' }, data: { passwordHash: await bcrypt.hash(adminPass, 10) } });
    }
  } catch (err) {
    console.error('❌ ensureAdminUser error:', err.message);
  }
}

const PORT = process.env.PORT || 5000;
app.listen(PORT, async () => {
  const configuredLabels = AI_PROVIDERS.filter(isProviderConfigured).map(p => p.label);
  const sources = loadScrapeSources();
  console.log(`🚀 YojanaSathi Core Engine running on port ${PORT}`);
  console.log(`🌐 Tracked Websites: ${sources.filter(s => s.enabled).length} enabled (${sources.length} total)`);
  console.log(`🤖 AI Failover Chain (${configuredLabels.length}): ${configuredLabels.join(' -> ') || 'Local Fallback Only'}`);
  try {
    await prisma.$queryRaw`SELECT 1`;
    await ensureAdminUser();
  } catch (error) {
    console.error('❌ Database startup check failed:', error.message);
  }
});
