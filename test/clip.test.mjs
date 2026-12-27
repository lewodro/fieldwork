import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Clip = require('../fieldwork-clip.js');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class FakeTrack {
  constructor() {
    this.frames = 0;
    this.stopped = false;
  }
  requestFrame() { this.frames++; }
  stop() { this.stopped = true; }
}

class FakeStream {
  constructor(track) { this.track = track; }
  getVideoTracks() { return this.track ? [this.track] : []; }
  getTracks() { return this.track ? [this.track] : []; }
}

function makeRecorderClass({ supported = ['video/webm;codecs=vp8'], empty = false } = {}) {
  return class FakeRecorder {
    static isTypeSupported(type) { return supported.includes(type); }
    constructor(stream, options) {
      this.stream = stream;
      this.options = options;
      this.state = 'inactive';
      this.timeslice = 0;
      FakeRecorder.last = this;
    }
    start(timeslice) {
      this.timeslice = timeslice;
      this.state = 'recording';
      queueMicrotask(() => { if (this.onstart) this.onstart(); });
    }
    stop() {
      this.state = 'inactive';
      const data = new Blob(['fake-webm-chunk'], { type: 'video/webm' });
      queueMicrotask(() => {
        if (!empty && this.ondataavailable) this.ondataavailable({ data });
        if (this.onstop) this.onstop();
      });
    }
  };
}

function makeCanvas({ manual = true } = {}) {
  const calls = [];
  const tracks = [];
  const canvas = {
    calls,
    tracks,
    style: { cursor: 'crosshair' },
    captureStream(fps) {
      calls.push(fps);
      const track = new FakeTrack();
      if (!manual) track.requestFrame = undefined;
      tracks.push(track);
      return new FakeStream(track);
    }
  };
  return canvas;
}

test('clip mime types prefer fast VP8 and fall back cleanly', () => {
  const all = { isTypeSupported: () => true };
  assert.equal(Clip.pickMimeType(all), 'video/webm;codecs=vp8');
  const vp9 = { isTypeSupported: (type) => type === 'video/webm;codecs=vp9' || type === 'video/webm' };
  assert.equal(Clip.pickMimeType(vp9), 'video/webm;codecs=vp9');
  const none = { isTypeSupported: () => false };
  assert.equal(Clip.pickMimeType(none), '');
  assert.equal(Clip.isSupported(makeCanvas(), none), false);
  assert.equal(Clip.isSupported(makeCanvas(), all), true);
  assert.equal(Clip.isSupported(null, all), false);
});

test('clip sizes parse select values and reject out-of-range dimensions', () => {
  assert.deepEqual(Clip.parseSize('1280x720'), [1280, 720]);
  assert.deepEqual(Clip.parseSize(' 1080X1080 '), [1080, 1080]);
  assert.equal(Clip.parseSize(''), null);
  assert.equal(Clip.parseSize('current'), null);
  assert.equal(Clip.parseSize('16x16'), null);
  assert.equal(Clip.parseSize('5000x100'), null);
  assert.equal(Clip.parseSize('1280x'), null);
});

test('clip framing letterboxes a canvas and restores only layout styles', () => {
  const canvas = { style: { cursor: 'crosshair' } };
  const restore = Clip.frameCanvas(canvas, 1280, 720, 950, 640);
  // 950 / 1280 is the limiting scale, so the 16:9 preview is 950 x 534.
  assert.equal(canvas.style.width, '950px');
  assert.equal(canvas.style.height, '534px');
  assert.equal(canvas.style.position, 'absolute');
  assert.equal(canvas.style.left, '50%');
  assert.equal(canvas.style.top, '50%');
  assert.equal(canvas.style.transform, 'translate(-50%, -50%)');
  assert.equal(canvas.style.cursor, 'crosshair');
  restore();
  assert.equal(canvas.style.width, '');
  assert.equal(canvas.style.height, '');
  assert.equal(canvas.style.position, '');
  assert.equal(canvas.style.transform, '');
  assert.equal(canvas.style.cursor, 'crosshair');
  // Tall portrait clips are height-limited.
  const tall = { style: {} };
  const restoreTall = Clip.frameCanvas(tall, 720, 1280, 1280, 800);
  assert.equal(tall.style.height, '800px');
  assert.equal(tall.style.width, '450px');
  restoreTall();
  assert.equal(tall.style.width, '');
  assert.equal(tall.style.height, '');
});

