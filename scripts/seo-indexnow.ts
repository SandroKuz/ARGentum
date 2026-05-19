/**
 * IndexNow auto-submit — real, free, instant indexing for Yandex + Bing.
 *
 *   npm run seo:indexnow                 # submit all sitemap URLs
 *   npm run seo:indexnow -- --url https://ardesign.by/model/5   # one URL
 *
 * HONEST scope of "auto-index in Google/Yandex/ChatGPT/Claude/Perplexity":
 *
 *   • Yandex + Bing  → IndexNow protocol (THIS script). Instant, free, no auth.
 *   • Google         → does NOT support IndexNow. Use Search Console +
 *                       (optionally) the Indexing API with an OAuth service
 *                       account. Documented in docs/SEO.md, not automated
 *                       here (needs a GCP service-account key — a secret).
 *   • ChatGPT/Claude/Perplexity → there is NO "submit a URL" endpoint.
 *                       They CRAWL. The levers that actually work are
 *                       already shipped: llms.txt, robots AI-bot allowlist
 *                       (GPTBot/ClaudeBot/PerplexityBot), and JSON-LD
 *                       structured data. No script can "push" to them —
 *                       claiming otherwise would be theatre.
 *
 * Requires env INDEXNOW_KEY (32+ hex chars). On first run, generates one
 * and writes public/<key>.txt (the protocol's key-ownership proof file).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOST = (process.env.APP_URL || "https://ardesign.by").replace(/^https?:\/\//, "").replace(/\/$/, "");
const args = process.argv.slice(2);
const oneIdx = args.indexOf("--url");
const ONE = oneIdx >= 0 ? args[oneIdx + 1] : null;

function getOrCreateKey(): string {
  let key = process.env.INDEXNOW_KEY || "";
  if (!key) {
    // Look for an existing public/<hex>.txt key-proof file
    const pub = path.join(ROOT, "public");
    const existing = fs.existsSync(pub)
      ? fs.readdirSync(pub).find(f => /^[a-f0-9]{32,}\.txt$/.test(f))
      : undefined;
    if (existing) key = existing.replace(/\.txt$/, "");
    else key = crypto.randomBytes(16).toString("hex");
  }
  const proof = path.join(ROOT, "public", `${key}.txt`);
  if (!fs.existsSync(proof)) {
    fs.writeFileSync(proof, key);
    console.log(`  generated key-proof file: public/${key}.txt`);
    console.log(`  → deploy it so https://${HOST}/${key}.txt returns the key`);
  }
  return key;
}

async function collectUrls(): Promise<string[]> {
  if (ONE) return [ONE];
  // Prefer the live dynamic sitemap; fall back to static file.
  let xml: string | null = null;
  try {
    const r = await fetch(`https://${HOST}/sitemap.xml`);
    if (r.ok) xml = await r.text();
  } catch { /* offline — try local */ }
  if (!xml) {
    const local = path.join(ROOT, "dist/sitemap.xml");
    if (fs.existsSync(local)) xml = fs.readFileSync(local, "utf8");
  }
  if (!xml) return [];
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
}

async function main() {
  const key = getOrCreateKey();
  const urls = await collectUrls();
  if (!urls.length) {
    console.log("No URLs found (sitemap unreachable + no dist/sitemap.xml). Nothing to submit.");
    return;
  }
  console.log(`IndexNow: submitting ${urls.length} URL(s) for ${HOST}`);

  const payload = {
    host: HOST,
    key,
    keyLocation: `https://${HOST}/${key}.txt`,
    urlList: urls.slice(0, 10000),
  };

  // One ping to api.indexnow.org fans out to all participating engines
  // (Yandex, Bing, Seznam, Naver). Yandex + Bing are our targets in BY.
  const endpoints = ["https://api.indexnow.org/indexnow", "https://yandex.com/indexnow"];
  for (const ep of endpoints) {
    try {
      const r = await fetch(ep, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(payload),
      });
      console.log(`  ${ep} → HTTP ${r.status} ${r.status === 200 || r.status === 202 ? "OK" : await r.text()}`);
    } catch (e) {
      console.log(`  ${ep} → network error: ${(e as Error).message}`);
    }
  }
  console.log("\nGoogle: not via IndexNow — see docs/SEO.md (Search Console / Indexing API).");
  console.log("ChatGPT/Claude/Perplexity: no submit API — they crawl. llms.txt + robots + JSON-LD already shipped.");
}

main().catch(e => { console.error(e); process.exit(1); });
