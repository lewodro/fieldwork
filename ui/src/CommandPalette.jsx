import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { toggleTheme, useTheme } from './theme-store.js';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

const ICONS = {
  sun: <><circle cx="12" cy="12" r="3.8" /><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" /></>,
  moon: <path d="M20 15.2A8.5 8.5 0 0 1 8.8 4a8.5 8.5 0 1 0 11.2 11.2Z" />,
  link: <><path d="M10 13.5a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5" /><path d="M14 10.5a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5" /></>,
  save: <><path d="M5 4h11l3 3v13H5z" /><path d="M8 4v5h7V4M8 20v-6h8v6" /></>,
  restore: <><path d="M4 10a8 8 0 1 1 2.3 6.4" /><path d="M4 5v5h5" /></>,
  export: <><path d="M12 3.5v11.5M7.5 10.5 12 15l4.5-4.5M4 20h16" /></>,
  sparkle: <><path d="M12 3.5 13.8 9.2 19.5 11l-5.7 1.8L12 18.5l-1.8-5.7L4.5 11l5.7-1.8z" /><path d="M18.5 3.5v3M17 5h3" /></>,
  focus: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  guide: <><circle cx="12" cy="12" r="8.5" /><path d="M9.8 9.3a2.3 2.3 0 1 1 3.6 1.8c-.9.6-1.4 1-1.4 2" /><circle cx="12" cy="16.8" r=".6" fill="currentColor" stroke="none" /></>,
  undo: <><path d="M9 7 4 12l5 5" /><path d="M4 12h9.5a5.5 5.5 0 0 1 0 11H12" transform="translate(0 -2)" /></>,
  redo: <><path d="m15 7 5 5-5 5" /><path d="M20 12h-9.5a5.5 5.5 0 0 0 0 11H12" transform="translate(0 -2)" /></>,
  image: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><circle cx="8.5" cy="9.5" r="1.5" /><path d="m4 17 5-4.5 3.5 3 2.5-2 5 4" /></>,
  reset: <><path d="M4 10a8 8 0 1 1 2.3 6.4" /><path d="M4 5v5h5" /></>,
  camera: <><path d="M4 8.5h3l1.5-2h7L17 8.5h3v11H4z" /><circle cx="12" cy="13.5" r="3.2" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.6" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.6" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.6" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.6" /></>,
  leaf: <><path d="M12 20v-8" /><path d="M12 12c-4 0-6.5-2.3-6.8-6.2 3.9.1 6.2 2.2 6.8 6.2Z" /><path d="M12 10c.4-3.4 2.4-5.5 6-5.8-.2 3.6-2.3 5.5-6 5.8Z" /></>,
  compass: <><circle cx="12" cy="12" r="8.5" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></>,
  external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M19 14v5H5V5h5" /></>
};

function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ICONS[name] || ICONS.sparkle}
    </svg>
  );
}

const usable = (selector) => {
  const el = document.querySelector(selector);
  return !!el && !el.disabled;
};

const click = (selector) => {
  const el = document.querySelector(selector);
  if (!el || el.disabled) return false;
  el.click();
  return true;
};

const setSelect = (selector, value) => {
  const el = document.querySelector(selector);
  if (!el) return false;
  el.value = value;
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
};

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (error) {}
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (error) {}
  area.remove();
  return ok;
}

function notify(message) {
  const toast = document.getElementById('toast');
  if (toast) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(notify.toastTimer);
    notify.toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
    return;
  }
  const msg = document.getElementById('msg');
  if (msg) {
    msg.textContent = message;
    clearTimeout(notify.msgTimer);
    notify.msgTimer = setTimeout(() => { msg.textContent = ''; }, 2400);
  }
}

