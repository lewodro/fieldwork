/*! Fieldwork biomes — shared zero-dependency biome presets for Grove and the graphics engine. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FieldworkBiomes = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BIOME_IDS = ['jungle', 'cherry', 'plains', 'savanna', 'tundra', 'swamp', 'void', 'sunstone', 'glacier'];
  const DEFAULT_BIOME = 'plains';

  const ALIASES = {
    'cherry-grove': 'cherry', cherrygrove: 'cherry',
    'snowy-tundra': 'tundra', snowytundra: 'tundra', snowy: 'tundra',
    'void-ink': 'void', voidink: 'void', 'void-ink-iridescent': 'void',
    'sunstone-copper-gold': 'sunstone', sunstonecoppergold: 'sunstone', copper: 'sunstone',
    'glacier-glass': 'glacier', glacierglass: 'glacier', 'glacier-glass-periwinkle': 'glacier',
    meadow: 'plains', default: 'plains'
  };

  // Ground species definitions shared by the scatterer, renderer and tests.
  const GROUND_SPECIES = Object.freeze({
    fern: { label: 'Broad-leaf ferns', biome: 'jungle' },
    shrub: { label: 'Tropical shrubs', biome: 'jungle' },
    vine: { label: 'Low vines', biome: 'jungle' },
    tuft: { label: 'Soft grass tufts', biome: 'cherry' },
    petal: { label: 'Petal decals', biome: 'cherry' },
    grass: { label: 'Mixed grass blades', biome: 'plains' },
    reed: { label: 'Reed clusters', biome: 'plains', biomes: ['plains', 'swamp'] },
    dryStalk: { label: 'Dry wheat stalks', biome: 'savanna' },
    sedge: { label: 'Frost-crusted sedge', biome: 'tundra' },
    evergreen: { label: 'Low evergreen shrubs', biome: 'tundra' },
    cattail: { label: 'Cattails', biome: 'swamp' },
    moss: { label: 'Moss mounds', biome: 'swamp' },
    lilypad: { label: 'Lily pads', biome: 'swamp' },
    crystal: { label: 'Crystalline blades', biome: 'void' },
    sunreed: { label: 'Metallic reeds', biome: 'sunstone' },
    succulent: { label: 'Faceted succulents', biome: 'sunstone' },
    icereed: { label: 'Ice reeds', biome: 'glacier' }
  });

  // --- small pure color helpers -------------------------------------------------
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function parseHex(value) {
    if (typeof value === 'number') return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
    const s = String(value || '').replace('#', '');
    const n = parseInt(s.length === 3 ? s.replace(/(.)/g, '$1$1') : s, 16);
    return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 0, 0];
  }
  function toHex(r, g, b) {
    return ((Math.round(clamp01(r / 255) * 255) << 16) | (Math.round(clamp01(g / 255) * 255) << 8) | Math.round(clamp01(b / 255) * 255)) >>> 0;
  }
  function hexNumber(value) {
    if (typeof value === 'number') return value >>> 0;
    const [r, g, b] = parseHex(value);
    return toHex(r, g, b);
  }
  function hexString(n) { return '#' + n.toString(16).padStart(6, '0').toUpperCase(); }
  function mixHex(a, b, t) {
    const A = parseHex(a), B = parseHex(b), k = clamp01(t);
    return toHex(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k);
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    h = ((h % 1) + 1) % 1;
    if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue = t => {
      t = ((t % 1) + 1) % 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [Math.round(hue(h + 1 / 3) * 255), Math.round(hue(h) * 255), Math.round(hue(h - 1 / 3) * 255)];
  }
  // Per-instance hue/value jitter. hueJitter and valueJitter are in [-0.05, 0.05] (±5%).
  function jitterColor(hex, hueJitter = 0, valueJitter = 0) {
    const [r, g, b] = parseHex(hex);
    const [h, s, l] = rgbToHsl(r, g, b);
    const out = hslToRgb(h + hueJitter, s, clamp01(l * (1 + valueJitter)));
    return toHex(out[0], out[1], out[2]);
  }
  function rgbOfHex(hex) { return parseHex(hex); }

  // --- biome definitions --------------------------------------------------------
  const RAW = [
    {
      id: 'jungle', name: 'Jungle', kind: 'realistic',
      tagline: 'High-saturation tropical lime with dense broad-leaf cover.',
      grass: '#59C93C', roughness: 0.8, metalness: 0, density: 0.92, sway: 0.9,
      colors: {
        grassDark: '#3FA32A', grassLight: '#84E45A', forest: '#2E7D22', sand: '#D9C98D',
        rock: '#7D7F6A', cleared: '#7C9954', foliage: '#3FAE2C', rockTint: '#DDE3D2', treeTint: '#FFFFFF'
      },
      cover: { fern: 0.5, shrub: 0.28, vine: 0.22 },
      flowers: { weight: 0.14, colors: [0xFF5D73, 0xFFD166, 0xFF8FAB] },
      trees: { factor: 1.3, species: { deciduous: 0.7, pine: 0.1, birch: 0.2 } },
      bushes: 1.6,
      ambient: {
        kind: 'firefly', colors: ['#FFF3A6', '#C6FF9E', '#FFE27A'], count: 48, size: 0.09, opacity: 0.95,
        speed: 0.3, rise: 0.2, sway: 0.75, wind: 0.3, swirl: 0.7, blink: 1.25, additive: true, ceiling: 6
      },
      treePalette: {
        pine: [0x1F6A3A, 0x2F854C, 0x46A35E], deciduous: [0x2E8A2A, 0x4BB336, 0x7BD64A],
        birch: [0x5FBF3C, 0x86DB58, 0x4AA632], bush: [0x2F7F2E, 0x3F9638, 0x57B548]
      }
    },
    {
      id: 'cherry', name: 'Cherry Grove', kind: 'realistic',
      tagline: 'Bright spring pastel green with soft tufts, petals and flowering weeds.',
      grass: '#B6DB61', roughness: 0.84, metalness: 0, density: 0.72, sway: 1.0,
      colors: {
        grassDark: '#95BF47', grassLight: '#D4EE8E', forest: '#7BAE4A', sand: '#E8D8B8',
        rock: '#8D8A80', cleared: '#C8BB7D', foliage: '#F2A7C3', rockTint: '#F2E8EE', treeTint: '#FFE8F0'
      },
      cover: { tuft: 0.66, petal: 0.34 },
      flowers: { weight: 0.9, colors: [0xFFD1E0, 0xFFFFFF, 0xF7A8C4, 0xFFE38A] },
      trees: { factor: 1.05, species: { deciduous: 0.65, pine: 0.05, birch: 0.3 } },
      bushes: 0.9,
      ambient: {
        kind: 'petal', colors: ['#FFD0E1', '#FFE6EF', '#F7A6C4', '#FFFFFF'], count: 120, size: 0.15, opacity: 0.95,
        speed: 0.6, rise: -0.62, sway: 1.15, wind: 0.9, swirl: 0.75, blink: 0, additive: false, ceiling: 9
      },
      treePalette: {
        pine: [0x5D8F54, 0x7AA66B, 0x9CC08A], deciduous: [0xF5A6C8, 0xFFD0E3, 0xFFC2DA],
        birch: [0x8FB36A, 0xF3B6D2, 0xA7C784], bush: [0x7FAE5C, 0xF0A8C7, 0xFFD3E4]
      }
    },
    {
      id: 'plains', name: 'Plains', kind: 'realistic',
      tagline: 'Balanced warm meadow green with mixed blades, wildflowers and reeds.',
      grass: '#91BD59', roughness: 0.88, metalness: 0, density: 0.65, sway: 1.0,
      colors: {
        grassDark: '#6F9B47', grassLight: '#B5D77C', forest: '#5F8748', sand: '#D9C68F',
        rock: '#8D897A', cleared: '#9E9A6D', foliage: '#7BA548', rockTint: '#FFFFFF', treeTint: '#FFFFFF'
      },
      cover: { grass: 0.9, reed: 0.1 },
      flowers: { weight: 1.0, colors: [0xF4EFE0, 0xF2CF6B, 0xE8A7B4, 0xB9A3DF, 0x9EC9E8, 0xF0B37A] },
      trees: { factor: 1, species: { pine: 0.45, deciduous: 0.35, birch: 0.2 } },
      bushes: 1,
      ambient: {
        kind: 'pollen', colors: ['#FFF7DE', '#FFFFFF', '#F6E7A8'], count: 42, size: 0.075, opacity: 0.75,
        speed: 0.3, rise: 0.12, sway: 0.55, wind: 1, swirl: 0.2, blink: 0, additive: false, ceiling: 7
      },
      treePalette: null
    },
    {
      id: 'savanna', name: 'Savanna', kind: 'realistic',
      tagline: 'Dry sun-baked olive-gold with tall thin stalks and exposed dirt.',
      grass: '#BFB755', roughness: 0.94, metalness: 0, density: 0.35, sway: 0.85,
      dirtPatches: 0.42, dirt: '#9A8354',
      colors: {
        grassDark: '#9E9540', grassLight: '#D8CF78', forest: '#8A8C3F', sand: '#CDB078',
        rock: '#90836B', cleared: '#B89958', foliage: '#A89F45', rockTint: '#F1E6D2', treeTint: '#F4EED8'
      },
      cover: { dryStalk: 1.0 },
      flowers: { weight: 0.08, colors: [0xD9C16A, 0xE7D68A] },
      trees: { factor: 0.55, species: { deciduous: 0.85, pine: 0.1, birch: 0.05 } },
      bushes: 0.6,
      ambient: {
        kind: 'dust', colors: ['#F3E2B3', '#E8CF93', '#FFF1CF'], count: 46, size: 0.1, opacity: 0.5,
        speed: 0.55, rise: 0.06, sway: 0.6, wind: 2.2, swirl: 0.2, blink: 0, additive: false, ceiling: 5
      },
      treePalette: {
        pine: [0x5F6F42, 0x7C8A50, 0x999F61], deciduous: [0x8F8F3E, 0xB0A84C, 0xC9BF66],
        birch: [0x8B8F45, 0xAAA457, 0xC2B76A], bush: [0x7A7C36, 0x969544, 0xB3AC57]
      }
    },
    {
      id: 'tundra', name: 'Snowy Tundra', kind: 'realistic',
      tagline: 'Cold desaturated teal-sage with frost-crusted sedge and low evergreens.',
      grass: '#80B497', roughness: 0.62, metalness: 0, density: 0.58, sway: 0.8,
      snowMask: true, frost: '#EEF6F8', frostThreshold: 0.45,
      colors: {
        grassDark: '#5F927A', grassLight: '#A9D3BD', forest: '#4A7B69', sand: '#CDD2C6',
        rock: '#889490', cleared: '#9BAEA3', foliage: '#7FA894', rockTint: '#E6F0F2', treeTint: '#E8F3F4'
      },
      cover: { sedge: 0.78, evergreen: 0.22 },
      flowers: { weight: 0.06, colors: [0xDFEEF2, 0xFFFFFF] },
      trees: { factor: 0.8, species: { pine: 0.8, deciduous: 0.05, birch: 0.15 } },
      bushes: 0.7,
      ambient: {
        kind: 'flurry', colors: ['#FFFFFF', '#E6F4F8', '#D6ECF5'], count: 72, size: 0.1, opacity: 0.85,
        speed: 0.42, rise: -0.42, sway: 0.85, wind: 1.1, swirl: 0.35, blink: 0, additive: false, ceiling: 9
      },
      treePalette: {
        pine: [0x3F6F62, 0x5A8C7C, 0x86B5A5], deciduous: [0x6D9484, 0x8FB4A4, 0xC8DED6],
        birch: [0x7F9F8E, 0xA4C2B4, 0xD3E5DE], bush: [0x4F7F70, 0x6C9A8B, 0xA9C9BD]
      }
    },
    {
      id: 'swamp', name: 'Swamp', kind: 'realistic',
      tagline: 'Dark murky brownish-olive with cattails, moss mounds and lily pads.',
      grass: '#6A7039', roughness: 0.9, metalness: 0, density: 0.8, sway: 0.75,
      colors: {
        grassDark: '#4F552B', grassLight: '#858C4A', forest: '#3E4A28', sand: '#8B8259',
        rock: '#5E5F50', cleared: '#6E6A4A', foliage: '#5D6A35', rockTint: '#CFC9B8', treeTint: '#DDE0C4',
        moss: '#3F4A26', mud: '#4A4028'
      },
      cover: { cattail: 0.3, moss: 0.44, reed: 0.14, lilypad: 0.12 },
      flowers: { weight: 0.12, colors: [0xE8E3B0, 0xD7C6E8] },
      trees: { factor: 0.95, species: { deciduous: 0.5, pine: 0.1, birch: 0.4 } },
      bushes: 1.1,
      ambient: {
        kind: 'firefly', colors: ['#D8FF8A', '#FFF2A0', '#B9F27C'], count: 56, size: 0.095, opacity: 0.95,
        speed: 0.24, rise: 0.22, sway: 0.7, wind: 0.25, swirl: 0.65, blink: 1.05, additive: true, ceiling: 5.5
      },
      treePalette: {
        pine: [0x33482D, 0x455E39, 0x5E7746], deciduous: [0x4A5A2E, 0x657440, 0x8A9558],
        birch: [0x56633B, 0x768350, 0x97A266], bush: [0x3F4F2A, 0x586A37, 0x75864A]
      }
    },
    {
      id: 'void', name: 'Void-Ink Iridescent', kind: 'magical',
      tagline: 'Pitch-black crystalline grass with Fresnel cyan, violet and magenta iridescence.',
      grass: '#0D0D12', roughness: 0.35, metalness: 0.2, density: 0.62, sway: 0.7,
      ripple: true, iridescence: ['#00F5D4', '#9B5DE5', '#F15BB5'],
      colors: {
        grassDark: '#07070B', grassLight: '#1D1C2B', forest: '#151323', sand: '#262433',
        rock: '#2E2C3D', cleared: '#1A1924', foliage: '#241F3A', rockTint: '#B6B0D6', treeTint: '#C9C0F0'
      },
      cover: { crystal: 1.0 },
      flowers: { weight: 0, colors: [] },
      trees: { factor: 0.45, species: { pine: 0.6, deciduous: 0.3, birch: 0.1 } },
      bushes: 0.5,
      ambient: {
        kind: 'mote', colors: ['#7DF9FF', '#B388FF', '#FF7BE5'], count: 84, size: 0.12, opacity: 0.95,
        speed: 0.2, rise: 0.3, sway: 0.55, wind: 0.3, swirl: 0.95, blink: 0.9, additive: true, ceiling: 7.5
      },
      treePalette: {
        pine: [0x171526, 0x262040, 0x3C3263], deciduous: [0x221D3A, 0x352C5C, 0x554489],
        birch: [0x2A2344, 0x3F3566, 0x5E4B91], bush: [0x1D1932, 0x2F2850, 0x4B3D79]
      }
    },
    {
      id: 'sunstone', name: 'Sunstone Copper-Gold', kind: 'magical',
      tagline: 'High-metallic, low-roughness rose-gold blades, metallic reeds and faceted succulents.',
      grass: '#D48C46', roughness: 0.25, metalness: 0.82, density: 0.45, sway: 0.65,
      colors: {
        grassDark: '#A96B31', grassLight: '#F0B36C', forest: '#B37A3C', sand: '#E0B47C',
        rock: '#9C7C62', cleared: '#C59B6A', foliage: '#D48C46', rockTint: '#F4D7B4', treeTint: '#F6DCC0'
      },
      cover: { sunreed: 0.58, succulent: 0.42 },
      flowers: { weight: 0.05, colors: [0xF0B45A] },
      trees: { factor: 0.3, species: { deciduous: 0.8, pine: 0.15, birch: 0.05 } },
      bushes: 0.35,
      ambient: {
        kind: 'ember', colors: ['#FFD27A', '#FF9E4A', '#FFE9B0'], count: 68, size: 0.09, opacity: 0.95,
        speed: 0.46, rise: 0.58, sway: 0.45, wind: 0.5, swirl: 0.55, blink: 2.4, additive: true, ceiling: 8
      },
      treePalette: {
        pine: [0x8F5C2E, 0xB3763A, 0xD99A55], deciduous: [0xA3642C, 0xCC823C, 0xE8AA62],
        birch: [0xB0743A, 0xD39A5A, 0xEDBD82], bush: [0x9A5F2B, 0xC07F3E, 0xE3A35D]
      }
    },
    {
      id: 'glacier', name: 'Glacier-Glass Periwinkle', kind: 'magical',
      tagline: 'Semi-translucent icy-periwinkle needles with subsurface scattering and storm glow.',
      grass: '#A8C0FF', roughness: 0.2, metalness: 0.04, density: 0.58, sway: 0.5,
      opacity: 0.62, subsurface: 0.65, emissive: '#6F8BFF', emissiveBase: 0.04, emissiveNight: 0.2,
      slowSway: true, caustics: { color: '#9FD4FF', intensity: 0.5 },
      colors: {
        grassDark: '#7E97D8', grassLight: '#CAD9FF', forest: '#7890CC', sand: '#D5DFF2',
        rock: '#8D9AB8', cleared: '#B5C2E0', foliage: '#A8C0FF', rockTint: '#E6EEFF', treeTint: '#E8F0FF'
      },
      cover: { icereed: 1.0 },
      flowers: { weight: 0.05, colors: [0xE6EFFF, 0xFFFFFF] },
      trees: { factor: 0.55, species: { pine: 0.85, deciduous: 0.05, birch: 0.1 } },
      bushes: 0.6,
      ambient: {
        kind: 'spark', colors: ['#FFFFFF', '#CFE0FF', '#A8C0FF'], count: 84, size: 0.115, opacity: 0.95,
        speed: 0.26, rise: -0.24, sway: 0.7, wind: 0.8, swirl: 0.45, blink: 2.1, additive: true, ceiling: 8.5
      },
      treePalette: {
        pine: [0x5F7FB5, 0x86A4D8, 0xB9D0F5], deciduous: [0x7F97D8, 0xA8C0FF, 0xD5E4FF],
        birch: [0x93A9DC, 0xB9CBEE, 0xE3EEFF], bush: [0x738BC9, 0x9BB3E8, 0xCADCFF]
      }
    }
  ];

  const BIOMES = RAW.map((raw, index) => {
    const colors = { grass: hexNumber(raw.grass) };
    for (const key of Object.keys(raw.colors || {})) {
      colors[key] = hexNumber(raw.colors[key]);
    }
    const cover = Object.freeze({ ...raw.cover });
    const coverSpecies = Object.keys(cover);
    const treePalette = raw.treePalette
      ? Object.freeze(Object.fromEntries(Object.entries(raw.treePalette).map(([k, v]) => [k, Object.freeze(v.slice())])))
      : null;
    const a = raw.ambient;
    const ambient = Object.freeze({
      kind: a.kind,
      colors: Object.freeze(a.colors.slice()),
      count: a.count, size: a.size, opacity: a.opacity, speed: a.speed, rise: a.rise,
      sway: a.sway, wind: a.wind, swirl: a.swirl, blink: a.blink,
      additive: Boolean(a.additive), ceiling: a.ceiling ?? 8
    });
    return Object.freeze({
      ...raw,
      index,
      grass: raw.grass,
      grassHex: raw.grass.toUpperCase(),
      grassColor: colors.grass,
      colors: Object.freeze(colors),
      cover,
      coverSpecies: Object.freeze(coverSpecies),
      flowers: Object.freeze({ ...raw.flowers, colors: Object.freeze((raw.flowers.colors || []).slice()) }),
      trees: Object.freeze({ ...raw.trees, species: Object.freeze({ ...raw.trees.species }) }),
      opacity: raw.opacity ?? 1,
      subsurface: raw.subsurface ?? 0,
      emissiveBase: raw.emissiveBase ?? 0,
      emissiveNight: raw.emissiveNight ?? null,
      iridescence: raw.iridescence ? Object.freeze(raw.iridescence.slice()) : null,
      caustics: raw.caustics ? Object.freeze({ ...raw.caustics }) : null,
      snowMask: Boolean(raw.snowMask),
      ripple: Boolean(raw.ripple),
      slowSway: Boolean(raw.slowSway),
      ambient,
      treePalette
    });
  });

  const BY_ID = Object.fromEntries(BIOMES.map(b => [b.id, b]));
  const BY_INDEX = Object.fromEntries(BIOMES.map(b => [b.index, b]));
  const INDEX_BY_ID = Object.fromEntries(BIOMES.map(b => [b.id, b.index]));

  function normalizeBiome(value) {
    if (typeof value === 'number' && Number.isInteger(value)) return BY_INDEX[value] ? BY_INDEX[value].id : DEFAULT_BIOME;
    const key = String(value == null ? '' : value).trim().toLowerCase().replace(/[\s_]+/g, '-');
    if (BY_ID[key]) return key;
    if (ALIASES[key]) return ALIASES[key];
    return DEFAULT_BIOME;
  }
  function getBiome(value) {
    if (value && typeof value === 'object' && value.id) return BY_ID[value.id] || BY_ID[DEFAULT_BIOME];
    return BY_ID[normalizeBiome(value)];
  }
  function biomeIndex(value) {
    if (typeof value === 'number' && BY_INDEX[value]) return value;
    return INDEX_BY_ID[normalizeBiome(value)];
  }
  function biomeAt(index) { return BY_INDEX[index] || BY_ID[DEFAULT_BIOME]; }

  // Weighted biome color from a normalized mix of 9 weights. Returns a 24-bit hex number.
  function blendBiomeColor(mix, key = 'grass') {
    let r = 0, g = 0, b = 0, total = 0;
    for (let i = 0; i < BIOMES.length; i++) {
      const w = mix && Number(mix[i]) || 0;
      if (w <= 0) continue;
      const hex = BIOMES[i].colors[key] ?? BIOMES[i].colors.grass;
      r += ((hex >> 16) & 255) * w; g += ((hex >> 8) & 255) * w; b += (hex & 255) * w;
      total += w;
    }
    if (total <= 0) return BY_ID[DEFAULT_BIOME].colors[key] ?? BY_ID[DEFAULT_BIOME].grassColor;
    return toHex(r / total, g / total, b / total);
  }

  // Smooth top-down frost mask weight for tundra (upward normals catch more snow).
  function frostWeight(tundraMix, normalY, threshold = 0.45) {
    const up = clamp01((normalY - threshold) / Math.max(1e-4, 1 - threshold));
    return clamp01((tundraMix || 0) * (0.25 + 0.75 * up * up));
  }

  const LOW_LIGHT_WEATHERS = new Set(['night', 'storm', 'fog']);
  function isLowLight(weather) {
    if (weather == null) return false;
    if (typeof weather === 'string') return LOW_LIGHT_WEATHERS.has(weather.toLowerCase());
    if (weather.night || weather.storm) return true;
    if (Number(weather.clouds) >= 0.6) return true;
    return LOW_LIGHT_WEATHERS.has(String(weather.preset || '').toLowerCase());
  }
  function materialSpecFor(biomeOrId, weather = 'fair') {
    const b = getBiome(biomeOrId);
    const low = isLowLight(weather);
    const glow = b.emissiveNight != null && low ? b.emissiveNight : b.emissiveBase;
    return {
      id: b.id, kind: b.kind,
      roughness: b.roughness, metalness: b.metalness,
      transparent: b.opacity < 1, opacity: b.opacity,
      subsurface: b.subsurface, emissive: b.emissive || null, emissiveIntensity: glow,
      iridescence: b.iridescence, ripple: b.ripple,
      frost: b.snowMask, caustics: b.caustics, slowSway: b.slowSway, sway: b.sway
    };
  }

  return {
    BIOME_IDS: Object.freeze(BIOME_IDS.slice()),
    DEFAULT_BIOME,
    BIOMES: Object.freeze(BIOMES),
    GROUND_SPECIES,
    getBiome, normalizeBiome, biomeIndex, biomeAt,
    blendBiomeColor, frostWeight, materialSpecFor, isLowLight,
    jitterColor, parseHex, rgbOfHex, toHex, hexNumber, hexString, mixHex,
    LOW_LIGHT_WEATHERS: Object.freeze([...LOW_LIGHT_WEATHERS])
  };
});
