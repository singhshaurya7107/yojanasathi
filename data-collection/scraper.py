"""
YojanaSathi Mark VI — Scaled Multi-Source Web Scraper & 65+ Verified Catalog
===========================================================================
1. Automatically syncs with Admin Portal's 65+ Website Registry (`GET /api/scraper/sources`).
2. Dedicated parsers for Internshala (multi-page), PIB India RSS, Unstop/Devfolio-style feeds,
   plus Universal AI HTML Extractor for any Admin-added public or private webpage.
3. Expanded Verified Master Ecosystem Catalog (62+ verified entries) with:
   - Explicit `opportunityType` (hackathon, internship, scholarship, course_fdp, govt_scheme, loan_grant, job)
   - Multi-role `eligibleRoles` (e.g., NPTEL courses & FDPs accessible to BOTH Teachers and Students!)
   - Complete coverage across Hackathons, Courses/FDPs, Teachers, Medical/AIIMS/ICMR, Farmers,
     Senior Citizens, Job Seekers, Startups, and Women/PwD.

Usage:
  python scraper.py                       # Sync Admin sources + Seed catalog + Live scrape
  python scraper.py --mode seed           # Push 62+ verified catalog only
  python scraper.py --mode live           # Run live scrapers for enabled Admin URLs
  python scraper.py --auto-approve        # Publish directly to Live
"""

import os
import csv
import json
import datetime
from pathlib import Path
import argparse
import random
import re
import time
import xml.etree.ElementTree as ET
from typing import Any, Dict, List
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

DEFAULT_API_BASE = "http://localhost:5000"

USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
]

SCHEME_KEYWORDS = re.compile(
    r"\b(yojana|scheme|scholarship|fellowship|internship|hackathon|kisan|pension|startup|mudra|subsidy|grant|skill|portal|mission|abhiyan|rozgar|teacher|faculty|medical|icmr|aiims|iit|nit|aws|google|meta|nptel|swayam)\b",
    re.IGNORECASE,
)


def build_session() -> requests.Session:
    session = requests.Session()
    session.headers.update(
        {
            "User-Agent": random.choice(USER_AGENTS),
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-IN,en;q=0.9,hi;q=0.8",
        }
    )
    return session


def fetch_admin_sources(session: requests.Session, api_base: str) -> List[Dict[str, Any]]:
    url = f"{api_base.rstrip('/')}/api/scraper/sources"
    try:
        resp = session.get(url, timeout=10)
        if resp.status_code == 200:
            sources = resp.json().get("sources", [])
            print(f"🔄 Synced {len(sources)} enabled website(s) from Admin Registry.")
            return sources
    except requests.RequestException as exc:
        print(f"⚠️ Could not reach {url} ({exc}); using built-in fallback.")
    return [
        {"id": "internshala-live", "name": "Internshala Live", "url": "https://internshala.com/internships/", "parserType": "internshala", "category": "job_seeker"},
        {"id": "pib-rss", "name": "PIB India RSS", "url": "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3", "parserType": "rss", "category": "other"},
        {"id": "nptel-courses", "name": "NPTEL Courses", "url": "https://nptel.ac.in/courses", "parserType": "html_ai", "category": "teacher"},
        {"id": "unstop-hack", "name": "Unstop Hackathons", "url": "https://unstop.com/hackathons", "parserType": "html_ai", "category": "student"},
    ]


def scrape_internshala(session: requests.Session, max_pages: int = 4) -> List[Dict[str, Any]]:
    print(f"🌍 [Internshala] Scraping {max_pages} page(s)...")
    results: List[Dict[str, Any]] = []
    seen_links = set()

    for page in range(1, max_pages + 1):
        url = f"https://internshala.com/internships/page-{page}/"
        try:
            resp = session.get(url, timeout=15)
            if resp.status_code != 200:
                break
            soup = BeautifulSoup(resp.text, "html.parser")
            cards = soup.find_all("div", class_="individual_internship")
            if not cards:
                break

            page_count = 0
            for card in cards:
                title_el = card.find("a", class_="job-title-href") or card.find("h3", class_="job-internship-name")
                comp_el = card.find("p", class_="company-name") or card.find("div", class_="company_name")
                if not title_el:
                    continue

                raw_title = title_el.get_text(" ", strip=True)
                company = comp_el.get_text(" ", strip=True) if comp_el else "Verified Organization"
                href = title_el.get("href") if title_el.name == "a" else (title_el.find("a").get("href") if title_el.find("a") else "")
                full_link = urljoin("https://internshala.com", href) if href else "https://internshala.com/internships/"
                if full_link in seen_links:
                    continue
                seen_links.add(full_link)

                stipend_el = card.find("span", class_="stipend")
                stipend = stipend_el.get_text(" ", strip=True) if stipend_el else "Stipend Provided"
                loc_el = card.find("div", class_="locations") or card.find("a", class_="location_link")
                location = loc_el.get_text(" ", strip=True) if loc_el else "Remote / Pan India"

                is_job_seeker = any(k in raw_title.lower() for k in ["fresher", "trainee", "associate", "full-time"])
                results.append(
                    {
                        "title": f"{raw_title} Internship at {company}",
                        "description": f"Live internship at {company} ({location}). Stipend: {stipend}.",
                        "category": "job_seeker" if is_job_seeker else "student",
                        "subCategory": "fresher" if is_job_seeker else "undergraduate",
                        "eligibility": {
                            "opportunityType": "internship",
                            "eligibleRoles": ["student", "job_seeker"],
                            "state": "all",
                            "minAge": 17,
                            "maxAge": 28,
                            "requiredTags": [],
                            "deadline": "Rolling / Apply Soon",
                            "perks": [f"Stipend: {stipend}", f"Location: {location}"],
                            "requiredDocuments": ["Resume / CV", "College ID or Marksheet"],
                            "interactiveSummary": f"{company} is offering a {raw_title} internship in {location} with {stipend}.",
                        },
                        "link": full_link,
                        "source": "internshala_live",
                    }
                )
                page_count += 1

            print(f"   ✅ Page {page}: {page_count} listings.")
            if page < max_pages:
                time.sleep(random.uniform(1.0, 2.0))
        except requests.RequestException:
            break
    return results


def classify_text_category(text: str, default_cat: str = "other") -> str:
    t = text.lower()
    if any(k in t for k in ["kisan", "farmer", "agri", "crop", "fasal", "mandi"]):
        return "farmer"
    if any(k in t for k in ["teacher", "faculty", "educator", "diksha", "malaviya", "nishtha", "fdp"]):
        return "teacher"
    if any(k in t for k in ["medical", "mbbs", "aiims", "icmr", "health", "ayushman", "hospital", "doctor"]):
        return "medical"
    if any(k in t for k in ["senior citizen", "pension", "vaya vandana", "old age", "elderly"]):
        return "senior_citizen"
    if any(k in t for k in ["scholarship", "student", "hackathon", "iit", "nit", "university", "school", "aicte"]):
        return "student"
    if any(k in t for k in ["startup", "msme", "mudra", "entrepreneur", "business"]):
        return "working_professional"
    if any(k in t for k in ["job", "rozgar", "internship", "apprentice", "skill", "employment"]):
        return "job_seeker"
    return default_cat


def scrape_rss_feed(session: requests.Session, src: Dict[str, Any], limit: int = 12) -> List[Dict[str, Any]]:
    print(f"📰 [RSS] Reading {src['name']}...")
    results: List[Dict[str, Any]] = []
    try:
        resp = session.get(src["url"], timeout=12)
        if resp.status_code != 200:
            return results
        root = ET.fromstring(resp.content)
        for item in root.findall(".//item"):
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or src["url"]).strip()
            desc = BeautifulSoup((item.findtext("description") or "").strip(), "html.parser").get_text(" ", strip=True)
            combined = f"{title} {desc}"
            if not title or not SCHEME_KEYWORDS.search(combined):
                continue
            results.append(
                {
                    "title": title[:160],
                    "description": desc[:280] if desc else f"Official update from {src['name']}: {title}.",
                    "category": classify_text_category(combined, src.get("category", "other")),
                    "subCategory": None,
                    "eligibility": {
                        "opportunityType": "govt_scheme",
                        "state": "all",
                        "requiredTags": ["woman"] if re.search(r"\b(women|mahila|girl|beti)\b", combined, re.I) else [],
                        "deadline": "Open / Check Notice",
                        "perks": [f"Verified from {src['name']}"],
                        "requiredDocuments": ["Aadhaar Card", "Check official website notice"],
                        "interactiveSummary": f"New announcement: {title}.",
                    },
                    "link": link,
                    "source": src["id"],
                }
            )
            if len(results) >= limit:
                break
        print(f"   ✅ Extracted {len(results)} items.")
    except Exception:
        pass
    return results


def scrape_html_page_via_ai(session: requests.Session, ingest_url: str, src: Dict[str, Any], auto_approve: bool = False) -> None:
    print(f"🤖 [Universal AI Scrape] {src['name']} -> {src['url']}")
    try:
        resp = session.get(src["url"], timeout=15)
        if resp.status_code != 200:
            print(f"   ⚠️ HTTP {resp.status_code}; skipping.")
            return
        soup = BeautifulSoup(resp.text, "html.parser")
        for tag in soup(["script", "style", "noscript", "svg", "footer", "nav"]):
            tag.decompose()
        lines = []
        for a in soup.find_all("a", href=True):
            txt = a.get_text(" ", strip=True)
            if len(txt) >= 6:
                lines.append(f"{txt} ({urljoin(src['url'], a['href'])})")
        body_text = soup.get_text(" ", strip=True)
        if len(body_text) < 80:
            return
        combined = f"PAGE TITLE: {src['name']}\nURL: {src['url']}\nTEXT: {body_text[:7000]}\nLINKS:\n" + "\n".join(lines[:60])
        push = session.post(
            ingest_url, headers={"x-ingest-key": os.environ.get("INGEST_KEY", "")},
            json={
                "source": src["id"],
                "sourceUrl": src["url"],
                "defaultCategory": src.get("category", "other"),
                "rawUnstructuredText": combined[:11500],
                "autoApprove": False,  # AI-extracted entries always wait in Admin pending for review
            },
            timeout=45,
        )
        if push.status_code == 200:
            d = push.json()
            print(f"   ✅ AI extracted +{d.get('processed', 0)} new ({d.get('skipped', 0)} duplicates).")
    except Exception as exc:
        print(f"   ⚠️ Skipped ({exc.__class__.__name__})")


