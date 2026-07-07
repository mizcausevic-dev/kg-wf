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

## Development

```
npm install
npm run build   # esbuild bundle to dist/kg-wf.js
npm test        # vitest unit suites (jsdom)
npm run e2e     # playwright browser suites (chromium)
npm run lint    # eslint over src/
```
