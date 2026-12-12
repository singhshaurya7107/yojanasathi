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
  process.exit(1);
}
if (!process.env.ADMIN_PASSWORD) {
  console.error('FATAL ERROR: ADMIN_PASSWORD environment variable is missing.');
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
// FAST IN-MEMORY CACHE + PRE-INDEXED CORPUS (SCALES TO 5,000+ SCHEMES)
// ==========================================
let approvedCache = { data: null, expiresAt: 0 };
const CACHE_TTL_MS = 60 * 1000;

function inferOpportunityType(scheme) {
  const explicit = scheme.eligibility?.opportunityType;
  if (explicit) return explicit;
  const hay = `${scheme.title} ${scheme.description} ${scheme.subCategory || ''}`.toLowerCase();
  if (/\b(hackathon|hack-a-thon|hacker cup|coding competition|buildathon|ideathon)\b/.test(hay)) return 'hackathon';
  if (/\b(internship|intern|summer fellowship|project trainee|apprenticeship|surge|spark)\b/.test(hay)) return 'internship';
  if (/\b(scholarship|fellowship|studentship|sts|nmms|inspire|pragati|neet)\b/.test(hay)) return 'scholarship';
  if (/\b(nptel|swayam|course|fdp|faculty development|training|diksha|nishtha|mmttp|aws educate|aws academy|educator)\b/.test(hay)) return 'course_fdp';
  if (/\b(loan|mudra|seed fund|subsidy|credit card|kcc|pmegp|grant|aif|machinery)\b/.test(hay)) return 'loan_grant';
  if (/\b(student plan|student discount|student offer|student pack|unidays|sheerid|student beans|free for students|education pricing|spotify.*student|youtube.*student|apple.*education)\b/.test(hay)) return 'student_perk';
  if (/\b(job|career|ncs|rozgar|recruitment)\b/.test(hay)) return 'job';
  return 'govt_scheme';
}

function inferDomainTags(scheme) {
  const existing = Array.isArray(scheme.eligibility?.domainTags) ? scheme.eligibility.domainTags : [];
  const tags = new Set(existing);
  const hay = `${scheme.title} ${scheme.description} ${scheme.category} ${scheme.subCategory || ''} ${scheme.source || ''}`.toLowerCase();

  if (scheme.category === 'farmer' || /\b(kisan|farmer|crop|fasal|agri|soil|mandi|e-nam|kusum|solar pump|matsya|drone didi|tractor)\b/.test(hay)) {
    tags.add('farmer');
  }
  if (/\b(neet|mbbs|bds|aiims|icmr|medical college|medical student|biomedical|dental|nursing|pharmacy|b\.pharm|doctor)\b/.test(hay)) {
    tags.add('medical_neet');
    tags.add('medical');
  }
  if (scheme.category === 'medical' || /\b(ayushman|pm-jay|hospital|jan aushadhi|esanjeevani|health|medicine|telemedicine)\b/.test(hay)) {
    tags.add('medical');
  }
  if (/\b(iit|nit|isro|drdo|b\.tech|btech|engineering|hackathon|coding|developer|github|aws educate|gsoc|meta hacker|meity|aicte pragati|aicte national|software|ai|cloud|computer science|microsoft learn)\b/.test(hay)) {
    tags.add('engineering');
  }
  if (scheme.subCategory === 'school' || /\b(class 6|class 8|class 9|class 10|class 12|school student|nmms|manak|atl marathon|olympiad)\b/.test(hay)) {
    tags.add('school');
  }
  if (scheme.category === 'teacher' || /\b(teacher|faculty|professor|educator|fdp|mmttp|arpit|diksha|nishtha|atal academy|aws academy|nptel online courses|swayam)\b/.test(hay)) {
    tags.add('teacher');
  }
  if (/\b(nptel|atal academy|aws academy|google for education|microsoft learn educator|ict award|coding|ai|cloud)\b/.test(hay) && tags.has('teacher')) {
    tags.add('tech_teacher');
  }
  if (scheme.category === 'senior_citizen' || /\b(senior citizen|60\+|70\+|old age|pension|scss|vaya vandana|vayoshri|elderline|avyay)\b/.test(hay)) {
    tags.add('senior_citizen');
  }
  if (scheme.category === 'job_seeker' || /\b(job|internship|internshala|pm internship|skill india|pmkvy|ncs|apprentice|fresher|placement)\b/.test(hay)) {
    tags.add('job_seeker');
  }
  if (scheme.category === 'working_professional' || /\b(startup|mudra|pmegp|business|msme|stand-up india|entrepreneur|seed fund)\b/.test(hay)) {
    tags.add('business');
  }
  if ((scheme.eligibility?.requiredTags || []).includes('woman') || /\b(woman|women|girl|mahila|sukanya|lakhpati|pragati)\b/.test(hay)) {
    tags.add('women');
  }
  if ((scheme.eligibility?.requiredTags || []).includes('disability') || /\b(pwd|disability|divyang|udid|adip)\b/.test(hay)) {
    tags.add('pwd');
  }
  if (scheme.category === 'student') tags.add('student');
  if (scheme.category === 'other') tags.add('general');

  return Array.from(tags);
}

async function getApprovedSchemesCached() {
  const now = Date.now();
  if (approvedCache.data && now < approvedCache.expiresAt) {
    return approvedCache.data;
  }
  const rows = await prisma.scheme.findMany({ where: { status: 'approved' } });
  const indexed = rows.map(s => ({
    ...s,
    _oppType: inferOpportunityType(s),
    _domainTags: inferDomainTags(s),
    _corpus: `${s.title} ${s.description} ${s.category} ${s.subCategory || ''} ${(s.eligibility?.perks || []).join(' ')} ${s.source || ''}`.toLowerCase()
  }));
  approvedCache = { data: indexed, expiresAt: now + CACHE_TTL_MS };
  return indexed;
}

function invalidateSchemesCache() {
  approvedCache = { data: null, expiresAt: 0 };
}

// ==========================================
// DYNAMIC SCRAPE SOURCES REGISTRY (65+ PUBLIC & PRIVATE PORTALS)
// ==========================================
const SOURCES_FILE = path.join(__dirname, 'scrape-sources.json');
const EXTRA_SOURCES_FILE = path.join(__dirname, 'extra-sources.json');

const DEFAULT_SCRAPE_SOURCES = [
  { id: 'pib-rss', name: 'PIB India Press Releases (Govt Schemes RSS)', url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3', parserType: 'rss', category: 'other', sector: 'Public / Govt', enabled: true },
  { id: 'myscheme', name: 'MyScheme — Govt of India Portal', url: 'https://www.myscheme.gov.in/', parserType: 'html_ai', category: 'other', sector: 'Public / Govt', enabled: true },
  { id: 'indiagov-schemes', name: 'India.gov.in — National Schemes Directory', url: 'https://www.india.gov.in/my-government/schemes', parserType: 'html_ai', category: 'other', sector: 'Public / Govt', enabled: true },
  { id: 'nsp', name: 'National Scholarship Portal (NSP)', url: 'https://scholarships.gov.in/', parserType: 'html_ai', category: 'student', sector: 'Public / Govt', enabled: true },
  { id: 'vidyalakshmi', name: 'Vidya Lakshmi Education Loan Portal', url: 'https://www.vidyalakshmi.co.in/', parserType: 'html_ai', category: 'student', sector: 'Public / Govt', enabled: true },
  { id: 'wep-niti', name: 'NITI Aayog Women Entrepreneurship Platform', url: 'https://wep.gov.in/', parserType: 'html_ai', category: 'other', sector: 'Public / Govt', enabled: true },
  { id: 'swavlamban', name: 'UDID Swavlamban Portal (PwD Schemes)', url: 'https://www.swavlambancard.gov.in/', parserType: 'html_ai', category: 'other', sector: 'Public / Govt', enabled: true },
  // Farmers
  { id: 'pmkisan', name: 'PM-KISAN Samman Nidhi Portal', url: 'https://pmkisan.gov.in/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },
  { id: 'pmfby', name: 'PM Fasal Bima Yojana (Crop Insurance)', url: 'https://pmfby.gov.in/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },
  { id: 'enam', name: 'e-NAM National Agriculture Market', url: 'https://www.enam.gov.in/web/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },
  { id: 'pmkusum', name: 'PM-KUSUM Solar Pump Portal (MNRE)', url: 'https://pmkusum.mnre.gov.in/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },
  { id: 'soilhealth', name: 'Soil Health Card Portal (MoA&FW)', url: 'https://soilhealth.dac.gov.in/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },
  { id: 'agriinfra', name: 'Agriculture Infrastructure Fund (AIF)', url: 'https://agriinfra.dac.gov.in/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },
  { id: 'agrimachinery', name: 'SMAM Farm Machinery & Tractor Subsidy', url: 'https://agrimachinery.nic.in/', parserType: 'html_ai', category: 'farmer', sector: 'Farmer / Agri', enabled: true },
  // Teachers
  { id: 'nptel-courses', name: 'NPTEL Online Courses & Faculty FDPs', url: 'https://nptel.ac.in/courses', parserType: 'html_ai', category: 'teacher', sector: 'Teacher / Courses', enabled: true },
  { id: 'swayam', name: 'SWAYAM — Govt Free Courses & ARPIT for Teachers', url: 'https://swayam.gov.in/', parserType: 'html_ai', category: 'teacher', sector: 'Teacher / Courses', enabled: true },
  { id: 'ugc-mmttp', name: 'UGC Malaviya Mission Teacher Training (MMTTP)', url: 'https://mmc.ugc.ac.in/', parserType: 'html_ai', category: 'teacher', sector: 'Teacher / Courses', enabled: true },
  { id: 'diksha', name: 'DIKSHA — PM e-Vidya School Teacher Portal', url: 'https://pmevidya.education.gov.in/diksha.html', parserType: 'html_ai', category: 'teacher', sector: 'Teacher / Courses', enabled: true },
  { id: 'aicte-atal', name: 'AICTE ATAL Academy (Faculty FDPs)', url: 'https://atalacademy.aicte-india.org/', parserType: 'html_ai', category: 'teacher', sector: 'Teacher / Courses', enabled: true },
  { id: 'aws-academy', name: 'AWS Academy — Free Educator Cloud Curriculum', url: 'https://aws.amazon.com/training/awsacademy/', parserType: 'html_ai', category: 'teacher', sector: 'Private / Big Tech', enabled: true },
  { id: 'google-edu', name: 'Google for Education — Teacher Training', url: 'https://edu.google.com/for-educators/training-and-certification/', parserType: 'html_ai', category: 'teacher', sector: 'Private / Big Tech', enabled: true },
  // Medical & NEET
  { id: 'mcc-neet', name: 'MCC NEET-UG & NEET-PG Medical Counselling', url: 'https://mcc.nic.in/', parserType: 'html_ai', category: 'medical', sector: 'Medical / NEET', enabled: true },
  { id: 'icmr-sts', name: 'ICMR Short-Term Studentship (MBBS/BDS)', url: 'https://www.icmr.gov.in/short-term-studentship-sts', parserType: 'html_ai', category: 'medical', sector: 'Medical / Research', enabled: true },
  { id: 'icmr-proposals', name: 'ICMR Call for Proposals & Medical Fellowships', url: 'https://www.icmr.gov.in/call-for-proposals', parserType: 'html_ai', category: 'medical', sector: 'Medical / Research', enabled: true },
  { id: 'aiims-delhi', name: 'AIIMS New Delhi Academic & Research Notices', url: 'https://www.aiims.edu/en/notices/academics.html', parserType: 'html_ai', category: 'medical', sector: 'Medical / Research', enabled: true },
  { id: 'pmjay', name: 'Ayushman Bharat PM-JAY (₹5L Health Cover)', url: 'https://pmjay.gov.in/', parserType: 'html_ai', category: 'medical', sector: 'Medical / Health', enabled: true },
  { id: 'janaushadhi', name: 'PM Bhartiya Janaushadhi Pariyojana', url: 'https://janaushadhi.gov.in/', parserType: 'html_ai', category: 'medical', sector: 'Medical / Health', enabled: true },
  { id: 'esanjeevani', name: 'eSanjeevani — Free Govt Telemedicine', url: 'https://esanjeevani.mohfw.gov.in/', parserType: 'html_ai', category: 'medical', sector: 'Medical / Health', enabled: true },
  // Senior Citizens
  { id: 'nsap', name: 'NSAP — Old Age, Widow & Disability Pensions', url: 'https://nsap.nic.in/', parserType: 'html_ai', category: 'senior_citizen', sector: 'Senior Citizens', enabled: true },
  { id: 'ayushman-70', name: 'Ayushman Vaya Vandana (70+ Free Health)', url: 'https://beneficiary.nha.gov.in/', parserType: 'html_ai', category: 'senior_citizen', sector: 'Senior Citizens', enabled: true },
  { id: 'indiapost-scss', name: 'India Post Senior Citizens Savings Scheme', url: 'https://www.indiapost.gov.in/Financial/Pages/Content/Post-Office-Saving-Schemes.aspx', parserType: 'html_ai', category: 'senior_citizen', sector: 'Senior Citizens', enabled: true },
  { id: 'alimco', name: 'ALIMCO — Rashtriya Vayoshri & ADIP Aids', url: 'https://www.alimco.in/', parserType: 'html_ai', category: 'senior_citizen', sector: 'Senior Citizens', enabled: true },
  // Hackathons & Engineering
  { id: 'sih', name: 'Smart India Hackathon (MoE & AICTE)', url: 'https://www.sih.gov.in/', parserType: 'html_ai', category: 'student', sector: 'Hackathons', enabled: true },
  { id: 'unstop-hack', name: 'Unstop — Live Hackathons & Challenges', url: 'https://unstop.com/hackathons', parserType: 'html_ai', category: 'student', sector: 'Hackathons', enabled: true },
  { id: 'devfolio-hack', name: 'Devfolio — Open Web3 & AI Hackathons', url: 'https://devfolio.co/hackathons', parserType: 'html_ai', category: 'student', sector: 'Hackathons', enabled: true },
  { id: 'hackerearth', name: 'HackerEarth — Coding & Hiring Hackathons', url: 'https://www.hackerearth.com/challenges/', parserType: 'html_ai', category: 'student', sector: 'Hackathons', enabled: true },
  { id: 'mlh', name: 'Major League Hacking (MLH) Global Schedule', url: 'https://mlh.io/seasons/2026/events', parserType: 'html_ai', category: 'student', sector: 'Hackathons', enabled: true },
  { id: 'meta-hackercup', name: 'Meta Hacker Cup — Algorithmic Competition', url: 'https://www.facebook.com/codingcompetitions/hacker-cup/', parserType: 'html_ai', category: 'student', sector: 'Hackathons', enabled: true },
  { id: 'iitb-intern', name: 'IIT Bombay IRCC Research Internships', url: 'https://www.ircc.iitb.ac.in/IRCC-Webpage/IITBInternship/', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'iitm-sfp', name: 'IIT Madras Summer Fellowship Programme', url: 'https://ssp.iitm.ac.in/summer-fellowship-registration', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'iitk-surge', name: 'IIT Kanpur SURGE Summer Research', url: 'https://surge.iitk.ac.in/', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'iitr-spark', name: 'IIT Roorkee SPARK Summer Internship', url: 'https://spark.iitr.ac.in/', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'nptel-intern', name: 'NPTEL IIT/IISc Summer & Winter Internships', url: 'https://nptel.ac.in/internship', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'nitrkl-intern', name: 'NIT Rourkela Summer Internship Programme', url: 'https://eapplication.nitrkl.ac.in/internship/', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'nitc-intern', name: 'NIT Calicut Summer Internship Portal', url: 'https://placement.nitc.ac.in/sip', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'isro-intern', name: 'ISRO Student Internships & Project Trainees', url: 'https://www.isro.gov.in/InternshipAndProjects.html', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'drdo-intern', name: 'DRDO Student Paid Internship & Training', url: 'https://www.drdo.gov.in/drdo/student-internships', parserType: 'html_ai', category: 'student', sector: 'IIT / NIT / Research', enabled: true },
  { id: 'aicte-intern', name: 'AICTE National Internship Portal', url: 'https://internship.aicte-india.org/', parserType: 'html_ai', category: 'student', sector: 'Public / Education', enabled: true },
  { id: 'meity-intern', name: 'Digital India Internship Portal (MeitY)', url: 'https://intern.meity.gov.in/', parserType: 'html_ai', category: 'student', sector: 'Public / Govt', enabled: true },
  { id: 'aws-educate', name: 'AWS Educate — Free Cloud Training & Labs', url: 'https://aws.amazon.com/education/awseducate/', parserType: 'html_ai', category: 'student', sector: 'Private / Big Tech', enabled: true },
  { id: 'google-gsoc', name: 'Google Summer of Code (GSoC)', url: 'https://summerofcode.withgoogle.com/', parserType: 'html_ai', category: 'student', sector: 'Private / Big Tech', enabled: true },
  { id: 'github-edu', name: 'GitHub Education Student Developer Pack', url: 'https://education.github.com/pack', parserType: 'html_ai', category: 'student', sector: 'Private / Big Tech', enabled: true },
  { id: 'ms-learn', name: 'Microsoft Learn Student Ambassadors', url: 'https://mvp.microsoft.com/studentambassadors', parserType: 'html_ai', category: 'student', sector: 'Private / Big Tech', enabled: true },
  { id: 'buddy4study', name: 'Buddy4Study — Private & Govt Scholarships', url: 'https://www.buddy4study.com/scholarships', parserType: 'html_ai', category: 'student', sector: 'Scholarships', enabled: true },
  // Jobs & Startups
  { id: 'internshala-live', name: 'Internshala Live Internships', url: 'https://internshala.com/internships/', parserType: 'internshala', category: 'job_seeker', sector: 'Private / Jobs', enabled: true },
  { id: 'pminternship', name: 'PM Internship Scheme (Top 500 Companies)', url: 'https://pminternship.mca.gov.in/', parserType: 'html_ai', category: 'job_seeker', sector: 'Public / Govt', enabled: true },
  { id: 'skillindia', name: 'Skill India Digital Hub (PMKVY)', url: 'https://www.skillindiadigital.gov.in/', parserType: 'html_ai', category: 'job_seeker', sector: 'Jobs & Skills', enabled: true },
  { id: 'ncs-portal', name: 'National Career Service (NCS) Job Portal', url: 'https://www.ncs.gov.in/', parserType: 'html_ai', category: 'job_seeker', sector: 'Jobs & Skills', enabled: true },
  { id: 'startupindia', name: 'Startup India Seed Fund Scheme', url: 'https://seedfund.startupindia.gov.in/', parserType: 'html_ai', category: 'working_professional', sector: 'Startups / MSME', enabled: true },
  { id: 'jansamarth', name: 'JanSamarth — Mudra, Education & Agri Loans', url: 'https://www.jansamarth.in/', parserType: 'html_ai', category: 'working_professional', sector: 'Startups / MSME', enabled: true },
  { id: 'pmegp', name: 'PMEGP — KVIC Business Subsidy Portal', url: 'https://www.kviconline.gov.in/pmegpeportal/', parserType: 'html_ai', category: 'working_professional', sector: 'Startups / MSME', enabled: true }
];

function getAllDefaultSources() {
  const combined = [...DEFAULT_SCRAPE_SOURCES];
  try {
    if (fs.existsSync(EXTRA_SOURCES_FILE)) {
      const extra = JSON.parse(fs.readFileSync(EXTRA_SOURCES_FILE, 'utf8'));
      if (Array.isArray(extra)) {
        const seenIds = new Set(combined.map(s => s.id));
        const seenUrls = new Set(combined.map(s => String(s.url || '').replace(/\/+$/, '').toLowerCase()));
        for (const item of extra) {
          const normUrl = String(item.url || '').replace(/\/+$/, '').toLowerCase();
          if (item.id && normUrl && !seenIds.has(item.id) && !seenUrls.has(normUrl)) {
            combined.push(item);
            seenIds.add(item.id);
            seenUrls.add(normUrl);
          }
        }
      }
    }
  } catch (e) {
    console.warn('Could not load extra-sources.json:', e.message);
  }
  return combined;
}

function loadScrapeSources() {
  const allDefaults = getAllDefaultSources();
  try {
    if (!fs.existsSync(SOURCES_FILE)) {
      fs.writeFileSync(SOURCES_FILE, JSON.stringify(allDefaults, null, 2), 'utf8');
      return [...allDefaults];
    }
    const parsed = JSON.parse(fs.readFileSync(SOURCES_FILE, 'utf8'));
    if (!Array.isArray(parsed)) return [...allDefaults];
    const ids = new Set(parsed.map(s => s.id));
    const urls = new Set(parsed.map(s => String(s.url || '').replace(/\/+$/, '').toLowerCase()));
    let changed = false;
    for (const def of allDefaults) {
      const normUrl = String(def.url || '').replace(/\/+$/, '').toLowerCase();
      if (!ids.has(def.id) && !urls.has(normUrl)) {
        parsed.push(def);
        ids.add(def.id);
        urls.add(normUrl);
        changed = true;
      }
    }
    if (changed) saveScrapeSources(parsed);
    return parsed;
  } catch {
    return [...allDefaults];
  }
}

function saveScrapeSources(sources) {
  fs.writeFileSync(SOURCES_FILE, JSON.stringify(sources, null, 2), 'utf8');
}
loadScrapeSources();

// ==========================================
// 7-TIER FREE AI FAILOVER ROUTER
// ==========================================
const AI_PROVIDERS = [
  { id: 'groq-primary', provider: 'Groq', type: 'openai-compat', baseUrl: 'https://api.groq.com/openai/v1/chat/completions', apiKeyEnv: 'GROQ_API_KEY', model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b', label: 'Groq · GPT-OSS 120B' },
  { id: 'gemini-primary', provider: 'Google Gemini', type: 'gemini', apiKeyEnv: 'GEMINI_API_KEY', model: process.env.GEMINI_MODEL || 'gemini-3.6-flash', label: 'Gemini · 3.6 Flash' },
  { id: 'groq-fast', provider: 'Groq', type: 'openai-compat', baseUrl: 'https://api.groq.com/openai/v1/chat/completions', apiKeyEnv: 'GROQ_API_KEY', model: process.env.GROQ_FAST_MODEL || 'openai/gpt-oss-20b', label: 'Groq · GPT-OSS 20B' },
  { id: 'gemini-lite', provider: 'Google Gemini', type: 'gemini', apiKeyEnv: 'GEMINI_API_KEY', model: process.env.GEMINI_LITE_MODEL || 'gemini-3.5-flash-lite', label: 'Gemini · 3.5 Flash Lite' },
  { id: 'cerebras-primary', provider: 'Cerebras', type: 'openai-compat', baseUrl: 'https://api.cerebras.ai/v1/chat/completions', apiKeyEnv: 'CEREBRAS_API_KEY', model: process.env.CEREBRAS_MODEL || 'gpt-oss-120b', label: 'Cerebras · GPT-OSS 120B' },
  { id: 'openrouter-free', provider: 'OpenRouter', type: 'openai-compat', baseUrl: 'https://openrouter.ai/api/v1/chat/completions', apiKeyEnv: 'OPENROUTER_API_KEY', model: process.env.OPENROUTER_MODEL || 'openrouter/free', label: 'OpenRouter · Free', extraHeaders: { 'HTTP-Referer': process.env.APP_URL || 'https://yojanasathi.ssingh7.workers.dev', 'X-Title': 'YojanaSathi' } },
  { id: 'mistral-free', provider: 'Mistral AI', type: 'openai-compat', baseUrl: 'https://api.mistral.ai/v1/chat/completions', apiKeyEnv: 'MISTRAL_API_KEY', model: process.env.MISTRAL_MODEL || 'mistral-small-latest', label: 'Mistral · Small' }
];

const providerState = {};
for (const p of AI_PROVIDERS) {
  providerState[p.id] = { cooldownUntil: 0, lastError: null, successCount: 0, errorCount: 0, lastUsedAt: null };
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
  st.cooldownUntil = Date.now() + (statusCode === 429 ? 120000 : statusCode >= 400 && statusCode < 500 ? 600000 : 30000);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 18000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, { ...options, signal: controller.signal }); }
  finally { clearTimeout(timer); }
}

async function callSingleProvider(p, systemPrompt, messages, options = {}) {
  const apiKey = process.env[p.apiKeyEnv];
  const temperature = options.temperature ?? 0.35;
  const maxTokens = options.maxTokens ?? 550;

  if (p.type === 'gemini') {
    if (!genAI) throw Object.assign(new Error('GEMINI_API_KEY not set'), { status: 401 });
    const model = genAI.getGenerativeModel({ model: p.model, systemInstruction: systemPrompt });
    const chat = model.startChat({
      history: messages.slice(0, -1).map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      generationConfig: { temperature, maxOutputTokens: maxTokens }
    });
    const result = await Promise.race([
      chat.sendMessage(messages[messages.length - 1]?.content || ''),
      new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('Gemini timeout'), { status: 504 })), 20000))
    ]);
    const text = result?.response?.text?.();
    if (!text) throw Object.assign(new Error('Empty Gemini response'), { status: 502 });
    return text.trim();
  }

  const resp = await fetchWithTimeout(p.baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, ...(p.extraHeaders || {}) },
    body: JSON.stringify({
      model: p.model,
      messages: [{ role: 'system', content: systemPrompt }, ...messages.map(m => ({ role: m.role === 'model' ? 'assistant' : m.role, content: m.content }))],
      temperature,
      max_tokens: maxTokens
    })
  }, 20000);

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw Object.assign(new Error(`${p.provider} HTTP ${resp.status}: ${errText.slice(0, 140)}`), { status: resp.status });
  }
  const content = (await resp.json())?.choices?.[0]?.message?.content;
  if (!content) throw Object.assign(new Error(`Empty ${p.provider} response`), { status: 502 });
  return content.trim();
}

