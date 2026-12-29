// Library usage: node examples/library-usage.mjs
import { auditSource, auditFiles, formatTextReport } from '../src/index.js';

const single = auditSource('<html><body><img src="https://x.example/a.png"></body></html>',
  { filename: 'page.html' });
console.log(`single: ${single.score}/100 (${single.grade})`);

const report = auditFiles([
  { filename: 'index.html', source: '<html lang="ar" dir="rtl"><body></body></html>' },
  { filename: 'sw.js', source: "self.addEventListener('fetch', () => {});" },
]);
console.log(formatTextReport(report));
console.log(JSON.stringify(report.summary));
