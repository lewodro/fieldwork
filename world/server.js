#!/usr/bin/env node
/*
 * Fieldwork World server.
 *
 * Zero-dependency HTTP server for the shared meadow:
 *   - serves the world client and the Fieldwork core
 *   - keeps in-memory presence, emotes and a short chat feed
 *
 * This is intentionally a single-process prototype. Restarting the server
 * clears the room. Deploy one instance and put it behind HTTPS.
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const core = require('../fieldwork-core.js');

const WORLD_DIR = __dirname;
const REPO_DIR = path.resolve(__dirname, '..');
const CORE_FILE = path.join(REPO_DIR, 'fieldwork-core.js');

const DEFAULT_PORT = 8787;
const DEFAULT_HOST = '0.0.0.0';
const MAX_BODY = 4096;
const MAX_PLAYERS = 64;
const PLAYER_TTL = 20000;
const CHAT_TTL = 30000;
const CHAT_COOLDOWN = 900;

const COLORS = ['#ffd6a5', '#ffadad', '#bdb2ff', '#a0c4ff', '#9bf6ff', '#caffbf', '#fdffb6', '#ffc6ff'];
const EMOTES = new Set(['bloom', 'wave', 'ripple', 'sparkle']);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function cleanName(value) {
  const name = String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
  return name || 'Wanderer';
}

function cleanText(value) {
  return String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

function worldScene() {
  const scene = core.normalizeScene(core.presetScene(process.env.WORLD_PRESET || 'lavender-dusk')).scene;
  scene.name = process.env.WORLD_NAME || 'The Luminous Meadow';
  scene.seed = core.integer(process.env.WORLD_SEED, 1, 99999, scene.seed);
  scene.wind = core.number(process.env.WORLD_WIND, 0, 2, 0.55);
  return scene;
}

function spawnPoint(scene, index) {
  const angle = index * 2.399963229728653;
  const radius = 2.6 + (index % 5) * 0.85;
  const x = Math.cos(angle) * radius;
  const z = 8 + Math.sin(angle) * radius;
  const y = core.terrainHeight(x, z, scene.seed, scene.terrain) + 1.15;
  return { x, y, z };
}

function sendJson(response, status, data) {
  const body = JSON.stringify(data);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(body);
}

function readJson(request, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    request.on('data', (chunk) => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (tooLarge) {
        const error = new Error('Request body is too large.');
        error.status = 413;
        reject(error);
        return;
      }
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (error) {
        const wrapped = new Error('Invalid JSON body.');
        wrapped.status = 400;
        reject(wrapped);
      }
    });
    request.on('error', reject);
  });
}

function staticPath(urlPath) {
  if (urlPath === '/fieldwork-core.js') return CORE_FILE;
  let name = urlPath === '/' ? '/index.html' : urlPath;
  try {
    name = decodeURIComponent(name);
  } catch (error) {
    return null;
  }
  if (name.includes('\0')) return null;
  const file = path.resolve(WORLD_DIR, '.' + name);
  if (file !== WORLD_DIR && !file.startsWith(WORLD_DIR + path.sep)) return null;
  return file;
}

function createServer(options) {
  const settings = options || {};
  const maxPlayers = settings.maxPlayers || Number(process.env.MAX_PLAYERS) || MAX_PLAYERS;
  const playerTtl = settings.playerTtl || PLAYER_TTL;
  const chatTtl = settings.chatTtl || CHAT_TTL;
  const chatCooldown = settings.chatCooldown !== undefined ? settings.chatCooldown : CHAT_COOLDOWN;
  const scene = settings.scene || worldScene();
  const startedAt = Date.now();
  const players = new Map();
  const messages = [];

  function publicWorld() {
    return Object.assign({}, scene);
  }

  function prune(now) {
    for (const [id, player] of players) {
      if (now - player.lastSeen > playerTtl) players.delete(id);
    }
    while (messages.length && now - messages[0].at > chatTtl) messages.shift();
    if (messages.length > 40) messages.splice(0, messages.length - 40);
  }

  function snapshot(now) {
    prune(now);
    return [...players.values()].map((player) => ({
      id: player.id,
      name: player.name,
      color: player.color,
      x: Math.round(player.x * 1000) / 1000,
      y: Math.round(player.y * 1000) / 1000,
      z: Math.round(player.z * 1000) / 1000,
      yaw: Math.round(player.yaw * 1000) / 1000,
      emote: player.emote,
      emoteAt: player.emoteAt,
      joinedAt: player.joinedAt
    }));
  }

  function recentMessages() {
    return messages.slice(-12);
  }

  function auth(body) {
    if (!body || typeof body.id !== 'string' || typeof body.token !== 'string') return null;
    const player = players.get(body.id);
    if (!player || player.token !== body.token) return null;
    return player;
  }

  async function handleApi(request, response, url) {
    if (url.pathname === '/api/health' && request.method === 'GET') {
      prune(Date.now());
      sendJson(response, 200, {
        ok: true,
        name: scene.name,
        players: players.size,
        capacity: maxPlayers,
        uptime: Math.round((Date.now() - startedAt) / 1000),
        world: { flora: scene.flora, light: scene.light, seed: scene.seed }
      });
      return;
    }

    if (url.pathname === '/api/join' && request.method === 'POST') {
      const body = await readJson(request, MAX_BODY);
      prune(Date.now());
      if (players.size >= maxPlayers) {
        sendJson(response, 503, { error: 'The meadow is full right now. Try again in a moment.' });
        return;
      }
      const id = crypto.randomUUID();
      const token = crypto.randomBytes(24).toString('hex');
      const name = cleanName(body.name);
      const color = COLORS[Math.floor(Math.random() * COLORS.length)];
      const spawn = spawnPoint(scene, players.size);
      const now = Date.now();
      players.set(id, {
        id,
        token,
        name,
        color,
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
        yaw: 0,
        emote: null,
        emoteAt: 0,
        joinedAt: now,
        lastSeen: now,
        lastChatAt: 0
      });
      sendJson(response, 200, {
        id,
        token,
        name,
        color,
        world: publicWorld(),
        players: snapshot(now),
        messages: recentMessages(),
        serverTime: now,
        capacity: maxPlayers
      });
      return;
    }

    if (url.pathname === '/api/state' && request.method === 'POST') {
      const body = await readJson(request, MAX_BODY);
      const player = auth(body);
      if (!player) {
        sendJson(response, 403, { error: 'Your session has ended. Rejoin the meadow.' });
        return;
      }
      const now = Date.now();
      if (typeof body.x === 'number' && Number.isFinite(body.x)) player.x = clamp(body.x, -26, 26);
      if (typeof body.y === 'number' && Number.isFinite(body.y)) player.y = clamp(body.y, -2, 30);
      if (typeof body.z === 'number' && Number.isFinite(body.z)) player.z = clamp(body.z, -12, 38);
      if (typeof body.yaw === 'number' && Number.isFinite(body.yaw)) player.yaw = body.yaw;
      if (body.emote === null || body.emote === '') {
        player.emote = null;
      } else if (typeof body.emote === 'string' && EMOTES.has(body.emote) && body.emote !== player.emote) {
        player.emote = body.emote;
        player.emoteAt = now;
      }
      player.lastSeen = now;
      sendJson(response, 200, {
        serverTime: now,
        players: snapshot(now),
        messages: recentMessages(),
        count: players.size
      });
      return;
    }

    if (url.pathname === '/api/chat' && request.method === 'POST') {
      const body = await readJson(request, MAX_BODY);
      const player = auth(body);
      if (!player) {
        sendJson(response, 403, { error: 'Your session has ended. Rejoin the meadow.' });
        return;
      }
      const now = Date.now();
      if (now - player.lastChatAt < chatCooldown) {
        sendJson(response, 429, { error: 'Give the meadow a second between messages.' });
        return;
      }
      const text = cleanText(body.text);
      if (!text) {
        sendJson(response, 400, { error: 'Write something first.' });
        return;
      }
      player.lastChatAt = now;
      const message = {
        id: crypto.randomUUID(),
        playerId: player.id,
        name: player.name,
        color: player.color,
        text,
        at: now
      };
      messages.push(message);
      sendJson(response, 200, { ok: true, message });
      return;
    }

    if (url.pathname === '/api/leave' && request.method === 'POST') {
      const body = await readJson(request, MAX_BODY);
      const player = auth(body);
      if (player) players.delete(player.id);
      sendJson(response, 200, { ok: true });
      return;
    }

    sendJson(response, 404, { error: 'Unknown API route.' });
  }

  function serveStatic(request, response, url) {
    const file = staticPath(url.pathname);
    if (!file) {
      sendJson(response, 404, { error: 'Not found.' });
      return;
    }
    fs.stat(file, (error, stats) => {
      if (error || !stats.isFile()) {
        sendJson(response, 404, { error: 'Not found.' });
        return;
      }
      const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
      const cache = file.includes(path.sep + 'vendor' + path.sep)
        ? 'public, max-age=31536000, immutable'
        : 'no-cache';
      response.writeHead(200, {
        'Content-Type': type,
        'Content-Length': stats.size,
        'Cache-Control': cache,
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer'
      });
      if (request.method === 'HEAD') {
        response.end();
        return;
      }
      const stream = fs.createReadStream(file);
      stream.on('error', () => response.destroy());
      stream.pipe(response);
    });
  }

  const server = http.createServer((request, response) => {
    let url;
    try {
      url = new URL(request.url, 'http://localhost');
    } catch (error) {
      sendJson(response, 400, { error: 'Bad request.' });
      return;
    }

    if (url.pathname.startsWith('/api/')) {
      handleApi(request, response, url).catch((error) => {
        if (response.headersSent) return;
        sendJson(response, error.status || 500, { error: error.status ? error.message : 'Server error.' });
      });
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      sendJson(response, 405, { error: 'Method not allowed.' });
      return;
    }
    serveStatic(request, response, url);
  });

  const pruner = setInterval(() => prune(Date.now()), 5000);
  pruner.unref();
  server.on('close', () => clearInterval(pruner));

  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || DEFAULT_PORT);
  const host = process.env.HOST || DEFAULT_HOST;
  const server = createServer();
  server.listen(port, host, () => {
    const shown = host === '0.0.0.0' || host === '::' ? 'localhost' : host;
    console.log('Fieldwork World — ' + (process.env.WORLD_NAME || 'The Luminous Meadow'));
    console.log('  http://' + shown + ':' + port);
    console.log('  sharing: allow the port through your firewall or deploy this folder.');
  });
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

module.exports = { createServer, cleanName, cleanText, EMOTES, COLORS };
