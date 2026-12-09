(() => {
  "use strict";

  const KNOWN_SKILLS = [
    "JavaScript", "TypeScript", "React", "Next.js", "Vue", "Node.js", "Python", "FastAPI",
    "Django", "Flask", "Go", "Rust", "Java", "C++", "SQL", "PostgreSQL", "GraphQL",
    "Docker", "Kubernetes", "AWS", "GCP", "PyTorch", "TensorFlow", "LLMs", "RAG",
    "AI Agents", "Prompt Engineering", "LangChain", "Product Management", "User Research",
    "Figma", "UI/UX", "Design Systems", "Data Analysis", "MLOps", "Git", "REST APIs"
  ];

  const KNOWN_INTERESTS = [
    { label: "Consumer AI", terms: ["consumer ai", "generative ai", "genai", "ai app", "llm", "chatbot", "agentic"] },
    { label: "AI Infrastructure", terms: ["ai infra", "mlops", "gpu", "inference", "vector", "agent", "mcp", "tool calling"] },
    { label: "Developer Tools", terms: ["developer tools", "devtools", "sdk", "cli", "api", "open source", "open-source", "graphql"] },
    { label: "Fintech", terms: ["fintech", "payments", "upi", "lending", "wealth", "trading", "credit", "banking"] },
    { label: "B2B SaaS", terms: ["saas", "b2b", "enterprise", "workflow", "automation", "crm", "compliance"] },
    { label: "Consumer & Commerce", terms: ["consumer product", "consumer internet", "e-commerce", "ecommerce", "quick commerce", "marketplace", "d2c", "retail"] },
    { label: "Deeptech & Hardware", terms: ["deeptech", "spacetech", "satellite", "aerospace", "electric vehicle", "hardware", "robotics", "embedded"] },
    { label: "Healthtech", terms: ["healthtech", "health", "wearable", "biotech", "fitness"] },
    { label: "Early-stage teams", terms: ["early-stage", "seed", "series a", "founding engineer", "0 to 1", "0-to-1", "startup"] }
  ];

  const EDUCATION_TERMS = [
    "iit", "bits", "nit", "iiit", "iim", "university", "institute", "college",
    "b.tech", "btech", "m.tech", "mtech", "b.e", "bachelor", "master", "mba", "ph.d", "phd", "b.sc", "m.sc"
  ];

  const EXPERIENCE_TERMS = [
    "intern", "engineer", "developer", "founder", "co-founder", "product manager",
    "designer", "analyst", "fellow", "lead", "architect", "researcher", "worked at"
  ];

  const NON_COMPANY_WORDS = /^(iit|nit|iiit|iim|bits|bengaluru|bangalore|mumbai|chennai|hyderabad|delhi|new delhi|pune|gurugram|india|remote|present|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i;

  async function inflateBytes(compressedBytes, format) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("DecompressionStream unavailable in this browser.");
    }
    const stream = new Blob([compressedBytes]).stream().pipeThrough(new DecompressionStream(format));
    const buffer = await new Response(stream).arrayBuffer();
    return new Uint8Array(buffer);
  }

  function decodeXmlDocument(xmlBytes) {
    const xmlText = new TextDecoder("utf-8").decode(xmlBytes);
    return xmlText
      .replace(/<\/w:p>/g, "\n")
      .replace(/<\/w:tr>/g, "\n")
      .replace(/<w:tab\/>/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/[ \t]+/g, " ")
      .replace(/\n\s+/g, "\n")
      .trim();
  }

  function findZipCentralEntry(bytes, view, targetName) {
    // Search backwards for End of Central Directory (0x06054b50)
    const minPos = Math.max(0, bytes.length - 65557);
    let eocdOffset = -1;
    for (let i = bytes.length - 22; i >= minPos; i -= 1) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) return null;

    const cdOffset = view.getUint32(eocdOffset + 16, true);
    const totalEntries = view.getUint16(eocdOffset + 10, true);
    let pos = cdOffset;

    for (let idx = 0; idx < totalEntries && pos + 46 <= bytes.length; idx += 1) {
      if (view.getUint32(pos, true) !== 0x02014b50) break;
      const compression = view.getUint16(pos + 10, true);
      const compSize = view.getUint32(pos + 20, true);
      const nameLen = view.getUint16(pos + 28, true);
      const extraLen = view.getUint16(pos + 30, true);
      const commentLen = view.getUint16(pos + 32, true);
      const localHeaderOffset = view.getUint32(pos + 42, true);
      const name = new TextDecoder().decode(bytes.slice(pos + 46, pos + 46 + nameLen));

      if (name === targetName) {
        const localNameLen = view.getUint16(localHeaderOffset + 26, true);
        const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        return { compression, dataStart, dataEnd: dataStart + compSize };
      }
      pos += 46 + nameLen + extraLen + commentLen;
    }
    return null;
  }

  async function extractDocxText(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);

    // Prefer Central Directory (handles Word / Google Docs bit-3 data descriptors)
    const centralEntry = findZipCentralEntry(bytes, view, "word/document.xml");
    if (centralEntry) {
      const entryBytes = bytes.slice(centralEntry.dataStart, centralEntry.dataEnd);
      const xmlBytes = centralEntry.compression === 8
        ? await inflateBytes(entryBytes, "deflate-raw")
        : centralEntry.compression === 0
          ? entryBytes
          : null;
      if (!xmlBytes) throw new Error("Unsupported DOCX compression method.");
      return decodeXmlDocument(xmlBytes);
    }

    // Fallback: sequential local file header scan
    let offset = 0;
    while (offset + 30 < bytes.length) {
      const sig = view.getUint32(offset, true);
      if (sig !== 0x04034b50) break;
      const compression = view.getUint16(offset + 8, true);
      const compSize = view.getUint32(offset + 18, true);
      const nameLen = view.getUint16(offset + 26, true);
      const extraLen = view.getUint16(offset + 28, true);
      const fileName = new TextDecoder().decode(bytes.slice(offset + 30, offset + 30 + nameLen));
      const dataStart = offset + 30 + nameLen + extraLen;
      const dataEnd = dataStart + compSize;

      if (fileName === "word/document.xml" && compSize > 0) {
        const entryBytes = bytes.slice(dataStart, dataEnd);
        const xmlBytes = compression === 8
          ? await inflateBytes(entryBytes, "deflate-raw")
          : compression === 0
            ? entryBytes
            : null;
        if (!xmlBytes) throw new Error("Unsupported DOCX compression method.");
        return decodeXmlDocument(xmlBytes);
      }
      if (compSize === 0) break;
      offset = dataEnd;
    }

    throw new Error("Could not locate document text inside DOCX. Try pasting your CV text below.");
  }

  function decodePdfLiteral(str) {
    return str
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, " ")
      .replace(/\\t/g, " ")
      .replace(/\\\(/g, "(")
      .replace(/\\\)/g, ")")
      .replace(/\\\\/g, "\\");
  }

  function decodePdfHex(hex) {
    const clean = hex.replace(/\s+/g, "");
    if (clean.length < 2) return "";
    let out = "";
    for (let i = 0; i + 1 < clean.length; i += 2) {
      const code = parseInt(clean.slice(i, i + 2), 16);
      if (code >= 32 && code <= 126) out += String.fromCharCode(code);
    }
    return out;
  }

  function extractPdfStringsFromChunk(textChunk) {
    const fragments = [];
    const tjRegex = /\((?:[^()\\]|\\.)*\)\s*(?:Tj|'|")/g;
    let m;
    while ((m = tjRegex.exec(textChunk)) !== null) {
      const inner = m[0].replace(/\)\s*(?:Tj|'|")$/, "").slice(1);
      fragments.push(decodePdfLiteral(inner));
    }
    const hexRegex = /<([0-9a-fA-F\s]{2,})>\s*Tj/g;
    while ((m = hexRegex.exec(textChunk)) !== null) {
      const decoded = decodePdfHex(m[1]);
      if (decoded.trim()) fragments.push(decoded);
    }
    const tjArrayRegex = /\[([^\]]+)\]\s*TJ/g;
    while ((m = tjArrayRegex.exec(textChunk)) !== null) {
      const innerParts = m[1].match(/\((?:[^()\\]|\\.)*\)|<[0-9a-fA-F\s]+>/g) || [];
      const joined = innerParts.map((p) => (
        p.startsWith("<") ? decodePdfHex(p.slice(1, -1)) : decodePdfLiteral(p.slice(1, -1))
      )).join("");
      if (joined.trim()) fragments.push(joined);
    }
    return fragments.join(" ");
  }

  async function extractPdfText(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const latin1 = new TextDecoder("latin1").decode(bytes);
    const extracted = [];
    let cursor = 0;

    while (cursor < latin1.length) {
      const streamIdx = latin1.indexOf("stream", cursor);
      if (streamIdx === -1) break;
      if (streamIdx > 0 && /[a-z]/i.test(latin1[streamIdx - 1])) {
        cursor = streamIdx + 6;
        continue;
      }
      const headerWindow = latin1.slice(Math.max(0, streamIdx - 280), streamIdx);
      let dataStart = streamIdx + 6;
      if (latin1[dataStart] === "\r" && latin1[dataStart + 1] === "\n") dataStart += 2;
      else if (latin1[dataStart] === "\n") dataStart += 1;

      const endIdx = latin1.indexOf("endstream", dataStart);
      if (endIdx === -1) break;

      let dataEnd = endIdx;
      if (dataEnd > dataStart && bytes[dataEnd - 1] === 0x0a) dataEnd -= 1;
      if (dataEnd > dataStart && bytes[dataEnd - 1] === 0x0d) dataEnd -= 1;

      const rawSlice = bytes.slice(dataStart, dataEnd);
      let decodedText = "";
      if (/\/FlateDecode/.test(headerWindow)) {
        try {
          const inflated = await inflateBytes(rawSlice, "deflate");
          decodedText = new TextDecoder("latin1").decode(inflated);
        } catch {
          try {
            const inflatedRaw = await inflateBytes(rawSlice, "deflate-raw");
            decodedText = new TextDecoder("latin1").decode(inflatedRaw);
          } catch {
            decodedText = "";
          }
        }
      } else {
        decodedText = latin1.slice(dataStart, dataEnd);
      }

      if (decodedText && /(?:Tj|TJ|'|")/.test(decodedText)) {
        const piece = extractPdfStringsFromChunk(decodedText).trim();
        if (piece) extracted.push(piece);
      }
      cursor = endIdx + 9;
    }

    const joined = extracted.join("\n").replace(/[ \t]+/g, " ").trim();
    if (joined.length < 30) {
      throw new Error("Could not decode text from this PDF (it may be scanned or use custom font encoding). Paste your CV text below instead.");
    }
    return joined;
  }

  function extractStructuredFacts(rawText) {
    const cleanText = String(rawText || "").replace(/\r\n/g, "\n").trim();
    const lines = cleanText.split("\n").map((l) => l.trim()).filter(Boolean);
    const lower = cleanText.toLowerCase();

    const emailMatch = cleanText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const urlMatch = cleanText.match(/https?:\/\/(?:www\.)?(?:github\.com|linkedin\.com|x\.com|[^\s)]+)/i);

    const firstLineName = lines
      .slice(0, 4)
      .map((l) => l.split(/[|•·]/)[0].trim())
      .find(
        (cand) =>
          /^[A-Za-z][A-Za-z .'-]{2,42}$/.test(cand) &&
          !/resume|curriculum|vitae|experience|education|skills|summary|contact|profile|email|phone/i.test(cand)
      );

    const eduLines = lines.filter((line) =>
      EDUCATION_TERMS.some((term) => line.toLowerCase().includes(term))
    );

    const expLines = lines.filter(
      (line) =>
        EXPERIENCE_TERMS.some((term) => line.toLowerCase().includes(term)) &&
        !EDUCATION_TERMS.some((term) => line.toLowerCase().startsWith(term))
    );

    const pastCompanies = [];
    const companyPatterns = [
      /(?:at|@)\s+([A-Z][A-Za-z0-9&.\- ]{1,28})/g,
      /^([A-Z][A-Za-z0-9&.\- ]{1,26})\s*[—–|-]\s*(?:Software|Product|Engineering|Intern|Developer|Analyst|Founder|Lead)/gm,
      /(?:Software|Product|Engineering|ML|AI|Frontend|Backend|Full[- ]?Stack)\s+(?:Intern|Engineer|Developer)\s*[-–|@,]\s*([A-Z][A-Za-z0-9&.\- ]{1,28})/gi
    ];
    for (const regex of companyPatterns) {
      let match;
      while ((match = regex.exec(cleanText)) !== null) {
        const candidate = match[1].trim().replace(/[.,;:]+$/, "");
        if (
          candidate.length >= 2 &&
          !NON_COMPANY_WORDS.test(candidate) &&
          !pastCompanies.includes(candidate)
        ) {
          pastCompanies.push(candidate);
        }
      }
    }

    const skills = KNOWN_SKILLS.filter((skill) => {
      const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(lower);
    });

    const interests = KNOWN_INTERESTS.filter((item) =>
      item.terms.some((term) => {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(lower);
      })
    ).map((item) => item.label);

    return {
      rawText: cleanText,
      name: firstLineName || "",
      email: emailMatch ? emailMatch[0] : "",
      portfolioUrl: urlMatch ? urlMatch[0] : "",
      education: eduLines.slice(0, 2).join(" · "),
      pastCompanies: pastCompanies.slice(0, 6).join(", "),
      experience: expLines.slice(0, 4).join("\n"),
      skills: skills.join(", "),
      interests: interests.join(", ")
    };
  }

  async function parseFile(file) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    let text = "";
    if (ext === "txt" || ext === "md") {
      text = await file.text();
    } else if (ext === "docx") {
      const buf = await file.arrayBuffer();
      text = await extractDocxText(buf);
    } else if (ext === "pdf") {
      const buf = await file.arrayBuffer();
      text = await extractPdfText(buf);
    } else {
      throw new Error("Supported file types: .txt, .md, .docx, and text-based .pdf (or paste CV text).");
    }
    return extractStructuredFacts(text);
  }

  window.CVParser = {
    parseFile,
    extractStructuredFacts
  };
})();
