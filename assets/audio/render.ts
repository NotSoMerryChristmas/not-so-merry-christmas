// Offline score and sound design for issue #27. No samples or audio libraries.
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';

const rate = 24000;
const tau = 2 * Math.PI;
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);
const beat = 60 / 96;
const length = 64 * beat;
let mix = new Float64Array(rate * length);
let looping = true;
let seed = 27;

// Wrap tails into the first bar so a repeat keeps the room decay intact.
function layer(start: number, duration: number, voice: (t: number) => number) {
  const first = Math.round(start * rate);
  const count = Math.min(
    Math.round(duration * rate),
    looping ? mix.length : mix.length - first,
  );
  for (let i = 0; i < count; i++) {
    const gain = Math.min(1, i / 48, (count - 1 - i) / 240);
    mix[(first + i) % mix.length] += gain * voice(i / rate);
  }
}

function tone(at: number, f: number, decay: number, gain: number, slide = 0) {
  layer(
    at,
    decay * 6,
    (t) =>
      gain *
      Math.exp(-t / decay) *
      Math.sin(tau * (f * t + (slide * t * t) / 2)),
  );
}

function brush(at: number, decay: number, gain: number) {
  let last = 0;
  layer(at, decay * 6, (t) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const next = seed / 2147483648 - 1;
    const v = next - last;
    last = next;
    return gain * v * Math.exp(-t / decay);
  });
}

function bell(at: number, note: number, level: number) {
  const f = hz(note);
  tone(at, f, 0.31, level);
  tone(at, f * 2.006, 0.17, level * 0.38);
  tone(at, f * 3.94, 0.065, level * 0.23);
  tone(at + 0.017, f * 1.003, 0.42, level * 0.17);
}

function pluck(at: number, note: number, level: number) {
  const f = hz(note);
  tone(at, f, 0.14, level);
  tone(at, 2 * f, 0.073, level * 0.5);
  tone(at, 3 * f, 0.045, level * 0.22);
  brush(at, 0.009, level * 0.05);
}

function jingle(at: number, gain: number) {
  brush(at, 0.035, gain);
  for (const f of [2850, 3392, 4410, 5633, 7100])
    tone(at, f, 0.047, gain * 0.34);
}

function save(name: string, peak: number) {
  let max = 0;
  for (const s of mix) max = Math.max(max, Math.abs(s));
  if (!Number.isFinite(max) || !max) throw Error(name);
  const data = Buffer.alloc(44 + mix.length * 2);
  data.write('RIFF');
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(data.length - 44, 40);
  mix.forEach((s, i) =>
    data.writeInt16LE(Math.round((s * 32767 * peak) / max), 44 + 2 * i),
  );
  writeFileSync(new URL(name + '.wav', import.meta.url), data);
}

