import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';

const MOMENTS = [
  {
    id: 'cherry-golden', name: 'Cherry Grove at golden hour', img: 'docs/grove/moment-cherry-golden.jpg', badge: 'Golden hour · Cherry Grove',
    desc: 'Low amber light warms the cherry grove as pink canopies glow over the quiet pond and petals drift through the air.',
    tags: ['Cherry Grove', 'Golden hour', 'Seed 42', 'Cinematic'],
    query: '?seed=42&weather=fair&biome=cherry&people=12&light=golden&pitch=0.27&dist=27&yaw=0.6&cinematic=1'
  },
  {
    id: 'void-night', name: 'Void-Ink after dark', img: 'docs/grove/moment-void-night.jpg', badge: 'Night · Void-Ink',
    desc: 'A moonlit ink-black island where only the cyan grass and drifting motes glow beneath a sky full of stars.',
    tags: ['Void-Ink', 'Night', 'Stars', 'Seed 42'],
    query: '?seed=42&weather=fair&biome=void&people=10&light=night&pitch=0.3&dist=28&yaw=0.9&cinematic=1'
  },
  {
    id: 'sunstone-dusk', name: 'Sunstone dusk', img: 'docs/grove/moment-sunstone-dusk.jpg', badge: 'Dusk · Sunstone',
    desc: 'Copper hills catch the last embers of sunset while the sea turns deep teal below a rose-violet sky.',
    tags: ['Sunstone', 'Dusk', 'Embers', 'Seed 42'],
    query: '?seed=42&weather=fair&biome=sunstone&people=10&light=dusk&pitch=0.28&dist=27&yaw=0.5&cinematic=1'
  },
  {
    id: 'glacier-dawn', name: 'Glacier-Glass dawn', img: 'docs/grove/moment-glacier-dawn.jpg', badge: 'Dawn · Glacier-Glass',
    desc: 'Pale periwinkle pines wake under a rose-gold horizon as the first cool light reaches the snow.',
    tags: ['Glacier-Glass', 'Dawn', 'First light', 'Seed 42'],
    query: '?seed=42&weather=fair&biome=glacier&people=8&light=dawn&pitch=0.3&dist=29&yaw=0.7&cinematic=1'
  }
].map((moment) => ({
  id: 'moment-' + moment.id,
  kind: 'moment',
  name: moment.name,
  badge: moment.badge,
  desc: moment.desc,
  tags: moment.tags,
  img: moment.img,
  alt: moment.name + ' in Grove',
  href: 'grove.html' + moment.query,
  cta: 'Open moment',
  search: [moment.name, moment.desc, moment.badge, moment.tags.join(' '), 'grove moment curated showcase time of day light'].join(' ')
}));

const GROVE = [
  {
    id: 'pine-coast', name: 'Pine coast', img: 'docs/grove/template-pine-coast.jpg', badge: 'Fair · 25 pines',
    desc: 'The classic opening island. Sandy beaches, a quiet pond and wind over the pines.',
    tags: ['Seed 42', 'Breeze', '249°'],
    query: '?seed=42&weather=fair&bearing=249&radius=2.2&strength=15&hardness=25&slope=1.2&falloff=smooth'
  },
  {
    id: 'rain-ridge', name: 'Rain on the ridge', img: 'docs/grove/template-rain-ridge.jpg', badge: 'Rain · 8 islanders',
    desc: 'A moist island with rain rings on the water and a small group of islanders already exploring.',
    tags: ['Seed 7', 'Rain', '8 people', '120°'],
    query: '?seed=7&weather=rain&bearing=120&radius=2.2&strength=15&hardness=25&slope=1.2&falloff=smooth&people=8'
  },
  {
    id: 'storm-watch', name: 'Storm watch', img: 'docs/grove/template-storm-watch.jpg', badge: 'Storm · wide brush',
    desc: 'Bigger brush, steeper light and a moody sky for building dramatic coastlines and cliffs.',
    tags: ['Seed 100', 'Storm', '6 people', '2.8 m brush'],
    query: '?seed=100&weather=storm&bearing=300&radius=2.8&strength=20&hardness=40&slope=1.2&falloff=smooth&people=6'
  },
  {
    id: 'snowfall-hollow', name: 'Snowfall hollow', img: 'docs/grove/template-snowfall-hollow.jpg', badge: 'Snow · gentle brush',
    desc: 'A quiet winter hollow under falling snow, tuned with a gentle brush and a small settlement.',
    tags: ['Seed 999', 'Snow', '8 people', '210°'],
    query: '?seed=999&weather=snow&bearing=210&radius=2.4&strength=18&hardness=30&slope=1.2&falloff=smooth&people=8'
  }
].map((template) => ({
  id: 'grove-' + template.id,
  kind: 'grove',
  name: template.name,
  badge: template.badge,
  desc: template.desc,
  tags: template.tags,
  img: template.img,
  alt: template.name + ' island in Grove',
  href: 'grove.html' + template.query,
  cta: 'Open in Grove',
  search: [template.name, template.desc, template.badge, template.tags.join(' '), 'grove island template'].join(' ')
}));

