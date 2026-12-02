// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled into a dense
// polyline so every car can ask where the road is, how far along it it sits, and how
// sharp the road ahead gets. All distances are in pixels along the centreline.
import { HALF_WIDTH, TRACK_POINTS, TRACK_WIDTH } from './config.js';

const SAMPLES_PER_SEGMENT = 18;

/** One Catmull-Rom point on the closed loop (p1..p2, t in [0,1]). */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const points = TRACK_POINTS;
  const n = points.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  // Cumulative distance along the loop, and a heading + curvature per sample.
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const next = raw[(i + 1) % raw.length];
    const cur = raw[i];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const segLen = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    total += segLen;
    samples.push({ x: cur[0], y: cur[1], s: total, angle: Math.atan2(dy, dx) });
  }
  // Curvature from the heading change over a short window (radians per pixel).
  const count = samples.length;
  for (let i = 0; i < count; i += 1) {
    const a0 = samples[(i - 4 + count) % count].angle;
    const a1 = samples[(i + 4) % count].angle;
    let d = a1 - a0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const span = samples[(i + 4) % count].s - samples[(i - 4 + count) % count].s;
    samples[i].curvature = Math.abs(d) / Math.max(1, Math.abs(span) || 1);
  }
  // Normalise s so sample 0 sits at the start line and s runs 0..length.
  const length = total;
  for (const sample of samples) sample.s -= samples[0].s;
  return { samples, length };
}

const track = buildSamples();

/** The sample index nearest to (x, y); a linear scan is cheap at this sample count. */
export function nearestSample(x, y, hint = 0) {
  const { samples } = track;
  const count = samples.length;
  // Search a tight window around the hint first: cars move less than a sample a step,
  // and the hairpin's two legs run close together, so a wide window could snap the
  // car onto the leg it is not on. Fall back to a full scan only when the car is far
  // from the road (deep off-road after a spin).
  let best = hint % count;
  let bestD = Infinity;
  const window = 16;
  for (let off = -window; off <= window; off += 1) {
    const i = (hint + off + count * 2) % count;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (bestD < 90 * 90) return best;
  for (let i = 0; i < count; i += 1) {
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Distance from (x, y) to the centreline, and whether the point is on the asphalt. */
export function roadInfo(x, y, hint = 0) {
  const i = nearestSample(x, y, hint);
  const s = track.samples[i];
  const dist = Math.hypot(s.x - x, s.y - y);
  return { index: i, s: s.s, dist, onRoad: dist <= HALF_WIDTH, angle: s.angle, curvature: s.curvature };
}

export function sampleAt(index) {
  const { samples } = track;
  return samples[((index % samples.length) + samples.length) % samples.length];
}

export function sampleCount() {
  return track.samples.length;
}

export function trackLength() {
  return track.length;
}

/** The fastest speed (px/s) a car can carry through the road `ahead` pixels on. */
export function cornerSpeed(index, ahead, topSpeed) {
  let worst = 0;
  const step = Math.max(1, Math.floor(sampleCount() / 240));
  for (let d = 0; d < ahead; d += step) {
    const c = sampleAt(index + d).curvature;
    if (c > worst) worst = c;
  }
  if (worst <= 0.0004) return topSpeed;
  // Lateral grip caps speed: v^2 * curvature <= max lateral acceleration (~620 px/s^2).
  return Math.min(topSpeed, Math.sqrt(620 / worst));
}

export function trackWidth() {
  return TRACK_WIDTH;
}

export { track };
