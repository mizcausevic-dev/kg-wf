import { VERSION } from './version.js';

// Storage access must never throw: Safari Private mode and blocked third-party
// storage raise on getItem/setItem, so every call is wrapped.
function makeStore(getBackend, prefix) {
  return {
    get(k) {
      try {
        return getBackend().getItem(prefix + k);
      } catch {
        return null;
      }
    },
    set(k, v) {
      try {
        getBackend().setItem(prefix + k, v);
      } catch {
        /* storage unavailable: functional no-op */
      }
    },
    del(k) {
      try {
        getBackend().removeItem(prefix + k);
      } catch {
        /* storage unavailable: functional no-op */
      }
    },
  };
}

export function createCtx(config) {
  let consentGranted = false;
  window.addEventListener('kg:consent', () => {
    consentGranted = true;
  });

  const consent = {
    ok() {
      return config.consent !== 'required' || window.KGWF_CONSENT === true || consentGranted;
    },
    onGrant(fn) {
      if (consent.ok()) {
        fn();
        return;
      }
      const handler = () => {
        window.removeEventListener('kg:consent', handler);
        fn();
      };
      window.addEventListener('kg:consent', handler);
    },
  };

  const storage = makeStore(() => window.localStorage, 'kg-');
  const sess = makeStore(() => window.sessionStorage, 'kg-');

  return {
    version: VERSION,
    config,
    ready(fn) {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => fn(), { once: true });
      } else {
        fn();
      }
    },
    qs: (sel, root = document) => root.querySelector(sel),
    qsa: (sel, root = document) => Array.from(root.querySelectorAll(sel)),
    bus: {
      on(evt, fn) {
        window.addEventListener('kg:' + evt, fn);
        return () => window.removeEventListener('kg:' + evt, fn);
      },
      emit(evt, detail) {
        window.dispatchEvent(new CustomEvent('kg:' + evt, { detail }));
      },
    },
    storage,
    session: { get: sess.get, set: sess.set },
    json: {
      safe(str, fallback = null) {
        try {
          return JSON.parse(str);
        } catch {
          return fallback;
        }
      },
    },
    consent,
    log(scope, ...args) {
      if (config.debug) console.log('[kg-wf:' + scope + ']', ...args);
    },
  };
}
