# Gumroad packaging layout

Every product ships the same core bundle URL; what varies is the documentation slice, the demo file, and the config snippet. Nothing is rebuilt per product: the pinned jsDelivr URL is the deliverable.

## Per-module products (5)

Each single-module product contains:

1. `INSTALL.txt` with the embed snippet pinned to the major tag, modules set to that one module, for example:

```html
<script defer
  src="https://cdn.jsdelivr.net/gh/mizcausevic-dev/kg-wf@1/dist/kg-wf.js"
  data-kg-modules="schema"></script>
```

2. The matching README section exported as a standalone PDF or MD (`Module: schema`, `Module: theme`, `Module: triggers`, `Module: rum`, `Kit: crawler`).
3. The matching demo HTML from `demo/` so buyers can open a working reference locally.
4. Theme product additionally ships the inline head-boot snippet and the token CSS block. Crawler product additionally ships `gen/crawler-gen.mjs`, a sample config, and `gen/worker/llms-worker.js`.

Suggested product names:

| Product | Contents |
| --- | --- |
| KG Schema for Webflow | schema module docs + demo |
| KG Dark Mode and Themes | theme module docs + boot snippet + token CSS + demo |
| KG Behavioral Triggers | triggers module docs + demo |
| KG Real Vitals (RUM) | rum module docs + GA4 setup guide + demo |
| KG AI-Crawler Kit | crawler module docs + generator + worker template + demo |

## Bundle product (1)

The full kit: complete README, all five demos, head boot snippet, token CSS, generator plus worker template, and one `INSTALL.txt` showing the all-modules embed:

```html
<script defer
  src="https://cdn.jsdelivr.net/gh/mizcausevic-dev/kg-wf@1/dist/kg-wf.js"
  data-kg-modules="schema,theme,triggers,rum,crawler"></script>
```

## Versioning rule

Products reference the moving major alias `@1` so buyers get fixes without re-downloading. Breaking changes require a `v2` tag and new product uploads. Never repoint `v1` at a breaking build.
