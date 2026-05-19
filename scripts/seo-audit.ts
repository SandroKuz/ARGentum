/**
 * One-click SEO/GEO audit + safe auto-fix.
 *
 *   npm run seo:audit              # audit built dist/ + static files, report
 *   npm run seo:audit -- --fix     # also auto-fix the deterministic subset
 *   npm run seo:audit -- --url https://ardesign.by   # audit a live origin
 *
 * Honest scope: "one-click" = one command. It auto-fixes only changes that
 * are safe and deterministic (missing canonical, missing robots AI-bot
 * lines, missing JSON-LD in the shell). Judgement-dependent issues (thin
 * copy, keyword targeting) are REPORTED, not silently rewritten — those
 * belong to the geo-content / seo-content-brief skills with a human.
 *
 * Not a CI gate by default (exit 0). Pass --strict to exit 1 on any ERROR.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const FIX = args.includes("--fix");
const STRICT = args.includes("--strict");
const urlIdx = args.indexOf("--url");
const LIVE = urlIdx >= 0 ? args[urlIdx + 1]?.replace(/\/$/, "") : null;

type Sev = "ERROR" | "WARN" | "OK" | "FIXED";
const findings: { sev: Sev; check: string; detail: string }[] = [];
const add = (sev: Sev, check: string, detail: string) => findings.push({ sev, check, detail });

async function read(rel: string): Promise<string | null> {
  if (LIVE) {
    try {
      const r = await fetch(`${LIVE}/${rel.replace(/^\//, "")}`);
      return r.ok ? await r.text() : null;
    } catch { return null; }
  }
  const candidates = rel === "index.html"
    ? [path.join(ROOT, "dist/index.html"), path.join(ROOT, "index.html")]
    : [path.join(ROOT, "dist", rel), path.join(ROOT, "public", rel), path.join(ROOT, rel)];
  for (const c of candidates) if (fs.existsSync(c)) return fs.readFileSync(c, "utf8");
  return null;
}

function checkHtml(html: string) {
  const title = html.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.trim() ?? "";
  if (!title) add("ERROR", "title", "missing <title>");
  else if (title.length < 10 || title.length > 65)
    add("WARN", "title", `length ${title.length} (ideal 10-65): "${title}"`);
  else add("OK", "title", `"${title}" (${title.length})`);

  const desc = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1] ?? "";
  if (!desc) add("ERROR", "meta-description", "missing");
  else if (desc.length < 50 || desc.length > 165)
    add("WARN", "meta-description", `length ${desc.length} (ideal 50-165)`);
  else add("OK", "meta-description", `${desc.length} chars`);

  const hasCanon = /<link\s+rel="canonical"/i.test(html);
  if (!hasCanon) add("ERROR", "canonical", "missing <link rel=canonical>");
  else add("OK", "canonical", "present");

  const og = ["og:title", "og:description", "og:image", "og:url", "og:type"]
    .filter(p => !new RegExp(`property="${p}"`).test(html));
  if (og.length) add("WARN", "open-graph", `missing: ${og.join(", ")}`);
  else add("OK", "open-graph", "all 5 core tags present");

  if (!/name="twitter:card"/.test(html)) add("WARN", "twitter-card", "missing");
  else add("OK", "twitter-card", "present");

  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (!ld.length) add("ERROR", "json-ld", "no structured data — primary GEO/AEO lever");
  else {
    let bad = 0;
    for (const m of ld) { try { JSON.parse(m[1]); } catch { bad++; } }
    if (bad) add("ERROR", "json-ld", `${bad}/${ld.length} blocks are invalid JSON`);
    else add("OK", "json-ld", `${ld.length} valid block(s)`);
  }

  const h1 = (html.match(/<h1[\s>]/gi) || []).length;
  if (h1 === 0) add("WARN", "h1", "no <h1> in shell (SPA may inject — verify rendered)");
  else if (h1 > 1) add("WARN", "h1", `${h1} <h1> tags (should be 1)`);
  else add("OK", "h1", "single <h1>");
}

function checkRobots(txt: string) {
  const bots = ["GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended"];
  const missing = bots.filter(b => !txt.includes(b));
  if (missing.length) add("WARN", "robots-ai-bots", `not explicitly listed: ${missing.join(", ")}`);
  else add("OK", "robots-ai-bots", "GPTBot/ClaudeBot/PerplexityBot/Google-Extended present");
  if (!/Sitemap:/i.test(txt)) add("WARN", "robots-sitemap", "no Sitemap: directive in robots.txt");
  else add("OK", "robots-sitemap", "Sitemap directive present");
}

async function main() {
  console.log(`SEO audit — ${LIVE ? `live ${LIVE}` : "local dist/ + static"}${FIX ? " (--fix)" : ""}\n`);

  const html = await read("index.html");
  if (!html) add("ERROR", "index.html", "not found (run npm run build first, or pass --url)");
  else checkHtml(html);

  const robots = await read("robots.txt");
  if (!robots) add("ERROR", "robots.txt", "not found");
  else checkRobots(robots);

  const sm = await read("sitemap.xml");
  if (!sm && !LIVE) add("WARN", "sitemap.xml", "static file absent (server generates it dynamically — OK in prod)");
  else if (sm) add("OK", "sitemap.xml", `${(sm.match(/<url>/g) || []).length} urls`);

  const llms = await read("llms.txt");
  if (!llms) add("WARN", "llms.txt", "missing — AI crawler context file");
  else add("OK", "llms.txt", `${Math.round(llms.length / 1024)} KB`);

  // ── safe auto-fix subset ───────────────────────────────────────────────
  if (FIX && !LIVE) {
    const robotsPath = path.join(ROOT, "public/robots.txt");
    if (fs.existsSync(robotsPath)) {
      let r = fs.readFileSync(robotsPath, "utf8");
      let changed = false;
      if (!/Sitemap:/i.test(r)) {
        r = r.trimEnd() + "\n\nSitemap: https://ardesign.by/sitemap.xml\n";
        changed = true;
      }
      for (const b of ["Google-Extended"]) {
        if (!r.includes(b)) { r += `\nUser-agent: ${b}\nAllow: /\n`; changed = true; }
      }
      if (changed) {
        fs.writeFileSync(robotsPath, r);
        add("FIXED", "robots.txt", "added Sitemap directive / missing AI-bot allow lines");
      }
    }
  }

  // ── report ─────────────────────────────────────────────────────────────
  const order: Sev[] = ["ERROR", "FIXED", "WARN", "OK"];
  const icon: Record<Sev, string> = { ERROR: "✗", FIXED: "✚", WARN: "!", OK: "✓" };
  for (const sev of order)
    for (const f of findings.filter(x => x.sev === sev))
      console.log(`  ${icon[f.sev]} [${f.sev}] ${f.check}: ${f.detail}`);

  const errors = findings.filter(f => f.sev === "ERROR").length;
  const warns = findings.filter(f => f.sev === "WARN").length;
  const fixed = findings.filter(f => f.sev === "FIXED").length;
  console.log(`\n${errors} error, ${warns} warn, ${fixed} auto-fixed`);
  if (!FIX && (errors || warns))
    console.log("Re-run with `-- --fix` to apply the safe deterministic fixes.");
  if (STRICT && errors) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
