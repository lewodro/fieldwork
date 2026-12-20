// Fieldwork runtime wind for three.js.
//
// The pure math functions mirror docs/SPEC.md and fieldwork-core.js, so a
// runtime wind matches the studio's motion at the same time t. The shader
// helper injects a small vertex sway into any three.js material that has a
// `begin_vertex` chunk (MeshStandardMaterial, MeshBasicMaterial, ...).
//
// Usage:
//   import { windUniforms, patchMaterial, updateWind } from './fieldwork-wind.js';
//   const wind = patchMaterial(mesh.material, scene, { baseY, height });
//   // in your frame loop:
//   updateWind(wind, seconds);

export function fract(x) {
  return x - Math.floor(x);
}

export function mix(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, value) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function hash2(x, y) {
  const ax0 = fract(x * 0.1031);
  const ay0 = fract(y * 0.1030);
  const az0 = fract(x * 0.0973);
  const dot = ax0 * (ay0 + 33.33) + ay0 * (az0 + 33.33) + az0 * (ax0 + 33.33);
  const ax = ax0 + dot, ay = ay0 + dot, az = az0 + dot;
  return fract((ax + ay) * az);
}

export function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = fract(x), fy = fract(y);
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return mix(mix(a, b, fx), mix(c, d, fx), fy);
}

export function terrainHeight(x, z, seed, terrain = {}) {
  const hills = terrain.hills !== undefined ? terrain.hills : 1;
  const rough = terrain.roughness !== undefined ? terrain.roughness : 1;
  let h = hills * (
    0.10 * Math.sin(x * 1.15 + z * 0.5 + seed) +
    0.14 * Math.sin(0.47 * x - 0.59 * z) +
    z * (
      0.049 * Math.sin(0.28 * x + 0.106 * z + seed) +
      0.032 * Math.cos(0.19 * x - 0.24 * z + seed)
    )
  );
  h += (rough - 1) * 0.035 * Math.sin(x * 2.7 + z * 3.1 + seed);
  return h;
}

export function patchiness(x, z, seed) {
  return noise2(x * 0.51 + seed, z * 0.8 + seed);
}

export function windPhase(scene, seconds, x, z, patch) {
  const wind = Number.isFinite(scene.wind) ? scene.wind : 0.85;
  const p = patch !== undefined ? patch : patchiness(x, z, scene.seed || 0);
  return x * 1.52 + z * 0.97 - seconds * (1.65 + 0.63 * wind) + p * 2.7;
}

export function windGust(scene, seconds, x, z, patch) {
  const phase = windPhase(scene, seconds, x, z, patch);
  return Math.sin(phase) + 0.42 * Math.sin(phase * 1.85 + z * 0.5 + seconds);
}

export function bladeBend(scene, seconds, x, z, a, b, gust) {
  const wind = Number.isFinite(scene.wind) ? scene.wind : 0.85;
  const g = gust !== undefined ? gust : windGust(scene, seconds, x, z);
  return (b - 0.48) * 0.95 + wind * (
    0.34 + 0.24 * g + 0.09 * Math.sin(seconds * 5 + a * 15 + x * 4)
  );
}

export function windUniforms(scene, bounds = {}) {
  return {
    fwTime: { value: 0 },
    fwWind: { value: Number.isFinite(scene.wind) ? scene.wind : 0.85 },
    fwSeed: { value: scene.seed || 0 },
    fwBase: { value: Number.isFinite(bounds.baseY) ? bounds.baseY : 0 },
    fwHeight: { value: Number.isFinite(bounds.height) && bounds.height > 0 ? bounds.height : 1 }
  };
}

const VERTEX_DECLARATIONS = [
  'uniform float fwTime;',
  'uniform float fwWind;',
  'uniform float fwSeed;',
  'uniform float fwBase;',
  'uniform float fwHeight;'
].join('\n');

const VERTEX_SWAY = `#include <begin_vertex>
{
  float fwWeight = clamp((transformed.y - fwBase) / max(fwHeight, 0.001), 0.0, 1.0);
  fwWeight *= fwWeight;
  float fwPatch = sin(transformed.x * 0.51 + fwSeed) * 0.5 + 0.5;
  float fwPhase = transformed.x * 1.52 + transformed.z * 0.97
    - fwTime * (1.65 + 0.63 * fwWind) + fwPatch * 2.7;
  float fwGust = sin(fwPhase) + 0.42 * sin(fwPhase * 1.85 + transformed.z * 0.5 + fwTime);
  transformed.x += fwWeight * fwWind * (0.24 * sin(fwPhase) + 0.10 * fwGust);
  transformed.z += fwWeight * fwWind * 0.10 * cos(fwPhase * 0.8 + transformed.x * 0.2);
}`;

export function patchMaterial(material, scene, bounds = {}) {
  if (!material) throw new Error('patchMaterial needs a material.');
  const uniforms = windUniforms(scene, bounds);
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    if (typeof previous === 'function') previous.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_DECLARATIONS + '\n' + shader.vertexShader;
    if (shader.vertexShader.includes('#include <begin_vertex>')) {
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', VERTEX_SWAY);
    }
  };
  material.customProgramCacheKey = () => 'fieldwork-wind';
  material.needsUpdate = true;
  return uniforms;
}

export function updateWind(uniforms, seconds) {
  if (uniforms && uniforms.fwTime) uniforms.fwTime.value = seconds;
  return uniforms;
}
