import * as T from './world/vendor/three.module.min.js';
import {
  GroveWorld, CELL, CHUNK_CELLS, WATER_LEVEL,
  normalizeSeed, normalizeSettings, validateProjectFile, smoothstep, hashCell
} from './grove/world.js';
import { placeEcosystem } from './grove/ecosystem.js';
import {
  BIOMES, DEFAULT_BIOME, GROUND_SPECIES, getBiome, normalizeBiome,
  frostWeight, materialSpecFor
} from './grove/biomes.js';
import { PeopleSim, OUTFITS, SKINS, HAIRS, PEOPLE_LIMITS } from './grove/people.js';
import { buildVegetationGeometries, buildPeopleGeometries } from './grove/meshes.js';
import {
  WALK_EYE, WALK_FOV, ORBIT_FOV, WALK_SPEED, WALK_RUN_SPEED, WALK_STROLL_SPEED,
  loadedGroundAt, walkStep, findWalkSpawn, strollHeading
} from './grove/walk.js';
import {
  getDaylight, normalizeDaylight, nextDaylight, mixHex, mixDaylight
} from './grove/daylight.js';
import {
  exportR16, exportPinesCSV, exportOBJ, encodeGLB, mergePrimitives, buildMetadata
} from './grove/export.js';

const $ = id => document.getElementById(id);
const $$ = selector => [...document.querySelectorAll(selector)];
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const TAU = Math.PI * 2;
const mobile = matchMedia('(max-width: 760px)').matches;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const Clip = window.FieldworkClip;
const clipRecorder = Clip.createRecorder();

/* -------------------------------------------------------------------------- */
/* Renderer, scene, camera                                                     */

const canvas = $('view');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.6));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = T.SRGBColorSpace;

const scene = new T.Scene();
// Sky dome: a horizon-to-zenith gradient painted from daylight + cloud cover.
const skyUniforms = {
  topColor: { value: new T.Color(0xc9e0df) },
  horizonColor: { value: new T.Color(0xc9e0df) }
};
const skyDome = new T.Mesh(
  new T.SphereGeometry(240, 24, 16),
  new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying float vHeight;
      void main() {
        vHeight = normalize(position).y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      varying float vHeight;
      void main() {
        float h = clamp(vHeight, 0.0, 1.0);
        gl_FragColor = vec4(mix(horizonColor, topColor, pow(h, 0.55)), 1.0);
        #include <colorspace_fragment>
      }`
  })
);
skyDome.frustumCulled = false;
skyDome.renderOrder = -10;
scene.add(skyDome);
let skyKey = '';
function paintSky(top, horizon) {
  const key = top + '|' + horizon;
  if (key === skyKey) return;
  skyKey = key;
  skyUniforms.topColor.value.set(top);
  skyUniforms.horizonColor.value.set(horizon);
}
scene.fog = new T.FogExp2(0xc9e0df, 0.015);

const camera = new T.PerspectiveCamera(40, 1, 0.1, 320);
const sun = new T.DirectionalLight(0xffedca, 2.3);
sun.position.set(-14, 22, 9);
sun.castShadow = true;
const shadowSpan = mobile ? 20 : 30;
Object.assign(sun.shadow.camera, { left: -shadowSpan, right: shadowSpan, top: shadowSpan, bottom: -shadowSpan, near: 0.1, far: 80 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
sun.shadow.normalBias = 0.035;
const hemi = new T.HemisphereLight(0xfffbea, 0x878477, 1.65);
scene.add(sun, sun.target, hemi);

// Deterministic night stars: a fixed dome around the camera focus, faded in by daylight.
const STAR_COUNT = 260;
const starPositions = new Float32Array(STAR_COUNT * 3);
for (let i = 0; i < STAR_COUNT; i++) {
  const az = hashCell(i, 31, 9, 811) * Math.PI * 2;
  const el = 0.08 + hashCell(i, 32, 9, 812) * 1.28;
  const r = 150 + hashCell(i, 33, 9, 813) * 25;
  starPositions[i * 3] = Math.cos(az) * Math.cos(el) * r;
  starPositions[i * 3 + 1] = Math.sin(el) * r;
  starPositions[i * 3 + 2] = Math.sin(az) * Math.cos(el) * r;
}
const starGeometry = new T.BufferGeometry();
starGeometry.setAttribute('position', new T.BufferAttribute(starPositions, 3));
const starMaterial = new T.PointsMaterial({
  color: 0xdfe9ff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0,
  depthWrite: false, fog: false
});
const stars = new T.Points(starGeometry, starMaterial);
stars.frustumCulled = false;
stars.visible = false;
scene.add(stars);

const cameraState = {
  yaw: 0.56, pitch: 0.62, dist: 31,
  target: new T.Vector3(0, 0.4, 0),
  desired: { yaw: 0.56, pitch: 0.62, dist: 31, tx: 0, ty: 0.4, tz: 0 }
};

function applyCameraImmediate() {
  const d = cameraState.desired;
  cameraState.yaw = d.yaw; cameraState.pitch = d.pitch; cameraState.dist = d.dist;
  cameraState.target.set(d.tx, d.ty, d.tz);
  updateCameraTransform();
}
function updateCameraTransform() {
  const c = cameraState;
  const cp = Math.cos(c.pitch);
  camera.position.set(
    c.target.x + c.dist * cp * Math.sin(c.yaw),
    c.target.y + c.dist * Math.sin(c.pitch),
    c.target.z + c.dist * cp * Math.cos(c.yaw)
  );
  camera.lookAt(c.target);
  camera.updateMatrixWorld();
}
const WALK_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'
]);
const walk = {
  active: false, x: 0, z: 0, y: WALK_EYE, yaw: 0, pitch: -0.02,
  keys: new Set(), auto: false, moving: false, bob: 0
};
function spawnWalk(pose) {
  const hasPose = pose && Number.isFinite(pose.x) && Number.isFinite(pose.z);
  const prefLoaded = loadedGroundAt(world, cameraState.target.x, cameraState.target.z) !== null;
  const px = hasPose ? pose.x : (prefLoaded ? cameraState.target.x : 0);
  const pz = hasPose ? pose.z : (prefLoaded ? cameraState.target.z : 0);
  const spawn = findWalkSpawn(world, px, pz);
  if (!spawn) return false;
  walk.x = spawn.x; walk.z = spawn.z; walk.y = spawn.height + WALK_EYE;
  walk.yaw = pose && Number.isFinite(pose.yaw) ? pose.yaw : cameraState.yaw + Math.PI; // keep looking where the orbit camera looked
  walk.pitch = pose && Number.isFinite(pose.pitch) ? clamp(pose.pitch, -1.15, 1.15) : -0.02;
  walk.bob = 0;
  return true;
}
function updateWalk(dt, now) {
  const k = walk.keys;
  let forward = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
  let strafe = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
  const strolling = walk.auto && !forward && !strafe;
  if (strolling) {
    const steer = strollHeading(world, walk, walk.yaw, dt, Math.sin(now * 0.31 + world.seed * 0.37) * 0.24 * dt);
    walk.yaw = steer.yaw;
    if (steer.blocked) { walk.auto = false; syncWalkUI(); toast('Strolling stopped · no path ahead'); }
    else forward = 1;
  }
  if (forward || strafe) {
    const run = k.has('ShiftLeft') || k.has('ShiftRight');
    const speed = strolling ? WALK_STROLL_SPEED : (run ? WALK_RUN_SPEED : WALK_SPEED);
    walk.moving = walkStep(world, walk, walk.yaw, forward, strafe, speed, dt) > 0.0004;
  } else {
    walk.moving = false;
  }
  walk.bob = walk.moving ? walk.bob + dt * (strolling ? 5.6 : 7.4) : 0;
  const ground = loadedGroundAt(world, walk.x, walk.z);
  const eye = (ground === null ? walk.y - WALK_EYE : ground) + WALK_EYE;
  const ease = 1 - Math.exp(-Math.min(0.05, Math.max(0.001, dt)) * 11);
  walk.y += (eye - walk.y) * ease;
  const bob = reducedMotion || !walk.moving ? 0 : Math.sin(walk.bob) * (strolling ? 0.018 : 0.03);
  const cp = Math.cos(walk.pitch);
  camera.position.set(walk.x, walk.y + bob, walk.z);
  camera.lookAt(
    walk.x + Math.sin(walk.yaw) * cp,
    walk.y + bob + Math.sin(walk.pitch),
    walk.z + Math.cos(walk.yaw) * cp
  );
  camera.updateMatrixWorld();
}
function setWalk(on, options = {}) {
  if (on === walk.active) return walk.active;
  if (activeStroke) finishStroke();
  if (on) {
    walk.keys.clear();
    if (!spawnWalk(options.pose)) { toast('No dry land to walk on'); return false; }
    walk.active = true;
    walk.auto = Boolean(options.auto);
    walk.moving = false;
    camera.fov = WALK_FOV;
    camera.updateProjectionMatrix();
    updateWalk(0, performance.now() / 1000);
    if (!options.silent) toast(walk.auto ? 'Strolling · drag to look around, Space to stop' : 'Walk mode · WASD move, drag to look, Space strolls, Esc exits');
  } else {
    walk.active = false; walk.auto = false; walk.moving = false;
    walk.keys.clear();
    gesture = null;
    camera.fov = ORBIT_FOV;
    camera.updateProjectionMatrix();
    updateCameraTransform();
  }
  previewGroup.visible = false;
  syncWalkUI();
  return walk.active;
}
function setWalkAuto(on) {
  if (!walk.active) return;
  walk.auto = on;
  syncWalkUI();
  toast(on ? 'Strolling · drag to look around, Space to stop' : 'Strolling stopped');
}
function syncCursor() {
  canvas.style.cursor = tool === 'orbit' || cinematic || walk.active ? 'grab' : (tool === 'people' ? 'pointer' : 'crosshair');
}
function syncWalkUI() {
  document.body.classList.toggle('walking', walk.active);
  const btn = $('walk');
  if (btn) btn.setAttribute('aria-pressed', String(walk.active));
  const hud = $('walkHud');
  if (hud) hud.setAttribute('aria-hidden', String(!walk.active));
  const auto = $('walkAuto');
  if (auto) {
    auto.setAttribute('aria-pressed', String(walk.auto));
    auto.textContent = walk.auto ? 'Stop strolling' : 'Stroll';
  }
  const exit = $('cinematicExit');
  if (exit) exit.textContent = walk.active ? 'Exit walk · Esc' : 'Exit preview · Esc';
  syncCursor();
}
function dampCamera(dt) {
  const c = cameraState, d = c.desired;
  const k = 1 - Math.exp(-Math.min(0.05, Math.max(0.001, dt)) * 10);
  c.yaw += (d.yaw - c.yaw) * k;
  c.pitch += (d.pitch - c.pitch) * k;
  c.dist += (d.dist - c.dist) * k;
  c.target.x += (d.tx - c.target.x) * k;
  c.target.y += (d.ty - c.target.y) * k;
  c.target.z += (d.tz - c.target.z) * k;
  updateCameraTransform();
}

let clipFrame = null;
function resize() {
  if (clipFrame) return;
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);
resize();

/* -------------------------------------------------------------------------- */
/* State                                                                       */

const QUERY = new URLSearchParams(location.search);
const WEATHER_VALUES = ['fair', 'rain', 'fog', 'storm', 'snow'];
const queryNumber = key => {
  if (!QUERY.has(key)) return null;
  const value = Number(QUERY.get(key));
  return Number.isFinite(value) ? value : null;
};

const seedQuery = queryNumber('seed');
let world = new GroveWorld(seedQuery === null ? 42 : normalizeSeed(seedQuery));
{
  const overrides = {};
  const radius = queryNumber('radius'); if (radius !== null) overrides.radius = radius;
  const strength = queryNumber('strength'); if (strength !== null) overrides.strength = strength / 100;
  const hardness = queryNumber('hardness'); if (hardness !== null) overrides.hardness = hardness / 100;
  const slope = queryNumber('slope'); if (slope !== null) overrides.slopeLimit = slope;
  const density = queryNumber('density'); if (density !== null) overrides.density = density / 100;
  const falloff = QUERY.get('falloff'); if (falloff === 'smooth' || falloff === 'linear') overrides.falloff = falloff;
  const initial = QUERY.get('initial');
  if (initial === '1' || initial === 'true') overrides.initialPopulation = true;
  if (initial === '0' || initial === 'false') overrides.initialPopulation = false;
  const biomeQuery = QUERY.get('biome');
  if (biomeQuery !== null) overrides.biome = normalizeBiome(biomeQuery);
  world.settings = normalizeSettings({ ...world.settings, ...overrides });
}
const biomeParam = QUERY.get('biome');
let activeBiome = normalizeBiome(biomeParam !== null ? biomeParam : world.settings.biome);
world.settings.biome = activeBiome;
if (biomeParam !== null && activeBiome !== DEFAULT_BIOME) world.applyBiomeToIsland(activeBiome);
const weatherQuery = QUERY.get('weather');
let weatherPreset = WEATHER_VALUES.includes(weatherQuery) ? weatherQuery : 'fair';
let bearing = 249;
const bearingQuery = queryNumber('bearing');
if (bearingQuery !== null) bearing = clamp(Math.round(bearingQuery), 0, 359);
const lightQuery = QUERY.get('light');
let daylightId = normalizeDaylight(lightQuery);
let daylightTarget = getDaylight(daylightId);
let daylightFrom = daylightTarget;
let daylightShown = daylightTarget;
let daylightMix = 1;
const flagQuery = key => QUERY.get(key) === '1' || QUERY.get(key) === 'true';
const walkQuery = QUERY.get('walk');
const walkRequested = walkQuery === '1' || walkQuery === 'true';
const strollRequested = flagQuery('stroll');
const cinematicRequested = flagQuery('cinematic');
const walkPoseQuery = (() => {
  const pose = {};
  const x = queryNumber('wx'), z = queryNumber('wz'), yaw = queryNumber('wyaw'), pitch = queryNumber('wpitch');
  if (x !== null && z !== null) { pose.x = x; pose.z = z; }
  if (yaw !== null) pose.yaw = yaw;
  if (pitch !== null) pose.pitch = pitch;
  return Object.keys(pose).length ? pose : null;
})();
// Optional orbit view link: yaw, pitch, dist and target tx/ty/tz.
{
  const yaw = queryNumber('yaw'), pitch = queryNumber('pitch'), dist = queryNumber('dist');
  const tx = queryNumber('tx'), ty = queryNumber('ty'), tz = queryNumber('tz');
  if (yaw !== null) cameraState.desired.yaw = yaw;
  if (pitch !== null) cameraState.desired.pitch = clamp(pitch, 0.16, 1.46);
  if (dist !== null) cameraState.desired.dist = clamp(dist, 10, 75);
  if (tx !== null) cameraState.desired.tx = clamp(tx, -60, 60);
  if (ty !== null) cameraState.desired.ty = clamp(ty, -5, 30);
  if (tz !== null) cameraState.desired.tz = clamp(tz, -60, 60);
}
const peopleQuery = queryNumber('people');
const initialPeople = peopleQuery !== null
  ? clamp(Math.round(peopleQuery), 0, 40)
  : (world.settings.initialPopulation ? 8 : 0);
let lastWeatherSeed = world.seed;
let paused = reducedMotion;
let weather = createWeather();
let sim = new PeopleSim(world);
let ecosystem = placeEcosystem(world);
let tool = 'orbit';
let peopleMode = 'add';
let cinematic = false;
let activeStroke = null;
let gesture = null;
let spaceHeld = false;
let currentFps = 60;
let frameStamp = 0;
let started = false;

const pointer = { x: 0, y: 0, inside: false, pressure: 1, type: 'mouse' };
const activePointers = new Map();

const TOOL_INFO = {
  orbit: { label: 'Orbit', hint: 'Drag to orbit, scroll to zoom, middle-drag to pan.' },
  raise: { label: 'Raise', hint: 'Build hills with gentle, time-based strokes.' },
  lower: { label: 'Lower', hint: 'Carve valleys without sudden spikes.' },
  smooth: { label: 'Smooth', hint: 'Soften bumps toward an immutable stroke snapshot.' },
  flatten: { label: 'Flatten', hint: 'The stroke locks to the height where it begins.' },
  expand: { label: 'Expand Land', hint: 'Paint new beach and land out into the ocean.' },
  erode: { label: 'Erode', hint: 'Wear down ridges and gather material downhill.' },
  plant: { label: 'Paint Forest', hint: 'Paint a seed mask for pines, birch and broadleaf trees.' },
  clear: { label: 'Clear Vegetation', hint: 'Clear trees, grass, flowers and shrubs in the brush.' },
  people: { label: 'People', hint: 'Click to place an islander, drag to grow a small group.' },
  biome: { label: 'Biome', hint: 'Paint the selected biome into the island; borders blend into neighbours.' }
};
const TOOL_ORDER = ['orbit', 'raise', 'lower', 'smooth', 'flatten', 'expand', 'erode', 'plant', 'clear', 'people', 'biome'];

function createWeather() {
  return GroveWeather.createWeather({
    preset: weatherPreset, direction: bearing, seed: world.seed,
    transition: paused ? 0 : 0.6, flashes: false
  });
}

/* -------------------------------------------------------------------------- */
/* Terrain rendering                                                           */

const terrainGroup = new T.Group();
scene.add(terrainGroup);
const rainUniform = { value: new T.Vector2() };
const terrainMaterial = new T.MeshStandardMaterial({
  vertexColors: true, roughness: 0.94, metalness: 0, side: T.DoubleSide
});
// Terrain splat shader: biome vertex colors already carry blended grass/soil/frost;
// this adds glacier caustics on glacier-weighted ground (aBiome.x).
terrainMaterial.onBeforeCompile = shader => {
  shader.uniforms.rain = rainUniform;
  shader.vertexShader = 'attribute vec4 aBiome;\nvarying vec4 vBiome;\nvarying vec2 vGroundXZ;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>',
    '#include <begin_vertex>\n vBiome = aBiome; vGroundXZ = position.xz;'
  );
  shader.fragmentShader = 'varying vec4 vBiome;\nvarying vec2 vGroundXZ;\nuniform vec2 rain;\n' + shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
     {
       float c1 = sin(vGroundXZ.x * 2.6 + rain.y * 1.2 + sin(vGroundXZ.y * 2.1 + rain.y * 0.6));
       float c2 = sin(vGroundXZ.y * 3.1 - rain.y * 1.05 + sin(vGroundXZ.x * 1.9));
       float caustic = pow(max(0.0, c1 * c2), 2.0);
       diffuseColor.rgb += vBiome.x * vec3(0.28, 0.42, 0.62) * (caustic * 0.55 + 0.03);
     }`
  );
};
terrainMaterial.customProgramCacheKey = () => 'grove-terrain-biome';
const terrainMeshes = new Map();