function buildStudioItems() {
  const core = window.Fieldwork;
  if (!core || !Array.isArray(core.PRESETS)) return [];
  return core.PRESETS.map((preset, index) => {
    const scene = core.presetScene(preset.slug);
    const flora = (core.FLORA[scene.flora] && core.FLORA[scene.flora].label) || scene.flora;
    const light = (core.LIGHTING[scene.light] && core.LIGHTING[scene.light].label) || scene.light;
    const query = core.sceneToQuery(scene, 0);
    const desc = 'A seeded ' + flora.toLowerCase() + ' field in ' + light.toLowerCase() + ' light. Open it, bend the stems and export.';
    const tags = ['Seed ' + scene.seed, flora, light];
    return {
      id: 'studio-' + (preset.slug || index),
      kind: 'studio',
      name: preset.name,
      sprite: index,
      badge: flora + ' · ' + light,
      desc,
      tags,
      alt: preset.name + ' field',
      href: 'index.html#' + query,
      cta: 'Open in Studio',
      search: [preset.name, preset.slug, desc, flora, light, tags.join(' '), 'studio field preset'].join(' ')
    };
  });
}

const FILTERS = [
  { id: 'all', label: 'All worlds' },
  { id: 'moments', label: 'Moments' },
  { id: 'grove', label: 'Grove islands' },
  { id: 'studio', label: 'Studio scenes' }
];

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

function SearchIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>;
}

function LinkIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M10 13.5a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5" /><path d="M14 10.5a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5" /></svg>;
}

function CheckIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="m4.5 12.5 4.5 4.5 10-10" /></svg>;
}

