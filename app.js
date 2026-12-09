(() => {
  "use strict";

  const STORAGE_KEY = "orbit-workspace-v2";
  const startups = window.STARTUPS || [];
  const mxSnapshot = window.MX_SNAPSHOT || {};

  const defaultProfile = {
    name: "Aarav Mehta",
    email: "aarav.mehta@example.com",
    education: "B.Tech Computer Science, IIT Bombay",
    pastCompanies: "Razorpay (Intern), SDSLabs",
    experience: "Full-stack product engineering intern — shipped internal workflow automation and LLM evaluation scripts.",
    skills: "JavaScript, TypeScript, React, Python, LLMs, SQL, Product Management",
    interests: "Consumer AI, AI Infrastructure, Developer Tools, Fintech, Early-stage teams",
    location: "Bengaluru",
    preferredStage: "Series A",
    targetRole: "Founding Engineer",
    portfolioUrl: "https://github.com/aarav-demo",
    goals: "Looking for a high-ownership founding-engineer role at an early-stage Indian startup."
  };

  const emptyState = {
    profile: defaultProfile,
    drafts: [],
    outreach: [],
    cvName: "",
    liveMx: {}
  };

  let state = loadState();
  let currentView = "discover";
  let searchTerm = "";
  let categoryFilter = "All categories";
  let stageFilter = "All stages";
  let activeDraftId = null;
  let serverOnline = false;
  let cvPasteDraft = "";
  let cvPasteOpen = false;
  let uploadNotice = { text: "", error: false };

  const root = document.getElementById("view-root");
  const founderDialog = document.getElementById("founder-dialog");
  const testSendDialog = document.getElementById("test-send-dialog");
  const aboutDialog = document.getElementById("about-dialog");
  const shortcutsModal = document.getElementById("shortcuts-modal");

  // ── Feature 6: Dark mode init ──
  (function initTheme() {
    const saved = localStorage.getItem("orbit-theme");
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = saved || (prefersDark ? "dark" : "light");
    if (theme === "dark") document.documentElement.setAttribute("data-theme", "dark");
    const btn = document.getElementById("dark-toggle");
    if (btn) btn.textContent = theme === "dark" ? "☀️" : "🌙";
  })();

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!saved || typeof saved !== "object") return JSON.parse(JSON.stringify(emptyState));
      return {
        profile: { ...defaultProfile, ...(saved.profile || {}) },
        drafts: Array.isArray(saved.drafts) ? saved.drafts : [],
        outreach: Array.isArray(saved.outreach) ? saved.outreach : [],
        cvName: typeof saved.cvName === "string" ? saved.cvName : "",
        liveMx: saved.liveMx && typeof saved.liveMx === "object" ? saved.liveMx : {}
      };
    } catch {
      return JSON.parse(JSON.stringify(emptyState));
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast("Browser storage is full or unavailable; changes may not persist.", true);
    }
    updateNavigation();
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
  }

  // ── Feature 1: highlight helper ──
  function highlightText(el, query) {
    if (!query) return;
    const text = el.textContent;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(${escaped})`, "gi");
    const parts = text.split(regex);
    el.textContent = "";
    parts.forEach((part, idx) => {
      if (idx % 2 === 1) {
        const mark = document.createElement("mark");
        mark.textContent = part;
        el.appendChild(mark);
      } else if (part) {
        el.appendChild(document.createTextNode(part));
      }
    });
  }

  function initials(value) {
    return String(value || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || "")
      .join("")
      .toUpperCase();
  }

  function splitCsv(text) {
    return String(text || "")
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const SYNONYM_MAP = {
    frontend: ["react", "javascript", "typescript", "product", "design"],
    backend: ["python", "api", "sql", "infrastructure", "engineering", "graphql"],
    fullstack: ["react", "javascript", "python", "api", "product"],
    genai: ["ai", "llm", "consumer ai", "ai agents", "python"],
    ml: ["ai", "python", "data", "mlops", "research"],
    "ai infra": ["ai", "infrastructure", "mlops", "cloud", "ai agents"],
    devtools: ["developer tools", "api", "open source", "engineering"]
  };

  function expandProfileTokens() {
    const raw = [
      state.profile.education,
      state.profile.pastCompanies,
      state.profile.experience,
      state.profile.skills,
      state.profile.interests,
      state.profile.location,
      state.profile.preferredStage,
      state.profile.targetRole,
      state.profile.goals
    ].join(" ").toLowerCase();

    const tokens = new Set(raw.match(/[a-z][a-z0-9+#.-]{1,}/g) || []);
    for (const [key, expansions] of Object.entries(SYNONYM_MAP)) {
      if (raw.includes(key)) {
        expansions.forEach((item) => tokens.add(item));
      }
    }
    return { raw, tokens };
  }

  function scoreStartup(company) {
    const { raw, tokens } = expandProfileTokens();
    const signals = company.signals || [];
    const sharedSignals = [];

    for (const sig of signals) {
      const lowerSig = sig.toLowerCase();
      if (raw.includes(lowerSig) || tokens.has(lowerSig)) {
        sharedSignals.push(sig);
      }
    }

    const founderBg = company.founderBackground || {};
    const founderCorpus = [
      founderBg.education || "",
      ...(founderBg.pastCompanies || []),
      ...(founderBg.highlights || [])
    ].join(" ").toLowerCase();

    const sharedBackground = [];
    const eduItems = splitCsv(state.profile.education);
    const companyItems = splitCsv(state.profile.pastCompanies);

    for (const item of [...eduItems, ...companyItems]) {
      const normalized = item.toLowerCase().replace(/\(.*?\)/g, "").trim();
      const keywords = normalized.split(/\s+/).filter((w) => w.length > 2 && !["b.tech", "tech", "intern", "university", "institute", "college"].includes(w));
      if (keywords.length && keywords.some((kw) => founderCorpus.includes(kw))) {
        sharedBackground.push(item);
      }
    }
    if (raw.includes("iit") && founderCorpus.includes("iit") && !sharedBackground.some((s) => /iit/i.test(s))) {
      sharedBackground.push("IIT alumni ecosystem");
    }
    if (raw.includes("bits") && founderCorpus.includes("bits")) {
      sharedBackground.push("BITS Pilani network");
    }

    const prefCity = String(state.profile.location || "").toLowerCase().trim();
    const cityFit = prefCity && company.location.toLowerCase().includes(prefCity);

    const prefStage = String(state.profile.preferredStage || "").toLowerCase().trim();
    const stageFit = prefStage && prefStage !== "any" && company.stage.toLowerCase().includes(prefStage);

    const domainPoints = Math.min(34, sharedSignals.length * 8);
    const backgroundPoints = Math.min(20, sharedBackground.length * 12);
    const cityPoints = cityFit ? 10 : 0;
    const stagePoints = stageFit ? 8 : 0;
    const base = 26;
    const score = Math.min(98, base + domainPoints + backgroundPoints + cityPoints + stagePoints);

    const reasons = [];
    if (sharedBackground.length) reasons.push(`Overlap: ${sharedBackground[0]}`);
    if (sharedSignals.length) reasons.push(`Shared: ${sharedSignals.slice(0, 2).join(", ")}`);
    if (cityFit) reasons.push(`In ${company.location}`);
    if (stageFit) reasons.push(`${company.stage} stage`);
    if (!reasons.length) reasons.push(`${company.category} · ${company.location}`);

    return {
      score,
      reasons,
      primaryReason: reasons.slice(0, 2).join(" · "),
      sharedSignals: sharedSignals.slice(0, 4),
      sharedBackground: sharedBackground.slice(0, 3),
      cityFit,
      stageFit
    };
  }

  function sortedCompanies() {
    return startups
      .map((company) => ({ ...company, match: scoreStartup(company) }))
      .filter((company) => {
        const query = searchTerm.toLowerCase().trim();
        const bg = company.founderBackground || {};
        const searchable = [
          company.name,
          company.founder,
          company.coFounders,
          company.category,
          company.location,
          company.stage,
          company.description,
          bg.education,
          ...(bg.pastCompanies || []),
          ...(company.signals || [])
        ].join(" ").toLowerCase();

        const matchesQuery = !query || searchable.includes(query);
        const matchesCat = categoryFilter === "All categories" || company.category === categoryFilter;
        const matchesStage = stageFilter === "All stages" || company.stage === stageFilter;
        return matchesQuery && matchesCat && matchesStage;
      })
      .sort((a, b) => b.match.score - a.match.score || a.name.localeCompare(b.name));
  }

  function companyById(id) { return startups.find((c) => c.id === id); }
  function draftFor(companyId) { return state.drafts.find((d) => d.companyId === companyId); }
  function getMxInfo(company) {
    return state.liveMx[company.id] || mxSnapshot[company.id] || {
      domain: company.domain,
      mxValid: null,
      provider: "Snapshot pending",
      patterns: [`{first}@${company.domain}`, `{first}.{last}@${company.domain}`]
    };
  }

  function profileCompletion() {
    const required = ["name", "email", "education", "experience", "skills", "interests"];
    return Math.round((required.filter((k) => String(state.profile[k] || "").trim()).length / required.length) * 100);
  }

  function updateNavigation() {
    document.getElementById("discover-count").textContent = startups.length;
    document.getElementById("draft-count").textContent = state.drafts.length;
    document.getElementById("outreach-count").textContent = state.outreach.length;
    document.getElementById("sidebar-name").textContent = state.profile.name || "Your profile";
    document.getElementById("sidebar-role").textContent = state.profile.targetRole || "Candidate";
    document.getElementById("sidebar-avatar").textContent = initials(state.profile.name);
    document.querySelectorAll(".nav-link").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === currentView);
    });
    const labels = {
      discover: "Discover",
      drafts: "Drafts",
      outreach: "Outreach",
      profile: "My background"
    };
    document.getElementById("breadcrumb-current").textContent = labels[currentView] || "Discover";
  }

  function showToast(message, warning = false) {
    const region = document.getElementById("toast-region");
    const node = document.createElement("div");
    node.className = `toast${warning ? " warning" : ""}`;
    node.textContent = message;
    region.appendChild(node);
    window.setTimeout(() => node.remove(), 3800);
  }

  function switchView(view) {
    currentView = view;
    const sidebar = document.getElementById("sidebar");
    sidebar.classList.remove("open");
    document.getElementById("mobile-menu").setAttribute("aria-expanded", "false");
    updateNavigation();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function companyMark(company, small = false) {
    return `<span class="company-mark${small ? " small-mark" : ""}" style="color:${escapeHtml(company.color)};background:${escapeHtml(company.color)}18" aria-hidden="true">${escapeHtml(company.mark)}</span>`;
  }

  function render() {
    if (currentView === "discover") renderDiscover();
    else if (currentView === "drafts") renderDrafts();
    else if (currentView === "outreach") renderOutreach();
    else renderProfile();
  }

  function renderDiscover() {
    const companies = sortedCompanies();
    const completion = profileCompletion();
    const categories = ["All categories", ...new Set(startups.map((c) => c.category))];
    const stages = ["All stages", ...new Set(startups.map((c) => c.stage))];

    root.innerHTML = `
      <section class="page-heading">
        <div>
          <div class="eyebrow">Curated Indian Startups · Ranked for you</div>
          <h1>Find founders worth writing to.</h1>
          <p>22 hand-sourced Indian startups ranked by overlap with your background, skills, and goals.</p>
        </div>
        <div class="heading-actions">
          <button type="button" class="button secondary" data-action="profile">✎ &nbsp; Edit background</button>
        </div>
      </section>

      <button type="button" class="profile-strip" data-action="profile">
        <span class="avatar avatar-user" aria-hidden="true">${escapeHtml(initials(state.profile.name))}</span>
        <span class="profile-strip-copy">
          <strong>${escapeHtml(state.profile.name || "Your profile")} <span style="font-weight:400;color:var(--subtle)">· ${escapeHtml(state.profile.education || "Add education")}</span></strong>
          <span>${escapeHtml(state.profile.interests || "Add your interests & skills to personalize ranking.")}</span>
        </span>
        <span class="profile-meter" aria-hidden="true"><span style="width:${completion}%"></span></span>
        <span class="profile-completion">${completion}% complete</span>
      </button>

      <div class="discover-layout">
        <section class="results-panel" aria-label="Ranked Indian startups and founders">
          <search>
            <form class="search-row" id="discover-search-form">
              <label class="search-box" for="startup-search">
                <span aria-hidden="true">⌕</span>
                <input id="startup-search" type="search" placeholder="Search startups, founders, alumni (e.g. IIT Bombay, AI, fintech)" value="${escapeHtml(searchTerm)}" aria-label="Search startups and founders">
              </label>
              <select class="select-control" id="category-filter" aria-label="Filter by category">
                ${categories.map((cat) => `<option${cat === categoryFilter ? " selected" : ""}>${escapeHtml(cat)}</option>`).join("")}
              </select>
              <select class="select-control" id="stage-filter" aria-label="Filter by stage">
                ${stages.map((st) => `<option${st === stageFilter ? " selected" : ""}>${escapeHtml(st)}</option>`).join("")}
              </select>
            </form>
          </search>

          <div class="results-subhead">
            <strong>${companies.length} ${companies.length === 1 ? "startup" : "startups"} matched</strong>
            <span>Click any row to inspect founder background &amp; MX verification</span>
          </div>

          <div class="startup-list">
            ${companies.length ? companies.map((company) => `
              <article class="startup-row" data-company="${escapeHtml(company.id)}" tabindex="0" role="button" aria-label="Inspect ${escapeHtml(company.founder)} at ${escapeHtml(company.name)}">
                ${companyMark(company)}
                <div class="startup-main">
                  <div class="startup-title">
                    <strong>${escapeHtml(company.name)}</strong>
                    <span class="category-tag">${escapeHtml(company.category)}</span>
                    <span class="stage-tag">${escapeHtml(company.stage)}</span>
                  </div>
                  <div class="founder-line">${escapeHtml(company.founder)} · ${escapeHtml(company.role)} · ${escapeHtml(company.location)}</div>
                  <div class="startup-desc">${escapeHtml(company.description)}</div>
                </div>
                <div class="startup-right">
                  <span class="match-score"><span aria-hidden="true">✳</span> ${company.match.score}% fit</span>
                  <span class="match-reason">${escapeHtml(company.match.primaryReason)}</span>
                </div>
              </article>
            `).join("") : `<div class="empty-state">No startups match that filter. Try clearing the search or choosing "All categories".</div>`}
          </div>
        </section>

        <aside class="side-panel" aria-label="Matching explanation">
          <h3>How ranking works</h3>
          <div class="match-note">
            <div>✳ &nbsp; Active profile signals</div>
            <strong>${escapeHtml(state.profile.targetRole || "Builder")} · ${escapeHtml(state.profile.location || "India")}</strong>
            <p>Deterministic, explainable scoring compares your extracted education, past companies, skills, interests, and stage preference against each startup and founder.</p>
          </div>
          <div class="signal-list">
            <div class="signal-item"><span>Skills &amp; domain overlap</span><span>34%</span></div>
            <div class="signal-item"><span>Alumni &amp; company overlap</span><span>20%</span></div>
            <div class="signal-item"><span>Location &amp; stage fit</span><span>18%</span></div>
            <div class="signal-item"><span>Curated pool baseline</span><span>28%</span></div>
          </div>
          <div class="data-note">
            <strong>Email verification ready:</strong> All 22 startup domains include DNS MX, SPF &amp; DMARC inspection. Real founders are never emailed in this assignment demo.
          </div>
        </aside>
      </div>
    `;

    document.getElementById("discover-search-form").addEventListener("submit", (e) => e.preventDefault());
    document.getElementById("startup-search").addEventListener("input", (event) => {
      searchTerm = event.target.value;
      const cursor = event.target.selectionStart;
      renderDiscover();
      const input = document.getElementById("startup-search");
      input.focus();
      if (typeof cursor === "number") input.setSelectionRange(cursor, cursor);
    });
    document.getElementById("category-filter").addEventListener("change", (event) => {
      categoryFilter = event.target.value;
      renderDiscover();
    });
    document.getElementById("stage-filter").addEventListener("change", (event) => {
      stageFilter = event.target.value;
      renderDiscover();
    });

    // ── Feature 1: apply highlights after render ──
    if (searchTerm.trim()) {
      root.querySelectorAll(".startup-row").forEach((row) => {
        const nameEl = row.querySelector(".startup-title strong");
        const founderEl = row.querySelector(".founder-line");
        const descEl = row.querySelector(".startup-desc");
        if (nameEl) highlightText(nameEl, searchTerm.trim());
        if (founderEl) highlightText(founderEl, searchTerm.trim());
        if (descEl) highlightText(descEl, searchTerm.trim());
      });
    }
  }

  function renderFactsPreviewHtml(profileObj) {
    const extractedSkills = splitCsv(profileObj.skills);
    const extractedInterests = splitCsv(profileObj.interests);
    const extractedCompanies = splitCsv(profileObj.pastCompanies);
    return `
      <div class="fact-group">
        <h4>Education</h4>
        <div class="fact-chips">
          ${profileObj.education ? `<span class="fact-chip highlight">${escapeHtml(profileObj.education)}</span>` : `<span class="fact-chip">Not set</span>`}
        </div>
      </div>
      <div class="fact-group">
        <h4>Past companies</h4>
        <div class="fact-chips">
          ${extractedCompanies.length ? extractedCompanies.map((c) => `<span class="fact-chip">${escapeHtml(c)}</span>`).join("") : `<span class="fact-chip">None detected</span>`}
        </div>
      </div>
      <div class="fact-group">
        <h4>Skills (${extractedSkills.length})</h4>
        <div class="fact-chips">
          ${extractedSkills.length ? extractedSkills.map((s) => `<span class="fact-chip">${escapeHtml(s)}</span>`).join("") : `<span class="fact-chip">Add skills</span>`}
        </div>
      </div>
      <div class="fact-group">
        <h4>Interests (${extractedInterests.length})</h4>
        <div class="fact-chips">
          ${extractedInterests.length ? extractedInterests.map((i) => `<span class="fact-chip highlight">${escapeHtml(i)}</span>`).join("") : `<span class="fact-chip">Add interests</span>`}
        </div>
      </div>
    `;
  }

  function renderProfile() {
    const p = state.profile;

    root.innerHTML = `
      <section class="page-heading">
        <div>
          <div class="eyebrow">Step 1 · Your Background</div>
          <h1>Extract your facts &amp; preferences.</h1>
          <p>Upload a CV (.txt, .md, .docx, text .pdf) or paste resume text — everything stays local in your browser.</p>
        </div>
      </section>

      <div class="profile-grid">
        <section class="profile-card">
          <h2>Upload CV or edit details</h2>
          <p class="section-caption">We extract education, past companies, skills, and interests to rank founders and ground every draft.</p>

          <div class="upload-zone" id="upload-zone">
            <input id="cv-upload" type="file" accept=".txt,.md,.docx,.pdf">
            <label class="upload-label" for="cv-upload">
              <span class="upload-icon" aria-hidden="true">↑</span>
              <span>
                <strong>${state.cvName ? escapeHtml(state.cvName) : "Upload or drop CV (.txt, .md, .docx, text .pdf)"}</strong>
                <span>100% client-side parsing via File API &amp; browser DecompressionStream. Nothing is uploaded.</span>
              </span>
              <span class="button secondary small" style="margin-inline-start:auto">Choose file</span>
            </label>
            ${uploadNotice.text ? `<div class="upload-status${uploadNotice.error ? " error" : ""}" role="status">${escapeHtml(uploadNotice.text)}</div>` : ""}
          </div>

          <details class="paste-box" id="paste-box"${cvPasteOpen ? " open" : ""}>
            <summary>Or paste CV / LinkedIn text directly — or try a sample CV</summary>
            <div class="field" style="margin-top:10px">
              <label for="cv-paste">Resume or LinkedIn summary text</label>
              <textarea id="cv-paste" placeholder="Paste your resume bullets, education, past internships/companies, and skills here...">${escapeHtml(cvPasteDraft)}</textarea>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="button secondary small" id="extract-paste-btn">Extract facts from pasted text</button>
              <button type="button" class="button ghost small" id="load-sample-cv-btn">Load sample CV &amp; extract</button>
            </div>
          </details>

          <form id="profile-form" class="form-grid" novalidate>
            <div class="field">
              <label for="profile-name">Full name <span aria-hidden="true">*</span></label>
              <input id="profile-name" name="name" type="text" autocomplete="name" required value="${escapeHtml(p.name)}">
            </div>
            <div class="field">
              <label for="profile-email">Your email (for safe test sends)</label>
              <span class="field-hint" id="email-hint">Test sends are locked strictly to this address.</span>
              <input id="profile-email" name="email" type="email" autocomplete="email" aria-describedby="email-hint" value="${escapeHtml(p.email)}" placeholder="you@example.com">
            </div>
            <div class="field">
              <label for="profile-education">Education</label>
              <input id="profile-education" name="education" type="text" value="${escapeHtml(p.education)}" placeholder="e.g. B.Tech CS, IIT Bombay">
            </div>
            <div class="field">
              <label for="profile-pastCompanies">Past companies / organizations</label>
              <input id="profile-pastCompanies" name="pastCompanies" type="text" value="${escapeHtml(p.pastCompanies)}" placeholder="e.g. Razorpay, Flipkart, SDSLabs">
            </div>
            <div class="field">
              <label for="profile-targetRole">Target role</label>
              <select id="profile-targetRole" name="targetRole">
                ${["Founding Engineer", "Product Engineer", "AI / ML Engineer", "Product Manager", "Founder's Office / Growth", "Product Designer"].map((role) => `<option${role === p.targetRole ? " selected" : ""}>${role}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label for="profile-preferredStage">Preferred startup stage</label>
              <select id="profile-preferredStage" name="preferredStage">
                ${["Any", "Series A", "Series B", "Series C", "Growth", "Bootstrapped"].map((st) => `<option${st === p.preferredStage ? " selected" : ""}>${st}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label for="profile-location">Preferred city</label>
              <input id="profile-location" name="location" type="text" autocomplete="address-level2" value="${escapeHtml(p.location)}" placeholder="Bengaluru, Mumbai, Chennai...">
            </div>
            <div class="field">
              <label for="profile-portfolioUrl">Portfolio / GitHub / Proof of work URL</label>
              <input id="profile-portfolioUrl" name="portfolioUrl" type="url" autocomplete="url" value="${escapeHtml(p.portfolioUrl)}" placeholder="https://github.com/...">
            </div>
            <div class="field full">
              <label for="profile-skills">Skills (comma-separated)</label>
              <textarea id="profile-skills" name="skills">${escapeHtml(p.skills)}</textarea>
            </div>
            <div class="field full">
              <label for="profile-interests">Interests &amp; sectors (comma-separated)</label>
              <textarea id="profile-interests" name="interests">${escapeHtml(p.interests)}</textarea>
            </div>
            <div class="field full">
              <label for="profile-experience">Key experience &amp; shipped proof-of-work</label>
              <textarea id="profile-experience" name="experience">${escapeHtml(p.experience)}</textarea>
            </div>
            <div class="field full">
              <label for="profile-goals">What are you looking for?</label>
              <textarea id="profile-goals" name="goals">${escapeHtml(p.goals)}</textarea>
            </div>
            <div class="profile-actions full">
              <button type="button" class="button secondary" id="reset-demo-btn">Reset to sample profile</button>
              <button type="submit" class="button" id="save-profile">Save &amp; rank startups</button>
            </div>
          </form>
        </section>

        <aside class="profile-card" aria-label="Extracted profile facts">
          <h2>Extracted facts</h2>
          <p class="section-caption">Live summary used for matching and personalizing emails.</p>
          <div class="privacy-info">Stored only in your browser's <code>localStorage</code>. No external LLM API key is used.</div>
          <div class="facts-preview" id="facts-preview">
            ${renderFactsPreviewHtml(p)}
          </div>
        </aside>
      </div>
    `;

    const uploadZone = document.getElementById("upload-zone");
    const cvInput = document.getElementById("cv-upload");
    const pasteBox = document.getElementById("paste-box");
    const pasteTextarea = document.getElementById("cv-paste");
    const profileForm = document.getElementById("profile-form");

    cvInput.addEventListener("change", handleCVUpload);
    uploadZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      uploadZone.classList.add("drag-over");
    });
    uploadZone.addEventListener("dragleave", () => uploadZone.classList.remove("drag-over"));
    uploadZone.addEventListener("drop", async (e) => {
      e.preventDefault();
      uploadZone.classList.remove("drag-over");
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) await processUploadedFile(file);
    });

    pasteBox.addEventListener("toggle", () => {
      cvPasteOpen = pasteBox.open;
    });
    pasteTextarea.addEventListener("input", () => {
      cvPasteDraft = pasteTextarea.value;
    });

    document.getElementById("extract-paste-btn").addEventListener("click", handlePastedCV);
    document.getElementById("load-sample-cv-btn").addEventListener("click", () => {
      const sample = [
        "Riya Sharma",
        "riya.sharma@example.com",
        "https://github.com/riya-builds",
        "B.Tech Computer Science, IIT Madras (2025)",
        "Software Engineering Intern at Hasura — built GraphQL observability tooling and Python CLI helpers",
        "Skills: Python, TypeScript, React, SQL, GraphQL, LLMs, AI Agents, Docker",
        "Interests: AI Infrastructure, Developer Tools, Consumer AI, early-stage teams"
      ].join("\n");
      cvPasteOpen = true;
      cvPasteDraft = sample;
      const facts = window.CVParser.extractStructuredFacts(sample);
      applyExtractedFacts(facts, "Sample CV (IIT Madras)");
    });
    document.getElementById("reset-demo-btn").addEventListener("click", () => {
      state.profile = { ...defaultProfile };
      state.cvName = "";
      cvPasteDraft = "";
      uploadNotice = { text: "", error: false };
      persist();
      renderProfile();
      showToast("Restored sample profile.");
    });

    profileForm.addEventListener("input", () => {
      const liveData = Object.fromEntries(new FormData(profileForm).entries());
      const preview = document.getElementById("facts-preview");
      if (preview) preview.innerHTML = renderFactsPreviewHtml({ ...state.profile, ...liveData });
    });

    profileForm.addEventListener("submit", (e) => {
      e.preventDefault();
      saveProfile();
    });
  }

  function applyExtractedFacts(facts, sourceLabel) {
    const updated = { ...state.profile };
    if (facts.name) updated.name = facts.name;
    if (facts.email) updated.email = facts.email;
    if (facts.portfolioUrl) updated.portfolioUrl = facts.portfolioUrl;
    if (facts.education) updated.education = facts.education;
    if (facts.pastCompanies) updated.pastCompanies = facts.pastCompanies;
    if (facts.experience) updated.experience = facts.experience;
    if (facts.skills) updated.skills = facts.skills;
    if (facts.interests) updated.interests = facts.interests;
    state.profile = updated;
    if (sourceLabel) state.cvName = sourceLabel;
    uploadNotice = {
      text: `Extracted facts from ${sourceLabel || "CV"} — review below and click "Save & rank startups".`,
      error: false
    };
    persist();
    renderProfile();
    showToast("Facts extracted locally. Review fields and click Save & rank startups.");
  }

  async function processUploadedFile(file) {
    try {
      const facts = await window.CVParser.parseFile(file);
      applyExtractedFacts(facts, file.name);
    } catch (err) {
      const msg = err.message || "Could not parse this file. Try pasting your CV text below.";
      uploadNotice = { text: msg, error: true };
      cvPasteOpen = true;
      renderProfile();
      const pasteInput = document.getElementById("cv-paste");
      if (pasteInput) pasteInput.focus();
      showToast(msg, true);
    }
  }

  async function handleCVUpload(event) {
    const input = event.target;
    const file = input.files && input.files[0];
    if (!file) return;
    await processUploadedFile(file);
    input.value = "";
  }

  function handlePastedCV() {
    const raw = document.getElementById("cv-paste").value.trim();
    if (!raw) {
      showToast("Paste your resume or LinkedIn text first.", true);
      return;
    }
    cvPasteDraft = raw;
    cvPasteOpen = true;
    const facts = window.CVParser.extractStructuredFacts(raw);
    applyExtractedFacts(facts, "Pasted CV text");
  }

  function saveProfile() {
    const form = document.getElementById("profile-form");
    const data = new FormData(form);
    const next = Object.fromEntries(data.entries());
    if (!String(next.name || "").trim()) {
      showToast("Please enter your name before saving.", true);
      document.getElementById("profile-name").focus();
      return;
    }
    const emailVal = String(next.email || "").trim();
    if (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      showToast("Enter a valid email address (or leave it blank).", true);
      document.getElementById("profile-email").focus();
      return;
    }
    state.profile = { ...state.profile, ...next };
    uploadNotice = { text: "", error: false };
    persist();
    showToast("Background saved — startup rankings updated.");
    switchView("discover");
  }

  function buildDraftText(company, tone = "builder") {
    const match = scoreStartup(company);
    const userFirst = (state.profile.name || "there").trim().split(/\s+/)[0];
    const founderFirst = company.founder.split(/\s+/)[0];
    const founderBg = company.founderBackground || {};

    let commonHook = `I've been following ${company.name}'s work on ${company.description.split(",")[0].toLowerCase()}.`;
    if (match.sharedBackground.length) {
      commonHook = `As someone from ${match.sharedBackground[0]}, I've closely followed what you and the team have built at ${company.name}.`;
    } else if (founderBg.pastCompanies && founderBg.pastCompanies.length) {
      commonHook = `I've followed your journey from ${founderBg.pastCompanies[0].replace(/\s*\(.*?\)/, "")} to building ${company.name} — especially ${company.description.charAt(0).toLowerCase() + company.description.slice(1).split(".")[0]}.`;
    }

    const proof = state.profile.experience
      ? state.profile.experience.split("\n")[0].replace(/\.$/, "")
      : `building with ${splitCsv(state.profile.skills).slice(0, 3).join(", ") || "full-stack engineering"}`;

    const portfolioLine = state.profile.portfolioUrl
      ? ` You can see a few things I've shipped at ${state.profile.portfolioUrl}.`
      : "";

    const sharedSkillsLine = match.sharedSignals.length
      ? `My background in ${match.sharedSignals.slice(0, 2).join(" and ")} overlaps directly with what you're tackling.`
      : `I'm especially drawn to ${company.category.toLowerCase()} problems in ${company.location}.`;

    if (tone === "concise") {
      return {
        subject: `${state.profile.targetRole || "Builder"} — quick note on ${company.name}`,
        body: `Hi ${founderFirst},\n\n${commonHook}\n\nI'm ${userFirst} (${state.profile.education || "engineer"}) — most recently ${proof}. ${sharedSkillsLine}${portfolioLine}\n\nIf you're hiring for high-ownership ${state.profile.targetRole || "engineering"} talent, I'd love to share a quick demo or grab 15 minutes. Totally understand if timing isn't right.\n\nBest,\n${state.profile.name}`
      };
    }

    if (tone === "curious") {
      return {
        subject: `Admired ${company.name} — quick question from a fellow builder`,
        body: `Hi ${founderFirst},\n\n${commonHook}\n\nI'm currently exploring ${company.category.toLowerCase()} teams where I can contribute as a ${state.profile.targetRole || "Founding Engineer"}. Previously, ${proof}, and ${sharedSkillsLine.toLowerCase()}${portfolioLine}\n\nWould you be open to a brief 15-minute chat about what's hardest on ${company.name}'s roadmap right now? No pressure at all if your plate is full.\n\nWarmly,\n${state.profile.name}`
      };
    }

    return {
      subject: `${company.name} x ${state.profile.name} (${state.profile.targetRole || "Builder"})`,
      body: `Hi ${founderFirst},\n\n${commonHook}\n\nI'm ${userFirst} — ${state.profile.education ? `studied at ${state.profile.education}` : "an early-career builder"}, recently ${proof}. ${sharedSkillsLine}${portfolioLine}\n\nI'd love to contribute hands-on to ${company.name}'s ${company.category.toLowerCase()} push. Open to a quick 15-minute call or async reply if it's a fit — no worries if now isn't the right time.\n\nBest,\n${state.profile.name}`
    };
  }

  function makeOrOpenDraft(company) {
    const existing = draftFor(company.id);
    if (existing) {
      activeDraftId = existing.id;
      switchView("drafts");
      return;
    }
    const generated = buildDraftText(company, "builder");
    const draft = {
      id: `draft-${company.id}`,
      companyId: company.id,
      tone: "builder",
      subject: generated.subject,
      body: generated.body,
      status: "Draft",
      updatedAt: new Date().toISOString()
    };
    state.drafts.unshift(draft);
    activeDraftId = draft.id;
    persist();
    showToast("Personalized draft created from shared facts.");
    switchView("drafts");
  }

  function renderDrafts() {
    const drafts = state.drafts;
    if (!drafts.some((d) => d.id === activeDraftId)) activeDraftId = drafts[0] && drafts[0].id;
    const active = drafts.find((d) => d.id === activeDraftId);
    const company = active && companyById(active.companyId);
    const match = company ? scoreStartup(company) : null;
    const mx = company ? getMxInfo(company) : null;
    const wordCount = active ? active.body.trim().split(/\s+/).filter(Boolean).length : 0;

    root.innerHTML = `
      <section class="page-heading">
        <div>
          <div class="eyebrow">Step 4 · Review &amp; Send</div>
          <h1>Craft &amp; verify every note.</h1>
          <p>Grounded strictly in your saved profile and verified founder facts. Test sends go only to your own email.</p>
        </div>
        <div class="heading-actions">
          <button type="button" class="button secondary" data-action="discover">＋ Explore startups</button>
        </div>
      </section>

      ${drafts.length ? `
        <div class="draft-layout">
          <section class="card draft-list" aria-label="Saved drafts">
            <div class="draft-list-heading">Your drafts (${drafts.length})</div>
            ${drafts.map((draft) => {
              const item = companyById(draft.companyId);
              if (!item) return "";
              return `
                <button type="button" class="draft-item${draft.id === activeDraftId ? " active" : ""}" data-draft="${escapeHtml(draft.id)}">
                  ${companyMark(item, true)}
                  <span class="draft-item-copy">
                    <strong>${escapeHtml(item.founder)} · ${escapeHtml(item.name)}</strong>
                    <span>${escapeHtml(draft.subject)}</span>
                  </span>
                </button>
              `;
            }).join("")}
          </section>

          ${active && company ? `
            <section class="card draft-editor" aria-label="Draft composer">
              <div class="draft-editor-top">
                <div>
                  <h2>Note to ${escapeHtml(company.founder)}</h2>
                  <div class="draft-to">${escapeHtml(company.role)} at ${escapeHtml(company.name)} · Pattern: <code>${escapeHtml((mx.patterns && mx.patterns[0]) || company.emailPattern)}</code> (${escapeHtml(mx.provider)})</div>
                </div>
                <div class="tone-row" role="group" aria-label="Draft tone">
                  ${[
                    ["builder", "Builder-to-Builder"],
                    ["concise", "Concise & Direct"],
                    ["curious", "Curious & Warm"]
                  ].map(([key, label]) => `
                    <button type="button" class="tone-pill${(active.tone || "builder") === key ? " active" : ""}" data-tone="${key}">${label}</button>
                  `).join("")}
                </div>
              </div>

              <div class="field">
                <label for="draft-subject">Subject</label>
                <input id="draft-subject" type="text" value="${escapeHtml(active.subject)}">
              </div>

              <div class="field">
                <label for="draft-body">Email body</label>
                <textarea id="draft-body">${escapeHtml(active.body)}</textarea>
              </div>

              <div class="draft-metrics">
                <span id="draft-word-count">${wordCount} words (~${Math.max(15, Math.round(wordCount / 3.5))}s read)</span>
                <span>Target: 80–140 words for founder replies</span>
              </div>

              <div class="draft-context">
                <strong>Common ground referenced:</strong>
                ${match.sharedBackground.length ? `${escapeHtml(match.sharedBackground.join(", "))} · ` : ""}
                ${match.sharedSignals.length ? `Signals: ${escapeHtml(match.sharedSignals.join(", "))}` : escapeHtml(company.category)}
                · Founder context: ${escapeHtml((company.founderBackground && company.founderBackground.education) || company.role)}.
              </div>

              <details class="draft-context" style="margin-block-start:-4px;cursor:pointer">
                <summary style="font-weight:700;cursor:pointer">Why this email works</summary>
                <ul style="margin:8px 0 0;padding-inline-start:18px;line-height:1.65">
                  ${(function buildExplainerBullets(draft, match, company) {
                    const bullets = [];
                    const bodyLower = draft.body.toLowerCase();
                    const edu = (state.profile.education || "").toLowerCase();
                    const instituteMatch = ["iit", "nit", "bits", "iim"].find((inst) => edu.includes(inst) && bodyLower.includes(inst));
                    if (instituteMatch) {
                      bullets.push(`Uses shared ${instituteMatch.toUpperCase()} background`);
                    } else if (match.sharedBackground.length) {
                      bullets.push(`References shared background: ${escapeHtml(match.sharedBackground[0])}`);
                    }
                    const wc = draft.body.trim().split(/\s+/).filter(Boolean).length;
                    if (wc <= 150) {
                      bullets.push(`Short — ${wc} words, well under 150`);
                    } else {
                      bullets.push(`Concise — ${wc} words`);
                    }
                    if (match.sharedSignals.length) {
                      const term = match.sharedSignals[0];
                      if (bodyLower.includes(term.toLowerCase())) {
                        bullets.push(`References "${escapeHtml(term)}" from their product stack`);
                      } else {
                        bullets.push(`Anchors to "${escapeHtml(term)}" relevant to their domain`);
                      }
                    } else if (company.description) {
                      const descWords = company.description.split(/\W+/).filter((w) => w.length > 5);
                      const matchedWord = descWords.find((w) => bodyLower.includes(w.toLowerCase()));
                      if (matchedWord) {
                        bullets.push(`References "${escapeHtml(matchedWord)}" from their product description`);
                      }
                    }
                    const hasLowFriction = /\?$/.test(draft.body.trim()) || /quick call|15.?min|chat/.test(bodyLower);
                    if (hasLowFriction) {
                      bullets.push("Ends with a low-friction ask");
                    }
                    return bullets.map((b) => `<li>${b}</li>`).join("");
                  })(active, match, company)}
                </ul>
              </details>

              <div class="draft-editor-actions">
                <span style="font-size:0.75rem;color:var(--subtle)">Safety lock: real founders are never emailed</span>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button type="button" class="button ghost small" data-action="regen-draft">↻ Regenerate</button>
                  <button type="button" class="button secondary small" data-action="copy-draft">Copy</button>
                  <button type="button" class="button secondary small" data-action="save-draft">Save edits</button>
                  <button type="button" class="button small" data-action="open-test-send">Test send to myself ↗</button>
                </div>
              </div>
            </section>
          ` : ""}
        </div>
      ` : `
        <section class="card empty-panel">
          <div class="empty-icon" aria-hidden="true">✳</div>
          <h3>No drafts yet</h3>
          <p>Open any founder profile in Discover to inspect their background and generate a grounded introduction.</p>
          <button type="button" class="button" data-action="discover">Explore startups</button>
        </section>
      `}
    `;

    root.querySelectorAll("[data-draft]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeDraftId = btn.dataset.draft;
        renderDrafts();
      });
    });

    root.querySelectorAll("[data-tone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!active || !company) return;
        const regen = buildDraftText(company, btn.dataset.tone);
        active.tone = btn.dataset.tone;
        active.subject = regen.subject;
        active.body = regen.body;
        active.updatedAt = new Date().toISOString();
        persist();
        renderDrafts();
      });
    });

    const bodyEl = document.getElementById("draft-body");
    if (bodyEl) {
      bodyEl.addEventListener("input", () => {
        const count = bodyEl.value.trim().split(/\s+/).filter(Boolean).length;
        document.getElementById("draft-word-count").textContent = `${count} words (~${Math.max(15, Math.round(count / 3.5))}s read)`;
      });
    }
  }

  function saveDraftEdits(silent = false) {
    const draft = state.drafts.find((d) => d.id === activeDraftId);
    if (!draft) return null;
    const subj = document.getElementById("draft-subject");
    const body = document.getElementById("draft-body");
    if (subj) draft.subject = subj.value.trim();
    if (body) draft.body = body.value.trim();
    draft.updatedAt = new Date().toISOString();
    persist();
    if (!silent) showToast("Draft saved locally.");
    return draft;
  }

  function recordOutreach(company, subject, status = "Test Sent", note = "") {
    const existing = state.outreach.find((o) => o.companyId === company.id);
    const now = new Date().toISOString();
    if (existing) {
      existing.status = status;
      existing.subject = subject;
      existing.updatedAt = now;
      if (note) existing.note = note;
    } else {
      state.outreach.unshift({
        id: `outreach-${company.id}`,
        companyId: company.id,
        subject,
        status,
        note: note || "Verify founder email & send personalized note after assignment",
        createdAt: now,
        updatedAt: now
      });
    }
    const draft = draftFor(company.id);
    if (draft) draft.status = status;
    persist();
  }

  function openTestSendModal() {
    const draft = saveDraftEdits(true);
    if (!draft) return;
    const company = companyById(draft.companyId);
    if (!company) return;
    const userEmail = String(state.profile.email || "").trim();

    testSendDialog.innerHTML = `
      <div class="drawer-top">
        <span>Safe Test Send</span>
        <button type="button" class="drawer-close" data-action="close-test-send" aria-label="Close test send dialog">×</button>
      </div>
      <h1 id="test-send-title" style="font:700 1.25rem Manrope,sans-serif;margin:0 0 8px">Send a test copy to yourself</h1>
      <div class="subtle-callout" style="margin-bottom:14px">
        <strong>Assignment safety lock:</strong> Real founders are never emailed. This test send only targets your own email address so you can inspect formatting in a real inbox.
      </div>
      <div class="field" style="margin-bottom:12px">
        <label for="test-send-to">Test recipient (locked to your profile email)</label>
        <input id="test-send-to" type="email" value="${escapeHtml(userEmail)}" placeholder="you@example.com">
      </div>
      <div class="field" style="margin-bottom:14px">
        <label for="test-send-preview">Subject preview</label>
        <input id="test-send-preview" type="text" readonly value="[Test for ${escapeHtml(company.name)}] ${escapeHtml(draft.subject)}">
      </div>
      <div style="display:grid;gap:8px">
        ${serverOnline ? `<button type="button" class="button" id="btn-local-eml">Save &amp; preview test EML on companion server</button>` : ""}
        <button type="button" class="button${serverOnline ? " secondary" : ""}" id="btn-mailto-self">Open in my email app (to myself) ↗</button>
        <button type="button" class="button secondary" id="btn-download-eml">Download .eml test email</button>
        <button type="button" class="button ghost" id="btn-log-only">Log test outreach without opening mail app</button>
      </div>
    `;

    testSendDialog.showModal();

    const getRecipient = () => {
      const val = document.getElementById("test-send-to").value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        showToast("Enter a valid personal email address for your test send.", true);
        return null;
      }
      if (val.toLowerCase().endsWith(`@${company.domain}`)) {
        showToast("Blocked by safety lock: enter your own email, not the startup's domain.", true);
        return null;
      }
      state.profile.email = val;
      persist();
      return val;
    };

    const localBtn = document.getElementById("btn-local-eml");
    if (localBtn) {
      localBtn.addEventListener("click", async () => {
        const to = getRecipient();
        if (!to) return;
        try {
          const resp = await fetch("/api/test-send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              to,
              userEmail: to,
              companyId: company.id,
              companyName: company.name,
              subject: draft.subject,
              body: draft.body
            })
          });
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || "Test send failed");
          recordOutreach(company, draft.subject, "Test Sent", `Saved EML test (${data.file}) to ${to}`);
          testSendDialog.close();
          showToast(`Test EML saved to ${data.file} & logged in Outreach.`);
          switchView("outreach");
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    document.getElementById("btn-mailto-self").addEventListener("click", () => {
      const to = getRecipient();
      if (!to) return;
      const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(`[Test: ${company.name}] ${draft.subject}`)}&body=${encodeURIComponent(draft.body)}`;
      window.open(mailto, "_self");
      recordOutreach(company, draft.subject, "Test Sent", `Test mailto opened for ${to}`);
      testSendDialog.close();
      showToast("Opened mail client for self-test & logged in Outreach.");
      switchView("outreach");
    });

    document.getElementById("btn-download-eml").addEventListener("click", () => {
      const to = getRecipient();
      if (!to) return;
      const eml = [
        `From: Orbit Test <${to}>`,
        `To: ${to}`,
        `Subject: [Test: ${company.name}] ${draft.subject}`,
        `Date: ${new Date().toUTCString()}`,
        "Content-Type: text/plain; charset=utf-8",
        "",
        draft.body
      ].join("\r\n");
      const blob = new Blob([eml], { type: "message/rfc822" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `orbit-test-${company.id}.eml`;
      a.click();
      URL.revokeObjectURL(url);
      recordOutreach(company, draft.subject, "Test Sent", `Downloaded .eml test for ${to}`);
      testSendDialog.close();
      showToast("Downloaded .eml test file & logged in Outreach.");
      switchView("outreach");
    });

    document.getElementById("btn-log-only").addEventListener("click", () => {
      recordOutreach(company, draft.subject, "Test Sent", "Logged in local assignment tracker");
      testSendDialog.close();
      showToast("Test outreach logged locally.");
      switchView("outreach");
    });
  }

  function renderOutreach() {
    const items = state.outreach;
    const total = items.length;
    const replies = items.filter((i) => ["Replied", "Coffee Chat"].includes(i.status)).length;
    const followUps = items.filter((i) => i.status === "Follow-up").length;
    const rate = total ? Math.round((replies / total) * 100) : 0;

    root.innerHTML = `
      <section class="page-heading">
        <div>
          <div class="eyebrow">Step 5 · Track Outreach</div>
          <h1>Keep every conversation moving.</h1>
          <p>Private, local-only pipeline tracker for test sends, follow-ups, and founder replies.</p>
        </div>
        <div class="heading-actions">
          <button type="button" class="button secondary" data-action="export-csv">↓ Export CSV</button>
          <button type="button" class="button secondary" data-action="discover">＋ Add another startup</button>
        </div>
      </section>

      <div class="card-grid">
        <div class="card stat-card">
          <div class="stat-card-label">Startups contacted (test)</div>
          <div class="stat-card-value">${total}</div>
          <div class="stat-card-help">Logged from reviewed drafts</div>
        </div>
        <div class="card stat-card">
          <div class="stat-card-label">Follow-ups queued</div>
          <div class="stat-card-value">${followUps}</div>
          <div class="stat-card-help">Nudge after 4–5 days</div>
        </div>
        <div class="card stat-card">
          <div class="stat-card-label">Replies / chats</div>
          <div class="stat-card-value">${replies} <span style="font-size:0.9375rem;color:var(--muted);font-weight:500">(${rate}%)</span></div>
          <div class="stat-card-help">Manually updated by you</div>
        </div>
      </div>

      <section class="card">
        ${items.length ? `
          <div tabindex="0" role="region" aria-labelledby="outreach-table-caption" class="table-wrapper">
            <table class="pipeline-table">
              <caption id="outreach-table-caption">Outreach tracker</caption>
              <thead>
                <tr>
                  <th scope="col">Startup &amp; Founder</th>
                  <th scope="col">Subject</th>
                  <th scope="col">Logged</th>
                  <th scope="col">Status</th>
                  <th scope="col">Follow-up</th>
                  <th scope="col">Notes / Next step</th>
                </tr>
              </thead>
              <tbody>
                ${items.map((item) => {
                  const company = companyById(item.companyId);
                  if (!company) return "";
                  const date = new Date(item.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
                  const showSchedule = item.status === "Test Sent" || item.status === "Follow-up";
                  const todayStr = new Date().toISOString().slice(0, 10);
                  const isOverdue = item.followUpDate && item.followUpDate <= todayStr;
                  return `
                    <tr${isOverdue ? ' class="row--overdue"' : ""}>
                      <th scope="row">
                        <span class="table-company">
                          ${companyMark(company, true)}
                          <span>${escapeHtml(company.name)}<small>${escapeHtml(company.founder)} · ${escapeHtml(company.location)}</small></span>
                        </span>
                      </th>
                      <td>${escapeHtml(item.subject || "Personal note")}</td>
                      <td>${escapeHtml(date)}</td>
                      <td>
                        <select class="status-select" data-status="${escapeHtml(item.id)}" aria-label="Status for ${escapeHtml(company.name)}">
                          ${["Test Sent", "Follow-up", "Replied", "Coffee Chat", "Archived"].map((st) => `<option${st === item.status ? " selected" : ""}>${st}</option>`).join("")}
                        </select>
                      </td>
                      <td>
                        <div class="followup-date-cell">
                          ${item.followUpDate
                            ? `<span>${escapeHtml(item.followUpDate)}</span>${isOverdue ? `<span class="badge badge--amber">Follow up today</span>` : ""}<button class="btn-schedule-followup" data-sched="${escapeHtml(item.id)}">Change</button>`
                            : showSchedule ? `<button class="btn-schedule-followup" data-sched="${escapeHtml(item.id)}">Schedule follow-up</button>` : ""
                          }
                          <input type="date" class="followup-date-input" data-date-pick="${escapeHtml(item.id)}" aria-label="Follow-up date for ${escapeHtml(company.name)}" style="display:none" value="${escapeHtml(item.followUpDate || "")}">
                        </div>
                      </td>
                      <td>
                        <input class="note-input" type="text" data-note="${escapeHtml(item.id)}" value="${escapeHtml(item.note || "")}" aria-label="Notes for ${escapeHtml(company.name)}" placeholder="Add next step...">
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="empty-panel">
            <div class="empty-icon" aria-hidden="true">↗</div>
            <h3>No outreach logged yet</h3>
            <p>Inspect a founder in Discover, customize a draft, and run a safe test send to populate your tracker.</p>
            <button type="button" class="button" data-action="discover">Find a founder</button>
          </div>
        `}
      </section>
    `;

    root.querySelectorAll("[data-status]").forEach((sel) => {
      sel.addEventListener("change", (e) => {
        const entry = state.outreach.find((o) => o.id === e.target.dataset.status);
        if (entry) {
          entry.status = e.target.value;
          entry.updatedAt = new Date().toISOString();
          persist();
          renderOutreach();
          showToast("Outreach status updated.");
        }
      });
    });

    root.querySelectorAll("[data-note]").forEach((inp) => {
      inp.addEventListener("change", (e) => {
        const entry = state.outreach.find((o) => o.id === e.target.dataset.note);
        if (entry) {
          entry.note = e.target.value;
          entry.updatedAt = new Date().toISOString();
          persist();
          showToast("Note saved.");
        }
      });
    });

    // ── Feature 3: Schedule follow-up ──
    root.querySelectorAll("[data-sched]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const id = btn.dataset.sched;
        const cell = btn.closest(".followup-date-cell");
        const dateInput = cell && cell.querySelector(`[data-date-pick="${id}"]`);
        if (dateInput) {
          dateInput.style.display = dateInput.style.display === "none" ? "inline-block" : "none";
          if (dateInput.style.display !== "none") dateInput.focus();
        }
      });
    });
    root.querySelectorAll("[data-date-pick]").forEach((inp) => {
      inp.addEventListener("change", (e) => {
        const id = inp.dataset.datePick;
        const entry = state.outreach.find((o) => o.id === id);
        if (entry && inp.value) {
          entry.followUpDate = inp.value;
          entry.updatedAt = new Date().toISOString();
          persist();
          renderOutreach();
          showToast("Follow-up date saved.");
        }
      });
    });
  }

  function openCompany(companyId) {
    const company = companyById(companyId);
    if (!company) return;
    const match = scoreStartup(company);
    const existingDraft = draftFor(company.id);
    const bg = company.founderBackground || {};
    const mx = getMxInfo(company);

    founderDialog.innerHTML = `
      <div class="drawer-scroll">
        <div class="drawer-top">
          <span>Step 3 · Founder Profile · ${escapeHtml(company.location)}</span>
          <button type="button" class="drawer-close" data-action="close-founder" aria-label="Close founder profile">×</button>
        </div>

        <div class="detail-header">
          ${companyMark(company)}
          <div>
            <h1 id="founder-dialog-title">${escapeHtml(company.founder)}</h1>
            <p>${escapeHtml(company.role)} at ${escapeHtml(company.name)}${company.coFounders ? ` · with ${escapeHtml(company.coFounders)}` : ""}</p>
            <p style="margin-top:4px;font-size:0.8125rem">${escapeHtml(company.location)} · Founded ${company.founded} · ${escapeHtml(company.stage)}</p>
          </div>
        </div>

        <div class="detail-section">
          <h3>Founder background &amp; experience</h3>
          <p><strong>Education:</strong> ${escapeHtml(bg.education || "Public profile")}</p>
          <p><strong>Prior experience:</strong> ${escapeHtml((bg.pastCompanies || []).join(" · ") || "Builder")}</p>
          <p>${escapeHtml(bg.summary || "")}</p>
          ${bg.highlights ? `<div class="fact-chips" style="margin-top:8px">${bg.highlights.map((h) => `<span class="fact-chip">${escapeHtml(h)}</span>`).join("")}</div>` : ""}
        </div>

        <div class="detail-section">
          <h3>Why ${escapeHtml(company.founder.split(" ")[0])} matches you · ${match.score}%</h3>
          <p>${match.reasons.map((r) => `<span class="fact-chip highlight">${escapeHtml(r)}</span>`).join(" ")}</p>
          <div class="score-breakdown" style="margin-block-start:12px">
            ${(function renderScoreBars(match) {
              const domainPts = Math.min(34, (match.sharedSignals && match.sharedSignals.length ? match.sharedSignals.length * 8 : 0));
              const bgPts = Math.min(20, (match.sharedBackground && match.sharedBackground.length ? match.sharedBackground.length * 12 : 0));
              const cityPts = match.cityFit ? 10 : 0;
              const stagePts = match.stageFit ? 8 : 0;
              const basePts = 26;
              const bars = [
                { label: "Skills/Domain", pts: domainPts, max: 34 },
                { label: "Alumni/Background", pts: bgPts, max: 20 },
                { label: "City", pts: cityPts, max: 10 },
                { label: "Stage", pts: stagePts, max: 8 },
                { label: "Base", pts: basePts, max: 26 }
              ];
              return bars.map(({ label, pts, max }) => {
                const pct = Math.min(100, Math.round((pts / max) * 100));
                return `<div class="score-bar-row"><span>${escapeHtml(label)}</span><div class="score-bar-track"><div class="score-bar-fill" style="width:${pct}%"></div></div><span class="score-bar-value">${pts}</span></div>`;
              }).join("");
            })(match)}
          </div>
          <p style="margin-top:8px">${escapeHtml(company.whyWorkHere || company.description)}</p>
        </div>

        <div class="detail-section">
          <h3>About ${escapeHtml(company.name)}</h3>
          <p>${escapeHtml(company.description)}</p>
        </div>

        <div class="detail-section">
          <h3>Email discovery &amp; DNS verification</h3>
          <div class="mx-card">
            <div class="mx-row">
              <strong>${escapeHtml(company.domain)}</strong>
              <span class="mx-badge">${mx.mxValid ? `✓ MX Verified (${escapeHtml(mx.provider)})` : "Snapshot unverified"}</span>
            </div>
            <div class="mx-row">
              <span>Ranked patterns: <code>${escapeHtml((mx.patterns || []).join(", "))}</code></span>
            </div>
            ${mx.mxHosts && mx.mxHosts.length ? `<div class="mx-row" style="color:var(--muted);font-size:0.75rem"><span>Primary MX: <code>${escapeHtml(mx.mxHosts[0])}</code></span></div>` : ""}
            <div class="mx-row" style="color:var(--muted);font-size:0.75rem">
              <span>SPF: ${mx.spfPresent ? "Yes" : "No"} · DMARC: ${mx.dmarcPresent ? "Yes" : "No"} · Checked ${escapeHtml(mx.checkedAt || "2026-12-07")}</span>
              ${serverOnline ? `<button type="button" class="button secondary small" id="live-mx-btn">Re-verify live DNS</button>` : ""}
            </div>
          </div>
        </div>

        <div class="detail-section">
          <h3>Sources</h3>
          <p><a href="${escapeHtml(company.website)}" target="_blank" rel="noopener" style="color:var(--green);font-weight:600">${escapeHtml(company.website)} ↗</a> · ${escapeHtml(company.source)}</p>
        </div>

        <div class="drawer-actions">
          <button type="button" class="button" data-action="create-draft" data-company="${escapeHtml(company.id)}">
            ${existingDraft ? "Open saved draft" : `Write to ${escapeHtml(company.founder.split(" ")[0])}`}
          </button>
          <a class="button secondary" href="${escapeHtml(company.website)}" target="_blank" rel="noopener">Visit website ↗</a>
        </div>
      </div>
    `;

    founderDialog.showModal();

    const liveBtn = document.getElementById("live-mx-btn");
    if (liveBtn) {
      liveBtn.addEventListener("click", async () => {
        liveBtn.disabled = true;
        liveBtn.textContent = "Checking DNS...";
        try {
          const resp = await fetch(`/api/verify-domain?domain=${encodeURIComponent(company.domain)}&founder=${encodeURIComponent(company.founder)}`);
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || "DNS error");
          state.liveMx[company.id] = {
            domain: data.domain,
            mxValid: data.mxValid,
            mxHosts: data.mxHosts,
            provider: data.provider,
            spfPresent: data.spfPresent,
            dmarcPresent: data.dmarcPresent,
            patterns: [`{first}@${data.domain}`, `{first}.{last}@${data.domain}`, `{f}{last}@${data.domain}`],
            checkedAt: data.checkedAt.slice(0, 10)
          };
          persist();
          showToast(`Live DNS verified: ${data.provider} (${data.mxHosts[0] || "OK"})`);
          openCompany(company.id);
        } catch (err) {
          showToast(err.message, true);
          liveBtn.disabled = false;
          liveBtn.textContent = "Re-verify live DNS";
        }
      });
    }
  }

  function openAbout() {
    aboutDialog.innerHTML = `
      <div class="drawer-scroll">
        <div class="drawer-top">
          <span>About Orbit</span>
          <button type="button" class="drawer-close" data-action="close-about" aria-label="Close about panel">×</button>
        </div>
        <div class="eyebrow">Built for Proofr Assignment</div>
        <h1 id="about-dialog-title" style="font:700 1.5rem Manrope,sans-serif;margin:8px 0 14px">Thoughtful founder outreach for India.</h1>
        <p style="color:var(--muted);line-height:1.6">Orbit helps early-career builders turn their background into high-signal, grounded cold emails to Indian startup founders — without API keys, scraping abuse, or automated spam blasts.</p>
        <div class="detail-section">
          <h3>Zero-API-Key Architecture</h3>
          <p>CV parsing (.txt, .md, .docx, text .pdf), multi-factor matching, and tone-aware draft synthesis all run locally in the browser. DNS MX/SPF/DMARC verification runs via Node's native <code>dns/promises</code>.</p>
        </div>
        <div class="detail-section">
          <h3>Safety Guarantee</h3>
          <p class="subtle-callout">Real founders are never emailed from this tool. Test sends target your own profile email only.</p>
        </div>
        <div class="detail-section">
          <h3>Documentation</h3>
          <p><a href="METHODOLOGY.md" target="_blank" rel="noopener" style="color:var(--green);font-weight:600">Read METHODOLOGY.md ↗</a> · <a href="README.md" target="_blank" rel="noopener" style="color:var(--green);font-weight:600">Read README.md ↗</a></p>
        </div>
      </div>
    `;
    aboutDialog.showModal();
  }

  // Fallback light-dismiss for browsers without native <dialog closedby="any">
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dlg of [founderDialog, testSendDialog, aboutDialog, shortcutsModal]) {
      let downOutside = false;
      dlg.addEventListener("pointerdown", (e) => { downOutside = isOutside(e, dlg); });
      dlg.addEventListener("pointerup", (e) => { if (downOutside && isOutside(e, dlg)) dlg.close(); });
    }
  }

  document.addEventListener("click", (event) => {
    const nav = event.target.closest("[data-view]");
    if (nav) {
      event.preventDefault();
      switchView(nav.dataset.view);
      return;
    }
    const companyRow = event.target.closest("[data-company]");
    if (companyRow && !event.target.closest("[data-action]")) {
      openCompany(companyRow.dataset.company);
      return;
    }
    const action = event.target.closest("[data-action]");
    if (!action) return;

    switch (action.dataset.action) {
      case "profile": switchView("profile"); break;
      case "discover": switchView("discover"); break;
      case "close-founder": founderDialog.close(); break;
      case "close-test-send": testSendDialog.close(); break;
      case "close-about": aboutDialog.close(); break;
      case "close-shortcuts": shortcutsModal.close(); break;
      case "create-draft": {
        const company = companyById(action.dataset.company);
        founderDialog.close();
        if (company) makeOrOpenDraft(company);
        break;
      }
      case "save-draft": saveDraftEdits(); break;
      case "regen-draft": {
        const draft = state.drafts.find((d) => d.id === activeDraftId);
        const company = draft && companyById(draft.companyId);
        if (draft && company) {
          const regen = buildDraftText(company, draft.tone || "builder");
          draft.subject = regen.subject;
          draft.body = regen.body;
          draft.updatedAt = new Date().toISOString();
          persist();
          renderDrafts();
          showToast("Draft regenerated from your latest profile.");
        }
        break;
      }
      case "copy-draft": {
        const draft = saveDraftEdits(true);
        if (draft && navigator.clipboard) {
          navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${draft.body}`);
          showToast("Draft copied to clipboard.");
        }
        break;
      }
      case "open-test-send": openTestSendModal(); break;
      case "export-csv": exportOutreachCSV(); break;
    }
  });

  document.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches(".startup-row")) {
      event.preventDefault();
      openCompany(event.target.dataset.company);
    }

    // ── Feature 7: keyboard shortcuts ──
    const focused = document.activeElement;
    if (focused && focused.matches("input, textarea, select, [contenteditable]")) return;
    switch (event.key) {
      case "d": event.preventDefault(); switchView("discover"); break;
      case "w": event.preventDefault(); switchView("drafts"); break;
      case "o": event.preventDefault(); switchView("outreach"); break;
      case "p": event.preventDefault(); switchView("profile"); break;
      case "?": event.preventDefault(); openShortcutsModal(); break;
    }
  });

  document.getElementById("mobile-menu").addEventListener("click", () => {
    const sidebar = document.getElementById("sidebar");
    const open = sidebar.classList.toggle("open");
    document.getElementById("mobile-menu").setAttribute("aria-expanded", String(open));
  });

  document.getElementById("about-button").addEventListener("click", openAbout);

  // ── Feature 6: dark mode toggle ──
  document.getElementById("dark-toggle").addEventListener("click", () => {
    const html = document.documentElement;
    const isDark = html.getAttribute("data-theme") === "dark";
    if (isDark) {
      html.removeAttribute("data-theme");
      localStorage.setItem("orbit-theme", "light");
      document.getElementById("dark-toggle").textContent = "🌙";
    } else {
      html.setAttribute("data-theme", "dark");
      localStorage.setItem("orbit-theme", "dark");
      document.getElementById("dark-toggle").textContent = "☀️";
    }
  });

  // ── Feature 5: Export CSV ──
  function exportOutreachCSV() {
    const csvField = (val) => {
      const str = String(val ?? "");
      if (str.includes(",") || str.includes('"') || str.includes("\n")) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const headers = ["Startup", "Founder", "Subject", "Status", "Date", "Notes", "FollowUpDate"];
    const rows = state.outreach.map((item) => {
      const company = companyById(item.companyId);
      const date = item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "";
      return [
        csvField(company ? company.name : item.companyId),
        csvField(company ? company.founder : ""),
        csvField(item.subject || ""),
        csvField(item.status || ""),
        csvField(date),
        csvField(item.note || ""),
        csvField(item.followUpDate || "")
      ].join(",");
    });
    const csv = [headers.join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "outreach-export.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("CSV exported.");
  }

  // ── Feature 7: shortcuts modal ──
  function openShortcutsModal() {
    shortcutsModal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-block-end:14px">
        <div>
          <h2 id="shortcuts-modal-title">Keyboard shortcuts</h2>
          <p>Works when no input is focused.</p>
        </div>
        <button type="button" class="drawer-close" data-action="close-shortcuts" aria-label="Close shortcuts">×</button>
      </div>
      <table class="shortcuts-table">
        <thead><tr><th>Key</th><th>Action</th></tr></thead>
        <tbody>
          <tr><td><kbd>d</kbd></td><td>Go to Discover</td></tr>
          <tr><td><kbd>w</kbd></td><td>Go to Drafts</td></tr>
          <tr><td><kbd>o</kbd></td><td>Go to Outreach</td></tr>
          <tr><td><kbd>p</kbd></td><td>Go to My Background (Profile)</td></tr>
          <tr><td><kbd>?</kbd></td><td>Open this shortcuts reference</td></tr>
        </tbody>
      </table>
    `;
    shortcutsModal.showModal();
  }

  fetch("/api/health")
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && data.ok) {
        serverOnline = true;
        const chip = document.getElementById("mode-chip");
        if (chip) chip.innerHTML = `<span aria-hidden="true"></span> Live DNS + Safe test mode`;
      }
    })
    .catch(() => { serverOnline = false; });

  updateNavigation();
  render();
})();
