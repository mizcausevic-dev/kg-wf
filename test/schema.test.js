import { describe, it, expect, beforeEach } from 'vitest';
import Ajv from 'ajv';
import schemaModule, { buildSchema, injectSchema } from '../src/modules/schema.js';
import { createCtx } from '../src/core/ctx.js';

const ajv = new Ajv({ allowUnionTypes: true });

// Minimal per-type contracts: required fields per Google's rich result docs,
// scoped to what this module promises to emit.
const contracts = {
  Article: {
    type: 'object',
    required: ['@type', 'headline'],
    properties: {
      '@type': { const: 'Article' },
      headline: { type: 'string', minLength: 1 },
      datePublished: { type: 'string', minLength: 1 },
      author: {
        type: 'object',
        required: ['@type', 'name'],
        properties: { '@type': { const: 'Person' }, name: { type: 'string', minLength: 1 } },
      },
      image: { type: 'string', minLength: 1 },
    },
  },
  FAQPage: {
    type: 'object',
    required: ['@type', 'mainEntity'],
    properties: {
      '@type': { const: 'FAQPage' },
      mainEntity: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['@type', 'name', 'acceptedAnswer'],
          properties: {
            '@type': { const: 'Question' },
            name: { type: 'string', minLength: 1 },
            acceptedAnswer: {
              type: 'object',
              required: ['@type', 'text'],
              properties: { '@type': { const: 'Answer' }, text: { type: 'string', minLength: 1 } },
            },
          },
        },
      },
    },
  },
  BreadcrumbList: {
    type: 'object',
    required: ['@type', 'itemListElement'],
    properties: {
      itemListElement: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['@type', 'position', 'name'],
          properties: {
            '@type': { const: 'ListItem' },
            position: { type: 'integer', minimum: 1 },
            name: { type: 'string', minLength: 1 },
            item: { type: 'string', minLength: 1 },
          },
        },
      },
    },
  },
  Event: {
    type: 'object',
    required: ['@type', 'name', 'startDate'],
    properties: {
      name: { type: 'string', minLength: 1 },
      startDate: { type: 'string', minLength: 1 },
    },
  },
  Product: {
    type: 'object',
    required: ['@type', 'name'],
    properties: {
      name: { type: 'string', minLength: 1 },
      aggregateRating: {
        type: 'object',
        required: ['@type', 'ratingValue'],
        properties: { '@type': { const: 'AggregateRating' } },
      },
    },
  },
  Organization: {
    type: 'object',
    required: ['@type', 'name'],
    properties: { name: { type: 'string', minLength: 1 } },
  },
  HowTo: {
    type: 'object',
    required: ['@type', 'name', 'step'],
    properties: {
      step: {
        type: 'array',
        minItems: 1,
        items: { type: 'object', required: ['@type'], properties: { '@type': { const: 'HowToStep' } } },
      },
    },
  },
};

const ctx = () => createCtx({ modules: ['schema'], consent: 'optional', debug: false });

function runAndParse() {
  schemaModule.init(ctx());
  const el = document.getElementById('kg-wf-jsonld');
  expect(el, 'JSON-LD script tag injected into <head>').toBeTruthy();
  const doc = JSON.parse(el.textContent);
  expect(doc['@context']).toBe('https://schema.org');
  return doc['@graph'];
}

function nodeOf(graph, type) {
  return graph.find((n) => n['@type'] === type);
}

function assertValid(type, node) {
  const validate = ajv.compile(contracts[type]);
  const ok = validate(node);
  expect(ok, JSON.stringify(validate.errors)).toBe(true);
}

beforeEach(() => {
  document.body.innerHTML = '';
  const stale = document.getElementById('kg-wf-jsonld');
  if (stale) stale.remove();
});