const BIOME_COLORS = BIOMES.map(b => {
  const entry = {};
  for (const key of Object.keys(b.colors)) entry[key] = new T.Color(b.colors[key]);
  return entry;
});
const BIOME_INDEX = Object.fromEntries(BIOMES.map(b => [b.id, b.index]));
const SAVANNA_MIX = BIOME_INDEX.savanna, TUNDRA_MIX = BIOME_INDEX.tundra;
const GLACIER_MIX = BIOME_INDEX.glacier, VOID_MIX = BIOME_INDEX.void, SUNSTONE_MIX = BIOME_INDEX.sunstone;
const FROST_COLOR = new T.Color(0xeef6f8);
const DIRT_COLOR = new T.Color(0x9a8354);

const PALETTE = {
  sand: new T.Color(0xd9c68f),
  wetSand: new T.Color(0xb8a776),
  seabed: new T.Color(0x4a8174),
  deep: new T.Color(0x23545a),
  skirt: new T.Color(0x4b5545)
};
const _c1 = new T.Color(), _c2 = new T.Color();
const _mixA = new T.Color(), _mixB = new T.Color(), _mixC = new T.Color();

function mixBiomeColor(target, mix, key) {
  target.setRGB(0, 0, 0);
  for (let i = 0; i < BIOMES.length; i++) {
    const w = mix[i];
    if (!w) continue;
    const c = BIOME_COLORS[i][key] || BIOME_COLORS[i].grass;
    target.r += c.r * w; target.g += c.g * w; target.b += c.b * w;
  }
  return target;
}

function terrainColor(ix, iz, normal, mixArg) {
  const h = world.getHeightCell(ix, iz);
  const slope = world.slopeAtCell(ix, iz);
  const forest = world.getTreeCell(ix, iz);
  const cleared = world.getClearedCell(ix, iz);
  const x = ix * CELL, z = iz * CELL;
  const variation = hashCell(ix, iz, world.seed, 301);
  const patch = hashCell(Math.floor(ix / 5), Math.floor(iz / 5), world.seed, 302);

  if (h < 0) {
    const depth = smoothstep(0, 3.2, -h);
    _c1.copy(PALETTE.seabed).lerp(PALETTE.deep, depth);
    _c1.lerp(PALETTE.wetSand, (1 - smoothstep(0, 0.18, -h)) * 0.55);
    _c1.multiplyScalar(0.9 + variation * 0.16);
    return _c1;
  }
  const mix = mixArg || world.getBiomeMixCell(ix, iz);
  mixBiomeColor(_mixA, mix, 'grass');
  mixBiomeColor(_mixB, mix, 'grassDark');
  _c1.copy(_mixA).lerp(_mixB, patch * 0.55 + variation * 0.2);
  if (cleared > 0.5) { mixBiomeColor(_mixC, mix, 'cleared'); _c1.lerp(_mixC, 0.45); }
  if (forest > 0.5) { mixBiomeColor(_mixC, mix, 'forest'); _c1.lerp(_mixC, 0.62); }
  // Savanna: dry dirt patches show through the sparse cover.
  const savanna = mix[SAVANNA_MIX];
  if (savanna > 0.02) {
    const dirtPatch = hashCell(Math.floor(ix / 6), Math.floor(iz / 6), world.seed, 551);
    const dirt = smoothstep(0.36, 0.72, dirtPatch + (variation - 0.5) * 0.22) * savanna * (1 - 0.6 * smoothstep(0.35, 0.8, slope));
    if (dirt > 0.001) _c1.lerp(DIRT_COLOR, dirt * 0.86);
  }
  // Snowy Tundra: top-down frost mask on upward-facing normals.
  const tundra = mix[TUNDRA_MIX];
  if (tundra > 0.001) {
    const n = normal || world.normalAtCell(ix, iz);
    const frost = frostWeight(tundra, n.y, BIOMES[TUNDRA_MIX].frostThreshold ?? 0.45) * (0.62 + 0.3 * patch);
    if (frost > 0.001) _c1.lerp(FROST_COLOR, frost);
  }
  const shore = 1 - smoothstep(0.1, 0.62, h + (variation - 0.5) * 0.12);
  mixBiomeColor(_mixC, mix, 'sand');
  _c1.lerp(_mixC, shore);
  const rockWeight = smoothstep(1.4, 2.4, slope + (variation - 0.5) * 0.16) * smoothstep(0.08, 0.4, h);
  mixBiomeColor(_mixC, mix, 'rock');
  _c1.lerp(_mixC, rockWeight * 0.88);
  _c1.multiplyScalar(0.88 + variation * 0.2 + Math.sin((x + z) * 0.35 + world.seed) * 0.025);
  return _c1;
}

