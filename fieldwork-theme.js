/*
 * Fieldwork theme boot + animated range fill.
 *
 * Tiny classic script loaded in <head> so the saved light/dark choice is on
 * <html data-theme> before first paint. The React theme slider in
 * fieldwork-ui.js drives this through window.FieldworkTheme.
 */
(function () {
  var KEY = 'fieldwork.theme';
  var DARK_COLOR = '#0b1412';
  var root = document.documentElement;
  var meta = document.querySelector('meta[name="theme-color"]');
  var lightColor = (meta && meta.getAttribute('content')) || '#f4f6f2';
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var stored = null;
  try { stored = localStorage.getItem(KEY); } catch (error) {}
  if (stored !== 'dark' && stored !== 'light') stored = null;

  var urlTheme = null;
  try {
    var query = new URLSearchParams(location.search).get('theme');
    if (query === 'dark' || query === 'light') urlTheme = query;
  } catch (error) {}

  var initial = urlTheme || stored || (media && media.matches ? 'dark' : 'light');

  function current() {
    return root.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function updateMeta(theme) {
    if (meta) meta.setAttribute('content', theme === 'dark' ? DARK_COLOR : lightColor);
  }

  function apply(theme) {
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    updateMeta(theme);
    return theme;
  }

  apply(initial);

  function prefersReduced() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function announce(theme, previous) {
    window.dispatchEvent(new CustomEvent('fieldwork:theme', {
      detail: { theme: theme, previous: previous }
    }));
  }

  function set(theme, options) {
    options = options || {};
    theme = theme === 'dark' ? 'dark' : 'light';
    var previous = current();
    if (theme === previous) return theme;
    if (options.persist !== false) {
      try { localStorage.setItem(KEY, theme); } catch (error) {}
    }
    var commit = function () {
      apply(theme);
      announce(theme, previous);
    };
    var origin = options.origin;
    var reduced = prefersReduced();

    // Circular reveal from the toggle where the View Transitions API exists.
    if (!reduced && origin && typeof document.startViewTransition === 'function') {
      try {
        var transition = document.startViewTransition(commit);
        transition.ready.then(function () {
          var x = origin.x;
          var y = origin.y;
          var radius = Math.hypot(
            Math.max(x, window.innerWidth - x),
            Math.max(y, window.innerHeight - y)
          );
          root.animate(
            { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'] },
            { duration: 620, easing: 'cubic-bezier(.22,.8,.24,1)', pseudoElement: '::view-transition-new(root)' }
          );
        }).catch(function () {});
        return theme;
      } catch (error) {}
    }

    if (!reduced) {
      root.classList.add('theme-anim');
      commit();
      clearTimeout(set.timer);
      set.timer = setTimeout(function () { root.classList.remove('theme-anim'); }, 580);
    } else {
      commit();
    }
    return theme;
  }

  function toggle(origin) {
    return set(current() === 'dark' ? 'light' : 'dark', { origin: origin });
  }

  // Keep following the OS while the visitor has not chosen explicitly.
  if (media && media.addEventListener) {
    media.addEventListener('change', function (event) {
      var saved = null;
      try { saved = localStorage.getItem(KEY); } catch (error) {}
      if (saved) return;
      var theme = event.matches ? 'dark' : 'light';
      var previous = current();
      if (theme === previous) return;
      apply(theme);
      announce(theme, previous);
    });
  }

  // Range inputs get a --fill percentage so the shared CSS can paint a live track.
  function syncRange(input) {
    if (!input || input.type !== 'range') return;
    var min = Number(input.min || 0);
    var max = Number(input.max || 100);
    var value = Number(input.value);
    if (!isFinite(value)) value = min;
    var pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
    input.style.setProperty('--fill', Math.max(0, Math.min(100, pct)).toFixed(2) + '%');
  }

  function syncRanges(scope) {
    var list = (scope || document).querySelectorAll('input[type=range]');
    for (var i = 0; i < list.length; i++) syncRange(list[i]);
  }

  document.addEventListener('input', function (event) {
    var target = event.target;
    if (target && target.type === 'range') syncRange(target);
  }, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { syncRanges(); });
  } else {
    syncRanges();
  }

  window.FieldworkTheme = {
    key: KEY,
    get: current,
    set: set,
    toggle: toggle,
    syncRange: syncRange,
    syncRanges: syncRanges
  };
})();