async function callAIWithFallback(systemPrompt, messages, options = {}) {
  const now = Date.now();
  const configured = AI_PROVIDERS.filter(isProviderConfigured);
  const ready = configured.filter(p => providerState[p.id].cooldownUntil <= now);
  const candidates = ready.length > 0 ? ready : [...configured].sort((a, b) => providerState[a.id].cooldownUntil - providerState[b.id].cooldownUntil);

  let failures = 0;
  for (const p of candidates) {
    try {
      const text = await callSingleProvider(p, systemPrompt, messages, options);
      providerState[p.id].successCount += 1;
      providerState[p.id].lastUsedAt = new Date().toISOString();
      providerState[p.id].lastError = null;
      providerState[p.id].cooldownUntil = 0;
      return { text, provider: p.provider, model: p.model, label: p.label, fallbackUsed: failures > 0 };
    } catch (err) {
      setCooldown(p.id, err.status || (String(err.message).includes('429') ? 429 : 500), err.message);
      failures++;
    }
  }
  return { text: null, provider: 'Local Guide', model: 'rules', label: 'YojanaSathi Helper', fallbackUsed: true };
}

function safeParseJSON(rawText) {
  if (!rawText) return null;
  const cleaned = rawText.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(cleaned); } catch {
    const aStart = cleaned.indexOf('['), aEnd = cleaned.lastIndexOf(']');
    if (aStart !== -1 && aEnd > aStart) { try { return JSON.parse(cleaned.slice(aStart, aEnd + 1)); } catch { /* ignore */ } }
    return null;
  }
}

