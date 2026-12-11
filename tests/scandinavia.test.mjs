// Headless tests for the Scandinavia update: campaign registry and numbering, alliance rules, exact force
// totals per nation, every mission's setup and a live run, the Z-Day 100,000 horde, and vehicle mechanics
// (transport, armour, destruction → crew + wreck, no infection).
import { World } from '../src/sim/World.js';
import { CAMPAIGNS, CHAPTERS, getCampaign, isPlayable } from '../src/campaigns/index.js';
import { hordePlan, HORDE_TOTAL } from '../src/campaigns/denmark/operations.js';
import { HUMAN_TYPES } from '../src/data/units.js';

let failures = 0, passes = 0;
function check(name, cond, extra = '') {
  if (cond) { passes++; console.log('  ✔', name, extra); } else { failures++; console.log('  ✘', name, extra); }
}
const DT = 1 / 30;
function run(world, mission, seconds) {
  for (let i = 0, n = Math.round(seconds / DT); i < n; i++) { world.update(DT); mission?.update(DT); if (mission && mission.status !== 'running') break; }
}

const SCANDINAVIA = [
  [1, 'First Response', 'norway'], [2, 'Blackfrost', 'norway'], [3, 'Harbour Evacuation', 'norway'], [4, 'The Trondheim Line', 'norway'], [5, 'Fjord Convoy', 'norway'], [6, 'Seed Vault', 'norway'],
  [7, 'Bridges of Stockholm', 'sweden'], [8, 'Port of No Return', 'sweden'], [9, 'Deep Mine', 'sweden'], [10, 'Island Fortress', 'sweden'],
  [11, 'Z-Day', 'denmark'],
  [12, 'Canal Siege', 'denmark'], [13, 'The Great Belt', 'denmark'], [14, 'Jutland Retreat', 'denmark'],
  [15, 'Winter Capital', 'finland'], [16, 'Lapland Rangers', 'finland'], [17, 'Archipelago', 'finland'], [18, 'Airlift', 'iceland'],
];
const FORCES = {
  2: { norway: 80 }, 3: { norway: 100 }, 4: { norway: 120, sweden: 40 }, 5: { norway: 150, sweden: 50 }, 6: { norway: 100, sweden: 30 },
  7: { sweden: 120, norway: 40, finland: 30 }, 8: { sweden: 150, norway: 50, finland: 40 }, 9: { sweden: 90, norway: 30, finland: 20 }, 10: { sweden: 130, norway: 40, finland: 30 },
  11: { denmark: 300, norway: 200, germany: 250 },
  12: { denmark: 120, germany: 80, norway: 30 }, 13: { denmark: 150, germany: 100, norway: 40 }, 14: { denmark: 100, germany: 70, norway: 30 },
  15: { finland: 140, sweden: 40, norway: 30 }, 16: { finland: 100, sweden: 30, norway: 25 }, 17: { finland: 80, sweden: 25, norway: 20 },
  18: { iceland: 60 },
};

console.log('— Campaign registry');
check('101 missions', CAMPAIGNS.length === 101);
check('9 chapters', CHAPTERS.length === 9, CHAPTERS.join(' | '));
check('Numbers run 1–101 without gaps', CAMPAIGNS.every((c, i) => c.number === i + 1));
check('Scandinavia chapter has 18 missions', CAMPAIGNS.filter((c) => c.chapter === 1).length === 18);
check('Every Scandinavia mission has the right number, title and flag', SCANDINAVIA.every(([n, t, f]) => CAMPAIGNS[n - 1].title === t && CAMPAIGNS[n - 1].country === f));
check('Z-Day sits between Island Fortress and Canal Siege', CAMPAIGNS[9].title === 'Island Fortress' && CAMPAIGNS[10].title === 'Z-Day' && CAMPAIGNS[11].title === 'Canal Siege');
check('All 18 Scandinavia missions are playable; #19+ are planned', SCANDINAVIA.every(([n]) => isPlayable(n)) && !isPlayable(19) && CAMPAIGNS[18].status === 'planned');
check('Later campaign names unchanged (#19 Underground, #101 The Last Revival)', CAMPAIGNS[18].title === 'Underground' && CAMPAIGNS[100].title === 'The Last Revival');
check('Campaign 1 is still the hand-written First Response', getCampaign(1).legacy === true && getCampaign(1).Mission.name === 'FirstResponse');
check('Z-Day is flagged special, Airlift alone', CAMPAIGNS[10].special && CAMPAIGNS[17].alone);

