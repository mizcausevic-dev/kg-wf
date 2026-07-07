import { parseConfig } from './core/config.js';
import { createCtx } from './core/ctx.js';
import { VERSION } from './core/version.js';
import { registry } from './modules/index.js';

// Module contract: { name, init(ctx) }. The loader only inits modules named in
// config.modules, refuses to init the same module twice, and swallows init
// errors so one broken module never takes down the page or its siblings.
export function initModules(ctx, mods, host) {
  for (const name of ctx.config.modules) {
    const mod = mods[name];
    if (!mod || typeof mod.init !== 'function') {
      ctx.log('core', 'unknown module "' + name + '" skipped');
      continue;
    }
    if (host.modules[name]) continue;
    host.modules[name] = mod;
    ctx.ready(() => {
      try {
        mod.init(ctx);
      } catch (err) {
        ctx.log(name, 'init failed', err);
      }
    });
  }
}

export function boot() {
  try {
    const config = parseConfig();
    const ctx = createCtx(config);
    const host = window.KGWF || (window.KGWF = { modules: {} });
    host.version = VERSION;
    host.config = config;
    host.ctx = ctx;
    host.modules = host.modules || {};
    initModules(ctx, registry, host);
  } catch (err) {
    try {
      console.error('[kg-wf] boot failed', err);
    } catch {
      /* never throw at top level */
    }
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') boot();