function stripHtmlToCleanText(html, baseUrl) {
  let text = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
  text = text.replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, label) => {
    const cleanLabel = label.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleanLabel) return '';
    try { return ` ${cleanLabel} (${new URL(href, baseUrl).href}) `; } catch { return ` ${cleanLabel} (${href}) `; }
  });
  return text.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim().slice(0, 12000);
}

async function extractAndInsertFromText({ rawUnstructuredText, sourceName, fallbackUrl, defaultCategory, autoApprove = false }) {
  const sys = 'You are a strict JSON extractor for YojanaSathi. Return ONLY a valid JSON array with no markdown.';
  const usr = `Extract real schemes, hackathons, internships, scholarships, courses/FDPs, or grants.
Schema:
{"title":"","description":"2 crisp sentences","category":"student|teacher|farmer|medical|senior_citizen|job_seeker|working_professional|other","subCategory":null,"eligibility":{"opportunityType":"hackathon|internship|scholarship|course_fdp|govt_scheme|loan_grant|job","domainTags":["farmer|engineering|medical_neet|medical|school|teacher|tech_teacher|senior_citizen|job_seeker|business|women|pwd"],"eligibleRoles":[],"state":"all","minAge":null,"maxAge":null,"requiredTags":[],"deadline":"Open All Year","perks":[],"requiredDocuments":[],"interactiveSummary":""},"link":"${fallbackUrl || 'https://www.myscheme.gov.in/'}"}
Default category: ${defaultCategory || 'other'}.
Text:\n${String(rawUnstructuredText).slice(0, 11000)}`;

  const aiRes = await callAIWithFallback(sys, [{ role: 'user', content: usr }], { temperature: 0.1, maxTokens: 2000 });
  const parsed = aiRes.text ? safeParseJSON(aiRes.text) : null;
  const entries = parsed ? (Array.isArray(parsed) ? parsed : [parsed]) : [];

  let processed = 0, skipped = 0;
  for (const entry of entries) {
    if (!entry?.title || !entry?.description) continue;
    const cleanTitle = String(entry.title).trim();
    const cleanLink = entry.link && entry.link !== '#' ? String(entry.link).trim() : (fallbackUrl || 'https://www.myscheme.gov.in/');
    const existing = await prisma.scheme.findFirst({ where: { OR: [{ title: cleanTitle }, ...(cleanLink !== fallbackUrl ? [{ link: cleanLink }] : [])] } });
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
  await prisma.ingestionLog.create({ data: { source: sourceName || 'web_ai_scraper', status: processed > 0 ? 'success' : 'warning', itemsCount: processed, details: `Extracted ${processed}, skipped ${skipped} via ${aiRes.label}.` } });
  return { processed, skipped, provider: aiRes.label };
}

async function generateEmbedding(text) {
  if (!genAI || Date.now() < embeddingCooldownUntil) return null;
  try {
    const res = await Promise.race([
      genAI.getGenerativeModel({ model: 'gemini-embedding-001' }).embedContent(text),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3500))
    ]);
    return res?.embedding?.values || null;
  } catch (err) {
    if (String(err.message).includes('429')) embeddingCooldownUntil = Date.now() + 180000;
    return null;
  }
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return (na === 0 || nb === 0) ? 0 : dot / (Math.sqrt(na) * Math.sqrt(nb));
}