function buildChunkGeometry(chunk) {
  const S = CHUNK_CELLS + 1;
  const topCount = S * S;
  const ring = [];
  for (let lx = 0; lx < S; lx++) ring.push(lx);
  for (let lz = 1; lz < S; lz++) ring.push(lz * S + S - 1);
  for (let lx = S - 2; lx >= 0; lx--) ring.push((S - 1) * S + lx);
  for (let lz = S - 2; lz >= 1; lz--) ring.push(lz * S);
  const vertexCount = topCount + ring.length;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const biomeAttr = new Float32Array(vertexCount * 4);
  const indices = [];
  const baseIx = chunk.cx * CHUNK_CELLS, baseIz = chunk.cz * CHUNK_CELLS;

  for (let lz = 0; lz < S; lz++) {
    for (let lx = 0; lx < S; lx++) {
      const ix = baseIx + lx, iz = baseIz + lz;
      const i = lz * S + lx;
      const y = world.getHeightCell(ix, iz);
      positions[i * 3] = ix * CELL;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = iz * CELL;
      const n = world.normalAtCell(ix, iz);
      normals[i * 3] = n.x; normals[i * 3 + 1] = n.y; normals[i * 3 + 2] = n.z;
      const mix = world.getBiomeMixCell(ix, iz);
      const c = terrainColor(ix, iz, n, mix);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      // aBiome: glacier caustic weight, void, sunstone, tundra frost weights
      biomeAttr[i * 4] = mix[GLACIER_MIX];
      biomeAttr[i * 4 + 1] = mix[VOID_MIX];
      biomeAttr[i * 4 + 2] = mix[SUNSTONE_MIX];
      biomeAttr[i * 4 + 3] = mix[TUNDRA_MIX];
    }
  }
  for (let lz = 0; lz < CHUNK_CELLS; lz++) {
    for (let lx = 0; lx < CHUNK_CELLS; lx++) {
      const a = lz * S + lx, b = a + 1, c = a + S, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Skirt hides any seam at chunk borders and keeps exposed edges closed.
  const skirtDepth = 2.4;
  const ringTop = [];
  for (let k = 0; k < ring.length; k++) {
    const top = ring[k];
    const bottom = topCount + k;
    ringTop.push(top);
    positions[bottom * 3] = positions[top * 3];
    positions[bottom * 3 + 1] = positions[top * 3 + 1] - skirtDepth;
    positions[bottom * 3 + 2] = positions[top * 3 + 2];
    normals[bottom * 3] = normals[top * 3] * 0.5;
    normals[bottom * 3 + 1] = 0.2;
    normals[bottom * 3 + 2] = normals[top * 3 + 2] * 0.5;
    colors[bottom * 3] = PALETTE.skirt.r; colors[bottom * 3 + 1] = PALETTE.skirt.g; colors[bottom * 3 + 2] = PALETTE.skirt.b;
  }
  for (let k = 0; k < ring.length; k++) {
    const next = (k + 1) % ring.length;
    const t0 = ringTop[k], t1 = ringTop[next];
    const b0 = topCount + k, b1 = topCount + next;
    indices.push(t0, b0, b1, t0, b1, t1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new T.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  geometry.setAttribute('aBiome', new T.BufferAttribute(biomeAttr, 4));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

function syncTerrain(force = false) {
  const dirty = world.consumeDirty();
  const full = force || dirty.full;
  if (full) {
    for (const [key, entry] of [...terrainMeshes]) {
      if (!world.chunks.has(key)) {
        terrainGroup.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        terrainMeshes.delete(key);
      }
    }
  }
  const keys = full ? [...world.chunks.keys()] : dirty.keys;
  let built = 0;
  for (const key of keys) {
    const chunk = world.chunks.get(key);
    const entry = terrainMeshes.get(key);
    if (!chunk) {
      if (entry) {
        terrainGroup.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        terrainMeshes.delete(key);
      }
      continue;
    }
    const geometry = buildChunkGeometry(chunk);
    if (entry) {
      entry.mesh.geometry.dispose();
      entry.mesh.geometry = geometry;
    } else {
      const mesh = new T.Mesh(geometry, terrainMaterial);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      terrainGroup.add(mesh);
      terrainMeshes.set(key, { mesh, cx: chunk.cx, cz: chunk.cz });
    }
    built++;
  }
  if (built || full) renderer.shadowMap.needsUpdate = true;
}

/* -------------------------------------------------------------------------- */
/* Water                                                                       */

const waterMaterial = new T.MeshStandardMaterial({
  color: 0x3e97a6, roughness: 0.3, metalness: 0.04, transparent: true, opacity: 0.91, depthWrite: false
});
waterMaterial.onBeforeCompile = shader => {
  shader.uniforms.rain = rainUniform;
  shader.vertexShader = 'varying vec2 sea;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\n sea=position.xz;'
  );
  shader.fragmentShader = 'varying vec2 sea; uniform vec2 rain;\n' + shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
     float wave=sin(sea.x*2.8+sea.y*8.+sin(sea.x*4.+rain.y)+rain.y*1.4);
     diffuseColor.rgb+=.018*wave+.07*smoothstep(.93,1.,wave)*max(0.,sin(sea.y*4.+sea.x));
     vec2 rp=sea*2.5;
     vec2 rcell=floor(rp);
     float rage=fract(rain.y*1.6+fract(sin(dot(rcell,vec2(37.,91.)))*4157.));
     float ring=abs(length(fract(rp)-.5)-rage*.48);
     diffuseColor.rgb+=rain.x*(1.-smoothstep(.01,.05,ring))*(1.-rage)*.30;`
  );
};
const oceanFloor = new T.Mesh(
  new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2),
  new T.MeshStandardMaterial({ color: 0x23545a, roughness: 0.96, metalness: 0 })
);
oceanFloor.position.y = -5.98;
oceanFloor.receiveShadow = true;
scene.add(oceanFloor);
const water = new T.Mesh(new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), waterMaterial);
water.position.y = WATER_LEVEL;
water.receiveShadow = true;
water.renderOrder = -1;
scene.add(water);

/* -------------------------------------------------------------------------- */
/* Ecosystem                                                                   */

const vegGeos = buildVegetationGeometries();
const breeze = { value: new T.Vector3() };
const voidRippleA = { value: new T.Vector4(0, 0, 0, 0) };
const voidRippleB = { value: new T.Vector4(0, 0, 0, 0) };
const VOID_COLORS = BIOMES[BIOME_INDEX.void].iridescence.map(hex => new T.Color(hex));
const swayMaterials = [];
function registerSway(mat) { if (!swayMaterials.includes(mat)) swayMaterials.push(mat); return mat; }

function makeMetalEnvironment() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 32);
  g.addColorStop(0, '#fff1d6');
  g.addColorStop(0.45, '#ffc27a');
  g.addColorStop(0.56, '#b96a32');
  g.addColorStop(1, '#2a1a12');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 32);
  const tex = new T.CanvasTexture(c);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
const metalEnv = makeMetalEnvironment();

function makeSwayMaterial(height, strength, doubleSided = false, options = {}) {
  const mat = new T.MeshStandardMaterial({
    vertexColors: true, flatShading: true,
    roughness: options.roughness ?? 0.9, metalness: options.metalness ?? 0,
    transparent: Boolean(options.transparent), opacity: options.opacity ?? 1,
    depthWrite: options.depthWrite ?? true,
    emissive: options.emissive ?? 0x000000, emissiveIntensity: options.emissiveIntensity ?? 0,
    envMap: options.envMap || null, envMapIntensity: options.envMapIntensity ?? 1,
    side: doubleSided ? T.DoubleSide : T.FrontSide
  });
  const voidShader = options.void === true;
  const glacierShader = options.glacier === true;
  mat.userData.sway = { height, strength };
  mat.onBeforeCompile = shader => {
    shader.uniforms.breeze = breeze;
    shader.uniforms.uSwayHeight = { value: height };
    shader.uniforms.uSwayStrength = { value: strength };
    if (voidShader) {
      shader.uniforms.rain = rainUniform;
      shader.uniforms.uRippleA = voidRippleA;
      shader.uniforms.uRippleB = voidRippleB;
      shader.uniforms.uIriA = { value: VOID_COLORS[0] };
      shader.uniforms.uIriB = { value: VOID_COLORS[1] };
      shader.uniforms.uIriC = { value: VOID_COLORS[2] };
    }
    if (glacierShader) shader.uniforms.uSubsurface = { value: options.subsurface ?? 0.6 };
    let vertexHead = 'uniform vec3 breeze; uniform float uSwayHeight; uniform float uSwayStrength;\n';
    if (voidShader) vertexHead += 'varying vec3 vGroveWorld;\n';
    let begin = `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vec3 groveOrigin = vec3(instanceMatrix[3].x, instanceMatrix[3].y, instanceMatrix[3].z);
         float groveInstScale = length(instanceMatrix[1].xyz);
       #else
         vec3 groveOrigin = vec3(0.0);
         float groveInstScale = 1.0;
       #endif
       float groveHeightWorld = position.y * groveInstScale;
       float groveH = clamp(groveHeightWorld / uSwayHeight, 0.0, 1.6);
       float groveWave = 0.55 + 0.45 * sin(breeze.z * 1.6 + groveOrigin.x * .55 + groveOrigin.z * .72);
       float groveSway = uSwayStrength * groveH * groveH * clamp(groveInstScale, 0.45, 1.8);
       transformed.x += breeze.x * groveWave * groveSway;
       transformed.z += breeze.y * groveWave * groveSway;`;
    if (voidShader) {
      begin += `
       #ifdef USE_INSTANCING
         vec4 groveWorld4 = modelMatrix * instanceMatrix * vec4(position, 1.0);
       #else
         vec4 groveWorld4 = modelMatrix * vec4(position, 1.0);
       #endif
       vGroveWorld = groveWorld4.xyz;`;
    }
    shader.vertexShader = vertexHead + shader.vertexShader.replace('#include <begin_vertex>', begin);
    if (voidShader) {
      shader.fragmentShader = 'uniform vec3 uIriA; uniform vec3 uIriB; uniform vec3 uIriC;\nuniform vec4 uRippleA; uniform vec4 uRippleB;\nvarying vec3 vGroveWorld;\nuniform vec2 rain;\n' + shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         {
           vec3 gView = normalize(vViewPosition);
           float fres = pow(1.0 - clamp(abs(dot(normalize(normal), gView)), 0.0, 1.0), 1.7);
           float b1 = smoothstep(0.08, 0.55, fres + 0.18 * sin(vGroveWorld.y * 4.0 + vGroveWorld.x * 1.3 + rain.y * 0.55));
           float b2 = smoothstep(0.55, 0.95, fres + 0.16 * sin(vGroveWorld.z * 2.1 - vGroveWorld.y * 3.0 + rain.y * 0.4));
           vec3 irid = mix(uIriA, uIriB, b1);
           irid = mix(irid, uIriC, b2);
           totalEmissiveRadiance += irid * (0.24 + fres * 1.35);
           float dA = distance(vGroveWorld.xz, uRippleA.xy);
           float dB = distance(vGroveWorld.xz, uRippleB.xy);
           float tA = (1.0 - smoothstep(0.0, 1.5, dA)) * uRippleA.z;
           float tB = (1.0 - smoothstep(0.0, 1.5, dB)) * uRippleB.z;
           float ripple = max(tA, tB);
           totalEmissiveRadiance += mix(uIriA, uIriC, 0.5 + 0.5 * sin(rain.y * 5.0 + vGroveWorld.x * 2.4 + vGroveWorld.z * 1.7)) * ripple * (0.35 + 0.9 * (1.0 - smoothstep(0.0, 0.8, max(dA, dB))));
         }`
      );
    } else if (glacierShader) {
      shader.fragmentShader = 'uniform float uSubsurface;\n' + shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         {
           vec3 gView = normalize(vViewPosition);
           float gRim = pow(1.0 - clamp(abs(dot(normalize(normal), gView)), 0.0, 1.0), 2.2);
           totalEmissiveRadiance += vec3(0.42, 0.58, 1.0) * gRim * uSubsurface * 0.45;
         }`
      );
    }
  };
  mat.customProgramCacheKey = () => 'grove-sway-v2-' + height + '-' + strength + '-' + (doubleSided ? 1 : 0) + '-' + (options.cacheKey || 'plain');
  return mat;
}

const materials = {
  tree: registerSway(makeSwayMaterial(1.8, 0.032, false, { cacheKey: 'tree' })),
  bush: registerSway(makeSwayMaterial(0.55, 0.018, false, { cacheKey: 'bush' })),
  flower: registerSway(makeSwayMaterial(0.36, 0.03, true, { cacheKey: 'flower' })),
  rock: new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 })
};
const groundMaterials = new Map();
function syncGlacierGlow(mat) {
  if (!mat) return;
  const spec = materialSpecFor('glacier', { clouds: weather.state?.clouds ?? 0, preset: weatherPreset });
  mat.emissiveIntensity = spec.emissiveIntensity;
}
function groundMaterialFor(biomeId) {
  let mat = groundMaterials.get(biomeId);
  if (mat) return mat;
  const b = getBiome(biomeId);
  const spec = materialSpecFor(b, weatherPreset);
  mat = makeSwayMaterial(0.5, 0.055 * (b.sway ?? 1), true, {
    roughness: spec.roughness,
    metalness: spec.metalness,
    transparent: spec.transparent,
    opacity: spec.opacity,
    depthWrite: !spec.transparent,
    emissive: spec.emissive || 0x000000,
    emissiveIntensity: spec.emissiveIntensity,
    envMap: biomeId === 'sunstone' ? metalEnv : null,
    envMapIntensity: 1.35,
    void: biomeId === 'void',
    glacier: biomeId === 'glacier',
    subsurface: spec.subsurface ?? 0,
    cacheKey: 'ground-' + biomeId
  });
  mat.userData.biomeId = biomeId;
  registerSway(mat);
  groundMaterials.set(biomeId, mat);
  if (biomeId === 'glacier') syncGlacierGlow(mat);
  return mat;
}

const pools = new Map();
const growthActive = [];
const births = new Map();

function ensurePool(key, geometry, material, needed, options = {}) {
  let pool = pools.get(key);
  if (pool && pool.capacity >= needed) return pool;
  if (pool) {
    scene.remove(pool.mesh);
    pool.mesh.dispose();
  }
  const capacity = Math.max(24, Math.ceil(Math.max(1, needed) * 1.35));
  const mesh = new T.InstancedMesh(geometry, material, capacity);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = Boolean(options.shadow);
  mesh.receiveShadow = Boolean(options.receive);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.name = key;
  scene.add(mesh);
  pool = { key, mesh, capacity, geometry, material };
  pools.set(key, pool);
  return pool;
}

const TINTS = {
  tree: [0xffffff, 0xf7f5e8, 0xecf4e2, 0xfff4e1, 0xe9f1ec],
  rock: [0xffffff, 0xf0efe9, 0xe2e2dc, 0xf5f1e6],
  grass: [0xffffff, 0xf6f7dc, 0xe7f2c8, 0xfff5d6, 0xdfeecf]
};
const NOMINAL_HEIGHT = {
  grass: 0.36, tuft: 0.24, fern: 0.56, shrub: 0.42, vine: 0.1, petal: 0.03,
  reed: 0.62, dryStalk: 0.6, sedge: 0.2, evergreen: 0.55, cattail: 0.58,
  moss: 0.2, lilypad: 0.12, crystal: 0.6, sunreed: 0.58, succulent: 0.22, icereed: 0.56
};
const _dummy = new T.Object3D();
const _color = new T.Color();

function poolSpec(kind, p) {
  const biome = p.leafBiome || p.biome || DEFAULT_BIOME;
  switch (kind) {
    case 'pines':
      return {
        key: `pine-${biome}-${p.variant}`, geometry: vegGeos.tree('pine', p.variant, biome),
        material: materials.tree, shadow: true, receive: true,
        tintHex: p.tintHex ?? null, tint: TINTS.tree[p.tint % TINTS.tree.length],
        scale: [p.scale, p.scale, p.scale], rotX: 0, rotZ: 0
      };
    case 'deciduous':
      return {
        key: `deciduous-${biome}`, geometry: vegGeos.tree('deciduous', 0, biome),
        material: materials.tree, shadow: true, receive: true,
        tintHex: p.tintHex ?? null, tint: TINTS.tree[p.tint % TINTS.tree.length],
        scale: [p.scale, p.scale, p.scale], rotX: 0, rotZ: 0
      };
    case 'birch':
      return {
        key: `birch-${biome}`, geometry: vegGeos.tree('birch', 0, biome),
        material: materials.tree, shadow: true, receive: true,
        tintHex: p.tintHex ?? null, tint: TINTS.tree[p.tint % TINTS.tree.length],
        scale: [p.scale, p.scale, p.scale], rotX: 0, rotZ: 0
      };
    case 'bushes':
      return {
        key: `bush-${biome}-${p.variant}`, geometry: vegGeos.bush(p.variant, biome),
        material: materials.bush, shadow: true, receive: true,
        tintHex: p.tintHex ?? null, tint: TINTS.tree[p.tint % TINTS.tree.length],
        scale: [p.scale, p.scale, p.scale], rotX: 0, rotZ: 0
      };
    case 'rocks':
      return {
        key: `rock-${p.variant}`, geometry: vegGeos.rock[p.variant], material: materials.rock,
        shadow: true, receive: true, tintHex: p.tintHex ?? null,
        tint: TINTS.rock[p.tint % TINTS.rock.length],
        scale: [p.scale, p.scale, p.scale], rotX: p.rotX, rotZ: p.rotZ
      };
    case 'ground': {
      const species = p.species || 'grass';
      const biomeId = p.biome || DEFAULT_BIOME;
      const flat = species === 'petal' || species === 'lilypad' || species === 'moss';
      const sy = flat ? 1 : clamp((p.height || 0.36) / (NOMINAL_HEIGHT[species] || 0.36), 0.55, 1.6);
      const sx = flat ? 1 : p.scale * 0.85;
      return {
        key: `ground-${species}-${biomeId}`, geometry: vegGeos.ground(species),
        material: groundMaterialFor(biomeId), shadow: false, receive: true,
        tintHex: p.tintHex ?? null, tint: 0xffffff,
        scale: [sx, sy, sx], rotX: 0, rotZ: 0
      };
    }
    case 'flowers':
      return {
        key: `flower-${biome}`, geometry: vegGeos.flowerHead, material: materials.flower,
        shadow: false, receive: true, tintHex: p.tintHex ?? p.color, tint: p.color,
        scale: [p.scale * 0.95, p.scale * 0.95, p.scale * 0.95], rotX: 0, rotZ: 0
      };
    case 'flowerStem':
      return {
        key: 'flower-stem', geometry: vegGeos.flowerStem, material: materials.flower,
        shadow: false, receive: true, tintHex: null, tint: null,
        scale: [p.scale * 0.95, p.scale * 0.95, p.scale * 0.95], rotX: 0, rotZ: 0
      };
    default: return null;
  }
}

function growthFactor(entry, now) {
  const t = clamp((now - entry.birth - entry.delay) / entry.duration, 0, 1);
  return t * t * (3 - 2 * t);
}
function setInstanceMatrix(entry, factor) {
  _dummy.position.set(entry.x, entry.y, entry.z);
  _dummy.rotation.set(entry.rotX, entry.rotY, entry.rotZ);
  _dummy.scale.set(entry.sx * factor, entry.sy * factor, entry.sz * factor);
  _dummy.updateMatrix();
  entry.mesh.setMatrixAt(entry.index, _dummy.matrix);
}

function rebuildEcosystem(options = {}) {
  const now = performance.now() / 1000;
  const animate = options.animate !== false && !(options.instant === true);
  const instant = options.instant === true;
  ecosystem = placeEcosystem(world);
  sim.setObstacles(ecosystem);

  const placementsByKind = [
    ['pines', ecosystem.pines], ['deciduous', ecosystem.deciduous], ['birch', ecosystem.birch],
    ['bushes', ecosystem.bushes], ['rocks', ecosystem.rocks], ['ground', ecosystem.ground],
    ['flowers', ecosystem.flowers], ['flowerStem', ecosystem.flowers]
  ];
  const nextKeys = new Set();
  for (const [kind, list] of placementsByKind) for (const p of list) {
    if (kind === 'flowers') { nextKeys.add(p.key + ':head'); nextKeys.add(p.key + ':stem'); }
    else nextKeys.add(p.key);
  }
  for (const key of [...births.keys()]) if (!nextKeys.has(key)) births.delete(key);
  for (const key of nextKeys) {
    if (instant) births.set(key, now - 30);
    else if (!births.has(key)) births.set(key, now);
  }

  // Count required capacity per pool, then fill deterministically.
  const buckets = new Map();
  for (const [kind, list] of placementsByKind) {
    for (const p of list) {
      const spec = poolSpec(kind, p);
      if (!spec) continue;
      let bucket = buckets.get(spec.key);
      if (!bucket) { bucket = { spec, items: [] }; buckets.set(spec.key, bucket); }
      bucket.items.push({ p, kind, spec });
    }
  }
  for (const [key, pool] of pools) {
    if (!bucketHas(buckets, key)) pool.mesh.count = 0;
  }
  growthActive.length = 0;
  const touchedMeshes = new Set();

  for (const [key, bucket] of buckets) {
    const { spec, items } = bucket;
    const pool = ensurePool(key, spec.geometry, spec.material, items.length, { shadow: spec.shadow, receive: spec.receive });
    pool.mesh.count = 0;
    for (const { p, kind } of items) {
      const index = pool.mesh.count++;
      const suffix = kind === 'flowers' ? ':head' : kind === 'flowerStem' ? ':stem' : '';
      const birthKey = p.key + suffix;
      const birth = births.get(birthKey) ?? now;
      let keySalt = 515;
      for (let ci = 0; ci < key.length; ci++) keySalt = (keySalt * 31 + key.charCodeAt(ci)) | 0;
      const seedHash = hashCell(Math.round(p.x * 4), Math.round(p.z * 4), world.seed, keySalt);
      const quick = kind === 'ground' || kind === 'flowers' || kind === 'flowerStem';
      const delay = quick ? seedHash * 0.22 : seedHash * 0.16;
      const duration = quick ? 0.62 : 0.78;
      const entry = {
        pool, mesh: pool.mesh, index, birth, delay, duration,
        x: p.x, y: p.y, z: p.z, rotX: spec.rotX, rotY: p.rot, rotZ: spec.rotZ,
        sx: spec.scale[0], sy: spec.scale[1], sz: spec.scale[2]
      };
      const factor = animate ? growthFactor(entry, now) : 1;
      setInstanceMatrix(entry, factor);
      // Ecosystem tints already include deterministic ±5% hue/value jitter.
      const tintHex = spec.tintHex != null ? spec.tintHex : spec.tint;
      if (tintHex != null) {
        _color.setHex(tintHex);
        pool.mesh.setColorAt(index, _color);
      }
      if (animate && birth + delay + duration > now + 0.001) growthActive.push(entry);
    }
    touchedMeshes.add(pool.mesh);
  }
  for (const mesh of touchedMeshes) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  renderer.shadowMap.needsUpdate = true;
  updateStatus();
}

function bucketHas(buckets, key) { return buckets.has(key); }

function updateGrowth(now) {
  if (!growthActive.length) return;
  const touched = new Set();
  for (let i = growthActive.length - 1; i >= 0; i--) {
    const entry = growthActive[i];
    const f = growthFactor(entry, now);
    setInstanceMatrix(entry, f);
    touched.add(entry.mesh);
    if (now >= entry.birth + entry.delay + entry.duration) growthActive.splice(i, 1);
  }
  for (const mesh of touched) mesh.instanceMatrix.needsUpdate = true;
  if (frameStamp % 2 === 0) renderer.shadowMap.needsUpdate = true;
}

function finishGrowth() {
  if (!growthActive.length) return;
  const touched = new Set();
  for (const entry of growthActive) {
    setInstanceMatrix(entry, 1);
    touched.add(entry.mesh);
  }
  for (const mesh of touched) mesh.instanceMatrix.needsUpdate = true;
  growthActive.length = 0;
  renderer.shadowMap.needsUpdate = true;
}

/* -------------------------------------------------------------------------- */
/* People rendering                                                            */

const peopleGeos = buildPeopleGeometries();
const peopleMaterial = new T.MeshStandardMaterial({
  color: 0xffffff, flatShading: true, roughness: 0.9, metalness: 0
});
const personPools = {
  torso: new T.InstancedMesh(peopleGeos.torso, peopleMaterial, PEOPLE_LIMITS.max),
  head: new T.InstancedMesh(peopleGeos.head, peopleMaterial, PEOPLE_LIMITS.max),
  hair: new T.InstancedMesh(peopleGeos.hair, peopleMaterial, PEOPLE_LIMITS.max),
  legL: new T.InstancedMesh(peopleGeos.leg, peopleMaterial, PEOPLE_LIMITS.max),
  legR: new T.InstancedMesh(peopleGeos.leg, peopleMaterial, PEOPLE_LIMITS.max),
  armL: new T.InstancedMesh(peopleGeos.arm, peopleMaterial, PEOPLE_LIMITS.max),
  armR: new T.InstancedMesh(peopleGeos.arm, peopleMaterial, PEOPLE_LIMITS.max)
};
for (const [key, mesh] of Object.entries(personPools)) {
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.name = 'person-' + key;
  scene.add(mesh);
}
const _pQ = { yaw: new T.Quaternion(), part: new T.Quaternion(), final: new T.Quaternion(), up: new T.Vector3(0, 1, 0), v: new T.Vector3(), e: new T.Euler(), m: new T.Matrix4(), s: new T.Vector3(), c: new T.Color() };

function setPersonPart(mesh, index, px, py, pz, lx, ly, lz, yaw, rx, rz, scale, colorHex) {
  const t = _pQ;
  t.e.set(rx, 0, rz);
  t.part.setFromEuler(t.e);
  t.yaw.setFromAxisAngle(t.up, yaw);
  t.final.multiplyQuaternions(t.yaw, t.part);
  t.v.set(lx, ly, lz).applyQuaternion(t.yaw);
  t.v.set(px + t.v.x * scale, py + t.v.y * scale, pz + t.v.z * scale);
  t.s.setScalar(scale);
  t.m.compose(t.v, t.final, t.s);
  mesh.setMatrixAt(index, t.m);
  if (colorHex !== undefined) {
    t.c.setHex(colorHex);
    mesh.setColorAt(index, t.c);
  }
}

function updatePeopleMeshes(now) {
  const list = sim.people;
  const n = Math.min(list.length, PEOPLE_LIMITS.max);
  const poolsList = Object.values(personPools);
  for (const mesh of poolsList) mesh.count = n;
  for (let i = 0; i < n; i++) {
    const p = list[i];
    const grow = smoothstep(0, 0.38, p.age);
    const s = p.scale * (0.04 + 0.96 * grow);
    const y = world.heightAt(p.x, p.z) + 0.004;
    const outfit = OUTFITS[p.look[0] % OUTFITS.length];
    const pants = OUTFITS[p.look[1] % OUTFITS.length];
    const skin = SKINS[p.look[2] % SKINS.length];
    const hair = HAIRS[p.look[3] % HAIRS.length];
    const walk = p.state === 'walk';
    const rest = p.state === 'rest';
    const social = p.state === 'social';
    const bob = walk ? Math.abs(Math.sin(p.phase)) * 0.018 : (rest ? 0 : Math.sin(p.phase) * 0.006);
    const drop = rest ? -0.115 : 0;
    const swing = walk ? Math.sin(p.phase) * 0.62 : 0;
    const legL = rest ? 1.28 : swing;
    const legR = rest ? 1.28 : -swing;
    const armL = rest ? 0.22 : -swing * 0.82;
    const armR = rest ? 0.22 : swing * 0.82;
    const armLZ = rest ? -0.35 : -0.1;
    const armRZ = social ? 2.05 + Math.sin(p.phase * 4) * 0.25 : (rest ? 0.35 : 0.1);
    const rootY = y;
    setPersonPart(personPools.torso, i, p.x, rootY, p.z, 0, bob + drop, 0, p.yaw, rest ? -0.12 : 0, 0, s, outfit.shirt);
    setPersonPart(personPools.head, i, p.x, rootY, p.z, 0, 0.555 + bob + drop, 0, p.yaw, rest ? 0.08 : 0, 0, s, skin);
    setPersonPart(personPools.hair, i, p.x, rootY, p.z, 0, 0.56 + bob + drop, 0, p.yaw, rest ? 0.08 : 0, 0, s, hair);
    setPersonPart(personPools.legL, i, p.x, rootY, p.z, -0.052, 0.25 + drop, 0, p.yaw, legL, 0, s, pants.pants);
    setPersonPart(personPools.legR, i, p.x, rootY, p.z, 0.052, 0.25 + drop, 0, p.yaw, legR, 0, s, pants.pants);
    setPersonPart(personPools.armL, i, p.x, rootY, p.z, -0.132, 0.452 + bob + drop, 0, p.yaw, armL, armLZ, s, outfit.shirt);
    setPersonPart(personPools.armR, i, p.x, rootY, p.z, 0.132, 0.452 + bob + drop, 0, p.yaw, armR, armRZ, s, outfit.shirt);
  }
  for (const mesh of poolsList) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  void now;
}

/* -------------------------------------------------------------------------- */
/* Brush preview                                                               */

const previewGroup = new T.Group();
scene.add(previewGroup);
const PREVIEW_SEG = 64, PREVIEW_RINGS = 5;
const previewDiscGeo = new T.BufferGeometry();
const previewPositions = new Float32Array(PREVIEW_SEG * PREVIEW_RINGS * 3);
const previewIndices = [];
for (let r = 0; r < PREVIEW_RINGS - 1; r++) {
  for (let i = 0; i < PREVIEW_SEG; i++) {
    const j = (i + 1) % PREVIEW_SEG;
    const a = r * PREVIEW_SEG + i, b = r * PREVIEW_SEG + j;
    const c = (r + 1) * PREVIEW_SEG + i, d = (r + 1) * PREVIEW_SEG + j;
    previewIndices.push(a, c, b, b, c, d);
  }
}
previewDiscGeo.setAttribute('position', new T.BufferAttribute(previewPositions, 3));
previewDiscGeo.setIndex(previewIndices);
previewDiscGeo.computeBoundingSphere();
const previewDisc = new T.Mesh(previewDiscGeo, new T.MeshBasicMaterial({
  color: 0xffe7a0, transparent: true, opacity: 0.14, depthWrite: false, side: T.DoubleSide,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
}));
previewDisc.frustumCulled = false;
previewDisc.renderOrder = 15;
previewGroup.add(previewDisc);

function makePreviewLine(color, opacity) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(PREVIEW_SEG * 3), 3));
  const line = new T.LineLoop(g, new T.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false }));
  line.frustumCulled = false;
  line.renderOrder = 20;
  previewGroup.add(line);
  return line;
}
const previewOutline = makePreviewLine(0xfff1be, 0.96);
const previewInner = makePreviewLine(0xffffff, 0.42);
previewGroup.visible = false;

function updatePreview(target) {
  if (!target || tool === 'orbit' || cinematic) { previewGroup.visible = false; return; }
  const radius = world.settings.radius;
  const hardness = world.settings.hardness;
  const flatWater = target.water || (tool === 'expand' && world.heightAt(target.x, target.z) < 0.03);
  const discPos = previewDiscGeo.attributes.position.array;
  for (let r = 0; r < PREVIEW_RINGS; r++) {
    const rr = (r / (PREVIEW_RINGS - 1)) * radius;
    for (let i = 0; i < PREVIEW_SEG; i++) {
      const a = (i / PREVIEW_SEG) * TAU;
      const x = target.x + Math.cos(a) * rr, z = target.z + Math.sin(a) * rr;
      const idx = (r * PREVIEW_SEG + i) * 3;
      discPos[idx] = x;
      discPos[idx + 1] = flatWater ? WATER_LEVEL + 0.035 : Math.max(world.heightAt(x, z) + 0.055, 0.045);
      discPos[idx + 2] = z;
    }
  }
  previewDiscGeo.attributes.position.needsUpdate = true;
  previewDiscGeo.computeBoundingSphere();
  const outline = previewOutline.geometry.attributes.position.array;
  const inner = previewInner.geometry.attributes.position.array;
  const innerR = radius * clamp(hardness, 0.04, 0.96);
  for (let i = 0; i < PREVIEW_SEG; i++) {
    const a = (i / PREVIEW_SEG) * TAU;
    for (const [arr, rr] of [[outline, radius], [inner, innerR]]) {
      const x = target.x + Math.cos(a) * rr, z = target.z + Math.sin(a) * rr;
      arr[i * 3] = x;
      arr[i * 3 + 1] = flatWater ? WATER_LEVEL + 0.075 : Math.max(world.heightAt(x, z) + 0.095, 0.075);
      arr[i * 3 + 2] = z;
    }
  }
  previewOutline.geometry.attributes.position.needsUpdate = true;
  previewInner.geometry.attributes.position.needsUpdate = true;
  previewOutline.geometry.computeBoundingSphere();
  previewInner.geometry.computeBoundingSphere();
  previewInner.visible = hardness > 0.06;
  previewGroup.visible = true;
}

/* -------------------------------------------------------------------------- */
/* Weather particles                                                           */

const drops = new T.BufferGeometry();
const dropPositions = new Float32Array(2200 * 3);
for (let i = 0; i < dropPositions.length; i += 3) {
  const idx = i / 3;
  dropPositions[i] = (hashCell(idx, 1, 7, 1) - 0.5) * 24;
  dropPositions[i + 1] = (hashCell(idx, 2, 7, 2) - 0.5) * 24;
  dropPositions[i + 2] = (hashCell(idx, 3, 7, 3) - 0.5) * 24;
}
drops.setAttribute('position', new T.BufferAttribute(dropPositions, 3));
const particles = new T.Points(drops, new T.PointsMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
particles.frustumCulled = false;
scene.add(particles);

const waterBase = new T.Color(0x3e97a6);
let starOpacityShown = 0;
let lastHeavySun = -1;
const _skyTop = new T.Color(), _skyHorizon = new T.Color(), _cloudColor = new T.Color();
function syncWeatherVisuals(s) {
  breeze.value.set(s.windX, s.windZ, s.time * 3);
  rainUniform.value.set(s.rain, s.time);
  const d = daylightShown;
  const cloud = s.clouds * 0.83;
  _cloudColor.set(d.cloud);
  _skyTop.set(d.skyTop).lerp(_cloudColor, cloud * 0.9);
  _skyHorizon.set(d.skyHorizon).lerp(_cloudColor, cloud);
  paintSky('#' + _skyTop.getHexString(), '#' + _skyHorizon.getHexString());
  scene.fog.color.copy(_skyHorizon);
  scene.fog.density = d.fogBase + s.fog * 0.032;
  sun.color.set(d.sunColor);
  sun.intensity = Math.max(0.12, d.sunIntensity - d.sunCloudDim * s.clouds);
  hemi.color.set(d.hemiSky);
  hemi.groundColor.set(d.hemiGround);
  hemi.intensity = d.hemiIntensity;
  renderer.toneMappingExposure = d.exposure;
  waterMaterial.color.copy(waterBase).multiplyScalar(d.waterScale);
  waterMaterial.roughness = 0.26 + 0.42 * s.rain;
  terrainMaterial.color.setScalar(1 - 0.2 * s.wetness);
  for (const mat of swayMaterials) mat.color.setScalar(1 - 0.08 * s.wetness);
  for (const mat of groundMaterials.values()) if (mat.userData.biomeId === 'glacier') syncGlacierGlow(mat);
  particles.material.size = 0.04 + 0.065 * s.snow;
  const count = Math.floor(2200 * Math.max(s.rain, s.snow));
  drops.setDrawRange(0, count);
  particles.visible = count > 0;
  starOpacityShown = clamp(d.stars * (1 - s.clouds * 0.7), 0, 1);
  stars.material.opacity = starOpacityShown;
  stars.visible = starOpacityShown > 0.015;
}
syncWeatherVisuals(weather.state);

/* -------------------------------------------------------------------------- */
/* Per-biome ambient particles                                                 */

const AMBIENT_MAX = 160;
const AMBIENT_SPAN = 11;
const ambientGeometry = new T.BufferGeometry();
const ambientPositions = new Float32Array(AMBIENT_MAX * 3);
const ambientColors = new Float32Array(AMBIENT_MAX * 3);
ambientGeometry.setAttribute('position', new T.BufferAttribute(ambientPositions, 3));
ambientGeometry.setAttribute('color', new T.BufferAttribute(ambientColors, 3));
const ambientMaterial = new T.PointsMaterial({
  size: 0.1, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false, vertexColors: true
});
const ambientPoints = new T.Points(ambientGeometry, ambientMaterial);
ambientPoints.frustumCulled = false;
ambientPoints.renderOrder = 3;
scene.add(ambientPoints);

const ambientSeeds = Array.from({ length: AMBIENT_MAX }, (_, i) => ({
  x: hashCell(i, 11, 5, 71), z: hashCell(i, 12, 5, 72), y: hashCell(i, 13, 5, 73),
  phase: hashCell(i, 14, 5, 74) * TAU, speed: 0.65 + hashCell(i, 15, 5, 75) * 0.7,
  color: hashCell(i, 16, 5, 76)
}));
const AMBIENT_SPRITES = {
  petal: 'petal', dust: 'dust', pollen: 'glow', firefly: 'glow',
  mote: 'glow', ember: 'glow', spark: 'sparkle', flurry: 'soft'
};
const ambientTextures = {};
function ambientTexture(kind) {
  if (ambientTextures[kind]) return ambientTextures[kind];
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (kind === 'petal') {
    g.translate(32, 32); g.rotate(-0.5);
    const grad = g.createLinearGradient(-20, -12, 20, 12);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.7, 'rgba(255,255,255,.92)');
    grad.addColorStop(1, 'rgba(255,255,255,.5)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(-22, 2); g.bezierCurveTo(-12, -16, 12, -18, 23, -4);
    g.bezierCurveTo(14, 12, -8, 16, -22, 2);
    g.fill();
    g.beginPath(); g.moveTo(-17, 1); g.quadraticCurveTo(2, 2, 18, -4);
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 2; g.stroke();
  } else if (kind === 'sparkle') {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,.75)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(32, 5); g.lineTo(32, 59); g.moveTo(5, 32); g.lineTo(59, 32); g.stroke();
  } else {
    const soft = kind === 'dust' ? 0.7 : 1;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, kind === 'dust' ? 28 : 30);
    grad.addColorStop(0, `rgba(255,255,255,${soft})`);
    grad.addColorStop(kind === 'glow' ? 0.22 : 0.4, `rgba(255,255,255,${kind === 'glow' ? 0.95 : 0.72 * soft})`);
    grad.addColorStop(kind === 'glow' ? 0.5 : 0.7, `rgba(255,255,255,${0.32 * soft})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  ambientTextures[kind] = tex;
  return tex;
}

const ambient = {
  biomeId: '', kind: '', count: 0, fade: 1, checkIn: 0, anchorY: 0,
  rise: 0, speed: 0.3, sway: 0.5, wind: 1, swirl: 0.4, blink: 0,
  opacity: 0.85, size: 0.09, ceiling: 8, luminous: false, colors: [], baseColors: new Float32Array(AMBIENT_MAX * 3)
};

function rebuildAmbient(biomeId, focusX, focusZ, instant = false) {
  const cfg = getBiome(biomeId).ambient;
  ambient.biomeId = getBiome(biomeId).id;
  ambient.kind = cfg.kind;
  ambient.count = Math.min(AMBIENT_MAX, cfg.count);
  ambient.rise = cfg.rise; ambient.speed = cfg.speed; ambient.sway = cfg.sway;
  ambient.wind = cfg.wind; ambient.swirl = cfg.swirl; ambient.blink = cfg.blink;
  ambient.opacity = cfg.opacity; ambient.size = cfg.size; ambient.ceiling = cfg.ceiling;
  ambient.luminous = Boolean(cfg.additive) || cfg.kind === 'firefly';
  ambient.colors = cfg.colors.map(hex => new T.Color(hex));
  ambient.fade = instant ? 1 : 0;
  ambient.anchorY = Math.max(WATER_LEVEL, world.heightAt(focusX, focusZ));
  ambientPoints.position.set(focusX, ambient.anchorY, focusZ);
  ambientPoints.visible = true;
  ambientMaterial.map = ambientTexture(AMBIENT_SPRITES[cfg.kind] || 'soft');
  ambientMaterial.blending = cfg.additive ? T.AdditiveBlending : T.NormalBlending;
  ambientMaterial.size = cfg.size;
  ambientMaterial.needsUpdate = true;
  for (let i = 0; i < ambient.count; i++) {
    const seed = ambientSeeds[i];
    ambientPositions[i * 3] = (seed.x - 0.5) * AMBIENT_SPAN * 2;
    ambientPositions[i * 3 + 1] = 0.25 + seed.y * cfg.ceiling;
    ambientPositions[i * 3 + 2] = (seed.z - 0.5) * AMBIENT_SPAN * 2;
    const col = ambient.colors[Math.min(ambient.colors.length - 1, Math.floor(seed.color * ambient.colors.length))];
    ambient.baseColors[i * 3] = col.r; ambient.baseColors[i * 3 + 1] = col.g; ambient.baseColors[i * 3 + 2] = col.b;
  }
  ambientGeometry.setDrawRange(0, ambient.count);
  ambientGeometry.attributes.position.needsUpdate = true;
  ambientGeometry.attributes.color.needsUpdate = true;
  ambientGeometry.computeBoundingSphere();
}

function updateAmbient(dt, now, focusX, focusZ) {
  if (dt > 0) {
    ambient.checkIn -= dt;
    if (ambient.checkIn <= 0) {
      ambient.checkIn = 0.25;
      const id = getBiome(world.dominantBiomeAtCell(Math.round(focusX / CELL), Math.round(focusZ / CELL))).id;
      if (id !== ambient.biomeId) rebuildAmbient(id, focusX, focusZ);
    }
  }
  if (!ambient.kind) return;
  const groundY = Math.max(WATER_LEVEL, world.heightAt(focusX, focusZ));
  ambient.anchorY += (groundY - ambient.anchorY) * (1 - Math.exp(-Math.max(0.001, dt) * 4));
  ambientPoints.position.set(focusX, ambient.anchorY, focusZ);
  ambient.fade = Math.min(1, ambient.fade + dt * 3);
  // Luminous particles (motes, embers, sparkles, fireflies) swell at dusk and night.
  const boost = daylightShown.ambientBoost ?? 1;
  const glow = ambient.luminous ? 1 + (boost - 1) * 1.5 : 1;
  ambientMaterial.opacity = Math.min(1, ambient.opacity * ambient.fade * (ambient.luminous ? Math.min(1, 0.86 + 0.1 * boost) : 1));
  ambientMaterial.size = ambient.size * (ambient.luminous ? 0.94 + 0.24 * (boost - 1) : 1);
  if (dt <= 0) return;
  const s = weather.state;
  const span = AMBIENT_SPAN, top = ambient.ceiling, wrapY = top + 0.4;
  for (let i = 0; i < ambient.count; i++) {
    const seed = ambientSeeds[i];
    const speed = ambient.speed * seed.speed;
    let x = ambientPositions[i * 3];
    let y = ambientPositions[i * 3 + 1];
    let z = ambientPositions[i * 3 + 2];
    const swirlA = now * 0.65 + seed.phase;
    const vx = (s.windX * ambient.wind * 0.55 + Math.sin(now * 0.9 + seed.phase) * ambient.sway * 0.55 + Math.cos(swirlA) * ambient.swirl * 0.55) * speed;
    const vz = (s.windZ * ambient.wind * 0.55 + Math.cos(now * 0.7 + seed.phase * 1.3) * ambient.sway * 0.55 + Math.sin(swirlA) * ambient.swirl * 0.55) * speed;
    x += vx * dt;
    y += ambient.rise * speed * dt;
    z += vz * dt;
    if (x > span) x -= span * 2; else if (x < -span) x += span * 2;
    if (z > span) z -= span * 2; else if (z < -span) z += span * 2;
    if (y > wrapY) y -= wrapY - 0.2; else if (y < 0.08) y += wrapY - 0.2;
    ambientPositions[i * 3] = x; ambientPositions[i * 3 + 1] = y; ambientPositions[i * 3 + 2] = z;
    const blink = ambient.blink
      ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now * ambient.blink + seed.phase * 2.3))
      : 1;
    const g = blink * glow;
    ambientColors[i * 3] = Math.min(1, ambient.baseColors[i * 3] * g);
    ambientColors[i * 3 + 1] = Math.min(1, ambient.baseColors[i * 3 + 1] * g);
    ambientColors[i * 3 + 2] = Math.min(1, ambient.baseColors[i * 3 + 2] * g);
  }
  ambientGeometry.attributes.position.needsUpdate = true;
  ambientGeometry.attributes.color.needsUpdate = true;
}

/* -------------------------------------------------------------------------- */
/* UI helpers                                                                  */

let toastTimer = 0;
function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function updateStatus() {
  const c = ecosystem.counts;
  const plants = (c.ground ?? c.grass) + c.flowers + c.bushes + c.rocks;
  const el = $('status');
  el.textContent = `${c.pines} pines · ${c.trees} trees · ${plants} plants · ${sim.count()} islanders · Seed ${world.seed} · ${weatherPreset} · ${getDaylight(daylightId).name} · ${getBiome(activeBiome).name}`;
}

function updateHistoryButtons() {
  $('undo').disabled = !world.canUndo();
  $('redo').disabled = !world.canRedo();
}

function syncSettingsUI() {
  const s = world.settings;
  $('radius').value = s.radius;
  $('radiusText').value = s.radius.toFixed(1) + ' m';
  $('strength').value = Math.round(s.strength * 100);
  $('strengthText').value = Math.round(s.strength * 100) + '%';
  $('hardness').value = Math.round(s.hardness * 100);
  $('hardnessText').value = Math.round(s.hardness * 100) + '%';
  $('falloff').value = s.falloff;
  $('density').value = Math.round(s.density * 100);
  $('densityText').value = Math.round(s.density * 100) + '%';
  $('slope').value = s.slopeLimit;
  $('slopeText').value = s.slopeLimit.toFixed(2);
  $('initialPopulation').checked = s.initialPopulation;
  if (window.FieldworkTheme) window.FieldworkTheme.syncRanges();
}

function syncWeatherUI() {
  $('sky').value = weatherPreset;
  $('bearing').value = bearing;
  $('bearingText').value = bearing + '°';
  if (window.FieldworkTheme) window.FieldworkTheme.syncRanges();
}

function syncDaylightUI() {
  const select = $('daylight');
  if (select) select.value = daylightId;
}

// Change the time-of-day lighting. Links can pass ?light=; the "T" key cycles presets.
function setDaylight(id, options = {}) {
  const nextId = normalizeDaylight(id);
  const immediate = Boolean(options.immediate) || reducedMotion;
  if (immediate) {
    daylightId = nextId;
    daylightTarget = getDaylight(nextId);
    daylightFrom = daylightTarget;
    daylightShown = daylightTarget;
    daylightMix = 1;
  } else if (nextId === daylightId) {
    syncDaylightUI();
    return false;
  } else {
    daylightFrom = daylightShown;
    daylightTarget = getDaylight(nextId);
    daylightId = nextId;
    daylightMix = 0;
  }
  syncDaylightUI();
  updateStatus();
  renderer.shadowMap.needsUpdate = true;
  return true;
}

function syncSeedUI() {
  $('seed').value = world.seed;
}

function syncBiomeUI() {
  const select = $('biome');
  if (!select) return;
  select.value = activeBiome;
  const b = getBiome(activeBiome);
  const swatch = $('biomeSwatch');
  if (swatch) swatch.style.background = b.grass;
  const meta = $('biomeMeta');
  if (meta) meta.textContent = `${b.kind === 'magical' ? 'Magical' : 'Realistic'} · ${b.grassHex} · ${Math.round(b.density * 100)}% cover — ${b.tagline}`;
  const apply = $('biomeApply');
  if (apply) apply.textContent = 'Apply ' + b.name + ' to island';
}

function setActiveBiome(value, options = {}) {
  if (activeStroke) finishStroke();
  activeBiome = normalizeBiome(value);
  world.settings.biome = activeBiome;
  if (options.apply) {
    sim.saveToWorld();
    world.checkpoint();
    world.applyBiomeToIsland(activeBiome);
    syncTerrain(true);
    rebuildEcosystem({ animate: true });
    sim.setObstacles(ecosystem);
    updateHistoryButtons();
    toast('Biome · ' + getBiome(activeBiome).name);
  }
  syncBiomeUI();
}

function buildShareUrl(options = {}) {
  const params = new URLSearchParams();
  const s = world.settings;
  params.set('seed', String(world.seed));
  params.set('weather', weatherPreset);
  params.set('biome', activeBiome);
  params.set('bearing', String(bearing));
  params.set('radius', s.radius.toFixed(2).replace(/\.?0+$/, ''));
  params.set('strength', String(Math.round(s.strength * 100)));
  params.set('hardness', String(Math.round(s.hardness * 100)));
  params.set('slope', s.slopeLimit.toFixed(2).replace(/\.?0+$/, ''));
  params.set('falloff', s.falloff);
  if (s.initialPopulation) params.set('initial', '1');
  const people = Math.min(40, sim.count());
  if (people > 0) params.set('people', String(people));
  params.set('light', daylightId);
  if (options.view) {
    // View links recreate the exact camera: first-person walk pose or orbit framing.
    const fmt = (value, digits) => {
      const s = value.toFixed(digits).replace(/\.?0+$/, '');
      return s === '-0' ? '0' : s;
    };
    if (walk.active) {
      params.set('walk', '1');
      params.set('wx', fmt(walk.x, 2));
      params.set('wz', fmt(walk.z, 2));
      params.set('wyaw', fmt(walk.yaw, 3));
      params.set('wpitch', fmt(walk.pitch, 3));
      if (walk.auto) params.set('stroll', '1');
    } else {
      const d = cameraState.desired;
      params.set('yaw', fmt(d.yaw, 3));
      params.set('pitch', fmt(d.pitch, 3));
      params.set('dist', fmt(d.dist, 1));
      params.set('tx', fmt(d.tx, 2));
      params.set('ty', fmt(d.ty, 2));
      params.set('tz', fmt(d.tz, 2));
    }
    if (cinematic) params.set('cinematic', '1');
  }
  return location.origin + location.pathname + '?' + params.toString();
}

function getViewUrl() {
  if (activeStroke) finishStroke();
  sim.saveToWorld();
  return buildShareUrl({ view: true });
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  area.remove();
  return ok;
}

function setTool(next) {
  if (!TOOL_INFO[next]) return;
  if (activeStroke) finishStroke();
  tool = next;
  for (const b of $$('#tools [data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
  const info = TOOL_INFO[tool];
  $('toolName').textContent = info.label;
  $('hint').textContent = info.hint;
  const panel = $('brushPanel');
  panel.classList.toggle('is-hidden', tool === 'orbit');
  const sliders = $$('#brushPanel .settings-grid label');
  for (const label of sliders) {
    const key = label.dataset.for;
    let show = true;
    if (tool === 'people') show = key === 'radius';
    else if (tool === 'plant' || tool === 'clear') show = key !== 'strength';
    label.classList.toggle('is-hidden', !show);
  }
  $('peopleSettings').classList.toggle('is-hidden', tool !== 'people');
  $('hint').textContent = tool === 'people' && peopleMode === 'remove'
    ? 'Drag across islanders to clear a path through the population.'
    : info.hint;
  syncCursor();
  if (tool === 'orbit' || cinematic || walk.active) previewGroup.visible = false;
}

function setPeopleMode(mode) {
  peopleMode = mode === 'remove' ? 'remove' : 'add';
  $('peopleAdd').setAttribute('aria-pressed', String(peopleMode === 'add'));
  $('peopleRemove').setAttribute('aria-pressed', String(peopleMode === 'remove'));
  if (tool === 'people') {
    $('hint').textContent = peopleMode === 'remove'
      ? 'Drag across islanders to clear a path through the population.'
      : TOOL_INFO.people.hint;
  }
}

function setInspector(open) {
  const inspector = $('inspector');
  inspector.classList.toggle('is-collapsed', !open);
  document.body.classList.toggle('inspector-open', open);
  document.body.classList.toggle('inspector-collapsed', !open);
  $('inspectorToggle').setAttribute('aria-expanded', String(open));
}

function setCinematic(on) {
  if (on === cinematic) return;
  if (activeStroke) finishStroke();
  cinematic = on;
  document.body.classList.toggle('cinematic', on);
  $('cinematicExit').setAttribute('aria-hidden', String(!on));
  if (on) {
    previewGroup.visible = false;
    syncCursor();
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  } else {
    syncCursor();
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  }
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && cinematic) setCinematic(false);
});

/* -------------------------------------------------------------------------- */
/* History and world replacement                                               */

function afterRestore() {
  activeBiome = normalizeBiome(world.settings.biome);
  syncSeedUI();
  syncSettingsUI();
  syncBiomeUI();
  if (lastWeatherSeed !== world.seed) {
    lastWeatherSeed = world.seed;
    weather = createWeather();
  }
  syncTerrain(true);
  sim.load(world.people);
  rebuildEcosystem({ animate: false, instant: true });
  if (walk.active && !spawnWalk()) setWalk(false);
  updateHistoryButtons();
  updateStatus();
}

function undo() {
  if (activeStroke) return;
  sim.saveToWorld();
  if (world.undo()) {
    afterRestore();
    toast('Undone');
  }
}
function redo() {
  if (activeStroke) return;
  sim.saveToWorld();
  if (world.redo()) {
    afterRestore();
    toast('Redone');
  }
}

function regenerate(seed) {
  if (activeStroke) finishStroke();
  sim.saveToWorld();
  const before = world.snapshot();
  const settings = { ...world.settings };
  const nw = new GroveWorld(normalizeSeed(seed));
  nw.settings = normalizeSettings(settings);
  if (nw.settings.biome !== DEFAULT_BIOME) nw.applyBiomeToIsland(nw.settings.biome);
  activeBiome = normalizeBiome(nw.settings.biome);
  nw.undoStack.push(before);
  if (nw.undoStack.length > 40) nw.undoStack.shift();
  nw.redoStack = [];
  nw.fullDirty = true;
  world = nw;
  sim = new PeopleSim(world);
  if (world.settings.initialPopulation) {
    sim.populate(world, 8);
    sim.saveToWorld();
  }
  lastWeatherSeed = world.seed;
  weather = createWeather();
  syncSeedUI();
  syncSettingsUI();
  syncBiomeUI();
  syncTerrain(true);
  rebuildEcosystem({ animate: true });
  if (sim.count()) {
    sim.terrainChanged(world);
    sim.saveToWorld();
  }
  if (walk.active && !spawnWalk()) setWalk(false);
  updateHistoryButtons();
  updateStatus();
}

function loadProject(project) {
  if (activeStroke) finishStroke();
  weatherPreset = project.weather;
  bearing = project.bearing;
  syncWeatherUI();
  world = GroveWorld.fromProject(project);
  world.settings = normalizeSettings(project.settings);
  activeBiome = normalizeBiome(world.settings.biome);
  sim = new PeopleSim(world);
  lastWeatherSeed = world.seed;
  weather = createWeather();
  syncSeedUI();
  syncSettingsUI();
  syncWeatherUI();
  syncBiomeUI();
  syncTerrain(true);
  rebuildEcosystem({ animate: false, instant: true });
  sim.load(world.people);
  sim.setObstacles(ecosystem);
  if (walk.active && !spawnWalk()) setWalk(false);
  updateHistoryButtons();
  updateStatus();
}

/* -------------------------------------------------------------------------- */
/* Brush stroke input and stable targeting                                     */

function pointerNDC(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return {
    x: 2 * (clientX - r.left) / Math.max(1, r.width) - 1,
    y: 1 - 2 * (clientY - r.top) / Math.max(1, r.height)
  };
}
const raycaster = new T.Raycaster();
function pickAt(clientX, clientY, source, pickTool) {
  const ndc = pointerNDC(clientX, clientY);
  raycaster.setFromCamera(ndc, camera);
  return world.pick(raycaster.ray, { source, tool: pickTool });
}

function updatePointer(e) {
  const r = canvas.getBoundingClientRect();
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  pointer.type = e.pointerType || 'mouse';
  pointer.pressure = pointer.type === 'pen' ? clamp(e.pressure || 0.5, 0.05, 1) : 1;
}

function peopleTarget() {
  return pickAt(pointer.x, pointer.y, null, 'people');
}

function removePeopleAt(target) {
  const radius = Math.max(0.5, world.settings.radius * 0.68);
  const removed = sim.removeArea(target.x, target.z, radius);
  if (removed) return removed;
  const nearest = sim.findNearest(target.x, target.z, 1.6);
  if (nearest) {
    sim.people = sim.people.filter(p => p !== nearest);
    return 1;
  }
  return 0;
}

function startStroke(e) {
  sim.saveToWorld();
  const before = world.snapshot();
  const source = tool === 'people' ? null : before;
  const target = pickAt(e.clientX, e.clientY, source, tool);
  if (!target) return;
  const st = {
    id: e.pointerId, tool, before, source: tool === 'people' ? null : source,
    level: target.y, lastX: target.x, lastZ: target.z, lastTime: performance.now() / 1000,
    lastTarget: target, currentTarget: target, changed: false, ecoNext: 0, pressure: 1,
    spawned: new Set(), tried: new Set(), spawnCredit: 0
  };
  if (tool === 'people') {
    if (peopleMode === 'remove') {
      const n = removePeopleAt(target);
      st.changed = n > 0;
    } else {
      const p = sim.spawnOne(target.x, target.z, { searchRadius: 1.6 });
      st.changed = Boolean(p);
    }
    sim.saveToWorld();
    updateStatus();
    renderer.shadowMap.needsUpdate = true;
  } else {
    const res = world.applyBrush(tool, target, world.settings, 0.085, st);
    st.changed = res.changed;
    if (res.changed) syncTerrain();
  }
  st.lastTime = performance.now() / 1000;
  activeStroke = st;
}

function stepStroke(now) {
  const st = activeStroke;
  if (!st) return;
  const dt = clamp(now - st.lastTime, 0, 0.05);
  const pressure = pointer.type === 'pen' ? pointer.pressure : 1;

  if (st.tool === 'people') {
    const target = peopleTarget();
    if (!target) { st.lastTime = now; return; }
    st.currentTarget = target;
    const radius = world.settings.radius;
    const dist = Math.hypot(target.x - st.lastTarget.x, target.z - st.lastTarget.z);
    const steps = Math.max(1, Math.min(8, Math.ceil(dist / Math.max(0.35, radius * 0.55))));
    let added = 0;
    if (st.tool === 'people' && peopleMode === 'add') {
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const px = st.lastTarget.x + (target.x - st.lastTarget.x) * t;
        const pz = st.lastTarget.z + (target.z - st.lastTarget.z) * t;
        added += sim.paint(px, pz, radius, world.settings.density, dt / steps, st);
      }
      if (added) { st.changed = true; sim.saveToWorld(); updateStatus(); renderer.shadowMap.needsUpdate = true; }
    } else {
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const px = st.lastTarget.x + (target.x - st.lastTarget.x) * t;
        const pz = st.lastTarget.z + (target.z - st.lastTarget.z) * t;
        const removed = sim.removeArea(px, pz, Math.max(0.45, radius * 0.62));
        if (removed) added += removed;
      }
      if (added) { st.changed = true; sim.saveToWorld(); updateStatus(); renderer.shadowMap.needsUpdate = true; }
    }
    st.lastTarget = target;
    st.lastTime = now;
    return;
  }

  const target = pickAt(pointer.x, pointer.y, st.source, st.tool);
  if (!target) { st.lastTime = now; return; }
  st.currentTarget = target;
  const radius = world.settings.radius;
  const dist = Math.hypot(target.x - st.lastTarget.x, target.z - st.lastTarget.z);
  const steps = Math.max(1, Math.min(12, Math.ceil(dist / Math.max(0.35, radius * 0.28))));
  let changed = false;
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    const px = st.lastTarget.x + (target.x - st.lastTarget.x) * t;
    const pz = st.lastTarget.z + (target.z - st.lastTarget.z) * t;
    const point = { x: px, z: pz, y: target.y };
    const res = world.applyBrush(st.tool, point, world.settings, (dt / steps) * pressure, st);
    if (res.changed) changed = true;
    if (st.tool === 'flatten' && !Number.isFinite(st.level)) st.level = target.y;
  }
  if (changed) {
    st.changed = true;
    syncTerrain();
    if (now > st.ecoNext) {
      rebuildEcosystem({ animate: true });
      st.ecoNext = now + 0.22;
    }
  }
  st.lastTarget = target;
  st.lastTime = now;
}

