import dns from "node:dns/promises";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

dns.setServers(["1.1.1.1", "8.8.8.8"]);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png"
};

function inferMailProvider(mxHosts) {
  const joined = mxHosts.join(" ").toLowerCase();
  if (joined.includes("google") || joined.includes("aspmx")) return "Google Workspace";
  if (joined.includes("outlook") || joined.includes("protection.outlook")) return "Microsoft 365";
  if (joined.includes("zoho")) return "Zoho Mail";
  if (joined.includes("proton")) return "Proton Mail";
  if (joined.includes("mimecast") || joined.includes("pphosted")) return "Enterprise Relay";
  return mxHosts.length ? "Custom MX" : "No MX found";
}

function generateCandidates(founderName, domain) {
  const parts = String(founderName || "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const first = parts[0] || "";
  const last = parts[parts.length - 1] || "";
  if (!first || !domain) return [];
  if (!last || first === last) return [`${first}@${domain}`];
  return [
    `${first}@${domain}`,
    `${first}.${last}@${domain}`,
    `${first[0]}${last}@${domain}`,
    `${first}${last[0]}@${domain}`
  ];
}

async function verifyDomain(domain, founder) {
  const cleanDomain = String(domain || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0];

  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanDomain)) {
    return { error: "Invalid domain format" };
  }

  const out = {
    domain: cleanDomain,
    candidates: generateCandidates(founder, cleanDomain),
    mxValid: false,
    mxHosts: [],
    provider: "Unknown",
    spfPresent: false,
    dmarcPresent: false,
    checkedAt: new Date().toISOString()
  };

  try {
    const mx = await dns.resolveMx(cleanDomain);
    const sorted = mx.sort((a, b) => a.priority - b.priority).map((r) => r.exchange);
    out.mxValid = sorted.length > 0;
    out.mxHosts = sorted.slice(0, 3);
    out.provider = inferMailProvider(sorted);
  } catch (err) {
    out.mxError = err.code || "DNS lookup unavailable";
  }

  try {
    const txt = await dns.resolveTxt(cleanDomain);
    out.spfPresent = txt.map((c) => c.join("")).some((l) => l.toLowerCase().startsWith("v=spf1"));
  } catch {
    out.spfPresent = false;
  }

  try {
    const dmarc = await dns.resolveTxt(`_dmarc.${cleanDomain}`);
    out.dmarcPresent = dmarc.map((c) => c.join("")).some((l) => l.toLowerCase().startsWith("v=dmarc1"));
  } catch {
    out.dmarcPresent = false;
  }

  return out;
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/api/health" && req.method === "GET") {
    return sendJson(res, 200, { ok: true, mode: "node-companion", safeTestOnly: true });
  }

  if (url.pathname === "/api/verify-domain" && req.method === "GET") {
    const domain = url.searchParams.get("domain") || "";
    const founder = url.searchParams.get("founder") || "";
    const result = await verifyDomain(domain, founder);
    return sendJson(res, result.error ? 400 : 200, result);
  }

  if (url.pathname === "/api/test-send" && req.method === "POST") {
    try {
      const body = JSON.parse(await readBody(req) || "{}");
      const to = String(body.to || "").trim();
      const userEmail = String(body.userEmail || "").trim();
      const subject = String(body.subject || "").trim();
      const message = String(body.body || "").trim();

      if (!to || !userEmail || to.toLowerCase() !== userEmail.toLowerCase()) {
        return sendJson(res, 403, {
          error: "Assignment safety guard: test sends may only target your own profile email."
        });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
        return sendJson(res, 400, { error: "Enter a valid test email address in your profile." });
      }

      const eml = [
        `From: Orbit Test Sandbox <${to}>`,
        `To: ${to}`,
        `Subject: [TEST PREVIEW] ${subject}`,
        `Date: ${new Date().toUTCString()}`,
        `X-Orbit-Target-Startup: ${String(body.companyName || "Unknown").replace(/[\r\n]/g, " ")}`,
        `X-Orbit-Safety-Mode: Assignment-Test-Only`,
        "Content-Type: text/plain; charset=utf-8",
        "",
        message,
        "",
        "---",
        `Generated by Orbit · Test send addressed strictly to ${to}. No external founder was emailed.`
      ].join("\r\n");

      const outboxDir = path.join(__dirname, "outbox-test");
      await fs.mkdir(outboxDir, { recursive: true });
      const safeName = `${Date.now()}-${String(body.companyId || "draft").replace(/[^a-z0-9-_]/gi, "")}.eml`;
      await fs.writeFile(path.join(outboxDir, safeName), eml, "utf8");

      return sendJson(res, 200, {
        ok: true,
        file: `outbox-test/${safeName}`,
        to,
        eml
      });
    } catch {
      return sendJson(res, 400, { error: "Invalid JSON payload" });
    }
  }

  const reqPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const resolved = path.resolve(__dirname, `.${reqPath}`);
  if (!resolved.startsWith(__dirname)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  try {
    const stat = await fs.stat(resolved);
    if (stat.isDirectory()) {
      res.writeHead(403);
      return res.end("Forbidden");
    }
    const ext = path.extname(resolved).toLowerCase();
    const content = await fs.readFile(resolved);
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    return res.end(content);
  } catch {
    res.writeHead(404);
    return res.end("Not found");
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Orbit server running at http://127.0.0.1:${PORT}`);
});
