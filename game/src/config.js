// Every tuning number, colour and name in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. Emberline Circuit: a paperclip loop with a kinked top straight, a fast
// right-hander, a sweeper, and a tight hairpin at the bottom-left corner where the
// closing straight meets the start straight — brake early there or run wide onto the grass.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const LAPS = 3;
export const TRACK_WIDTH = 96;
export const HALF_WIDTH = TRACK_WIDTH / 2;

/** Control points of the closed centreline, clockwise from the start straight. The
 *  hairpin at the bottom-left is a real U-turn: the approach dives down the left side
 *  and the exit leg leaves east as the start straight, the two legs well apart, so a
 *  car can brake late, rotate, and power out without the road folding back on itself. */
export const TRACK_POINTS = [
  [620, 600], [980, 608],
  [1120, 530], [1150, 380],
  [1090, 240], [940, 175],
  [720, 158], [580, 188], [450, 162],
  [370, 210], [300, 295],
  [255, 400],
  [270, 500], [360, 560],
];

/** Where the chequered line sits on the start straight. */
export const START_LINE = { x: 760, y: 604 };

/** Grid slots behind the line: [along-track metres back, lateral offset]. */
export const GRID = [
  { back: 26, side: -24 },
  { back: 26, side: 24 },
  { back: 56, side: -24 },
  { back: 56, side: 24 },
];

export const COUNTDOWN_SECONDS = 3;

/** The four cars: name, silhouette, paint, and how each one drives. All original. */
export const CARS = [
  {
    name: 'EMBER', tag: 'YOU', color: '#ff6b35', dark: '#a83208', trim: '#ffd166',
    topSpeed: 430, accel: 300, grip: 8.5, steer: 2.9, body: 'wedge',
  },
  {
    name: 'NOVA', tag: 'NOVA', color: '#2ec4b6', dark: '#0e6b62', trim: '#e0fbfc',
    topSpeed: 442, accel: 272, grip: 7.6, steer: 2.6, body: 'longnose',
  },
  {
    name: 'KIP', tag: 'KIP', color: '#9b5de5', dark: '#4d1d8a', trim: '#f1c0e8',
    topSpeed: 418, accel: 330, grip: 9.2, steer: 3.1, body: 'boxy',
  },
  {
    name: 'VESK', tag: 'VESK', color: '#b8e62e', dark: '#5d7d0e', trim: '#ffffff',
    topSpeed: 436, accel: 288, grip: 8.0, steer: 2.75, body: 'sleek',
  },
];

/** A car's size in pixels (length along its heading, width across it). */
export const CAR_SIZE = { length: 34, width: 18 };

export const PALETTE = {
  grassLight: '#3f9e4d',
  grassDark: '#378a44',
  grassMowA: '#43a854',
  grassMowB: '#3a9248',
  asphalt: '#3c4148',
  asphaltEdge: '#2e3238',
  curbRed: '#d64545',
  curbWhite: '#f2f0e6',
  lineWhite: '#f5f5f0',
  lineYellow: '#ffd166',
  tyre: '#22252a',
  tyreRing: '#3a3e45',
  stand: '#7a5c3e',
  standRoof: '#9c7a4d',
  tree: '#2c7a38',
  treeDark: '#1f5c2a',
  text: '#f4f7ff',
  muted: '#aab4cc',
  gold: '#ffd166',
  panel: 'rgba(8, 12, 24, 0.88)',
  panelEdge: '#33415e',
  danger: '#ff5a5a',
  speedBar: '#ff6b35',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap (milliseconds) is kept between visits (this browser only). */
export const BEST_KEY = 'emberline-grand-prix.best-lap-ms';
