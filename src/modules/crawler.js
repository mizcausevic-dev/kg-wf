// Client-side scope only: this module injects a machine-readable content
// manifest and a WebSite entity into the page. It cannot serve /llms.txt or
// write robots.txt; that is the gen/ toolkit (Node generator + CF Worker).
import { collectProps } from './schema.js';

const MANIFEST_ID = 'kg-content-manifest';
const WEBSITE_ID = 'kg-wf-website';

export function buildManifest(doc = document) {
  return Array.from(doc.querySelectorAll('[data-kg-manifest]'))
    .map((block) => collectProps(block, { skipItems: false }))
    .filter((entry) => Object.keys(entry).length > 0);
}

export function injectManifest(entries, doc = document) {
  const existing = doc.getElementById(MANIFEST_ID);
  if (existing) existing.remove(); // idempotent replace
  if (!entries.length) return null;
  const el = doc.createElement('script');
  el.type = 'application/json';
  el.id = MANIFEST_ID;
  el.textContent = JSON.stringify({ url: location.href, entries });
  doc.head.appendChild(el);
  return el;
}

export function buildWebsite(ctx, doc = document) {
  const name = ctx.config.siteName || doc.title;
  if (!name) return null;
  const url = ctx.config.siteUrl || location.origin + '/';
  const node = { '@context': 'https://schema.org', '@type': 'WebSite', name, url };
  if (ctx.config.searchUrl) {
    node.potentialAction = {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: ctx.config.searchUrl },
      'query-input': 'required name=search_term_string',
    };
  }
  return node;
}

export function injectWebsite(node, doc = document) {
  const existing = doc.getElementById(WEBSITE_ID);
  if (existing) existing.remove(); // idempotent replace
  if (!node) return null;
  const el = doc.createElement('script');
  el.type = 'application/ld+json';
  el.id = WEBSITE_ID;
  el.textContent = JSON.stringify(node);
  doc.head.appendChild(el);
  return el;
}

export default {
  name: 'crawler',
  init(ctx) {
    const entries = buildManifest(document);
    injectManifest(entries, document);
    injectWebsite(buildWebsite(ctx, document), document);
    ctx.log('crawler', entries.length + ' manifest entr(ies) emitted');
  },
};