function finishStroke() {
  const st = activeStroke;
  if (!st) return;
  stepStroke(performance.now() / 1000);
  activeStroke = null;
  if (st.tool === 'people') {
    sim.saveToWorld();
  } else if (st.changed) {
    rebuildEcosystem({ animate: true });
    sim.terrainChanged(world);
    sim.saveToWorld();
  }
  if (st.changed) {
    world.commitStroke(st.before, true);
    updateStatus();
  }
  updateHistoryButtons();
  previewGroup.visible = false;
}

/* -------------------------------------------------------------------------- */
/* Pointer, camera gestures                                                    */

function beginGesture(e, mode) {
  gesture = { mode, id: e.pointerId, x: e.clientX, y: e.clientY, pitch0: cameraState.desired.pitch };
}
function updateGesture(e) {
  if (!gesture) return;
  if (gesture.mode === 'look') {
    if (gesture.id !== e.pointerId) return;
    const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    gesture.x = e.clientX; gesture.y = e.clientY;
    walk.yaw -= dx * 0.0042;
    walk.pitch = clamp(walk.pitch + dy * 0.0038, -1.15, 1.15);
    return;
  }
  if (gesture.mode === 'pinch') {
    if (activePointers.size < 2) return;
    const pts = [...activePointers.values()];
    const dx = pts[0].x - pts[1].x, dy = pts[0].y - pts[1].y;
    const curDist = Math.hypot(dx, dy);
    const midX = (pts[0].x + pts[1].x) * 0.5, midY = (pts[0].y + pts[1].y) * 0.5;
    if (gesture.d0 > 1) cameraState.desired.dist = clamp(gesture.dist0 * gesture.d0 / Math.max(1, curDist), 10, 75);
    const mdx = midX - gesture.midX, mdy = midY - gesture.midY;
    cameraState.desired.yaw -= mdx * 0.005;
    cameraState.desired.pitch = clamp(gesture.pitch0 - mdy * 0.004, 0.16, 1.46);
    gesture.midX = midX; gesture.midY = midY; gesture.pitch0 = cameraState.desired.pitch;
    return;
  }
  if (gesture.id !== e.pointerId) return;
  const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
  gesture.x = e.clientX; gesture.y = e.clientY;
  const d = cameraState.desired;
  if (gesture.mode === 'pan') {
    const scale = d.dist * 0.0014;
    const rx = Math.cos(cameraState.yaw), rz = -Math.sin(cameraState.yaw);
    d.tx = clamp(d.tx - rx * dx * scale - Math.sin(cameraState.yaw) * dy * scale, -60, 60);
    d.tz = clamp(d.tz - rz * dx * scale - Math.cos(cameraState.yaw) * dy * scale, -60, 60);
  } else {
    d.yaw -= dx * 0.006;
    d.pitch = clamp(d.pitch - dy * 0.005, 0.16, 1.46);
  }
}

canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (e.button === 2 || e.button === 1) e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType, button: e.button });
  updatePointer(e);
  if (e.pointerType === 'touch' && activePointers.size === 2) {
    if (activeStroke) finishStroke();
    const pts = [...activePointers.values()];
    const midX = (pts[0].x + pts[1].x) * 0.5, midY = (pts[0].y + pts[1].y) * 0.5;
    gesture = {
      mode: 'pinch', d0: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
      dist0: cameraState.desired.dist, midX, midY, pitch0: cameraState.desired.pitch
    };
    return;
  }
  if (activePointers.size > 1) return;
  if (walk.active) { beginGesture(e, 'look'); return; }
  if (cinematic) { beginGesture(e, 'orbit'); return; }
  const cameraGesture = tool === 'orbit' || spaceHeld || e.button === 2 || e.button === 1 || (e.shiftKey && e.button === 0);
  if (cameraGesture) {
    beginGesture(e, (e.button === 1 || (e.shiftKey && e.button === 0)) ? 'pan' : 'orbit');
    return;
  }
  if (e.button === 0) startStroke(e);
});
canvas.addEventListener('pointermove', e => {
  if (activePointers.has(e.pointerId)) {
    const entry = activePointers.get(e.pointerId);
    entry.x = e.clientX; entry.y = e.clientY;
  }
  updatePointer(e);
  if (gesture) {
    if (gesture.mode === 'pinch' || activeStroke) updateGesture(e);
    else updateGesture(e);
  }
});
function endPointer(e) {
  activePointers.delete(e.pointerId);
  if (gesture) {
    if (gesture.mode === 'pinch') {
      if (activePointers.size < 2) gesture = null;
    } else if (gesture.id === e.pointerId) gesture = null;
  }
  if (activeStroke && activeStroke.id === e.pointerId) finishStroke();
  if (!activePointers.size) pointer.inside = false;
  if (canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('lostpointercapture', e => {
  if (activePointers.has(e.pointerId)) endPointer(e);
});
canvas.addEventListener('pointerleave', () => {
  if (!activePointers.size) { pointer.inside = false; previewGroup.visible = false; }
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  if (walk.active) return;
  const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  cameraState.desired.dist = clamp(cameraState.desired.dist * Math.exp(delta * 0.0009), 10, 75);
}, { passive: false });

/* -------------------------------------------------------------------------- */
/* UI wiring                                                                   */

for (const button of $$('#tools [data-tool]')) {
  button.addEventListener('click', () => setTool(button.dataset.tool));
}
$('peopleAdd').onclick = () => setPeopleMode('add');
$('peopleRemove').onclick = () => setPeopleMode('remove');

function bindSlider(id, outputId, key, transform = v => v, format = v => v) {
  $(id).addEventListener('input', e => {
    const value = transform(Number(e.target.value));
    world.settings[key] = value;
    $(outputId).value = format(value);
    if (window.FieldworkTheme) window.FieldworkTheme.syncRanges();
  });
}
bindSlider('radius', 'radiusText', 'radius', v => clamp(v, 0.5, 8), v => v.toFixed(1) + ' m');
bindSlider('strength', 'strengthText', 'strength', v => clamp(v / 100, 0.01, 1), v => Math.round(v * 100) + '%');
bindSlider('hardness', 'hardnessText', 'hardness', v => clamp(v / 100, 0, 1), v => Math.round(v * 100) + '%');
bindSlider('density', 'densityText', 'density', v => clamp(v / 100, 0.1, 1), v => Math.round(v * 100) + '%');
bindSlider('slope', 'slopeText', 'slopeLimit', v => clamp(v, 0.35, 4), v => v.toFixed(2));
$('falloff').addEventListener('change', e => { world.settings.falloff = e.target.value === 'linear' ? 'linear' : 'smooth'; });
$('initialPopulation').addEventListener('change', e => {
  world.settings.initialPopulation = e.target.checked;
  toast(e.target.checked ? 'New islands will start with a small population' : 'Initial population is off');
});
if ($('biome')) {
  $('biome').addEventListener('change', e => {
    const b = getBiome(e.target.value);
    setActiveBiome(e.target.value, { apply: false });
    toast('Biome preset · ' + b.name + ' — paint with Biome or apply to island');
  });
  $('biomeApply').addEventListener('click', () => setActiveBiome($('biome').value, { apply: true }));
}

$('sky').addEventListener('change', e => {
  weatherPreset = e.target.value;
  weather.set(weatherPreset, { immediate: paused });
  weather.update(0);
  updateStatus();
  toast('Forecast · ' + e.target.selectedOptions[0].textContent);
});
if ($('daylight')) {
  $('daylight').addEventListener('change', e => {
    setDaylight(e.target.value);
    toast('Light · ' + getDaylight(daylightId).name);
  });
}
$('bearing').addEventListener('input', e => {
  bearing = clamp(Math.round(Number(e.target.value)), 0, 359);
  weather.setDirection(bearing);
  $('bearingText').value = bearing + '°';
});
$('seed').addEventListener('change', e => {
  if (!e.target.value || !e.target.validity.valid) { $('seed').value = world.seed; return; }
  const next = normalizeSeed(e.target.value);
  if (next === world.seed) return;
  regenerate(next);
  toast('Grew seed ' + world.seed);
});
$('reset').addEventListener('click', () => {
  regenerate(world.seed);
  toast('Landscape reset');
});
$('share').addEventListener('click', async () => {
  if (activeStroke) finishStroke();
  sim.saveToWorld();
  const url = buildShareUrl();
  const copied = await copyText(url);
  toast(copied ? 'Share link copied' : 'Share link ready in the address bar');
  if (!copied) {
    try { history.replaceState(null, '', url); } catch {}
  }
});
if ($('shareView')) {
  $('shareView').addEventListener('click', async () => {
    const url = getViewUrl();
    const copied = await copyText(url);
    toast(copied ? 'View link copied' : 'View link ready in the address bar');
    if (!copied) {
      try { history.replaceState(null, '', url); } catch {}
    }
  });
}
function syncPauseUI() {
  $('pause').textContent = paused ? 'Play' : 'Pause';
  $('pause').setAttribute('aria-label', paused ? 'Play preview' : 'Pause preview');
}
$('pause').addEventListener('click', () => {
  paused = !paused;
  syncPauseUI();
});
$('left').onclick = () => { if (walk.active) walk.yaw -= 0.35; else cameraState.desired.yaw -= 0.35; };
$('right').onclick = () => { if (walk.active) walk.yaw += 0.35; else cameraState.desired.yaw += 0.35; };
$('near').onclick = () => {
  if (walk.active) { camera.fov = clamp(camera.fov - 5, 32, 80); camera.updateProjectionMatrix(); }
  else cameraState.desired.dist = clamp(cameraState.desired.dist - 3, 10, 75);
};
$('far').onclick = () => {
  if (walk.active) { camera.fov = clamp(camera.fov + 5, 32, 80); camera.updateProjectionMatrix(); }
  else cameraState.desired.dist = clamp(cameraState.desired.dist + 3, 10, 75);
};
$('recenter').onclick = () => {
  if (walk.active) {
    if (spawnWalk()) updateWalk(0, performance.now() / 1000);
    return;
  }
  Object.assign(cameraState.desired, { yaw: 0.56, pitch: 0.62, dist: 31, tx: 0, ty: 0.4, tz: 0 });
};
if ($('walk')) $('walk').onclick = () => setWalk(!walk.active);
if ($('walkAuto')) $('walkAuto').onclick = () => setWalkAuto(!walk.auto);
if ($('walkExit')) $('walkExit').onclick = () => setWalk(false);
$('undo').onclick = undo;
$('redo').onclick = redo;
$('cinematic').onclick = () => setCinematic(true);
$('cinematicExit').onclick = () => { if (walk.active) setWalk(false); setCinematic(false); };
$('inspectorToggle').onclick = () => setInspector($('inspector').classList.contains('is-collapsed'));
$('closeInspector').onclick = () => setInspector(false);

$('populatePeople').addEventListener('click', () => {
  if (activeStroke) finishStroke();
  sim.saveToWorld();
  const before = world.snapshot();
  const added = sim.populate(world, 8);
  if (added) {
    sim.saveToWorld();
    world.commitStroke(before, true);
    updateHistoryButtons();
    updateStatus();
    renderer.shadowMap.needsUpdate = true;
    toast(`Brought ${added} islanders`);
  } else toast('No dry ground to settle');
});
$('clearPeople').addEventListener('click', () => {
  if (activeStroke) finishStroke();
  sim.saveToWorld();
  const before = world.snapshot();
  const removed = sim.clearAll();
  if (removed) {
    sim.saveToWorld();
    world.commitStroke(before, true);
    updateHistoryButtons();
    updateStatus();
    renderer.shadowMap.needsUpdate = true;
    toast(`Cleared ${removed} islanders`);
  }
});

/* Save / open */
$('save').onclick = () => {
  if (activeStroke) finishStroke();
  sim.saveToWorld();
  const project = world.toProject({ weather: weatherPreset, bearing });
  download('grove-' + world.seed + '.json', JSON.stringify(project), 'application/json');
  toast('Saved grove-' + world.seed + '.json');
};
$('open').onclick = () => $('file').click();
$('file').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';
  try {
    if (file.size > 8000000) throw new Error('too large');
    const project = JSON.parse(await file.text());
    const error = validateProjectFile(project);
    if (error) throw new Error(error);
    loadProject(project);
    toast('Opened Grove project');
  } catch (error) {
    console.error(error);
    $('status').textContent = 'Open a valid Grove JSON project.';
    toast('Could not open that project');
  }
};

/* Export helpers */
function extractMeshPrimitive(mesh) {
  const g = mesh.geometry;
  const pos = g.attributes.position, norm = g.attributes.normal, col = g.attributes.color;
  const index = g.index;
  const instances = mesh.isInstancedMesh ? mesh.count : 1;
  if (!pos || !instances) return null;
  const vertexCount = pos.count * instances;
  const indexCount = (index ? index.count : pos.count) * instances;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const indices = new Uint32Array(indexCount);
  const m = new T.Matrix4(), nm = new T.Matrix3(), v = new T.Vector3(), n = new T.Vector3();
  const c = new T.Color(), ic = new T.Color();
  let vo = 0, io = 0;
  for (let k = 0; k < instances; k++) {
    if (mesh.isInstancedMesh) {
      mesh.getMatrixAt(k, m);
      m.premultiply(mesh.matrixWorld);
    } else m.copy(mesh.matrixWorld);
    nm.getNormalMatrix(m);
    if (mesh.isInstancedMesh && mesh.instanceColor) ic.fromBufferAttribute(mesh.instanceColor, k);
    else ic.setRGB(1, 1, 1);
    const base = vo;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      positions[vo * 3] = v.x; positions[vo * 3 + 1] = v.y; positions[vo * 3 + 2] = v.z;
      if (norm) {
        n.fromBufferAttribute(norm, i).applyNormalMatrix(nm).normalize();
        normals[vo * 3] = n.x; normals[vo * 3 + 1] = n.y; normals[vo * 3 + 2] = n.z;
      } else { normals[vo * 3 + 1] = 1; }
      let r = 1, gc = 1, b = 1;
      if (col) { c.fromBufferAttribute(col, i); r = c.r; gc = c.g; b = c.b; }
      colors[vo * 3] = r * ic.r; colors[vo * 3 + 1] = gc * ic.g; colors[vo * 3 + 2] = b * ic.b;
      vo++;
    }
    if (index) {
      for (let i = 0; i < index.count; i++) indices[io++] = base + index.getX(i);
    } else {
      for (let i = 0; i < pos.count; i++) indices[io++] = base + i;
    }
  }
  return { positions, normals, colors, indices };
}

