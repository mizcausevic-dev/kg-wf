// Real Core Web Vitals only. web-vitals (MIT) is vendored into the bundle by
// esbuild: no runtime CDN fetch, dist keeps zero external runtime deps.
import { onCLS, onINP, onLCP } from 'web-vitals';

// Standard thresholds: LCP 2500/4000 ms, CLS 0.1/0.25, INP 200/500 ms.
const THRESHOLDS = { LCP: [2500, 4000], CLS: [0.1, 0.25], INP: [200, 500] };

export function rate(metric, value) {
  const t = THRESHOLDS[metric];
  if (!t) return 'good';
  return value <= t[0] ? 'good' : value <= t[1] ? 'needs-improvement' : 'poor';
}

// GA4 wants numeric params; CLS stays fractional, ms metrics round.
function ga4Value(metric, value) {
  return metric === 'CLS' ? Math.round(value * 1000) / 1000 : Math.round(value);
}

export function createRum(ctx) {
  const endpoint = ctx.config.rumEndpoint || 'ga4';
  const useGa4 = endpoint === 'ga4';
  const queue = [];
  const ac = new AbortController();
  const { signal } = ac;
  let gtagWarned = false;

  function deliverGa4(p) {
    const g = window.gtag;
    if (p.type === 'metric') {
      g('event', 'web_vitals', {
        metric_name: p.metric,
        metric_value: ga4Value(p.metric, p.value),
        metric_rating: p.rating,
        page_path: p.path,
      });
    } else if (p.type === 'interaction') {
      g('event', 'kg_interaction', { label: p.label, path: p.path });
    } else {
      g('event', p.name, { ...p.props, page_path: p.path });
    }
  }

  // GA4 drains as soon as consent + gtag allow. The URL path holds its batch
  // for the page-hide flush (hard=true), the reliable point to beacon from.
  function flush(hard) {
    if (!ctx.consent.ok()) return; // hard gate: nothing sends before grant
    if (useGa4) {
      if (typeof window.gtag !== 'function') {
        if (!gtagWarned) {
          gtagWarned = true;
          ctx.log('rum', 'gtag/dataLayer not found; events queue until it appears');
        }
        return;
      }
      while (queue.length) deliverGa4(queue.shift());
      return;
    }
    if (!hard) return;
    while (queue.length) {
      const p = queue.shift();
      try {
        navigator.sendBeacon(endpoint, JSON.stringify(p));
      } catch {
        ctx.log('rum', 'sendBeacon failed');
      }
    }
  }

  function send(payload) {
    queue.push(payload);
    ctx.bus.emit('rum-event', payload);
    flush(false);
  }

  function onMetric(m) {
    send({
      type: 'metric',
      metric: m.name,
      value: m.value,
      rating: rate(m.name, m.value),
      path: location.pathname,
      ts: Date.now(),
      conn: navigator.connection && navigator.connection.effectiveType,
    });
  }

  function collectVitals() {
    try {
      const opts = ctx.config.rumReportAll === true ? { reportAllChanges: true } : undefined;
      onLCP(onMetric, opts);
      onCLS(onMetric, opts);
      onINP(onMetric, opts);
    } catch {
      ctx.log('rum', 'PerformanceObserver unavailable; no field metrics here');
    }
  }

  function track(name, props = {}) {
    send({ type: 'event', name, props, path: location.pathname, ts: Date.now() });
  }

  // Auto-track clicks on [data-kg-track]: attribute value is the label, else
  // trimmed text truncated to 60 chars. 300ms debounce per element.
  const lastClick = new WeakMap();
  document.addEventListener(
    'click',
    (e) => {
      const root = e.target && e.target.closest ? e.target : null;
      const el = root && root.closest('[data-kg-track]');
      if (!el) return;
      const now = performance.now();
      const prev = lastClick.get(el);
      if (prev !== undefined && now - prev < 300) return;
      lastClick.set(el, now);
      let label = (el.getAttribute('data-kg-track') || '').trim();
      if (!label) label = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      send({ type: 'interaction', label, path: location.pathname, ts: Date.now() });
    },
    { signal }
  );

  ctx.consent.onGrant(() => flush(false));
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState === 'hidden') flush(true);
    },
    { signal }
  );
  window.addEventListener('pagehide', () => flush(true), { signal });

  return {
    send,
    track,
    collectVitals,
    flushHard: () => flush(true),
    queued: () => queue.length,
    destroy: () => ac.abort(),
  };
}

let started = false;

export default {
  name: 'rum',
  init(ctx) {
    if (started) return; // idempotent: one collector per page
    started = true;
    const rum = createRum(ctx);
    rum.collectVitals();
    if (window.KGWF) window.KGWF.track = rum.track;
  },
};
