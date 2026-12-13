# Emberfall Tactics

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/LLawliettttt/emberfall-tactics/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/LLawliettttt/emberfall-tactics/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

A tiny, complete turn-based tactics campaign in the browser: five heroes,
three hand-built battlefields, one initiative queue. Static, offline,
no libraries — canvas + DOM + procedural WebAudio.

## The campaign

1. **Cinderwood Ford** — defeat every raider. The river splits the field;
   the hills on your bank are made for Wren's bow.
2. **Seize Fort Emberfall** — move any hero onto the glowing fort gate in
   the east. A Gate Brute camps the approach, so open the lane first.
3. **Gorath's Gate** — defeat Gorath, the crowned boss brute. His hexers
   punish anyone who walks in a straight line.

Heroes mend 60% of their missing HP between battles (the fallen return at
40%), so wounds matter but one bad round never ends the run. Lose all five
heroes and the campaign falls.

## How a turn works

Units act in **initiative order** — fastest SPD first, shown in the turn
order strip (next 8 activations). On a hero's activation you may move once
(blue tiles, terrain costs apply) and then take one action:

- **Attack** — red tiles are weapon range. Hover any enemy first: the
  forecast shows damage, hit %, crit %, counter damage, terrain bonuses,
  and a red WILL DEFEAT tag when the blow is lethal. Click once to lock
  the forecast, click again to strike.
- **★ Ability** — each hero has one, on a cooldown:
  - Bram the Knight: **Aegis Guard** (+4 DEF shield for self/ally)
  - Wren the Archer: **Ember Volley** (cross-shaped AoE, range 4)
  - Sable the Mage: **Cinder Pierce** (ignores DEF and terrain)
  - Corin the Lancer: **Dash Strike** (charge in, half-DEF blow)
  - Mira the Cleric: **Mending Light** (heal 16 HP and grant +2 ATK)
- **Wait / End turn**, or **Undo move** before acting if the tile was wrong.

Enemies play by the same rules: they score every reachable tile and
target — kills, wounded heroes, your healer, counter risk, cover — and
wounded ranged enemies retreat into terrain instead of dying in the open.

## Terrain is the plan

| Terrain | Effect |
| --- | --- |
| Cinderwood (forest) | +1 DEF, +20 evade, costs 2 move |
| Ashen Hill | +1 DEF, +10 evade; ranged units +1 range and +2 ATK |
| Broken Ruins | +2 DEF, +15 evade, costs 2 move |
| Old Fort | +3 DEF, +10 evade, heals 6 HP each activation |
| River Silt | impassable |

Every tile prints its bonus (`+2D +15E`), and every miss explains itself
in the log and on the board — `MISS — Cinderwood evade +20`.

Combos worth trying: Aegis on Bram, then let him bait the brute on a fort;
Mira's mend into a +2 ATK volley; Sable's pierce on anything standing on
a fort; Corin dashing past the line to finish a hexer.

## Controls

- **Mouse** — hover for forecast and path preview, click to move / target / confirm
- **WASD / arrow keys** — move the grid cursor; **Enter/Space** confirm
- **F** attack mode · **1** ability · **3** wait · **E** end turn
- **Tab** cycle targets · **U** undo move · **Esc** cancel · **M** mute

## Run it

```sh
node serve.ts        # http://localhost:8080/
```

Or open `game/index.html` through any static file server. Screenshot
scenes are deterministic: `?shot=cover|ability|enemy|victory&seed=1`.