// ==========================================
// 4-LAYER PRECISION PERSONA & INTENT SORTING ENGINE
// ==========================================
function detectIntentAndDomain(freeText, opportunityType, category, subTrack) {
  const q = String(freeText || '').toLowerCase();

  let intentType = opportunityType && opportunityType !== 'all' ? opportunityType : null;
  if (!intentType && q) {
    if (/\b(hackathon|hackathons|ideathon|buildathon|sih|devfolio|hacker cup)\b/.test(q)) intentType = 'hackathon';
    else if (/\b(internship|internships|intern|summer fellowship|apprentice|surge|spark)\b/.test(q)) intentType = 'internship';
    else if (/\b(scholarship|scholarships|fellowship|fellowships|छात्रवृत्ति)\b/.test(q)) intentType = 'scholarship';
    else if (/\b(nptel|swayam|course|courses|fdp|faculty development|training|certification)\b/.test(q)) intentType = 'course_fdp';
    else if (/\b(loan|loans|mudra|subsidy|seed fund|grant|credit|tractor|solar pump|ऋण|लोन)\b/.test(q)) intentType = 'loan_grant';
    else if (/\b(student perk|student perks|student discount|student plan|spotify|apple music|unidays|sheerid|jetbrains|figma|notion|canva|free software|छात्र छूट)\b/.test(q)) intentType = 'student_perk';
    else if (/\b(job|jobs|rozgar|employment|नौकरी)\b/.test(q)) intentType = 'job';
  }

  // Strict Persona / Sub-Track Detection
  let activeDomain = subTrack && subTrack !== 'all' ? subTrack : null;
  if (!activeDomain) {
    if (/\b(neet|mbbs|bds|aiims|icmr|medical college|medical student|doctor)\b/.test(q)) activeDomain = 'medical_neet';
    else if (/\b(engineer|engineering|btech|b\.tech|cse|coding|software|iit|nit|aws|github|gsoc|hackathon)\b/.test(q)) activeDomain = 'engineering';
    else if (/\b(tech teacher|engineering faculty|nptel|atal|aws academy)\b/.test(q) && (category === 'teacher' || /\b(teacher|faculty|professor)\b/.test(q))) activeDomain = 'tech_teacher';
    else if (/\b(farmer|kisan|crop|fasal|agri|tractor|mandi|किसान)\b/.test(q)) activeDomain = 'farmer';
    else if (/\b(teacher|faculty|professor|diksha|mmttp|शिक्षक)\b/.test(q)) activeDomain = 'teacher';
    else if (/\b(senior|old age|pension|70\+|60\+|बुजुर्ग|वरिष्ठ)\b/.test(q)) activeDomain = 'senior_citizen';
    else if (category && category !== 'all') {
      activeDomain = category === 'working_professional' ? 'business' : category === 'other' ? 'general' : category;
    }
  }

  return { intentType, activeDomain };
}