function pooledPrimitive(keys) {
  const prims = [];
  for (const key of keys) {
    const pool = pools.get(key);
    if (!pool || !pool.mesh.count) continue;
    const prim = extractMeshPrimitive(pool.mesh);
    if (prim) prims.push(prim);
  }
  return prims.length ? mergePrimitives(prims) : null;
}
function terrainPrimitive() {
  const entries = [...terrainMeshes.values()].sort((a, b) => a.cz - b.cz || a.cx - b.cx);
  const prims = [];
  for (const entry of entries) {
    const prim = extractMeshPrimitive(entry.mesh);
    if (prim) prims.push(prim);
  }
  return prims.length ? mergePrimitives(prims) : null;
}
function waterPrimitive() {
  return {
    positions: new Float32Array([-120, 0, -120, 120, 0, -120, 120, 0, 120, -120, 0, 120]),
    normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
    colors: new Float32Array([0.05, 0.3, 0.36, 0.05, 0.3, 0.36, 0.05, 0.3, 0.36, 0.05, 0.3, 0.36]),
    indices: new Uint32Array([0, 2, 1, 0, 3, 2])
  };
}
function peoplePrimitive() {
  const prims = [];
  for (const mesh of Object.values(personPools)) {
    if (!mesh.count) continue;
    const prim = extractMeshPrimitive(mesh);
    if (prim) prims.push(prim);
  }
  return prims.length ? mergePrimitives(prims) : null;
}
function includePeopleChecked() { return $('includePeople').checked; }

