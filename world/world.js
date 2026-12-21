/*
 * Fieldwork World client.
 *
 * A shared, third-person meadow built from the Fieldwork core. The server owns
 * presence, chat and emotes; this file owns rendering, movement and mood.
 */
import * as THREE from 'three';

const core = window.Fieldwork;
const $ = (selector, root = document) => root.querySelector(selector);

const dom = {
  canvas: $('#world'),
  entry: $('#entry'),
  joinForm: $('#joinForm'),
  name: $('#name'),
  enter: $('#enter'),
  entryStatus: $('#entryStatus'),
  online: $('#online'),
  loading: $('#loading'),
  loadingText: $('#loadingText'),
  hud: $('#hud'),
  onlineHud: $('#onlineHud'),
  worldMeta: $('#worldMeta'),
  connection: $('#connection'),
  chatLog: $('#chatLog'),
  chatForm: $('#chatForm'),
  chatInput: $('#chatInput'),
  sound: $('#sound'),
  leave: $('#leave'),
  emotes: $('#emotes'),
  toast: $('#toast'),
  stick: $('#stick'),
  knob: $('#knob')
};

const EMOTES = {
  bloom: { glyph: '✿', color: '#ffadad' },
  wave: { glyph: '〰', color: '#9bf6ff' },
  ripple: { glyph: '◌', color: '#bdb2ff' },
  sparkle: { glyph: '✦', color: '#ffd6a5' }
};
const EMOTE_NAMES = Object.keys(EMOTES);
const BOUNDS = { minX: -20, maxX: 20, minZ: 0.5, maxZ: 25.5 };
const MAX_BLADES = 9000;
const SEGMENTS = 4;
const PER_BLADE = (SEGMENTS + 1) * 2;

const state = {
  joined: false,
  joining: false,
  id: null,
  token: null,
  name: '',
  color: '#ffd6a5',
  scene: null,
  seed: 42,
  terrain: { hills: 1, roughness: 1 },
  me: null,
  selfAvatar: null,
  remotes: new Map(),
  effects: [],
  seenMessages: new Set(),
  capacity: 64,
  time: 0,
  last: 0,
  pollTimer: 0,
  polling: false,
  failures: 0,
  touch: { x: 0, y: 0 },
  raf: 0
};

const look = { yaw: 0, pitch: 0.2, dragging: false, lastX: 0, lastY: 0 };
const keys = new Set();
const uniforms = { uTime: { value: 0 }, uWind: { value: 1 } };

let renderer = null;
let scene = null;
let camera = null;
let skyGroup = null;
let skyMaterial = null;
let glowTexture = null;
let fieldMesh = null;
let fireflies = null;
let pollen = null;
let mist = [];
let mistData = [];
let fireflyData = [];
let pollenData = [];
let toastTimer = 0;

const audio = new MeadowAudio();

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function terrainY(x, z) {
  return core.terrainHeight(x, z, state.seed, state.terrain, state.scene ? state.scene.water : 0, state.scene ? state.scene.fall : 0);
}

function tick() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function showToast(text, duration = 3200) {
  dom.toast.textContent = text;
  dom.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('show'), duration);
}

function updateOnline(count, capacity) {
  const total = Math.max(0, Number(count) || 0);
  state.capacity = capacity || state.capacity;
  const label = total === 1 ? '1 wandering' : total + ' wandering';
  dom.onlineHud.textContent = label;
  dom.online.textContent = total ? total + ' wandering now' : 'Be the first to wander';
  dom.online.title = 'Capacity ' + state.capacity;
}

async function request(path, body, options = {}) {
  const response = await fetch(path, {
    method: options.method || 'POST',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    keepalive: !!options.keepalive
  });
  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }
  if (!response.ok) {
    const error = new Error((data && data.error) || 'The meadow did not answer.');
    error.status = response.status;
    throw error;
  }
  return data || {};
}

/* ------------------------------------------------------------------ */
/* Chat and presence                                                   */
/* ------------------------------------------------------------------ */

function addMessage(message) {
  if (!message || !message.text) return;
  if (message.id) {
    if (state.seenMessages.has(message.id)) return;
    state.seenMessages.add(message.id);
    if (state.seenMessages.size > 400) {
      const keep = [...state.seenMessages].slice(-200);
      state.seenMessages = new Set(keep);
    }
  }
  const line = document.createElement('div');
  line.className = 'chatLine' + (message.playerId === state.id ? ' self' : '');
  if (message.system) {
    line.style.color = 'var(--dim)';
    line.textContent = message.text;
  } else {
    const name = document.createElement('b');
    name.textContent = (message.name || 'Wanderer') + ': ';
    const text = document.createElement('span');
    text.textContent = message.text;
    line.append(name, text);
  }
  dom.chatLog.append(line);
  while (dom.chatLog.children.length > 7) dom.chatLog.firstElementChild.remove();
  setTimeout(() => {
    line.style.transition = 'opacity 1.1s';
    line.style.opacity = '0';
    setTimeout(() => line.remove(), 1200);
  }, 26000);
}