const GROVE_TOOLS = [
  ['orbit', 'Orbit', 'V', 'Drag to orbit, scroll to zoom, middle-drag to pan.'],
  ['raise', 'Raise', '1', 'Build hills with gentle, time-based strokes.'],
  ['lower', 'Lower', '2', 'Carve valleys without sudden spikes.'],
  ['smooth', 'Smooth', '3', 'Soften bumps toward an immutable stroke snapshot.'],
  ['flatten', 'Flatten', '4', 'Lock the stroke to the height where it begins.'],
  ['expand', 'Expand Land', '5', 'Paint new beach and land out into the ocean.'],
  ['erode', 'Erode', '6', 'Wear down ridges and gather material downhill.'],
  ['plant', 'Paint Forest', '7', 'Paint a seed mask for pines, birch and broadleaf trees.'],
  ['clear', 'Clear Vegetation', '8', 'Clear trees, grass, flowers and shrubs in the brush.'],
  ['people', 'People', '9', 'Click to place an islander, drag to grow a small group.']
];

const WEATHERS = [['fair', 'Breeze'], ['rain', 'Rain'], ['fog', 'Mist'], ['storm', 'Storm'], ['snow', 'Snow']];
const LIGHTS = [['dawn', 'Dawn'], ['day', 'Day'], ['golden', 'Golden hour'], ['dusk', 'Dusk'], ['night', 'Night']];