function buildExportNodes() {
  updatePeopleMeshes(performance.now() / 1000);
  scene.updateMatrixWorld(true);
  const nodes = [];
  const terrain = terrainPrimitive();
  if (terrain) nodes.push({ name: 'Terrain', primitives: [terrain] });
  nodes.push({ name: 'Water', primitives: [waterPrimitive()] });
  const treeDefs = [
    ['Pines', 'pine-'], ['Deciduous', 'deciduous-'], ['Birch', 'birch-'],
    ['Bushes', 'bush-'], ['Rocks', 'rock-']
  ];
  for (const [name, prefix] of treeDefs) {
    const keys = [...pools.keys()].filter(key => key.startsWith(prefix));
    const prim = pooledPrimitive(keys);
    if (prim) nodes.push({ name, primitives: [prim] });
  }
  // Ground flora grouped by species; grass keeps its historic 'Grass' node name.
  const groundNodes = new Map();
  for (const key of pools.keys()) {
    if (!key.startsWith('ground-')) continue;
    const rest = key.slice('ground-'.length);
    const cut = rest.lastIndexOf('-');
    if (cut <= 0) continue;
    const species = rest.slice(0, cut);
    const nodeName = species === 'grass' ? 'Grass' : (GROUND_SPECIES[species]?.label || species);
    if (!groundNodes.has(nodeName)) groundNodes.set(nodeName, []);
    groundNodes.get(nodeName).push(key);
  }
  for (const [name, keys] of groundNodes) {
    const prim = pooledPrimitive(keys);
    if (prim) nodes.push({ name, primitives: [prim] });
  }
  const flowerPrim = pooledPrimitive([...pools.keys()].filter(key => key === 'flower-stem' || key.startsWith('flower-')));
  if (flowerPrim) nodes.push({ name: 'Wildflowers', primitives: [flowerPrim] });
  if (includePeopleChecked() && sim.count()) {
    const prim = peoplePrimitive();
    if (prim) nodes.push({ name: 'People', primitives: [prim] });
  }
  return nodes;
}

