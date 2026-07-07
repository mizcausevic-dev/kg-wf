import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parseConfig, DEFAULTS } from '../src/core/config.js';
import { createCtx } from '../src/core/ctx.js';
import { initModules } from '../src/index.js';

function fakeScript(attrs = {}) {
  const el = document.createElement('script');
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  delete window.KGWF_CONSENT;
  delete window.KGWF_CONFIG;
});

describe('config merge precedence', () => {
  it('returns defaults with no script and no overrides', () => {
    const config = parseConfig(null, undefined);
    expect(config).toEqual(DEFAULTS);
  });

  it('script dataset overrides defaults', () => {
    const script = fakeScript({
      'data-kg-modules': 'schema, theme',
      'data-kg-consent': 'required',
      'data-kg-debug': 'true',
    });
    const config = parseConfig(script, undefined);
    expect(config.modules).toEqual(['schema', 'theme']);
    expect(config.consent).toBe('required');
    expect(config.debug).toBe(true);
  });

  it('window.KGWF_CONFIG merges last and wins', () => {
    const script = fakeScript({
      'data-kg-modules': 'schema',
      'data-kg-consent': 'required',
    });
    const config = parseConfig(script, { consent: 'optional', modules: ['rum'] });
    expect(config.consent).toBe('optional');
    expect(config.modules).toEqual(['rum']);
  });
});

describe('data-kg-* camelCase passthrough', () => {
  it('passes arbitrary data-kg-* keys through camelCased', () => {
    const script = fakeScript({
      'data-kg-rum-endpoint': 'https://rum.example.com/collect',
      'data-kg-site-name': 'Kinetic Gain',
      'data-kg-report-all': 'true',
    });
    const config = parseConfig(script, undefined);
    expect(config.rumEndpoint).toBe('https://rum.example.com/collect');
    expect(config.siteName).toBe('Kinetic Gain');
    expect(config.reportAll).toBe(true);
  });

  it('ignores non data-kg-* attributes', () => {
    const script = fakeScript({ 'data-other': 'x', src: 'kg-wf.js' });
    const config = parseConfig(script, undefined);
    expect(config).toEqual(DEFAULTS);
  });
});

describe('module loader', () => {
  it('inits only named modules and skips unknowns without throwing', () => {
    const a = { name: 'a', init: vi.fn() };
    const b = { name: 'b', init: vi.fn() };
    const ctx = createCtx({ modules: ['a', 'nope'], consent: 'optional', debug: false });
    const host = { modules: {} };
    expect(() => initModules(ctx, { a, b }, host)).not.toThrow();
    expect(a.init).toHaveBeenCalledTimes(1);
    expect(a.init).toHaveBeenCalledWith(ctx);
    expect(b.init).not.toHaveBeenCalled();
    expect(host.modules.a).toBe(a);
    expect(host.modules.nope).toBeUndefined();
  });

  it('never inits the same module twice', () => {
    const a = { name: 'a', init: vi.fn() };
    const ctx = createCtx({ modules: ['a'], consent: 'optional', debug: false });
    const host = { modules: {} };
    initModules(ctx, { a }, host);
    initModules(ctx, { a }, host);
    expect(a.init).toHaveBeenCalledTimes(1);
  });

  it('routes a throwing init to ctx.log instead of propagating', () => {
    const boom = {
      name: 'boom',
      init: () => {
        throw new Error('boom');
      },
    };
    const ctx = createCtx({ modules: ['boom'], consent: 'optional', debug: false });
    const host = { modules: {} };
    expect(() => initModules(ctx, { boom }, host)).not.toThrow();
  });
});

describe('ctx.consent', () => {
  it('ok() is true when consent is optional', () => {
    const ctx = createCtx({ modules: [], consent: 'optional', debug: false });
    expect(ctx.consent.ok()).toBe(true);
  });

  it('ok() is false when required, true after the kg:consent event', () => {
    const ctx = createCtx({ modules: [], consent: 'required', debug: false });
    expect(ctx.consent.ok()).toBe(false);
    window.dispatchEvent(new CustomEvent('kg:consent'));
    expect(ctx.consent.ok()).toBe(true);
  });

  it('ok() is true when required but window.KGWF_CONSENT === true', () => {
    window.KGWF_CONSENT = true;
    const ctx = createCtx({ modules: [], consent: 'required', debug: false });
    expect(ctx.consent.ok()).toBe(true);
  });

  it('onGrant defers until grant, then fires once', () => {
    const ctx = createCtx({ modules: [], consent: 'required', debug: false });
    const fn = vi.fn();
    ctx.consent.onGrant(fn);
    expect(fn).not.toHaveBeenCalled();
    window.dispatchEvent(new CustomEvent('kg:consent'));
    window.dispatchEvent(new CustomEvent('kg:consent'));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('onGrant fires immediately when already ok', () => {
    const ctx = createCtx({ modules: [], consent: 'optional', debug: false });
    const fn = vi.fn();
    ctx.consent.onGrant(fn);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('ctx.storage and ctx.session prefixes', () => {
  it('prefixes localStorage keys with kg-', () => {
    const ctx = createCtx({ modules: [], consent: 'optional', debug: false });
    ctx.storage.set('theme', 'cosmic');
    expect(localStorage.getItem('kg-theme')).toBe('cosmic');
    expect(ctx.storage.get('theme')).toBe('cosmic');
    ctx.storage.del('theme');
    expect(localStorage.getItem('kg-theme')).toBeNull();
  });

  it('prefixes sessionStorage keys with kg-', () => {
    const ctx = createCtx({ modules: [], consent: 'optional', debug: false });
    ctx.session.set('seen', '1');
    expect(sessionStorage.getItem('kg-seen')).toBe('1');
    expect(ctx.session.get('seen')).toBe('1');
  });
});

describe('ctx misc', () => {
  it('json.safe parses valid JSON and falls back on garbage', () => {
    const ctx = createCtx({ modules: [], consent: 'optional', debug: false });
    expect(ctx.json.safe('{"a":1}')).toEqual({ a: 1 });
    expect(ctx.json.safe('{oops', 'fb')).toBe('fb');
  });

  it('bus round-trips a kg: prefixed CustomEvent with detail', () => {
    const ctx = createCtx({ modules: [], consent: 'optional', debug: false });
    const fn = vi.fn();
    const off = ctx.bus.on('ping', (e) => fn(e.detail));
    ctx.bus.emit('ping', { x: 1 });
    off();
    ctx.bus.emit('ping', { x: 2 });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith({ x: 1 });
  });
});
