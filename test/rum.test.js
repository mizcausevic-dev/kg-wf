import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { rate, createRum } from '../src/modules/rum.js';
import { createCtx } from '../src/core/ctx.js';

let active = [];

function makeRum(config) {
  const ctx = createCtx({ modules: ['rum'], consent: 'optional', debug: false, ...config });
  const rum = createRum(ctx);
  active.push(rum);
  return rum;
}

beforeEach(() => {
  window.gtag = vi.fn();
  navigator.sendBeacon = vi.fn(() => true);
  document.body.innerHTML = '';
});

afterEach(() => {
  active.forEach((r) => r.destroy());
  active = [];
  delete window.gtag;
  delete window.KGWF_CONSENT;
});

describe('rating thresholds at boundary values', () => {
  it('LCP: 2500/4000 ms', () => {
    expect(rate('LCP', 2500)).toBe('good');
    expect(rate('LCP', 2501)).toBe('needs-improvement');
    expect(rate('LCP', 4000)).toBe('needs-improvement');
    expect(rate('LCP', 4001)).toBe('poor');
  });

  it('CLS: 0.1/0.25', () => {
    expect(rate('CLS', 0.1)).toBe('good');
    expect(rate('CLS', 0.11)).toBe('needs-improvement');
    expect(rate('CLS', 0.25)).toBe('needs-improvement');
    expect(rate('CLS', 0.26)).toBe('poor');
  });

  it('INP: 200/500 ms', () => {
    expect(rate('INP', 200)).toBe('good');
    expect(rate('INP', 201)).toBe('needs-improvement');
    expect(rate('INP', 500)).toBe('needs-improvement');
    expect(rate('INP', 501)).toBe('poor');
  });
});

describe('GA4 branch (default)', () => {
  it('pushes web_vitals gtag events with the documented param shape', () => {
    const rum = makeRum({});
    rum.send({
      type: 'metric',
      metric: 'LCP',
      value: 1832.4,
      rating: rate('LCP', 1832.4),
      path: '/pricing',
      ts: 1,
    });
    expect(window.gtag).toHaveBeenCalledWith('event', 'web_vitals', {
      metric_name: 'LCP',
      metric_value: 1832,
      metric_rating: 'good',
      page_path: '/pricing',
    });
  });

  it('keeps CLS fractional in metric_value', () => {
    const rum = makeRum({});
    rum.send({ type: 'metric', metric: 'CLS', value: 0.0523, rating: 'good', path: '/', ts: 1 });
    const params = window.gtag.mock.calls[0][2];
    expect(params.metric_value).toBe(0.052);
  });

  it('KGWF-style track() maps to a named gtag event', () => {
    const rum = makeRum({});
    rum.track('signup_click', { plan: 'pro' });
    expect(window.gtag).toHaveBeenCalledWith(
      'event',
      'signup_click',
      expect.objectContaining({ plan: 'pro' })
    );
  });

  it('queues without throwing when gtag is absent, delivers when it appears', () => {
    delete window.gtag;
    const rum = makeRum({});
    expect(() => rum.track('orphan_event')).not.toThrow();
    expect(rum.queued()).toBe(1);
    window.gtag = vi.fn();
    rum.flushHard();
    expect(window.gtag).toHaveBeenCalledTimes(1);
    expect(rum.queued()).toBe(0);
  });
});

describe('URL endpoint branch', () => {
  it('selects sendBeacon and holds the batch until the hard flush', () => {
    const rum = makeRum({ rumEndpoint: 'https://rum.example.com/collect' });
    rum.send({ type: 'metric', metric: 'INP', value: 144, rating: 'good', path: '/a', ts: 5 });
    expect(window.gtag).not.toHaveBeenCalled();
    expect(navigator.sendBeacon).not.toHaveBeenCalled(); // batched, not eager

    rum.flushHard();
    expect(navigator.sendBeacon).toHaveBeenCalledTimes(1);
    const [url, body] = navigator.sendBeacon.mock.calls[0];
    expect(url).toBe('https://rum.example.com/collect');
    expect(JSON.parse(body)).toEqual({
      type: 'metric',
      metric: 'INP',
      value: 144,
      rating: 'good',
      path: '/a',
      ts: 5,
    });
  });

  it('flushes the batch on pagehide', () => {
    const rum = makeRum({ rumEndpoint: 'https://rum.example.com/collect' });
    rum.track('bye');
    expect(navigator.sendBeacon).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('pagehide'));
    expect(navigator.sendBeacon).toHaveBeenCalledTimes(1);
  });
});

describe('consent hard gate', () => {
  it('sends nothing before grant and flushes everything after', () => {
    const rum = makeRum({ consent: 'required' });
    rum.send({ type: 'metric', metric: 'LCP', value: 900, rating: 'good', path: '/', ts: 1 });
    rum.track('pre_consent_click');
    rum.flushHard();
    expect(window.gtag).not.toHaveBeenCalled();
    expect(rum.queued()).toBe(2);

    window.dispatchEvent(new CustomEvent('kg:consent'));
    expect(window.gtag).toHaveBeenCalledTimes(2);
    expect(rum.queued()).toBe(0);
  });

  it('never sends when consent is never granted', () => {
    const rum = makeRum({ consent: 'required', rumEndpoint: 'https://rum.example.com/c' });
    rum.track('never');
    window.dispatchEvent(new Event('pagehide'));
    expect(navigator.sendBeacon).not.toHaveBeenCalled();
  });
});

describe('[data-kg-track] interaction tracking', () => {
  it('fires kg_interaction with the attribute value as label', () => {
    makeRum({});
    document.body.innerHTML = '<button data-kg-track="cta-hero">Get started</button>';
    document.querySelector('button').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(window.gtag).toHaveBeenCalledWith('event', 'kg_interaction', {
      label: 'cta-hero',
      path: expect.any(String),
    });
  });

  it('falls back to trimmed textContent truncated to 60 chars', () => {
    makeRum({});
    const long = 'word '.repeat(30).trim();
    document.body.innerHTML = `<button data-kg-track="">${long}</button>`;
    document.querySelector('button').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const label = window.gtag.mock.calls[0][2].label;
    expect(label).toBe(long.slice(0, 60));
    expect(label.length).toBe(60);
  });

  it('debounces duplicate rapid clicks on the same element', () => {
    makeRum({});
    document.body.innerHTML = '<button data-kg-track="dup">x</button>';
    const btn = document.querySelector('button');
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(window.gtag).toHaveBeenCalledTimes(1);
  });

  it('is consent-gated like every beacon', () => {
    makeRum({ consent: 'required' });
    document.body.innerHTML = '<button data-kg-track="gated">x</button>';
    document.querySelector('button').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(window.gtag).not.toHaveBeenCalled();
  });
});