describe('schema: per-type build and validation', () => {
  it('Article: required fields present and contract-valid', () => {
    document.body.innerHTML = `
      <div data-kg-schema="Article">
        <h1 data-kg-prop="headline">Signed deploys for static estates</h1>
        <span data-kg-prop="author">Miz Causevic</span>
        <time data-kg-prop="datePublished" datetime="2026-01-01">Jan 1, 2026</time>
        <img data-kg-prop="image" src="/img/hero.png">
      </div>`;
    const node = nodeOf(runAndParse(), 'Article');
    expect(node.headline).toBe('Signed deploys for static estates');
    expect(node.author).toEqual({ '@type': 'Person', name: 'Miz Causevic' });
    expect(node.datePublished).toBe('2026-01-01');
    expect(node.image).toMatch(/^http.*\/img\/hero\.png$/);
    assertValid('Article', node);
  });

  it('FAQPage: each data-kg-item yields a Question', () => {
    document.body.innerHTML = `
      <section data-kg-schema="FAQPage">
        <div data-kg-item>
          <h3 data-kg-prop="name">What is KG-WF?</h3>
          <p data-kg-prop="acceptedAnswer">A drop-in widget core for Webflow.</p>
        </div>
        <div data-kg-item>
          <h3 data-kg-prop="name">Does it need jQuery?</h3>
          <p data-kg-prop="acceptedAnswer">No. Zero runtime dependencies.</p>
        </div>
        <div data-kg-item>
          <h3 data-kg-prop="name">Is it consent-aware?</h3>
          <p data-kg-prop="acceptedAnswer">Yes, beacons gate on consent.</p>
        </div>
      </section>`;
    const node = nodeOf(runAndParse(), 'FAQPage');
    expect(node.mainEntity).toHaveLength(3);
    expect(node.mainEntity[1].acceptedAnswer.text).toBe('No. Zero runtime dependencies.');
    assertValid('FAQPage', node);
  });

  it('BreadcrumbList: positions auto-increment and hrefs land in item', () => {
    document.body.innerHTML = `
      <nav data-kg-schema="BreadcrumbList">
        <a data-kg-item href="/"><span data-kg-prop="name">Home</span></a>
        <a data-kg-item href="/blog/"><span data-kg-prop="name">Blog</span></a>
        <a data-kg-item href="/blog/post/"><span data-kg-prop="name">Post</span></a>
      </nav>`;
    const node = nodeOf(runAndParse(), 'BreadcrumbList');
    expect(node.itemListElement).toHaveLength(3);
    expect(node.itemListElement.map((li) => li.position)).toEqual([1, 2, 3]);
    expect(node.itemListElement[2].name).toBe('Post');
    expect(node.itemListElement[2].item).toMatch(/\/blog\/post\/$/);
    assertValid('BreadcrumbList', node);
  });

  it('Event: name and startDate required', () => {
    document.body.innerHTML = `
      <div data-kg-schema="Event">
        <h2 data-kg-prop="name">Summer Craft Fair</h2>
        <time data-kg-prop="startDate" datetime="2026-08-01T10:00:00-05:00">Aug 1</time>
        <span data-kg-prop="location">Naperville, IL</span>
      </div>`;
    const node = nodeOf(runAndParse(), 'Event');
    expect(node.startDate).toBe('2026-08-01T10:00:00-05:00');
    assertValid('Event', node);
  });

  it('Product: rating props fold into nested AggregateRating', () => {
    document.body.innerHTML = `
      <div data-kg-schema="Product">
        <h2 data-kg-prop="name">KG Theme Shell</h2>
        <p data-kg-prop="description">Seven-theme token system.</p>
        <span data-kg-prop="ratingValue">4.8</span>
        <span data-kg-prop="reviewCount">37</span>
      </div>`;
    const node = nodeOf(runAndParse(), 'Product');
    expect(node.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: '4.8',
      reviewCount: '37',
    });
    expect(node.ratingValue).toBeUndefined();
    assertValid('Product', node);
  });

  it('Organization: name required, repeated sameAs collects into an array', () => {
    document.body.innerHTML = `
      <div data-kg-schema="Organization">
        <span data-kg-prop="name">Kinetic Gain</span>
        <a data-kg-prop="url" href="https://kineticgain.com/">kineticgain.com</a>
        <a data-kg-prop="sameAs" href="https://github.com/mizcausevic-dev">GitHub</a>
        <a data-kg-prop="sameAs" href="https://www.linkedin.com/company/kineticgain">LinkedIn</a>
      </div>`;
    const node = nodeOf(runAndParse(), 'Organization');
    expect(Array.isArray(node.sameAs)).toBe(true);
    expect(node.sameAs).toHaveLength(2);
    assertValid('Organization', node);
  });

  it('HowTo: each data-kg-item yields a HowToStep', () => {
    document.body.innerHTML = `
      <div data-kg-schema="HowTo">
        <h2 data-kg-prop="name">Install KG-WF</h2>
        <div data-kg-item>
          <h4 data-kg-prop="name">Paste the tag</h4>
          <p data-kg-prop="text">Add the script tag before the closing body tag.</p>
        </div>
        <div data-kg-item>
          <h4 data-kg-prop="name">Pick modules</h4>
          <p data-kg-prop="text">Set data-kg-modules to the modules you need.</p>
        </div>
      </div>`;
    const node = nodeOf(runAndParse(), 'HowTo');
    expect(node.step).toHaveLength(2);
    expect(node.step[0].name).toBe('Paste the tag');
    assertValid('HowTo', node);
  });
});