# ==========================================
# VERIFIED 62-ITEM MASTER ECOSYSTEM CATALOG
# Every item has explicit `opportunityType` + multi-role `eligibleRoles`!
# ==========================================
def get_master_ecosystem_catalog() -> List[Dict[str, Any]]:
    return [
        # --- HACKATHONS (STRICT `opportunityType`: "hackathon") ---
        {
            "title": "Smart India Hackathon (SIH)",
            "description": "India's largest national hackathon by MoE & AICTE where student teams solve real ministry and industry problem statements for ₹1,00,000 prizes.",
            "category": "student",
            "subCategory": "hackathon",
            "eligibility": {
                "opportunityType": "hackathon",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 17,
                "maxAge": 28,
                "requiredTags": [],
                "teamRequirements": "Team of 6 Students (Min. 1 Girl)",
                "deadline": "Annual (August - September)",
                "perks": ["₹1,00,000 Cash Prize per Problem Statement", "Ministry Mentorship & Placement Boost"],
                "requiredDocuments": ["College ID Card", "SPOC Nomination Letter", "Idea PPT"],
                "interactiveSummary": "Smart India Hackathon lets a 6-member student team solve real government problems for a 1 lakh rupee cash prize.",
            },
            "link": "https://www.sih.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Unstop Live Hackathons & Case Challenges",
            "description": "India's premier hub for corporate, campus, and national hackathons hosted by Flipkart, Walmart, Amazon, Tata, and top colleges.",
            "category": "student",
            "subCategory": "hackathon",
            "eligibility": {
                "opportunityType": "hackathon",
                "eligibleRoles": ["student", "job_seeker", "working_professional"],
                "state": "all",
                "minAge": 16,
                "maxAge": 35,
                "requiredTags": [],
                "deadline": "Open Weekly (Rolling)",
                "perks": ["Cash Prizes ₹50k–₹10L+", "Pre-Placement Interviews (PPIs) with Top Companies"],
                "requiredDocuments": ["Unstop Profile", "College / Work ID"],
                "interactiveSummary": "Unstop hosts live corporate hackathons from Amazon, Flipkart, and Tata with cash prizes and direct job interview offers.",
            },
            "link": "https://unstop.com/hackathons",
            "source": "unstop_official",
        },
        {
            "title": "Devfolio — Open AI, Software & Web3 Hackathons",
            "description": "Verified hackathon platform featuring ETHIndia, national AI buildathons, and university hackathons across India with free travel grants and bounties.",
            "category": "student",
            "subCategory": "hackathon",
            "eligibility": {
                "opportunityType": "hackathon",
                "eligibleRoles": ["student", "job_seeker", "working_professional"],
                "state": "all",
                "minAge": 16,
                "maxAge": 40,
                "requiredTags": [],
                "deadline": "Open All Year (Weekly Events)",
                "perks": ["Zero Registration Fee", "Cash Bounties & Sponsor Grants", "Free Food, Swag & Travel Support"],
                "requiredDocuments": ["GitHub / Portfolio Link", "Devfolio Account"],
                "interactiveSummary": "Devfolio lists free national AI and software hackathons across India with sponsor bounties and travel grants.",
            },
            "link": "https://devfolio.co/hackathons",
            "source": "devfolio_official",
        },
        {
            "title": "HackerEarth Coding & Hiring Hackathons",
            "description": "Online AI, Data Science, and full-stack hackathons where top performers win cash prizes and fast-track hiring interviews at global tech companies.",
            "category": "student",
            "subCategory": "hackathon",
            "eligibility": {
                "opportunityType": "hackathon",
                "eligibleRoles": ["student", "job_seeker", "working_professional"],
                "state": "all",
                "minAge": 18,
                "maxAge": 45,
                "requiredTags": [],
                "deadline": "Open Weekly",
                "perks": ["Global Cash Prizes", "Direct Tech Hiring Challenges"],
                "requiredDocuments": ["Resume", "HackerEarth Account"],
                "interactiveSummary": "HackerEarth runs online AI and coding hackathons with cash awards and direct tech hiring opportunities.",
            },
            "link": "https://www.hackerearth.com/challenges/",
            "source": "hackerearth_official",
        },
        {
            "title": "Major League Hacking (MLH) — Student Hackathons",
            "description": "Official global league of student-run weekend hackathons (online and in-person across India) offering free cloud credits, hardware kits, and mentorship.",
            "category": "student",
            "subCategory": "hackathon",
            "eligibility": {
                "opportunityType": "hackathon",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 14,
                "maxAge": 28,
                "requiredTags": [],
                "deadline": "Open All Season",
                "perks": ["Free Cloud & Domain Credits", "Hardware Lending & Weekend Prizes"],
                "requiredDocuments": ["Student Email / College ID"],
                "interactiveSummary": "Major League Hacking hosts free weekend student hackathons online and across Indian campuses with cloud credits and prizes.",
            },
            "link": "https://mlh.io/seasons/2026/events",
            "source": "mlh_official",
        },
        {
            "title": "Meta Hacker Cup — Global Algorithmic Hackathon",
            "description": "Meta's annual worldwide coding competition open to students and professionals with a $20,000 grand prize and Meta recruiter visibility.",
            "category": "student",
            "subCategory": "hackathon",
            "eligibility": {
                "opportunityType": "hackathon",
                "eligibleRoles": ["student", "working_professional", "job_seeker"],
                "state": "all",
                "minAge": 16,
                "maxAge": 65,
                "requiredTags": [],
                "deadline": "Annual (September - October)",
                "perks": ["$20,000 Top Cash Prize", "Official T-Shirt for Top 2,000 Coders"],
                "requiredDocuments": ["Free Online Registration"],
                "interactiveSummary": "Meta Hacker Cup is a free global coding competition by Meta with a 20,000 dollar top prize.",
            },
            "link": "https://www.facebook.com/codingcompetitions/hacker-cup/",
            "source": "meta_official",
        },

        # --- TEACHERS, FACULTY & ONLINE COURSES / FDPs (MULTI-ROLE `teacher` + `student`) ---
        {
            "title": "NPTEL Online Courses & AICTE-Approved Faculty Development Programmes (FDPs)",
            "description": "Free online courses from IITs & IISc across Engineering, Science, AI, and Management. Teachers get official AICTE-approved FDP certificates for CAS promotions; students earn credit transfers.",
            "category": "teacher",
            "subCategory": "course_fdp",
            "eligibility": {
                "opportunityType": "course_fdp",
                "eligibleRoles": ["teacher", "student", "working_professional", "job_seeker"],
                "state": "all",
                "minAge": 16,
                "maxAge": 70,
                "requiredTags": [],
                "deadline": "Bi-Annual (Jan & July Semesters)",
                "perks": ["100% Free Course Videos & Notes from IIT/IISc", "AICTE-Approved FDP Certificate for Teachers", "Optional Exam Fee Waiver for SC/ST/PwD"],
                "requiredDocuments": ["Email ID", "Faculty / Student ID (for exam registration)"],
                "interactiveSummary": "NPTEL offers free IIT and IISc online courses, and teachers receive official AICTE-approved Faculty Development Programme certificates.",
            },
            "link": "https://nptel.ac.in/courses",
            "source": "nptel_official",
        },
        {
            "title": "SWAYAM — Free Govt Courses & ARPIT Teacher Refresher Portal",
            "description": "Government of India's national MOOC platform offering free courses from NCERT, IGNOU, UGC, and IITs, plus Annual Refresher Programme in Teaching (ARPIT) for faculty.",
            "category": "teacher",
            "subCategory": "course_fdp",
            "eligibility": {
                "opportunityType": "course_fdp",
                "eligibleRoles": ["teacher", "student", "job_seeker"],
                "state": "all",
                "minAge": 14,
                "maxAge": 70,
                "requiredTags": [],
                "deadline": "Open Every Semester",
                "perks": ["100% Free Learning Content", "ARPIT Refresher Credit for College Teachers", "UGC Credit Transfer for Students"],
                "requiredDocuments": ["Aadhaar / ABC ID (for credit transfer)"],
                "interactiveSummary": "SWAYAM provides free government-certified courses from NCERT, UGC, and IITs, including ARPIT refresher courses for teachers.",
            },
            "link": "https://swayam.gov.in/",
            "source": "swayam_official",
        },
        {
            "title": "UGC Malaviya Mission Teacher Training Programme (MMTTP)",
            "description": "Free UGC capacity-building portal offering Guru Dakshta Faculty Induction (FIP), NEP Orientation, and Refresher Courses across 116 centres for college and university teachers.",
            "category": "teacher",
            "subCategory": "faculty",
            "eligibility": {
                "opportunityType": "course_fdp",
                "eligibleRoles": ["teacher"],
                "state": "all",
                "minAge": 22,
                "maxAge": 65,
                "requiredTags": [],
                "deadline": "Rolling Monthly Batches",
                "perks": ["100% Free UGC-Recognized FDP & Refresher Courses", "Counts Toward CAS Promotions & API Score"],
                "requiredDocuments": ["Faculty ID / Appointment Letter", "Institutional NOC"],
                "interactiveSummary": "UGC Malaviya Mission gives college teachers free official orientation and refresher courses that count toward career promotions.",
            },
            "link": "https://mmc.ugc.ac.in/",
            "source": "ugc_official",
        },
        {
            "title": "DIKSHA — PM e-Vidya School Teacher Training & NISHTHA",
            "description": "Free NCERT & Ministry of Education portal offering NISHTHA certified training modules and digital classroom lesson plans for school teachers in 30+ Indian languages.",
            "category": "teacher",
            "subCategory": "school_teacher",
            "eligibility": {
                "opportunityType": "course_fdp",
                "eligibleRoles": ["teacher"],
                "state": "all",
                "minAge": 20,
                "maxAge": 65,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Free NISHTHA Training Certificates", "Ready-to-Use Classroom Modules in 30+ Languages"],
                "requiredDocuments": ["Mobile Number or State Teacher ID"],
                "interactiveSummary": "DIKSHA gives school teachers free certified NISHTHA training courses and classroom lesson plans in over 30 languages.",
            },
            "link": "https://pmevidya.education.gov.in/diksha.html",
            "source": "ncert_official",
        },
        {
            "title": "AICTE ATAL Academy — Free Faculty Development Programmes",
            "description": "Funds free 6-day hands-on FDPs at IITs, NITs, and top institutes for engineering, management, and pharmacy teachers in AI, EVs, Semiconductors, and Green Tech.",
            "category": "teacher",
            "subCategory": "faculty",
            "eligibility": {
                "opportunityType": "course_fdp",
                "eligibleRoles": ["teacher", "student"],
                "state": "all",
                "minAge": 21,
                "maxAge": 65,
                "requiredTags": [],
                "deadline": "Rolling Monthly Calendar",
                "perks": ["Zero Registration Fee", "Official AICTE ATAL Certificate", "Hosted at IITs & NITs"],
                "requiredDocuments": ["Faculty / Research Scholar ID", "HOD NOC"],
                "interactiveSummary": "AICTE ATAL Academy runs free 6-day teacher training workshops at IITs and NITs in AI, robotics, and clean tech.",
            },
            "link": "https://atalacademy.aicte-india.org/",
            "source": "aicte_official",
        },
        {
            "title": "AWS Academy — Free Cloud Curriculum for Teachers & Colleges",
            "description": "Provides college teachers with free official AWS cloud computing curriculum, educator accreditation, sandbox labs, and student exam discount vouchers.",
            "category": "teacher",
            "subCategory": "faculty",
            "eligibility": {
                "opportunityType": "course_fdp",
                "eligibleRoles": ["teacher"],
                "state": "all",
                "minAge": 22,
                "maxAge": 70,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Free Ready-to-Teach Cloud Curriculum", "Free Educator Accreditation & Lab Sandbox"],
                "requiredDocuments": ["Institutional Email ID", "College Verification"],
                "interactiveSummary": "AWS Academy equips college teachers with free cloud courses, lab sandboxes, and educator accreditation.",
            },
            "link": "https://aws.amazon.com/training/awsacademy/",
            "source": "aws_official",
        },
        {
            "title": "Google for Education — Free Teacher Training & Certification",
            "description": "Free online training courses for school and college teachers to master digital classrooms, AI teaching tools, and earn Google Certified Educator status.",
            "category": "teacher",
            "subCategory": "school_teacher",
            "eligibility": {
                "opportunityType": "course_fdp",
                "eligibleRoles": ["teacher"],
                "state": "all",
                "minAge": 20,
                "maxAge": 70,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Free Self-Paced Teacher Training", "AI in Education Modules"],
                "requiredDocuments": ["Google Account"],
                "interactiveSummary": "Google for Education offers free self-paced courses helping school and college teachers use digital and AI tools in class.",
            },
            "link": "https://edu.google.com/for-educators/training-and-certification/",
            "source": "google_official",
        },

        # --- PRIVATE BIG TECH FOR STUDENTS & DEVELOPERS ---
        {
            "title": "AWS Educate — Free Cloud Training & Hands-On Labs",
            "description": "Completely free cloud & AI courses with hands-on AWS labs open to anyone aged 13+ with just an email address—no credit card needed.",
            "category": "student",
            "subCategory": "course_fdp",
            "eligibility": {
                "opportunityType": "course_fdp",
                "eligibleRoles": ["student", "job_seeker", "working_professional"],
                "state": "all",
                "minAge": 13,
                "maxAge": 65,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["100% Free Cloud & AI Courses", "No Credit Card Needed", "AWS Job Board Access (18+)"],
                "requiredDocuments": ["Valid Email Address"],
                "interactiveSummary": "AWS Educate gives free cloud computing courses and hands-on labs to anyone aged 13 or older without needing a credit card.",
            },
            "link": "https://aws.amazon.com/education/awseducate/",
            "source": "aws_official",
        },
        {
            "title": "Google Summer of Code (GSoC)",
            "description": "Global online program paying students and open-source contributors ($750 to $3,000 stipend in India) to write real software with top mentors.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["student", "job_seeker"],
                "state": "all",
                "minAge": 18,
                "maxAge": 40,
                "requiredTags": [],
                "deadline": "Annual (March - April)",
                "perks": ["Paid Stipend ($750–$3,000 in India)", "Global Open-Source Mentorship"],
                "requiredDocuments": ["GitHub Portfolio", "Project Proposal", "ID Proof (18+)"],
                "interactiveSummary": "Google Summer of Code pays Indian contributors 750 to 3,000 dollars to build open-source software with expert mentors.",
            },
            "link": "https://summerofcode.withgoogle.com/",
            "source": "google_official",
        },
        {
            "title": "Google Build Your Future Scholarships",
            "description": "Google's official scholarships supporting computer science and technology students with tuition grants and conference travel.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "scholarship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 17,
                "maxAge": 30,
                "requiredTags": [],
                "deadline": "Annual (Check Portal)",
                "perks": ["Direct Tuition Grant", "Google Scholar Community"],
                "requiredDocuments": ["Transcripts", "Resume", "Essay"],
                "interactiveSummary": "Google Build Your Future Scholarships award financial grants and mentorship to computer science students.",
            },
            "link": "https://www.google.com/about/careers/applications/buildyourfuture/scholarships",
            "source": "google_official",
        },
        {
            "title": "GitHub Student Developer Pack",
            "description": "Free access to ₹1,00,000+ worth of developer tools, cloud credits, domains, and GitHub Copilot Pro for verified school and college students.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "course_fdp",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 13,
                "maxAge": 35,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Free GitHub Copilot Pro", "Free Cloud Credits & Domain Names", "100+ Pro Developer Tools"],
                "requiredDocuments": ["College / School ID Card or .edu/.ac.in Email"],
                "interactiveSummary": "The GitHub Student Developer Pack gives verified students free Copilot Pro, cloud credits, and over 100 pro developer tools.",
            },
            "link": "https://education.github.com/pack",
            "source": "github_official",
        },
        {
            "title": "Microsoft Learn Student Ambassadors",
            "description": "Global student leadership program offering free Azure cloud credits, Microsoft certification vouchers, and mentorship from Microsoft engineers.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "course_fdp",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 16,
                "maxAge": 30,
                "requiredTags": [],
                "deadline": "Open All Year (Quarterly Intake)",
                "perks": ["Free Azure Cloud Credits", "Free Microsoft Certification Vouchers", "Global Community Network"],
                "requiredDocuments": ["College Enrollment Proof", "Short Intro Video"],
                "interactiveSummary": "Microsoft Learn Student Ambassadors gives college students free Azure credits, certification vouchers, and global mentorship.",
            },
            "link": "https://mvp.microsoft.com/studentambassadors",
            "source": "microsoft_official",
        },
        {
            "title": "Meta Research PhD Fellowship Program",
            "description": "Two years of paid tuition, fees, and annual living stipend for full-time PhD students researching AI, Systems, Security, or Data Science.",
            "category": "student",
            "subCategory": "postgraduate",
            "eligibility": {
                "opportunityType": "scholarship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 21,
                "maxAge": 40,
                "requiredTags": [],
                "deadline": "Annual (September)",
                "perks": ["2 Years Full Tuition + Stipend", "Conference Travel Support"],
                "requiredDocuments": ["Research Summary", "CV", "2 Recommendation Letters"],
                "interactiveSummary": "The Meta Research PhD Fellowship covers two years of tuition and living stipend for AI and computer science PhD scholars.",
            },
            "link": "https://metaresearchphdfellowship.smapply.io/",
            "source": "meta_official",
        },

        # --- IITs, NITs, ISRO, DRDO & GOVT INTERNSHIPS ---
        {
            "title": "IIT Madras Summer Fellowship Programme (SFP)",
            "description": "2-month paid summer research fellowship at IIT Madras for external 3rd-year B.Tech/B.Sc and 1st-year M.Tech/M.Sc/MBA students across India.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 28,
                "requiredTags": [],
                "deadline": "Annual (February - March)",
                "perks": ["Monthly Fellowship Stipend", "IIT Madras Lab Access & Certificate"],
                "requiredDocuments": ["College Bonafide", "Marksheets", "Statement of Purpose"],
                "interactiveSummary": "IIT Madras Summer Fellowship offers two months of paid summer research under IIT Madras professors for non-IIT students.",
            },
            "link": "https://ssp.iitm.ac.in/summer-fellowship-registration",
            "source": "iit_official",
        },
        {
            "title": "IIT Bombay IRCC Research Internship Awards",
            "description": "Paid 4-to-6-month research internships at IIT Bombay giving top UG/PG students hands-on experience on live sponsored R&D projects.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 28,
                "requiredTags": [],
                "deadline": "Annual (September - October)",
                "perks": ["Fixed Monthly Stipend (₹15,000+)", "IIT Bombay Research Certificate"],
                "requiredDocuments": ["Resume", "Transcripts", "College NOC"],
                "interactiveSummary": "IIT Bombay Research Internships offer paid multi-month lab positions under IIT Bombay professors.",
            },
            "link": "https://www.ircc.iitb.ac.in/IRCC-Webpage/IITBInternship/",
            "source": "iit_official",
        },
        {
            "title": "IIT Kanpur SURGE Summer Research Internship",
            "description": "8-week Undergraduate Research & Global Engagement (SURGE) internship at IIT Kanpur with stipend/scholarships and mentorship.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 27,
                "requiredTags": [],
                "deadline": "Annual (February)",
                "perks": ["8-Week Mentored Research at IIT Kanpur", "Awards & Commendation Certificates"],
                "requiredDocuments": ["Transcripts", "Faculty Recommendation", "Project Synopsis"],
                "interactiveSummary": "IIT Kanpur SURGE lets external undergraduate students spend 8 summer weeks doing mentored research on campus.",
            },
            "link": "https://surge.iitk.ac.in/",
            "source": "iit_official",
        },
        {
            "title": "IIT Roorkee SPARK Summer Internship",
            "description": "Paid summer research internship (₹2,500/week stipend + campus housing) at IIT Roorkee for bright B.Tech/M.Sc/Integrated students.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 27,
                "requiredTags": [],
                "deadline": "Annual (February - March)",
                "perks": ["₹2,500/week Stipend", "IIT Roorkee Hostel & Lab Access"],
                "requiredDocuments": ["Transcripts (CGPA >= 7.5)", "Statement of Purpose", "NOC"],
                "interactiveSummary": "IIT Roorkee SPARK pays 2,500 rupees per week for summer research internships across engineering and science departments.",
            },
            "link": "https://spark.iitr.ac.in/",
            "source": "iit_official",
        },
        {
            "title": "NPTEL Summer & Winter Research Internships (IITs/IISc)",
            "description": "Paid 4-to-12-week research internships at IIT Bombay, Delhi, Madras, Kanpur, Kharagpur, Roorkee, Guwahati & IISc for NPTEL toppers.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 30,
                "requiredTags": [],
                "deadline": "Bi-Annual (Summer & Winter)",
                "perks": ["Monthly NPTEL Stipend", "Direct IIT / IISc Faculty Mentorship"],
                "requiredDocuments": ["NPTEL Topper Certificate", "College ID", "Resume"],
                "interactiveSummary": "NPTEL toppers can apply for paid 4 to 12 week research internships directly under IIT and IISc professors.",
            },
            "link": "https://nptel.ac.in/internship",
            "source": "iit_official",
        },
        {
            "title": "NIT Rourkela Summer Internship Programme (SIP)",
            "description": "Official summer research internship at NIT Rourkela open to B.Tech, M.Sc, and MBA students from colleges across India.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 28,
                "requiredTags": [],
                "deadline": "Annual (February - March)",
                "perks": ["NITR Faculty Mentorship", "Official NIT Rourkela Certificate"],
                "requiredDocuments": ["College Recommendation", "Marksheets"],
                "interactiveSummary": "NIT Rourkela's Summer Internship lets external engineering, science, and MBA students research with NIT professors.",
            },
            "link": "https://eapplication.nitrkl.ac.in/internship/",
            "source": "nit_official",
        },
        {
            "title": "NIT Calicut Summer Internship Programme",
            "description": "30-day or 60-day summer research internship at NIT Calicut offered in offline, online, or hybrid modes.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 28,
                "requiredTags": [],
                "deadline": "Annual (March)",
                "perks": ["Offline, Online or Hybrid Mode", "Official NIT Calicut Certificate"],
                "requiredDocuments": ["Transcripts", "College ID"],
                "interactiveSummary": "NIT Calicut offers 30 or 60 day summer internships in online, offline, or hybrid modes.",
            },
            "link": "https://placement.nitc.ac.in/sip",
            "source": "nit_official",
        },
        {
            "title": "ISRO Internship & Student Project Trainee Scheme",
            "description": "Indian Space Research Organisation program letting Indian UG, PG, and PhD science & engineering students work at ISRO centres.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 30,
                "requiredTags": [],
                "deadline": "Rolling (Apply 2–3 Months Ahead)",
                "perks": ["Zero Fee", "Work at Official ISRO Centres (VSSC, SAC, URSC)"],
                "requiredDocuments": ["College NOC", "Marksheets (>= 60%)", "Project Proposal"],
                "interactiveSummary": "ISRO invites Indian science and engineering students with 60 percent or higher marks for internships at ISRO centres.",
            },
            "link": "https://www.isro.gov.in/InternshipAndProjects.html",
            "source": "isro_official",
        },
        {
            "title": "DRDO Paid Student Internship Scheme",
            "description": "Defence Research & Development Organisation (DRDO) 4-week to 6-month internships in AI, Aerospace, Electronics, and Materials at DRDO labs.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 28,
                "requiredTags": [],
                "deadline": "Rolling (Lab-Wise Windows)",
                "perks": ["Work on Defence R&D Projects", "Official DRDO Lab Certificate"],
                "requiredDocuments": ["Aadhaar Card", "College Recommendation", "CGPA >= 7.0"],
                "interactiveSummary": "DRDO offers defence technology internships across its national labs for engineering and science students.",
            },
            "link": "https://www.drdo.gov.in/drdo/student-internships",
            "source": "drdo_official",
        },
        {
            "title": "Digital India Internship Scheme (MeitY)",
            "description": "Ministry of Electronics & IT paid internship (₹10,000/month) for B.Tech, M.Tech, MCA, and M.Sc students on AI and Digital Public Infrastructure.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 28,
                "requiredTags": [],
                "deadline": "Seasonal (Summer & Winter)",
                "perks": ["₹10,000/month Stipend", "Official Govt of India Certificate"],
                "requiredDocuments": ["College Recommendation", "Marksheets (>= 60%)", "Aadhaar"],
                "interactiveSummary": "The Digital India Internship pays 10,000 rupees per month to tech students working with MeitY in New Delhi.",
            },
            "link": "https://intern.meity.gov.in/",
            "source": "meity_official",
        },
        {
            "title": "AICTE National Internship Portal",
            "description": "Ministry of Education hub listing thousands of verified government, PSU, Smart City, and industry internships for college students.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["student", "job_seeker"],
                "state": "all",
                "minAge": 17,
                "maxAge": 30,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["100% Verified Govt & Industry Internships", "Academic Credit Support"],
                "requiredDocuments": ["College ID", "Resume"],
                "interactiveSummary": "AICTE National Internship Portal lists thousands of verified government, PSU, and private internships.",
            },
            "link": "https://internship.aicte-india.org/",
            "source": "aicte_official",
        },

        # --- SCHOLARSHIPS (COLLEGE & SCHOOL) ---
        {
            "title": "PM-USP Central Sector Scheme of Scholarship (NSP)",
            "description": "Central scholarship paying ₹12,000–₹20,000 per year directly to bank accounts of top 20 percentile Class 12 students in college.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "scholarship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 17,
                "maxAge": 25,
                "incomeBracket": "below_4.5L",
                "requiredTags": [],
                "deadline": "Annual (October - November)",
                "perks": ["₹12,000/year Graduation | ₹20,000/year PG", "Direct Bank Transfer"],
                "requiredDocuments": ["Aadhaar", "Class 12 Marksheet", "Income Certificate (<= ₹4.5L)", "Bank Passbook"],
                "interactiveSummary": "PM-USP Scholarship sends 12,000 to 20,000 rupees every year straight to your bank account.",
            },
            "link": "https://scholarships.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "AICTE Pragati Scholarship for Girl Students",
            "description": "Awards ₹50,000 every year to girl students in AICTE-approved technical degree or diploma colleges for fees, books, and a laptop.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "scholarship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 16,
                "maxAge": 26,
                "requiredTags": ["woman"],
                "deadline": "Annual (October - December)",
                "perks": ["₹50,000/year Direct Grant", "Up to 2 Girls per Family"],
                "requiredDocuments": ["Aadhaar", "Class 10/12 Marksheet", "Income Certificate (<= ₹8L)", "Admission Letter"],
                "interactiveSummary": "AICTE Pragati gives 50,000 rupees every year to girl students in technical degree or diploma courses.",
            },
            "link": "https://www.aicte-india.org/schemes/students-development-schemes/Pragati",
            "source": "verified_master_catalog",
        },
        {
            "title": "DST INSPIRE Scholarship for Higher Education (SHE)",
            "description": "Awards ₹80,000/year (₹60k scholarship + ₹20k summer mentorship) to top 1% Class 12 science students pursuing B.Sc./BS/Integrated M.Sc.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "scholarship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 17,
                "maxAge": 22,
                "requiredTags": [],
                "deadline": "Annual (September - November)",
                "perks": ["₹80,000/year Support", "5-Year Continuity"],
                "requiredDocuments": ["Class 12 Top 1% Note", "Principal Endorsement", "Aadhaar & SBI Account"],
                "interactiveSummary": "DST INSPIRE SHE gives science undergraduates 80,000 rupees a year including a summer research grant.",
            },
            "link": "https://online-inspire.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Reliance Foundation Undergraduate Scholarship",
            "description": "Merit-cum-means scholarship awarding up to ₹2,00,000 over the duration of a UG degree in any stream across India.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "scholarship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 17,
                "maxAge": 23,
                "requiredTags": [],
                "deadline": "Annual (October)",
                "perks": ["Up to ₹2,00,000 Total Grant", "Open to All Streams"],
                "requiredDocuments": ["Class 12 Marksheet (>= 60%)", "Family Income Proof (< ₹15L)", "Admission Proof"],
                "interactiveSummary": "Reliance Foundation awards up to 2 lakh rupees to first-year college students across any stream.",
            },
            "link": "https://www.scholarships.reliancefoundation.org/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Buddy4Study — Verified Private & Corporate Scholarships",
            "description": "India's largest scholarship discovery hub aggregating Tata, HDFC Parivartan, Kotak Kanya, SBI Asha, and L'Oréal scholarships.",
            "category": "student",
            "subCategory": "undergraduate",
            "eligibility": {
                "opportunityType": "scholarship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 10,
                "maxAge": 30,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["100+ Private Corporate Scholarships", "Covers School, College & Study Abroad"],
                "requiredDocuments": ["Marksheets", "Income Proof", "Aadhaar Card"],
                "interactiveSummary": "Buddy4Study brings together corporate scholarships from HDFC, Tata, SBI, and Kotak for school and college students.",
            },
            "link": "https://www.buddy4study.com/scholarships",
            "source": "buddy4study_official",
        },
        {
            "title": "INSPIRE Awards - MANAK (School Innovation Grant)",
            "description": "Gives ₹10,000 directly to school students in Classes 6 to 10 with an original science or technology project idea.",
            "category": "student",
            "subCategory": "school",
            "eligibility": {
                "opportunityType": "scholarship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 10,
                "maxAge": 16,
                "requiredTags": [],
                "deadline": "Annual (September - October)",
                "perks": ["₹10,000 Prototype Seed Grant", "National Exhibition"],
                "requiredDocuments": ["School Nomination", "1-Page Idea Note", "Student Bank Account"],
                "interactiveSummary": "INSPIRE MANAK gives 10,000 rupees to Class 6 to 10 students to build their own science project.",
            },
            "link": "https://www.inspireawards-dst.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "National Means-cum-Merit Scholarship (NMMS)",
            "description": "Awards ₹12,000/year from Class 9 to Class 12 to bright students from low-income families in government/aided schools.",
            "category": "student",
            "subCategory": "school",
            "eligibility": {
                "opportunityType": "scholarship",
                "eligibleRoles": ["student"],
                "state": "all",
                "minAge": 12,
                "maxAge": 16,
                "requiredTags": [],
                "deadline": "Annual (September - November)",
                "perks": ["₹12,000/year for 4 Years (₹48,000 total)"],
                "requiredDocuments": ["Class 7/8 Marksheet", "Income Certificate (<= ₹3.5L)", "Aadhaar"],
                "interactiveSummary": "NMMS pays 12,000 rupees every year from Class 9 to 12 to support bright government-school students.",
            },
            "link": "https://scholarships.gov.in/",
            "source": "verified_master_catalog",
        },

        # --- MEDICAL / AIIMS / ICMR / HEALTHCARE ---
        {
            "title": "ICMR Short-Term Studentship (STS) for MBBS & BDS",
            "description": "Awards a ₹50,000 research stipend and national ICMR certificate to MBBS and BDS undergraduate students completing a 2-month medical research project.",
            "category": "medical",
            "subCategory": "medical_student",
            "eligibility": {
                "opportunityType": "scholarship",
                "eligibleRoles": ["medical", "student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 28,
                "requiredTags": [],
                "deadline": "Annual (March - May)",
                "perks": ["₹50,000 Research Stipend", "Official ICMR Certificate"],
                "requiredDocuments": ["MBBS/BDS ID", "Ethics Committee Approval", "Faculty Guide Letter"],
                "interactiveSummary": "ICMR STS gives MBBS and BDS students a 50,000 rupee stipend and certificate for a 2-month research project.",
            },
            "link": "https://www.icmr.gov.in/short-term-studentship-sts",
            "source": "icmr_official",
        },
        {
            "title": "ICMR Biomedical Research Fellowships & Extramural Grants",
            "description": "Official ICMR portal for JRF/SRF/Post-Doctoral Fellowships and ANVESHAN grants for doctors, medical faculty, and biomedical researchers.",
            "category": "medical",
            "subCategory": "doctor_researcher",
            "eligibility": {
                "opportunityType": "scholarship",
                "eligibleRoles": ["medical", "teacher"],
                "state": "all",
                "minAge": 21,
                "maxAge": 45,
                "requiredTags": [],
                "deadline": "Rolling Calls",
                "perks": ["Monthly Fellowship Stipend", "Hospital / Medical College Project Grants"],
                "requiredDocuments": ["Medical / PG Degree", "Research Proposal", "Ethics Clearance"],
                "interactiveSummary": "ICMR funds doctors, medical faculty, and researchers with monthly stipends and biomedical project grants.",
            },
            "link": "https://www.icmr.gov.in/call-for-proposals",
            "source": "icmr_official",
        },
        {
            "title": "Ayushman Bharat — Pradhan Mantri Jan Arogya Yojana (PM-JAY)",
            "description": "Free ₹5 Lakh per family every year for cashless hospital treatment, surgeries, and ICU care across 29,000+ empanelled hospitals.",
            "category": "medical",
            "subCategory": "healthcare",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["medical", "farmer", "senior_citizen", "other"],
                "state": "all",
                "minAge": 0,
                "maxAge": 120,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["₹5,00,000/year Free Cashless Hospital Care", "No Cap on Family Size"],
                "requiredDocuments": ["Aadhaar Card", "Ration Card / Family ID"],
                "interactiveSummary": "Ayushman Bharat PM-JAY gives eligible families 5 lakh rupees of completely free cashless hospital treatment every year.",
            },
            "link": "https://pmjay.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Jan Aushadhi Kendra — 50% to 90% Cheaper Medicines",
            "description": "Buy lab-tested generic medicines at 50%–90% lower cost across 14,000+ stores, plus up to ₹7 Lakh grant for pharmacists opening a store.",
            "category": "medical",
            "subCategory": "healthcare",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["medical", "senior_citizen", "farmer", "other"],
                "state": "all",
                "minAge": 0,
                "maxAge": 120,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Save 50%–90% on Medicines", "₹5L–₹7L Pharmacist Store Grant"],
                "requiredDocuments": ["Doctor Prescription (patients)", "B.Pharm/D.Pharm License (store)"],
                "interactiveSummary": "Jan Aushadhi Kendras sell quality medicines at 50 to 90 percent lower prices, and give pharmacists grants to open stores.",
            },
            "link": "https://janaushadhi.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "eSanjeevani — Free Govt Online Doctor Consultation",
            "description": "Ministry of Health's 100% free telemedicine portal letting any citizen consult verified doctors and specialists from home via mobile phone.",
            "category": "medical",
            "subCategory": "healthcare",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["medical", "farmer", "senior_citizen", "other"],
                "state": "all",
                "minAge": 0,
                "maxAge": 120,
                "requiredTags": [],
                "deadline": "Open 24x7",
                "perks": ["100% Free Video Doctor Consultation", "Instant Digital Prescription"],
                "requiredDocuments": ["Mobile Number (OTP Login)"],
                "interactiveSummary": "eSanjeevani lets anyone talk to a government doctor for free on their phone and get an instant digital prescription.",
            },
            "link": "https://esanjeevani.mohfw.gov.in/",
            "source": "verified_master_catalog",
        },

        # --- FARMERS (KISAN) ---
        {
            "title": "PM-KISAN Samman Nidhi Yojana (₹6,000/Year)",
            "description": "Direct bank transfer of ₹6,000 every year (three ₹2,000 installments) to all eligible landholding farmer families.",
            "category": "farmer",
            "subCategory": "small_marginal",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["farmer"],
                "state": "all",
                "minAge": 18,
                "maxAge": 90,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["₹6,000/year Straight to Bank", "₹2,000 Every 4 Months"],
                "requiredDocuments": ["Aadhaar Card", "Land Record (Khatauni / Khasra)", "Bank Passbook"],
                "interactiveSummary": "PM-KISAN sends 6,000 rupees every year directly into eligible farmer bank accounts in three installments.",
            },
            "link": "https://pmkisan.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Pradhan Mantri Fasal Bima Yojana (PMFBY)",
            "description": "Crop insurance protecting farmers against drought, flood, hailstorm, and pests at just 1.5% (Rabi) or 2% (Kharif) premium.",
            "category": "farmer",
            "subCategory": "all_farmers",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["farmer"],
                "state": "all",
                "minAge": 18,
                "maxAge": 90,
                "requiredTags": [],
                "deadline": "Seasonal (Kharif: Jul 31 | Rabi: Dec 31)",
                "perks": ["Only 1.5%–2% Farmer Premium", "Direct Bank Claim Payout"],
                "requiredDocuments": ["Aadhaar", "Land / Tenancy Proof", "Sowing Certificate", "Bank Passbook"],
                "interactiveSummary": "PM Fasal Bima Yojana insures your crops against floods and drought for just 1.5 to 2 percent premium.",
            },
            "link": "https://pmfby.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Kisan Credit Card (KCC) — 4% Crop & Dairy Loan",
            "description": "Low-interest farm, dairy, and fishery loans at effectively 4% interest per year on timely repayment, collateral-free up to ₹1.6 Lakh.",
            "category": "farmer",
            "subCategory": "all_farmers",
            "eligibility": {
                "opportunityType": "loan_grant",
                "eligibleRoles": ["farmer"],
                "state": "all",
                "minAge": 18,
                "maxAge": 75,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["4% Effective Interest Rate", "No Collateral up to ₹1.6 Lakh", "RuPay KCC Card"],
                "requiredDocuments": ["Aadhaar & PAN", "Land / Crop Papers", "2 Photos"],
                "interactiveSummary": "Kisan Credit Card gives farmers affordable crop and dairy loans at 4 percent interest with a RuPay ATM card.",
            },
            "link": "https://www.jansamarth.in/kisan-credit-card-scheme",
            "source": "verified_master_catalog",
        },
        {
            "title": "PM-KUSUM Solar Water Pump Subsidy (60% Off)",
            "description": "Up to 60% government subsidy (30% Centre + 30% State) to install solar irrigation pumps on farms with only 10% upfront cost.",
            "category": "farmer",
            "subCategory": "all_farmers",
            "eligibility": {
                "opportunityType": "loan_grant",
                "eligibleRoles": ["farmer"],
                "state": "all",
                "minAge": 18,
                "maxAge": 80,
                "requiredTags": [],
                "deadline": "Open (State Portal Windows)",
                "perks": ["60% Subsidy on Solar Pumps", "Zero Diesel Bills", "Sell Surplus Power"],
                "requiredDocuments": ["Aadhaar Card", "Land Papers", "Bank Account"],
                "interactiveSummary": "PM-KUSUM pays 60 percent of the cost of a solar irrigation pump so farmers save on diesel and electricity.",
            },
            "link": "https://pmkusum.mnre.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "e-NAM — National Agriculture Market (Sell Crops Online)",
            "description": "Pan-India online mandi trading portal helping farmers check live mandi prices and sell produce directly to buyers nationwide with online payment.",
            "category": "farmer",
            "subCategory": "all_farmers",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["farmer"],
                "state": "all",
                "minAge": 18,
                "maxAge": 90,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Live Mandi Rates on Phone", "Direct Online Bank Payment", "Transparent Bidding"],
                "requiredDocuments": ["Aadhaar Card", "Bank Account", "Mobile Number"],
                "interactiveSummary": "e-NAM lets farmers check live mandi prices and sell crops directly to buyers across India with direct bank payment.",
            },
            "link": "https://www.enam.gov.in/web/",
            "source": "verified_master_catalog",
        },

        # --- SENIOR CITIZENS (60+ / 70+) ---
        {
            "title": "Ayushman Vaya Vandana Card (70+ Free ₹5L Health Cover)",
            "description": "Free ₹5 Lakh/year cashless hospital cover for EVERY Indian citizen aged 70 or above—regardless of family income.",
            "category": "senior_citizen",
            "subCategory": "pensioner",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["senior_citizen", "medical"],
                "state": "all",
                "minAge": 70,
                "maxAge": 120,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["₹5,00,000/year Free Hospitalization", "No Income Limit — Open to All 70+"],
                "requiredDocuments": ["Aadhaar Card (Age >= 70)", "Mobile Number"],
                "interactiveSummary": "Every Indian citizen aged 70 or older gets 5 lakh rupees of free hospital cover under Ayushman Vaya Vandana.",
            },
            "link": "https://beneficiary.nha.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Senior Citizens Savings Scheme (SCSS)",
            "description": "Safe Post Office & Bank deposit paying high quarterly interest for citizens aged 60+, up to ₹30 Lakh deposit with Section 80C tax benefit.",
            "category": "senior_citizen",
            "subCategory": "pensioner",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["senior_citizen"],
                "state": "all",
                "minAge": 60,
                "maxAge": 120,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Sovereign-Backed High Quarterly Interest", "Deposit up to ₹30 Lakh"],
                "requiredDocuments": ["Aadhaar & PAN", "Age Proof", "Post Office / Bank Account"],
                "interactiveSummary": "Senior Citizens Savings Scheme gives citizens aged 60+ guaranteed quarterly interest on deposits up to 30 lakh rupees.",
            },
            "link": "https://www.indiapost.gov.in/Financial/Pages/Content/Post-Office-Saving-Schemes.aspx",
            "source": "verified_master_catalog",
        },
        {
            "title": "Indira Gandhi National Old Age Pension (IGNOAPS)",
            "description": "Free monthly government pension transferred directly to bank accounts of senior citizens aged 60+ from BPL / low-income families.",
            "category": "senior_citizen",
            "subCategory": "bpl_senior",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["senior_citizen"],
                "state": "all",
                "minAge": 60,
                "maxAge": 120,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Monthly Direct Bank Pension", "Higher Rate After Age 80"],
                "requiredDocuments": ["Aadhaar", "Age Proof", "BPL Ration Card / Income Proof", "Bank Passbook"],
                "interactiveSummary": "IGNOAPS pays a free monthly pension straight to the bank accounts of senior citizens from low-income families.",
            },
            "link": "https://nsap.nic.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Rashtriya Vayoshri Yojana (Free Hearing Aids & Wheelchairs)",
            "description": "Free hearing aids, spectacles, wheelchairs, walking sticks, and dentures for senior citizens aged 60+ with age-related support needs.",
            "category": "senior_citizen",
            "subCategory": "pensioner",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["senior_citizen", "medical"],
                "state": "all",
                "minAge": 60,
                "maxAge": 120,
                "requiredTags": [],
                "deadline": "Open All Year (Camps)",
                "perks": ["100% Free Hearing Aids, Spectacles & Wheelchairs", "1-Year Free Maintenance"],
                "requiredDocuments": ["Aadhaar Card", "Income Certificate (<= ₹15,000/mo) or BPL Card"],
                "interactiveSummary": "Rashtriya Vayoshri Yojana gives free hearing aids, glasses, wheelchairs, and walking sticks to senior citizens.",
            },
            "link": "https://www.alimco.in/",
            "source": "verified_master_catalog",
        },

        # --- JOB SEEKERS, SKILLS & STARTUPS ---
        {
            "title": "PM Internship Scheme (Top 500 Indian Companies)",
            "description": "12-month paid internship in India's top 500 companies for youth aged 21–24 with ₹5,000/month stipend plus ₹6,000 joining grant.",
            "category": "job_seeker",
            "subCategory": "fresher",
            "eligibility": {
                "opportunityType": "internship",
                "eligibleRoles": ["job_seeker", "student"],
                "state": "all",
                "minAge": 21,
                "maxAge": 24,
                "requiredTags": [],
                "deadline": "Rolling Cohorts",
                "perks": ["₹5,000/month Stipend", "₹6,000 Joining Grant", "12 Months in Top 500 Firms"],
                "requiredDocuments": ["Aadhaar", "Education Certificate", "Income <= ₹8L Declaration"],
                "interactiveSummary": "The PM Internship Scheme places youth aged 21 to 24 in top companies for one year with 5,000 rupees monthly stipend.",
            },
            "link": "https://pminternship.mca.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Pradhan Mantri Kaushal Vikas Yojana (PMKVY 4.0)",
            "description": "100% free government skill training and certification in AI, Coding, Healthcare, EVs, Solar, and Trades via Skill India Digital.",
            "category": "job_seeker",
            "subCategory": "skill_development",
            "eligibility": {
                "opportunityType": "course_fdp",
                "eligibleRoles": ["job_seeker", "student"],
                "state": "all",
                "minAge": 15,
                "maxAge": 45,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["100% Free Certified Training", "Govt NSQF Certificate & Job Support"],
                "requiredDocuments": ["Aadhaar Card", "Bank Account"],
                "interactiveSummary": "PMKVY 4.0 gives free job-ready skill training and government certificates in tech, healthcare, and trades.",
            },
            "link": "https://www.skillindiadigital.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "National Career Service (NCS) — Free Govt & Private Jobs",
            "description": "Ministry of Labour's free job portal listing verified government and private jobs, resume builder, and free career counseling.",
            "category": "job_seeker",
            "subCategory": "experienced",
            "eligibility": {
                "opportunityType": "job",
                "eligibleRoles": ["job_seeker"],
                "state": "all",
                "minAge": 18,
                "maxAge": 60,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Verified Free Job Listings", "Free Career Counseling"],
                "requiredDocuments": ["Aadhaar or PAN", "Resume"],
                "interactiveSummary": "The National Career Service portal gives free access to verified government and private job openings across India.",
            },
            "link": "https://www.ncs.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Startup India Seed Fund Scheme (SISFS)",
            "description": "Up to ₹20 Lakh grant for prototype building and up to ₹50 Lakh growth funding for DPIIT-recognized startups under 2 years old.",
            "category": "working_professional",
            "subCategory": "startup",
            "eligibility": {
                "opportunityType": "loan_grant",
                "eligibleRoles": ["working_professional", "student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 65,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Up to ₹20L Grant", "Up to ₹50L Growth Funding", "Incubator Mentorship"],
                "requiredDocuments": ["DPIIT Certificate", "Pitch Deck", "Incorporation Proof"],
                "interactiveSummary": "Startup India Seed Fund provides up to 20 lakh rupees in grants and 50 lakh in growth funding to early startups.",
            },
            "link": "https://seedfund.startupindia.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Pradhan Mantri Mudra Yojana (PMMY) — Collateral-Free Loans",
            "description": "Collateral-free business loans from ₹50,000 up to ₹20 Lakh for shops, small businesses, artisans, and freelancers via JanSamarth.",
            "category": "working_professional",
            "subCategory": "business",
            "eligibility": {
                "opportunityType": "loan_grant",
                "eligibleRoles": ["working_professional", "job_seeker", "farmer"],
                "state": "all",
                "minAge": 18,
                "maxAge": 65,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Zero Collateral Needed", "Loans up to ₹20 Lakh"],
                "requiredDocuments": ["Aadhaar & PAN", "Simple Business Plan", "Bank Statement"],
                "interactiveSummary": "Mudra Yojana gives collateral-free business loans up to 20 lakh rupees to start or grow a shop or small business.",
            },
            "link": "https://www.jansamarth.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "PMEGP — Up to 35% Govt Subsidy for New Businesses",
            "description": "Credit-linked subsidy by KVIC offering 15% to 35% government subsidy on new manufacturing (up to ₹50L) and service (up to ₹20L) businesses.",
            "category": "working_professional",
            "subCategory": "business",
            "eligibility": {
                "opportunityType": "loan_grant",
                "eligibleRoles": ["working_professional", "job_seeker"],
                "state": "all",
                "minAge": 18,
                "maxAge": 65,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Up to 35% Margin-Money Subsidy (Rural/Special)", "Up to 25% Urban Subsidy"],
                "requiredDocuments": ["Aadhaar & PAN", "Project Report", "Caste/Rural Certificate (if applicable)"],
                "interactiveSummary": "PMEGP pays up to 35 percent of your project cost as a subsidy when starting a new small manufacturing or service business.",
            },
            "link": "https://www.kviconline.gov.in/pmegpeportal/",
            "source": "verified_master_catalog",
        },

        # --- EXTRA FARMER SCHEMES ---
        {
            "title": "Soil Health Card Scheme (Free Farm Soil Testing)",
            "description": "Free laboratory testing of farm soil nutrients every 2 years with crop-wise fertilizer recommendations to cut costs and increase yield.",
            "category": "farmer",
            "subCategory": "all_farmers",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "domainTags": ["farmer"],
                "eligibleRoles": ["farmer"],
                "state": "all",
                "minAge": 18,
                "maxAge": 90,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["100% Free Soil Nutrient Test", "Saves 15–20% on Fertilizer Cost"],
                "requiredDocuments": ["Aadhaar Card", "Land Khasra Number"],
                "interactiveSummary": "Soil Health Card tests your farm soil for free and tells you the exact fertilizers needed for higher crop yield.",
            },
            "link": "https://soilhealth.dac.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Agriculture Infrastructure Fund (AIF — ₹2 Cr Loan with 3% Subsidy)",
            "description": "Provides 3% interest subvention and credit guarantee on loans up to ₹2 Crore for farmers, FPOs, and agri-entrepreneurs building cold storages, warehouses, or grading units.",
            "category": "farmer",
            "subCategory": "all_farmers",
            "eligibility": {
                "opportunityType": "loan_grant",
                "domainTags": ["farmer", "business"],
                "eligibleRoles": ["farmer", "working_professional"],
                "state": "all",
                "minAge": 18,
                "maxAge": 75,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["3% Interest Subvention for 7 Years", "Credit Guarantee up to ₹2 Crore"],
                "requiredDocuments": ["Aadhaar & PAN", "Land Papers", "Project DPR"],
                "interactiveSummary": "Agriculture Infrastructure Fund gives farmers and FPOs a 3 percent interest subsidy on loans up to 2 crore rupees for cold storages and farm warehouses.",
            },
            "link": "https://agriinfra.dac.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "SMAM Farm Machinery & Tractor Subsidy (50%–80% Off)",
            "description": "Sub-Mission on Agricultural Mechanization offering 40% to 50% subsidy (up to 80% for Custom Hiring Centres) on tractors, rotavators, seed drills, and harvesters.",
            "category": "farmer",
            "subCategory": "all_farmers",
            "eligibility": {
                "opportunityType": "loan_grant",
                "domainTags": ["farmer"],
                "eligibleRoles": ["farmer"],
                "state": "all",
                "minAge": 18,
                "maxAge": 80,
                "requiredTags": [],
                "deadline": "Open (State Portal Windows)",
                "perks": ["40%–50% Subsidy for Individual Farmers", "80% Subsidy for Farmer Groups / CHCs"],
                "requiredDocuments": ["Aadhaar Card", "Land Record", "Bank Passbook", "Caste Certificate (if SC/ST)"],
                "interactiveSummary": "SMAM gives farmers 40 to 50 percent subsidy on buying tractors, seed drills, and modern farm machines.",
            },
            "link": "https://agrimachinery.nic.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Paramparagat Krishi Vikas Yojana (PKVY — Organic Farming ₹31,500/ha)",
            "description": "Financial assistance of ₹31,500 per hectare over 3 years directly via DBT for farmer clusters adopting certified organic farming.",
            "category": "farmer",
            "subCategory": "all_farmers",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "domainTags": ["farmer"],
                "eligibleRoles": ["farmer"],
                "state": "all",
                "minAge": 18,
                "maxAge": 85,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["₹31,500/hectare Support", "Free Organic PGS Certification & Market Linkage"],
                "requiredDocuments": ["Aadhaar Card", "Land Papers", "Cluster Enrollment"],
                "interactiveSummary": "PKVY pays farmers 31,500 rupees per hectare over three years to switch to certified organic farming.",
            },
            "link": "https://pgsindia-ncof.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "Pradhan Mantri Matsya Sampada Yojana (PMMSY — Fisheries Subsidy)",
            "description": "40% subsidy (60% for Women & SC/ST) for farmers setting up fish ponds, biofloc tanks, hatcheries, and cold-chain transport.",
            "category": "farmer",
            "subCategory": "all_farmers",
            "eligibility": {
                "opportunityType": "loan_grant",
                "domainTags": ["farmer"],
                "eligibleRoles": ["farmer"],
                "state": "all",
                "minAge": 18,
                "maxAge": 75,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["40% General Subsidy | 60% Women & SC/ST Subsidy", "Free Fisheries Insurance"],
                "requiredDocuments": ["Aadhaar Card", "Land / Pond Lease Proof", "Bank Account"],
                "interactiveSummary": "PM Matsya Sampada Yojana pays 40 to 60 percent subsidy for starting fish farming ponds and hatcheries.",
            },
            "link": "https://pmmsy.dof.gov.in/",
            "source": "verified_master_catalog",
        },
        # --- EXTRA NEET / MEDICAL STUDY & COLLEGE SCHEMES ---
        {
            "title": "MCC NEET-UG & NEET-PG All-India Medical College Counselling",
            "description": "Official Medical Counselling Committee portal for 15% All-India Quota MBBS/BDS seats, AIIMS, JIPMER, BHU, AMU, and Deemed Medical Universities.",
            "category": "medical",
            "subCategory": "medical_student",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "domainTags": ["medical_neet", "medical"],
                "eligibleRoles": ["medical", "student"],
                "state": "all",
                "minAge": 17,
                "maxAge": 40,
                "requiredTags": [],
                "deadline": "Annual (Post-NEET Results)",
                "perks": ["Centralized AIIMS, JIPMER & Govt Medical Seats", "Transparent Online Choice Filling"],
                "requiredDocuments": ["NEET Admit Card & Scorecard", "Class 10/12 Marksheets", "Category / EWS Certificate", "Aadhaar"],
                "interactiveSummary": "MCC is the official government portal for NEET-UG and NEET-PG medical college admissions across AIIMS, JIPMER, and government medical colleges.",
            },
            "link": "https://mcc.nic.in/",
            "source": "mcc_official",
        },
        {
            "title": "AIIMS New Delhi Academic & Clinical Research Fellowships",
            "description": "Official AIIMS academic portal listing short-term observerships, summer medical research training, and postgraduate clinical fellowships.",
            "category": "medical",
            "subCategory": "medical_student",
            "eligibility": {
                "opportunityType": "internship",
                "domainTags": ["medical_neet", "medical"],
                "eligibleRoles": ["medical", "student"],
                "state": "all",
                "minAge": 18,
                "maxAge": 40,
                "requiredTags": [],
                "deadline": "Rolling Notices",
                "perks": ["Training at India's #1 Medical Institute (AIIMS)", "Official AIIMS Certificate"],
                "requiredDocuments": ["MBBS / Medical College Bonafide", "CV", "Department Approval"],
                "interactiveSummary": "AIIMS New Delhi publishes official academic observerships, research training, and clinical fellowships for medical students and doctors.",
            },
            "link": "https://www.aiims.edu/en/notices/academics.html",
            "source": "aiims_official",
        },
        {
            "title": "Department of Health Research (DHR) Medical Research Fellowships",
            "description": "Ministry of Health & Family Welfare fellowships supporting medical students, young scientists, and medical college faculty with research grants.",
            "category": "medical",
            "subCategory": "doctor_researcher",
            "eligibility": {
                "opportunityType": "scholarship",
                "domainTags": ["medical_neet", "medical", "teacher"],
                "eligibleRoles": ["medical", "teacher"],
                "state": "all",
                "minAge": 21,
                "maxAge": 50,
                "requiredTags": [],
                "deadline": "Rolling Calls",
                "perks": ["National & International Medical Training Grants", "Research Stipend for Medical Faculty"],
                "requiredDocuments": ["MBBS/MD/PhD Degree", "Research Proposal", "Institution NOC"],
                "interactiveSummary": "Department of Health Research funds medical students, doctors, and medical college teachers with research fellowships.",
            },
            "link": "https://dhr.gov.in/schemes",
            "source": "dhr_official",
        },
        {
            "title": "Vidya Lakshmi Education Loan for MBBS / Medical & Engineering Colleges",
            "description": "Single-window government loan portal covering MBBS, BDS, MD, and B.Tech college tuition up to ₹20L+ with 100% EWS interest subsidy during study years.",
            "category": "medical",
            "subCategory": "medical_student",
            "eligibility": {
                "opportunityType": "loan_grant",
                "domainTags": ["medical_neet", "engineering", "student"],
                "eligibleRoles": ["medical", "student"],
                "state": "all",
                "minAge": 17,
                "maxAge": 35,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["100% Interest Subsidy During Study (EWS <= ₹4.5L)", "Apply to 35+ Banks in One Form"],
                "requiredDocuments": ["NEET / JEE Allotment Letter", "College Fee Structure", "Parent Income Proof", "Aadhaar & PAN"],
                "interactiveSummary": "Vidya Lakshmi helps NEET medical and engineering students apply for college education loans across 35 banks with full interest subsidy for EWS families.",
            },
            "link": "https://www.vidyalakshmi.co.in/",
            "source": "verified_master_catalog",
        },
        # --- EXTRA TECH TEACHER & FACULTY SCHEMES ---
        {
            "title": "Microsoft Learn Educator Center — Free AI & Tech Teaching Courses",
            "description": "Free self-paced courses and Microsoft Innovative Educator (MIE) certifications for school and college teachers integrating AI, Python, and cloud tools.",
            "category": "teacher",
            "subCategory": "faculty",
            "eligibility": {
                "opportunityType": "course_fdp",
                "domainTags": ["teacher", "tech_teacher"],
                "eligibleRoles": ["teacher"],
                "state": "all",
                "minAge": 20,
                "maxAge": 70,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["100% Free AI & Coding Teaching Modules", "Official Microsoft Educator Badges"],
                "requiredDocuments": ["Microsoft Account"],
                "interactiveSummary": "Microsoft Learn Educator Center gives teachers free AI and coding classroom training with official Microsoft badges.",
            },
            "link": "https://learn.microsoft.com/en-us/training/educator-center/",
            "source": "microsoft_official",
        },
        {
            "title": "National Award to Teachers & NCERT ICT Teacher Award",
            "description": "Ministry of Education national honours recognizing innovative school, higher-education, and polytechnic teachers using technology effectively in classrooms.",
            "category": "teacher",
            "subCategory": "school_teacher",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "domainTags": ["teacher", "tech_teacher"],
                "eligibleRoles": ["teacher"],
                "state": "all",
                "minAge": 25,
                "maxAge": 65,
                "requiredTags": [],
                "deadline": "Annual (June - July)",
                "perks": ["₹50,000 Cash Award & Silver Medal", "Presidential Recognition on Teachers' Day"],
                "requiredDocuments": ["Service Record", "Innovation Portfolio", "Principal Endorsement"],
                "interactiveSummary": "The National Award to Teachers honours innovative Indian teachers with 50,000 rupees, a silver medal, and national recognition.",
            },
            "link": "https://nationalawardstoteachers.education.gov.in/",
            "source": "moe_official",
        },
        # --- EXTRA SENIOR CITIZEN SCHEMES ---
        {
            "title": "Elderline (14567) — National Free Helpline for Senior Citizens",
            "description": "Ministry of Social Justice's toll-free national helpline (14567) offering free legal guidance, pension help, emotional support, and rescue for senior citizens.",
            "category": "senior_citizen",
            "subCategory": "pensioner",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "domainTags": ["senior_citizen"],
                "eligibleRoles": ["senior_citizen"],
                "state": "all",
                "minAge": 60,
                "maxAge": 120,
                "requiredTags": [],
                "deadline": "Open Daily (8 AM – 8 PM)",
                "perks": ["100% Free Toll-Free Call: 14567", "Free Pension, Legal & Healthcare Guidance"],
                "requiredDocuments": ["No Document Needed to Call"],
                "interactiveSummary": "Elderline 14567 is a free national helpline for senior citizens offering pension assistance, legal help, and care support.",
            },
            "link": "https://socialjustice.gov.in/schemes/43",
            "source": "verified_master_catalog",
        },
        {
            "title": "Post Office Monthly Income Scheme (POMIS) for Seniors & Families",
            "description": "Safe Government of India savings account paying fixed guaranteed monthly income straight to your bank/post office account (up to ₹9L single / ₹15L joint).",
            "category": "senior_citizen",
            "subCategory": "pensioner",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "domainTags": ["senior_citizen"],
                "eligibleRoles": ["senior_citizen", "other"],
                "state": "all",
                "minAge": 18,
                "maxAge": 120,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["Guaranteed Monthly Income", "100% Government Capital Safety"],
                "requiredDocuments": ["Aadhaar & PAN", "Post Office Savings Account"],
                "interactiveSummary": "Post Office Monthly Income Scheme pays a fixed, government-guaranteed monthly income on your savings.",
            },
            "link": "https://www.indiapost.gov.in/Financial/Pages/Content/Post-Office-Saving-Schemes.aspx",
            "source": "verified_master_catalog",
        },

        # --- WOMEN, PwD & GENERAL CITIZENS ---
        {
            "title": "Sukanya Samriddhi Yojana (Girl Child Education Fund)",
            "description": "Safe, high-interest, 100% tax-free government savings account for girls below age 10 to build a strong education and future fund.",
            "category": "other",
            "subCategory": "women_empowerment",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["other", "farmer", "working_professional"],
                "state": "all",
                "minAge": 0,
                "maxAge": 10,
                "requiredTags": ["woman"],
                "deadline": "Open All Year",
                "perks": ["High Govt Interest", "100% Tax-Free Maturity", "Start with ₹250/year"],
                "requiredDocuments": ["Girl Child Birth Certificate", "Parent Aadhaar & PAN"],
                "interactiveSummary": "Sukanya Samriddhi Yojana builds a tax-free education fund for a girl child under 10 starting at 250 rupees.",
            },
            "link": "https://www.nsiindia.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "ADIP Scheme — Free Assistive Devices for PwD Citizens",
            "description": "Free or subsidized motorized tricycles, smart canes, hearing aids, and prosthetics for citizens with a UDID disability certificate (>= 40%).",
            "category": "other",
            "subCategory": "disability_support",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["other", "medical", "senior_citizen", "student"],
                "state": "all",
                "minAge": 1,
                "maxAge": 99,
                "requiredTags": ["disability"],
                "deadline": "Open All Year",
                "perks": ["100% Free Aids (Income <= ₹22,500/mo)", "50% Subsidy up to ₹30,000/mo"],
                "requiredDocuments": ["UDID Card", "Aadhaar Card", "Income Certificate"],
                "interactiveSummary": "The ADIP Scheme provides free or subsidized motorized tricycles, smart canes, and hearing aids to citizens with a UDID card.",
            },
            "link": "https://www.swavlambancard.gov.in/",
            "source": "verified_master_catalog",
        },
        {
            "title": "MyScheme — National Discovery Portal (2,500+ Schemes)",
            "description": "Official Government of India portal aggregating over 2,500 central and state welfare schemes across 12+ Indian languages.",
            "category": "other",
            "subCategory": "general",
            "eligibility": {
                "opportunityType": "govt_scheme",
                "eligibleRoles": ["other", "student", "farmer", "teacher", "senior_citizen", "medical"],
                "state": "all",
                "minAge": 0,
                "maxAge": 120,
                "requiredTags": [],
                "deadline": "Open All Year",
                "perks": ["2,500+ Verified Central & State Schemes", "12+ Indian Languages"],
                "requiredDocuments": ["Basic Profile Details"],
                "interactiveSummary": "MyScheme is the official Government of India portal to explore over 2,500 central and state welfare schemes.",
            },
            "link": "https://www.myscheme.gov.in/",
            "source": "verified_master_catalog",
        },
    ]


