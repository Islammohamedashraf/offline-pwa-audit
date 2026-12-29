# Contributing

Thanks for helping improve **offline-pwa-audit**.

## Ground rules

- **Zero runtime dependencies** — Node.js ≥ 18 standard library only.
- Every new check needs a synthetic fixture in `test/audit.test.js`
  (inline strings; no network, no real user files).
- Keep findings actionable: say what was found and what to do about it.
- Do not break the JSON report shape without bumping the major version.
- RTL/Arabic checks are first-class, not an afterthought.

## Develop

```bash
npm test                                   # node:test suite
node bin/offline-pwa-audit.js examples     # try the CLI
node bin/offline-pwa-audit.js examples --json
```

## Pull requests

1. One check / fix per PR, with tests.
2. Update the README (English **and** Arabic) if behaviour changes.
3. CI must pass on Node 18, 20 and 22.

## Reporting issues

Include the smallest HTML/JS snippet that reproduces the false
positive/negative, the command you ran, and the report output.
