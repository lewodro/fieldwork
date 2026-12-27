/*! Fieldwork clip recorder — shared by Studio and Grove. Zero dependencies. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FieldworkClip = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // VP8 first: it encodes far faster than VP9 on software-rendered and headless
  // browsers, so short clips produce chunks immediately instead of stalling.
  const PREFERRED_TYPES = ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm'];
  const FRAME_INTERVAL_MS = 33;
  const FALLBACK_FPS = 30;
  const BITS_PER_SECOND = 6000000;
  const FRAME_PROPERTIES = ['position', 'left', 'top', 'right', 'bottom', 'width', 'height', 'transform', 'maxWidth', 'maxHeight'];

  function pickMimeType(Recorder) {
    const Impl = Recorder || (typeof MediaRecorder !== 'undefined' ? MediaRecorder : null);
    if (!Impl || typeof Impl.isTypeSupported !== 'function') return '';
    for (const type of PREFERRED_TYPES) {
      if (Impl.isTypeSupported(type)) return type;
    }
    return '';
  }

  function isSupported(canvas, Recorder) {
    return !!(canvas && typeof canvas.captureStream === 'function' && pickMimeType(Recorder));
  }

  // Turn a "WIDTHxHEIGHT" select value into [width, height], or null for "current view".
  function parseSize(value) {
    const match = /^(\d{2,4})x(\d{2,4})$/i.exec(String(value || '').trim());
    if (!match) return null;
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (width < 64 || height < 64 || width > 4096 || height > 4096) return null;
    return [width, height];
  }

  function stopStream(stream) {
    if (!stream || typeof stream.getTracks !== 'function') return;
    for (const track of stream.getTracks()) {
      try { track.stop(); } catch (error) {}
    }
  }

  // Lay a canvas out as a letterboxed preview of an exact recording size. Only the
  // layout properties are touched so unrelated inline styles (like a tool cursor) survive.
  function frameCanvas(canvas, width, height, maxWidth, maxHeight) {
    const saved = {};
    for (const name of FRAME_PROPERTIES) saved[name] = canvas.style[name] || '';
    const scale = Math.min((maxWidth || width) / width, (maxHeight || height) / height);
    const boxWidth = Math.max(1, Math.round(width * scale));
    const boxHeight = Math.max(1, Math.round(height * scale));
    canvas.style.position = 'absolute';
    canvas.style.left = '50%';
    canvas.style.top = '50%';
    canvas.style.right = 'auto';
    canvas.style.bottom = 'auto';
    canvas.style.width = boxWidth + 'px';
    canvas.style.height = boxHeight + 'px';
    canvas.style.transform = 'translate(-50%, -50%)';
    canvas.style.maxWidth = 'none';
    canvas.style.maxHeight = 'none';
    return function restore() {
      for (const name of FRAME_PROPERTIES) canvas.style[name] = saved[name];
    };
  }

  function createRecorder() {
    let session = null;
    const clock = function () { return performance.now(); };

    // Call once per animation frame after rendering. Manual frame capture keeps clips
    // reliable on slow software-rendered browsers where timed capture can deliver no frames.
    function drive(nowMs) {
      if (!session || !session.track) return;
      const now = typeof nowMs === 'number' ? nowMs : clock();
      if (now < session.nextFrame) return;
      session.nextFrame = now + FRAME_INTERVAL_MS;
      session.frames++;
      try { session.track.requestFrame(); } catch (error) {}
    }

    function start(options) {
      if (session) return false;
      const canvas = options && options.canvas;
      const Recorder = (options && options.MediaRecorder) || (typeof MediaRecorder !== 'undefined' ? MediaRecorder : null);
      const mimeType = pickMimeType(Recorder);
      if (!mimeType || !canvas || typeof canvas.captureStream !== 'function') return false;
      const seconds = Math.max(1, Math.min(30, Number(options.seconds) || 4));

      let stream;
      try { stream = canvas.captureStream(0); } catch (error) { return false; }
      let track = stream && typeof stream.getVideoTracks === 'function' ? stream.getVideoTracks()[0] || null : null;
      if (!track || typeof track.requestFrame !== 'function') {
        stopStream(stream);
        try { stream = canvas.captureStream(FALLBACK_FPS); } catch (error) { return false; }
        track = null;
      }
      if (!stream) return false;

      let recorder;
      try {
        recorder = new Recorder(stream, {
          mimeType,
          videoBitsPerSecond: options.videoBitsPerSecond || BITS_PER_SECOND
        });
      } catch (error) {
        stopStream(stream);
        return false;
      }

      const s = {
        recorder, stream, track, mimeType, seconds,
        chunks: [], frames: 1, nextFrame: 0, startedAt: 0, framesAtStart: 0,
        started: false, ended: false, requestedAt: clock(), pollTimer: 0
      };
      session = s;
      const onDone = typeof options.onDone === 'function' ? options.onDone : function () {};

      function settle(blob) {
        if (s.ended) return;
        s.ended = true;
        clearTimeout(s.pollTimer);
        if (session === s) session = null;
        stopStream(stream);
        onDone(blob || null, { seconds: s.seconds, frames: Math.max(0, s.frames - s.framesAtStart) });
      }

      function stop() {
        if (s.ended) return;
        clearTimeout(s.pollTimer);
        s.pollTimer = 0;
        try {
          if (recorder.state !== 'inactive') {
            recorder.stop();
            // Watchdog: never leave the button locked if a browser drops its stop event.
            if (!s.ended) s.pollTimer = setTimeout(function () { settle(null); }, 5000);
          } else settle(null);
        } catch (error) {
          settle(null);
        }
      }

      function pump() {
        s.pollTimer = 0;
        if (s.ended) return;
        const now = clock();
        if (!s.started) {
          // Wait for the recorder to actually start; on a slow software renderer that
          // first frame can take seconds.
          if (now - s.requestedAt > 15000) { stop(); return; }
          s.pollTimer = setTimeout(pump, 150);
          return;
        }
        const elapsed = now - s.startedAt;
        const frames = s.track ? s.frames - s.framesAtStart : 99;
        // Count the chosen duration from the real start, and wait for at least a couple
        // of captured frames so a short clip can never come back empty.
        if (elapsed >= s.seconds * 1000 && (frames >= 2 || elapsed >= s.seconds * 1000 + 12000)) {
          stop();
          return;
        }
        s.pollTimer = setTimeout(pump, 150);
      }

      recorder.ondataavailable = function (event) {
        if (event.data && event.data.size) s.chunks.push(event.data);
      };
      recorder.onstart = function () {
        s.started = true;
        s.startedAt = clock();
        s.framesAtStart = s.frames;
      };
      recorder.onstop = function () {
        if (s.ended) return;
        const blob = s.chunks.length ? new Blob(s.chunks, { type: mimeType.split(';')[0] }) : null;
        settle(blob && blob.size ? blob : null);
      };
      recorder.onerror = function () {
        // Some browsers never fire stop after an error; settle immediately.
        settle(null);
        try { if (recorder.state !== 'inactive') recorder.stop(); } catch (error) {}
      };

      try {
        recorder.start(250);
      } catch (error) {
        s.ended = true;
        if (session === s) session = null;
        stopStream(stream);
        return false;
      }

      if (s.track) {
        s.nextFrame = 0;
        try { s.track.requestFrame(); } catch (error) {}
      }
      s.pollTimer = setTimeout(pump, s.seconds * 1000);
      return true;
    }

    return {
      start,
      drive,
      get recording() { return !!session; }
    };
  }

  return { pickMimeType, isSupported, parseSize, frameCanvas, createRecorder };
});
