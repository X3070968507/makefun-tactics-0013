// sound.js — every noise the game makes, synthesized with WebAudio
// oscillators and filtered noise: UI ticks, footsteps on the terraces, the
// thock of a hit, a whoosh for a miss (with the reason in the log), the
// mender's chime, and little victory/defeat phrases. No audio files, so the
// game stays fully offline. The context is created on first user gesture.

let ctx = null;
let enabled = true;

export function setSoundEnabled(on) {
  enabled = on;
}

function ensureContext() {
  if (!ctx) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    ctx = new AudioCtor();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
  if (!enabled) return;
  const ac = ensureContext();
  if (!ac) return;
  const start = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

function noiseBurst(dur, { gain = 0.1, delay = 0, lowpass = 1200 } = {}) {
  if (!enabled) return;
  const ac = ensureContext();
  if (!ac) return;
  const start = ac.currentTime + delay;
  const frames = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, frames, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  source.connect(filter).connect(amp).connect(ac.destination);
  source.start(start);
}

export const sfx = {
  select() { tone(660, 0.07, { type: 'triangle', gain: 0.07 }); },
  step() { noiseBurst(0.05, { gain: 0.035, lowpass: 700 }); },
  confirm() { tone(523, 0.09, { type: 'triangle', gain: 0.09 }); tone(784, 0.12, { type: 'triangle', gain: 0.09, delay: 0.06 }); },
  hit() { noiseBurst(0.14, { gain: 0.16, lowpass: 900 }); tone(140, 0.16, { type: 'square', gain: 0.08, slideTo: 70 }); },
  crit() { noiseBurst(0.2, { gain: 0.2, lowpass: 1600 }); tone(880, 0.18, { type: 'sawtooth', gain: 0.07, slideTo: 220 }); },
  miss() { noiseBurst(0.22, { gain: 0.07, lowpass: 2600 }); },
  heal() { tone(587, 0.16, { type: 'sine', gain: 0.1 }); tone(880, 0.22, { type: 'sine', gain: 0.1, delay: 0.1 }); tone(1175, 0.3, { type: 'sine', gain: 0.08, delay: 0.2 }); },
  guard() { tone(330, 0.14, { type: 'triangle', gain: 0.11 }); tone(440, 0.18, { type: 'triangle', gain: 0.09, delay: 0.08 }); },
  volley() { noiseBurst(0.35, { gain: 0.1, lowpass: 3000 }); tone(1200, 0.3, { type: 'sine', gain: 0.05, slideTo: 500 }); },
  death() { tone(320, 0.4, { type: 'triangle', gain: 0.12, slideTo: 60 }); noiseBurst(0.3, { gain: 0.1, lowpass: 500, delay: 0.05 }); },
  shrine() { tone(784, 0.25, { type: 'sine', gain: 0.11 }); tone(1047, 0.4, { type: 'sine', gain: 0.11, delay: 0.14 }); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, { type: 'triangle', gain: 0.12, delay: i * 0.16 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.11, delay: i * 0.2 })); },
  denied() { tone(180, 0.12, { type: 'square', gain: 0.06 }); },
};