function scoreScheme(scheme, profile, intentType, activeDomain) {
  const { age = null, state = '', crossTags = [], freeText = '' } = profile || {};
  const numericAge = age !== '' && age !== null && age !== undefined && !isNaN(Number(age)) ? Number(age) : null;
  const userState = String(state || '').trim().toLowerCase();
  const tags = Array.isArray(crossTags) ? crossTags : [];
  const elig = scheme.eligibility || {};
  const dTags = scheme._domainTags || [];
  const eligibleRoles = Array.isArray(elig.eligibleRoles) ? elig.eligibleRoles : [];

  const reasons = [];
  if (elig.minAge != null && numericAge !== null && numericAge < Number(elig.minAge)) reasons.push(`Min age ${elig.minAge}`);
  if (elig.maxAge != null && numericAge !== null && numericAge > Number(elig.maxAge)) reasons.push(`Max age ${elig.maxAge}`);
  if (elig.state && userState && userState !== 'all india') {
    const sState = String(elig.state).trim().toLowerCase();
    if (sState !== 'all' && sState !== 'pan india' && sState !== userState) reasons.push(`Only for ${elig.state}`);
  }
  if (Array.isArray(elig.requiredTags) && elig.requiredTags.length > 0) {
    const missing = elig.requiredTags.filter(t => !tags.includes(t));
    if (missing.length > 0) reasons.push(`Requires ${missing.join(', ')}`);
  }

  // Strict Domain Match Check
  let domainExact = true;
  if (activeDomain && activeDomain !== 'all' && activeDomain !== 'general') {
    if (activeDomain === 'farmer') {
      domainExact = scheme.category === 'farmer' || dTags.includes('farmer');
    } else if (activeDomain === 'engineering') {
      domainExact = dTags.includes('engineering') && !dTags.includes('medical_neet') && scheme.category !== 'farmer';
    } else if (activeDomain === 'medical_neet') {
      domainExact = dTags.includes('medical_neet') || (scheme.category === 'medical' && /neet|mbbs|bds|icmr|aiims|medical|college|fellowship|scholarship/i.test(scheme._corpus));
    } else if (activeDomain === 'tech_teacher') {
      domainExact = dTags.includes('tech_teacher') || dTags.includes('teacher');
    } else if (activeDomain === 'teacher') {
      domainExact = scheme.category === 'teacher' || dTags.includes('teacher') || eligibleRoles.includes('teacher');
    } else if (activeDomain === 'school') {
      domainExact = dTags.includes('school') || scheme.subCategory === 'school';
    } else if (activeDomain === 'senior_citizen') {
      domainExact = scheme.category === 'senior_citizen' || dTags.includes('senior_citizen');
    } else if (activeDomain === 'business') {
      domainExact = scheme.category === 'working_professional' || dTags.includes('business');
    } else {
      domainExact = scheme.category === activeDomain || dTags.includes(activeDomain) || eligibleRoles.includes(activeDomain);
    }
  }

  let score = (scheme.similarityScore || 0) * 2.0;
  const matchReasons = [];

  if (activeDomain && domainExact) {
    score += activeDomain === 'tech_teacher' && dTags.includes('tech_teacher') ? 12.0 : 10.0;
    matchReasons.push(`For ${activeDomain.replace('_', ' ')}`);
  }
  if (intentType && scheme._oppType === intentType) {
    score += 6.0;
    matchReasons.push(intentType.replace('_', ' '));
  }

  // Keyword precision scoring
  let keywordHits = 0;
  const q = String(freeText || '').toLowerCase().trim();
  if (q) {
    const titleLower = scheme.title.toLowerCase();
    if (titleLower.includes(q)) {
      score += 8.0;
      keywordHits += 3;
      matchReasons.unshift(`Matches "${freeText.trim()}"`);
    } else if (scheme._corpus.includes(q)) {
      score += 4.5;
      keywordHits += 2;
    } else {
      const stop = new Set(['for', 'and', 'the', 'with', 'from', 'that', 'this', 'free', 'show', 'find', 'want', 'need', 'related', 'only', 'student', 'students']);
      const words = q.split(/\s+/).filter(w => w.length > 2 && !stop.has(w)).map(w => w.replace(/e?s$/, ''));
      for (const w of words) {
        if (titleLower.includes(w)) { score += 3.5; keywordHits += 2; }
        else if (scheme._corpus.includes(w)) { score += 1.5; keywordHits += 1; }
      }
    }
  }

  if (matchReasons.length === 0) matchReasons.push('Verified Portal');

  return {
    eligible: reasons.length === 0,
    domainExact,
    keywordHits,
    score: Number(score.toFixed(2)),
    matchReasons: matchReasons.slice(0, 2),
    disqualificationReasons: reasons
  };
}

// ==========================================
// PUBLIC & MATCHING ENDPOINTS
// ==========================================
const requireAdminAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
  try { req.admin = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET); next(); }
  catch { return res.status(401).json({ error: 'Token expired' }); }
};

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'YojanaSathi Core Engine', timestamp: new Date().toISOString() }));
app.get('/api/scraper/sources', (req, res) => res.json({ sources: loadScrapeSources().filter(s => s.enabled) }));

app.get('/api/ai/status', (req, res) => {
  const now = Date.now();
  const providers = AI_PROVIDERS.map(p => {
    const configured = isProviderConfigured(p);
    const st = providerState[p.id];
    const cooling = st.cooldownUntil > now;
    return { id: p.id, provider: p.provider, model: p.model, label: p.label, configured, status: !configured ? 'unconfigured' : cooling ? 'cooldown' : 'ready', cooldownRemainingSec: cooling ? Math.ceil((st.cooldownUntil - now) / 1000) : 0, successCount: st.successCount, errorCount: st.errorCount, lastError: st.lastError };
  });
  res.json({ activeProvidersCount: providers.filter(p => p.configured).length, readyProvidersCount: providers.filter(p => p.status === 'ready').length, providers });
});

