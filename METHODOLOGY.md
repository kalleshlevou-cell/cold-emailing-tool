# Orbit — Methodology Document

> Copy-ready for Google Docs. The headings below follow the exact order requested in the assignment brief.

---

## Approach

Cold-emailing founders only works when a candidate leads with genuine common ground rather than generic volume. Looking at Mapped (`mpped.com`) and Backdoor AI, the core value isn't "AI writing spam faster"—it's compressing the friction between **knowing your own story**, **identifying the small subset of founders where your background actually matters**, **seeing who the founder is before writing**, and **sending a short, verifiable note**.

From the minimal brief, I designed **Orbit** around the five-step loop end-to-end:

1. **Add your background (`My background`)**: Upload a CV (`.txt`, `.md`, `.docx`, or text-based `.pdf`), paste resume text, or click **Load sample CV & extract**. Orbit extracts structured facts locally—**education, past companies, skills, and interests**—alongside quick preference answers (target role, preferred stage, city, portfolio URL).
2. **Find the right people (`Discover`)**: Ranks a curated pool of **22 Indian startups** with match percentages, specific relevance reasons, live search-term highlighting, and category/stage filters.
3. **Profile view (Slide-over Founder Drawer)**: Shows each founder's **verified education, prior companies, founding story, visual score-breakdown bars, company context**, and a **live/snapshot DNS MX email-verification card**.
4. **Review and send emails (`Drafts` + `Safe Test Send`)**: Generates a concise (80–140 word), 3-tone cold email built strictly from overlapping user and founder facts, includes a **"Why this email works"** explainer and grounded-facts strip, and provides a **safety-locked Test Send to Yourself** (`mailto:` to your own email, `.eml` download, or companion server `.eml` preview in `outbox-test/`). Real founders are never emailed.
5. **Track outreach (`Outreach`)**: A responsive local pipeline tracker with KPIs (test sends, follow-ups queued, replies/chats, response rate), status updates, **follow-up date scheduling with overdue badges**, editable next-step notes, and **one-click CSV export**.
6. **Productivity polish**: Supports dark/light theme persistence, accessible `<dialog>` modals, and keyboard shortcuts (`d`, `w`, `o`, `p`, `?`).

---

## Data sourcing

Instead of scraping a directory blindly or using stale synthetic records, I manually curated and cross-verified a **22-startup Indian database** (`data/startups.js`) biased toward teams an ambitious early-career engineer or product builder in India would genuinely want to join:

- **Mix of stages & sectors**: High-velocity AI & Foundation Model teams (*Sarvam AI, Composio, Emergent, Neysa*), Developer Tools & Open Source (*Hasura, Appsmith, Postman, BrowserStack*), B2B SaaS (*Rocketlane, Sprinto, Darwinbox*), Fintech & API Infra (*Setu, Smallcase, Groww, Razorpay, Zerodha, CRED*), and DeepTech / Consumer (*Pixxel, Agnikul Cosmos, Ather Energy, Ultrahuman, Zepto*).
- **Sourcing method**: Cross-referenced official company websites, Y Combinator / accelerator directories, public founder interviews, Wikipedia, and Indian tech press (Forbes India, Inc42, Entrackr).
- **Criteria for "startups I'd want to work at"**: High technical or product craft, founder-led engineering culture, clear category ownership, and real early-stage / growth learning density (e.g., repeat founders like Konotor→Freshworks, Recruiterbox→Sprinto, Runnr→Zomato, Dunzo→Emergent, Netmagic→Neysa, or deep campus/open-source roots like AI4Bharat, SDSLabs, and IIT Madras Research Park).
- **Data hygiene**: Every entry separates `founderBackground` (`education`, `pastCompanies`, `summary`, `highlights`) from company `signals` and includes explicit `source` attribution.

---

## Email-finding method

During the assignment, Orbit **never stores raw personal founder emails or emails real founders**. Instead, it implements and demonstrates the exact **discovery + verification pipeline** that powers founder email finding in production:

