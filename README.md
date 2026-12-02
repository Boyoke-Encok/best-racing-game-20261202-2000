# Emberline Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Boyoke-Encok/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Boyoke-Encok/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An original top-down circuit racer built for the
[make.fun "Make the best racing game" bounty](https://make.fun/bounty/best-racing-game-20261202-2000)
(`best-racing-game-20261202-2000`, $100, top 50): race three laps of the
Emberline Circuit against three rivals — NOVA, KIP and VESK — in your ember-orange
wedge **EMBER**. The circuit is a paperclip loop with a kinked top straight, a fast
right-hander, a sweeper, and a tight hairpin at the bottom-left whose exit leg is the
start straight: brake early there or run wide onto the grass. Drift through the
hairpin and you will leave black arcs on the asphalt.

## How to play

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake / reverse |
| A D / ← → | Steer |
| Space / click | Start the race |
| P / Esc | Pause |
| R | Restart the race |
| M | Mute |

Three laps, four cars, one chequered line. Your lap counter, position, race time,
best lap and speed (km/h) sit in the HUD; the minimap in the corner shows the whole
circuit and every car on it. Each rival drives differently: NOVA is fastest on the
straights, KIP launches hardest out of the hairpin, and VESK is the most balanced —
and the field stays close, because a rival left behind finds a little extra pace.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no libraries: plain static files under `game/`
plus `main.ts`, which copies them to `/output` and writes `dossier.json`.