app.get('/api/news-ticker', async (req, res) => {
  try {
    const active = await getApprovedSchemesCached();
    const isDated = s => s.eligibility?.deadline && !/rolling|open|n\/a|ongoing|varies/i.test(String(s.eligibility.deadline));
    const pickBalanced = (pool, maxTotal, maxPerCat) => {
      const counts = {};
      const out = [];
      for (const s of pool) {
        if (out.length >= maxTotal) break;
        const cat = s.category || 'other';
        if ((counts[cat] || 0) >= maxPerCat) continue;
        counts[cat] = (counts[cat] || 0) + 1;
        out.push(s);
      }
      return out;
    };

    const datedPool = active.filter(isDated);
    const dated = pickBalanced(datedPool, 16, 4).map(s => ({
      id: s.id, title: s.title, category: s.category, opportunityType: s._oppType || s.category,
      badge: 'DEADLINE', deadline: s.eligibility.deadline, description: s.description, link: s.link,
      text: `Last Date: ${s.title} (${s.eligibility.deadline})`
    }));

    const datedIds = new Set(dated.map(d => d.id));
    const openPool = active.filter(s => !datedIds.has(s.id) && s._oppType !== 'internship');
    const open = pickBalanced(openPool, 12, 3).map(s => ({
      id: s.id, title: s.title, category: s.category, opportunityType: s._oppType || s.category,
      badge: 'OPEN', deadline: s.eligibility?.deadline || 'Open', description: s.description, link: s.link,
      text: `Open: ${s.title}`
    }));

    const items = [...dated, ...open];
    res.json({ items, totalAlerts: items.length });
  } catch { res.status(500).json({ error: 'Failed to load alerts' }); }
});

app.post('/api/match', async (req, res) => {
  try {
    let { category, subTrack, age, state, crossTags, freeText, opportunityType, page = 1, limit = 30 } = req.body;
    let allSchemes = await getApprovedSchemesCached();
    crossTags = Array.isArray(crossTags) ? [...crossTags] : [];

    if (freeText && freeText.trim()) {
      const q = freeText.toLowerCase();
      if (/\b(woman|women|girl|mahila)\b/.test(q) && !crossTags.includes('woman')) crossTags.push('woman');
      if (/\b(disabled|disability|pwd|divyang)\b/.test(q) && !crossTags.includes('disability')) crossTags.push('disability');
      if (/\b(sc|st|obc|minority|ews)\b/.test(q) && !crossTags.includes('sc_st_obc_minority')) crossTags.push('sc_st_obc_minority');

      const emb = await generateEmbedding(freeText);
      if (emb) {
        allSchemes = allSchemes.map(s => ({ ...s, similarityScore: s.embedding?.length ? cosineSimilarity(emb, s.embedding) : 0 }));
      }
    }

    const { intentType, activeDomain } = detectIntentAndDomain(freeText, opportunityType, category, subTrack);
    const hasQuery = Boolean(freeText && freeText.trim().length > 0);
    const profile = { category, subTrack, age, state, crossTags, freeText };

    const scored = allSchemes.map(s => {
      const ev = scoreScheme(s, profile, intentType, activeDomain);
      const { embedding, _corpus, _oppType, _domainTags, ...clean } = s;
      return { ...clean, opportunityType: _oppType, domainTags: _domainTags, matchReasons: ev.matchReasons, matchScore: ev.score, _ev: ev };
    });

    const isForbiddenForPersona = (s, dom) => {
      const txt = `${s.title || ''} ${s.description || ''}`;
      if (dom === 'senior_citizen') {
        if (['internship', 'hackathon', 'scholarship', 'course_fdp', 'student_perk'].includes(s.opportunityType)) return true;
        if (/\b(internship|intern\b|hackathon|mbbs|neet|b\.tech|undergraduate|student|college|campus ambassador|icmr sts|fellowship|trainee)\b/i.test(txt)) return true;
      }
      if (dom === 'farmer') {
        if (['internship', 'hackathon', 'course_fdp', 'student_perk'].includes(s.opportunityType)) return true;
        if (/\b(internship|intern\b|hackathon|coding|software|campus ambassador|neet|mbbs)\b/i.test(txt)) return true;
      }
      if (dom === 'teacher' || dom === 'tech_teacher') {
        if (s.opportunityType === 'internship' || s.category === 'farmer') return true;
      }
      if (dom === 'medical_neet') {
        if (s.category === 'farmer') return true;
        if (s.opportunityType === 'internship' && !/\b(medical|health|clinical|hospital|pharma|bio|icmr|aiims|doctor|mbbs|care)\b/i.test(txt)) return true;
      }
      return false;
    };

    const eligible = scored.filter(s => s._ev.eligible && !isForbiddenForPersona(s, activeDomain));

    // BUCKET 1: STRICT EXACT MATCHES
    const exactMatches = eligible.filter(s => {
      if (intentType && s.opportunityType !== intentType) return false;
      if (activeDomain && activeDomain !== 'all' && activeDomain !== 'general' && !s._ev.domainExact) return false;
      if (hasQuery && !intentType && s._ev.keywordHits === 0 && s.matchScore < 11.0) return false;
      return true;
    }).sort((a, b) => b.matchScore - a.matchScore);

    const exactIds = new Set(exactMatches.map(s => s.id));

    // BUCKET 2: SMART SUGGESTIONS ("Related to Your Search & Also Eligible For You")
    const alsoEligible = eligible.filter(s => {
      if (exactIds.has(s.id)) return false;
      if (activeDomain === 'senior_citizen') return s.domainTags.includes('senior_citizen') || (s.domainTags.includes('medical') && s.opportunityType === 'govt_scheme');
      if (activeDomain === 'farmer') return s.domainTags.includes('farmer') || (s.domainTags.includes('medical') && s.opportunityType === 'govt_scheme') || s.category === 'other';
      if (activeDomain === 'medical_neet') return s.domainTags.includes('medical') || s.opportunityType === 'scholarship' || s.opportunityType === 'loan_grant';
      if (activeDomain === 'engineering') return s.domainTags.includes('engineering') || s.category === 'student' || s.category === 'job_seeker';
      if (activeDomain === 'teacher' || activeDomain === 'tech_teacher') return s.domainTags.includes('teacher') || s.opportunityType === 'course_fdp';
      return s._ev.domainExact || s.category === 'other' || (s.domainTags.includes('medical') && s.opportunityType === 'govt_scheme');
    }).sort((a, b) => b.matchScore - a.matchScore).slice(0, 10);

    const strip = ({ _ev, ...rest }) => rest;
    const pNum = Math.max(1, Number(page) || 1);
    const lNum = Math.min(60, Math.max(6, Number(limit) || 30));
    const pagedExact = exactMatches.slice((pNum - 1) * lNum, pNum * lNum);

    res.json({
      matches: pagedExact.map(strip),
      exactMatches: pagedExact.map(strip),
      totalExact: exactMatches.length,
      hasMore: pNum * lNum < exactMatches.length,
      alsoEligible: alsoEligible.map(strip),
      detectedIntent: intentType,
      detectedDomain: activeDomain,
      totalCatalogSize: allSchemes.length
    });
  } catch (error) {
    console.error('Match Error:', error);
    res.status(500).json({ error: 'Matching engine failed.' });
  }
});