describe('schema: extraction and encoding rules', () => {
  it('data-kg-value overrides element content', () => {
    document.body.innerHTML = `
      <div data-kg-schema="Article">
        <h1 data-kg-prop="headline" data-kg-value="Override headline">Rendered headline</h1>
      </div>`;
    const node = nodeOf(runAndParse(), 'Article');
    expect(node.headline).toBe('Override headline');
  });

  it('CMS values with quotes, ampersands and entities emit valid JSON', () => {
    // This is the exact case Webflow's manual JSON-LD embeds break on:
    // the CMS HTML-encodes the field and corrupts hand-built JSON.
    document.body.innerHTML = `
      <div data-kg-schema="Article">
        <h1 data-kg-prop="headline">Q&amp;A: "Fast &amp; Loose" &lt;on a budget&gt;</h1>
      </div>`;
    const el = (() => {
      schemaModule.init(ctx());
      return document.getElementById('kg-wf-jsonld');
    })();
    // JSON.parse throwing here would mean broken output; it must round-trip.
    const parsed = JSON.parse(el.textContent);
    expect(parsed['@graph'][0].headline).toBe('Q&A: "Fast & Loose" <on a budget>');
  });

  it('empty-string properties are omitted, never emitted', () => {
    document.body.innerHTML = `
      <div data-kg-schema="Article">
        <h1 data-kg-prop="headline">Real headline</h1>
        <span data-kg-prop="author">   </span>
      </div>`;
    const node = nodeOf(runAndParse(), 'Article');
    expect(node.headline).toBe('Real headline');
    expect('author' in node).toBe(false);
  });

  it('whitespace in text content is normalized', () => {
    document.body.innerHTML = `
      <div data-kg-schema="Article">
        <h1 data-kg-prop="headline">Line
            broken     headline</h1>
      </div>`;
    const node = nodeOf(runAndParse(), 'Article');
    expect(node.headline).toBe('Line broken headline');
  });
});

describe('schema: page assembly rules', () => {
  it('emits one combined script tag and replaces it on re-init (idempotent)', () => {
    document.body.innerHTML = `
      <div data-kg-schema="Article"><h1 data-kg-prop="headline">A</h1></div>
      <div data-kg-schema="Organization"><span data-kg-prop="name">Kinetic Gain</span></div>`;
    schemaModule.init(ctx());
    schemaModule.init(ctx());
    const tags = document.querySelectorAll('script[type="application/ld+json"]');
    expect(tags).toHaveLength(1);
    const graph = JSON.parse(tags[0].textContent)['@graph'];
    expect(graph).toHaveLength(2);
  });

  it('never emits two FAQPage nodes: questions merge', () => {
    document.body.innerHTML = `
      <section data-kg-schema="FAQPage">
        <div data-kg-item><h3 data-kg-prop="name">Q1</h3><p data-kg-prop="acceptedAnswer">A1</p></div>
      </section>
      <section data-kg-schema="FAQPage">
        <div data-kg-item><h3 data-kg-prop="name">Q2</h3><p data-kg-prop="acceptedAnswer">A2</p></div>
      </section>`;
    const graph = runAndParse();
    const faqs = graph.filter((n) => n['@type'] === 'FAQPage');
    expect(faqs).toHaveLength(1);
    expect(faqs[0].mainEntity.map((q) => q.name)).toEqual(['Q1', 'Q2']);
  });

  it('unsupported types and incomplete blocks are skipped without output', () => {
    document.body.innerHTML = `
      <div data-kg-schema="Recipe"><span data-kg-prop="name">Nope</span></div>
      <div data-kg-schema="Event"><span data-kg-prop="name">No startDate</span></div>`;
    schemaModule.init(ctx());
    expect(document.getElementById('kg-wf-jsonld')).toBeNull();
  });

  it('buildSchema and injectSchema are usable directly', () => {
    document.body.innerHTML = `
      <div data-kg-schema="Organization"><span data-kg-prop="name">Kinetic Gain</span></div>`;
    const nodes = buildSchema(document);
    expect(nodes).toHaveLength(1);
    injectSchema(nodes, document);
    expect(document.getElementById('kg-wf-jsonld')).toBeTruthy();
  });
});
