// Behavioral triggers fire actions on elements the site owner already built.
// No imported popup UI: actions only toggle classes, visibility, or events.

const INPUT_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart'];

export function applyAction(trigger, ctx) {
  const action = trigger.getAttribute('data-kg-action') || 'show';
  if (action.startsWith('emit:')) {
    ctx.bus.emit(action.slice(5));
    return;
  }
  const sel = trigger.getAttribute('data-kg-target');
  const target = sel ? ctx.qs(sel) : trigger;
  if (!target) return;
  if (action === 'show') {
    target.classList.remove('kg-hidden');
    if (target.style.display === 'none') target.style.display = '';
  } else if (action === 'hide') {
    target.style.display = 'none';
  } else if (action.startsWith('addclass:')) {
    target.classList.add(action.slice('addclass:'.length));
  } else if (action.startsWith('removeclass:')) {
    target.classList.remove(action.slice('removeclass:'.length));
  } else {
    ctx.log('triggers', 'unknown action "' + action + '"');
  }
}

// fire() returns true when the trigger is spent and should disarm.
function armScroll(pct, fire) {
  const handler = () => {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    if (max <= 0) return;
    const p = ((window.scrollY || doc.scrollTop) / max) * 100;
    if (p >= pct && fire()) window.removeEventListener('scroll', handler);
  };
  window.addEventListener('scroll', handler, { passive: true });
}

function armIdle(ms, fire) {
  let timer;
  const reset = () => {
    clearTimeout(timer);
    timer = setTimeout(done, ms);
  };
  const cleanup = () => {
    clearTimeout(timer); // never leave a live idle timer behind after firing
    INPUT_EVENTS.forEach((e) => window.removeEventListener(e, reset));
  };
  const done = () => {
    if (fire()) cleanup();
    else reset();
  };
  INPUT_EVENTS.forEach((e) => window.addEventListener(e, reset, { passive: true }));
  reset();
}

function armRage(fire) {
  let clicks = [];
  const handler = (e) => {
    const now = performance.now();
    clicks = clicks.filter(
      (c) => now - c.t <= 800 && Math.hypot(c.x - e.clientX, c.y - e.clientY) <= 40
    );
    clicks.push({ t: now, x: e.clientX, y: e.clientY });
    if (clicks.length >= 3) {
      clicks = []; // a normal double-click never reaches three
      if (fire()) document.removeEventListener('click', handler);
    }
  };
  document.addEventListener('click', handler);
}

function armExit(fire) {
  let seenDeep = false;
  let lastY = window.scrollY;
  let lastT = 0;
  const done = () => {
    if (fire()) cleanup();
  };
  // Desktop: a pointer that was deep in the page crossing the top edge.
  // The seenDeep guard keeps initial load and in-page moves from firing.
  const onMove = (e) => {
    if (e.clientY > 30) {
      seenDeep = true;
      return;
    }
    if (seenDeep && e.clientY <= 2) done();
  };
  const onOut = (e) => {
    if (seenDeep && !e.relatedTarget && e.clientY <= 0) done();
  };
  // Mobile fallback: a fast upward flick toward the URL bar.
  const onScroll = () => {
    const now = performance.now();
    const y = window.scrollY;
    if (now - lastT < 150 && lastY - y > 300) done();
    lastY = y;
    lastT = now;
  };
  // Mobile fallback: back-button attempt.
  const onPop = () => done();
  const cleanup = () => {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseout', onOut);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('popstate', onPop);
  };
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseout', onOut);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('popstate', onPop);
}

function armTrigger(el, index, ctx) {
  const spec = el.getAttribute('data-kg-trigger') || '';
  const once = el.getAttribute('data-kg-once') !== 'false';
  const key = 'trig-' + (el.getAttribute('data-kg-target') || el.id || 'i' + index);
  if (once && ctx.session.get(key) === '1') return; // already seen this session

  let spent = false;
  const fire = () => {
    if (spent) return true;
    applyAction(el, ctx);
    if (once) {
      spent = true;
      // Consent gates only the persisted seen flag; the action itself is UI.
      if (ctx.consent.ok()) ctx.session.set(key, '1');
    }
    return once;
  };

  if (spec === 'exit-intent') armExit(fire);
  else if (spec.startsWith('scroll:')) armScroll(parseFloat(spec.slice(7)), fire);
  else if (spec.startsWith('idle:')) armIdle(parseInt(spec.slice(5), 10), fire);
  else if (spec === 'rage-click') armRage(fire);
  else ctx.log('triggers', 'unknown trigger "' + spec + '"');
}

let armed = false;

export default {
  name: 'triggers',
  init(ctx) {
    if (armed) return; // idempotent: listeners bind once
    armed = true;
    ctx.qsa('[data-kg-trigger]').forEach((el, i) => armTrigger(el, i, ctx));
  },
};