app.post('/api/bot-chat', async (req, res) => {
  try {
    const { message, formData = {}, resultsContext = [], chatHistory = [], language = 'en' } = req.body;
    if (!message || !String(message).trim()) return res.status(400).json({ error: 'Empty message' });

    const allApproved = await getApprovedSchemesCached();
    const { intentType, activeDomain } = detectIntentAndDomain(message, null, formData.category, formData.subTrack);
    const scored = allApproved.map(s => ({ ...s, _ev: scoreScheme(s, { ...formData, freeText: message }, intentType, activeDomain) }));
    const top = scored.filter(s => s._ev.eligible).sort((a, b) => b._ev.score - a._ev.score).slice(0, 12);

    const compact = top.map(s => ({ title: s.title, benefit: s.eligibility?.perks?.[0] || s.description.slice(0, 100), deadline: s.eligibility?.deadline || 'Open', docs: (s.eligibility?.requiredDocuments || []).slice(0, 3), link: s.link }));
    const langRule = language === 'hi'
      ? 'Reply in very simple, warm everyday Hindi (like a helpful village friend). Keep it under 5 short lines.'
      : 'Reply in very simple, warm everyday English (like a helpful friend). Keep it under 5 short lines.';

    const sys = `You are YojanaSathi Helper. ${langRule}
User Role: ${formData.category || 'Citizen'} (${formData.subTrack || 'General'}) | Age: ${formData.age || 'N/A'} | State: ${formData.state || 'All India'}
Verified Schemes: ${JSON.stringify(compact)}
Rules: Recommend at most 2–3 exact schemes from the list above with benefit, documents, and official link. Never invent fake links.`;

    const hist = (chatHistory || []).slice(-6).map(m => ({ role: m.sender === 'user' ? 'user' : 'assistant', content: String(m.text || '') })).filter(m => m.content);
    const aiRes = await callAIWithFallback(sys, [...hist, { role: 'user', content: String(message).trim() }], { temperature: 0.35, maxTokens: 450 });

    const fallback = top.length > 0
      ? top.slice(0, 3).map((s, i) => `${i + 1}. ${s.title} — ${s.eligibility?.deadline || 'Open'} (${s.link})`).join('\n')
      : 'Tap any category on Home to see verified schemes for you.';

    res.json({ reply: aiRes.text || fallback, modelLabel: aiRes.label });
  } catch { res.status(500).json({ error: 'Chat failed' }); }
});

app.post('/api/feedback', async (req, res) => {
  try { await prisma.feedback.create({ data: req.body }); res.json({ success: true }); }
  catch { res.status(500).json({ error: 'Failed' }); }
});

const PUBLIC_FIELDS = { id: true, title: true, description: true, category: true, eligibility: true, link: true, createdAt: true };
app.get('/api/schemes', async (req, res) => {
  try { res.json(await prisma.scheme.findMany({ where: { status: 'approved' }, select: PUBLIC_FIELDS })); }
  catch { res.status(500).json({ error: 'Failed' }); }
});
app.get('/api/schemes/:id', async (req, res) => {
  try {
    const s = await prisma.scheme.findFirst({ where: { id: req.params.id, status: 'approved' }, select: PUBLIC_FIELDS });
    return s ? res.json(s) : res.status(404).json({ error: 'Not found' });
  } catch { res.status(500).json({ error: 'Failed' }); }
});

app.get('/api/stats', async (req, res) => {
  try {
    const [helpfulCount, totalSchemes, pendingSchemes] = await Promise.all([
      prisma.feedback.count({ where: { rating: 'helpful' } }),
      prisma.scheme.count({ where: { status: 'approved' } }),
      prisma.scheme.count({ where: { status: 'pending' } })
    ]);
    res.json({ helpfulCount, totalSchemes, pendingSchemes, trackedSources: loadScrapeSources().filter(s => s.enabled).length });
  } catch { res.status(500).json({ error: 'Failed' }); }
});


app.post('/api/verify-links', async (req, res) => {
  const key = process.env.INGEST_KEY;
  if (!key || req.get('x-ingest-key') !== key) return res.status(401).json({ error: 'Unauthorized' });
  const { updates } = req.body || {};
  if (!Array.isArray(updates) || updates.length === 0) return res.status(400).json({ error: 'updates array required' });

  let verified = 0, expired = 0, transient = 0;
  try {
    const ids = updates.map(u => u.id).filter(Boolean);
    const existing = await prisma.scheme.findMany({ where: { id: { in: ids } }, select: { id: true, status: true, eligibility: true } });
    const byId = new Map(existing.map(s => [s.id, s]));

    for (const u of updates) {
      const row = byId.get(u.id);
      if (!row) continue;
      const elig = (row.eligibility && typeof row.eligibility === 'object') ? { ...row.eligibility } : {};
      const nowIso = u.verifiedAt || new Date().toISOString();

      if (u.expireReason) {
        elig.lastVerifiedAt = nowIso;
        elig.linkStatus = u.linkStatus || 'expired';
        if (u.httpCode) elig.linkStatusCode = u.httpCode;
        elig.expireReason = u.expireReason;
        elig.expiredAt = nowIso;
        await prisma.scheme.update({ where: { id: row.id }, data: { status: 'expired', eligibility: elig } });
        expired++;
      } else if (u.linkStatus === 'ok') {
        elig.lastVerifiedAt = nowIso;
        elig.linkStatus = 'ok';
        if (u.httpCode) elig.linkStatusCode = u.httpCode;
        elig.failedChecks = 0;
        delete elig.expireReason;
        await prisma.scheme.update({ where: { id: row.id }, data: { eligibility: elig } });
        verified++;
      } else {
        const fails = (Number(elig.failedChecks) || 0) + 1;
        elig.failedChecks = fails;
        elig.linkStatus = u.linkStatus || 'transient';
        if (u.httpCode) elig.linkStatusCode = u.httpCode;
        const shouldExpire = fails >= 3;
        if (shouldExpire) {
          elig.expireReason = `Unreachable across ${fails} consecutive checks`;
          elig.expiredAt = nowIso;
        }
        await prisma.scheme.update({
          where: { id: row.id },
          data: { status: shouldExpire ? 'expired' : row.status, eligibility: elig }
        });
        if (shouldExpire) expired++; else transient++;
      }
    }

    invalidateSchemesCache();
    await prisma.ingestionLog.create({
      data: {
        source: 'link-deadline-checker',
        status: 'success',
        itemsCount: verified + expired,
        details: `Verified live: ${verified}, Auto-expired: ${expired}, Transient retry: ${transient}`
      }
    }).catch(() => {});

    res.json({ ok: true, verified, expired, transient });
  } catch (err) {
    res.status(500).json({ error: 'Verification update failed', detail: err.message });
  }
});

app.post('/api/ingest', async (req, res) => {
  const key = process.env.INGEST_KEY;
  if (!key || req.get('x-ingest-key') !== key) return res.status(401).json({ error: 'Unauthorized' });
  const { source, rawEntries, rawUnstructuredText, sourceUrl, defaultCategory, autoApprove = false } = req.body;
  let processed = 0, skipped = 0;
  try {
    if (Array.isArray(rawEntries)) {
      for (const entry of rawEntries) {
        if (!entry?.title || !entry?.description || !entry?.category) continue;
        const cleanTitle = String(entry.title).trim();
        const cleanLink = entry.link && entry.link !== '#' ? String(entry.link).trim() : null;
        const existing = await prisma.scheme.findFirst({ where: { OR: [{ title: cleanTitle }, ...(cleanLink ? [{ link: cleanLink }] : [])] } });
        if (existing) { skipped++; continue; }
        await prisma.scheme.create({
          data: { title: cleanTitle, description: String(entry.description).trim(), category: String(entry.category).trim(), subCategory: entry.subCategory || null, eligibility: entry.eligibility || {}, link: cleanLink || 'https://www.myscheme.gov.in/', source: entry.source || source || 'scraper', status: autoApprove ? 'approved' : 'pending' }
        });
        processed++;
      }
      invalidateSchemesCache();
      await prisma.ingestionLog.create({ data: { source: source || 'scraper', status: processed > 0 ? 'success' : 'warning', itemsCount: processed, details: `Inserted ${processed}, skipped ${skipped}.` } });
    }
    if (rawUnstructuredText && String(rawUnstructuredText).trim()) {
      const r = await extractAndInsertFromText({ rawUnstructuredText, sourceName: source, fallbackUrl: sourceUrl, defaultCategory, autoApprove });
      processed += r.processed; skipped += r.skipped;
    }
    res.json({ success: true, processed, skipped });
  } catch { res.status(500).json({ error: 'Ingest failed' }); }
});

