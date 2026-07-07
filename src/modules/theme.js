// Theme prefs are functional, not tracking: they persist regardless of the
// consent gate. ctx.storage already guards Private-mode storage throws.
let bound = false;

export default {
  name: 'theme',
  init(ctx) {
    const root = document.documentElement;

    const current = () => ({
      theme: root.getAttribute('data-theme'),
      mode: root.getAttribute('data-mode'),
    });

    const setTheme = (theme) => {
      if (!theme) return;
      root.setAttribute('data-theme', theme);
      ctx.storage.set('theme', theme);
      ctx.bus.emit('theme-change', current());
    };

    const setMode = (mode) => {
      if (mode !== 'light' && mode !== 'dark') return;
      root.setAttribute('data-mode', mode);
      ctx.storage.set('mode', mode);
      ctx.bus.emit('theme-change', current());
    };

    // The inline head boot normally settles these pre-paint. If it is missing,
    // settle late here (may flash, but the switcher still works).
    if (!root.getAttribute('data-mode')) {
      const prefers =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
      root.setAttribute('data-mode', ctx.storage.get('mode') || prefers);
    }
    if (!root.getAttribute('data-theme')) {
      root.setAttribute('data-theme', ctx.storage.get('theme') || 'bento');
    }

    if (!bound) {
      bound = true;
      document.addEventListener('click', (e) => {
        const target = e.target && e.target.closest ? e.target : null;
        if (!target) return;
        if (target.closest('[data-kg-theme-toggle]')) {
          setMode(root.getAttribute('data-mode') === 'dark' ? 'light' : 'dark');
          return;
        }
        const setter = target.closest('[data-kg-theme-set]');
        if (setter) setTheme(setter.getAttribute('data-kg-theme-set'));
      });
    }

    if (window.KGWF) {
      window.KGWF.setTheme = setTheme;
      window.KGWF.setMode = setMode;
    }
  },
};
