# ⚑ Emberfall Banner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) [![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Lisanye9527/emberfall-banner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) [![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Lisanye9527/emberfall-banner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser, built for the
[make.fun](https://make.fun) best turn-based tactics game bounty. Four heroes
of the Emberfall Banner hold a stone bridge over a river of embers against
the Hollow Host — six foes led by the Hollow Captain Vesskar.

## How it plays

- **Turn order by speed**, shown as a chip strip over the board; fastest acts
  first, heroes win ties.
- **Move, then strike**: teal tiles are the reachable move (terrain costs
  count), red is attack range, red rings are foes you can hit right now.
- **Damage preview before you commit**: hover a foe to see damage, hit
  chance, lethality, counterattack, and exactly what the terrain is doing.
- **Terrain changes the plan**: charwood and ruins give cover, high cinder
  extends bows and hexes, ember vents burn whoever camps on them, and the
  ember river is impassable except at the bridge.
- **Four hero abilities that combine**: Kael's Cleave, Sera's Ember Volley,
  Bram's Mend (heal + ward), Lyra's splashing Fireball — against brutes,
  skitters, a hexer, and a captain who rallies his host.
- **Readable feedback**: misses name their reason (cover, ward, dodge),
  counters are announced, the battle log narrates every exchange.
- Mouse or keyboard (arrows + Enter, A for ability, Space to wait, Esc to
  cancel). Sound is synthesized live with WebAudio; no assets, no network.

## Layout

- `game/index.html` + `game/style.css` — page chrome and side panel
- `game/src/data.js` — terrain, classes, map, roster
- `game/src/rules.js` — movement flood-fill, ranges, combat maths, previews
- `game/src/ai.js` — the Hollow Host's scoring brain
- `game/src/render.js` — canvas board, terrain, unit figures, effects
- `game/src/audio.js` — WebAudio synth effects
- `game/src/main.js` — turn machine, input, resolution, panel
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`

Open `game/index.html` in desktop Chrome (or serve the folder statically)
and play offline. MIT licensed.
