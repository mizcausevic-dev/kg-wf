// Captured at module-eval time: inside the bundled IIFE this is the <script>
// tag currently executing, i.e. the embed tag the site owner pasted.
const scriptRef = typeof document !== 'undefined' ? document.currentScript : null;

export const DEFAULTS = { modules: [], consent: 'optional', debug: false };

export function getScriptRef() {
  return scriptRef;
}

function coerce(prop, raw) {
  if (prop === 'modules') {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return raw;
}

// Merge precedence: DEFAULTS < script tag data-kg-* attributes < window.KGWF_CONFIG.
// Every data-kg-foo-bar attribute passes through camelCased as config.fooBar.
export function parseConfig(
  script = scriptRef,
  overrides = typeof window !== 'undefined' ? window.KGWF_CONFIG : undefined
) {
  const config = { ...DEFAULTS, modules: [...DEFAULTS.modules] };
  if (script && script.dataset) {
    for (const [key, raw] of Object.entries(script.dataset)) {
      if (!/^kg[A-Z0-9]/.test(key)) continue; // dataset camelCases data-kg-x to kgX
      const prop = key.charAt(2).toLowerCase() + key.slice(3);
      config[prop] = coerce(prop, raw);
    }
  }
  if (overrides && typeof overrides === 'object') Object.assign(config, overrides);
  return config;
}
