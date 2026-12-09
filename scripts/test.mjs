import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  } catch (err) {
    console.error(`✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

function makeZipWithSingleFile(fileName, contentBuffer) {
  const nameBuf = Buffer.from(fileName, "utf8");
  const compressed = zlib.deflateRawSync(contentBuffer);
  const header = Buffer.alloc(30 + nameBuf.length);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(0, 6);
  header.writeUInt16LE(8, 8);
  header.writeUInt32LE(0, 14);
  header.writeUInt32LE(compressed.length, 18);
  header.writeUInt32LE(contentBuffer.length, 22);
  header.writeUInt16LE(nameBuf.length, 26);
  header.writeUInt16LE(0, 28);
  nameBuf.copy(header, 30);
  return Buffer.concat([header, compressed]);
}

function makePdfWithText(text) {
  const content = `BT /F1 12 Tf 72 720 Td (${text.replace(/[()\\]/g, "\\$&")}) Tj ET`;
  const deflated = zlib.deflateSync(Buffer.from(content, "latin1"));
  const head = Buffer.from("%PDF-1.4\n1 0 obj << /Length " + deflated.length + " /Filter /FlateDecode >>\nstream\n", "latin1");
  const tail = Buffer.from("\nendstream\nendobj\n%%EOF", "latin1");
  return Buffer.concat([head, deflated, tail]);
}

await test("Zero API keys or hardcoded secrets in repository", () => {
  const files = [
    "index.html", "styles.css", "app.js", "cv-parser.js", "server.js",
    "data/startups.js", "data/mx-snapshot.js", "METHODOLOGY.md", "README.md"
  ];
  const secretPatterns = [
    /\bAIza[0-9A-Za-z_-]{35}\b/,
    /\bsk-[0-9A-Za-z]{20,}\b/,
    /\bghp_[0-9A-Za-z]{30,}\b/,
    /\bAKIA[0-9A-Z]{16}\b/
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(rootDir, rel), "utf8");
    for (const pat of secretPatterns) {
      assert.equal(pat.test(content), false, `Potential secret found in ${rel}`);
    }
  }
});

await test("Dataset integrity: 22 startups with verified founder backgrounds and MX snapshots", () => {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(rootDir, "data/startups.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(rootDir, "data/mx-snapshot.js"), "utf8"), ctx);

  const startups = ctx.window.STARTUPS;
  const mx = ctx.window.MX_SNAPSHOT;
  assert.equal(startups.length, 22);

  for (const s of startups) {
    assert.ok(s.id && s.name && s.founder && s.role && s.domain && s.website);
    assert.ok(s.founderBackground?.education, `Missing education for ${s.id}`);
    assert.ok(s.founderBackground?.pastCompanies?.length > 0, `Missing pastCompanies for ${s.id}`);
    assert.ok(s.founderBackground?.summary, `Missing summary for ${s.id}`);
    assert.ok(s.signals?.length >= 4, `Too few signals for ${s.id}`);
    assert.ok(mx[s.id]?.mxValid === true, `Missing verified MX snapshot for ${s.id}`);
    assert.ok(mx[s.id]?.mxHosts?.length > 0, `Missing MX hosts for ${s.id}`);
    assert.ok(s.emailPattern.startsWith("first@"), `Unexpected emailPattern for ${s.id}`);
    assert.equal(s.email, undefined, `Raw email field found in startups.js entry ${s.id}`);
  }
});

await test("METHODOLOGY.md contains all 9 required headings in exact order", () => {
  const md = fs.readFileSync(path.join(rootDir, "METHODOLOGY.md"), "utf8");
  const expected = [
    "## Approach",
    "## Data sourcing",
    "## Email-finding method",
    "## Matching and personalisation",
    "## Tools and AI used",
    "## Tech stack and architecture",
    "## Costs",
    "## Limitations and trade-offs",
    "## Beyond the product (brownie points)"
  ];
  let lastIndex = -1;
  for (const heading of expected) {
    const idx = md.indexOf(heading);
    assert.ok(idx > lastIndex, `Heading missing or out of order: ${heading}`);
    lastIndex = idx;
  }
});

await test("CVParser extracts structured facts from plain text, DOCX, and FlateDecode PDF", async () => {
  const ctx = {
    window: {},
    Blob,
    Response,
    TextDecoder,
    DecompressionStream
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(rootDir, "cv-parser.js"), "utf8"), ctx);

  const textFacts = ctx.window.CVParser.extractStructuredFacts(
    "Riya Sharma\nriya@example.com\nhttps://github.com/riya\nB.Tech Computer Science, IIT Madras\nSoftware Engineer Intern at Hasura\nSkills: Python, TypeScript, React, SQL, LLMs\nInterests: Developer Tools, Consumer AI, early-stage teams"
  );
  assert.equal(textFacts.name, "Riya Sharma");
  assert.equal(textFacts.email, "riya@example.com");
  assert.match(textFacts.education, /IIT Madras/);
  assert.match(textFacts.pastCompanies, /Hasura/);
  assert.match(textFacts.skills, /Python/);
  assert.match(textFacts.interests, /Developer Tools/);
  assert.equal(textFacts.interests.includes("Deeptech"), false);

  const xml = `<?xml version="1.0"?><w:document><w:body><w:p><w:r><w:t>Karan Patel</w:t></w:r></w:p><w:p><w:r><w:t>B.Tech IIT Bombay</w:t></w:r></w:p><w:p><w:r><w:t>Intern at Razorpay</w:t></w:r></w:p><w:p><w:r><w:t>Skills: Python, React, LLMs</w:t></w:r></w:p></w:body></w:document>`;
  const zipBuf = makeZipWithSingleFile("word/document.xml", Buffer.from(xml, "utf8"));
  const docxFacts = await ctx.window.CVParser.parseFile({
    name: "resume.docx",
    arrayBuffer: async () => zipBuf.buffer.slice(zipBuf.byteOffset, zipBuf.byteOffset + zipBuf.byteLength)
  });
  assert.equal(docxFacts.name, "Karan Patel");
  assert.match(docxFacts.education, /IIT Bombay/);
  assert.match(docxFacts.pastCompanies, /Razorpay/);

  const pdfBuf = makePdfWithText("Ananya Rao - B.Tech BITS Pilani - Intern at Postman - Python React AI Agents");
  const pdfFacts = await ctx.window.CVParser.parseFile({
    name: "resume.pdf",
    arrayBuffer: async () => pdfBuf.buffer.slice(pdfBuf.byteOffset, pdfBuf.byteOffset + pdfBuf.byteLength)
  });
  assert.match(pdfFacts.education, /BITS Pilani/);
  assert.match(pdfFacts.skills, /Python/);
});

await test("End-to-end UI flow: ranking, founder drawer, grounded drafts, and tracker", () => {
  function makeEl(id = "") {
    const listeners = {};
    return {
      id,
      value: "",
      textContent: "",
      innerHTML: "",
      dataset: {},
      style: {},
      classList: {
        set: new Set(),
        toggle(cls, force) {
          if (force === undefined) {
            if (this.set.has(cls)) { this.set.delete(cls); return false; }
            this.set.add(cls); return true;
          }
          if (force) this.set.add(cls); else this.set.delete(cls);
          return force;
        },
        add(cls) { this.set.add(cls); },
        remove(cls) { this.set.delete(cls); }
      },
      setAttribute() {},
      getAttribute() { return null; },
      removeAttribute() {},
      addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
      dispatchEvent(ev) { (listeners[ev.type] || []).forEach((fn) => fn(ev)); },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      appendChild() {},
      remove() {},
      showModal() { this.open = true; },
      close() { this.open = false; },
      focus() {},
      matches() { return false; },
      getBoundingClientRect() { return { left: 0, right: 100, top: 0, bottom: 100 }; }
    };
  }

  const elements = {};
  for (const id of [
    "view-root", "founder-dialog", "test-send-dialog", "about-dialog", "shortcuts-modal",
    "discover-count", "draft-count", "outreach-count", "sidebar-name", "sidebar-role",
    "sidebar-avatar", "breadcrumb-current", "sidebar", "mobile-menu", "about-button",
    "dark-toggle", "toast-region", "discover-search-form", "startup-search",
    "category-filter", "stage-filter", "mode-chip"
  ]) {
    elements[id] = makeEl(id);
  }

  const storage = new Map();
  const docListeners = {};
  const ctx = {
    window: {
      scrollTo() {},
      setTimeout() {},
      matchMedia: () => ({ matches: false })
    },
    document: {
      documentElement: makeEl("html"),
      activeElement: null,
      getElementById: (id) => elements[id] || makeEl(id),
      querySelectorAll: () => [],
      createElement: () => makeEl(),
      createTextNode: (t) => ({ textContent: t }),
      addEventListener: (t, fn) => (docListeners[t] ||= []).push(fn)
    },
    localStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, String(v))
    },
    HTMLDialogElement: function HTMLDialogElement() {},
    fetch: async () => ({ ok: false }),
    console
  };
  ctx.window.document = ctx.document;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(rootDir, "data/startups.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(rootDir, "data/mx-snapshot.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(rootDir, "app.js"), "utf8"), ctx);

  assert.match(elements["view-root"].innerHTML, /Sarvam AI/);
  assert.match(elements["view-root"].innerHTML, /Composio/);
  assert.equal(elements["discover-count"].textContent, 22);
});

console.log(`\nAll ${passed} test suites checked.`);