async function sendChat(text) {
  if (!state.joined) return;
  try {
    const data = await request('/api/chat', { id: state.id, token: state.token, text });
    if (data.message) addMessage(data.message);
  } catch (error) {
    showToast(error.message);
  }
}

function sendEmote(name) {
  if (!state.joined || !state.me || !EMOTES[name]) return;
  state.me.emote = name;
  if (state.selfAvatar) spawnEmote(state.selfAvatar, name);
  setTimeout(() => {
    if (state.me && state.me.emote === name) state.me.emote = null;
  }, 700);
}

function applySnapshot(data) {
  updateOnline(data.count !== undefined ? data.count : (data.players || []).length, state.capacity);
  const seen = new Set();
  for (const player of data.players || []) {
    if (player.id === state.id) continue;
    seen.add(player.id);
    let avatar = state.remotes.get(player.id);
    if (!avatar) {
      avatar = createAvatar(player);
      state.remotes.set(player.id, avatar);
    }
    avatar.target.set(player.x, player.y, player.z);
    avatar.targetYaw = player.yaw;
    if (player.emote && player.emoteAt !== avatar.emoteAt) {
      avatar.emoteAt = player.emoteAt;
      spawnEmote(avatar, player.emote);
    }
    if (player.name !== avatar.name) {
      avatar.name = player.name;
      const old = avatar.label.material.map;
      avatar.label.material.map = makeLabelTexture(player.name, player.color);
      avatar.label.material.needsUpdate = true;
      if (old) old.dispose();
    }
  }
  for (const [id, avatar] of state.remotes) {
    if (seen.has(id)) continue;
    removeAvatar(avatar);
    state.remotes.delete(id);
  }
  for (const message of data.messages || []) addMessage(message);
}

async function poll() {
  if (!state.joined || state.polling) return;
  state.polling = true;
  try {
    const data = await request('/api/state', {
      id: state.id,
      token: state.token,
      x: state.me.pos.x,
      y: state.me.pos.y,
      z: state.me.pos.z,
      yaw: state.me.yaw,
      emote: state.me.emote
    });
    state.failures = 0;
    dom.connection.classList.remove('show');
    applySnapshot(data);
  } catch (error) {
    if (error.status === 403) {
      showToast('Your session ended. Rejoining the meadow…');
      setTimeout(() => window.location.reload(), 1100);
      return;
    }
    state.failures += 1;
    if (state.failures >= 3) dom.connection.classList.add('show');
  } finally {
    state.polling = false;
  }
}

function startPolling() {
  clearInterval(state.pollTimer);
  state.pollTimer = setInterval(poll, 140);
  poll();
}

async function refreshHealth() {
  if (state.joined) return;
  try {
    const response = await fetch('/api/health', { cache: 'no-store' });
    if (!response.ok) throw new Error('offline');
    const data = await response.json();
    updateOnline(data.players, data.capacity);
    dom.entryStatus.textContent = '';
  } catch (error) {
    dom.online.textContent = 'The meadow is offline';
    dom.entryStatus.textContent = 'Start the world with: node world/server.js';
  }
}

/* ------------------------------------------------------------------ */
/* World construction                                                  */
/* ------------------------------------------------------------------ */

function makeGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.22, 'rgba(255,248,232,0.92)');
  gradient.addColorStop(0.5, 'rgba(255,214,165,0.36)');
  gradient.addColorStop(1, 'rgba(255,214,165,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeLabelTexture(name, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.font = '600 42px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color || '#ffd6a5';
  ctx.shadowBlur = 20;
  ctx.fillStyle = '#fff8ee';
  ctx.fillText(String(name || 'Wanderer').slice(0, 20), 256, 66);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  if (renderer) texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

function buildSky() {
  skyGroup = new THREE.Group();
  scene.add(skyGroup);

  skyMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uSunDir: { value: new THREE.Vector3(-0.32, 0.2, 0.92).normalize() }
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      uniform float uTime;
      uniform vec3 uSunDir;
      void main() {
        vec3 dir = normalize(vPos);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 horizon = vec3(1.0, 0.52, 0.38);
        vec3 mid = vec3(0.30, 0.15, 0.36);
        vec3 top = vec3(0.045, 0.042, 0.12);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.34, h));
        col = mix(col, top, smoothstep(0.34, 0.92, h));
        float sun = pow(max(dot(dir, uSunDir), 0.0), 220.0);
        float halo = pow(max(dot(dir, uSunDir), 0.0), 7.0);
        col += vec3(1.0, 0.76, 0.48) * sun * 2.2;
        col += vec3(1.0, 0.52, 0.34) * halo * 0.16;
        float band = sin(dir.y * 20.0 + uTime * 0.03 + dir.x * 4.0) * 0.5 + 0.5;
        col += vec3(0.18, 0.08, 0.22) * band * 0.018;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), skyMaterial);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  skyGroup.add(sky);

  const starCount = 650;
  const positions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const y = 0.04 + Math.random() * 0.96;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    positions[i * 3] = Math.cos(theta) * radius * 78;
    positions[i * 3 + 1] = y * 78;
    positions[i * 3 + 2] = Math.sin(theta) * radius * 78;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const starMaterial = new THREE.PointsMaterial({
    color: 0xfff0d0,
    size: 1.25,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false
  });
  const stars = new THREE.Points(starGeometry, starMaterial);
  stars.renderOrder = -9;
  skyGroup.add(stars);

  const moon = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xfff0d6,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false
  }));
  moon.position.copy(skyMaterial.uniforms.uSunDir.value).multiplyScalar(62);
  moon.scale.set(7.5, 7.5, 1);
  moon.renderOrder = -8;
  skyGroup.add(moon);
}

function buildGround() {
  const minX = -34, maxX = 34, minZ = -14, maxZ = 42;
  const segX = 104, segZ = 92;
  const positions = new Float32Array((segX + 1) * (segZ + 1) * 3);
  const colors = new Float32Array((segX + 1) * (segZ + 1) * 3);
  const indices = new Uint32Array(segX * segZ * 6);
  let p = 0, c = 0, n = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const z = minZ + (iz / segZ) * (maxZ - minZ);
    for (let ix = 0; ix <= segX; ix++) {
      const x = minX + (ix / segX) * (maxX - minX);
      const y = terrainY(x, z) - 0.035;
      positions[p++] = x;
      positions[p++] = y;
      positions[p++] = z;

      const grain = core.noise2(x * 0.09 + state.seed, z * 0.09 + state.seed);
      const broad = core.noise2(x * 0.025 - state.seed, z * 0.03 + state.seed);
      const lavender = core.noise2(x * 0.07 + 9, z * 0.05 - 4);
      colors[c++] = 0.008 + grain * 0.012 + broad * 0.008 + lavender * 0.007;
      colors[c++] = 0.013 + grain * 0.018 + broad * 0.012 + lavender * 0.008;
      colors[c++] = 0.019 + grain * 0.024 + broad * 0.016 + lavender * 0.026;
    }
  }
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = a + 1;
      const d = a + segX + 1;
      const e = d + 1;
      indices[n++] = a; indices[n++] = d; indices[n++] = b;
      indices[n++] = b; indices[n++] = d; indices[n++] = e;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const ground = new THREE.Mesh(geometry, material);
  ground.frustumCulled = false;
  scene.add(ground);
}