### 1. Step-by-step discovery & verification pipeline

1. **Domain resolution**: Normalize each startup's canonical website domain (e.g., `sarvam.ai`, `composio.dev`, `emergent.sh`).
2. **Public first-party check**: Check official team/contact/press/careers pages and public GitHub commits or founder blogs before falling back to pattern inference.
3. **Pattern permutation**: Generate ranked corporate email patterns from the founder's name and domain:
   - Priority 1 (~70–75% of early-stage startups): `{first}@{domain}` (e.g., `soham@composio.dev`)
   - Priority 2 (~15–20%): `{first}.{last}@{domain}`
   - Priority 3 (~5–10%): `{f}{last}@{domain}` or `{first}{l}@{domain}`
4. **DNS MX, SPF & DMARC verification (implemented & executed)**: Using Node.js `node:dns/promises` (`scripts/verify-emails.mjs` and live `/api/verify-domain`), Orbit queries `MX`, `TXT` (SPF), and `_dmarc` records for every domain and classifies the mail provider (`Google Workspace`, `Microsoft 365`, `Zoho Mail`, etc.).
   - **Live test result on our 22-startup sample**: **22/22 domains** resolved valid MX records (`20` Google Workspace, `2` Microsoft 365; `22/22` SPF valid; `21/22` DMARC valid).
5. **Mailbox-level verification (in production)**:
   - Open a non-sending SMTP handshake (`EHLO` → `MAIL FROM` → `RCPT TO`) via port 25 from a clean verification IP, plus a **catch-all probe** (`random-nonexistent-string@domain`) to detect accept-all servers.
   - If the domain is catch-all (common on Google Workspace startups), cross-check via public Gravatar/Google Workspace/GitHub commit email hashes or a commercial waterfall API rather than risking a hard bounce.

### 2. Cost per 1,000 founders

| Approach | How it works | Estimated Cost / 1,000 Founders | Trade-off |
| :--- | :--- | :--- | :--- |
| **A. DIY Hybrid (Implemented base + SMTP worker)** | Public domain/GitHub OSINT + DNS MX/SPF check + self-hosted SMTP `RCPT TO` & catch-all probe on a $6/mo VPS + fallback API only for catch-alls (~30% of domains at $0.015/hit) | **~$4.50 – $8.00 USD** (~₹380 – ₹670) | Lowest unit cost; requires managing IP reputation for port-25 SMTP probes and manual fallback on catch-alls. |
| **B. Waterfall Commercial APIs** | Sequential lookup across Apollo/Hunter/Prospeo (~$0.015–$0.04/found email) + bulk verification via MillionVerifier/ZeroBounce (~$0.002–$0.005/check) | **~$17.00 – $45.00 USD** (~₹1,420 – ₹3,750) | Fast, zero infra maintenance, ~70–85% verified coverage on Indian startups; higher per-lead cost. |
| **C. Manual public-inbox pilot** | Research `careers@`, `founders@`, or public founder handles manually | **$0** (staff/founder time only) | Safe and free for <100 targets; does not scale. |

---

## Matching and personalisation

### Matching & ranking (`scoreStartup`)
Rather than calling an opaque LLM on every keystroke, Orbit uses a **deterministic, explainable multi-factor scorer** (0–98 scale):
- **Skills & Domain Overlap (up to 34 pts)**: Tokenizes user skills, experience, interests, and goals with a domain synonym expansion map (`frontend` → `react/javascript/typescript`, `genai` → `ai/llm/consumer ai/python`, `backend` → `api/sql/infrastructure`) and matches against each startup's curated signals.
- **Founder & Alumni Background Overlap (up to 20 pts)**: Compares the user's `education` and `pastCompanies` against the founder's `education`, `pastCompanies`, and `highlights` (surfacing shared IIT/BITS/IIM networks or alumni ecosystems like Flipkart, Razorpay, Zomato, or Freshworks).
- **City & Stage Preference (up to 18 pts)**: Boosts startups matching the user's preferred hub (`Bengaluru`, `Mumbai`, `Chennai`, `Hyderabad`) and preferred stage (`Series A`, `Series B`, `Growth`, `Bootstrapped`).
- **Explainability**: Returns explicit reason chips (`Overlap: IIT Bombay`, `Shared: ai, python`, `In Bengaluru`) so the candidate immediately sees *why* a founder is ranked #1.

