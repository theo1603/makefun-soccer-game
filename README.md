# Lantern League Soccer

[![make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/theo1603/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/theo1603/makefun-soccer-game)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/theo1603/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/theo1603/makefun-soccer-game)

A complete, original 8-a-side soccer game that plays offline in a desktop
browser from its own files. You are the **Ember Foxes** (ember orange) against
the **Tide Herons** (teal blue) under the floodlights: pass and move, play
through balls in behind, press and tackle, manage your stamina, charge your
shots so they rise — and hear the crowd erupt when the ball crosses the line.

## Play

Serve the `game/` folder with any static server, or:

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no libraries, no network requests. Canvas 2D and WebAudio
synthesis only; every sound (kicks, whistle, crowd, goal roar) is generated.

## Controls

| Action | Keys / mouse |
| --- | --- |
| Move | WASD or arrow keys |
| Aim pass / shot | Mouse pointer (reticle) |
| Pass | J, Z, or left click |
| Through ball | K, X, or right click |
| Shoot | Hold and release SPACE (power bar; full power flies high) |
| Sprint | SHIFT (drains stamina) |
| Tackle / press | L or C |
| Switch player | Q, E, or Tab |
| Pause | P or Esc |
| Mute | M |
| Restart | R |

Pick a 2, 3 or 5 minute match (shown on a 90-minute clock) and Rookie, Pro
or Legend difficulty on the title screen.

## The match

- Full pitch markings: halfway line, centre circle, penalty and six-yard
  boxes, penalty spots and arcs, corner arcs, two netted goals.
- Teammates hold shape, offer angles and run in behind; opponents press the
  carrier, screen passing lanes and drop goal-side; both keepers track the
  ball, step off their line, dive to parry shots and distribute.
- Ball physics with rolling friction, rising shots, bounces off the posts,
  and a trail at speed.
- Kickoff after every goal, throw-ins, corners and goal kicks.
- Scoreboard and clock, stamina and shot-power bars, goal celebrations with
  confetti, and a full-time screen with shots, passes, tackles and possession.

## Layout

- `game/index.html` — the page; loads `game/src/main.js`.
- `game/src/config.js` — pitch geometry, clubs, kits, formation, difficulty.
- `game/src/pitch.js` — stadium, crowd, markings and goals.
- `game/src/players.js` — squads and player drawing/animation.
- `game/src/ball-physics.js` — ball movement, height, posts, drawing.
- `game/src/ai.js` — teammate runs, pressing, Herons carrier, keepers.
- `game/src/match.js` — match state, rules, set pieces, actions, stats.
- `game/src/render.js` — scoreboard, clock, banners, menu, full-time stats.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesised WebAudio sound bank.
- `game/src/main.js` — boot, frame loop, your player's controls, `?shot=` scenes.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`.

## License

MIT — see `LICENSE`.