const GROUND_NODE_NAMES = new Set(['Grass', 'Wildflowers', ...Object.values(GROUND_SPECIES).map(s => s.label)]);

$('r16').addEventListener('click', () => {
  if (activeStroke) finishStroke();
  download('grove-' + world.seed + '-513.r16', exportR16(world), 'application/octet-stream');
  toast('Exported Terrain R16');
});
$('csv').addEventListener('click', () => {
  if (activeStroke) finishStroke();
  download('grove-' + world.seed + '-pines.csv', exportPinesCSV(ecosystem), 'text/csv');
  toast(`Exported ${ecosystem.pines.length} pines`);
});
$('obj').addEventListener('click', () => {
  if (activeStroke) finishStroke();
  finishGrowth();
  const nodes = buildExportNodes();
  const objects = nodes.filter(node => !GROUND_NODE_NAMES.has(node.name)).map(node => {
    const prim = node.primitives[0];
    return { name: node.name === 'Terrain' ? 'Ground' : node.name, positions: prim.positions, indices: prim.indices };
  });
  download('grove-' + world.seed + '.obj', exportOBJ(objects), 'text/plain');
  toast('Exported static OBJ');
});
$('glb').addEventListener('click', () => {
  if (activeStroke) finishStroke();
  finishGrowth();
  const nodes = buildExportNodes();
  const includePeople = includePeopleChecked();
  const counts = { ...ecosystem.counts, people: includePeople ? sim.count() : 0 };
  const metadata = buildMetadata(world, ecosystem, counts, {
    weather: weatherPreset, bearing, includePeople: includePeople && sim.count() > 0, biome: activeBiome
  });
  const glb = encodeGLB({ nodes, metadata });
  download('grove-' + world.seed + '.glb', glb, 'model/gltf-binary');
  toast('Exported Scene GLB');
});

function download(filename, data, mime) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function dataUrlToBlob(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const mime = (dataUrl.slice(5, comma).split(';')[0]) || 'image/png';
  const binary = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/* Render a clean 3:2 postcard straight from the canvas at 1800 × 1200. */
function capturePostcard() {
  if (clipRecorder.recording) return;
  if (activeStroke) finishStroke();
  const width = 1800, height = 1200;
  const prevPixelRatio = renderer.getPixelRatio();
  const previewWasVisible = previewGroup.visible;
  try {
    previewGroup.visible = false;
    updatePeopleMeshes(performance.now() / 1000);
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    const blob = dataUrlToBlob(canvas.toDataURL('image/png'));
    download('grove-' + world.seed + '-postcard.png', blob, 'image/png');
    toast('Postcard saved · ' + width + ' × ' + height);
  } catch (error) {
    console.error(error);
    toast('Could not capture the postcard');
  } finally {
    previewGroup.visible = previewWasVisible;
    renderer.setPixelRatio(prevPixelRatio);
    resize();
    renderer.shadowMap.needsUpdate = true;
  }
}
$('postcard').addEventListener('click', capturePostcard);

/* Record a clean WebM clip at 30 fps; fixed sizes letterbox the canvas while recording. */
function applyClipSize([width, height]) {
  const prevPixelRatio = renderer.getPixelRatio();
  clipFrame = {
    prevPixelRatio,
    restore: Clip.frameCanvas(canvas, width, height, innerWidth, innerHeight)
  };
  canvas.classList.add('is-framed');
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function releaseClipSize() {
  if (!clipFrame) return;
  const { prevPixelRatio, restore } = clipFrame;
  clipFrame = null;
  restore();
  canvas.classList.remove('is-framed');
  renderer.setPixelRatio(prevPixelRatio);
  resize();
  renderer.shadowMap.needsUpdate = true;
}

function recordClip() {
  if (clipRecorder.recording) return;
  if (!Clip.isSupported(canvas)) {
    toast('Video recording is not supported in this browser');
    return;
  }
  if (activeStroke) finishStroke();
  const seconds = Math.max(1, Math.min(30, Number($('clipLength').value) || 4));
  const size = Clip.parseSize($('clipSize').value);
  const button = $('clip'), postcard = $('postcard');
  const wasPaused = paused;
  button.disabled = true;
  button.textContent = 'Recording…';
  postcard.disabled = true;
  previewGroup.visible = false;
  if (size) applyClipSize(size);
  if (wasPaused) { paused = false; syncPauseUI(); }
  renderer.shadowMap.needsUpdate = true;
  // Paint the first frame at the recording size with no brush ring before capture starts.
  renderer.render(scene, camera);
  const settle = () => {
    releaseClipSize();
    button.disabled = false;
    button.textContent = 'Record WebM clip';
    postcard.disabled = false;
    if (paused !== wasPaused) { paused = wasPaused; syncPauseUI(); }
  };
  const started = clipRecorder.start({
    canvas, seconds,
    onDone(blob) {
      settle();
      if (!blob) { toast('Could not record this clip'); return; }
      download('grove-' + world.seed + '-clip.webm', blob, blob.type || 'video/webm');
      toast('WebM clip saved');
    }
  });
  if (!started) {
    settle();
    toast('Video recording is not supported in this browser');
    return;
  }
  toast('Recording ' + seconds + 's clip…');
}
$('clip').addEventListener('click', recordClip);

/* Keyboard */
window.addEventListener('keydown', e => {
  const target = e.target;
  const typing = target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
  if (e.code === 'Space' && !typing) {
    e.preventDefault();
    if (walk.active) { if (!e.repeat) setWalkAuto(!walk.auto); return; }
    spaceHeld = true;
    return;
  }
  if (typing) return;
  if (walk.active && WALK_KEYS.has(e.code)) {
    walk.keys.add(e.code);
    if (e.code.startsWith('Arrow')) e.preventDefault();
  }
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) redo(); else undo();
    return;
  }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (e.key === 'Escape') {
    if (walk.active) { if (cinematic) setCinematic(false); setWalk(false); return; }
    if (cinematic) setCinematic(false);
    return;
  }
  if (e.key === 'e' || e.key === 'E') { e.preventDefault(); setWalk(!walk.active); return; }
  if (e.key === 't' || e.key === 'T') {
    e.preventDefault();
    setDaylight(nextDaylight(daylightId));
    toast('Light · ' + getDaylight(daylightId).name);
    return;
  }
  if (e.key === 'f' || e.key === 'F') { e.preventDefault(); setCinematic(!cinematic); return; }
  if (e.key === 'h' || e.key === 'H') { e.preventDefault(); setInspector($('inspector').classList.contains('is-collapsed')); return; }
  if (e.key === 'p' || e.key === 'P') { $('pause').click(); return; }
  if (e.key === 'v' || e.key === 'V') { setTool('orbit'); return; }
  if (e.key === 'b' || e.key === 'B') { setTool('biome'); return; }
  if (/^[1-9]$/.test(e.key)) { setTool(TOOL_ORDER[Number(e.key)]); return; }
  if (e.key === '[' || e.key === ']') {
    const step = e.key === ']' ? 0.2 : -0.2;
    world.settings.radius = clamp(world.settings.radius + step, 0.5, 8);
    syncSettingsUI();
    return;
  }
});
window.addEventListener('keyup', e => {
  if (e.code === 'Space') spaceHeld = false;
  if (WALK_KEYS.has(e.code)) walk.keys.delete(e.code);
});
window.addEventListener('blur', () => { spaceHeld = false; walk.keys.clear(); });

/* -------------------------------------------------------------------------- */
/* Initial state                                                               */

syncSeedUI();
syncWeatherUI();
syncDaylightUI();
syncSettingsUI();
syncBiomeUI();
syncPauseUI();
syncWalkUI();
setInspector(!mobile);
setTool('orbit');
setPeopleMode('add');
syncTerrain(true);
rebuildEcosystem({ animate: true });
if (initialPeople > 0 && sim.count() === 0) {
  sim.populate(world, initialPeople);
  sim.saveToWorld();
}
updateHistoryButtons();
updateStatus();
applyCameraImmediate();
// View links reopen directly in a walking stroll and/or clean cinematic framing.
if (walkRequested) setWalk(true, { pose: walkPoseQuery, auto: strollRequested, silent: true });
if (cinematicRequested) setCinematic(true);
renderer.shadowMap.needsUpdate = true;

// Debug/test hook (read-only project access and state inspection).
const glInfo = (() => {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  } catch { return 'unknown'; }
})();
window.Grove = {
  getState() {
    return {
      seed: world.seed, tool, weather: weatherPreset, bearing, paused, cinematic, peopleMode,
      daylight: daylightId, daylightName: getDaylight(daylightId).name,
      light: {
        sunIntensity: sun.intensity, sunColor: '#' + sun.color.getHexString(),
        hemiIntensity: hemi.intensity, exposure: renderer.toneMappingExposure,
        fogDensity: scene.fog.density, starsOpacity: starOpacityShown, starsVisible: stars.visible
      },
      biome: activeBiome, biomeName: getBiome(activeBiome).name, biomes: world.biomeSummary(),
      preview: previewGroup.visible,
      settings: { ...world.settings }, counts: { ...ecosystem.counts }, flora: { ...ecosystem.flora },
      people: sim.count(), fps: currentFps, gpu: glInfo,
      render: { triangles: renderer.info.render.triangles, calls: renderer.info.render.calls },
      camera: { yaw: cameraState.desired.yaw, pitch: cameraState.desired.pitch, dist: cameraState.desired.dist },
      walk: {
        active: walk.active, x: walk.x, z: walk.z, eyeY: walk.y, yaw: walk.yaw, pitch: walk.pitch,
        auto: walk.auto, moving: walk.moving, fov: camera.fov
      },
      ambient: { biome: ambient.biomeId, kind: ambient.kind, count: ambient.count }
    };
  },
  getProject() { sim.saveToWorld(); return world.toProject({ weather: weatherPreset, bearing }); },
  getShareUrl: buildShareUrl,
  getViewUrl,
  selectTool: setTool,
  setWalk: setWalk,
  setDaylight,
  undo, redo
};

/* -------------------------------------------------------------------------- */
/* Frame loop                                                                  */

let lastFrameMs = performance.now();
let fpsFrames = 0, fpsTime = lastFrameMs;

function frame(nowMs) {
  requestAnimationFrame(frame);
  const realDt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;
  frameStamp++;
  const now = nowMs / 1000;

  if (!paused) {
    weather.update(realDt);
    sim.step(realDt, {});
  }
  // Daylight changes cross-fade over 0.8 s; weather stays separate underneath.
  if (daylightMix < 1) {
    daylightMix = Math.min(1, daylightMix + realDt / 0.8);
    const k = daylightMix * daylightMix * (3 - 2 * daylightMix);
    daylightShown = daylightMix >= 1 ? daylightTarget : mixDaylight(daylightFrom, daylightTarget, k);
    renderer.shadowMap.needsUpdate = true;
  }
  const s = weather.state;
  syncWeatherVisuals(s);

  if (world.dirty.size || world.fullDirty) syncTerrain();

  if (activeStroke) stepStroke(now);
  if (growthActive.length) updateGrowth(now);

  if (walk.active) updateWalk(realDt, now); else dampCamera(realDt);
  const focusX = walk.active ? walk.x : cameraState.target.x;
  const focusZ = walk.active ? walk.z : cameraState.target.z;

  // Brush preview follows terrain contours or the water surface.
  let previewTarget = null;
  if (!cinematic && !walk.active && !clipRecorder.recording && tool !== 'orbit' && (activeStroke || pointer.inside)) {
    const t = activeStroke
      ? (activeStroke.currentTarget || activeStroke.lastTarget)
      : pickAt(pointer.x, pointer.y, null, tool);
    previewTarget = t || null;
    if (t) updatePreview(t); else previewGroup.visible = false;
  } else if (!activeStroke) previewGroup.visible = false;

  // Void-Ink ripple/trail shader uniforms: cursor/brush position, the walker's feet and a moving islander.
  if (groundMaterials.has('void')) {
    const rippleSource = activeStroke ? (activeStroke.currentTarget || activeStroke.lastTarget) : previewTarget;
    if (rippleSource) voidRippleA.value.set(rippleSource.x, rippleSource.z, 1.0, now);
    else if (walk.active) voidRippleA.value.set(walk.x, walk.z, walk.moving ? 0.85 : 0, now);
    else voidRippleA.value.set(0, 0, 0, 0);
    if (sim.people.length) {
      const walker = sim.people.find(p => p.state === 'walk') || sim.people[frameStamp % sim.people.length];
      voidRippleB.value.set(walker.x, walker.z, 0.9, now);
    } else voidRippleB.value.set(0, 0, 0, 0);
  }

  updatePeopleMeshes(now);
  updateAmbient(paused ? 0 : realDt, now, focusX, focusZ);

  // Wind particles follow the camera focus loosely.
  if (particles.visible) {
    particles.position.set(focusX, 0, focusZ);
    const count = drops.drawRange.count;
    if (!paused && realDt > 0) {
      for (let i = 0; i < count * 3; i += 3) {
        dropPositions[i] = ((dropPositions[i] + 36 + realDt * s.windX) % 24) - 12;
        dropPositions[i + 1] = ((dropPositions[i + 1] + 36 - realDt * (12 - 10 * s.snow)) % 24) - 12;
        dropPositions[i + 2] = ((dropPositions[i + 2] + 36 + realDt * s.windZ) % 24) - 12;
      }
      drops.attributes.position.needsUpdate = true;
    }
  }

  const d = daylightShown;
  sun.position.set(focusX + d.sunX, d.sunY, focusZ + d.sunZ);
  sun.target.position.set(focusX, 0, focusZ);
  sun.target.updateMatrixWorld();
  stars.position.set(focusX, 0, focusZ);
  skyDome.position.set(focusX, 0, focusZ);
  if (sim.count() && !paused && frameStamp % (mobile ? 4 : 3) === 0) renderer.shadowMap.needsUpdate = true;
  if (walk.active && frameStamp % (mobile ? 4 : 2) === 0) renderer.shadowMap.needsUpdate = true;
  // Sun angle changed: refresh the shadow map while the daylight cross-fade runs.
  if (daylightMix < 1 || lastHeavySun !== d.sunY) {
    lastHeavySun = d.sunY;
    renderer.shadowMap.needsUpdate = true;
  }

  renderer.render(scene, camera);
  clipRecorder.drive(nowMs);
  if (!started) {
    started = true;
    requestAnimationFrame(() => $('loading').classList.add('is-hidden'));
  }
  fpsFrames++;
  if (nowMs - fpsTime > 500) {
    currentFps = Math.round(fpsFrames * 1000 / (nowMs - fpsTime));
    fpsFrames = 0; fpsTime = nowMs;
  }
}
requestAnimationFrame(frame);