### Grounded personalisation
To prevent "AI-sounding" flattery or hallucinated facts:
- Draft synthesis (`buildDraftText`) pulls **only** from verified fields present in the user's profile and the selected startup's `founderBackground` + `description`.
- Every draft enforces a **short 80–140 word structure**: *(1) Specific shared hook → (2) Concrete proof-of-work + optional portfolio link → (3) Low-friction 15-minute ask + easy out*.
- A **"Common ground referenced"** audit strip sits directly below the editor, and a **3-tone toggle** (*Builder-to-Builder*, *Concise & Direct*, *Curious & Warm*) lets candidates adjust voice without inventing facts.

---

## Tools and AI used

- **AI Coding Assistant**: Built iteratively using Antigravity (Gemini) for research synthesis, UI/UX refinement, pure-JS `.docx`/`.pdf` parsing logic, and accessibility compliance against modern web standards (`<dialog>`, `<search>`, `@container` responsive tables).
- **Runtime & Verification**: **Zero external AI API keys**. Zero paid APIs.
- **Open Web Standards & Node Built-ins**:
  - Browser `File` API + `DecompressionStream` (`deflate` / `deflate-raw`) for local `.docx` and `.pdf` extraction.
  - Browser `localStorage` for workspace persistence.
  - Node.js `v22` built-ins (`node:dns/promises`, `node:http`, `node:fs/promises`) for real DNS MX/SPF/DMARC verification and optional local `.eml` test-send preview.

---

## Tech stack and architecture

- **Frontend**: Dependency-free HTML5 (`index.html`), modern CSS3 (`styles.css` with CSS custom properties, `@container` queries, and native `dialog:modal` styling), and modular vanilla JS (`cv-parser.js`, `app.js`).
- **Data Layer**:
  - `data/startups.js`: 22 curated Indian startups + founder backgrounds.
  - `data/mx-snapshot.js`: Pre-verified DNS MX/SPF/DMARC snapshot generated by `scripts/verify-emails.mjs`, allowing the app to run **100% statically** on GitHub Pages, Vercel, or Netlify.
- **Optional Companion Server (`server.js`)**: Zero-dependency Node.js server (`npm start` / `node server.js`) that serves the app on `http://127.0.0.1:4173` and adds two live endpoints:
  - `GET /api/verify-domain?domain=...`: Live DNS MX, SPF, and DMARC checks from the UI.
  - `POST /api/test-send`: Safety-locked endpoint (rejects non-user recipients with HTTP 403) that writes an RFC-5322 `.eml` preview file to `outbox-test/`.
- **Automated Verification (`npm test`)**: `scripts/test.mjs` validates zero API keys/secrets in the repo, 22-startup dataset & MX snapshot integrity, the 9 required Methodology headings, `.txt`/`.docx`/`.pdf` extraction via `DecompressionStream`, and end-to-end UI rendering.

**Why this stack?** Zero build step, zero `npm install` bloat, instant startup, works both as a static hosted site and with live local DNS verification, and trivial for any reviewer to audit line by line.

---

## Costs

- **Assignment / Prototype Runtime Cost**: **$0/month** (runs statically in the browser or locally on Node.js; zero LLM inference cost, zero database cost, zero third-party API keys).
- **Hosted Demo Cost**: **$0/month** on GitHub Pages / Cloudflare Pages / Vercel Hobby.
- **At Scale (10,000 active candidates, 50,000 founder outreaches/month)**:
  - **Hosting + Postgres + Queue (Supabase/Neon + Worker)**: ~$25–$50/month.
  - **Email Enrichment & Verification**: ~$4.50–$8.00 per 1,000 new founders added to the shared canonical graph (amortized across users—once a founder's email is verified, 1,000 candidates don't pay to re-verify it).
  - **LLM Personalization (if upgraded to small open-weights / Gemini Flash-Lite)**: ~$0.05–$0.15 per 1,000 drafts (~$5/month for 50k drafts) using short 500-token grounded prompts.
  - **Sending Infrastructure**: Free via **user's own Gmail/Outlook OAuth** (`gmail.send` scope), which improves deliverability and eliminates shared-IP warmup costs.

