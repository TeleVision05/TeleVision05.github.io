/**
 * Point targets for the background field. Every shape has the same point count so the
 * vertex shader can morph point i of one shape into point i of the next.
 * Shapes are ordered along a parameter so neighbouring points travel together during a morph.
 */

export type Shape = Float32Array;

/** Small deterministic PRNG so the field looks the same on every load. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Scene 0: a scanned sensor sphere with an orbital ring, like a lidar sweep. */
export function sphere(n: number, rand: () => number): Shape {
  const out = new Float32Array(n * 3);
  const ringCount = Math.floor(n * 0.16);
  const shell = n - ringCount;
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < shell; i++) {
    const y = 1 - (i / (shell - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * golden;
    const R = 2.35 + (rand() - 0.5) * 0.06;
    out.set([Math.cos(a) * r * R, y * R, Math.sin(a) * r * R], i * 3);
  }
  for (let j = 0; j < ringCount; j++) {
    const a = (j / ringCount) * Math.PI * 2;
    const R = 3.05 + (rand() - 0.5) * 0.3;
    const lift = (rand() - 0.5) * 0.05;
    // Tilted ring.
    const x = Math.cos(a) * R;
    const z = Math.sin(a) * R;
    out.set([x, z * 0.28 + lift, z * 0.96], (shell + j) * 3);
  }
  return out;
}

/** Scene 1: a (2,3) torus knot, a continuous path for the "work" section. */
export function torusKnot(n: number, rand: () => number): Shape {
  const out = new Float32Array(n * 3);
  const p = 2;
  const q = 3;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const r = 1.55 + 0.62 * Math.cos(q * t);
    const cx = r * Math.cos(p * t);
    const cy = 0.62 * Math.sin(q * t) * 1.4;
    const cz = r * Math.sin(p * t);
    // Scatter around the tube in a random direction.
    const u = rand() * Math.PI * 2;
    const v = rand() * Math.PI;
    const tube = 0.3 * Math.cbrt(rand());
    out.set(
      [
        cx + tube * Math.sin(v) * Math.cos(u),
        cy + tube * Math.cos(v),
        cz + tube * Math.sin(v) * Math.sin(u),
      ],
      i * 3,
    );
  }
  return out;
}

/** Scene 2: a rolling terrain grid, the ground a walking robot has to deal with. */
export function terrain(n: number, rand: () => number): Shape {
  const out = new Float32Array(n * 3);
  const cols = Math.ceil(Math.sqrt(n * 1.5));
  for (let i = 0; i < n; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const rows = Math.ceil(n / cols);
    const x = (c / (cols - 1) - 0.5) * 10 + (rand() - 0.5) * 0.04;
    const z = (r / (rows - 1) - 0.5) * 6.6 + (rand() - 0.5) * 0.04;
    const y =
      0.5 * Math.sin(x * 0.9) +
      0.42 * Math.cos(z * 1.1 + 0.6) +
      0.22 * Math.sin(x * 1.7 + z * 1.3) -
      0.6;
    out.set([x, y, z], i * 3);
  }
  return out;
}

/** Scene 3: a double helix with rungs, for the experience and skills sections. */
export function helix(n: number, rand: () => number): Shape {
  const out = new Float32Array(n * 3);
  const strands = Math.floor(n * 0.72);
  const turns = 3.2;
  const height = 6.4;
  const R = 1.15;
  for (let i = 0; i < n; i++) {
    let x: number;
    let y: number;
    let z: number;
    if (i < strands) {
      const s = i % 2;
      const t = Math.floor(i / 2) / (strands / 2);
      const a = t * turns * Math.PI * 2 + s * Math.PI;
      const j = 0.09;
      x = Math.cos(a) * R + (rand() - 0.5) * j;
      z = Math.sin(a) * R + (rand() - 0.5) * j;
      y = (t - 0.5) * height + (rand() - 0.5) * j;
    } else {
      const k = i - strands;
      const rungs = 34;
      const rung = k % rungs;
      const t = (rung + 0.5) / rungs;
      const a = t * turns * Math.PI * 2;
      const f = rand() * 2 - 1;
      x = Math.cos(a) * R * f;
      z = Math.sin(a) * R * f;
      y = (t - 0.5) * height + (rand() - 0.5) * 0.03;
    }
    // Lay the helix diagonally so it reads as a structure, not a pole.
    const tilt = 0.5;
    out.set(
      [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt), z],
      i * 3,
    );
  }
  return out;
}