// ==========================================
// ADMIN ENDPOINTS
// ==========================================
app.post('/api/admin/login', async (req, res) => {
  try {
    const admin = await prisma.adminUser.findUnique({ where: { username: req.body.username } });
    if (!admin || !(await bcrypt.compare(req.body.password, admin.passwordHash))) return res.status(401).json({ error: 'Invalid credentials' });
    res.json({ token: jwt.sign({ id: admin.id, username: admin.username }, process.env.JWT_SECRET, { expiresIn: '12h' }) });
  } catch { res.status(500).json({ error: 'Login failed' }); }
});

app.get('/api/admin/sources', requireAdminAuth, (req, res) => res.json(loadScrapeSources()));
app.post('/api/admin/sources', requireAdminAuth, (req, res) => {
  const { name, url, parserType = 'html_ai', category = 'other', sector = 'Custom' } = req.body;
  if (!name || !url || !/^https?:\/\//i.test(url)) return res.status(400).json({ error: 'Valid name and URL required.' });
  const sources = loadScrapeSources();
  const s = { id: 'src_' + Date.now().toString(36), name: name.trim(), url: url.trim(), parserType, category, sector, enabled: true, lastScrapedAt: null, lastCount: 0 };
  sources.unshift(s); saveScrapeSources(sources);
  res.json({ success: true, source: s });
});
app.patch('/api/admin/sources/:id', requireAdminAuth, (req, res) => {
  const sources = loadScrapeSources();
  const idx = sources.findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  sources[idx] = { ...sources[idx], ...req.body, id: sources[idx].id };
  saveScrapeSources(sources);
  res.json({ success: true, source: sources[idx] });
});
app.delete('/api/admin/sources/:id', requireAdminAuth, (req, res) => {
  saveScrapeSources(loadScrapeSources().filter(s => s.id !== req.params.id));
  res.json({ success: true });
});
app.post('/api/admin/scrape-url-now', requireAdminAuth, async (req, res) => {
  try {
    const sources = loadScrapeSources();
    const idx = req.body.sourceId ? sources.findIndex(s => s.id === req.body.sourceId) : -1;
    const t = idx !== -1 ? sources[idx] : null;
    const url = t ? t.url : req.body.url;
    if (!url || !/^https?:\/\//i.test(url)) return res.status(400).json({ error: 'Valid URL required' });
    const resp = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0 Chrome/131.0.0.0' } }, 18000);
    if (!resp.ok) return res.status(502).json({ error: `HTTP ${resp.status}` });
    const clean = stripHtmlToCleanText(await resp.text(), url);
    if (clean.length < 60) return res.status(422).json({ error: 'Page requires JavaScript rendering.' });
    const result = await extractAndInsertFromText({ rawUnstructuredText: clean, sourceName: t ? t.id : 'admin_scrape', fallbackUrl: url, defaultCategory: t ? t.category : 'other', autoApprove: Boolean(req.body.autoApprove) });
    if (idx !== -1) { sources[idx].lastScrapedAt = new Date().toISOString(); sources[idx].lastCount = result.processed; saveScrapeSources(sources); }
    res.json({ success: true, sourceName: t ? t.name : url, ...result });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/admin/pending-schemes', requireAdminAuth, async (req, res) => res.json(await prisma.scheme.findMany({ where: { status: 'pending' }, orderBy: { id: 'desc' } })));
app.get('/api/admin/live-schemes', requireAdminAuth, async (req, res) => res.json(await prisma.scheme.findMany({ where: { status: 'approved' }, orderBy: { id: 'desc' } })));
app.get('/api/admin/expired-schemes', requireAdminAuth, async (req, res) => res.json(await prisma.scheme.findMany({ where: { status: 'expired' }, orderBy: { id: 'desc' } })));
app.post('/api/admin/approve-scheme', requireAdminAuth, async (req, res) => {
  try {
    const { schemeId, approve, edits } = req.body;
    if (!approve) { await prisma.feedback.deleteMany({ where: { schemeId } }); await prisma.scheme.delete({ where: { id: schemeId } }); invalidateSchemesCache(); return res.json({ success: true }); }
    const updated = await prisma.scheme.update({ where: { id: schemeId }, data: { ...(edits || {}), status: 'approved' } });
    invalidateSchemesCache();
    res.json({ success: true, scheme: updated });
  } catch { res.status(500).json({ error: 'Update failed' }); }
});
app.post('/api/admin/approve-bulk', requireAdminAuth, async (req, res) => {
  try {
    const { approve = true } = req.body;
    if (!approve) {
      const ids = (await prisma.scheme.findMany({ where: { status: 'pending' }, select: { id: true } })).map(x => x.id);
      await prisma.feedback.deleteMany({ where: { schemeId: { in: ids } } });
      const d = await prisma.scheme.deleteMany({ where: { id: { in: ids } } });
      invalidateSchemesCache();
      return res.json({ success: true, count: d.count });
    }
    const u = await prisma.scheme.updateMany({ where: { status: 'pending' }, data: { status: 'approved' } });
    invalidateSchemesCache();
    res.json({ success: true, count: u.count });
  } catch { res.status(500).json({ error: 'Bulk failed' }); }
});
app.delete('/api/admin/scheme/:id', requireAdminAuth, async (req, res) => {
  await prisma.feedback.deleteMany({ where: { schemeId: req.params.id } });
  await prisma.scheme.delete({ where: { id: req.params.id } });
  invalidateSchemesCache();
  res.json({ success: true });
});
app.delete('/api/admin/nuke-database', requireAdminAuth, async (req, res) => {
  await prisma.feedback.deleteMany({}); await prisma.scheme.deleteMany({}); await prisma.ingestionLog.deleteMany({});
  invalidateSchemesCache();
  res.json({ success: true });
});
app.get('/api/admin/feedback-summary', requireAdminAuth, async (req, res) => {
  const [total, helpful, notHelpful] = await Promise.all([prisma.feedback.count(), prisma.feedback.count({ where: { rating: 'helpful' } }), prisma.feedback.count({ where: { rating: 'not_helpful' } })]);
  res.json({ total, helpful, notHelpful });
});
app.get('/api/admin/ingestion-logs', requireAdminAuth, async (req, res) => res.json(await prisma.ingestionLog.findMany({ orderBy: { scannedAt: 'desc' }, take: 30 })));
app.post('/api/admin/manual-scheme', requireAdminAuth, async (req, res) => {
  const { title, description, category, subCategory, eligibility, link, source } = req.body;
  const emb = await generateEmbedding(`${title}: ${description}`);
  const s = await prisma.scheme.create({ data: { title, description, category, subCategory: subCategory || null, eligibility: eligibility || {}, ...(emb ? { embedding: emb } : {}), link: link || 'https://www.myscheme.gov.in/', source: source || 'manual', status: 'approved' } });
  invalidateSchemesCache();
  res.json({ success: true, scheme: s });
});

async function ensureAdminUser() {
  try {
    const existing = await prisma.adminUser.findUnique({ where: { username: 'admin' } });
    if (!existing) await prisma.adminUser.create({ data: { username: 'admin', passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10) } });
    else if (!(await bcrypt.compare(process.env.ADMIN_PASSWORD, existing.passwordHash))) {
      await prisma.adminUser.update({ where: { username: 'admin' }, data: { passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10) } });
    }
  } catch { /* ignore */ }
}

const PORT = process.env.PORT || 5000;
app.listen(PORT, async () => {
  console.log(`🚀 YojanaSathi Core Engine running on port ${PORT}`);
  try { await prisma.$queryRaw`SELECT 1`; await ensureAdminUser(); } catch (e) { console.error('DB check:', e.message); }
});