test('manual frame capture throttles to ~30 fps and completes the clip', async () => {
  const Recorder = makeRecorderClass();
  const canvas = makeCanvas();
  const recorder = Clip.createRecorder();
  let done;
  const finished = new Promise((resolve) => { done = resolve; });
  assert.equal(recorder.start({
    canvas, seconds: 1, MediaRecorder: Recorder,
    onDone: (blob, info) => done({ blob, info })
  }), true);
  assert.equal(recorder.recording, true);
  assert.equal(canvas.calls[0], 0, 'uses manual captureStream(0)');
  assert.equal(canvas.calls.length, 1);
  assert.equal(Recorder.last.timeslice, 250);
  assert.equal(Recorder.last.options.mimeType, 'video/webm;codecs=vp8');
  // Starting again while recording is ignored.
  assert.equal(recorder.start({ canvas, seconds: 1, MediaRecorder: Recorder }), false);

  await sleep(30);
  const track = canvas.tracks[0];
  const startFrames = track.frames;
  const base = performance.now();
  recorder.drive(base);
  recorder.drive(base + 10);
  const afterBurst = track.frames - startFrames;
  assert.equal(afterBurst, 1, 'a 10 ms gap is throttled');
  recorder.drive(base + 40);
  assert.equal(track.frames - startFrames, 2, 'frames advance after the interval');

  const tick = setInterval(() => recorder.drive(performance.now()), 16);
  try {
    const { blob, info } = await finished;
    assert.ok(blob instanceof Blob);
    assert.equal(blob.type, 'video/webm');
    assert.ok(blob.size > 0);
    assert.equal(info.seconds, 1);
    assert.ok(info.frames >= 2, info.frames);
    assert.equal(recorder.recording, false);
    assert.equal(track.stopped, true);
    // Throttling keeps frame requests near 30 fps rather than every 16 ms tick.
    assert.ok(track.frames >= 10 && track.frames < 70, track.frames);
  } finally {
    clearInterval(tick);
  }
});

test('a short clip waits for real captured frames before stopping', async () => {
  const Recorder = makeRecorderClass();
  const canvas = makeCanvas();
  const recorder = Clip.createRecorder();
  let done;
  const finished = new Promise((resolve) => { done = resolve; });
  assert.equal(recorder.start({
    canvas, seconds: 1, MediaRecorder: Recorder,
    onDone: (blob, info) => done({ blob, info })
  }), true);
  await sleep(1250);
  assert.equal(recorder.recording, true, 'still waiting when no frames were captured');
  const track = canvas.tracks[0];
  recorder.drive(2000);
  recorder.drive(2040);
  const { blob, info } = await finished;
  assert.ok(blob && blob.size > 0);
  assert.equal(info.frames, 2);
  assert.equal(track.stopped, true);
});

test('empty recordings finish once with a null blob and stop the stream', async () => {
  const Recorder = makeRecorderClass({ empty: true });
  const canvas = makeCanvas();
  const recorder = Clip.createRecorder();
  let calls = 0;
  let result;
  const finished = new Promise((resolve) => {
    result = (blob, info) => { calls++; resolve({ blob, info }); };
  });
  assert.equal(recorder.start({ canvas, seconds: 1, MediaRecorder: Recorder, onDone: result }), true);
  await sleep(30);
  const interval = setInterval(() => recorder.drive(performance.now()), 40);
  const { blob, info } = await finished;
  clearInterval(interval);
  assert.equal(blob, null);
  assert.equal(info.seconds, 1);
  assert.equal(calls, 1);
  assert.equal(recorder.recording, false);
  assert.equal(canvas.tracks[0].stopped, true);
});

test('unsupported browsers fail synchronously without changing state', () => {
  const canvas = makeCanvas();
  const recorder = Clip.createRecorder();
  let done = false;
  const noWebm = { isTypeSupported: () => false };
  assert.equal(recorder.start({ canvas, seconds: 1, MediaRecorder: noWebm, onDone: () => { done = true; } }), false);
  assert.equal(recorder.recording, false);
  assert.equal(canvas.calls.length, 0);
  assert.equal(done, false);
});

test('without requestFrame the recorder falls back to timed 30 fps capture', async () => {
  const Recorder = makeRecorderClass();
  const timed = makeCanvas({ manual: false });
  const fallback = Clip.createRecorder();
  let resolveDone;
  const finished = new Promise((resolve) => { resolveDone = resolve; });
  assert.equal(fallback.start({
    canvas: timed, seconds: 1, MediaRecorder: Recorder,
    onDone: (blob) => resolveDone(blob)
  }), true);
  assert.deepEqual(timed.calls, [0, 30]);
  assert.equal(timed.tracks[0].stopped, true, 'parameter-only capture stream is closed');
  fallback.drive(performance.now());
  assert.equal(fallback.recording, true);
  const blob = await finished;
  assert.ok(blob instanceof Blob);
  assert.equal(fallback.recording, false);
});
