#!/usr/bin/env npx tsx
/**
 * ARdesign Security Scanner — powered by Claude Opus 4.6
 *
 * Reads all route files and key backend files, sends them to Claude
 * for an OWASP Top 10 + business-logic security audit.
 *
 * Usage:
 *   ANTHROPIC_API_KEY=sk-... npx tsx scripts/security-scan.ts [--json]
 *
 * Options:
 *   --json   Emit machine-readable JSON for CI/CD integration
 *   --file   Scan a specific file: --file routes/auth.ts
 */

import Anthropic from "@anthropic-ai/sdk";
import fs from "fs";
import path from "path";

// ─── Config ──────────────────────────────────────────────────────────────────

const ROOT = path.resolve(import.meta.dirname ?? process.cwd(), "..");

const SCAN_TARGETS: string[] = [
  "server.ts",
  "routes/_types.ts",
  "routes/auth.ts",
  "routes/catalog.ts",
  "routes/seller.ts",
  "routes/payments.ts",
  "routes/storage.ts",
  "routes/ar.ts",
  "routes/arHistory.ts",
  "routes/import.ts",
  "routes/push.ts",
  "routes/social.ts",
  "routes/admin.ts",
  "routes/ai.ts",
  "routes/referrals.ts",
  "routes/inquiries.ts",
  "lib/validate.ts",
];

const OUTPUT_JSON = process.argv.includes("--json");
const SPECIFIC_FILE = (() => {
  const idx = process.argv.indexOf("--file");
  return idx >= 0 ? process.argv[idx + 1] : null;
})();

// ─── Helpers ─────────────────────────────────────────────────────────────────

function readFile(rel: string): { path: string; content: string } | null {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return null;
  return { path: rel, content: fs.readFileSync(abs, "utf-8") };
}