def push_in_chunks(session: requests.Session, ingest_url: str, entries: List[Dict[str, Any]], source_name: str, chunk_size: int = 25, auto_approve: bool = False) -> None:
    if not entries:
        return
    total_processed, total_skipped = 0, 0
    for idx in range(0, len(entries), chunk_size):
        batch = entries[idx : idx + chunk_size]
        for attempt in range(1, 4):
            try:
                res = session.post(ingest_url, headers={"x-ingest-key": os.environ.get("INGEST_KEY", "")}, json={"source": source_name, "rawEntries": batch, "autoApprove": auto_approve}, timeout=30)
                if res.status_code == 200:
                    d = res.json()
                    total_processed += d.get("processed", 0)
                    total_skipped += d.get("skipped", 0)
                    break
            except requests.RequestException:
                time.sleep(1.5 * attempt)
    print(f"   ✅ [{source_name}] Inserted: {total_processed} | Skipped duplicates: {total_skipped}")


def load_external_json_catalog() -> List[Dict[str, Any]]:
    catalog_path = Path(__file__).resolve().parent / "catalog_287.json"
    if not catalog_path.exists():
        return []
    try:
        data = json.loads(catalog_path.read_text(encoding="utf-8"))
        if isinstance(data, list):
            print(f"📦 Loaded {len(data)} verified entries from {catalog_path.name}.")
            return data
    except Exception as exc:
        print(f"⚠️ Could not load {catalog_path.name}: {exc}")
    return []


