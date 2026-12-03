/** Timecoded lesson audio player + speed/loop controls + Web Audio SFX + MediaRecorder mic helper. */

let currentAudio = null;
let stopTimer = null;
let activeTrackUrl = '';
let playbackRate = 1.0;
let loopActive = false;

export function setPlaybackRate(rate) {
  playbackRate = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
  if (currentAudio) currentAudio.playbackRate = playbackRate;
  return playbackRate;
}

export function getPlaybackRate() {
  return playbackRate;
}

export function stopSegment() {
  loopActive = false;
  if (stopTimer) {
    clearTimeout(stopTimer);
    stopTimer = null;
  }
  if (currentAudio) {
    currentAudio.pause();
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function playSegment(trackUrl, start, end, opts = {}) {
  const onEnd = typeof opts === 'function' ? opts : opts.onEnd;
  const loop = typeof opts === 'object' ? !!opts.loop : false;
  const fallbackText = typeof opts === 'object' ? opts.fallbackText : '';

  stopSegment();
  if (!trackUrl || start == null || end == null) {
    if (fallbackText) {
      speakFallback(fallbackText);
      onEnd?.(true);
    } else {
      onEnd?.(false);
    }
    return;
  }
  loopActive = loop;
  if (!currentAudio || activeTrackUrl !== trackUrl) {
    currentAudio = new Audio(trackUrl);
    currentAudio.preload = 'auto';
    activeTrackUrl = trackUrl;
  }
  const audio = currentAudio;
  audio.playbackRate = playbackRate;

  const startPlay = () => {
    audio.playbackRate = playbackRate;
    audio.currentTime = Math.max(0, start - 0.08);
    const rawMs = Math.max(250, Math.round((end - start + 0.18) * 1000));
    const ms = Math.round(rawMs / playbackRate);
    audio.play().catch(() => onEnd?.(false));
    stopTimer = setTimeout(() => {
      if (loopActive) {
        startPlay();
      } else {
        audio.pause();
        stopTimer = null;
        onEnd?.(true);
      }
    }, ms);
  };

  if (audio.readyState >= 1) {
    startPlay();
  } else {
    audio.onloadedmetadata = () => {
      audio.onloadedmetadata = null;
      startPlay();
    };
    audio.load();
  }
}

export function playTrack(trackUrl, { loop = false, onEnd } = {}) {
  stopSegment();
  if (!trackUrl) {
    onEnd?.(false);
    return;
  }
  loopActive = loop;
  if (!currentAudio || activeTrackUrl !== trackUrl) {
    currentAudio = new Audio(trackUrl);
    currentAudio.preload = 'auto';
    activeTrackUrl = trackUrl;
  }
  const audio = currentAudio;
  audio.loop = loop;
  audio.playbackRate = playbackRate;
  audio.currentTime = 0;
  audio.onended = () => {
    if (!loop) onEnd?.(true);
  };
  audio.play().catch(() => onEnd?.(false));
}

export function speakFallback(text) {
  if (!text || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const et = window.speechSynthesis.getVoices().find((v) => /^et(-|_|$)/i.test(v.lang));
  if (et) u.voice = et;
  u.lang = et ? et.lang : 'et-EE';
  u.rate = Math.max(0.6, Math.min(1.4, playbackRate * 0.94));
  window.speechSynthesis.speak(u);
}

let audioCtx = null;
export function playSfx(kind) {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    if (kind === 'ok') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.07);
      osc.frequency.setValueAtTime(783.99, now + 0.14);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.29);
    } else if (kind === 'weak') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.06);
      osc.frequency.setValueAtTime(1174.66, now + 0.13);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.start(now);
      osc.stop(now + 0.34);
    } else if (kind === 'allout') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.07);
      osc.frequency.setValueAtTime(659.25, now + 0.14);
      osc.frequency.setValueAtTime(880, now + 0.21);
      osc.frequency.setValueAtTime(1108.73, now + 0.29);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      osc.start(now);
      osc.stop(now + 0.54);
    } else if (kind === 'skill' || kind === 'shield') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'shield' ? 392 : 660, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'shield' ? 784 : 990, now + 0.16);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (kind === 'bad') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(145, now + 0.2);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.09);
    }
  } catch {
    // audio context blocked
  }
}

export async function createMicRecorder() {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('Микрофон недоступен в этом браузере (нужен HTTPS или localhost).');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const chunks = [];
  const recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
  return {
    start: () => recorder.start(),
    /** Release the microphone without producing a recording (view switched / question changed). */
    cancel: () => {
      try { if (recorder.state !== 'inactive') recorder.stop(); } catch { /* already stopped */ }
      stream.getTracks().forEach((t) => t.stop());
    },
    stop: () =>
      new Promise((resolve) => {
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          resolve(URL.createObjectURL(blob));
        };
        recorder.stop();
      }),
  };
}

/**
 * Re-render a view without interrupting <audio> players inside it: snapshot position,
 * rate and play state of every audio keyed by data-media-key (or src), render, restore.
 */
export function preserveMedia(root, render) {
  const snap = new Map();
  root.querySelectorAll('audio').forEach((el) => {
    const key = el.dataset.mediaKey || el.getAttribute('src');
    if (key) snap.set(key, { t: el.currentTime, rate: el.playbackRate, playing: !el.paused && !el.ended });
  });
  render();
  root.querySelectorAll('audio').forEach((el) => {
    const key = el.dataset.mediaKey || el.getAttribute('src');
    const s = key && snap.get(key);
    if (!s) return;
    el.playbackRate = s.rate;
    const restore = () => {
      try { el.currentTime = s.t; } catch { /* not seekable yet */ }
      if (s.playing) el.play().catch(() => {});
    };
    if (el.readyState >= 1) restore();
    else el.addEventListener('loadedmetadata', restore, { once: true });
  });
}
