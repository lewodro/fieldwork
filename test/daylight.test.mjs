import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAYLIGHT_IDS, DAYLIGHT_CYCLE, DEFAULT_DAYLIGHT, DAYLIGHTS,
  normalizeDaylight, isDaylight, getDaylight, nextDaylight, mixHex, mixDaylight, daylightIsDark
} from '../grove/daylight.js';

test('daylight presets expose complete, valid profiles', () => {
  assert.deepEqual([...DAYLIGHT_IDS], ['day', 'golden', 'dusk', 'night', 'dawn']);
  assert.equal(DEFAULT_DAYLIGHT, 'day');
  assert.deepEqual([...DAYLIGHT_CYCLE].sort(), [...DAYLIGHT_IDS].sort());
  for (const id of DAYLIGHT_IDS) {
    const p = DAYLIGHTS[id];
    assert.equal(p.id, id);
    assert.ok(p.name && p.hint, id);
    for (const key of ['skyTop', 'skyHorizon', 'cloud', 'sunColor', 'hemiSky', 'hemiGround']) {
      assert.match(p[key], /^#[0-9a-f]{6}$/i, `${id}.${key}`);
    }
    for (const key of ['fogBase', 'sunIntensity', 'sunCloudDim', 'sunX', 'sunY', 'sunZ', 'hemiIntensity', 'exposure', 'waterScale', 'ambientBoost', 'stars']) {
      assert.equal(typeof p[key], 'number', `${id}.${key}`);
      assert.ok(Number.isFinite(p[key]), `${id}.${key}`);
    }
    assert.ok(p.sunIntensity > 0.5 && p.sunIntensity < 4, id);
    assert.ok(p.exposure >= 0.9 && p.exposure <= 1.2, id);
    assert.ok(p.waterScale > 0.2 && p.waterScale <= 1, id);
    assert.ok(p.stars >= 0 && p.stars <= 1, id);
    assert.ok(p.sunY > 0, `${id} keeps the sun above the horizon`);
  }
  assert.ok(DAYLIGHTS.night.stars > DAYLIGHTS.dusk.stars, 'stars come out at night');
  assert.ok(DAYLIGHTS.night.ambientBoost > DAYLIGHTS.golden.ambientBoost, 'particles glow more at night');
  assert.ok(DAYLIGHTS.golden.sunIntensity > DAYLIGHTS.dusk.sunIntensity, 'golden hour is brighter than dusk');
});

test('normalizeDaylight and isDaylight reject unknown values safely', () => {
  for (const id of DAYLIGHT_IDS) {
    assert.equal(normalizeDaylight(id), id);
    assert.equal(isDaylight(id), true);
    assert.equal(getDaylight(id), DAYLIGHTS[id]);
  }
  for (const bad of [undefined, null, '', 'noon', 'midnight', 'constructor', '__proto__', 42, {}]) {
    assert.equal(normalizeDaylight(bad), 'day');
    assert.equal(isDaylight(bad), false);
    assert.equal(getDaylight(bad), DAYLIGHTS.day);
  }
});

test('nextDaylight cycles through every preset including the wraparound', () => {
  const seen = [];
  let id = DEFAULT_DAYLIGHT;
  for (let i = 0; i < DAYLIGHT_CYCLE.length; i++) {
    seen.push(id);
    id = nextDaylight(id);
  }
  assert.deepEqual(seen, [...DAYLIGHT_CYCLE]);
  assert.equal(id, DEFAULT_DAYLIGHT);
  assert.equal(nextDaylight('unknown'), nextDaylight(DEFAULT_DAYLIGHT));
});

test('mixHex interpolates rgb channels and clamps the blend factor', () => {
  assert.equal(mixHex('#000000', '#ffffff', 0), '#000000');
  assert.equal(mixHex('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(mixHex('#ff0000', '#0000ff', 0.5), '#800080');
  assert.equal(mixHex('#123456', '#abcdef', -1), '#123456');
  assert.equal(mixHex('#123456', '#abcdef', 2), '#abcdef');
  assert.equal(mixHex('not-a-color', '#abcdef', 0.5), 'not-a-color');
});

test('mixDaylight blends profiles and returns exact endpoints', () => {
  assert.equal(mixDaylight('day', 'night', 0), DAYLIGHTS.day);
  assert.equal(mixDaylight('day', 'night', 1), DAYLIGHTS.night);
  assert.equal(mixDaylight('golden', 'golden', 0.4), DAYLIGHTS.golden);
  const mid = mixDaylight('day', 'night', 0.5);
  assert.equal(mid.skyTop, mixHex(DAYLIGHTS.day.skyTop, DAYLIGHTS.night.skyTop, 0.5));
  assert.equal(mid.sunIntensity, (DAYLIGHTS.day.sunIntensity + DAYLIGHTS.night.sunIntensity) / 2);
  assert.equal(mid.stars, (DAYLIGHTS.day.stars + DAYLIGHTS.night.stars) / 2);
  assert.ok(mid.sunIntensity < DAYLIGHTS.day.sunIntensity && mid.sunIntensity > DAYLIGHTS.night.sunIntensity);
  const dusk = mixDaylight('day', 'night', 0.75);
  assert.ok(dusk.sunY < DAYLIGHTS.day.sunY && dusk.sunY > DAYLIGHTS.night.sunY);
  assert.ok(daylightIsDark('night'));
  assert.ok(!daylightIsDark('golden'));
});
