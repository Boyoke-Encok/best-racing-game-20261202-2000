// Everything the eye sees: grass, the Emberline Circuit, skid marks, smoke, four
// cars told apart by silhouette, the HUD (lap, position, speed, time, minimap) and the
// title, countdown, pause and results screens. The whole track stays in frame, so the
// circuit reads from a single screenshot.
import { CAR_SIZE, FIELD, FONT, HALF_WIDTH, LAPS, PALETTE, START_LINE, TRACK_WIDTH } from './config.js';
import { sampleAt, sampleCount, track } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const KMH = 0.9; // px/s to km/h on the dial: 430 px/s reads as 387 km/h, quick but sane.

/** Fixed dressing: grandstands, tyre stacks and trees, placed by hand, never random. */
const STANDS = [
  { x: 300, y: 668, w: 260, h: 34 },
  { x: 820, y: 668, w: 260, h: 34 },
];
const TYRES = [
  { x: 140, y: 330 }, { x: 140, y: 470 }, { x: 650, y: 680 },
  { x: 1225, y: 300 }, { x: 1050, y: 130 }, { x: 700, y: 92 },
];
const TREES = [
  [140, 120], [180, 160], [1050, 560], [1100, 600], [620, 300], [680, 340],
  [560, 420], [900, 420], [860, 300], [240, 80], [1080, 90], [480, 690],
];

function fmtTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

