# THE LAST REVIVAL — Chapter 1: Scandinavia

A 3D real-time strategy game about a worldwide zombie apocalypse, played with countryball characters
(flag-faced balls with uniforms, helmets and gear). The full plan has **101 missions in 9 chapters**.
Chapter 1, Scandinavia (missions 1–18), is playable: the opening story (6 cutscenes),
**#1 First Response** (Oslo, 8 police officers), and 17 military operations with mixed forces from
Norway, Sweden, Denmark, Finland, Germany and Iceland, including **#11 Z-Day**.

Everything runs in the browser with no build step: three.js (vendored in `lib/`), plain ES modules, and
graphics and audio generated in code (no image or sound files).

## Run

```bash
npm start            # serves the folder on http://localhost:8080
npm test             # headless tests: pathfinding, AI, combat, infection, playthroughs, plus the Scandinavia
                     # suite (registry, alliances, exact forces, every mission run, Z-Day horde, vehicles)
npm run test:browser # Playwright: menus, campaign grid, briefings, all 18 missions, cinematics, input, mobile
```

URL options: `?mission=N` starts mission N (1–18), `?nointro` skips mission cinematics, `?unlock=1` unlocks every
mission, `?briefing=N` opens a briefing, `?story=1` starts the story, `?admin=1` enables
admin tools, `?difficulty=easy|normal|hard`, `?quality=low|medium|high`, `?seed=N`.

## Controls

**PC.** WASD/arrows pan · Q/E or hold right mouse + drag to rotate · wheel to zoom · Home resets the camera ·
left-click selects · drag for box select · Shift adds to the selection · Tab selects all · right-click is the
context command (ground = move, zombie = attack, officer = follow, car/dumpster = barricade with it,
damaged barricade = repair) · F attack · H hold · V defend · G guard area · Y follow · R retreat · X stop ·
B barricade · N build a road barrier · T rotate the placement · J repair · Ctrl+1–9 assigns a group, 1–9 selects it ·
right-click a vehicle with infantry selected = board · L load · U unload · F + click with artillery or mortars =
fire mission · the faction buttons (top) select each nation's infantry or vehicles · double-click selects all of that type ·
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

## Chapter 1 — Scandinavia (missions 1–18)

| # | Mission | Location | Forces (personnel, including vehicle crews) |
|---|---|---|---|
| 1 | First Response | Oslo | Norway police 8 |
| 2 | Blackfrost | Finnmark | Norway 80 |
| 3 | Harbour Evacuation | Bergen | Norway 100 |
| 4 | The Trondheim Line | Trondheim | Norway 120 + Sweden 40 |
| 5 | Fjord Convoy | Sognefjord | Norway 150 + Sweden 50 |
| 6 | Seed Vault | Svalbard | Norway 100 + Sweden 30 |
| 7 | Bridges of Stockholm | Stockholm | Sweden 120 + Norway 40 + Finland 30 |
| 8 | Port of No Return | Gothenburg | Sweden 150 + Norway 50 + Finland 40 |
| 9 | Deep Mine | Kiruna | Sweden 90 + Norway 30 + Finland 20 (no tanks underground) |
| 10 | Island Fortress | Gotland | Sweden 130 + Norway 40 + Finland 30 |
| 11 | **Z-Day** | Northern Denmark | Denmark 300 + Norway 200 + Germany 250 vs 100,000 infected |
| 12 | Canal Siege | Copenhagen | Denmark 120 + Germany 80 + Norway 30 |
| 13 | The Great Belt | Funen | Denmark 150 + Germany 100 + Norway 40 |
| 14 | Jutland Retreat | Aarhus | Denmark 100 + Germany 70 + Norway 30 |
| 15 | Winter Capital | Helsinki | Finland 140 + Sweden 40 + Norway 30 |
| 16 | Lapland Rangers | Rovaniemi | Finland 100 + Sweden 30 + Norway 25 |
| 17 | Archipelago | Åland | Finland 80 + Sweden 25 + Norway 20 |
| 18 | Airlift | Reykjavík | Iceland 60, alone |

Missions unlock in order. Each has a briefing, an opening and an ending cinematic, staged objectives,
and 1–3 stars based on losses and optional objectives.

**Mixed forces.** Infantry roles (rifleman, machine gunner, engineer, anti-armour, medic, recon, officer,
vehicle crew). Tanks, IFVs, APCs, armoured cars, recon and oversnow vehicles, trucks, supply trucks,
ambulances, engineer vehicles, self-propelled artillery, mortar teams, MG nests, bunkers, attack, transport
and recon helicopters, and patrol and transport boats. Every nation has its own paint, flag and vehicle names.
Vehicles take the place of infantry inside each force total. Transports carry troops, and helicopters land to
unload them. Supply trucks and depots rearm units. Medics and ambulances heal and slow infection. Engineers
repair vehicles and barricades. Armour reduces damage, but tanks can still be destroyed. A destroyed vehicle
explodes, leaves a wreck that blocks the road and throws out its passengers. Some of the crew survive; the
dead crew rise as infected.

**Z-Day.** 100,000 infected walk along the bed of the Øresund. They come in 12 growing waves from several
directions, with pauses between waves for repairs and rearming. Naval and artillery fire destroys most of
each wave at sea. The rest come ashore as a capped number of simulated infected, and each kill there stands
for a share of its wave. A HUD panel shows the remaining horde, the wave and the countdown to the next wave.

**Adding a mission with the Operation engine:** export `{ META, createMap, DEF }` from a module that uses
`mission/MapBuilder.js` (terrain, water, roads, cities, forests, structures, areas) and `mission/Operation.js`
(forces, civilians, ambient infected, staged objectives of 17 types, hooks), then add it to the list in
`src/campaigns/index.js`.

## Architecture

```
src/core        EventBus, seeded RNG, math, binary heap
src/data        difficulty, unit/weapon/zombie types, props, countries, flag painters
src/sim         simulation only (no rendering): Grid, A* Pathfinder, FlowField, SpatialHash,
                Entities, HumanAI, ZombieAI, CivilianAI, World
src/mission     Mission base, MapBuilder (operation maps) and Operation (data-driven missions 2–18)
src/campaigns   index.js = registry of 101 missions / 9 chapters; norway/ sweden/ denmark/ finland/ = missions
src/view        three.js rendering: countryball, prop, vehicle and structure factories, city and
                operation-map builders, camera rig,
                effects, WorldView (draws the simulation state)
src/cutscenes   CutscenePlayer (shots, subtitles, events), Stage/Actor, Blackfrost sets, Opening (6 scenes),
                MissionCinematics (intros/outros for missions 2–18, the Z-Day underwater horde)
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
All 101 entries are already planned there with region, country (flag) and title. New countries go in
`data/countries.js` and `data/flags.js`. New units, zombies and props go in `data/units.js` and `data/props.js`.
Difficulty presets are in `data/difficulty.js`. The admin panel (`?admin=1` or Settings) can spawn waves
and hordes, toggle god mode, skip phases and force a win or loss.