function WorldCard({ item, index, reduced, onToast }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copyLink = async () => {
    const url = new URL(item.href, window.location.href).href;
    const ok = await copyText(url);
    setCopied(ok);
    if (ok) {
      onToast('Link copied — open it anywhere');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } else {
      onToast('Could not copy the link');
    }
  };

  return (
    <motion.article
      layout
      className="card"
      initial={reduced ? false : { opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={reduced ? { duration: 0 } : { duration: 0.34, delay: Math.min(index * 0.035, 0.28), ease: [0.22, 0.8, 0.24, 1] }}
      whileHover={reduced ? undefined : { y: -4 }}
    >
      <div className="thumb">
        {item.kind === 'studio'
          ? <div className="studio-sprite" style={{ backgroundPosition: '0 ' + (item.sprite * 100 / 9) + '%' }} role="img" aria-label={item.alt} />
          : <img src={item.img} alt={item.alt} loading="lazy" />}
        <span className="badge">{item.badge}</span>
      </div>
      <div className="body">
        <h3>{item.name}</h3>
        <p>{item.desc}</p>
        <div className="tags">
          {item.tags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}
        </div>
        <div className="actions">
          <a className="btn primary" href={item.href}>{item.cta}</a>
          <button
            type="button"
            className={'btn copy' + (copied ? ' copied' : '')}
            onClick={copyLink}
            title={'Copy a shareable link to ' + item.name}
            aria-label={'Copy link to ' + item.name}
          >
            {copied ? <CheckIcon /> : <LinkIcon />}
            <span>{copied ? 'Copied' : 'Copy link'}</span>
          </button>
        </div>
      </div>
    </motion.article>
  );
}

export default function GalleryApp() {
  const reduced = useReducedMotion();
  const items = useMemo(() => [...MOMENTS, ...GROVE, ...buildStudioItems()], []);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const searchRef = useRef(null);
  const toastTimer = useRef(0);

  const showToast = useCallback((message) => {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => toast.classList.remove('show'), 2200);
  }, []);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  useEffect(() => {
    const onFilter = (event) => {
      const detail = (event && event.detail) || {};
      if (detail.filter === 'all' || detail.filter === 'moments' || detail.filter === 'grove' || detail.filter === 'studio') setFilter(detail.filter);
      if (typeof detail.query === 'string') setQuery(detail.query);
      if (detail.focusSearch) {
        requestAnimationFrame(() => {
          if (searchRef.current) {
            searchRef.current.focus({ preventScroll: true });
            searchRef.current.select();
          }
        });
      }
    };
    window.addEventListener('fieldwork:gallery-filter', onFilter);
    return () => window.removeEventListener('fieldwork:gallery-filter', onFilter);
  }, []);

  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const searchMatched = useMemo(() => {
    if (!tokens.length) return items;
    return items.filter((item) => tokens.every((token) => item.search.toLowerCase().includes(token)));
  }, [items, query]);

  const counts = useMemo(() => ({
    all: searchMatched.length,
    moments: searchMatched.filter((item) => item.kind === 'moment').length,
    grove: searchMatched.filter((item) => item.kind === 'grove').length,
    studio: searchMatched.filter((item) => item.kind === 'studio').length
  }), [searchMatched]);

  const visible = searchMatched.filter((item) => filter === 'all' || item.kind === (filter === 'moments' ? 'moment' : filter));
  const momentItems = visible.filter((item) => item.kind === 'moment');
  const groveItems = visible.filter((item) => item.kind === 'grove');
  const studioItems = visible.filter((item) => item.kind === 'studio');
  const activeLabel = FILTERS.find((option) => option.id === filter).label.toLowerCase();
  const hasFilters = filter !== 'all' || query.trim().length > 0;

  const clearFilters = () => {
    setFilter('all');
    setQuery('');
    if (searchRef.current) searchRef.current.focus({ preventScroll: true });
  };

  return (
    <div className="gallery-app">
      <div className="gallery-toolbar" id="gallery-toolbar">
        <div className="filter-chips" role="group" aria-label="Filter worlds">
          {FILTERS.map((option) => {
            const selected = filter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                className={'filter-chip' + (selected ? ' is-active' : '')}
                aria-pressed={selected}
                data-filter={option.id}
                onClick={() => setFilter(option.id)}
              >
                {selected && (
                  <motion.span
                    layoutId="gallery-filter-pill"
                    className="filter-pill"
                    aria-hidden="true"
                    transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 38, mass: 0.65 }}
                  />
                )}
                <span className="filter-label">{option.label}</span>
                <span className="filter-count">{counts[option.id]}</span>
              </button>
            );
          })}
        </div>
        <label className="gallery-search">
          <SearchIcon />
          <span className="fw-sr-only">Search worlds</span>
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && query) {
                event.preventDefault();
                event.stopPropagation();
                setQuery('');
              }
            }}
            placeholder="Search worlds, flora, weather, light…"
            autoComplete="off"
            spellCheck="false"
          />
          {query && (
            <button
              type="button"
              className="search-clear"
              aria-label="Clear search"
              onClick={() => { setQuery(''); if (searchRef.current) searchRef.current.focus(); }}
            >
              ×
            </button>
          )}
        </label>
      </div>

      <div className="gallery-summary" aria-live="polite">
        <span>
          {visible.length === items.length
            ? 'All ' + items.length + ' worlds'
            : 'Showing ' + visible.length + ' of ' + items.length + ' worlds in ' + activeLabel}
        </span>
        {hasFilters && (
          <button type="button" className="summary-reset" onClick={clearFilters}>Clear filters</button>
        )}
      </div>

      {visible.length === 0 ? (
        <motion.div
          className="gallery-empty"
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <span className="empty-glyph" aria-hidden="true">✦</span>
          <h3>No worlds match that search.</h3>
          <p>Try a preset name like “Lavender dusk”, a flora like “fern”, a weather like “rain”, or a moment like “golden hour”.</p>
          <button type="button" className="btn primary" onClick={clearFilters}>Show all worlds</button>
        </motion.div>
      ) : (
        <LayoutGroup id="gallery-worlds">
          {momentItems.length > 0 && (
            <section className="group" id="moments" aria-labelledby="moments-heading">
              <div className="section-head">
                <div>
                  <h2 id="moments-heading">Moments</h2>
                  <p>Four curated Grove scenes in changing light — golden hour, dusk, dawn and a starry night. Each link restores the exact camera, lighting and weather; press Esc to leave the preview.</p>
                </div>
                <a href="https://github.com/lewodro/fieldwork/blob/main/docs/GROVE.md" rel="noopener">Grove guide ↗</a>
              </div>
              <motion.div className="grid" id="moments-grid" layout={!reduced}>
                {momentItems.map((item, index) => (
                  <WorldCard key={item.id} item={item} index={index} reduced={reduced} onToast={showToast} />
                ))}
              </motion.div>
            </section>
          )}

          {groveItems.length > 0 && (
            <section className="group" id="grove" aria-labelledby="grove-heading">
              <div className="section-head">
                <div>
                  <h2 id="grove-heading">Grove islands</h2>
                  <p>Sculpted starting points with weather, light, wind, brush settings and islanders stored in the link. Open one and start shaping.</p>
                </div>
                <a href="https://github.com/lewodro/fieldwork/blob/main/docs/GROVE.md" rel="noopener">Grove guide ↗</a>
              </div>
              <motion.div className="grid" id="grove-grid" layout={!reduced}>
                {groveItems.map((item, index) => (
                  <WorldCard key={item.id} item={item} index={index} reduced={reduced} onToast={showToast} />
                ))}
              </motion.div>
            </section>
          )}

          {studioItems.length > 0 && (
            <section className="group" id="studio" aria-labelledby="studio-heading">
              <div className="section-head">
                <div>
                  <h2 id="studio-heading">Studio scenes</h2>
                  <p>Ten deterministic field presets. Open one, bend the stems, change the light and export a wallpaper, animated page or game asset.</p>
                </div>
                <a href="https://github.com/lewodro/fieldwork#fieldwork-studio" rel="noopener">Studio guide ↗</a>
              </div>
              <motion.div className="grid" id="studio-grid" layout={!reduced}>
                {studioItems.map((item, index) => (
                  <WorldCard key={item.id} item={item} index={index} reduced={reduced} onToast={showToast} />
                ))}
              </motion.div>
            </section>
          )}
        </LayoutGroup>
      )}
    </div>
  );
}
