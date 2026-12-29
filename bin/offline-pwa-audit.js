#!/usr/bin/env node
// CLI for offline-pwa-audit. MIT, Islam Shaaban.
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { auditFiles, formatTextReport } from '../src/index.js';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: offline-pwa-audit [paths...] [--json] [--fail-under <0-100>]

Audit HTML/JS/CSS files (or directories, recursively) for offline readiness:
network calls, external resources, storage, service worker, RTL/a11y basics.

Options:
  --json            Print the report as JSON instead of text
  --fail-under N    Exit 1 if the aggregate score is below N
  --version         Print version
  --help            This help

With no paths, audits the current directory.`);
  process.exit(0);
}
if (args.includes('--version')) { console.log('0.1.0'); process.exit(0); }

const json = args.includes('--json');
let failUnder = null;
const paths = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') continue;
  if (args[i] === '--fail-under') { failUnder = Number(args[++i]); continue; }
  if (args[i].startsWith('--')) { console.error(`Unknown option: ${args[i]}`); process.exit(2); }
  paths.push(args[i]);
}
if (!paths.length) paths.push('.');

const EXT = new Set(['.html', '.htm', '.js', '.mjs', '.cjs', '.css']);
const SKIP = new Set(['node_modules', '.git']);
const entries = [];
function collect(p) {
  const st = statSync(p);
  if (st.isDirectory()) {
    for (const name of readdirSync(p).sort()) {
      if (!SKIP.has(name)) collect(join(p, name));
    }
  } else if (EXT.has(extname(p).toLowerCase())) {
    entries.push({ filename: p, source: readFileSync(p, 'utf8') });
  }
}
try {
  for (const p of paths) collect(p);
} catch (err) {
  console.error(`offline-pwa-audit: ${err.message}`);
  process.exit(2);
}

const report = auditFiles(entries);
console.log(json ? JSON.stringify(report, null, 2) : formatTextReport(report));
if (failUnder !== null && report.score < failUnder) process.exit(1);
