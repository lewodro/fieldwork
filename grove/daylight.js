/*
 * Grove daylight presets: pure, dependency-free time-of-day profiles.
 * Grove applies these on top of weather so sky, sun, fog, exposure, water,
 * stars and ambient particles share one small, testable source of truth.
 */

export const DAYLIGHT_IDS = Object.freeze(['day', 'golden', 'dusk', 'night', 'dawn']);
export const DAYLIGHT_CYCLE = Object.freeze(['day', 'golden', 'dusk', 'night', 'dawn']);
export const DEFAULT_DAYLIGHT = 'day';

export const DAYLIGHTS = Object.freeze({
  day: Object.freeze({
    id: 'day', name: 'Day', hint: 'Clear daylight with soft blue sky and neutral sun.',
    skyTop: '#8ec0d4', skyHorizon: '#cfe2df', cloud: '#71828d', fogBase: 0.011,
    sunColor: '#ffedca', sunIntensity: 2.85, sunCloudDim: 2.0, sunX: -14, sunY: 22, sunZ: 9,
    hemiSky: '#fffbea', hemiGround: '#878477', hemiIntensity: 1.65,
    exposure: 1.02, waterScale: 1.0, ambientBoost: 1.0, stars: 0
  }),
  golden: Object.freeze({
    id: 'golden', name: 'Golden hour', hint: 'Low amber sun, long shadows and a peach horizon.',
    skyTop: '#456fa6', skyHorizon: '#ffb56b', cloud: '#9b7a80', fogBase: 0.014,
    sunColor: '#ffb25c', sunIntensity: 2.65, sunCloudDim: 1.9, sunX: -20, sunY: 8.5, sunZ: 12,
    hemiSky: '#ffd9ad', hemiGround: '#6d5648', hemiIntensity: 1.25,
    exposure: 1.08, waterScale: 0.88, ambientBoost: 1.12, stars: 0
  }),
  dusk: Object.freeze({
    id: 'dusk', name: 'Dusk', hint: 'Deep violet sky, a rose horizon and embers in the air.',
    skyTop: '#2c356a', skyHorizon: '#e57e7b', cloud: '#5b5578', fogBase: 0.014,
    sunColor: '#ff9563', sunIntensity: 1.95, sunCloudDim: 1.35, sunX: 19, sunY: 8, sunZ: -13,
    hemiSky: '#efb3a8', hemiGround: '#4a3f4c', hemiIntensity: 1.1,
    exposure: 1.06, waterScale: 0.74, ambientBoost: 1.3, stars: 0.22
  }),
  night: Object.freeze({
    id: 'night', name: 'Night', hint: 'Moonlit island under stars, with glowing particles at full strength.',
    skyTop: '#050b1c', skyHorizon: '#162545', cloud: '#25324c', fogBase: 0.016,
    sunColor: '#a8c4ff', sunIntensity: 1.34, sunCloudDim: 0.7, sunX: 11, sunY: 19, sunZ: 13,
    hemiSky: '#4c66b0', hemiGround: '#1a243c', hemiIntensity: 1.18,
    exposure: 1.08, waterScale: 0.52, ambientBoost: 1.45, stars: 1
  }),
  dawn: Object.freeze({
    id: 'dawn', name: 'Dawn', hint: 'Cool blue morning with a soft rose-gold horizon.',
    skyTop: '#5d7cae', skyHorizon: '#f6c3a1', cloud: '#8f8b99', fogBase: 0.015,
    sunColor: '#ffd0a3', sunIntensity: 2.05, sunCloudDim: 1.5, sunX: 18, sunY: 9, sunZ: 14,
    hemiSky: '#f8d9c6', hemiGround: '#665d54', hemiIntensity: 1.22,
    exposure: 1.04, waterScale: 0.88, ambientBoost: 1.15, stars: 0.08
  })
});

export function normalizeDaylight(value) {
  return Object.prototype.hasOwnProperty.call(DAYLIGHTS, value) ? value : DEFAULT_DAYLIGHT;
}

export function isDaylight(value) {
  return Object.prototype.hasOwnProperty.call(DAYLIGHTS, value);
}

export function getDaylight(id) {
  return DAYLIGHTS[normalizeDaylight(id)];
}

// Cycle to the next daylight preset; unknown values start from the default.
export function nextDaylight(id) {
  const i = DAYLIGHT_CYCLE.indexOf(normalizeDaylight(id));
  return DAYLIGHT_CYCLE[(i + 1) % DAYLIGHT_CYCLE.length];
}

export function mixHex(a, b, t) {
  const k = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const pa = /^#?([0-9a-f]{6})$/i.exec(String(a));
  const pb = /^#?([0-9a-f]{6})$/i.exec(String(b));
  if (!pa || !pb) return a;
  const va = parseInt(pa[1], 16), vb = parseInt(pb[1], 16);
  const r = Math.round(((va >> 16) & 255) * (1 - k) + ((vb >> 16) & 255) * k);
  const g = Math.round(((va >> 8) & 255) * (1 - k) + ((vb >> 8) & 255) * k);
  const bl = Math.round((va & 255) * (1 - k) + (vb & 255) * k);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

const HEX_KEYS = ['skyTop', 'skyHorizon', 'cloud', 'sunColor', 'hemiSky', 'hemiGround'];
const NUM_KEYS = ['fogBase', 'sunIntensity', 'sunCloudDim', 'sunX', 'sunY', 'sunZ', 'hemiIntensity', 'exposure', 'waterScale', 'ambientBoost', 'stars'];

// Interpolate two daylight presets. Endpoints return the original presets.
export function mixDaylight(a, b, t) {
  const A = getDaylight(typeof a === 'string' ? a : a && a.id);
  const B = getDaylight(typeof b === 'string' ? b : b && b.id);
  if (A.id === B.id || t <= 0) return A;
  if (t >= 1) return B;
  const out = { id: A.id, name: A.name, hint: A.hint };
  for (const key of HEX_KEYS) out[key] = mixHex(A[key], B[key], t);
  for (const key of NUM_KEYS) out[key] = A[key] + (B[key] - A[key]) * t;
  return out;
}

// True when an island view should use the darker (star/glow) presentation.
export function daylightIsDark(id) {
  return getDaylight(id).stars >= 0.5;
}
