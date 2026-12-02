// The race itself: car physics, the rival AI, laps, positions and race timing. Cars run
// on a simple arcade model — engine force along the heading, steering that bites harder
// when slow, lateral grip that bleeds off in a drift — with grass off the asphalt
// dragging a car down. Laps are counted by unwrapped distance along the centreline, so
// the chequered line means something: cross it three times and the race is done.
import { CARS, CAR_SIZE, FIELD, LAPS, START_LINE } from './config.js';
import { cornerSpeed, nearestSample, roadInfo, sampleAt, sampleCount, trackLength } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;

const MAX_SKID = 900;
const MAX_SMOKE = 200;
const SPACING = trackLength() / sampleCount();

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** The autopilot every rival — and the staged screenshot player — drives with: aim at a
 *  point ahead on the racing line and brake early for the corner after it. */
export function autopilotControls(state, car) {
  const aheadPx = Math.max(70, car.speed * 0.5);
  const aheadSamples = Math.round(aheadPx / SPACING);
  const target = sampleAt(car.sampleIndex + aheadSamples);
  const wobble = Math.sin(state.raceTime * 0.6 + car.phase) * 10;
  const lat = car.lineOffset + wobble;
  const tx = target.x - Math.sin(target.angle) * lat;
  const ty = target.y + Math.cos(target.angle) * lat;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(desired - car.angle);
  const steer = clamp(diff * 2.4, -1, 1);
  const targetSpeed = cornerSpeed(car.sampleIndex, Math.round(aheadSamples * 1.6), car.topSpeed * car.rubber);
  const forward = car.fSpeed;
  return {
    steer,
    throttle: forward < targetSpeed ? 1 : 0,
    brake: forward > targetSpeed * 1.12 ? 1 : 0,
  };
}

function makeCar(spec, index, random) {
  return {
    ...spec,
    index,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    speed: 0, fSpeed: 0, slip: 0,
    sampleIndex: 0, progress: 0, lap: 1,
    finished: false, finishTime: 0,
    lapStartTime: 0, lastLapMs: 0, bestLapMs: 0,
    lapTimes: [],
    offRoad: false, drifting: false,
    lineOffset: index === 0 ? 0 : [-18, 18, -8][index - 1] ?? 0,
    phase: random() * Math.PI * 2,
    rubber: 1,
    position: index + 1,
    lastWheelL: null, lastWheelR: null,
  };
}

