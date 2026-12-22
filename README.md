# 霓虹夜市大奖赛 Neon Night Market GP

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/bigmaster959-new/neon-night-market-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/bigmaster959-new/neon-night-market-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

A top-down kart racer through a rain-slick neon night market. You start
eighth on the grid against seven rivals — 珍珠奶茶车队， 炭火联盟， 抓娃娃机长
and friends — and fight back over 3 laps of S-bends, a lantern-arch
hairpin and a neon straight, past glowing stall signs reflected in wet
asphalt.

## How it plays

- **Drift with intent**: hold Space through a corner to charge, release
  for a boost — gold sparks, then magenta when the charge is full.
- **Items that create comebacks**: item boxes roll 🍄 mushroom, 🍌 banana
  peel, 🖤 ink (splats every racer ahead — including your screen), ⭐
  star (invincible, shoves rivals into a spin) and 🔮 neon shell (homes
  in on the kart ahead). The further back you run, the better the odds.
- **A finish you can cross first**: live position, lap counter,
  standings, minimap, final-lap banner and a full results table. AI
  rivals take racing lines, drift the hairpin, use items and
  rubber-band gently. Boost pads reward the brave line on the sweep.
- Hits spin you exactly once; stalls and off-road slow you down.

## Controls

WASD / arrow keys drive, Space drifts, E uses an item, M mutes.
Touch buttons appear on phones. Sound is synthesised with WebAudio
(engine, drift, items, fanfare) — no audio files, no network.

## Run

Static files, no build step: serve this folder and open
`game/index.html`, or locally `node serve.ts` then
http://localhost:8080.

## Layout

- `game/index.html` — page shell and touch controls
- `game/src/main.js` — race state, items, HUD flow, camera, input
- `game/src/track.js` — night-market circuit geometry and item spots
- `game/src/karts.js` — kart physics, drift/boost, AI drivers, item rolls
- `game/src/render.js` — neon market, track, karts, HUD, all in code
- `game/src/audio.js` — WebAudio engine and effects
- `main.ts` — hands `game/` and `screenshots/` in with a dossier

MIT licensed. Built for the make.fun kart racer bounty. Original art,
names and music; no commercial game's assets.
