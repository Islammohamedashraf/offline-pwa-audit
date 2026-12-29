# offline-pwa-audit

[![CI](https://github.com/actions/workflows/ci.yml/badge.svg)](.github/workflows/ci.yml)
![license](https://img.shields.io/badge/license-MIT-green)
![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)

**Zero-dependency auditor for HTML/JS offline readiness.** Point it at your
pages and scripts; it reports — with a 0–100 score — what will break when the
network disappears, plus RTL/accessibility basics. CLI + library, JSON or text.

## What it checks

| Category | Detects |
|---|---|
| Network calls | `fetch()`, `XMLHttpRequest`, `WebSocket`, `navigator.sendBeacon()`, `EventSource`, `axios` |
| External resources | `http(s)://` / protocol-relative `src`, `href`, `action`, `poster`, CSS `@import` / `url()` — these fail offline unless cached or vendored |
| Storage usage | `localStorage`, `sessionStorage`, IndexedDB, Cache Storage, `document.cookie` (info: offline-friendly, mind quota) |
| Service worker | `navigator.serviceWorker.register(...)`, `'serviceWorker' in navigator`, or a SW file with `install`/`activate`/`fetch` handlers; warns when an HTML page has none |
| RTL basics | `<html lang>`, `<html dir>` (`rtl`/`ltr`/`auto`, invalid values flagged) |
| Accessibility basics | `<img>` without `alt`, unlabelled `<input>` hint, touch targets below **48px**, missing 48px hint when interactive elements exist |

Scoring: start at 100, −15 per error, −6 per warning, info findings are free.
Grades: A ≥90, B ≥75, C ≥60, D ≥40, F below. It is a static heuristic, not a
browser test — a network call with a good cache fallback is fine; the report
tells you where to look.

## CLI

```bash
npx offline-pwa-audit ./dist                 # text report (recursive)
npx offline-pwa-audit index.html app.js      # specific files
npx offline-pwa-audit ./dist --json          # machine-readable report
npx offline-pwa-audit ./dist --fail-under 70 # CI gate: exit 1 below 70
```

Example output:

```text
offline-pwa-audit — score 7/100 (grade F)

examples/bad.html — 7/100 (F)  [network:3 external:3 storage:none sw:no]
  ✗ [external] line 4: External resource "https://cdn.example.com/lib.js" will not load offline unless cached / vendored.
  ! [rtl] <html> has no dir attribute — set dir="rtl" or dir="ltr" (or dir="auto") explicitly.
  ...
```

## Library

```js
import { auditSource, auditFiles, formatTextReport } from 'offline-pwa-audit';

const one = auditSource(htmlString, { filename: 'index.html' });
// { file, score, grade, checks: { networkCalls, externalResources, storage,
//   hasServiceWorker, lang, dir, images, imagesMissingAlt, has48pxHint },
//   findings: [{ id, category, severity, message, file, line }], summary }

const report = auditFiles([
  { filename: 'index.html', source: htmlString },
  { filename: 'sw.js', source: swString },
]); // aggregate score, hasServiceWorker (anywhere in the set), summary

console.log(formatTextReport(report));
console.log(JSON.stringify(report, null, 2));
```

## Try the examples

```bash
node bin/offline-pwa-audit.js examples/good.html examples/sw.js
node bin/offline-pwa-audit.js examples/bad.html
node examples/library-usage.mjs
npm test
```

## Limitations

- Static, regex-based analysis: dynamically built URLs, bundled/minified code
  and runtime behaviour are out of scope.
- It cannot verify that a service worker actually caches the right assets —
  pair it with a real offline browser/device test before shipping.

## License

MIT © Islam Shaaban — see [LICENSE](LICENSE).

---

<div dir="rtl" lang="ar">

# مدقّق الجاهزية دون اتصال (offline-pwa-audit)

**أداة تدقيق بلا أي اعتماديات** لفحص جاهزية صفحات HTML وملفات JavaScript
للعمل دون اتصال. وجّهها إلى ملفاتك فتعطيك تقريرًا بدرجة من ٠ إلى ١٠٠ يوضح
ما سينكسر عند انقطاع الشبكة، إضافة إلى أساسيات الاتجاه من اليمين لليسار
(RTL) وإمكانية الوصول. تعمل كأداة سطر أوامر وكمكتبة، والتقرير نصي أو JSON.

## ما الذي تتحقق منه؟

- **طلبات الشبكة:** `fetch()` و`XMLHttpRequest` و`WebSocket` و
  `navigator.sendBeacon()` و`EventSource` و`axios`.
- **الموارد الخارجية:** أي `src` أو `href` يبدأ بـ `http(s)://`، واستيرادات
  CSS الخارجية — لن تُحمَّل دون اتصال ما لم تُخزَّن مؤقتًا أو تُضمَّن محليًا.
- **التخزين:** `localStorage` و`sessionStorage` وIndexedDB وCache Storage
  وملفات تعريف الارتباط (معلومة: صديقة للعمل دون اتصال، انتبه لحصة التخزين).
- **عامل الخدمة (Service Worker):** تسجيله أو ملفّه، مع تحذير عند غيابه عن صفحة HTML.
- **أساسيات RTL:** وجود `lang` و`dir` على وسم `<html>` وصحّة قيمته.
- **إمكانية الوصول:** صور بلا `alt`، وحقول إدخال بلا وسم، وأهداف لمس أصغر
  من **48px**.

الدرجة تبدأ من ١٠٠: ‎−١٥ لكل خطأ و‎−٦ لكل تحذير. هذا تحليل ثابت تقريبي
وليست بديلًا عن اختبار حقيقي دون اتصال على متصفح أو جهاز قبل النشر.

## الاستخدام

```bash
npx offline-pwa-audit ./dist --json
npx offline-pwa-audit ./dist --fail-under 70
```

راجع قسم Library أعلاه لاستخدامها كمكتبة، ومجلد `examples/` لأمثلة جاهزة.

## الترخيص

MIT © إسلام شعبان — راجع ملف [LICENSE](LICENSE).

</div>
