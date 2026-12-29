// offline-pwa-audit — zero-dependency auditor for HTML/JS offline readiness.
// MIT License. Copyright (c) 2026 Islam Shaaban.

const NETWORK_PATTERNS = [
  { id: 'network-fetch', re: /\bfetch\s*\(/g, label: 'fetch() call' },
  { id: 'network-xhr', re: /\bXMLHttpRequest\b/g, label: 'XMLHttpRequest usage' },
  { id: 'network-websocket', re: /\bnew\s+WebSocket\s*\(/g, label: 'WebSocket connection' },
  { id: 'network-beacon', re: /\bnavigator\.sendBeacon\s*\(/g, label: 'navigator.sendBeacon() call' },
  { id: 'network-eventsource', re: /\bnew\s+EventSource\s*\(/g, label: 'EventSource (SSE) connection' },
  { id: 'network-axios', re: /\baxios\s*(?:\.|\()/g, label: 'axios call' },
];

const STORAGE_PATTERNS = [
  { id: 'storage-local', re: /\blocalStorage\b/g, label: 'localStorage' },
  { id: 'storage-session', re: /\bsessionStorage\b/g, label: 'sessionStorage' },
  { id: 'storage-indexeddb', re: /\bindexedDB\b/g, label: 'IndexedDB' },
  { id: 'storage-cache', re: /\bcaches\s*\./g, label: 'Cache Storage (caches.*)' },
  { id: 'storage-cookie', re: /\bdocument\.cookie\b/g, label: 'document.cookie' },
];

const EXTERNAL_RE =
  /(?:src|href|action|poster)\s*=\s*["']((?:https?:)?\/\/[^"']+)["']|@import\s+(?:url\(\s*)?["']?((?:https?:)?\/\/[^"')\s]+)|url\(\s*["']?((?:https?:)?\/\/[^"')]+)["']?\s*\)/gi;

function lineOf(source, index) {
  return source.slice(0, index).split('\n').length;
}

function isHtml(source, filename = '') {
  return /\.html?$/i.test(filename) || /<html[\s>]/i.test(source) || /<!doctype\s+html/i.test(source);
}

/**
 * Audit a single source string.
 * @param {string} source
 * @param {{filename?: string}} [options]
 * @returns {{file:string,score:number,grade:string,checks:object,findings:Array,summary:object}}
 */
export function auditSource(source, options = {}) {
  if (typeof source !== 'string') throw new TypeError('auditSource: source must be a string');
  const filename = options.filename || '<inline>';
  const html = isHtml(source, filename);
  const findings = [];
  const add = (id, category, severity, message, index) =>
    findings.push({
      id, category, severity, message, file: filename,
      ...(typeof index === 'number' ? { line: lineOf(source, index) } : {}),
    });

  // --- Network calls ---
  let networkCalls = 0;
  for (const p of NETWORK_PATTERNS) {
    for (const m of source.matchAll(p.re)) {
      networkCalls++;
      add(p.id, 'network', 'warning',
        `${p.label} — verify it has an offline fallback / cache strategy.`, m.index);
    }
  }

  // --- External resources ---
  let externalResources = 0;
  for (const m of source.matchAll(EXTERNAL_RE)) {
    externalResources++;
    const url = m[1] || m[2] || m[3] || '';
    add('external-resource', 'external', 'error',
      `External resource "${url}" will not load offline unless cached / vendored.`, m.index);
  }

  // --- Storage usage (informational: good for offline, note quota/privacy) ---
  const storage = [];
  for (const p of STORAGE_PATTERNS) {
    const hits = [...source.matchAll(p.re)];
    if (hits.length) {
      storage.push(p.label);
      add(p.id, 'storage', 'info',
        `${p.label} used (${hits.length}×) — offline-friendly; handle quota / private-mode errors.`,
        hits[0].index);
    }
  }

  // --- Service worker ---
  const hasServiceWorker =
    /navigator\.serviceWorker\.register\s*\(/.test(source) ||
    /['"]serviceWorker['"]\s+in\s+navigator/.test(source);
  const isServiceWorkerFile =
    /\bself\.addEventListener\s*\(\s*['"](?:install|activate|fetch)['"]/.test(source);
  if (hasServiceWorker) {
    add('service-worker-present', 'service-worker', 'info', 'Service worker registration found.');
  } else if (isServiceWorkerFile) {
    add('service-worker-file', 'service-worker', 'info',
      'Looks like a service worker file (install/activate/fetch handler).');
  } else if (html) {
    add('service-worker-missing', 'service-worker', 'warning',
      'No service worker registration found — app shell will not be cached for offline use.');
  }

  // --- RTL / a11y basics (HTML only) ---
  const a11y = { lang: null, dir: null, images: 0, imagesMissingAlt: 0, has48pxHint: false };
  if (html) {
    const htmlTag = source.match(/<html\b([^>]*)>/i);
    const attrs = htmlTag ? htmlTag[1] : '';
    a11y.lang = (attrs.match(/\blang\s*=\s*["']([^"']+)["']/i) || [])[1] || null;
    a11y.dir = (attrs.match(/\bdir\s*=\s*["']([^"']+)["']/i) || [])[1] || null;
    if (!a11y.lang) add('a11y-lang-missing', 'a11y', 'warning',
      '<html> has no lang attribute — screen readers / RTL shaping need it.');
    if (!a11y.dir) add('rtl-dir-missing', 'rtl', 'warning',
      '<html> has no dir attribute — set dir="rtl" or dir="ltr" (or dir="auto") explicitly.');
    else if (!/^(rtl|ltr|auto)$/i.test(a11y.dir)) add('rtl-dir-invalid', 'rtl', 'error',
      `dir="${a11y.dir}" is not one of rtl/ltr/auto.`);

    for (const m of source.matchAll(/<img\b([^>]*)>/gi)) {
      a11y.images++;
      if (!/\balt\s*=/.test(m[1])) {
        a11y.imagesMissingAlt++;
        add('a11y-img-alt-missing', 'a11y', 'warning',
          '<img> without alt attribute (use alt="" only for purely decorative images).', m.index);
      }
    }
    if (/<input\b(?![^>]*\baria-label)(?![^>]*\bid\s*=)/i.test(source)) {
      add('a11y-input-label', 'a11y', 'info',
        'An <input> has neither id (for <label for>) nor aria-label — check its label.');
    }
  }

  // --- 48px touch-target hints (HTML or CSS) ---
  a11y.has48pxHint = /(?:min-height|min-width|height|width)\s*:\s*48px/.test(source) ||
    /min-(?:h|w)-\[48px\]/.test(source);
  const smallTargets = [...source.matchAll(
    /(?:button|a|\.btn)[^{}]*\{[^}]*?(?:height|min-height)\s*:\s*(\d+(?:\.\d+)?)px/gi)]
    .filter((m) => Number(m[1]) < 48);
  for (const m of smallTargets) {
    add('a11y-touch-target-small', 'a11y', 'warning',
      `Touch target height ${m[1]}px is below the 48px guideline.`, m.index);
  }
  if ((html || /\.css$/i.test(filename)) && /<button\b|<a\s/i.test(source) && !a11y.has48pxHint && !smallTargets.length) {
    add('a11y-touch-target-hint', 'a11y', 'info',
      'Interactive elements present but no 48px min-height/min-width hint found — verify touch targets ≥48px.');
  }

  // --- Score: 100 minus weighted deductions, floored at 0 ---
  let score = 100;
  for (const f of findings) {
    if (f.severity === 'error') score -= 15;
    else if (f.severity === 'warning') score -= 6;
    // info: no deduction
  }
  score = Math.max(0, Math.min(100, score));
  const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';

  return {
    file: filename,
    score,
    grade,
    checks: {
      isHtml: html,
      networkCalls,
      externalResources,
      storage,
      hasServiceWorker: hasServiceWorker || isServiceWorkerFile,
      ...a11y,
    },
    findings,
    summary: {
      errors: findings.filter((f) => f.severity === 'error').length,
      warnings: findings.filter((f) => f.severity === 'warning').length,
      infos: findings.filter((f) => f.severity === 'info').length,
    },
  };
}

/** Audit many {filename, source} entries and aggregate. */
export function auditFiles(entries) {
  if (!Array.isArray(entries)) throw new TypeError('auditFiles: entries must be an array');
  const files = entries.map((e) => auditSource(e.source, { filename: e.filename }));
  const score = files.length
    ? Math.round(files.reduce((s, f) => s + f.score, 0) / files.length)
    : 100;
  // A service worker anywhere in the set covers the HTML pages.
  const anySw = files.some((f) => f.checks.hasServiceWorker);
  return {
    score,
    grade: score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F',
    hasServiceWorker: anySw,
    files,
    summary: {
      files: files.length,
      errors: files.reduce((s, f) => s + f.summary.errors, 0),
      warnings: files.reduce((s, f) => s + f.summary.warnings, 0),
      infos: files.reduce((s, f) => s + f.summary.infos, 0),
      networkCalls: files.reduce((s, f) => s + f.checks.networkCalls, 0),
      externalResources: files.reduce((s, f) => s + f.checks.externalResources, 0),
    },
  };
}

/** Human-readable text report for a single-file or aggregate report. */
export function formatTextReport(report) {
  const files = report.files || [report];
  const lines = [
    `offline-pwa-audit — score ${report.score}/100 (grade ${report.grade})`,
    '',
  ];
  for (const f of files) {
    lines.push(`${f.file} — ${f.score}/100 (${f.grade})  ` +
      `[network:${f.checks.networkCalls} external:${f.checks.externalResources} ` +
      `storage:${f.checks.storage.join(',') || 'none'} sw:${f.checks.hasServiceWorker ? 'yes' : 'no'}]`);
    if (!f.findings.length) lines.push('  ✓ no findings');
    for (const x of f.findings) {
      const icon = x.severity === 'error' ? '✗' : x.severity === 'warning' ? '!' : 'i';
      lines.push(`  ${icon} [${x.category}]${x.line ? ` line ${x.line}:` : ''} ${x.message}`);
    }
    lines.push('');
  }
  if (report.summary && report.files) {
    const s = report.summary;
    lines.push(`Summary: ${s.files} file(s), ${s.errors} error(s), ${s.warnings} warning(s), ` +
      `${s.networkCalls} network call(s), ${s.externalResources} external resource(s), ` +
      `service worker: ${report.hasServiceWorker ? 'yes' : 'no'}`);
  }
  return lines.join('\n');
}

export default { auditSource, auditFiles, formatTextReport };
