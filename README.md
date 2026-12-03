# Job Hunter Agent for Meghashree Tack

A personal job-search agent. Twice a day it collects listings from **Welcome to the Jungle, Indeed, HelloWork, Meteojob, LinkedIn** and the **France Travail Offres d'emploi v2 API**, grades each one **1–10 against your CV** with a built-in rule-based matcher (no AI, no API key), and, **only when you approve**, builds a tailored cover letter, suggests CV edits and sends the application from your Gmail.

```
 ┌──────────────── Chrome (your logged-in session) ────────────────┐
 │  Job Hunter Bridge (MV3 extension)                               │
 │  chrome.alarms 08:30 / 18:30 → opens search tabs in background   │
 │  → content script reads rendered listings (+ JSON-LD details)    │──┐ POST /api/extension/ingest
 └──────────────────────────────────────────────────────────────────┘  │ (Bearer EXTENSION_TOKEN)
                                                                       ▼
 Vercel Cron 06:30 / 16:30 UTC ──► /api/cron/collect ──► Next.js app on Vercel ◄──► Upstash Redis
                                   France Travail OAuth2      │  Matcher: grade · letter · CV tips
                                                              │  Gmail API: send (after approval)
                                                              ▼
                                          Dark glassmorphism dashboard (password protected)
```

## Why two collectors

| Source | How | Notes |
|---|---|---|
| France Travail | Official REST API, OAuth2 client credentials | Runs server-side on Vercel Cron |
| WTTJ, Indeed, HelloWork, Meteojob, LinkedIn | `extension/` — Manifest V3 content-script bridge | Reads what your own logged-in browser renders. No CAPTCHA solving or bot-check evasion: if a site shows a challenge, that source is skipped and flagged **blocked** in the Activity panel so you can open it yourself. Runs only while Chrome is open. |

Automated collection may conflict with some sites' terms of use (LinkedIn and Indeed in particular). Keep volumes low (default: 3 keywords × 1 page per site, twice a day) and use it for your own search only.

## 1 · Local setup

```bash
npm install
cp .env.example .env.local   # fill in what you have; everything is optional locally
npm run dev                  # http://localhost:3000
```

Without `DASHBOARD_PASSWORD` the dashboard is open in dev (it refuses to start unprotected in production). Without Redis env vars data is stored in `.data/db.json`.

## 2 · Keys

| Variable | Where to get it |
|---|---|
| `FT_CLIENT_ID`, `FT_CLIENT_SECRET` | <https://francetravail.io> → *Mes applications* → create an app → subscribe it to **API Offres d'emploi**. |
| `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` | Google Cloud Console → enable **Gmail API** → OAuth client type **Desktop app** (add yourself as a test user on the consent screen). |
| `GMAIL_REFRESH_TOKEN` | `GMAIL_CLIENT_ID=… GMAIL_CLIENT_SECRET=… node scripts/gmail-token.mjs` and approve (scope `gmail.send` only). |
| `DASHBOARD_PASSWORD`, `AUTH_SECRET`, `CRON_SECRET`, `EXTENSION_TOKEN` | Generate each with `openssl rand -hex 32`. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Added automatically when you connect **Upstash Redis** from the Vercel Marketplace. |

## 3 · Chrome extension

1. `chrome://extensions` → enable **Developer mode** → **Load unpacked** → pick the `extension/` folder.
   (Works in any Chromium browser, including the one bundled with Antigravity.)
2. Open the extension **Settings**: dashboard URL, the same `EXTENSION_TOKEN`, run times (default 08:30 and 18:30).
3. Stay logged in to each board in that Chrome profile.
4. Popup → **Extract listings on this page** works on any search results page you're looking at; **Run full collection now** does the scheduled run immediately.

Search keywords, location and enabled sources come from the dashboard's **Settings**, so you only edit them in one place.

## 4 · Deploy (GitHub + Vercel)

```bash
git init && git add -A && git commit -m "Job Hunter Agent"
gh repo create job-hunter-agent --private --source . --push
```

Then on Vercel: **Add New → Project → import the repo** (framework auto-detected), add the env vars above, and connect **Upstash Redis** under *Storage*. The two crons in `vercel.json` (06:30 and 16:30 UTC ≈ 07:30/17:30 Paris in winter) are registered on deploy. On the Hobby plan each cron fires once a day within its hour, which is why there are two entries.

## How grading works (no AI)

`lib/matcher.ts` scores each posting from 1 to 10:

| Signal | Weight |
|---|---|
| Skills the posting asks for that appear in your CV (≈50 HR, business, tool and language skills, FR + EN) | 45% |
| Overlap between the posting's most frequent words and your CV | 25% |
| Job title vs your search keywords | 20% |
| Location vs your Settings location | 10% |

Then −1.5 to −2.5 if the posting asks for 3+/5+ years and your CV reads as early-career, −1 for senior titles, +0.5 for internships/alternance. Every grade lists the matched and missing skills, so you can see why. Add skills for your field to the `SKILLS` list in `lib/matcher.ts`.

## Using it

1. Upload your CV (PDF or .docx) → every new listing is graded automatically; scores ≥ the threshold are auto-shortlisted.
2. Open a job → **Fit analysis** (strengths/gaps) → **Cover letter** (built from a template in the posting's language, quoting the most relevant lines of your CV; fill in the one [bracketed] sentence about the company) → **CV updates** (targeted edits + missing ATS keywords).
3. **Approve & send** → enter the recruiter email → **Review & approve…** → confirm. The server refuses any send without that explicit approval, and won't send twice for the same job unless you confirm a re-send.

## Layout

```
app/                 Next.js App Router (dashboard, login, API routes)
components/          Dashboard UI
lib/                 storage, France Travail, matcher, Gmail, CV parsing, pipeline
proxy.ts             password protection (Next 16 "proxy", formerly middleware)
extension/           Chrome MV3 bridge (background service worker + on-demand content script)
scripts/             Gmail refresh-token helper
vercel.json          crons + region
```
