import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createServer, cleanName, cleanText } = require('../server.js');

async function start(options) {
  const server = createServer(options);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

async function post(base, path, body) {
  const response = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }
  return { status: response.status, data };
}

async function join(base, name) {
  const result = await post(base, '/api/join', { name });
  assert.equal(result.status, 200);
  return result.data;
}

test('sanitizers keep names and chat safe and short', () => {
  assert.equal(cleanName('  <b>Ada</b>  '), 'Ada');
  assert.equal(cleanName(''), 'Wanderer');
  assert.equal(cleanName('x'.repeat(60)).length, 20);
  assert.equal(cleanName('a\u0000\n b'), 'a b');
  assert.equal(cleanText('  hello\n\tworld  '), 'hello world');
  assert.equal(cleanText('x'.repeat(300)).length, 140);
});

test('serves the world client, core and rejects traversal', async () => {
  const world = await start();
  try {
    const index = await fetch(world.base + '/');
    assert.equal(index.status, 200);
    assert.match(index.headers.get('content-type'), /text\/html/);
    const html = await index.text();
    assert.match(html, /Fieldwork World/);
    assert.match(html, /world\.js/);

    const core = await fetch(world.base + '/fieldwork-core.js');
    assert.equal(core.status, 200);
    assert.match(await core.text(), /Fieldwork Core/);

    const client = await fetch(world.base + '/world.js');
    assert.equal(client.status, 200);
    assert.match(client.headers.get('content-type'), /javascript/);

    const missing = await fetch(world.base + '/nope.txt');
    assert.equal(missing.status, 404);

    const traversal = await fetch(world.base + '/%2e%2e/package.json');
    assert.equal(traversal.status, 404);

    const health = await (await fetch(world.base + '/api/health')).json();
    assert.equal(health.ok, true);
    assert.equal(health.players, 0);
    assert.equal(health.world.flora, 'lavender');
    assert.equal(health.world.light, 'dusk');
  } finally {
    await world.close();
  }
});

test('two players see each other, move, emote, chat and leave', async () => {
  const world = await start({ chatCooldown: 0 });
  try {
    const ada = await join(world.base, ' Ada ');
    assert.equal(ada.name, 'Ada');
    assert.ok(ada.id && ada.token && ada.color);
    assert.equal(ada.world.name, 'The Luminous Meadow');
    assert.equal(ada.world.flora, 'lavender');
    assert.equal(ada.world.seed, 18);
    assert.equal(ada.players.length, 1);

    const bash = await join(world.base, 'Bash');
    assert.equal(bash.players.length, 2);

    const moved = await post(world.base, '/api/state', {
      id: ada.id, token: ada.token, x: 5, y: 2, z: 12, yaw: 1.25, emote: 'bloom'
    });
    assert.equal(moved.status, 200);
    const seen = moved.data.players.find((player) => player.id === bash.id);
    assert.deepEqual(
      { name: seen.name, x: seen.x, z: seen.z },
      { name: 'Bash', x: -2.544, z: 10.33 }
    );

    const polled = await post(world.base, '/api/state', {
      id: bash.id, token: bash.token, x: bash.players.find((p) => p.id === bash.id).x, y: 1, z: 10
    });
    const adaSeen = polled.data.players.find((player) => player.id === ada.id);
    assert.equal(adaSeen.x, 5);
    assert.equal(adaSeen.z, 12);
    assert.equal(adaSeen.yaw, 1.25);
    assert.equal(adaSeen.emote, 'bloom');
    assert.ok(adaSeen.emoteAt > 0);
    assert.equal(polled.data.count, 2);

    const cleared = await post(world.base, '/api/state', {
      id: ada.id, token: ada.token, x: 5, y: 2, z: 12, yaw: 1.25, emote: null
    });
    assert.equal(cleared.status, 200);
    const afterClear = cleared.data.players.find((player) => player.id === ada.id);
    assert.equal(afterClear.emote, null);

    const chat = await post(world.base, '/api/chat', { id: ada.id, token: ada.token, text: ' hello <meadow> ' });
    assert.equal(chat.status, 200);
    assert.equal(chat.data.message.name, 'Ada');
    assert.equal(chat.data.message.text, 'hello <meadow>');
    assert.equal(chat.data.message.playerId, ada.id);

    const feed = await post(world.base, '/api/state', { id: bash.id, token: bash.token });
    assert.equal(feed.data.messages.length, 1);
    assert.equal(feed.data.messages[0].text, 'hello <meadow>');

    const empty = await post(world.base, '/api/chat', { id: ada.id, token: ada.token, text: '   ' });
    assert.equal(empty.status, 400);

    const wrong = await post(world.base, '/api/state', { id: ada.id, token: 'wrong' });
    assert.equal(wrong.status, 403);

    const left = await post(world.base, '/api/leave', { id: ada.id, token: ada.token });
    assert.equal(left.status, 200);
    const afterLeave = await post(world.base, '/api/state', { id: bash.id, token: bash.token });
    assert.equal(afterLeave.data.players.length, 1);
    assert.equal(afterLeave.data.players[0].id, bash.id);
  } finally {
    await world.close();
  }
});

test('chat cooldown, capacity and stale players are enforced', async () => {
  const world = await start({ maxPlayers: 2, chatCooldown: 5000, playerTtl: 90 });
  try {
    const one = await join(world.base, 'One');
    const two = await join(world.base, 'Two');
    const full = await post(world.base, '/api/join', { name: 'Three' });
    assert.equal(full.status, 503);

    const first = await post(world.base, '/api/chat', { id: one.id, token: one.token, text: 'first' });
    assert.equal(first.status, 200);
    const second = await post(world.base, '/api/chat', { id: one.id, token: one.token, text: 'second' });
    assert.equal(second.status, 429);
    const other = await post(world.base, '/api/chat', { id: two.id, token: two.token, text: 'other' });
    assert.equal(other.status, 200);

    await new Promise((resolve) => setTimeout(resolve, 130));
    const health = await (await fetch(world.base + '/api/health')).json();
    assert.equal(health.players, 0);
    const fresh = await join(world.base, 'Fresh');
    assert.equal(fresh.players.length, 1);
  } finally {
    await world.close();
  }
});

test('oversized and malformed bodies fail cleanly', async () => {
  const world = await start();
  try {
    const huge = await post(world.base, '/api/join', { name: 'x'.repeat(5000) });
    assert.equal(huge.status, 413);
    const bad = await post(world.base, '/api/join', '{not json');
    assert.equal(bad.status, 400);
    const unknown = await post(world.base, '/api/nope', {});
    assert.equal(unknown.status, 404);
  } finally {
    await world.close();
  }
});
