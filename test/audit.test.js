import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditSource, auditFiles, formatTextReport } from '../src/index.js';

const ids = (r) => r.findings.map((f) => f.id);
const GOOD_HTML = `<!doctype html>
<html lang="ar" dir="rtl"><head><title>دواة</title>
<style>button{min-height:48px;min-width:48px}</style></head>
<body><img src="logo.png" alt="الشعار"><button>حفظ</button>
<script>navigator.serviceWorker.register('sw.js'); localStorage.setItem('k','v');</script>
</body></html>`;

test('1. clean offline-ready RTL page scores high, no errors/warnings', () => {
  const r = auditSource(GOOD_HTML, { filename: 'index.html' });
  assert.equal(r.summary.errors, 0);
  assert.equal(r.summary.warnings, 0);
  assert.ok(r.score >= 90, `score ${r.score}`);
  assert.equal(r.checks.lang, 'ar');
  assert.equal(r.checks.dir, 'rtl');
  assert.equal(r.checks.hasServiceWorker, true);
});

test('2. detects fetch()', () => {
  const r = auditSource(`fetch('/api/data')`, { filename: 'app.js' });
  assert.ok(ids(r).includes('network-fetch'));
  assert.equal(r.checks.networkCalls, 1);
});

test('3. detects XMLHttpRequest', () => {
  const r = auditSource(`const x = new XMLHttpRequest();`, { filename: 'app.js' });
  assert.ok(ids(r).includes('network-xhr'));
});

test('4. detects WebSocket and sendBeacon and EventSource', () => {
  const r = auditSource(
    `new WebSocket('wss://x'); navigator.sendBeacon('/log'); new EventSource('/s');`,
    { filename: 'app.js' });
  assert.ok(ids(r).includes('network-websocket'));
  assert.ok(ids(r).includes('network-beacon'));
  assert.ok(ids(r).includes('network-eventsource'));
  assert.equal(r.checks.networkCalls, 3);
});

test('5. flags external script/style/img resources as errors', () => {
  const r = auditSource(
    `<html lang="en" dir="ltr"><head><script src="https://cdn.example.com/a.js"></script>` +
    `<link href="//fonts.example.com/f.css" rel="stylesheet"></head>` +
    `<body><img src="https://example.com/i.png" alt="i"></body></html>`,
    { filename: 'index.html' });
  assert.equal(r.checks.externalResources, 3);
  assert.ok(r.summary.errors >= 3);
});

test('6. relative resources are not external', () => {
  const r = auditSource(
    `<html lang="en" dir="ltr"><body><script src="app.js"></script><img src="a.png" alt=""></body></html>`,
    { filename: 'index.html' });
  assert.equal(r.checks.externalResources, 0);
});

test('7. reports storage usage (local/session/IndexedDB/cache/cookie)', () => {
  const r = auditSource(
    `localStorage.a=1; sessionStorage.b=2; indexedDB.open('d'); caches.open('v1'); document.cookie='x=1';`,
    { filename: 'app.js' });
  assert.equal(r.checks.storage.length, 5);
  assert.ok(ids(r).includes('storage-indexeddb'));
});

test('8. missing service worker on HTML warns; JS file does not', () => {
  const html = auditSource(`<html lang="en" dir="ltr"><body>hi</body></html>`, { filename: 'a.html' });
  assert.ok(ids(html).includes('service-worker-missing'));
  const js = auditSource(`console.log(1)`, { filename: 'a.js' });
  assert.ok(!ids(js).includes('service-worker-missing'));
});

test('9. recognises a service-worker file by its handlers', () => {
  const r = auditSource(
    `self.addEventListener('install', e => {}); self.addEventListener('fetch', e => {});`,
    { filename: 'sw.js' });
  assert.equal(r.checks.hasServiceWorker, true);
  assert.ok(ids(r).includes('service-worker-file'));
});

test('10. missing lang and dir are flagged (RTL/a11y basics)', () => {
  const r = auditSource(`<html><body>مرحبا</body></html>`, { filename: 'a.html' });
  assert.ok(ids(r).includes('a11y-lang-missing'));
  assert.ok(ids(r).includes('rtl-dir-missing'));
});

test('11. invalid dir value is an error', () => {
  const r = auditSource(`<html lang="ar" dir="sideways"><body></body></html>`, { filename: 'a.html' });
  assert.ok(ids(r).includes('rtl-dir-invalid'));
});

test('12. img without alt flagged; alt="" (decorative) accepted', () => {
  const bad = auditSource(`<html lang="en" dir="ltr"><body><img src="a.png"></body></html>`, { filename: 'a.html' });
  assert.equal(bad.checks.imagesMissingAlt, 1);
  const ok = auditSource(`<html lang="en" dir="ltr"><body><img src="a.png" alt=""></body></html>`, { filename: 'a.html' });
  assert.equal(ok.checks.imagesMissingAlt, 0);
});

test('13. small touch target (<48px) warns; 48px hint recognised', () => {
  const small = auditSource(
    `<html lang="en" dir="ltr"><head><style>button{height:32px}</style></head><body><button>x</button></body></html>`,
    { filename: 'a.html' });
  assert.ok(ids(small).includes('a11y-touch-target-small'));
  const ok = auditSource(GOOD_HTML, { filename: 'a.html' });
  assert.equal(ok.checks.has48pxHint, true);
  assert.ok(!ids(ok).includes('a11y-touch-target-hint'));
});

test('14. scoring: worse source scores lower, floor is 0, grade maps', () => {
  const bad = auditSource(
    `<html><head><script src="https://a.example/1.js"></script><script src="https://a.example/2.js"></script></head>` +
    `<body><img src="https://a.example/i.png"><script>fetch('/x');new WebSocket('wss://x')</script></body></html>`,
    { filename: 'a.html' });
  const good = auditSource(GOOD_HTML, { filename: 'a.html' });
  assert.ok(bad.score < good.score);
  assert.ok(bad.score >= 0 && bad.score <= 100);
  assert.match(good.grade, /^[AB]$/);
});

test('15. findings carry 1-based line numbers', () => {
  const r = auditSource(`const a = 1;\nconst b = 2;\nfetch('/x');`, { filename: 'app.js' });
  assert.equal(r.findings.find((f) => f.id === 'network-fetch').line, 3);
});

test('16. auditFiles aggregates and detects SW anywhere in the set', () => {
  const report = auditFiles([
    { filename: 'index.html', source: `<html lang="ar" dir="rtl"><body></body></html>` },
    { filename: 'sw.js', source: `self.addEventListener('fetch', () => {});` },
  ]);
  assert.equal(report.hasServiceWorker, true);
  assert.equal(report.summary.files, 2);
  assert.ok(report.score > 0);
});

test('17. formatTextReport renders score, findings and summary', () => {
  const text = formatTextReport(auditFiles([
    { filename: 'index.html', source: GOOD_HTML },
  ]));
  assert.match(text, /offline-pwa-audit — score \d+\/100/);
  assert.match(text, /Summary: 1 file\(s\)/);
});

test('18. JSON report is serialisable and empty input is safe', () => {
  const r = auditSource('', { filename: 'empty.js' });
  assert.equal(r.score, 100);
  assert.doesNotThrow(() => JSON.stringify(r));
  assert.throws(() => auditSource(42), TypeError);
});
