// The screenshot scenes behind ?shot=start|race|drift|finish. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by the same
// autopilot the rivals use, so the frame is what a real race looks like and the same
// seed always gives the same frame. Race and drift keep the busiest frame seen — the
// one with the most skid marks and the closest fight — rather than the last one.
import { LAPS, STEP } from './config.js';
import { autopilotControls } from './world.js';
import { sampleAt } from './track.js';
import { SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const START_SECONDS = 0;
const RACE_SECONDS = 48;
const DRIFT_SECONDS = 70;
const FINISH_LIMIT_SECONDS = 300;
const SAMPLE = STEP;

function snapshot(state) {
  return structuredClone(state);
}

function restore(world, snap) {
  for (const key of Object.keys(world.state)) delete world.state[key];
  Object.assign(world.state, snap);
}

/** The player is pointing the wrong way down the road: never a cover frame. */
function isWrongWay(state) {
  const player = state.cars[0];
  const sample = sampleAt(player.sampleIndex);
  let diff = player.angle - sample.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return Math.abs(diff) > 1.9;
}

/** Score a frame for the camera: skid marks, a close rival, and laps banked — and the
 *  hero car on the asphalt at speed, not beached on the grass. */
function frameScore(state) {
  if (isWrongWay(state)) return -1;
  const player = state.cars[0];
  let close = 0;
  for (const car of state.cars) {
    if (car.index === 0) continue;
    if (Math.hypot(car.x - player.x, car.y - player.y) < 220) close += 1;
  }
  return (
    state.skidMarks.length +
    close * 60 +
    (player.lap - 1) * 40 +
    (player.drifting ? 25 : 0) +
    (player.offRoad ? 0 : 50) +
    Math.round((player.speed / 430) * 30)
  );
}

/** Score a frame for the drift camera: the hairpin counts most, and a frame mid-drift
 *  beats one merely passing through. */
function driftScore(state) {
  if (isWrongWay(state)) return -1;
  const player = state.cars[0];
  const sample = sampleAt(player.sampleIndex);
  return state.skidMarks.length + (player.drifting ? 200 : 0) + (sample.curvature > 0.009 ? 300 : 0);
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * lap (ms) to show. Any name other than race, drift or finish is the title scene.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'race' && name !== 'drift' && name !== 'finish') {
    for (let index = 0; index < START_SECONDS / SAMPLE; index += 1) {
      world.step(SAMPLE, autopilotControls(world.state, world.state.cars[0]));
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'finish') {
    world.startRace();
    for (let index = 0; index < FINISH_LIMIT_SECONDS / SAMPLE; index += 1) {
      world.step(SAMPLE, autopilotControls(world.state, world.state.cars[0]));
      if (world.state.cars[0].finished) break;
    }
    return { screen: SCREEN_RESULTS, best: world.state.cars[0].bestLapMs };
  }
  // Race and drift: play it out with the autopilot and keep the busiest frame seen.
  world.startRace();
  const limit = name === 'drift' ? DRIFT_SECONDS : RACE_SECONDS;
  const scoreFrame = name === 'drift' ? driftScore : frameScore;
  let bestScore = -1;
  let bestSnap = null;
  for (let index = 0; index < limit / SAMPLE; index += 1) {
    world.step(SAMPLE, autopilotControls(world.state, world.state.cars[0]));
    const state = world.state;
    if (state.raceTime > 6 && !state.cars[0].finished) {
      const score = scoreFrame(state);
      if (score > bestScore) {
        bestScore = score;
        bestSnap = snapshot(state);
      }
    }
    if (state.cars[0].finished) break;
  }
  if (bestSnap !== null) restore(world, bestSnap);
  return { screen: SCREEN_PLAY, best: world.state.cars[0].bestLapMs };
}
