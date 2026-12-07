# THE LAST REVIVAL — Phase 1

A 3D real-time strategy game about a worldwide zombie apocalypse, played with countryball characters
(flag-faced balls with uniforms, helmets and gear). Phase 1 has the opening story (6 cutscenes) and
**Campaign 1 — First Response** (Oslo, Norway) with 8 Norwegian police officers.

Everything runs in the browser with no build step: three.js (vendored in `lib/`), plain ES modules, and
graphics and audio generated in code (no image or sound files).

## Run

```bash
npm start            # serves the folder on http://localhost:8080
npm test             # headless simulation tests (pathfinding, AI, combat, infection, full playthroughs)
npm run test:browser # Playwright smoke test: menus, input, all 6 cutscenes, mission, mobile layout
```

URL options: `?mission=1` skips straight to the mission, `?story=1` starts the story, `?admin=1` enables
admin tools, `?difficulty=easy|normal|hard`, `?quality=low|medium|high`, `?seed=N`.

## Controls

**PC.** WASD/arrows pan · Q/E or hold right mouse + drag to rotate · wheel to zoom · Home resets the camera ·
left-click selects · drag for box select · Shift adds to the selection · Tab selects all · right-click is the
context command (ground = move, zombie = attack, officer = follow, car/dumpster = barricade with it,
damaged barricade = repair) · F attack · H hold · V defend · G guard area · Y follow · R retreat · X stop ·
B barricade · N build a road barrier · T rotate the placement · J repair · Ctrl+1–9 assigns a group, 1–9 selects it ·
Space centers the view on the selection · P / Esc pauses · 1×/2×/3× speed buttons.

**Mobile.** Swipe to pan · pinch to zoom · two-finger twist to rotate · tap to select · long-press and drag
(or ▢) to box select · tap the ground to move · tap a zombie to attack · tap a car to barricade with it ·
command buttons for every other order.

## Campaign 1 — First Response

1. **Establish the safe zone.** Block the 4 street entrances to Eidsvolls plass with police cars (officers
   drive them), the van, parked cars, dumpsters, or road barriers built from the van's kits.
2. **Evacuate civilians.** Survivors hide around the district (SOS markers). Officers who reach them lead
   them back to the Storting shelter. Civilians panic when zombies are near.
3. **Prepare**, then **defend** against 8 growing waves. Zombies smash barricades, follow noise and
   surround the zone. Repair damaged barricades during the fight.
4. **Hold until reinforcements arrive** (police and army trucks). If the line breaks, an optional
   fallback position behind sandbags becomes available.

Anyone the infected kill (civilians, officers, soldiers) lies on the ground, turns, and rises as a zombie
that still wears their uniform. Bitten officers may be infected and turn when their timer runs out.
You can win while losing civilians. Stars and score reward rescues and officers kept alive.

## Architecture

```
src/core        EventBus, seeded RNG, math, binary heap
src/data        difficulty, unit/weapon/zombie types, props, countries, flag painters
src/sim         simulation only (no rendering): Grid, A* Pathfinder, FlowField, SpatialHash,
                Entities, HumanAI, ZombieAI, CivilianAI, World
src/mission     Mission base (objectives, radio, timers, end conditions)
src/campaigns   index.js = registry of 100 campaigns; norway/ = Oslo map + Campaign 1 script
src/view        three.js rendering: countryball and prop factories, city builder, camera rig,
                effects, WorldView (draws the simulation state)
src/cutscenes   CutscenePlayer (shots, subtitles, events), Stage/Actor, Blackfrost sets, Opening (6 scenes)
src/ui          HUD, Input (mouse, touch, keyboard), Overlay (health bars and labels), Minimap
src/audio       synthesized sound effects and generative music (WebAudio)
src/game        Session: one playable map (world, mission, view, HUD, input, fixed time step)
src/main.js     app shell: menus, settings, save data, story flow, render loop
```

The simulation runs at a fixed 30 Hz and is deterministic for a given seed. It has no dependency on
three.js, so the tests run it headless in Node. The view reads the simulation state and reacts to its
events.

**Adding a campaign:** create `src/campaigns/<country>/cNN_*.js` that exports `META`,
`createMap()` and a `Mission` subclass, then register it in `MODULES` in `src/campaigns/index.js`.
The 100 entries are already planned there with region, country (flag) and title. New countries go in
`data/countries.js` and `data/flags.js`. New units, zombies and props go in `data/units.js` and `data/props.js`.
Difficulty presets are in `data/difficulty.js`. The admin panel (`?admin=1` or Settings) can spawn waves
and hordes, toggle god mode, skip phases and force a win or loss.