console.log('— Alliance rules');
for (let n = 2; n <= 18; n++) {
  const c = getCampaign(n);
  const nations = [...new Set(c.DEF.forces.map((f) => f.country))];
  const want = Object.keys(FORCES[n]);
  check(`#${n} ${c.title}: ${want.join(' + ')}`, want.length === nations.length && want.every((k) => nations.includes(k)) && JSON.stringify([...(c.META.allies || [])].sort()) === JSON.stringify(want.filter((k) => k !== c.country).sort()));
}
check('Norwegian troops in every Scandinavian mission except Iceland', [...Array(16)].map((_, i) => i + 2).every((n) => getCampaign(n).DEF.forces.some((f) => f.country === 'norway')) && !getCampaign(18).DEF.forces.some((f) => f.country === 'norway'));
check('Sweden assists Norway in later Norway missions (#4–6)', [4, 5, 6].every((n) => getCampaign(n).DEF.forces.some((f) => f.country === 'sweden')) && [2, 3].every((n) => !getCampaign(n).DEF.forces.some((f) => f.country === 'sweden')));
check('Norway + Finland assist Sweden (#7–10)', [7, 8, 9, 10].every((n) => ['norway', 'finland'].every((k) => getCampaign(n).DEF.forces.some((f) => f.country === k))));
check('Germany assists Denmark (#11–14)', [11, 12, 13, 14].every((n) => getCampaign(n).DEF.forces.some((f) => f.country === 'germany')));
check('Sweden assists Finland (#15–17)', [15, 16, 17].every((n) => getCampaign(n).DEF.forces.some((f) => f.country === 'sweden')));
check('No tanks in Deep Mine', !getCampaign(9).DEF.forces.some((f) => (f.units || []).some(([t]) => t === 'mbt' || t === 'ifv')));

console.log('— Every mission: setup, forces, live run');
for (let n = 2; n <= 18; n++) {
  const c = getCampaign(n);
  const world = new World({ map: c.createMap(), seed: 5, difficulty: 'normal' });
  const m = new c.Mission(world, {});
  let err = null;
  try { m.setup(); } catch (e) { err = e; }
  if (err) { check(`#${n} setup`, false, err.stack.split('\n').slice(0, 2).join(' ')); continue; }
  const per = {};
  for (const k of Object.keys(FORCES[n])) per[k] = m.personnel(k);
  const ok = Object.entries(FORCES[n]).every(([k, v]) => per[k] === v);
  const units = world.humans.filter((h) => h.controllable);
  const flagsOk = units.every((u) => FORCES[n][u.country] !== undefined);
  check(`#${n} personnel ${JSON.stringify(per)}`, ok && flagsOk);
  check(`#${n} objectives (${m.objectives.length})`, m.objectives.length >= (n === 11 ? 9 : 6));
  const t0 = performance.now();
  try { run(world, m, 45); } catch (e) { err = e; }
  const ms = (performance.now() - t0) / (45 / DT);
  const sane = [...world.humans, ...world.zombies].every((e) => Number.isFinite(e.x) && Number.isFinite(e.z));
  check(`#${n} runs 45 s`, !err && sane && m.status === 'running', err ? err.message : `${ms.toFixed(2)} ms/tick`);
}

console.log('— Z-Day horde');
{
  const plan = hordePlan(1);
  check('Exactly 100,000 infected across the waves', plan.reduce((a, w) => a + w.size, 0) === HORDE_TOTAL && HORDE_TOTAL === 100000);
  check('12 waves growing in size, with pauses', plan.length === 12 && plan.every((w, i) => i === 0 || w.size >= plan[i - 1].size) && plan.every((w) => w.pause > 0));
  check('Never all at once: physical zombies per wave are a small fraction', plan.every((w) => w.physical < w.size / 20));
  const c = getCampaign(11);
  const world = new World({ map: c.createMap(), seed: 11, difficulty: 'normal' });
  const m = new c.Mission(world, {}); m.setup();
  m.beginDefense('manual');
  let peak = 0, prev = 0, mono = true, waves = new Set();
  world.events.on('hordeWave', ({ index }) => waves.add(index));
  const t0 = performance.now();
  for (let i = 0; i < Math.round(240 / DT); i++) {
    world.update(DT); m.update(DT);
    peak = Math.max(peak, world.zombies.length);
    if (m.horde.defeated < prev - 1e-6) mono = false; prev = m.horde.defeated;
    if (m.status !== 'running') break;
  }
  const ms = (performance.now() - t0) / (240 / DT);
  check('Waves arrive from the sea', waves.size >= 1, `waves seen: ${[...waves].map((x) => x + 1).join(',')}`);
  check(`Active infected capped (peak ${peak} ≤ ${m.maxActive})`, peak <= m.maxActive + 5);
  check('Remaining-horde counter only goes down', mono && m.horde.defeated > 0, `${Math.round(m.horde.defeated)} defeated`);
  check('Z-Day stays fast under full waves', ms < 12, `${ms.toFixed(2)} ms/tick`);
  check('Mission still running after 4 minutes', m.status === 'running', m.result?.reason || '');
}