def load_csv_import(csv_path: str) -> List[Dict[str, Any]]:
    entries: List[Dict[str, Any]] = []
    cat_map = {
        "student plans & perks": ("student", "student_perks", "student_perk", ["student"]),
        "college & tech student": ("student", "undergraduate", "scholarship", ["student"]),
        "school student (6-12)": ("student", "school", "scholarship", ["student"]),
        "teacher & faculty": ("teacher", "faculty", "course_fdp", ["teacher"]),
        "farmer & rural": ("farmer", "farmer", "govt_scheme", ["farmer"]),
        "senior citizen (60+)": ("senior_citizen", "senior_citizen", "govt_scheme", ["senior_citizen"]),
        "unemployed & job seeker": ("job_seeker", "job_seeker", "job", ["job_seeker", "student"]),
        "business & entrepreneur": ("working_professional", "business", "loan_grant", ["working_professional"]),
        "medical & healthcare": ("medical", "medical", "govt_scheme", ["medical", "other"]),
        "general citizen & welfare": ("other", "general", "govt_scheme", ["other"]),
    }
    with open(csv_path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            name = (row.get("Portal / Program Name") or row.get("title") or "").strip()
            url = (row.get("URL") or row.get("link") or "").strip()
            what = (row.get("What Users Get") or row.get("description") or "").strip()
            raw_cat = (row.get("Category") or row.get("category") or "other").strip().lower()
            if not name or not url:
                continue
            cat, sub, opp, roles = cat_map.get(raw_cat, ("other", "general", "govt_scheme", ["other"]))
            entries.append(
                {
                    "title": name,
                    "description": what or f"Official portal: {name}",
                    "category": cat,
                    "subCategory": sub,
                    "eligibility": {
                        "opportunityType": opp,
                        "eligibleRoles": roles,
                        "state": "all",
                        "requiredTags": [],
                        "deadline": "Open All Year / Check Official Portal",
                        "perks": [what[:120]] if what else [name],
                        "requiredDocuments": ["Aadhaar Card / Relevant ID"],
                        "interactiveSummary": f"{name}: {what}" if what else name,
                    },
                    "link": url,
                    "source": "csv_import",
                }
            )
    print(f"📄 Parsed {len(entries)} websites from CSV: {csv_path}")
    return entries


def select_rotating_ai_batch(ai_sources: List[Dict[str, Any]], batch_size: int) -> List[Dict[str, Any]]:
    if not ai_sources or batch_size <= 0:
        return []
    if len(ai_sources) <= batch_size:
        return ai_sources
    # Deterministic round-robin rotation by UTC day-of-year so every portal gets scraped over time
    day_index = datetime.datetime.now(datetime.timezone.utc).timetuple().tm_yday
    start = (day_index * batch_size) % len(ai_sources)
    rotated = ai_sources[start:] + ai_sources[:start]
    chosen = rotated[:batch_size]
    print(f"🔁 Round-Robin AI Batch: scraping {len(chosen)}/{len(ai_sources)} portals (starting at index {start}).")
    return chosen


def main() -> None:
    parser = argparse.ArgumentParser(description="YojanaSathi Mark VII Universal Scraper & 349+ Catalog")
    parser.add_argument("--mode", choices=["all", "seed", "live"], default="all")
    parser.add_argument("--pages", type=int, default=4)
    parser.add_argument("--api-base", type=str, default=DEFAULT_API_BASE)
    parser.add_argument("--max-ai-sites", type=int, default=20)
    parser.add_argument("--auto-approve", action="store_true")
    parser.add_argument("--import-csv", type=str, default="", help="Optional path to a CSV of websites to bulk-import")
    args = parser.parse_args()

    ingest_url = f"{args.api_base.rstrip('/')}/api/ingest"
    session = build_session()

    if args.import_csv:
        csv_entries = load_csv_import(args.import_csv)
        push_in_chunks(session, ingest_url, csv_entries, "csv_import", auto_approve=args.auto_approve)
        return

    if args.mode in ("all", "seed"):
        base_catalog = get_master_ecosystem_catalog()
        extra_catalog = load_external_json_catalog()
        print(f"📚 Pushing {len(base_catalog)} core + {len(extra_catalog)} expanded verified opportunities...")
        push_in_chunks(session, ingest_url, base_catalog, "verified_master_catalog", auto_approve=args.auto_approve)
        if extra_catalog:
            push_in_chunks(session, ingest_url, extra_catalog, "verified_catalog_287", auto_approve=args.auto_approve)

    if args.mode in ("all", "live"):
        sources = fetch_admin_sources(session, args.api_base)
        ai_sources = []
        for src in sources:
            p_type = src.get("parserType", "html_ai")
            if p_type == "internshala":
                push_in_chunks(session, ingest_url, scrape_internshala(session, max_pages=args.pages), src["id"], auto_approve=args.auto_approve)
            elif p_type == "rss":
                push_in_chunks(session, ingest_url, scrape_rss_feed(session, src), src["id"], auto_approve=args.auto_approve)
            elif p_type == "html_ai":
                ai_sources.append(src)

        for src in select_rotating_ai_batch(ai_sources, args.max_ai_sites):
            scrape_html_page_via_ai(session, ingest_url, src, auto_approve=args.auto_approve)
            time.sleep(random.uniform(0.8, 1.8))


if __name__ == "__main__":
    main()