// Midnight Dispatch. Bass note, three plucked strings and a sparse
// music-box answer in eighth notes. Zeroes leave space for the players.
const score = [
  [38, 53, 57, 64, [0, 81, 0, 77, 76, 0, 74, 0]],
  [43, 53, 58, 62, [70, 0, 0, 74, 0, 0, 0, 0]],
  [34, 53, 57, 62, [0, 77, 0, 74, 81, 0, 0, 77]],
  [33, 52, 55, 61, [76, 0, 73, 0, 0, 0, 0, 0]],
  [38, 53, 57, 64, [0, 81, 0, 77, 76, 0, 74, 0]],
  [36, 52, 55, 62, [79, 0, 0, 76, 0, 74, 0, 0]],
  [34, 53, 57, 62, [0, 70, 0, 74, 0, 77, 76, 0]],
  [33, 52, 55, 61, [73, 0, 0, 0, 69, 0, 0, 0]],
  [43, 53, 58, 62, [0, 0, 74, 0, 82, 0, 81, 0]],
  [36, 52, 55, 62, [79, 0, 0, 74, 76, 0, 0, 0]],
  [41, 53, 57, 64, [0, 76, 77, 0, 81, 0, 84, 0]],
  [40, 55, 58, 62, [82, 0, 0, 79, 0, 0, 0, 0]],
  [34, 53, 57, 62, [0, 77, 0, 74, 81, 0, 0, 77]],
  [43, 53, 58, 62, [79, 0, 74, 0, 0, 70, 0, 0]],
  [33, 52, 55, 61, [0, 73, 76, 0, 79, 0, 0, 76]],
  [38, 53, 57, 64, [74, 0, 0, 0, 0, 0, 0, 0]],
] as const;
score.forEach(([bass, a, b, c, melody], bar) => {
  const at = bar * 4 * beat;
  pluck(at, bass, 0.55);
  pluck(at + 2.5 * beat, bass + 12, 0.29);
  for (const [i, note] of [a, b, c].entries()) {
    pluck(at + beat + 0.012 * i, note, 0.18);
    if (bar % 4 !== 3) pluck(at + 3 * beat + 0.012 * i, note, 0.12);
    layer(
      at,
      4 * beat,
      (t) =>
        0.047 *
        Math.sin((Math.PI * t) / (4 * beat)) ** 2 *
        Math.sin(tau * hz(note) * t),
    );
  }
  melody.forEach((note, i) => {
    if (!note) return;
    const t = at + (i * 0.5 + (i % 2) * 0.045) * beat;
    bell(t, note, i % 2 ? 0.17 : 0.21);
    bell(t + 0.75 * beat, note, 0.032);
  });
  for (let i = 0; i < 4; i++) {
    jingle(at + (i + 0.545) * beat, i % 2 ? 0.026 : 0.014);
    if (i % 2) brush(at + i * beat, 0.04, 0.019);
  }
});
save('midnight-dispatch', 0.52);

function effect(name: string, seconds: number, render: () => void) {
  looping = false;
  mix = new Float64Array(Math.round(rate * seconds));
  render();
  save(name, 0.62);
}
effect('switch', 0.14, () => {
  brush(0, 0.006, 0.25);
  tone(0, 740, 0.017, 0.4, -4200);
  tone(0.025, 1100, 0.015, 0.18);
});
effect('room-joined', 0.86, () => {
  pluck(0, 62, 0.4);
  tone(0.1, hz(81), 0.085, 0.25);
  jingle(0.11, 0.04);
});
effect('boot', 0.24, () => {
  tone(0, 156, 0.033, 0.55, -540);
  brush(0, 0.018, 0.11);
  tone(0.068, 228, 0.022, 0.27, -560);
  brush(0.072, 0.022, 0.063);
});
effect('pencil', 0.17, () => {
  brush(0, 0.015, 0.11);
  brush(0.052, 0.016, 0.18);
  tone(0.052, 580, 0.012, 0.22);
});
effect('relay', 0.28, () => {
  for (const at of [0, 0.095]) tone(at, 620, 0.03, 0.33);
});
effect('spring-set', 0.32, () => {
  brush(0, 0.012, 0.15);
  tone(0, 410, 0.042, 0.33, 2600);
  tone(0.11, 210, 0.03, 0.44);
});
effect('spring-release', 0.34, () => {
  tone(0, 970, 0.05, 0.35, -3000);
  brush(0.1, 0.03, 0.08);
});
effect('bolt', 0.4, () => {
  for (const t of [0, 0.13]) {
    brush(t, 0.022, 0.22);
    tone(t, 146, 0.042, 0.54);
    tone(t, 1723, 0.024, 0.16);
  }
});
effect('gift-secured', 2.52, () => {
  [62, 69, 76, 78, 81].forEach((n, i) => bell(i * 0.12, n, 0.3));
  jingle(0.48, 0.09);
});
effect('clock-out', 2.52, () => {
  [69, 64, 58, 50].forEach((n, i) => bell(i * 0.18, n, 0.28));
  tone(0.54, 73.42, 0.28, 0.25);
});
