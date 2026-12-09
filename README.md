# Orbit — Indian Startup Founder Outreach

Orbit is a zero-API-key, local-first web tool for discovering Indian startups, inspecting founder backgrounds, verifying startup mail domains via DNS MX/SPF/DMARC, crafting grounded personalized cold emails, and tracking outreach.

Built as a clean, end-to-end prototype inspired by the workflow of Mapped (`mpped.com`) and Backdoor AI, tailored specifically to **22 curated startups in India**.

---

## Quick Start

### Option 1: Run with Node.js companion server (recommended)

Enables live DNS MX checks and local `.eml` test-send previews. Requires Node.js 18+. Zero `npm install` or API keys needed.

```bash
node server.js
# or
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173).

### Option 2: Run as a pure static site (GitHub Pages / Vercel / Python)

```bash
python -m http.server 4173
```

Open [http://localhost:4173](http://localhost:4173). Everything — including local CV extraction, matching, pre-verified DNS MX snapshot data, `.eml` test downloads, and `mailto:` self-testing — works with zero backend.

### Run automated verification tests

```bash
npm test
```

Runs `scripts/test.mjs` to verify zero secrets/API keys, 22-startup dataset & MX snapshot integrity, pure-JS `.txt`/`.docx`/`.pdf` CV parsing, Methodology headings, and UI flow.

### Re-run the DNS MX verification script

```bash
node scripts/verify-emails.mjs
```

Queries live `MX`, `SPF`, and `DMARC` records for all 22 startup domains and refreshes `data/mx-verification.json` and `data/mx-snapshot.js`.

---

## End-to-End Flow

1. **Add your background (`My background`)**: Upload a `.txt`, `.md`, `.docx`, or text-based `.pdf` CV — or paste resume text — to extract **education, past companies, skills, and interests** locally in your browser.
2. **Discover ranked startups (`Discover`)**: Filter and search 22 curated Indian startups ranked dynamically by overlap with your extracted facts, alumni/company network, city, and stage preference.
3. **Inspect founder profile**: Click any startup to open the founder drawer with verified **education, past companies, founding story, match breakdown, and DNS MX/SPF/DMARC verification details**.
4. **Review & safe test-send (`Drafts`)**: Switch between 3 tones (*Builder-to-Builder*, *Concise & Direct*, *Curious & Warm*), inspect the grounded facts referenced, edit freely, and run a **Safe Test Send to Yourself** (`mailto:` to your own email, `.eml` download, or companion server `.eml` save in `outbox-test/`). Real founders are never emailed.
5. **Track outreach (`Outreach`)**: Manage statuses (`Test Sent`, `Follow-up`, `Replied`, `Coffee Chat`, `Archived`), reply rates, and next-step notes.

---

## Repository Structure

| File / Folder | Purpose |
|---|---|
| `index.html`, `styles.css`, `app.js` | Main UI, accessible `<dialog>` drawers, deterministic multi-factor matcher, email composer, and outreach tracker |
| `cv-parser.js` | Client-side CV text & fact extractor (`.txt`, `.md`, `.docx`, text `.pdf`) using browser `DecompressionStream` |
| `data/startups.js` | 22 curated Indian startups with verified founder backgrounds |
| `data/mx-snapshot.js` & `data/mx-verification.json` | Pre-verified DNS MX/SPF/DMARC snapshot for all 22 startup domains |
| `scripts/verify-emails.mjs` | Standalone Node.js DNS MX/SPF/DMARC verifier |
| `scripts/test.mjs` | Zero-dependency automated test suite (`npm test`) |
| `server.js` | Zero-dependency companion HTTP server with `/api/verify-domain` and safety-locked `/api/test-send` |
| `METHODOLOGY.md` | Complete Methodology Doc covering all 9 required sections |

---

## Key Design Decisions

- **Zero API keys, zero `npm install`**: runs as a plain static site or with `node server.js`
- **Local-first**: CV parsing, profile storage (`localStorage`), and email drafting happen entirely in the browser
- **Safety-locked test sends**: the companion server rejects any send target that is not the user's own profile email (HTTP 403)
- **Deterministic matching**: explainable multi-factor scoring (skills overlap, alumni/company network, city, stage) — no black-box LLM calls

---

## Assignment Context

Built for the **Proofr Founding Full-Stack Tech. Internship** assignment. See `METHODOLOGY.md` for the full write-up covering approach, data sourcing, email-finding method, matching logic, tools used, tech stack, costs, limitations, and product roadmap.