---

## Limitations and trade-offs

1. **Sample size (22 startups vs. thousands)**: I prioritized verified founder histories, real MX checks, and high-craft companies over dumping 500 unverified Crunchbase rows.
2. **Client-side PDF parsing edge cases**: Pure-JS PDF extraction via `DecompressionStream` handles standard text-based PDFs, `.docx`, `.txt`, and `.md`, but scanned image-only PDFs or custom CMap-encoded fonts require pasting the CV text directly (which is supported inline).
3. **DNS MX vs. SMTP mailbox verification**: Node's `dns/promises` verifies domain MX, SPF, DMARC, and mail provider (`Google Workspace` / `Microsoft 365`), but does not open outbound port-25 SMTP sockets from residential/sandboxed networks (many ISPs block port 25).
4. **No live Gmail OAuth sending**: Deliberately omitted both for zero-API-key simplicity and to prevent accidental sends to real founders during evaluation.
5. **Deterministic matching vs. semantic embeddings**: Keyword + synonym expansion is instant and 100% explainable, though it can miss nuanced phrasing that a local embedding model (e.g., `all-MiniLM-L6-v2` via Transformers.js) would catch.

---

## Beyond the product (brownie points)

If I were owning Orbit from here—especially in Proofr's ecosystem at the intersection of **careers, startups, and distribution**:

1. **Product additions beyond the reference workflow**:
   - **Freshness & Intent Signals**: Surface real-time triggers from a startup's public footprint—new funding announcements, recent engineering blog posts, newly opened GitHub repos, or hiring tweets from the founder—so the email hook is *why today*, not just *who you are*.
   - **Proof-of-Work Snippets**: Let candidates attach a 1-line live metric or GitHub/Loom link tailored to each startup rather than a generic resume PDF.
   - **Gmail/Outlook OAuth + Smart Throttling**: Send directly from the user's real inbox with automatic thread-reply detection (moving rows to `Replied` automatically) and strict daily caps (max 8–10 thoughtful emails/day) + polite 1-click follow-up bumps after 4 business days.
   - **Warm-Intro Path Finder**: Highlight when a candidate's past company or college alumni already works at the target startup (1st/2nd-degree warm path beats cold email 5×).

2. **Engineering for scale**:
   - **Shared Canonical Graph**: Separate a centrally maintained `Company → Founder → VerifiedEmail → Signals` graph (refreshed weekly via Crunchbase/YC/MCA/company-page diffs + waterfall verification) from per-user private workspaces so verification costs amortize across all users.
   - **Hybrid Retrieval**: Combine `pgvector` embeddings (`bge-small` / `MiniLM`) for semantic background matching with structured filters (city, stage, alumni) and deterministic claim-checking before any LLM-generated sentence is shown.
   - **Deliverability & Anti-Spam Guardrails**: Domain-level cooldowns so 50 candidates don't email the same founder on the same morning (queueing or nudging toward other co-founders/hiring leads, plus instant one-click founder opt-out/suppression).

3. **Direction as Founder / Product Owner**:
   - Cold-email tools often devolve into a "race to the bottom" where everybody sends identical AI templates and founders stop reading cold emails altogether.
   - The real moat isn't generating text—it's **curated signal + mutual trust**. By pairing Proofr's vetted talent community with startup hiring signals, Orbit can evolve from a one-player cold-email utility into a **two-sided "Proof-First Intro" network**: candidates send concise, verified, proof-backed pitches, and founders who reply once get a clean digest of top-matched builders without noisy job-board spam.
