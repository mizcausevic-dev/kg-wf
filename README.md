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

## Development

```
npm install
npm run build   # esbuild bundle to dist/kg-wf.js
npm test        # vitest unit suites (jsdom)
npm run e2e     # playwright browser suites (chromium)
npm run lint    # eslint over src/
```
