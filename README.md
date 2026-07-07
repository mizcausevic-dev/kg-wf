# KG-WF

Namespaced, attribute-driven core and module system for drop-in Webflow widgets. One deferred script tag, zero external runtime dependencies, modules selected per site with `data-kg-modules`.

Modules: `schema` (JSON-LD / AEO builder), `theme` (FOUC-safe dark mode + token switcher), `triggers` (behavioral trigger engine), `rum` (real Core Web Vitals beacon), `crawler` (AI-crawler readiness).

## Install

Paste this before `</body>` in Webflow site settings (Custom Code, Footer):

```html
<script defer
  src="https://cdn.jsdelivr.net/gh/mizcausevic-dev/kg-wf@1/dist/kg-wf.js"
  data-kg-modules="schema,theme"></script>
```

Pick modules with a comma list: `data-kg-modules="schema,theme,triggers,rum,crawler"`.

Pinning: `@1` is the moving major alias (fixes flow in automatically), `@1.0.0` pins an exact release. Both serve `dist/kg-wf.js` from jsDelivr off the tagged GitHub repo.

Using the `theme` module? Also paste the inline head-boot snippet from the theme section below into the head; the deferred bundle alone cannot prevent the first-paint flash.

Configuration lives on the same tag as `data-kg-*` attributes. Every attribute passes through camelCased into the runtime config, so `data-kg-rum-endpoint` becomes `config.rumEndpoint`. Recognized core keys:

| Attribute | Values | Default |
| --- | --- | --- |
| `data-kg-modules` | comma list of module names | none |
| `data-kg-consent` | `optional` or `required` | `optional` |
| `data-kg-debug` | `true` or `false` | `false` |

Advanced overrides win last via a global set before the tag:

```html
<script>window.KGWF_CONFIG = { debug: true };</script>
```

When `data-kg-consent="required"`, tracking modules hold every beacon until either `window.KGWF_CONSENT = true` is set or your consent tool dispatches `window.dispatchEvent(new CustomEvent('kg:consent'))`.

## Module: schema

Emits valid JSON-LD by reading values from the rendered DOM instead of a hand-built JSON embed. That sidesteps two Webflow CMS breaks: HTML-encoded field output corrupting manual JSON, and multi-reference fields being impossible to template into one embed. Repeated child nodes collect into arrays.

Supported types via `data-kg-schema="TYPE"`: `Article`, `FAQPage`, `BreadcrumbList`, `Event`, `Product`, `Organization`, `HowTo`. `AggregateRating` nests on `Product` when you tag `ratingValue` (plus optional `reviewCount`, `ratingCount`, `bestRating`) props.

Authoring model:

```html
<div data-kg-schema="Article">
  <h1 data-kg-prop="headline">...</h1>
  <span data-kg-prop="author">...</span>
  <time data-kg-prop="datePublished" datetime="2026-01-01">...</time>
  <img data-kg-prop="image" src="...">
</div>
```

Value extraction per element, in order: `data-kg-value` override, `datetime` on `<time>`, absolute `src` on `<img>`, absolute `href` on `<a>`, then trimmed text content. Empty values are omitted, never emitted.

Repeated items (FAQ questions, breadcrumb links, HowTo steps) each carry `data-kg-item`:

```html
<section data-kg-schema="FAQPage">
  <div data-kg-item>
    <h3 data-kg-prop="name">Question?</h3>
    <p data-kg-prop="acceptedAnswer">Answer.</p>
  </div>
</section>
```

`BreadcrumbList` items take `name` from a tagged child and the URL from the item's own `href` (position auto-increments). All blocks on a page combine into one `application/ld+json` script in the head under a single `@graph`; re-running replaces it. Two FAQ blocks merge into one `FAQPage` node.

Verify live pages in Google's Rich Results Test before shipping. That check is manual; CI validates structure, not Google's acceptance.

## Module: theme

FOUC-safe dark mode and a 7-theme token switcher. Two pieces work together.

Piece 1: the inline head boot. Paste this INLINE in Webflow's head code, before any styles that depend on tokens. It must stay synchronous; the deferred bundle runs too late to stop the first-paint flash.

```html
<script>
(function () {
  try {
    var d = document.documentElement;
    var t = localStorage.getItem('kg-theme') || 'bento';
    var m = localStorage.getItem('kg-mode');
    if (!m) {
      m = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark' : 'light';
    }
    d.setAttribute('data-theme', t);
    d.setAttribute('data-mode', m);
  } catch (e) { /* storage blocked: CSS defaults apply */ }
})();
</script>
```

Piece 2: the `theme` module in the bundle wires controls and persistence:

