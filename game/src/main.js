// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, countdown, play, paused and results.
//
// ?seed=N fixes the race. ?shot=start|race|drift|finish (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, COUNTDOWN_SECONDS, LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, EVENT_LAP } from './world.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__shotScreen = scene.screen;
      window.__shotLap = world.state.cars[0] ? world.state.cars[0].lap : 0;
      window.__shotPosition = world.state.cars[0] ? world.state.cars[0].position : 0;
      window.__shotSkids = world.state.skidMarks.length;
      window.__shotFinished = world.state.cars[0] ? world.state.cars[0].finished : false;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let countdownLeft = COUNTDOWN_SECONDS;
  let lastLight = -1;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function startCountdown() {
    world.reset();
    accumulator = 0;
    countdownLeft = COUNTDOWN_SECONDS;
    lastLight = -1;
    screen = SCREEN_COUNTDOWN;
    audio.unlock();
    announce('Get ready. Three, two, one.');
  }

  function finishRace() {
    screen = SCREEN_RESULTS;
    const player = world.player();
    if (player.bestLapMs && (!best || player.bestLapMs < best)) {
      best = player.bestLapMs;
      saveBest(best);
    }
    audio.finish();
    announce(`Race complete. You finished ${player.position === 1 ? 'first' : `in position ${player.position}`}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_RESULTS)) {
      startCountdown();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_RESULTS)) {
      startCountdown();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_COUNTDOWN) {
      countdownLeft -= STEP;
      const light = Math.floor(COUNTDOWN_SECONDS - countdownLeft);
      if (light !== lastLight) {
        lastLight = light;
        if (light < 3) audio.countdown(false);
      }
      if (countdownLeft <= 0) {
        world.startRace();
        screen = SCREEN_PLAY;
        audio.countdown(true);
        announce('Go!');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const controls = {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
    };
    const events = world.step(STEP, controls);
    const player = world.player();
    if (events & EVENT_LAP) {
      if (player.finished) {
        announce(`Finished in position ${player.position}.`);
      } else {
        audio.lap();
        announce(`Lap ${player.lap} of ${LAPS}.`);
      }
    }
    if (events & EVENT_FINISH && player.finished) finishRace();
    audio.update(Math.min(1, Math.abs(player.fSpeed) / 430), Math.min(1, player.slip / 160));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const lights = screen === SCREEN_COUNTDOWN
      ? Math.max(0, Math.min(3, Math.floor(COUNTDOWN_SECONDS - countdownLeft)))
      : 0;
    renderer.draw(world.state, screen, best, lights);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // The live-playtest hook: screen, lap, position, speed and the autopilot's aim point.
  window.__game = {
    get screen() { return screen; },
    get lap() { return world.player().lap; },
    get position() { return world.player().position; },
    get speedKmh() { return Math.round(Math.abs(world.player().fSpeed) * 0.9); },
    get raceTime() { return world.state.raceTime; },
    get finished() { return world.player().finished; },
    get player() {
      const p = world.player();
      return { x: p.x, y: p.y, angle: p.angle };
    },
    get aim() { return world.state.playerAim; },
  };

  announce('Emberline Grand Prix. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