function buildCommands(page, theme, reduced) {
  const commands = [];
  const add = (command) => commands.push(command);
  const nav = (id, label, href, icon, hint) => {
    add({
      id, group: 'Go to', label, hint, glyph: <Icon name={icon} />, keywords: 'open visit page navigate',
      run: () => { window.location.href = new URL(href, window.location.href).href; }
    });
  };

  const themeOrigin = { x: Math.max(0, window.innerWidth - 44), y: 34 };
  add({
    id: 'theme',
    group: 'Appearance',
    label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
    hint: 'Animated colour mode',
    glyph: <Icon name={theme === 'dark' ? 'sun' : 'moon'} />,
    keywords: 'theme dark light mode colour color appearance night day bright',
    run: () => toggleTheme(themeOrigin)
  });
  add({
    id: 'copy-page',
    group: 'Appearance',
    label: 'Copy page link',
    hint: 'Copy this page URL to the clipboard',
    glyph: <Icon name="link" />,
    keywords: 'share url clipboard copy link',
    run: async () => {
      const ok = await copyText(window.location.href.split('#')[0]);
      notify(ok ? 'Page link copied' : 'Could not copy page link');
    }
  });

  const studio = page === 'studio' || usable('#scenes');
  if (studio) {
    const core = window.Fieldwork;
    const presets = core && Array.isArray(core.PRESETS) ? core.PRESETS : [];
    presets.forEach((preset, index) => {
      const selector = '[data-scene="' + index + '"]';
      if (!usable(selector)) return;
      let scene = null;
      try { scene = core.presetScene(preset.slug); } catch (error) {}
      const flora = scene && core.FLORA[scene.flora] ? core.FLORA[scene.flora].label : (scene ? scene.flora : '');
      const light = scene && core.LIGHTING[scene.light] ? core.LIGHTING[scene.light].label : (scene ? scene.light : '');
      add({
        id: 'studio-preset-' + index,
        group: 'Studio presets',
        label: preset.name,
        hint: [flora, light, scene ? 'seed ' + scene.seed : ''].filter(Boolean).join(' · '),
        glyph: String(index + 1),
        keywords: ['preset', 'scene', 'field', preset.slug, flora, light].join(' '),
        run: () => click(selector)
      });
    });
    const actions = [
      ['studio-focus', 'Toggle immersive view', 'Focus the field canvas; Escape returns to the editor.', 'focus', 'immersive focus canvas fullscreen', '#focus'],
      ['studio-surprise', 'Surprise me', 'Random preset and seed', 'sparkle', 'random shuffle preset seed', '#surprise'],
      ['studio-save', 'Save scene', 'Store the current field in this browser', 'save', 'save store browser', '#save'],
      ['studio-restore', 'Restore saved scene', 'Load the last scene saved in this browser', 'restore', 'restore load last saved', '#restore'],
      ['studio-export', 'Export & downloads', 'PNG, WebM, HTML, GLB, glTF, OBJ, PLY, R16 and JSON', 'export', 'download png webm html glb gltf obj ply r16 json export', '#export'],
      ['studio-share', 'Copy scene share link', 'Copy a link that reopens this exact scene', 'link', 'share link copy url scene', '#share'],
      ['studio-guide', 'Open the Fieldwork guide', 'Fieldwork in 30 seconds, plus CLI examples', 'guide', 'help guide docs tutorial how', '#guide']
    ];
    actions.forEach(([id, label, hint, icon, keywords, selector]) => {
      if (usable(selector)) add({ id, group: 'Studio actions', label, hint, glyph: <Icon name={icon} />, keywords, run: () => click(selector) });
    });
    add({ id: 'studio-grove', group: 'Go to', label: 'Open Grove', hint: 'Paint a 3D island', glyph: <Icon name="leaf" />, keywords: 'island terrain editor navigate', run: () => { window.location.href = 'grove.html'; } });
    add({ id: 'studio-gallery', group: 'Go to', label: 'Open Gallery', hint: 'Moments, island templates and ten studio scenes', glyph: <Icon name="grid" />, keywords: 'moments templates worlds gallery navigate', run: () => { window.location.href = 'gallery.html'; } });
    nav('studio-github', 'Fieldwork on GitHub', 'https://github.com/lewodro/fieldwork', 'external', 'github.com/lewodro/fieldwork');
  }

  if (page === 'grove' || usable('#tools [data-tool="orbit"]')) {
    GROVE_TOOLS.forEach(([tool, label, key, hint]) => {
      const selector = '#tools [data-tool="' + tool + '"]';
      if (!usable(selector)) return;
      add({
        id: 'grove-tool-' + tool,
        group: 'Grove tools',
        label,
        hint: 'Tool · ' + hint,
        glyph: key,
        keywords: 'tool terrain sculpt brush ' + tool,
        run: () => click(selector)
      });
    });
    WEATHERS.forEach(([value, label]) => {
      if (!document.getElementById('sky')) return;
      add({
        id: 'grove-weather-' + value,
        group: 'Weather',
        label: 'Forecast · ' + label,
        hint: 'Change the sky, wind and weather',
        glyph: label.charAt(0),
        keywords: 'weather sky forecast rain mist snow storm breeze ' + value,
        run: () => setSelect('#sky', value)
      });
    });
    LIGHTS.forEach(([value, label]) => {
      if (!document.getElementById('daylight')) return;
      add({
        id: 'grove-light-' + value,
        group: 'Light',
        label: 'Light · ' + label,
        hint: 'Change the time of day',
        glyph: label.charAt(0),
        keywords: 'light daylight time of day golden hour dusk dawn night sun sky stars ' + value,
        run: () => setSelect('#daylight', value)
      });
    });
    const camera = [
      ['grove-left', 'Rotate camera left', 'left', 'clockwise counter-clockwise turn view'],
      ['grove-right', 'Rotate camera right', 'right', 'clockwise counter-clockwise turn view'],
      ['grove-near', 'Zoom in', 'near', 'camera closer distance'],
      ['grove-far', 'Zoom out', 'far', 'camera farther distance'],
      ['grove-recenter', 'Recenter camera', 'recenter', 'camera reset home']
    ];
    camera.forEach(([id, label, elementId, keywords]) => {
      if (!usable('#' + elementId)) return;
      add({ id, group: 'Camera', label, hint: 'Move the island view', glyph: <Icon name="camera" />, keywords, run: () => click('#' + elementId) });
    });
    const pauseLabel = document.querySelector('#pause') && document.querySelector('#pause').textContent.trim() === 'Pause' ? 'Pause preview' : 'Play preview';
    const preview = [
      ['grove-cinematic', 'Cinematic preview', 'Hide the chrome and enter fullscreen', 'focus', 'cinematic fullscreen movie hide chrome', '#cinematic'],
      ['grove-inspector', 'Toggle inspector', 'Show or collapse the world inspector', 'compass', 'inspector panel sidebar collapse expand', '#inspectorToggle'],
      ['grove-pause', pauseLabel, 'Pause or play wind, weather and islanders', pauseLabel === 'Pause preview' ? 'pause' : 'sparkle', 'pause play wind weather time', '#pause']
    ];
    preview.forEach(([id, label, hint, icon, keywords, selector]) => {
      if (usable(selector)) add({ id, group: 'Preview', label, hint, glyph: <Icon name={icon} />, keywords, run: () => click(selector) });
    });
    const project = [
      ['grove-undo', 'Undo', 'Revert the last stroke', 'undo', 'undo back history', '#undo'],
      ['grove-redo', 'Redo', 'Repeat the last undone stroke', 'redo', 'redo forward history', '#redo'],
      ['grove-share', 'Copy share link', 'Copy seed, weather, light, brush and islander settings', 'link', 'share link url copy', '#share'],
      ['grove-view', 'Copy view link', 'Copy a link with the current camera, walk pose, stroll and cinematic state', 'link', 'share view link camera walk pose stroll cinematic copy url', '#shareView'],
      ['grove-save', 'Save Grove project', 'Download the grove-1 JSON project', 'save', 'download json save project', '#save'],
      ['grove-open', 'Open Grove project', 'Load a Grove JSON file from disk', 'restore', 'open load import json file', '#open'],
      ['grove-reset', 'Reset landscape', 'Regrow the current seed from scratch', 'reset', 'reset regrow seed new', '#reset']
    ];
    project.forEach(([id, label, hint, icon, keywords, selector]) => {
      if (usable(selector)) add({ id, group: 'Project', label, hint, glyph: <Icon name={icon} />, keywords, run: () => click(selector) });
    });
    const exports = [
      ['grove-glb', 'Download GLB', 'Complete static scene with islanders', 'export', 'export download glb gltf model', '#glb'],
      ['grove-obj', 'Download static OBJ', 'Terrain, water and major vegetation', 'export', 'export download obj model', '#obj'],
      ['grove-r16', 'Download terrain R16', '513 × 513 16-bit heightmap', 'image', 'export heightmap r16 terrain', '#r16'],
      ['grove-csv', 'Download pines CSV', 'Exact grid roots for every pine', 'export', 'export csv pines data', '#csv'],
      ['grove-postcard', 'Capture postcard PNG', 'Clean 1800 × 1200 image of the view', 'image', 'postcard png screenshot image capture', '#postcard'],
      ['grove-clip', 'Record WebM clip', 'Clean 2–12 s clip of the living island', 'camera', 'record webm video clip capture export', '#clip']
    ];
    exports.forEach(([id, label, hint, icon, keywords, selector]) => {
      if (usable(selector)) add({ id, group: 'Export', label, hint, glyph: <Icon name={icon} />, keywords, run: () => click(selector) });
    });
    add({ id: 'grove-studio', group: 'Go to', label: 'Open Studio', hint: 'Paint moving 3D fields and export them', glyph: <Icon name="leaf" />, keywords: 'studio fields presets navigate', run: () => { window.location.href = 'index.html'; } });
    add({ id: 'grove-gallery', group: 'Go to', label: 'Open Gallery', hint: 'Moments, island templates and ten studio scenes', glyph: <Icon name="grid" />, keywords: 'moments templates worlds gallery navigate', run: () => { window.location.href = 'gallery.html'; } });
    nav('grove-github', 'Fieldwork on GitHub', 'https://github.com/lewodro/fieldwork', 'external', 'github.com/lewodro/fieldwork');
  }

  if (page === 'gallery') {
    const show = (filter, label, hint, icon, keywords) => {
      add({
        id: 'gallery-' + filter,
        group: 'Gallery',
        label,
        hint,
        glyph: <Icon name={icon} />,
        keywords,
        run: () => {
          window.dispatchEvent(new CustomEvent('fieldwork:gallery-filter', { detail: { filter } }));
          const app = document.getElementById('gallery-app');
          if (app) app.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
        }
      });
    };
    show('all', 'Show all worlds', 'Grove moments, Grove islands and Studio scenes together', 'grid', 'filter all worlds cards');
    show('moments', 'Show Moments', 'Curated Grove scenes in golden-hour, dusk, dawn and night light', 'sparkle', 'filter moments showcase gallery golden hour night dusk dawn light');
    show('grove', 'Show Grove islands', 'Only the Grove island starting points', 'leaf', 'filter grove islands');
    show('studio', 'Show Studio scenes', 'Only the ten Studio field presets', 'sparkle', 'filter studio scenes presets');
    add({
      id: 'gallery-search',
      group: 'Gallery',
      label: 'Search worlds',
      hint: 'Jump to the gallery search box',
      glyph: <Icon name="search" />,
      keywords: 'find filter search type query',
      run: () => {
        const app = document.getElementById('gallery-app');
        if (app) app.scrollIntoView({ behavior: reduced ? 'auto' : 'instant', block: 'start' });
        window.dispatchEvent(new CustomEvent('fieldwork:gallery-filter', { detail: { focusSearch: true } }));
      }
    });
    add({ id: 'gallery-studio', group: 'Go to', label: 'Open Studio', hint: 'Paint moving 3D fields and export them', glyph: <Icon name="leaf" />, keywords: 'studio fields presets navigate', run: () => { window.location.href = 'index.html'; } });
    add({ id: 'gallery-grove', group: 'Go to', label: 'Open Grove', hint: 'Paint a 3D island in any light', glyph: <Icon name="compass" />, keywords: 'island terrain editor navigate', run: () => { window.location.href = 'grove.html'; } });
    nav('gallery-github', 'Fieldwork on GitHub', 'https://github.com/lewodro/fieldwork', 'external', 'github.com/lewodro/fieldwork');
  }

  return commands;
}

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const openRef = useRef(false);
  const restoreRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const theme = useTheme();
  const reduced = useReducedMotion();
  const page = document.body.dataset.fwPage || '';

  const openPalette = useCallback(() => {
    if (openRef.current) return;
    openRef.current = true;
    restoreRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery('');
    setActive(0);
    setOpen(true);
  }, []);

  const closePalette = useCallback(() => {
    if (!openRef.current) return;
    openRef.current = false;
    setOpen(false);
  }, []);

  useEffect(() => {
    const triggers = [...document.querySelectorAll('[data-fw-command-open]')];
    const onClick = (event) => {
      event.preventDefault();
      openPalette();
    };
    triggers.forEach((trigger) => trigger.addEventListener('click', onClick));
    const onKeyDown = (event) => {
      const mod = event.metaKey || event.ctrlKey;
      if (mod && !event.altKey && (event.key === 'k' || event.key === 'K')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.repeat) return;
        if (openRef.current) closePalette();
        else openPalette();
        return;
      }
      if (openRef.current && event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        closePalette();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      triggers.forEach((trigger) => trigger.removeEventListener('click', onClick));
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [openPalette, closePalette]);

  useEffect(() => {
    if (!open) return undefined;
    const previousBody = document.body.style.overflow;
    const previousHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => inputRef.current && inputRef.current.focus());
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousBody;
      document.documentElement.style.overflow = previousHtml;
    };
  }, [open]);

  useEffect(() => {
    if (open) return undefined;
    const target = restoreRef.current;
    if (!target || !document.contains(target)) return undefined;
    const timer = setTimeout(() => {
      try { target.focus({ preventScroll: true }); } catch (error) {}
    }, 200);
    return () => clearTimeout(timer);
  }, [open]);

  const commands = useMemo(() => buildCommands(page, theme, !!reduced), [page, theme, reduced, open]);

  const results = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return commands;
    return commands.filter((command) => {
      const haystack = [command.label, command.hint, command.group, command.keywords].filter(Boolean).join(' ').toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }, [commands, query]);

  useEffect(() => {
    if (active >= results.length) setActive(0);
  }, [active, results.length]);

  useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    if (!list) return;
    const item = list.querySelector('[data-index="' + active + '"]');
    if (item && item.scrollIntoView) item.scrollIntoView({ block: 'nearest' });
  }, [active, open, query]);

  const runCommand = (command) => {
    if (!command) return;
    closePalette();
    try { command.run(); } catch (error) { console.warn('Command failed', error); }
  };

  const onPanelKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      if (!results.length) return;
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => (current + delta + results.length) % results.length);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      runCommand(results[active]);
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fw-cmd-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.16 }}
          onMouseDown={(event) => { if (event.target === event.currentTarget) closePalette(); }}
        >
          <motion.div
            className="fw-cmd"
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            initial={reduced ? false : { opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.98 }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 430, damping: 34, mass: 0.82 }}
            onKeyDown={onPanelKeyDown}
          >
            <div className="fw-cmd-search">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls="fw-cmd-list"
                aria-autocomplete="list"
                aria-activedescendant={results[active] ? 'fw-cmd-option-' + active : undefined}
                aria-label="Search commands"
                placeholder="Search commands, presets, tools…"
                autoComplete="off"
                autoCorrect="off"
                spellCheck="false"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setActive(0); }}
              />
              <kbd className="fw-cmd-kbd">esc</kbd>
            </div>
            <LayoutGroup id="fw-cmd-list-group">
              <div className="fw-cmd-list" id="fw-cmd-list" role="listbox" aria-label="Commands" ref={listRef}>
                {results.length === 0 ? (
                  <div className="fw-cmd-empty">
                    <strong>No commands match “{query}”.</strong>
                    <span>Try “theme”, “export”, “forest” or a scene name.</span>
                  </div>
                ) : results.map((command, index) => {
                  const previous = results[index - 1];
                  const isActive = index === active;
                  return (
                    <div key={command.id}>
                      {(!previous || previous.group !== command.group) && <div className="fw-cmd-group">{command.group}</div>}
                      <button
                        type="button"
                        id={'fw-cmd-option-' + index}
                        role="option"
                        aria-selected={isActive}
                        data-index={index}
                        data-command={command.id}
                        className={'fw-cmd-item' + (isActive ? ' is-active' : '')}
                        onClick={() => runCommand(command)}
                        onMouseMove={() => { if (active !== index) setActive(index); }}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="fw-cmd-active"
                            className="fw-cmd-active"
                            aria-hidden="true"
                            initial={false}
                            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 540, damping: 38, mass: 0.6 }}
                          />
                        )}
                        <span className="fw-cmd-glyph" aria-hidden="true">{command.glyph}</span>
                        <span className="fw-cmd-text">
                          <span className="fw-cmd-label">{command.label}</span>
                          {command.hint && <span className="fw-cmd-hint">{command.hint}</span>}
                        </span>
                        <span className="fw-cmd-enter" aria-hidden="true">↵</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </LayoutGroup>
            <div className="fw-cmd-foot">
              <span><kbd className="fw-cmd-kbd">↑</kbd><kbd className="fw-cmd-kbd">↓</kbd> navigate</span>
              <span><kbd className="fw-cmd-kbd">↵</kbd> run</span>
              <span><kbd className="fw-cmd-kbd">esc</kbd> close</span>
              <span className="fw-cmd-count">{results.length} of {commands.length}</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export const commandPaletteShortcut = IS_MAC ? '⌘K' : 'Ctrl K';