export function createWorld(random) {
  const state = {
    cars: [],
    skidMarks: [],
    smoke: [],
    raceTime: 0,
    running: false,
    finishedCount: 0,
    playerAim: { x: FIELD.width / 2, y: FIELD.height / 2 },
  };
  let startIndex = 0;

  function placeOnGrid() {
    startIndex = nearestSample(START_LINE.x, START_LINE.y);
    const startSample = sampleAt(startIndex);
    const gridBack = [26, 26, 56, 56];
    const gridSide = [-24, 24, -24, 24];
    state.cars.forEach((car, i) => {
      const back = gridBack[i];
      const side = gridSide[i];
      const idx = startIndex - Math.round(back / SPACING);
      const s = sampleAt(idx);
      const px = -Math.sin(s.angle);
      const py = Math.cos(s.angle);
      car.x = s.x + px * side;
      car.y = s.y + py * side;
      car.angle = s.angle;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.fSpeed = 0;
      car.slip = 0;
      car.sampleIndex = idx;
      car.progress = -back;
      car.lap = 1;
      car.finished = false;
      car.finishTime = 0;
      car.lapStartTime = 0;
      car.lastLapMs = 0;
      car.bestLapMs = 0;
      car.lapTimes = [];
      car.offRoad = false;
      car.drifting = false;
      car.rubber = 1;
      car.position = i + 1;
      car.lastWheelL = null;
      car.lastWheelR = null;
    });
    state.skidMarks = [];
    state.smoke = [];
    state.raceTime = 0;
    state.running = false;
    state.finishedCount = 0;
  }

  function stepCar(car, controls, dt) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    let fSpeed = car.vx * fx + car.vy * fy;
    let lSpeed = -car.vx * fy + car.vy * fx;
    const info = roadInfo(car.x, car.y, car.sampleIndex);
    const onRoad = info.onRoad;
    // Steering bites harder when slow: tight enough for the hairpin, calm on the straight.
    const authority = Math.min(1.25, Math.max(0.95, 190 / Math.max(70, Math.abs(fSpeed))));
    car.angle += controls.steer * car.steer * authority * dt * (fSpeed < -5 ? -1 : 1);
    // Keep the heading near one turn so angle comparisons stay sane.
    while (car.angle > Math.PI) car.angle -= 2 * Math.PI;
    while (car.angle < -Math.PI) car.angle += 2 * Math.PI;
    const nfx = Math.cos(car.angle);
    const nfy = Math.sin(car.angle);
    fSpeed = car.vx * nfx + car.vy * nfy;
    lSpeed = -car.vx * nfy + car.vy * nfx;
    const gripFactor = onRoad ? 1 : 0.55;
    const top = car.topSpeed * (onRoad ? 1 : 0.62);
    if (controls.throttle) fSpeed += car.accel * gripFactor * dt;
    if (controls.brake) {
      fSpeed -= (fSpeed > 10 ? 520 : 260) * dt;
      if (fSpeed < -130) fSpeed = -130;
    }
    if (fSpeed > top) fSpeed = Math.max(top, fSpeed - 260 * dt);
    fSpeed *= Math.exp(-(onRoad ? 0.22 : 0.9) * dt);
    const drifting = Math.abs(controls.steer) > 0.55 && Math.abs(fSpeed) > 210 && Math.abs(lSpeed) > 55;
    const grip = (onRoad ? car.grip : 4.5) * (drifting ? 0.42 : 1);
    lSpeed *= Math.exp(-grip * dt);
    if (drifting) fSpeed *= Math.exp(-0.25 * dt);
    car.vx = nfx * fSpeed + -nfy * lSpeed;
    car.vy = nfy * fSpeed + nfx * lSpeed;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.speed = Math.hypot(car.vx, car.vy);
    car.fSpeed = fSpeed;
    car.offRoad = !onRoad;
    car.drifting = drifting;
    car.slip = Math.abs(lSpeed);
    // Progress along the centreline, unwrapped across the start line. A car moves
    // less than a sample a step, so a bigger jump is a snap onto the wrong leg of the
    // hairpin, not travel: ignore it rather than teleporting the lap count.
    const after = roadInfo(car.x, car.y, car.sampleIndex);
    let deltaIndex = after.index - car.sampleIndex;
    const count = sampleCount();
    if (deltaIndex > count / 2) deltaIndex -= count;
    if (deltaIndex < -count / 2) deltaIndex += count;
    if (Math.abs(deltaIndex) <= 6) {
      car.sampleIndex = after.index;
      car.progress += deltaIndex * SPACING;
    }
    // Skid marks from the rear wheels while drifting; smoke to match.
    if (drifting) {
      const bx = car.x - nfx * (CAR_SIZE.length / 2 - 4);
      const by = car.y - nfy * (CAR_SIZE.length / 2 - 4);
      const px = -nfy;
      const py = nfx;
      const halfW = CAR_SIZE.width / 2 - 3;
      const wheelL = { x: bx + px * halfW, y: by + py * halfW };
      const wheelR = { x: bx - px * halfW, y: by - py * halfW };
      for (const [wheel, lastKey] of [[wheelL, 'lastWheelL'], [wheelR, 'lastWheelR']]) {
        const last = car[lastKey];
        if (last) {
          state.skidMarks.push({ x1: last.x, y1: last.y, x2: wheel.x, y2: wheel.y });
          if (state.skidMarks.length > MAX_SKID) state.skidMarks.splice(0, state.skidMarks.length - MAX_SKID);
        }
        car[lastKey] = wheel;
      }
      if (state.smoke.length < MAX_SMOKE) {
        state.smoke.push({ x: bx, y: by, vx: -car.vx * 0.15, vy: -car.vy * 0.15, r: 5, life: 0.7, maxLife: 0.7 });
      }
    } else {
      car.lastWheelL = null;
      car.lastWheelR = null;
    }
  }

  function separateCars() {
    const cars = state.cars;
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 30;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          a.vx *= 0.985;
          a.vy *= 0.985;
          b.vx *= 0.985;
          b.vy *= 0.985;
        }
      }
    }
  }

  function updatePositions() {
    const ordered = [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    ordered.forEach((car, i) => {
      car.position = i + 1;
    });
  }

  function checkLap(car, prevProgress) {
    let events = 0;
    const length = trackLength();
    for (let k = 1; k <= LAPS; k += 1) {
      const line = k * length;
      if (prevProgress < line && car.progress >= line) {
        const lapMs = Math.round((state.raceTime - car.lapStartTime) * 1000);
        car.lapTimes.push(lapMs);
        car.lastLapMs = lapMs;
        if (!car.bestLapMs || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
        car.lapStartTime = state.raceTime;
        car.lap = Math.min(LAPS, k + 1);
        events |= EVENT_LAP;
        if (k === LAPS) {
          car.finished = true;
          car.finishTime = state.raceTime;
          state.finishedCount += 1;
          events |= EVENT_FINISH;
        }
      }
    }
    return events;
  }

  const world = {
    state,
    reset() {
      state.cars = CARS.map((spec, i) => makeCar(spec, i, random));
      placeOnGrid();
      updatePositions();
    },
    /** Advance one fixed step. `playerControls` drives car 0; the rivals drive
     *  themselves. Pass running=false during the countdown: cars hold on the grid. */
    step(dt, playerControls) {
      let events = 0;
      if (!state.running) return events;
      state.raceTime += dt;
      const player = state.cars[0];
      // Rubber-banding keeps the field close for the whole race: a rival far behind
      // the player finds a little extra top speed, one far ahead gives a little back.
      for (const car of state.cars) {
        if (car.index === 0) {
          car.rubber = 1;
          continue;
        }
        const gap = player.progress - car.progress;
        car.rubber = gap > 300 ? 1.05 : gap < -300 ? 0.96 : 1;
      }
      for (const car of state.cars) {
        const prevProgress = car.progress;
        const controls = car.index === 0 ? playerControls : autopilotControls(state, car);
        stepCar(car, controls, dt);
        events |= checkLap(car, prevProgress);
      }
      separateCars();
      updatePositions();
      // Smoke drifts and fades.
      for (const puff of state.smoke) {
        puff.x += puff.vx * dt;
        puff.y += puff.vy * dt;
        puff.r += 14 * dt;
        puff.life -= dt;
      }
      state.smoke = state.smoke.filter((puff) => puff.life > 0);
      // The live-playtest steering hint: the autopilot's aim point for the player.
      const ahead = sampleAt(state.cars[0].sampleIndex + Math.round(Math.max(70, state.cars[0].speed * 0.5) / SPACING));
      state.playerAim = { x: ahead.x, y: ahead.y };
      return events;
    },
    startRace() {
      state.running = true;
    },
    player() {
      return state.cars[0];
    },
  };

  world.reset();
  return world;
}