- any element with `data-kg-theme-toggle` flips light/dark and persists `kg-mode`
- any element with `data-kg-theme-set="cosmic"` sets `data-theme` and persists `kg-theme`
- `window.KGWF.setTheme(theme)` and `window.KGWF.setMode(mode)` for custom wiring
- every change emits a `kg:theme-change` CustomEvent with `{ theme, mode }`

Theme prefs are functional, not tracking. They persist regardless of the consent gate, and storage writes never throw in Private mode.

Token CSS: paste into site custom CSS (or bring your own tokens; the module only swaps the two `<html>` attributes).

```css
[data-theme="bento"][data-mode="light"]  { --bg:#faf7f2; --surface:#ffffff; --text:#1c1917; --muted:#78716c; --border:#e7e0d8; --accent:#c2410c; --accent2:#0f766e; }
[data-theme="bento"][data-mode="dark"]   { --bg:#171412; --surface:#221e1b; --text:#f5f0ea; --muted:#a8a29e; --border:#3b342e; --accent:#fb923c; --accent2:#2dd4bf; }
[data-theme="cosmic"][data-mode="light"] { --bg:#f5f3ff; --surface:#ffffff; --text:#1e1b4b; --muted:#6d28d9; --border:#ddd6fe; --accent:#7c3aed; --accent2:#db2777; }
[data-theme="cosmic"][data-mode="dark"]  { --bg:#0f0a1f; --surface:#1e1533; --text:#ede9fe; --muted:#a78bfa; --border:#3730a3; --accent:#a855f7; --accent2:#f472b6; }
[data-theme="swiss"][data-mode="light"]  { --bg:#ffffff; --surface:#f4f4f5; --text:#09090b; --muted:#52525b; --border:#d4d4d8; --accent:#dc2626; --accent2:#0a0a0a; }
[data-theme="swiss"][data-mode="dark"]   { --bg:#0a0a0a; --surface:#18181b; --text:#fafafa; --muted:#a1a1aa; --border:#3f3f46; --accent:#ef4444; --accent2:#fafafa; }
[data-theme="aqua"][data-mode="light"]   { --bg:#ecfeff; --surface:#ffffff; --text:#164e63; --muted:#0e7490; --border:#a5f3fc; --accent:#0891b2; --accent2:#2563eb; }
[data-theme="aqua"][data-mode="dark"]    { --bg:#083344; --surface:#0e4a5e; --text:#e0f2fe; --muted:#67e8f9; --border:#155e75; --accent:#22d3ee; --accent2:#60a5fa; }
[data-theme="pop"][data-mode="light"]    { --bg:#fffbeb; --surface:#ffffff; --text:#111827; --muted:#6b7280; --border:#fde68a; --accent:#e11d48; --accent2:#2563eb; }
[data-theme="pop"][data-mode="dark"]     { --bg:#1c1917; --surface:#292524; --text:#fef3c7; --muted:#d6d3d1; --border:#57534e; --accent:#fb7185; --accent2:#93c5fd; }
[data-theme="steel"][data-mode="light"]  { --bg:#f8fafc; --surface:#ffffff; --text:#0f172a; --muted:#64748b; --border:#cbd5e1; --accent:#334155; --accent2:#0369a1; }
[data-theme="steel"][data-mode="dark"]   { --bg:#0f172a; --surface:#1e293b; --text:#f1f5f9; --muted:#94a3b8; --border:#334155; --accent:#94a3b8; --accent2:#38bdf8; }
[data-theme="parch"][data-mode="light"]  { --bg:#fdf6e3; --surface:#fffcf2; --text:#433422; --muted:#8a7a5c; --border:#e8dcc3; --accent:#8f3e24; --accent2:#3d6b35; }
[data-theme="parch"][data-mode="dark"]   { --bg:#221c10; --surface:#2d2617; --text:#efe6d0; --muted:#b3a684; --border:#4a4028; --accent:#d98d62; --accent2:#8fb573; }

html { background: var(--bg); }
body { background: var(--bg); color: var(--text); }
```

## Module: triggers

Fires an action on an element you already designed, when the visitor shows a behavioral signal. No imported popup UI.

```html
<div data-kg-trigger="exit-intent" data-kg-action="addclass:is-open" data-kg-target="#promo"></div>
```

Trigger values:

| Trigger | Fires when |
| --- | --- |
| `exit-intent` | desktop: pointer crosses the top viewport edge after being inside the page. Mobile fallback: fast upward flick or back-button attempt |
| `scroll:NN` | scrolled past NN percent of the document (e.g. `scroll:50`) |
| `idle:MS` | MS milliseconds with no pointer, key, scroll, or touch input (e.g. `idle:8000`) |
| `rage-click` | 3 or more clicks within 800ms inside a 40px radius |

