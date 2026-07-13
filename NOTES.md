# KG-WF Notes

## 2026-07-07 — v1.0.0 shipped

All 7 prompts from the KG-WF Build Prompt Pack executed in order, each gated on real command output before moving to the next. Repo: https://github.com/mizcausevic-dev/kg-wf (public).

### What's built

- **Core** (`src/index.js`, `src/core/`): attribute-driven config merge (defaults < `data-kg-*` dataset < `window.KGWF_CONFIG`), `ctx` utility surface (ready/qs/qsa/bus/storage/session/json/consent/log), module loader that inits only named modules, skips unknowns, never inits twice, and never lets one module's throw take down the page.
- **schema**: reads rendered DOM (`data-kg-schema` + `data-kg-prop` + `data-kg-item`) into JSON-LD — Article, FAQPage, BreadcrumbList, Event, Product (+ nested AggregateRating), Organization, HowTo. Sidesteps Webflow's HTML-encoding break on manual JSON-LD embeds. ajv-validated per type.
- **theme**: inline `head/kg-theme-boot.js` (paste in `<head>`, synchronous, pre-paint) + `theme` module wiring `data-kg-theme-toggle` / `data-kg-theme-set`. 7 token themes (bento, cosmic, swiss, aqua, pop, steel, parch) × light/dark, localStorage-persisted. FOUC proven by Playwright reading a pre-paint snapshot.
- **triggers**: exit-intent (desktop pointer + mobile flick/back-button fallback), `scroll:NN`, `idle:MS`, `rage-click` (3 clicks/40px/800ms). Actions: show/hide/addclass/removeclass/emit. Once-per-session via sessionStorage, consent-gated write.
- **rum**: vendors `web-vitals` (MIT) into the bundle — no runtime fetch, confirmed via string-search on dist. LCP/CLS/INP with standard thresholds. Default sink GA4 (`web_vitals` gtag event); optional URL sink via `sendBeacon`, batched, flushed on `visibilitychange`/`pagehide`. Hard consent gate — nothing sends pre-grant, queue flushes on `kg:consent`. `data-kg-track` auto-tracks element clicks as `kg_interaction` (300ms debounce, label from attribute or truncated text).
- **crawler**: client module emits a content manifest (`<script type="application/json">`) + minimal WebSite JSON-LD. Node generator (`gen/crawler-gen.mjs`) produces deterministic `llms.txt` / `robots-append.txt` / `content-manifest.json` from a JSON config. Cloudflare Worker template (`gen/worker/llms-worker.js`) to actually serve `/llms.txt` — documented as a manual `wrangler deploy`, never run automatically.

### Verified this session (real command output, not predicted)

- `npm run build`: 17.2kb minified IIFE, zero runtime deps confirmed (no `import(`/CDN string in dist)
- `npm test`: 57/57 vitest (jsdom) across core/schema/rum/crawler suites
- `npm run e2e`: 13/13 Playwright (chromium) — theme FOUC + persistence, all 4 trigger types, rum GA4 + interaction tracking against a mocked `gtag`
- `npm run lint`: exit 0 (one real failure caught and fixed: `AbortController` missing from eslint globals in `rum.js` — added to `eslint.config.js`)
- `node gen/crawler-gen.mjs test/fixtures/crawler.config.json`: produced valid `llms.txt`/`robots-append.txt`/`content-manifest.json`, byte-identical on repeat runs
- Tags `v1.0.0` and `v1` pushed; jsDelivr verified live — `https://cdn.jsdelivr.net/gh/mizcausevic-dev/kg-wf@1.0.0/dist/kg-wf.js` returns 200, and the `@1` alias's bytes SHA256-match the local `dist/kg-wf.js` exactly

### Nuances / gotchas worth remembering

- **`dist/kg-wf.js` is committed**, not gitignored (only `dist/*.map` is). jsDelivr serves straight off git tags, so the build artifact IS the release — every release commit must rebuild first or the CDN serves stale code.
- **`v1` is a moving major alias.** Repoint it only for non-breaking fixes (`git tag -f v1 && git push -f origin v1`). A breaking change gets a `v2` tag and new products in Gumroad (see `gen/PACKAGING.md`), never a forced repoint of `v1`.
- **Theme module needs two pastes, not one.** The deferred bundle alone cannot prevent the first-paint flash — `head/kg-theme-boot.js` must also be pasted inline in Webflow's head code. This is called out in the README install section but is easy to skip.
- **RUM's GA4 path is silent by design when `gtag` is absent** — it queues and logs a debug warning rather than throwing, so a site that hasn't installed GTM yet won't see errors, just no data. Worth checking `data-kg-debug="true"` output if metrics don't show up in GA4.
- **crawler kit's Part C (Cloudflare Worker) is a template only.** Nothing in this repo deploys it. Domain must be on Cloudflare DNS (orange-clouded) for the Worker route to intercept before Webflow's origin.
- Playwright specs open local demo files via `file://` — no dev server. This keeps e2e fast and deterministic but means any test needing a real HTTP origin (e.g. testing actual CORS-gated `sendBeacon` behavior) would need a different setup.

### Open issues

- None blocking. All 7 prompts' acceptance criteria passed on real output.
- Not yet done (intentionally, per the pack): Rich Results Test validation on live pages (manual, stated as such in README); actual Gumroad product uploads (layout specified, uploads are the user's call); Worker deployment (manual `wrangler deploy`, steps documented in the file header).

### Next steps (if resumed)

1. If/when a real Webflow site adopts this, verify JSON-LD in Google's Rich Results Test and confirm GA4 custom dimensions (`metric_name`, `metric_value`, `metric_rating`) are registered.
2. Package the 5 per-module + 1 bundle Gumroad products per `gen/PACKAGING.md`.
3. If a domain's DNS moves to Cloudflare, deploy `gen/worker/llms-worker.js` and verify `/llms.txt` serves from the same host as the Webflow site.
4. Repurpose candidates already identified in estate memory (`kg-wf-widgets` memory entry): schema module for the fairs/directories estate, rum as the estate-wide telemetry standard, theme tokens as the productized kg-theme-shell.
