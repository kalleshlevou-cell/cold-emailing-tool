import dns from "node:dns/promises";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

dns.setServers(["1.1.1.1", "8.8.8.8"]);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const TARGETS = [
  { id: "sarvam", domain: "sarvam.ai", founder: "Pratyush Kumar" },
  { id: "composio", domain: "composio.dev", founder: "Soham Ganatra" },
  { id: "emergent", domain: "emergent.sh", founder: "Mukund Jha" },
  { id: "neysa", domain: "neysa.ai", founder: "Sharad Sanghi" },
  { id: "hasura", domain: "hasura.io", founder: "Tanmai Gopal" },
  { id: "appsmith", domain: "appsmith.com", founder: "Abhishek Nayak" },
  { id: "rocketlane", domain: "rocketlane.com", founder: "Srikrishnan Ganesan" },
  { id: "sprinto", domain: "sprinto.com", founder: "Girish Redekar" },
  { id: "ultrahuman", domain: "ultrahuman.com", founder: "Mohit Kumar" },
  { id: "pixxel", domain: "pixxel.space", founder: "Awais Ahmed" },
  { id: "agnikul", domain: "agnikul.in", founder: "Srinath Ravichandran" },
  { id: "setu", domain: "setu.co", founder: "Sahil Kini" },
  { id: "smallcase", domain: "smallcase.com", founder: "Vasanth Kamath" },
  { id: "groww", domain: "groww.in", founder: "Lalit Keshre" },
  { id: "ather", domain: "atherenergy.com", founder: "Tarun Mehta" },
  { id: "razorpay", domain: "razorpay.com", founder: "Harshil Mathur" },
  { id: "zerodha", domain: "zerodha.com", founder: "Nithin Kamath" },
  { id: "cred", domain: "cred.club", founder: "Kunal Shah" },
  { id: "zepto", domain: "zeptonow.com", founder: "Aadit Palicha" },
  { id: "postman", domain: "postman.com", founder: "Abhinav Asthana" },
  { id: "browserstack", domain: "browserstack.com", founder: "Ritesh Arora" },
  { id: "darwinbox", domain: "darwinbox.com", founder: "Rohit Chennamaneni" }
];

function inferMailProvider(mxHosts) {
  const joined = mxHosts.join(" ").toLowerCase();
  if (joined.includes("google") || joined.includes("aspmx")) return "Google Workspace";
  if (joined.includes("outlook") || joined.includes("protection.outlook")) return "Microsoft 365";
  if (joined.includes("zoho")) return "Zoho Mail";
  if (joined.includes("proton")) return "Proton Mail";
  if (joined.includes("mimecast") || joined.includes("pphosted")) return "Enterprise Relay (Mimecast/Proofpoint)";
  return mxHosts.length ? "Custom MX" : "No MX found";
}

function generateCandidates(founderName, domain) {
  const parts = founderName.toLowerCase().replace(/[^a-z\s]/g, "").trim().split(/\s+/);
  const first = parts[0] || "";
  const last = parts[parts.length - 1] || "";
  if (!first) return [];
  if (!last || first === last) return [`${first}@${domain}`];
  return [
    `${first}@${domain}`,
    `${first}.${last}@${domain}`,
    `${first[0]}${last}@${domain}`,
    `${first}${last[0]}@${domain}`
  ];
}

async function inspectDomain(target) {
  const result = {
    id: target.id,
    domain: target.domain,
    candidates: generateCandidates(target.founder, target.domain),
    mxValid: false,
    mxHosts: [],
    provider: "Unknown",
    spfPresent: false,
    dmarcPresent: false,
    checkedAt: new Date().toISOString().slice(0, 10)
  };

  try {
    const mx = await dns.resolveMx(target.domain);
    const sorted = mx.sort((a, b) => a.priority - b.priority).map((r) => r.exchange);
    result.mxValid = sorted.length > 0;
    result.mxHosts = sorted.slice(0, 3);
    result.provider = inferMailProvider(sorted);
  } catch (err) {
    result.mxError = err.code || err.message;
  }

  try {
    const txt = await dns.resolveTxt(target.domain);
    const flat = txt.map((chunks) => chunks.join(""));
    result.spfPresent = flat.some((line) => line.toLowerCase().startsWith("v=spf1"));
  } catch {
    result.spfPresent = false;
  }

  try {
    const dmarcTxt = await dns.resolveTxt(`_dmarc.${target.domain}`);
    const flat = dmarcTxt.map((chunks) => chunks.join(""));
    result.dmarcPresent = flat.some((line) => line.toLowerCase().startsWith("v=dmarc1"));
  } catch {
    result.dmarcPresent = false;
  }

  return result;
}

const results = await Promise.all(TARGETS.map(inspectDomain));
const outPath = path.join(rootDir, "data", "mx-verification.json");
await fs.writeFile(outPath, JSON.stringify(results, null, 2), "utf8");

const snapshotMap = Object.fromEntries(
  results.map((r) => [
    r.id,
    {
      domain: r.domain,
      mxValid: r.mxValid,
      mxHosts: r.mxHosts,
      provider: r.provider,
      spfPresent: r.spfPresent,
      dmarcPresent: r.dmarcPresent,
      patterns: ["{first}@" + r.domain, "{first}.{last}@" + r.domain, "{f}{last}@" + r.domain],
      checkedAt: r.checkedAt
    }
  ])
);
await fs.writeFile(
  path.join(rootDir, "data", "mx-snapshot.js"),
  `window.MX_SNAPSHOT = ${JSON.stringify(snapshotMap, null, 2)};\n`,
  "utf8"
);

console.log(`Checked ${results.length} startup domains. MX valid: ${results.filter((r) => r.mxValid).length}/${results.length}`);
for (const r of results) {
  console.log(`${r.id.padEnd(14)} ${r.domain.padEnd(18)} MX:${r.mxValid ? "OK" : "ERR"}  Provider:${r.provider.padEnd(20)} SPF:${r.spfPresent ? "Y" : "N"} DMARC:${r.dmarcPresent ? "Y" : "N"}  Pattern:${r.candidates[0]}`);
}
