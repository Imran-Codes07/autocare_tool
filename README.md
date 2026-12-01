# AutoCare PK · Document Finder

Web tool for the AutoCare PK FYP team. Pick a manufacturer (Suzuki / Toyota / Hyundai / Changan), the models from the data-collection plan and the document types you need (owner's manual, workshop manual, maintenance schedule, parts catalogue, wiring, TSBs, brochures, DTC references). The tool:

1. Runs targeted web searches for every model × document type.
2. Crawls the official Pakistan portals (suzukipakistan.com, toyota-indus.com, hyundai-nishat.com, changan.com.pk) and pulls every PDF / document link it finds.
3. Classifies, scores and de-duplicates the hits (official vs aggregator, PDF, Pakistan-market, model match).
4. Lets you "Deep crawl" any result page to dig out PDFs hidden one or two clicks deeper.
5. Saves selected hits to a source register and exports it as CSV in the **Part G2** column format (or JSON to share with a teammate who imports it).

Everything is read-only and link-based: it never bypasses logins or paywalls and never downloads files on the server. Record licence / permission status before you use a document, as the plan requires.

## Deploy to Vercel (5 minutes)

1. Push this folder to a GitHub repo (or `vercel` CLI from the folder).
2. On vercel.com → **Add New Project** → import the repo. Framework is auto-detected (Next.js). No build settings needed.
3. **Environment variables** (Project → Settings → Environment Variables):

   | Variable | Required | Notes |
   |---|---|---|
   | `BRAVE_API_KEY` | recommended | https://brave.com/search/api/ (free tier, best results) |
   | `TAVILY_API_KEY` | optional | https://tavily.com (free tier) |
   | `SERPER_API_KEY` | optional | https://serper.dev (Google results, free credits) |
   | `ACCESS_CODE` | optional | Shared code; team members enter it once, cookie lasts 90 days |

   With no search key set, the app falls back to scraping DuckDuckGo's HTML endpoint. It works, but is slower, limited to 10 queries per run, and can be rate-limited if several people hammer it at once. Add a Brave key once the team uses it daily.

4. Deploy. Share the URL (and the access code) with the team.

`vercel.json` raises the API function timeout to 60 s, which is the Hobby plan maximum; one search run normally takes 5–20 s.

## Run locally

```bash
npm install
cp .env.example .env.local   # add keys if you have them
npm run dev                   # http://localhost:3000
```

## Customising the catalog

All makes, models, official domains and crawler seed URLs live in `lib/catalog.ts`. Document types and their search phrases / classification regexes are in the same file. Adding a manufacturer or model is a data edit, no code changes (matches NFR-12).

## How results are scored

| Signal | Points |
|---|---|
| Official OEM / local assembler domain | +40 |
| Direct PDF link | +25 |
| Pakistan assembler domain or `.pk` | +10 |
| "Pakistan" in title/snippet/URL | +15 |
| Classified into a requested document type | +15 |
| Selected model named in the hit | +15 |
| Aggregator site (manualslib, scribd, pakwheels…) | −5 (flagged "check rights") |
| Known junk / spam domains | −40 |
| Forum / review / for-sale pages | −10 |

## API (for scripts)

- `GET /api/search` → catalog (makes, models, doc types, available providers)
- `POST /api/search` `{ make, models[], docTypes[], extra?, provider?, includeSeedCrawl? }` → ranked results
- `POST /api/crawl` `{ url, make?, model?, maxPages? }` → documents and relevant pages linked from that page (same host, max 25 pages, 40 s budget)

## Limits / honest notes

- Workshop manuals and EPCs for Pakistan-market cars are mostly not public. The tool will surface what exists (brochures, owner's manuals, maintenance charts, price lists) and aggregator copies; it cannot create access that does not exist. Record "unavailable / restricted" in the register when that is the truth.
- Global OEM results (toyota.com, hyundai.com) are marked **official · global OEM**, not Pakistan-market. Check applicability before using them as evidence.
- The saved list is per browser (localStorage). Use Export JSON → Import JSON to merge lists between teammates, then export one CSV for the shared folder `01_Source_Register/`.
