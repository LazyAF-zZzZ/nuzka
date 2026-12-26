// Writes Nuzka's own pick, ban and timer-warning sounds into backend/public/sounds-builtin.
//
// The sounds that shipped up to 3.4.0 were cut from the game itself, which nobody may
// redistribute (docs/PLAN.md "Fix planned: sounds lost on update", step 5). These are made
// from plain sine waves by this script, so they are made for Nuzka and free to share
// (CC0). Run it again to rebuild them: node scripts/make-builtin-sounds.js

const fs = require('fs');
const path = require('path');

const RATE = 44100;
const out = path.join(__dirname, '..', 'backend', 'public', 'sounds-builtin');

// tones: [startSeconds, durationSeconds, freqFrom, freqTo, decayPerSecond, partials]
// partials: [[multiple, amplitude], ...]
function render(seconds, tones) {
  const samples = new Float64Array(Math.round(seconds * RATE));
  for (const [start, dur, f0, f1, decay, partials] of tones) {
    const from = Math.round(start * RATE);
    const n = Math.round(dur * RATE);
    let phase = 0;
    for (let i = 0; i < n && from + i < samples.length; i++) {
      const t = i / RATE;
      const freq = f0 + (f1 - f0) * (i / n);
      phase += (2 * Math.PI * freq) / RATE;
      const attack = Math.min(1, t / 0.004);
      const release = Math.min(1, (n - i) / (0.01 * RATE));
      const env = attack * release * Math.exp(-decay * t);
      let v = 0;
      for (const [mult, amp] of partials) v += amp * Math.sin(phase * mult);
      samples[from + i] += v * env;
    }
  }
  const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
  return samples.map((v) => (v / peak) * 0.8);
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVE', 8);
  head.write('fmt ', 12);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // mono
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

const bell = [[1, 1], [2, 0.35], [3, 0.12]];
const buzz = [[1, 1], [3, 0.4], [5, 0.2]];

const sounds = {
  // two rising notes, G5 then D6, the second one ringing out
  pick: render(0.7, [
    [0, 0.12, 784, 784, 18, bell],
    [0.09, 0.6, 1175, 1175, 7, bell]
  ]),
  // a short falling buzz
  ban: render(0.5, [
    [0, 0.45, 330, 160, 6, buzz]
  ]),
  // one quiet tick, played every second through the last ten
  'timer-warning': render(0.12, [
    [0, 0.1, 1400, 1400, 40, [[1, 1], [2, 0.2]]]
  ])
};

fs.mkdirSync(out, { recursive: true });
for (const [name, samples] of Object.entries(sounds)) {
  fs.writeFileSync(path.join(out, `${name}.wav`), wav(samples));
  console.log(`${name}.wav`);
}