function buildPrompt(files: { path: string; content: string }[]): string {
  const fileBlock = files
    .map(f => `### ${f.path}\n\`\`\`typescript\n${f.content}\n\`\`\``)
    .join("\n\n");

  return `You are an elite application-security researcher performing a white-box code audit.

Audit the following Node.js/Express backend source files for security vulnerabilities.
Focus on but not limited to OWASP Top 10 (2021):
  A01 Broken Access Control, A02 Cryptographic Failures, A03 Injection,
  A04 Insecure Design, A05 Security Misconfiguration, A06 Vulnerable Components,
  A07 Identity & Authentication Failures, A08 Software & Data Integrity Failures,
  A09 Security Logging & Monitoring Failures, A10 SSRF.

Also check for:
- Business logic flaws (e.g., privilege escalation, balance manipulation)
- Mass-assignment / parameter pollution
- Race conditions in DB transactions
- Timing attacks in token comparison
- Regex DoS (ReDoS)
- Insecure direct object references (IDOR)
- Missing idempotency on financial operations
- Webhook replay / signature bypass
- JWT algorithm confusion
- CORS misconfiguration
- Rate-limiting gaps on sensitive endpoints
- Sensitive data exposure in error messages or logs

---

${fileBlock}

---

Produce a structured report with this exact format:

## Executive Summary
[2-3 sentence overview of overall security posture]

## Findings

For each finding:

### [SEVERITY] — [Short Title]
**File:** \`path/to/file.ts\` **Line(s):** ~NN
**OWASP:** A0X — Category Name
**Description:** [What is vulnerable and why]
**Exploit Scenario:** [How an attacker would abuse this]
**Recommendation:** [Specific code fix with example if applicable]

Severity levels: CRITICAL | HIGH | MEDIUM | LOW | INFO

## Summary Table
| Severity | Count |
|----------|-------|
| CRITICAL | N |
| HIGH | N |
| MEDIUM | N |
| LOW | N |
| INFO | N |

## Overall Risk Score
[0–10 with brief justification]`;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("Error: ANTHROPIC_API_KEY environment variable is not set.");
    process.exit(1);
  }

  const client = new Anthropic({ apiKey });

  // Collect files
  const targets = SPECIFIC_FILE ? [SPECIFIC_FILE] : SCAN_TARGETS;
  const files = targets.map(t => readFile(t)).filter(Boolean) as {
    path: string;
    content: string;
  }[];

  if (files.length === 0) {
    console.error("No files found to scan.");
    process.exit(1);
  }

  const totalLines = files.reduce((sum, f) => sum + f.content.split("\n").length, 0);

  if (!OUTPUT_JSON) {
    console.log("╔═══════════════════════════════════════════════════╗");
    console.log("║     ARdesign Security Scanner — Claude Opus 4.6   ║");
    console.log("╚═══════════════════════════════════════════════════╝");
    console.log(`\nScanning ${files.length} files (${totalLines.toLocaleString()} total lines):`);
    files.forEach(f => console.log(`  • ${f.path}`));
    console.log("\nAnalyzing with Claude Opus 4.6 (adaptive thinking)...\n");
  }

  const prompt = buildPrompt(files);
  let reportText = "";

  // Stream the response for responsiveness
  const stream = client.messages.stream({
    model: "claude-opus-4-6",
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    messages: [{ role: "user", content: prompt }],
    system:
      "You are an expert application security auditor specializing in Node.js, Express, JWT, SQL injection, and OWASP Top 10. " +
      "Be precise, actionable, and cite exact line numbers where possible. " +
      "Do not hallucinate vulnerabilities — only report what you can see in the code.",
  });

  if (!OUTPUT_JSON) {
    // Stream report text live to console
    stream.on("text", text => {
      process.stdout.write(text);
      reportText += text;
    });
    await stream.finalMessage();
    console.log("\n");
  } else {
    // Collect full text for JSON output
    stream.on("text", text => {
      reportText += text;
    });
    await stream.finalMessage();
  }

  // Extract severity counts for exit code (CI/CD integration)
  const criticalMatch = reportText.match(/\|\s*CRITICAL\s*\|\s*(\d+)/i);
  const criticalCount = criticalMatch ? parseInt(criticalMatch[1]) : 0;
  const highMatch = reportText.match(/\|\s*HIGH\s*\|\s*(\d+)/i);
  const highCount = highMatch ? parseInt(highMatch[1]) : 0;

  if (OUTPUT_JSON) {
    const output = {
      timestamp: new Date().toISOString(),
      filesScanned: files.map(f => f.path),
      report: reportText,
      summary: {
        critical: criticalCount,
        high: highCount,
      },
    };
    console.log(JSON.stringify(output, null, 2));
  } else {
    // Save to file
    const outFile = path.join(ROOT, `security-report-${Date.now()}.md`);
    const header = [
      `# ARdesign Security Scan Report`,
      `**Date:** ${new Date().toLocaleString("ru-RU")}`,
      `**Model:** claude-opus-4-6 (adaptive thinking)`,
      `**Files scanned:** ${files.length}`,
      `**Total lines:** ${totalLines.toLocaleString()}`,
      "",
      "---",
      "",
    ].join("\n");
    fs.writeFileSync(outFile, header + reportText, "utf-8");
    console.log(`\nReport saved to: ${path.relative(ROOT, outFile)}`);
  }

  // CI/CD: exit non-zero if CRITICAL findings exist
  if (criticalCount > 0) {
    if (!OUTPUT_JSON) {
      console.error(`\n⚠  ${criticalCount} CRITICAL finding(s) — failing CI gate`);
    }
    process.exit(2);
  }
  if (highCount > 5) {
    if (!OUTPUT_JSON) {
      console.error(`\n⚠  ${highCount} HIGH finding(s) — review before deploy`);
    }
    process.exit(1);
  }
}

main().catch(err => {
  console.error("Scanner error:", err.message);
  process.exit(1);
});
