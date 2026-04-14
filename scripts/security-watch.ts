#!/usr/bin/env npx tsx
/**
 * ARdesign Security Watcher — 24/7 daemon
 *
 * Monitors routes/, server.ts, lib/ for file changes.
 * On every save: runs a targeted Claude Opus 4.6 security scan
 * of the changed file and logs findings with severity.
 *
 * Usage:
 *   ANTHROPIC_API_KEY=sk-... npx tsx scripts/security-watch.ts
 *
 * Keep running with systemd (see deploy/security.service) or:
 *   nohup ANTHROPIC_API_KEY=sk-... npx tsx scripts/security-watch.ts &
 */

import Anthropic from "@anthropic-ai/sdk";
import fs from "fs";
import path from "path";

const ROOT   = path.resolve(import.meta.dirname ?? process.cwd(), "..");
const LOG    = path.join(ROOT, "logs", "security-watch.log");
const REPORT = path.join(ROOT, "logs", "security-findings.jsonl");

// ── Files / dirs to watch ────────────────────────────────────────────────────
const WATCH_PATHS = [
  "server.ts",
  "routes",
  "lib",
];

// ── Quick-scan prompt (focused, fast, cheap) ─────────────────────────────────
function buildWatchPrompt(filePath: string, content: string): string {
  return `You are a security auditor doing a real-time diff review.

A developer just saved this file: ${filePath}

Scan ONLY for NEW or CHANGED code patterns that could introduce vulnerabilities.
Focus on: injection, SSRF, auth bypass, missing validation, insecure deserialization,
path traversal, privilege escalation, hardcoded secrets, open redirect.

File contents:
\`\`\`typescript
${content.slice(0, 6000)}
\`\`\`

Respond in this EXACT format (no intro, no preamble):

FINDINGS: <number>
<If 0 findings, write only: CLEAN — no issues detected>
<Otherwise list each as:>
[CRITICAL|HIGH|MEDIUM|LOW] line ~<N>: <one-sentence description>
RECOMMENDATION: <one-sentence fix>
---`;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function ensureLogDir() {
  const dir = path.join(ROOT, "logs");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function log(msg: string) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try { fs.appendFileSync(LOG, line + "\n"); } catch { /* */ }
}

function appendFinding(file: string, text: string, severity: string) {
  try {
    fs.appendFileSync(REPORT, JSON.stringify({
      ts: new Date().toISOString(), file, severity, text,
    }) + "\n");
  } catch { /* */ }
}

// ── Debounce map ─────────────────────────────────────────────────────────────
const debounce = new Map<string, ReturnType<typeof setTimeout>>();
const DEBOUNCE_MS = 600;

// ── Scan a single file ────────────────────────────────────────────────────────
async function scanFile(client: Anthropic, relPath: string) {
  const abs = path.join(ROOT, relPath);
  if (!fs.existsSync(abs)) return;

  let content: string;
  try { content = fs.readFileSync(abs, "utf-8"); } catch { return; }

  log(`Scanning ${relPath} (${content.split("\n").length} lines)...`);

  try {
    const stream = client.messages.stream({
      model: "claude-opus-4-6",
      max_tokens: 1500,
      thinking: { type: "adaptive" },
      messages: [{ role: "user", content: buildWatchPrompt(relPath, content) }],
      system: "You are a security auditor. Be terse and precise. Only report real, exploitable issues you can see in the code.",
    });

    let result = "";
    stream.on("text", t => { result += t; });
    await stream.finalMessage();

    const clean = result.includes("CLEAN") || result.includes("FINDINGS: 0");
    if (clean) {
      log(`✓ CLEAN — ${relPath}`);
      return;
    }

    // Determine max severity in this result
    const hasCritical = /\[CRITICAL\]/i.test(result);
    const hasHigh     = /\[HIGH\]/i.test(result);
    const severity    = hasCritical ? "CRITICAL" : hasHigh ? "HIGH" : "MEDIUM";

    // Pretty-print findings to console
    const banner = hasCritical ? "🚨 CRITICAL" : hasHigh ? "⚠  HIGH" : "ℹ  FINDINGS";
    console.log(`\n${banner} in ${relPath}:\n${"─".repeat(60)}`);
    console.log(result.trim());
    console.log("─".repeat(60) + "\n");

    log(`${severity} findings in ${relPath}`);
    appendFinding(relPath, result.trim(), severity);

    // Write to separate alerts file for easy monitoring
    if (hasCritical || hasHigh) {
      const alertFile = path.join(ROOT, "logs", "security-alerts.log");
      fs.appendFileSync(alertFile,
        `\n=== ${severity} [${new Date().toISOString()}] ${relPath} ===\n${result.trim()}\n`
      );
    }
  } catch (e) {
    log(`scan error for ${relPath}: ${(e as Error).message}`);
  }
}

// ── Watch a path recursively ──────────────────────────────────────────────────
function watchPath(client: Anthropic, watchTarget: string) {
  const abs = path.join(ROOT, watchTarget);
  if (!fs.existsSync(abs)) return;

  fs.watch(abs, { recursive: true }, (event, filename) => {
    if (!filename) return;
    const ext = path.extname(filename);
    if (![".ts", ".js"].includes(ext)) return;

    const rel = path.join(watchTarget, filename);

    // Debounce rapid saves
    const existing = debounce.get(rel);
    if (existing) clearTimeout(existing);
    debounce.set(rel, setTimeout(() => {
      debounce.delete(rel);
      scanFile(client, rel).catch(e => log(`watch error: ${(e as Error).message}`));
    }, DEBOUNCE_MS));
  });

  log(`Watching: ${watchTarget}`);
}

// ── Entry point ───────────────────────────────────────────────────────────────
async function main() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("ANTHROPIC_API_KEY not set — security watcher cannot start");
    process.exit(1);
  }

  ensureLogDir();

  const client = new Anthropic({ apiKey });

  console.log("╔═══════════════════════════════════════════════════════╗");
  console.log("║  ARdesign Security Watcher — Claude Opus 4.6          ║");
  console.log("║  Monitoring routes/ · server.ts · lib/ — 24/7         ║");
  console.log("╚═══════════════════════════════════════════════════════╝");
  log("Security watcher started");

  for (const p of WATCH_PATHS) {
    watchPath(client, p);
  }

  console.log("\nWatcher active. Edit any .ts file in routes/ or lib/ to trigger scan.\n");
  console.log(`Logs → logs/security-watch.log`);
  console.log(`Alerts → logs/security-alerts.log`);
  console.log(`Findings → logs/security-findings.jsonl`);

  // Keep alive
  process.stdin.resume();

  // Graceful shutdown
  process.on("SIGINT", () => {
    log("Security watcher stopped (SIGINT)");
    process.exit(0);
  });
  process.on("SIGTERM", () => {
    log("Security watcher stopped (SIGTERM)");
    process.exit(0);
  });
}

main().catch(e => {
  console.error("Fatal:", e.message);
  process.exit(1);
});
