const SUPPORTED = [
  'Article',
  'FAQPage',
  'BreadcrumbList',
  'Event',
  'Product',
  'Organization',
  'HowTo',
];

const JSONLD_ID = 'kg-wf-jsonld';

// Value extraction precedence: data-kg-value override, <time datetime>,
// <img src>, <a href>, then normalized textContent. Exported because the
// crawler module reuses the exact same rules for its manifest.
export function extractValue(el) {
  const explicit = el.getAttribute('data-kg-value');
  if (explicit !== null && explicit.trim() !== '') return explicit.trim();
  const tag = el.tagName;
  if (tag === 'TIME') {
    const dt = el.getAttribute('datetime');
    if (dt && dt.trim() !== '') return dt.trim();
  }
  if (tag === 'IMG' && el.src) return el.src;
  if (tag === 'A' && el.href) return el.href;
  return (el.textContent || '').replace(/\s+/g, ' ').trim();
}

function textOf(el) {
  return (el.textContent || '').replace(/\s+/g, ' ').trim();
}

// Collect data-kg-prop values under root. Top-level collection skips props
// that live inside a data-kg-item (those belong to array entries). A prop
// name appearing more than once collects into an array (multi-reference).
export function collectProps(root, { skipItems = true } = {}) {
  const props = {};
  for (const el of Array.from(root.querySelectorAll('[data-kg-prop]'))) {
    if (skipItems) {
      const owner = el.closest('[data-kg-item]');
      if (owner && root.contains(owner) && owner !== root) continue;
    }
    const name = el.getAttribute('data-kg-prop');
    const value = extractValue(el);
    if (!name || value === '') continue; // never emit empty-string properties
    if (props[name] === undefined) props[name] = value;
    else if (Array.isArray(props[name])) props[name].push(value);
    else props[name] = [props[name], value];
  }
  return props;
}

function itemsOf(block) {
  return Array.from(block.querySelectorAll('[data-kg-item]'));
}

function buildFaq(block) {
  const mainEntity = itemsOf(block)
    .map((item) => {
      const p = collectProps(item, { skipItems: false });
      if (!p.name || !p.acceptedAnswer) return null;
      return {
        '@type': 'Question',
        name: p.name,
        acceptedAnswer: { '@type': 'Answer', text: p.acceptedAnswer },
      };
    })
    .filter(Boolean);
  if (!mainEntity.length) return null;
  return { '@type': 'FAQPage', mainEntity };
}

function buildBreadcrumbs(block) {
  const itemListElement = itemsOf(block)
    .map((item, i) => {
      const p = collectProps(item, { skipItems: false });
      const name = p.name || textOf(item);
      if (!name) return null;
      let url = p.item;
      if (!url) {
        if (item.tagName === 'A' && item.href) url = item.href;
        else {
          const a = item.querySelector('a');
          if (a && a.href) url = a.href;
        }
      }
      const node = { '@type': 'ListItem', position: i + 1, name };
      if (url) node.item = url;
      return node;
    })
    .filter(Boolean);
  if (!itemListElement.length) return null;
  return { '@type': 'BreadcrumbList', itemListElement };
}

function buildHowTo(block) {
  const props = collectProps(block);
  const step = itemsOf(block)
    .map((item) => {
      const p = collectProps(item, { skipItems: false });
      if (!p.name && !p.text) return null;
      const node = { '@type': 'HowToStep' };
      if (p.name) node.name = p.name;
      if (p.text) node.text = p.text;
      return node;
    })
    .filter(Boolean);
  if (!step.length) return null;
  return { '@type': 'HowTo', ...props, step };
}

function buildArticle(block) {
  const props = collectProps(block);
  if (!props.headline) return null;
  const node = { '@type': 'Article', ...props };
  if (typeof props.author === 'string') {
    node.author = { '@type': 'Person', name: props.author };
  }
  return node;
}

const RATING_PROPS = ['ratingValue', 'reviewCount', 'ratingCount', 'bestRating', 'worstRating'];

function buildProduct(block) {
  const props = collectProps(block);
  if (!props.name) return null;
  const node = { '@type': 'Product', ...props };
  const rating = {};
  for (const key of RATING_PROPS) {
    if (node[key] !== undefined) {
      rating[key] = node[key];
      delete node[key];
    }
  }
  if (rating.ratingValue !== undefined) {
    node.aggregateRating = { '@type': 'AggregateRating', ...rating };
  }
  return node;
}

function buildGeneric(type, block, required) {
  const props = collectProps(block);
  for (const key of required) {
    if (props[key] === undefined) return null;
  }
  return { '@type': type, ...props };
}

export function buildNode(block) {
  const type = block.getAttribute('data-kg-schema');
  if (!SUPPORTED.includes(type)) return null;
  switch (type) {
    case 'FAQPage':
      return buildFaq(block);
    case 'BreadcrumbList':
      return buildBreadcrumbs(block);
    case 'HowTo':
      return buildHowTo(block);
    case 'Article':
      return buildArticle(block);
    case 'Product':
      return buildProduct(block);
    case 'Event':
      return buildGeneric('Event', block, ['name', 'startDate']);
    case 'Organization':
      return buildGeneric('Organization', block, ['name']);
    default:
      return null;
  }
}

export function buildSchema(doc = document) {
  const nodes = [];
  let faqNode = null;
  for (const block of Array.from(doc.querySelectorAll('[data-kg-schema]'))) {
    const node = buildNode(block);
    if (!node) continue;
    if (node['@type'] === 'FAQPage') {
      // Never emit two FAQPage nodes: merge questions into the first.
      if (faqNode) {
        faqNode.mainEntity.push(...node.mainEntity);
        continue;
      }
      faqNode = node;
    }
    nodes.push(node);
  }
  return nodes;
}

export function injectSchema(nodes, doc = document) {
  const existing = doc.getElementById(JSONLD_ID);
  if (existing) existing.remove(); // idempotent: replace, never duplicate
  if (!nodes.length) return null;
  const el = doc.createElement('script');
  el.type = 'application/ld+json';
  el.id = JSONLD_ID;
  el.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes });
  doc.head.appendChild(el);
  return el;
}

export default {
  name: 'schema',
  init(ctx) {
    const nodes = buildSchema(document);
    injectSchema(nodes, document);
    ctx.log('schema', nodes.length + ' JSON-LD node(s) emitted');
  },
};