Action values (applied to `data-kg-target`, or to the trigger element itself when no target is set):

| Action | Effect |
| --- | --- |
| `show` | removes the `kg-hidden` class and clears `display:none` |
| `hide` | sets `display:none` |
| `addclass:NAME` | adds a class |
| `removeclass:NAME` | removes a class |
| `emit:EVENTNAME` | dispatches `kg:EVENTNAME` on window for your own JS |

`data-kg-once="true"` (the default) fires once per session, tracked with a sessionStorage flag keyed by target. `data-kg-once="false"` re-arms every time. The session flag write respects the consent gate and never throws in Private mode; the visible action itself is plain UI and always runs.

## Module: rum

Captures real Core Web Vitals (LCP, CLS, INP) via the vendored web-vitals library (MIT, bundled by esbuild into dist: no runtime fetch) and sends them to a first-party sink. Ratings use the standard thresholds: LCP 2500/4000 ms, CLS 0.1/0.25, INP 200/500 ms.

Default sink is GA4. Each metric pushes a `web_vitals` gtag event with `{ metric_name, metric_value, metric_rating, page_path }`. This requires gtag or GTM already on the page; when absent the module queues and logs a warning, it never throws. GA4 setup: create a custom event report (or BigQuery export) keyed on `web_vitals`, registering `metric_name`, `metric_value`, `metric_rating` as custom dimensions/metrics. Note on EU consent: GA4 Consent Mode v2 (`analytics_storage`) is the complete path; this module's consent gate complements it, it does not replace it.

Custom endpoint instead of GA4: set `data-kg-rum-endpoint="https://your-sink/collect"`. Metrics batch and flush on `visibilitychange: hidden` and `pagehide` via `navigator.sendBeacon`, one JSON payload per event: `{ metric, value, rating, path, ts, conn }`.

Custom events: `window.KGWF.track(name, props)` follows the same path with `type: "event"`.

Element interaction tracking: tag any element with `data-kg-track="label"` and clicks fire a `kg_interaction` event with `{ label, path }` (empty attribute falls back to the element's text, truncated to 60 chars; rapid duplicate clicks debounce at 300ms). This is CMS element analytics through the telemetry layer you already loaded for CWV: tag CMS-bound cards, CTAs, and list items and read the interactions in GA4. One script instead of a second analytics subscription.

Consent is a hard gate. With `data-kg-consent="required"`, nothing sends and no gtag push happens until consent (see Install). Queued metrics flush on grant; if consent never arrives, nothing ever sends.

Honesty note: CI validates payload shape and that events really fire in a browser. True field values only exist on real user sessions.

## Kit: crawler (AI-crawler readiness)

Be precise about what runs where. Client JS cannot serve `/llms.txt` or write `robots.txt`. The kit has three parts:

Part A, the `crawler` module (in the bundle): builds a machine-readable content manifest from `[data-kg-manifest]` blocks with `data-kg-prop` children (`title`, `description`, `url`, `type`, `published`, `section`), using the same extraction rules as the schema module, injected as `<script type="application/json" id="kg-content-manifest">` in the head. It also emits a minimal `WebSite` JSON-LD entity (name and url from `data-kg-site-name` / `data-kg-site-url`, optional SearchAction from `data-kg-search-url` with a `{search_term_string}` placeholder).

Part B, the generator (build-time, run locally):

```
node gen/crawler-gen.mjs your-config.json
```

Input: a small JSON config (site name, base URL, content entries as `{path, title, summary, section}`, and allow/deny lists of AI user agents). Output to `gen/out/`: `llms.txt` (llmstxt.org format), `robots-append.txt` (UA blocks for GPTBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot), and `content-manifest.json`. Deterministic: same config in, identical bytes out. See `test/fixtures/crawler.config.json` for the shape.

Part C, the Cloudflare Worker template at `gen/worker/llms-worker.js`: serves `/llms.txt` (and `/.well-known/llms.txt`) as text/plain and passes everything else through to the Webflow origin. The exact `wrangler deploy` steps live in the file's header comment. Deployment is a manual step you run; nothing in this repo deploys it.

Honesty note: llms.txt is an emerging, unevenly adopted convention. This kit makes the estate machine-readable and gives a first-mover signal. It does not guarantee any AI crawler honors it. No ranking promises.

## Development

```
npm install
npm run build   # esbuild bundle to dist/kg-wf.js
npm test        # vitest unit suites (jsdom)
npm run e2e     # playwright browser suites (chromium)
npm run lint    # eslint over src/
```
