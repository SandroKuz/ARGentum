---
name: "performance-profiler"
description: "Use when the user asks about slow performance, latency, bundle size, memory leaks, N+1 queries, load testing, or profiling. Identifies CPU, memory, and I/O bottlenecks. Always measures before and after."
---

# Performance Profiler

**Tier:** POWERFUL
**Category:** Engineering
**Domain:** Performance Engineering

## Overview

Systematic performance profiling for Node.js applications. Identifies CPU, memory, and I/O bottlenecks; analyzes bundle sizes; optimizes database queries; detects memory leaks.

## Golden Rule: Measure First

```bash
# Establish baseline BEFORE any optimization
# Record: P50, P95, P99 latency | RPS | error rate | memory usage
# Wrong: "I think the N+1 query is slow, let me fix it"
# Right: Profile → confirm bottleneck → fix → measure again → verify improvement
```

## Quick Wins Checklist

```
Database
□ Missing indexes on WHERE/ORDER BY columns
□ N+1 queries (check query count per request)
□ SELECT * loading all columns when only 2-3 needed
□ No LIMIT on unbounded queries

Node.js
□ Sync I/O (fs.readFileSync) in hot path
□ JSON.parse/stringify of large objects in hot loop
□ Missing caching for expensive computations
□ No gzip/brotli compression on responses
□ Dependencies loaded inside request handler (move to module level)

Bundle
□ Moment.js → dayjs/date-fns
□ Full lodash → lodash/function imports
□ No code splitting on routes
□ Images not optimized

API
□ No pagination on list endpoints
□ No Cache-Control headers
□ Serial awaits that could be parallel (use Promise.all)
□ Fetching related data in a loop instead of JOIN
```

## Before/After Measurement Template

```markdown
## Performance Optimization: [What You Fixed]

### Problem
[1-2 sentences: what was slow]

### Baseline (Before)
| Metric | Value |
|--------|-------|
| P50 latency | 480ms |
| P95 latency | 1,240ms |
| DB queries/req | 23 (N+1) |

### After
| Metric | Before | After | Delta |
|--------|--------|-------|-------|
| P50 latency | 480ms | 48ms | -90% |
| P95 latency | 1,240ms | 120ms | -90% |
| DB queries/req | 23 | 1 | -96% |
```

## Node.js Profiling

```bash
# CPU profile (Node.js built-in)
node --prof server.js
node --prof-process isolate-*.log > profile.txt

# Memory — heap snapshot
node --inspect server.js
# Open chrome://inspect → Memory → Take snapshot

# Bundle analysis
npx vite-bundle-analyzer dist/
```

## Common Pitfalls

- **Optimizing without measuring** — you'll optimize the wrong thing
- **Testing in development** — profile against production-like data volumes
- **Ignoring P99** — P50 can look fine while P99 is catastrophic
- **Not re-measuring** — always verify the fix actually improved things