function buildBlades() {
  const baked = core.bakeScene(state.scene, {
    blades: MAX_BLADES,
    segments: SEGMENTS,
    aspect: 1.85,
    ground: false
  });
  const mesh = baked.blades;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));

  // The core's colours are display values. A partial gamma keeps the dusk
  // purples saturated without crushing the stems to black on a dark ground.
  const gamma = 1.6;
  const linearColors = new Float32Array(mesh.colors.length);
  for (let i = 0; i < mesh.colors.length; i++) {
    linearColors[i] = Math.pow(mesh.colors[i], gamma);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(linearColors, 3));
  geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));

  const sway = new Float32Array(mesh.count);
  const phase = new Float32Array(mesh.count);
  for (let i = 0; i < mesh.count; i++) {
    const blade = Math.floor(i / PER_BLADE);
    const level = Math.floor((i % PER_BLADE) / 2);
    const v = level / SEGMENTS;
    sway[i] = v * v;
    const x = mesh.positions[blade * PER_BLADE * 3];
    const z = mesh.positions[blade * PER_BLADE * 3 + 2];
    phase[i] = core.hash2(x * 3.1 + state.seed, z * 2.7 - state.seed) * Math.PI * 2;
  }
  geometry.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geometry.computeBoundingSphere();

  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWind = uniforms.uWind;
    shader.vertexShader = `
      uniform float uTime;
      uniform float uWind;
      attribute float aSway;
      attribute float aPhase;
    ` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float fwSway = sin(uTime * 1.55 + aPhase + position.x * 0.55 + position.z * 0.34);
      float fwSway2 = cos(uTime * 1.05 + aPhase * 1.3 + position.z * 0.24);
      transformed.x += fwSway * aSway * 0.22 * uWind;
      transformed.z += fwSway2 * aSway * 0.10 * uWind;
      transformed.y += abs(fwSway) * aSway * 0.035 * uWind;
    `);
  };
  material.customProgramCacheKey = () => 'fieldwork-world-sway';

  fieldMesh = new THREE.Mesh(geometry, material);
  fieldMesh.frustumCulled = false;
  scene.add(fieldMesh);
}

function makeMoteSystem(count, options) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const data = [];
  const palette = options.colors.map((value) => new THREE.Color(value));
  for (let i = 0; i < count; i++) {
    const x = BOUNDS.minX + Math.random() * (BOUNDS.maxX - BOUNDS.minX);
    const z = BOUNDS.minZ + Math.random() * (BOUNDS.maxZ - BOUNDS.minZ);
    const y = terrainY(x, z) + options.minY + Math.random() * options.spreadY;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    const color = palette[Math.floor(Math.random() * palette.length)];
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
    data.push({
      x, y, z,
      phase: Math.random() * Math.PI * 2,
      speed: options.speed * (0.6 + Math.random() * 0.8),
      ampX: options.ampX * (0.5 + Math.random()),
      ampY: options.ampY * (0.4 + Math.random()),
      ampZ: options.ampZ * (0.5 + Math.random())
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    map: glowTexture,
    size: options.size,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: options.opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  return { points, data };
}

function buildMotes() {
  const firefly = makeMoteSystem(270, {
    minY: 0.45,
    spreadY: 3.4,
    speed: 0.55,
    ampX: 0.75,
    ampY: 0.42,
    ampZ: 0.75,
    size: 0.19,
    opacity: 0.9,
    colors: ['#ffd6a5', '#ffe8b0', '#ffadad', '#d8c7ff', '#9bf6ff']
  });
  fireflies = firefly.points;
  fireflyData = firefly.data;

  const dust = makeMoteSystem(460, {
    minY: 0.25,
    spreadY: 2.6,
    speed: 0.24,
    ampX: 0.45,
    ampY: 0.22,
    ampZ: 0.45,
    size: 0.07,
    opacity: 0.45,
    colors: ['#fff4dc', '#ffe0bd', '#e8dcff']
  });
  pollen = dust.points;
  pollenData = dust.data;
}

function buildMist() {
  for (let i = 0; i < 14; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture,
      color: i % 3 === 0 ? 0xbdb2ff : 0xffd6a5,
      transparent: true,
      opacity: 0.045 + Math.random() * 0.035,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    }));
    const x = BOUNDS.minX + Math.random() * (BOUNDS.maxX - BOUNDS.minX);
    const z = BOUNDS.minZ + Math.random() * (BOUNDS.maxZ - BOUNDS.minZ);
    sprite.position.set(x, terrainY(x, z) + 1.4 + Math.random() * 1.6, z);
    sprite.scale.set(16 + Math.random() * 12, 4 + Math.random() * 3, 1);
    sprite.renderOrder = 2;
    scene.add(sprite);
    mist.push(sprite);
    mistData.push({ baseX: x, phase: Math.random() * Math.PI * 2, speed: 0.03 + Math.random() * 0.05 });
  }
}

function createAvatar(player) {
  const group = new THREE.Group();
  const color = new THREE.Color(player.color || '#ffd6a5');

  const coreMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.24, 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, fog: false })
  );
  group.add(coreMesh);

  const inner = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 12, 12),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    })
  );
  group.add(inner);

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false
  }));
  glow.scale.set(2.4, 2.4, 1);
  group.add(glow);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.56, 48),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -1.04;
  group.add(ring);

  const label = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeLabelTexture(player.name, player.color),
    transparent: true,
    depthWrite: false,
    depthTest: false,
    fog: false
  }));
  label.scale.set(3.1, 0.78, 1);
  label.position.y = 1.12;
  label.renderOrder = 999;
  group.add(label);

  group.position.set(player.x || 0, player.y || 0, player.z || 0);
  scene.add(group);
  return {
    group,
    core: coreMesh,
    inner,
    glow,
    ring,
    label,
    name: player.name,
    color: player.color,
    target: new THREE.Vector3(player.x || 0, player.y || 0, player.z || 0),
    targetYaw: player.yaw || 0,
    phase: Math.random() * Math.PI * 2,
    emoteAt: player.emoteAt || 0
  };
}

function removeAvatar(avatar) {
  scene.remove(avatar.group);
  avatar.group.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    if (object.material) {
      if (object.material.map && object.material.map !== glowTexture) object.material.map.dispose();
      object.material.dispose();
    }
  });
}

function spawnEmote(avatar, name) {
  const emote = EMOTES[name] || EMOTES.bloom;
  const color = new THREE.Color(emote.color);
  const position = avatar.group.position.clone();
  position.y -= 0.9;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.4, 48),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(position);
  scene.add(ring);

  const burst = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false
  }));
  burst.position.copy(avatar.group.position);
  burst.scale.set(1.3, 1.3, 1);
  scene.add(burst);

  state.effects.push({ ring, burst, life: 0, duration: 1.35, name });
}

function updateEffects(dt) {
  for (let i = state.effects.length - 1; i >= 0; i--) {
    const effect = state.effects[i];
    effect.life += dt;
    const k = Math.min(1, effect.life / effect.duration);
    const fade = 1 - k;
    effect.ring.scale.setScalar(1 + k * 4.2);
    effect.ring.material.opacity = fade * 0.8;
    effect.burst.scale.setScalar(1.3 + k * 2.8);
    effect.burst.material.opacity = fade * 0.7;
    effect.burst.position.y += dt * 0.5;
    if (k >= 1) {
      scene.remove(effect.ring);
      scene.remove(effect.burst);
      effect.ring.geometry.dispose();
      effect.ring.material.dispose();
      effect.burst.material.dispose();
      state.effects.splice(i, 1);
    }
  }
}

function animateAvatar(avatar, t) {
  avatar.glow.scale.setScalar(2.35 + Math.sin(t * 1.8 + avatar.phase) * 0.18);
  avatar.inner.scale.setScalar(0.9 + Math.sin(t * 3.1 + avatar.phase) * 0.16);
  avatar.ring.scale.setScalar(1 + Math.sin(t * 1.3 + avatar.phase) * 0.06);
  avatar.ring.material.opacity = 0.24 + 0.08 * Math.sin(t * 1.6 + avatar.phase);
}

function updateMotes(t) {
  if (fireflies) {
    const positions = fireflies.geometry.attributes.position;
    for (let i = 0; i < fireflyData.length; i++) {
      const d = fireflyData[i];
      positions.array[i * 3] = d.x + Math.sin(t * d.speed + d.phase) * d.ampX;
      positions.array[i * 3 + 1] = d.y + Math.sin(t * d.speed * 1.4 + d.phase * 1.7) * d.ampY;
      positions.array[i * 3 + 2] = d.z + Math.cos(t * d.speed * 0.8 + d.phase) * d.ampZ;
    }
    positions.needsUpdate = true;
  }
  if (pollen) {
    const positions = pollen.geometry.attributes.position;
    for (let i = 0; i < pollenData.length; i++) {
      const d = pollenData[i];
      positions.array[i * 3] = d.x + Math.sin(t * d.speed + d.phase) * d.ampX;
      positions.array[i * 3 + 1] = d.y + Math.sin(t * d.speed * 1.2 + d.phase * 1.3) * d.ampY;
      positions.array[i * 3 + 2] = d.z + Math.cos(t * d.speed * 0.7 + d.phase * 0.8) * d.ampZ;
    }
    positions.needsUpdate = true;
  }
}

function updateMist(t) {
  for (let i = 0; i < mist.length; i++) {
    const sprite = mist[i];
    const data = mistData[i];
    sprite.position.x = data.baseX + Math.sin(t * data.speed + data.phase) * 3.5;
  }
}

async function buildWorld() {
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: dom.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
  } catch (error) {
    throw new Error('This meadow needs WebGL 2. Try a current browser with hardware acceleration.');
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.setClearColor(0x17102b, 1);

  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x2a1f3d, 0.018);
  camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.1, 180);
  glowTexture = makeGlowTexture();

  dom.loadingText.textContent = 'Opening the sky…';
  await tick();
  buildSky();

  dom.loadingText.textContent = 'Shaping the hills…';
  await tick();
  buildGround();

  dom.loadingText.textContent = 'Growing ' + MAX_BLADES.toLocaleString() + ' stems…';
  await tick();
  buildBlades();

  dom.loadingText.textContent = 'Waking the fireflies…';
  await tick();
  buildMotes();
  buildMist();

  state.selfAvatar = createAvatar({
    name: state.me.name,
    color: state.me.color,
    x: state.me.pos.x,
    y: state.me.pos.y,
    z: state.me.pos.z
  });
  state.selfAvatar.label.visible = true;

  uniforms.uWind.value = Math.max(0.3, state.scene.wind);
  updateCamera(0, true);
  resize();
}

/* ------------------------------------------------------------------ */
/* Movement, camera and input                                          */
/* ------------------------------------------------------------------ */

function updatePlayer(dt) {
  if (!state.me) return;
  const typing = document.activeElement === dom.chatInput;
  let ix = 0;
  let iz = 0;
  if (!typing) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
  }
  ix += state.touch.x;
  iz += state.touch.y;
  const length = Math.hypot(ix, iz);
  if (length > 1) {
    ix /= length;
    iz /= length;
  }

  const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const speed = sprint ? 6.4 : 3.9;
  const forward = new THREE.Vector3(Math.sin(look.yaw), 0, Math.cos(look.yaw));
  const right = new THREE.Vector3(Math.cos(look.yaw), 0, -Math.sin(look.yaw));
  const desired = forward.multiplyScalar(iz).add(right.multiplyScalar(ix)).multiplyScalar(speed);
  const lambda = length > 0.02 ? 9 : 6;
  state.me.vel.x = damp(state.me.vel.x, desired.x, lambda, dt);
  state.me.vel.z = damp(state.me.vel.z, desired.z, lambda, dt);
  state.me.pos.x = clamp(state.me.pos.x + state.me.vel.x * dt, BOUNDS.minX, BOUNDS.maxX);
  state.me.pos.z = clamp(state.me.pos.z + state.me.vel.z * dt, BOUNDS.minZ, BOUNDS.maxZ);
  if (length > 0.05) state.me.yaw = Math.atan2(state.me.vel.x, state.me.vel.z);

  const floor = terrainY(state.me.pos.x, state.me.pos.z) + 1.15;
  state.me.vy -= 12 * dt;
  state.me.pos.y += state.me.vy * dt;
  if (state.me.pos.y <= floor) {
    state.me.pos.y = floor;
    state.me.vy = 0;
    state.me.grounded = true;
  } else {
    state.me.grounded = false;
  }
}

function updateCamera(dt, snap = false) {
  if (!state.me || !camera) return;
  const target = state.me.pos.clone();
  target.y += 0.55;
  const distance = 7.4;
  const cosPitch = Math.cos(look.pitch);
  const desired = new THREE.Vector3(
    target.x - Math.sin(look.yaw) * cosPitch * distance,
    target.y + Math.sin(look.pitch) * distance + 1.0,
    target.z - Math.cos(look.yaw) * cosPitch * distance
  );
  const floor = terrainY(desired.x, desired.z) + 1.15;
  if (desired.y < floor) desired.y = floor;
  if (snap) camera.position.copy(desired);
  else camera.position.lerp(desired, 1 - Math.exp(-dt * 7));
  camera.lookAt(target);
}

function resize() {
  if (!renderer || !camera) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
}

function onPointerDown(event) {
  if (event.target !== dom.canvas) return;
  look.dragging = true;
  look.lastX = event.clientX;
  look.lastY = event.clientY;
  dom.canvas.classList.add('dragging');
  if (dom.canvas.setPointerCapture) dom.canvas.setPointerCapture(event.pointerId);
}

function onPointerMove(event) {
  if (!look.dragging) return;
  const dx = event.clientX - look.lastX;
  const dy = event.clientY - look.lastY;
  look.lastX = event.clientX;
  look.lastY = event.clientY;
  look.yaw -= dx * 0.0045;
  look.pitch = clamp(look.pitch + dy * 0.003, 0.02, 0.92);
}

function onPointerUp() {
  look.dragging = false;
  dom.canvas.classList.remove('dragging');
}

function bindInput() {
  window.addEventListener('keydown', (event) => {
    if (!state.joined) return;
    if (event.target === dom.chatInput) {
      if (event.key === 'Escape') dom.chatInput.blur();
      return;
    }
    if (event.code === 'Enter') {
      event.preventDefault();
      dom.chatInput.focus();
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      if (state.joined && state.me && state.me.grounded) {
        state.me.vy = 4.6;
        state.me.grounded = false;
      }
      return;
    }
    if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3' || event.code === 'Digit4') {
      const index = Number(event.code.slice(-1)) - 1;
      sendEmote(EMOTE_NAMES[index]);
      return;
    }
    keys.add(event.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  dom.canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  dom.canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  const stick = { active: false, pointer: null };
  const stickMove = (event) => {
    if (!stick.active) return;
    const rect = dom.stick.getBoundingClientRect();
    const max = rect.width * 0.31;
    let dx = event.clientX - (rect.left + rect.width / 2);
    let dy = event.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy);
    if (length > max) {
      dx = (dx / length) * max;
      dy = (dy / length) * max;
    }
    state.touch.x = dx / max;
    state.touch.y = -dy / max;
    dom.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const stickEnd = () => {
    stick.active = false;
    stick.pointer = null;
    state.touch.x = 0;
    state.touch.y = 0;
    dom.knob.style.transform = 'translate(0, 0)';
  };
  dom.stick.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    stick.active = true;
    stick.pointer = event.pointerId;
    if (dom.stick.setPointerCapture) dom.stick.setPointerCapture(event.pointerId);
    stickMove(event);
  });
  dom.stick.addEventListener('pointermove', stickMove);
  dom.stick.addEventListener('pointerup', stickEnd);
  dom.stick.addEventListener('pointercancel', stickEnd);

  dom.chatForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = dom.chatInput.value.trim();
    dom.chatInput.value = '';
    if (text) sendChat(text);
    else dom.chatInput.blur();
  });

  for (const button of dom.emotes.querySelectorAll('[data-emote]')) {
    button.addEventListener('click', () => sendEmote(button.dataset.emote));
  }

  dom.sound.addEventListener('click', () => {
    const muted = audio.toggle();
    dom.sound.textContent = muted ? 'Sound off' : 'Sound on';
    dom.sound.setAttribute('aria-pressed', String(!muted));
  });

  dom.leave.addEventListener('click', () => leaveWorld());
  window.addEventListener('pagehide', () => leaveBeacon());
  window.addEventListener('resize', resize);
}

function leaveBeacon() {
  if (!state.id || !state.token) return;
  const body = JSON.stringify({ id: state.id, token: state.token });
  if (navigator.sendBeacon) {
    navigator.sendBeacon('/api/leave', new Blob([body], { type: 'application/json' }));
  } else {
    fetch('/api/leave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  }
}

function leaveWorld() {
  leaveBeacon();
  audio.stop();
  state.joined = false;
  clearInterval(state.pollTimer);
  cancelAnimationFrame(state.raf);
  setTimeout(() => window.location.reload(), 180);
}

/* ------------------------------------------------------------------ */
/* Frame loop                                                          */
/* ------------------------------------------------------------------ */

function frame(now) {
  if (!state.joined) return;
  const dt = Math.min(0.05, (now - state.last) / 1000 || 0);
  state.last = now;
  state.time += dt;
  const t = state.time;

  updatePlayer(dt);
  updateCamera(dt);
  uniforms.uTime.value = t;

  if (state.selfAvatar) {
    state.selfAvatar.group.position.set(
      state.me.pos.x,
      state.me.pos.y + Math.sin(t * 2.2) * 0.05,
      state.me.pos.z
    );
    animateAvatar(state.selfAvatar, t);
  }

  for (const avatar of state.remotes.values()) {
    const bob = Math.sin(t * 2 + avatar.phase) * 0.05;
    avatar.group.position.x = damp(avatar.group.position.x, avatar.target.x, 9, dt);
    avatar.group.position.y = damp(avatar.group.position.y, avatar.target.y + bob, 9, dt);
    avatar.group.position.z = damp(avatar.group.position.z, avatar.target.z, 9, dt);
    animateAvatar(avatar, t);
  }

  updateEffects(dt);
  updateMotes(t);
  updateMist(t);
  if (skyGroup) skyGroup.position.copy(camera.position);

  renderer.render(scene, camera);
  state.raf = requestAnimationFrame(frame);
}

/* ------------------------------------------------------------------ */
/* Ambient audio                                                       */
/* ------------------------------------------------------------------ */

function MeadowAudio() {
  this.ctx = null;
  this.master = null;
  this.muted = false;
  this.timer = 0;
}

MeadowAudio.prototype.start = function start() {
  if (this.ctx) {
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return;
  }
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  const ctx = new AudioContextClass();
  this.ctx = ctx;

  const master = ctx.createGain();
  master.gain.value = 0.16;
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.knee.value = 18;
  compressor.ratio.value = 3;
  master.connect(compressor);
  compressor.connect(ctx.destination);
  this.master = master;

  const convolver = ctx.createConvolver();
  const length = Math.floor(ctx.sampleRate * 2.8);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.4);
    }
  }
  convolver.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  convolver.connect(wet);
  wet.connect(master);

  const pad = ctx.createGain();
  pad.gain.value = 0.0001;
  pad.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 4);
  pad.connect(master);
  pad.connect(convolver);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 720;
  filter.Q.value = 0.4;
  filter.connect(pad);

  [110, 164.81, 220, 277.18].forEach((frequency, index) => {
    const oscillator = ctx.createOscillator();
    oscillator.type = index % 2 ? 'triangle' : 'sine';
    oscillator.frequency.value = frequency;
    oscillator.detune.value = (index - 1.5) * 4;
    const gain = ctx.createGain();
    gain.gain.value = 0.05 / (index + 1);
    oscillator.connect(gain);
    gain.connect(filter);
    oscillator.start();

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05 + index * 0.017;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 3 + index * 2;
    lfo.connect(lfoGain);
    lfoGain.connect(oscillator.detune);
    lfo.start();
  });

  const notes = [440, 493.88, 554.37, 659.25, 739.99, 880, 987.77];
  const chime = () => {
    if (!this.ctx || this.muted) return;
    const time = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.value = notes[Math.floor(Math.random() * notes.length)];
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.032, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 3.2);
    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() * 2 - 1) * 0.7;
    oscillator.connect(gain);
    gain.connect(pan);
    pan.connect(master);
    pan.connect(convolver);
    oscillator.start(time);
    oscillator.stop(time + 3.4);
  };
  const schedule = () => {
    if (!this.ctx) return;
    this.timer = setTimeout(() => {
      chime();
      schedule();
    }, 3600 + Math.random() * 4800);
  };
  schedule();
};

MeadowAudio.prototype.toggle = function toggle() {
  this.muted = !this.muted;
  if (this.master && this.ctx) {
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.16, this.ctx.currentTime, 0.12);
  }
  return this.muted;
};

MeadowAudio.prototype.stop = function stop() {
  clearTimeout(this.timer);
  if (this.ctx) {
    this.ctx.close().catch(() => {});
    this.ctx = null;
    this.master = null;
  }
};

/* ------------------------------------------------------------------ */
/* Entry                                                               */
/* ------------------------------------------------------------------ */

async function join(name) {
  if (state.joining) return;
  state.joining = true;
  dom.enter.disabled = true;
  dom.entryStatus.textContent = '';
  audio.start();

  try {
    const data = await request('/api/join', { name });
    state.id = data.id;
    state.token = data.token;
    state.name = data.name || name;
    state.color = data.color || '#ffd6a5';
    state.scene = core.normalizeScene(data.world).scene;
    state.seed = state.scene.seed;
    state.terrain = state.scene.terrain;
    state.capacity = data.capacity || 64;
    state.me = {
      id: data.id,
      name: state.name,
      color: state.color,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      vy: 0,
      yaw: 0,
      emote: null,
      grounded: true
    };
    const self = (data.players || []).find((player) => player.id === data.id);
    if (self) {
      state.me.pos.set(self.x, self.y, self.z);
      state.me.yaw = self.yaw || 0;
    } else {
      state.me.pos.set(0, terrainY(0, 8) + 1.15, 8);
    }
    look.yaw = 0;
    look.pitch = 0.2;

    dom.entry.classList.add('hidden');
    dom.loading.classList.remove('hidden');
    dom.loadingText.textContent = 'Calling the meadow…';
    await tick();
    await buildWorld();

    state.joined = true;
    dom.loading.classList.add('hidden');
    dom.hud.classList.remove('hidden');
    dom.worldMeta.textContent = state.scene.name + ' · ' + state.scene.light;
    updateOnline((data.players || []).length, data.capacity);
    for (const message of data.messages || []) addMessage(message);
    addMessage({ system: true, text: 'You are in the meadow. Say hello, or just wander.' });
    showToast('Welcome, ' + state.name + '.');
    startPolling();
    state.last = performance.now();
    state.raf = requestAnimationFrame(frame);
  } catch (error) {
    state.joining = false;
    dom.enter.disabled = false;
    dom.entryStatus.textContent = error.message || 'Could not enter the meadow.';
    if (state.id && state.token) leaveBeacon();
    state.id = null;
    state.token = null;
    state.joined = false;
    dom.entry.classList.remove('hidden');
    dom.loading.classList.add('hidden');
    audio.stop();
    return;
  }
  state.joining = false;
  dom.enter.disabled = false;
}

function boot() {
  const savedName = localStorage.getItem('fieldwork-world-name');
  if (savedName) dom.name.value = savedName.slice(0, 20);

  dom.joinForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = dom.name.value.trim().slice(0, 20) || 'Wanderer';
    localStorage.setItem('fieldwork-world-name', name);
    join(name);
  });

  bindInput();
  refreshHealth();
  setInterval(refreshHealth, 15000);
  window.addEventListener('beforeunload', leaveBeacon);
}

window.FieldworkWorld = {
  getState() {
    return {
      joined: state.joined,
      id: state.id,
      name: state.me && state.me.name,
      pos: state.me ? { x: state.me.pos.x, y: state.me.pos.y, z: state.me.pos.z } : null,
      online: state.joined ? state.remotes.size + 1 : 0,
      remotes: [...state.remotes.values()].map((avatar) => ({
        name: avatar.name,
        x: avatar.group.position.x,
        y: avatar.group.position.y,
        z: avatar.group.position.z
      })),
      effects: state.effects.length,
      scene: state.scene ? {
        name: state.scene.name,
        flora: state.scene.flora,
        light: state.scene.light,
        seed: state.scene.seed
      } : null
    };
  },
  sendEmote
};

if (!core) {
  dom.entryStatus.textContent = 'Fieldwork core did not load. Serve this folder with node world/server.js.';
} else {
  boot();
}