console.log('— Vehicles');
{
  const c = getCampaign(4);
  const world = new World({ map: c.createMap(), seed: 2 });
  const d = Object.values(world.map.deploy)[0];
  const apc = world.spawnHuman('apc', d.x, d.z, { country: 'norway' });
  const inf = [0, 1, 2].map((i) => world.spawnHuman('army_rifleman', d.x + 3 + i, d.z + 3, { country: 'norway' }));
  inf.forEach((u) => world.board(u, apc));
  check('Infantry board a transport', apc.passengers.length === 3 && inf.every((u) => u.inVehicle));
  world.unload(apc);
  check('Transport unloads', apc.passengers.length === 0 && inf.every((u) => !u.inVehicle));
  const hp0 = apc.hp; world.damageHuman(apc, 100, null);
  check('Armour reduces damage', hp0 - apc.hp < 50 && hp0 - apc.hp > 0, `${(hp0 - apc.hp).toFixed(0)} of 100`);
  world.infect(apc);
  check('Vehicles cannot be infected', !apc.infected);
  inf.forEach((u) => world.board(u, apc));
  const humans0 = world.humans.length;
  world.killHuman(apc, 'blast');
  run(world, null, 0.5);
  const crew = world.humans.filter((h) => h.typeId === 'crewman' && h.alive).length;
  check('Destroyed vehicle: explodes, ejects troops, leaves a wreck', !apc.alive && world.barricades.some((b) => b.propId === 'wreck') && inf.every((u) => !u.inVehicle));
  check('Some crew survive as crewmen; the rest are corpses that will rise', crew >= 1 && world.corpses.length + crew >= HUMAN_TYPES.apc.crew, `crew ${crew}, corpses ${world.corpses.length}, humans ${humans0}→${world.humans.length}`);
  const tank = world.spawnHuman('mbt', d.x - 10, d.z, { country: 'norway' });
  check('Tanks are not invincible', tank.maxHp < 5000 && HUMAN_TYPES.mbt.armor < 1);
  check('Vehicle crews count toward force totals', HUMAN_TYPES.mbt.crew === 4 && HUMAN_TYPES.apc.crew === 2);
}

console.log('— Transport & rescue fixes');
{
  const c = getCampaign(5);
  const world = new World({ map: c.createMap(), seed: 3 });
  const B = world.map.bounds;
  // find a water cell next to land for a boat, and a land cell next to it
  let wp = null, lp = null;
  for (let x = B.minX + 20; x < B.minX + B.w - 20 && !wp; x += 4) for (let z = B.minZ + 10; z < B.minZ + B.h - 10 && !wp; z += 2) {
    const q = world.grid.nearestMode(x, z, 'boat', 1, 1); const f = world.grid.nearestFree(x, z + 6, false, 3);
    if (q && f && Math.abs(q.x - x) < 2 && Math.abs(q.z - z) < 2) { wp = q; lp = f; }
  }
  const boat = world.spawnHuman('boat_transport', wp.x, wp.z, { country: 'norway' });
  const sol = world.spawnHuman('army_rifleman', lp.x, lp.z, { country: 'norway' });
  const civ = world.spawnHuman('civilian', lp.x + 0.5, lp.z + 0.5, { country: 'norway', state: 'following' });
  civ.leader = sol; civ.shelter = { x: wp.x + 300, z: wp.z, r: 6 };
  world.board(sol, boat);
  run(world, null, 6);
  check('Following civilians climb into their escort\'s transport', civ.inVehicle && civ.vehicle === boat && civ.state === 'riding', `state ${civ.state}`);
  boat.x += 2; run(world, null, 0.2);
  check('Passengers ride at the vehicle\'s position', sol.x === boat.x && sol.z === boat.z);
  civ.shelter = { x: boat.x, z: boat.z, r: 6 };
  run(world, null, 0.5);
  check('Carried civilians are rescued when the transport reaches their shelter', civ.state === 'rescued' && world.stats.rescued === 1 && !boat.passengers.includes(civ));
  const many = [...Array(120)].map((_, i) => world.spawnHuman('army_rifleman', lp.x + (i % 10), lp.z + Math.floor(i / 10), { country: 'norway' }));
  const slots = world.formationSlots(many, lp.x + 40, lp.z);
  const mx = slots.reduce((a, p) => a + p.x, 0) / slots.length;
  check('Large formations are centred on the ordered point', Math.abs(mx - (lp.x + 40)) < 8, `mean x ${mx.toFixed(1)} vs ${lp.x + 40}`);
}
{
  const c = getCampaign(13);
  const world = new World({ map: c.createMap(), seed: 5, difficulty: 'normal' });
  const m = new c.Mission(world, {}); m.setup();
  const trucks = m.tagged.trucks;
  check('Waiting convoys are protected until their escort begins', trucks.length === 6 && trucks.every((v) => v.invulnerable && v.ignoredByZombies));
}

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
