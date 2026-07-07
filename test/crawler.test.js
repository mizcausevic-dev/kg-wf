import { describe, it, expect, beforeEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv from 'ajv';
import crawlerModule, { buildManifest, buildWebsite } from '../src/modules/crawler.js';
import { generate, AI_AGENTS } from '../gen/crawler-gen.mjs';
import { createCtx } from '../src/core/ctx.js';

const ajv = new Ajv();

const websiteContract = ajv.compile({
  type: 'object',
  required: ['@context', '@type', 'name', 'url'],
  properties: {
    '@context': { const: 'https://schema.org' },
    '@type': { const: 'WebSite' },
    name: { type: 'string', minLength: 1 },
    url: { type: 'string', minLength: 1 },
    potentialAction: {
      type: 'object',
      required: ['@type', 'target', 'query-input'],
      properties: { '@type': { const: 'SearchAction' } },
    },
  },
});

const fixtureConfig = JSON.parse(
  readFileSync(path.resolve('test/fixtures/crawler.config.json'), 'utf8')
);

function ctx(extra = {}) {
  return createCtx({ modules: ['crawler'], consent: 'optional', debug: false, ...extra });
}

beforeEach(() => {
  document.body.innerHTML = '';
  for (const id of ['kg-content-manifest', 'kg-wf-website']) {
    const el = document.getElementById(id);
    if (el) el.remove();
  }
});

describe('crawler module: content manifest', () => {
  it('builds entries from [data-kg-manifest] blocks with schema extraction rules', () => {
    document.body.innerHTML = `
      <div data-kg-manifest>
        <h2 data-kg-prop="title">Signed deploys</h2>
        <p data-kg-prop="description">Why this estate signs every deploy.</p>
        <a data-kg-prop="url" href="/blog/signed-deploys/">read</a>
        <span data-kg-prop="type" data-kg-value="article">Post</span>
        <time data-kg-prop="published" datetime="2026-06-19">June 19</time>
        <span data-kg-prop="section">Writing</span>
      </div>`;
    const entries = buildManifest(document);
    expect(entries).toHaveLength(1);
    expect(entries[0].title).toBe('Signed deploys');
    expect(entries[0].type).toBe('article'); // data-kg-value override
    expect(entries[0].published).toBe('2026-06-19'); // datetime attr
    expect(entries[0].url).toMatch(/\/blog\/signed-deploys\/$/); // absolute href
  });

  it('injects one application/json manifest into head, idempotently', () => {
    document.body.innerHTML = `
      <div data-kg-manifest><h2 data-kg-prop="title">A</h2></div>
      <div data-kg-manifest><h2 data-kg-prop="title">B</h2></div>`;
    crawlerModule.init(ctx());
    crawlerModule.init(ctx());
    const tags = document.querySelectorAll('#kg-content-manifest');
    expect(tags).toHaveLength(1);
    expect(tags[0].type).toBe('application/json');
    const parsed = JSON.parse(tags[0].textContent);
    expect(parsed.entries.map((e) => e.title)).toEqual(['A', 'B']);
  });
});

describe('crawler module: WebSite JSON-LD', () => {
  it('emits a contract-valid WebSite node from config', () => {
    crawlerModule.init(
      ctx({ siteName: 'Kinetic Gain', siteUrl: 'https://kineticgain.com/' })
    );
    const el = document.getElementById('kg-wf-website');
    expect(el).toBeTruthy();
    const node = JSON.parse(el.textContent);
    expect(websiteContract(node), JSON.stringify(websiteContract.errors)).toBe(true);
    expect(node.name).toBe('Kinetic Gain');
  });

  it('adds SearchAction only when searchUrl is configured', () => {
    const plain = buildWebsite(ctx({ siteName: 'X', siteUrl: 'https://x.com/' }));
    expect(plain.potentialAction).toBeUndefined();
    const searchable = buildWebsite(
      ctx({
        siteName: 'X',
        siteUrl: 'https://x.com/',
        searchUrl: 'https://x.com/search?q={search_term_string}',
      })
    );
    expect(websiteContract(searchable)).toBe(true);
    expect(searchable.potentialAction.target.urlTemplate).toContain('{search_term_string}');
  });
});

describe('crawler-gen: deterministic generator', () => {
  const out = generate(fixtureConfig);

  it('produces valid llms.txt structure: H1, blockquote, section link bullets', () => {
    const lines = out.llmsTxt.split('\n');
    expect(lines[0]).toBe('# Kinetic Gain');
    expect(out.llmsTxt).toContain('\n> Operator-grade WebOps');
    expect(out.llmsTxt).toContain('\n## Services\n');
    expect(out.llmsTxt).toContain('\n## Writing\n');
    expect(out.llmsTxt).toContain(
      '- [Signed deploys](https://kineticgain.com/blog/signed-deploys/): Why this estate signs every deploy.'
    );
  });

  it('emits the correct UA blocks for all five AI agents', () => {
    expect(AI_AGENTS).toEqual(['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot']);
    for (const agent of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) {
      expect(out.robotsAppend).toContain(`User-agent: ${agent}\nAllow: /`);
    }
    expect(out.robotsAppend).toContain('User-agent: CCBot\nDisallow: /');
  });

  it('emits a valid manifest with absolute urls', () => {
    expect(out.manifest.name).toBe('Kinetic Gain');
    expect(out.manifest.content).toHaveLength(3);
    expect(out.manifest.content[0].url).toBe('https://kineticgain.com/services/');
  });

  it('is deterministic: same config yields identical output', () => {
    const again = generate(fixtureConfig);
    expect(again.llmsTxt).toBe(out.llmsTxt);
    expect(again.robotsAppend).toBe(out.robotsAppend);
    expect(JSON.stringify(again.manifest)).toBe(JSON.stringify(out.manifest));
  });

  it('rejects configs without name or url', () => {
    expect(() => generate({ name: 'x' })).toThrow(/name and url/);
  });
});

describe('crawler-gen: CLI writes files to gen/out', () => {
  it('node gen/crawler-gen.mjs <fixture> produces the expected files', () => {
    execFileSync(process.execPath, ['gen/crawler-gen.mjs', 'test/fixtures/crawler.config.json'], {
      cwd: path.resolve('.'),
    });
    const llms = readFileSync(path.resolve('gen/out/llms.txt'), 'utf8');
    const robots = readFileSync(path.resolve('gen/out/robots-append.txt'), 'utf8');
    const manifest = JSON.parse(readFileSync(path.resolve('gen/out/content-manifest.json'), 'utf8'));
    const expected = generate(fixtureConfig);
    expect(llms).toBe(expected.llmsTxt);
    expect(robots).toBe(expected.robotsAppend);
    expect(manifest).toEqual(expected.manifest);
  });
});
