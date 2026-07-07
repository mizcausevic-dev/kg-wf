// kg-theme-boot: paste INLINE in <head> before any stylesheet paint depends on
// theme tokens. Must stay synchronous; the deferred bundle is too late to
// prevent the flash. Reads kg-theme / kg-mode written by the theme module and
// falls back to prefers-color-scheme on first visit.
(function () {
  try {
    var d = document.documentElement;
    var t = localStorage.getItem('kg-theme') || 'bento';
    var m = localStorage.getItem('kg-mode');
    if (!m) {
      m =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    }
    d.setAttribute('data-theme', t);
    d.setAttribute('data-mode', m);
  } catch (e) {
    /* storage blocked: CSS defaults apply */
  }
})();