function fmtLap(ms) {
  if (!ms) return '--:--.---';
  const total = ms / 1000;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

export function createRenderer(canvas) {
  // The bitmap is the logical field itself: one canvas pixel per field pixel, so the
  // 1280x720 game paints exactly what the screenshots show.
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const ctx = canvas.getContext('2d');
  const count = sampleCount();
  const samples = track.samples;

  // The minimap fits the track's bounding box into its corner panel.
  let mapBox = null;
  function minimap() {
    if (mapBox) return mapBox;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const s of samples) {
      if (s.x < minX) minX = s.x;
      if (s.y < minY) minY = s.y;
      if (s.x > maxX) maxX = s.x;
      if (s.y > maxY) maxY = s.y;
    }
    mapBox = { minX, minY, maxX, maxY };
    return mapBox;
  }

  function drawGrass() {
    ctx.fillStyle = PALETTE.grassLight;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mow stripes across the infield.
    ctx.fillStyle = PALETTE.grassMowA;
    for (let y = 0; y < FIELD.height; y += 96) ctx.fillRect(0, y, FIELD.width, 48);
    ctx.fillStyle = PALETTE.grassMowB;
    for (let y = 48; y < FIELD.height; y += 96) ctx.fillRect(0, y, FIELD.width, 48);
  }

  function drawDecor() {
    for (const tree of TREES) {
      ctx.fillStyle = PALETTE.treeDark;
      ctx.beginPath();
      ctx.arc(tree[0] + 2, tree[1] + 3, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.tree;
      ctx.beginPath();
      ctx.arc(tree[0], tree[1], 12, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const tyre of TYRES) {
      ctx.fillStyle = PALETTE.tyreRing;
      ctx.beginPath();
      ctx.arc(tyre.x, tyre.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.tyre;
      ctx.beginPath();
      ctx.arc(tyre.x, tyre.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const stand of STANDS) {
      ctx.fillStyle = PALETTE.standRoof;
      ctx.fillRect(stand.x, stand.y, stand.w, stand.h);
      ctx.fillStyle = PALETTE.stand;
      for (let i = 0; i < 5; i += 1) {
        ctx.fillRect(stand.x + 6, stand.y + 4 + i * 6, stand.w - 12, 3);
      }
    }
  }

  function tracePath(offset = 0) {
    ctx.beginPath();
    for (let i = 0; i <= count; i += 1) {
      const s = samples[i % count];
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    }
    ctx.closePath();
  }

  function drawTrack(state) {
    // White rim, then asphalt, then a darker inner edge: the road reads at a glance.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.lineWhite;
    ctx.lineWidth = TRACK_WIDTH + 5;
    tracePath();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK_WIDTH;
    tracePath();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK_WIDTH - 14;
    tracePath();
    ctx.stroke();
    // Red-and-white curbs on the outside of the sharp corners.
    for (let i = 0; i < count; i += 6) {
      const s = samples[i];
      if (s.curvature < 0.0042) continue;
      const px = -Math.sin(s.angle);
      const py = Math.cos(s.angle);
      // Curvature sign is unsigned here; paint both edges on the tightest bends.
      for (const edge of [-1, 1]) {
        ctx.fillStyle = (Math.floor(i / 6) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite);
        ctx.save();
        ctx.translate(s.x + px * (HALF_WIDTH + 1) * edge, s.y + py * (HALF_WIDTH + 1) * edge);
        ctx.rotate(s.angle);
        ctx.fillRect(-7, -4, 14, 8);
        ctx.restore();
      }
    }
    drawStartLine(state);
  }

  function drawStartLine(state) {
    const start = nearestStartSample();
    const s = samples[start];
    const px = -Math.sin(s.angle);
    const py = Math.cos(s.angle);
    const ux = Math.cos(s.angle);
    const uy = Math.sin(s.angle);
    const cell = 8;
    const rows = Math.floor(TRACK_WIDTH / cell);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < 2; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f0';
        const cx = s.x + px * (-HALF_WIDTH + r * cell) + ux * (c * cell - cell);
        const cy = s.y + py * (-HALF_WIDTH + r * cell) + uy * (c * cell - cell);
        ctx.save();
        ctx.translate(cx + cell / 2, cy + cell / 2);
        ctx.rotate(s.angle);
        ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
        ctx.restore();
      }
    }
  }

  let startSampleCache = -1;
  function nearestStartSample() {
    if (startSampleCache >= 0) return startSampleCache;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < count; i += 1) {
      const dx = samples[i].x - START_LINE.x;
      const dy = samples[i].y - START_LINE.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    startSampleCache = best;
    return best;
  }

  function drawSkids(state) {
    ctx.strokeStyle = 'rgba(20, 20, 24, 0.5)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const mark of state.skidMarks) {
      ctx.moveTo(mark.x1, mark.y1);
      ctx.lineTo(mark.x2, mark.y2);
    }
    ctx.stroke();
  }

  function drawSmoke(state) {
    for (const puff of state.smoke) {
      ctx.fillStyle = `rgba(220, 220, 225, ${0.35 * (puff.life / puff.maxLife)})`;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Four silhouettes: a wedge, a long nose, a boxy hauler and a low sleek dart. */
  function drawCar(car) {
    const L = CAR_SIZE.length;
    const W = CAR_SIZE.width;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    if (car.index === 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, L / 2 + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Wheels.
    ctx.fillStyle = '#101216';
    const wheelX = [-L / 2 + 5, L / 2 - 8];
    for (const wx of wheelX) {
      ctx.fillRect(wx, -W / 2 - 2, 9, 4);
      ctx.fillRect(wx, W / 2 - 2, 9, 4);
    }
    // Body by silhouette.
    ctx.fillStyle = car.color;
    ctx.strokeStyle = car.dark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (car.body === 'wedge') {
      ctx.moveTo(L / 2, 0);
      ctx.lineTo(L / 2 - 8, -W / 2);
      ctx.lineTo(-L / 2 + 4, -W / 2 + 2);
      ctx.lineTo(-L / 2, 0);
      ctx.lineTo(-L / 2 + 4, W / 2 - 2);
      ctx.lineTo(L / 2 - 8, W / 2);
    } else if (car.body === 'longnose') {
      ctx.moveTo(L / 2, -3);
      ctx.lineTo(L / 2 - 16, -W / 2);
      ctx.lineTo(-L / 2 + 2, -W / 2);
      ctx.lineTo(-L / 2, -W / 2 + 4);
      ctx.lineTo(-L / 2, W / 2 - 4);
      ctx.lineTo(-L / 2 + 2, W / 2);
      ctx.lineTo(L / 2 - 16, W / 2);
      ctx.lineTo(L / 2, 3);
    } else if (car.body === 'boxy') {
      ctx.rect(-L / 2, -W / 2, L, W);
    } else {
      ctx.moveTo(L / 2, 0);
      ctx.quadraticCurveTo(L / 2 - 6, -W / 2, 0, -W / 2 + 1);
      ctx.lineTo(-L / 2 + 6, -W / 2 + 2);
      ctx.lineTo(-L / 2, 0);
      ctx.lineTo(-L / 2 + 6, W / 2 - 2);
      ctx.lineTo(0, W / 2 - 1);
      ctx.quadraticCurveTo(L / 2 - 6, W / 2, L / 2, 0);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cockpit and trim stripe.
    ctx.fillStyle = '#14181f';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 6, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = car.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-L / 2 + 6, 0);
    ctx.lineTo(L / 2 - 10, 0);
    ctx.stroke();
    // Rear wing.
    ctx.fillStyle = car.dark;
    ctx.fillRect(-L / 2 - 1, -W / 2 - 1, 3, W + 2);
    ctx.restore();
    // Name tag above the car.
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.strokeText(car.tag, car.x, car.y - W / 2 - 6);
    ctx.fillStyle = car.index === 0 ? PALETTE.gold : '#ffffff';
    ctx.fillText(car.tag, car.x, car.y - W / 2 - 6);
  }

  function drawSpeedLines(state) {
    const player = state.cars[0];
    if (!player || player.speed < 330) return;
    const strength = Math.min(1, (player.speed - 330) / 100);
    const fx = Math.cos(player.angle);
    const fy = Math.sin(player.angle);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.35 * strength})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const seed = (i * 37 + Math.floor(state.raceTime * 24)) % 97;
      const lat = ((seed % 61) - 30) * 3;
      const back = 30 + (seed % 40);
      const len = 18 + (seed % 26);
      const px = -fy;
      const py = fx;
      const x = player.x - fx * back + px * lat;
      const y = player.y - fy * back + py * lat;
      ctx.moveTo(x, y);
      ctx.lineTo(x - fx * len, y - fy * len);
    }
    ctx.stroke();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
  }

  function drawHud(state, screen, bestLapMs) {
    const player = state.cars[0];
    if (!player) return;
    ctx.textBaseline = 'alphabetic';
    // Lap + position, top left.
    panel(14, 12, 168, 64);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 26, 40);
    ctx.font = `700 16px ${FONT}`;
    ctx.fillStyle = player.position === 1 ? PALETTE.gold : PALETTE.muted;
    ctx.fillText(`POS ${player.position}/4`, 26, 64);
    if (player.lap === LAPS && !player.finished) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `800 13px ${FONT}`;
      ctx.fillText('FINAL LAP', 104, 64);
    }
    // Race time, top centre.
    panel(FIELD.width / 2 - 95, 12, 190, 64);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText(fmtTime(state.raceTime), FIELD.width / 2, 40);
    ctx.font = `700 13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    const best = player.bestLapMs || bestLapMs;
    ctx.fillText(`BEST LAP ${fmtLap(best)}`, FIELD.width / 2, 64);
    // Speed, top right.
    panel(FIELD.width - 182, 12, 168, 64);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText(`${Math.round(Math.abs(player.fSpeed) * KMH)}`, FIELD.width - 62, 42);
    ctx.font = `700 14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('km/h', FIELD.width - 26, 42);
    ctx.fillStyle = '#20242c';
    ctx.fillRect(FIELD.width - 168, 56, 140, 8);
    ctx.fillStyle = PALETTE.speedBar;
    ctx.fillRect(FIELD.width - 168, 56, 140 * Math.min(1, Math.abs(player.fSpeed) / 430), 8);
    // Controls hint, bottom left.
    ctx.textAlign = 'left';
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = 'rgba(244, 247, 255, 0.75)';
    ctx.fillText('W A S D / arrows — drive · P pause · R restart · M mute', 16, FIELD.height - 12);
    drawMinimap(state);
    // Wrong way warning.
    if (screen === SCREEN_PLAY && player.speed > 60) {
      const sample = sampleAt(player.sampleIndex);
      let diff = player.angle - sample.angle;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      if (Math.abs(diff) > 1.9) {
        ctx.textAlign = 'center';
        ctx.font = `800 30px ${FONT}`;
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.strokeText('WRONG WAY', FIELD.width / 2, 140);
        ctx.fillStyle = PALETTE.danger;
        ctx.fillText('WRONG WAY', FIELD.width / 2, 140);
      }
    }
  }

  function drawMinimap(state) {
    const box = minimap();
    const w = 190;
    const h = 112;
    const x0 = FIELD.width - w - 14;
    const y0 = FIELD.height - h - 14;
    panel(x0, y0, w, h);
    const spanX = box.maxX - box.minX;
    const spanY = box.maxY - box.minY;
    const scale = Math.min((w - 24) / spanX, (h - 24) / spanY);
    const ox = x0 + (w - spanX * scale) / 2;
    const oy = y0 + (h - spanY * scale) / 2;
    const mapX = (x) => ox + (x - box.minX) * scale;
    const mapY = (y) => oy + (y - box.minY) * scale;
    ctx.strokeStyle = '#9aa3b5';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= count; i += 4) {
      const s = samples[i % count];
      if (i === 0) ctx.moveTo(mapX(s.x), mapY(s.y));
      else ctx.lineTo(mapX(s.x), mapY(s.y));
    }
    ctx.closePath();
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(mapX(car.x), mapY(car.y), car.index === 0 ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (car.index === 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.textAlign = 'left';
    ctx.font = `700 10px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('EMBERLINE CIRCUIT', x0 + 8, y0 + 13);
  }

  function drawCountdown(lights) {
    ctx.textAlign = 'center';
    if (lights >= 3) {
      ctx.font = `800 92px ${FONT}`;
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.strokeText('GO!', FIELD.width / 2, 330);
      ctx.fillStyle = '#7dff5e';
      ctx.fillText('GO!', FIELD.width / 2, 330);
      return;
    }
    for (let i = 0; i < 3; i += 1) {
      const cx = FIELD.width / 2 - 70 + i * 70;
      const cy = 300;
      ctx.fillStyle = i < lights ? '#ff3b30' : 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.font = `800 44px ${FONT}`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.strokeText(String(3 - lights), FIELD.width / 2, 400);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(String(3 - lights), FIELD.width / 2, 400);
  }

  function drawTitle(state, bestLapMs) {
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, 'rgba(5, 8, 18, 0.72)');
    gradient.addColorStop(0.55, 'rgba(5, 8, 18, 0.45)');
    gradient.addColorStop(1, 'rgba(5, 8, 18, 0.78)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = `800 76px ${FONT}`;
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.strokeText('EMBERLINE', FIELD.width / 2, 190);
    ctx.fillStyle = '#ff6b35';
    ctx.fillText('EMBERLINE', FIELD.width / 2, 190);
    ctx.font = `800 44px ${FONT}`;
    ctx.strokeText('GRAND PRIX', FIELD.width / 2, 245);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('GRAND PRIX', FIELD.width / 2, 245);
    ctx.font = `600 19px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('3 laps · 4 cars · one chequered line — brake early for the hairpin,', FIELD.width / 2, 285);
    ctx.fillText('keep it on the asphalt, and beat NOVA, KIP and VESK to the flag.', FIELD.width / 2, 312);
    ctx.font = `700 17px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('W A S D or arrows to drive  ·  S to brake  ·  P pause  ·  R restart  ·  M mute', FIELD.width / 2, 360);
    if (bestLapMs) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `700 17px ${FONT}`;
      ctx.fillText(`Your best lap: ${fmtLap(bestLapMs)}`, FIELD.width / 2, 392);
    }
    ctx.font = `800 22px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('Click or press Space to start', FIELD.width / 2, 440);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(5, 8, 18, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = `800 56px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('PAUSED', FIELD.width / 2, 350);
    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('P or Space to keep racing · R to restart', FIELD.width / 2, 390);
  }

  function drawResults(state) {
    ctx.fillStyle = 'rgba(5, 8, 18, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const panelW = 560;
    const panelH = 300;
    const px = (FIELD.width - panelW) / 2;
    const py = 150;
    panel(px, py, panelW, panelH);
    ctx.textAlign = 'center';
    ctx.font = `800 40px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('RACE COMPLETE', FIELD.width / 2, py + 52);
    const ordered = [...state.cars].sort((a, b) => a.position - b.position);
    const leader = ordered[0];
    ctx.font = `700 17px ${FONT}`;
    ctx.textAlign = 'left';
    let y = py + 96;
    for (const car of ordered) {
      const isPlayer = car.index === 0;
      ctx.fillStyle = isPlayer ? PALETTE.gold : PALETTE.text;
      const time = car.finished
        ? fmtTime(car.finishTime)
        : `LAP ${Math.min(car.lap, LAPS)}/${LAPS}`;
      const gap = car.finished && leader.finished && car !== leader
        ? `+${(car.finishTime - leader.finishTime).toFixed(1)}s`
        : '';
      ctx.fillText(`${car.position}.  ${car.name}${isPlayer ? '  (YOU)' : ''}`, px + 36, y);
      ctx.textAlign = 'right';
      ctx.fillText(`${time}  ${gap}`, px + panelW - 36, y);
      ctx.textAlign = 'left';
      ctx.font = `600 13px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`best lap ${fmtLap(car.bestLapMs)}`, px + 36, y + 18);
      ctx.font = `700 17px ${FONT}`;
      y += 44;
    }
    ctx.textAlign = 'center';
    ctx.font = `700 16px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press R to race again', FIELD.width / 2, py + panelH - 18);
  }

  return {
    draw(state, screen, bestLapMs, countdownLights = 0) {
      ctx.clearRect(0, 0, FIELD.width, FIELD.height);
      drawGrass();
      drawTrack(state);
      drawDecor();
      drawSkids(state);
      drawSmoke(state);
      for (const car of state.cars) drawCar(car);
      drawSpeedLines(state);
      if (screen === SCREEN_TITLE) {
        drawTitle(state, bestLapMs);
      } else if (screen === SCREEN_COUNTDOWN) {
        drawHud(state, screen, bestLapMs);
        drawCountdown(countdownLights);
      } else if (screen === SCREEN_PLAY) {
        drawHud(state, screen, bestLapMs);
      } else if (screen === SCREEN_PAUSED) {
        drawHud(state, screen, bestLapMs);
        drawPaused();
      } else if (screen === SCREEN_RESULTS) {
        drawHud(state, screen, bestLapMs);
        drawResults(state);
      }
    },
  };
}
