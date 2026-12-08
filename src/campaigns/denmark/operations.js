// Denmark, Campaigns 11–14: Z-Day → Copenhagen → the Great Belt → Jutland. Germany assists Denmark;
// Norway sends troops to every Scandinavian front.
import { MapBuilder } from '../../mission/MapBuilder.js';
import { OBJ } from '../../mission/Mission.js';

const H = Math.PI / 2;
const fmt = (n) => Math.round(n).toLocaleString('en-US');

// ======================================================================= #11 Z-DAY
// 100,000 infected walk along the sea bed from Sweden. They are never all simulated: each wave is an
// abstract mass; naval guns, minefields and offshore artillery destroy most of it at sea (counted, shown
// as splashes), and a capped number of physical infected come ashore. Every physical kill on the beach
// stands for a share of its wave. Remaining horde = 100,000 − defeated.
export const HORDE_TOTAL = 100000;
const WAVES = 12;
export function hordePlan(waveMul = 1) {
  const weights = Array.from({ length: WAVES }, (_, i) => 1 + i * 0.35);
  const sum = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  return weights.map((wt, i) => {
    const size = i === WAVES - 1 ? HORDE_TOTAL - acc : Math.round((HORDE_TOTAL * wt) / sum);
    acc += size;
    return { index: i, size, physical: Math.round((44 + i * 22) * waveMul), brutes: Math.floor(i / 2), runners: Math.min(0.32, 0.08 + i * 0.022), pause: Math.max(24, 48 - i * 2) };
  });
}

function hordeStart(m) {
  m.horde = { plan: hordePlan(m.waveMul), wave: -1, state: 'pause', t: 12, defeated: 0, atSea: 0, onBeach: 0, done: false, spawnLeft: 0, perKill: 0, waveDefeated: 0, seaT: 0, lastAnnounce: -1 };
  m.maxActive = 380;
  m.spawnRate = 18;
  m.events.on('zombieKilled', ({ zombie }) => {
    const h = m.horde;
    if (!h || !zombie.tag?.startsWith('horde')) return;
    const wv = h.plan[+zombie.tag.slice(5)];
    if (!wv) return;
    const share = wv.beachShare / wv.physical;
    h.onBeach += share; h.defeated += share; wv.defeatedSoFar += share;
  });
}
function hordeUpdate(m, dt) {
  const h = m.horde;
  if (!h || h.done || m.status !== 'running') return;
  const w = m.world;
  if (h.state === 'pause') {
    h.t -= dt;
    if (h.t <= 0) {
      h.wave++;
      const wv = h.plan[h.wave];
      wv.seaShare = Math.round(wv.size * 0.72); wv.beachShare = wv.size - wv.seaShare; wv.defeatedSoFar = 0; wv.seaDone = 0;
      h.state = 'wave'; h.spawnLeft = wv.physical; h.t = 0; h.seaT = 0;
      const dirs = ['sea1', 'sea2', 'sea3', 'sea4', 'sea5', 'sea6'];
      const pick = wv.index < 2 ? dirs.slice(1, 5) : dirs;
      m.queueWave({ n: wv.physical, fixed: true, from: pick, runners: wv.runners, brutes: wv.brutes, tag: 'horde' + wv.index, spread: 14, goal: 'beach' });
      m.radio(wv.index === WAVES - 1 ? 'Gen. Rasmussen' : 'Naval Command', wv.index === 0 ? 'Sonar contacts are surfacing. Wave one — all batteries, fire for effect!' : wv.index === WAVES - 1 ? 'This is the last of them. Everything we have — now!' : `Wave ${wv.index + 1} is coming up the sea bed. ${fmt(wv.size)} contacts.`);
      m.events.emit('hordeWave', { index: wv.index, size: wv.size });
    }
    return;
  }
  const wv = h.plan[h.wave];
  h.t += dt;
  // offshore naval gunfire, artillery and minefields thin the mass out at sea
  const seaDur = 40 + wv.index * 3;
  const seaTarget = Math.min(wv.seaShare, (wv.seaShare * h.t) / seaDur);
  const add = seaTarget - wv.seaDone;
  if (add > 0) { wv.seaDone += add; h.atSea += add; h.defeated += add; w.stats.abstractKills = Math.round(h.atSea); }
  h.seaT -= dt;
  if (h.seaT <= 0 && wv.seaDone < wv.seaShare) {
    h.seaT = 0.35 + w.rng.next() * 0.5;
    const z = (w.rng.next() - 0.5) * 240, x = 70 + w.rng.next() * 80;
    m.events.emit('explosion', { x, z, r: 6, heavy: true, water: true, offmap: true });
  }
  const alive = m.countTag('horde' + wv.index);
  const pendingSpawn = m.spawnQueue.some((q) => q.tag === 'horde' + wv.index);
  if (!pendingSpawn && wv.seaDone >= wv.seaShare - 0.5 && alive <= Math.max(4, Math.round(wv.physical * 0.04))) {
    // the stragglers are finished by mop-up patrols: count the rest of the wave as defeated
    for (const zz of w.zombies) if (zz.tag === 'horde' + wv.index && zz.alive) w.killZombie(zz, null);
    const rest = wv.size - wv.seaDone - wv.defeatedSoFar;
    h.defeated += Math.max(0, rest); h.onBeach += Math.max(0, rest);
    wv.cleared = true;
    if (h.wave >= WAVES - 1) { h.done = true; h.defeated = HORDE_TOTAL; m.radio('Gen. Rasmussen', 'That was the last of them. The coastline is ours. Denmark stands.'); return; }
    h.state = 'pause'; h.t = wv.pause;
    m.radio(['Gen. Rasmussen', 'Oberst Becker', 'Maj. Vik'][wv.index % 3], [`Wave ${wv.index + 1} is broken. Repair the barricades, rearm, bring the wounded back!`, 'Gut gemacht. Engineers forward — fix those positions.', 'Norwegian sector holding. Resupply the bunkers now.'][wv.index % 3]);
    m.events.emit('hordePause', { index: wv.index, t: wv.pause });
  }
}

export const ZDAY = {
  META: {
    number: 11, title: 'Z-Day', location: 'Northern Denmark — Øresund coast', country: 'denmark', allies: ['norway', 'germany'], difficulty: 5, special: true,
    faction: 'Danish Army + Norwegian Army + German Bundeswehr',
    story: 'Gotland\'s radars saw it first: a hundred thousand infected walking along the bottom of the Øresund, from the drowned Swedish coast towards Copenhagen. Denmark, Norway and Germany have one night to turn the north Zealand coast into a fortress. Bunkers, trenches, gun lines, artillery. This is Z-Day.',
    intro: [['Narrator', 'The Øresund. Twenty kilometres of grey water between Sweden and Denmark.'], ['Narrator', 'At 04:10, the sonar operators stopped counting.'], ['Gen. Frederik Rasmussen', 'One hundred thousand. Walking on the sea bed. They will come ashore here.'], ['Oberst Lukas Becker', 'The Bundeswehr has crossed the border with everything we could load. Two hundred and fifty soldiers, Leopards, PzH 2000s.'], ['Maj. Ingrid Vik', 'Norway is here with two hundred. We have been running since Oslo. Tonight we stop.'], ['Gen. Frederik Rasmussen', 'Bunkers, trenches, guns. When they surface, everything fires. Denmark does not fall tonight.']],
    outro: [['Narrator', 'At dawn the sea was quiet.'], ['Gen. Rasmussen', 'One hundred thousand. We counted every one.'], ['Oberst Becker', 'Copenhagen is still full of infected that came over the bridges. We are not done.'], ['Maj. Vik', 'We never are. Load up.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'zday', name: 'Z-Day — North Zealand coast', country: 'denmark', w: 330, h: 270, theme: 'grass', seed: 1111, palette: 'danish' });
    b.coast('e', 40, 5, 0.03, 3);
    // the town behind the lines
    b.city(-163, -130, -95, 130, { block: 30, road: 8, heights: [7, 12], keepOpen: [{ x0: -150, z0: -20, x1: -100, z1: 20 }] });
    b.road(-95, -5, 38, 5, 'Strandvejen', true); b.road(-60, -130, -52, 130, 'Kystvej');
    // defensive structures
    b.structure('command', 'command', -128, 0, { w: 16, d: 12, hp: 9000, name: 'Allied command centre' });
    b.structure('ammo', 'depot_ammo', -72, -60, { w: 10, d: 7, hp: 5000, supply: 14, name: 'Ammunition depot' });
    b.structure('medical', 'medical', -72, 60, { w: 10, d: 8, hp: 5000, heal: 12, name: 'Medical station' });
    for (const [id, z] of [['op1', -115], ['op2', 0], ['op3', 115]]) b.structure(id, 'observation', 30, z, { w: 4, d: 4, hp: 1800, name: 'Observation post', invulnerable: true });
    b.observe(110, 0, 140);
    b.decor('trench', 4, 0, { w: 3, d: 250 }); b.decor('trench', -30, 0, { w: 3, d: 230 });
    for (let z = -120; z <= 120; z += 12) b.prop(Math.abs(z) % 24 === 0 ? 'hedgehog' : 'concrete', 32, z + (z % 24 ? 3 : 0), H);
    for (let z = -114; z <= 114; z += 19) b.prop('sandbags', 8, z, H);
    b.prop('checkpoint', -40, 0, 0);
    b.forest(-90, -130, -10, 130, 0.003, { avoid: [{ x0: -100, z0: -10, x1: 40, z1: 10 }, { x0: -130, z0: -30, x1: -40, z1: 30 }] });
    // areas
    b.areaRect('beach', 0, -130, 48, 130, 'Coastline');
    b.areaRect('sectorN', -12, -130, 48, -45, 'Norwegian sector'); b.areaRect('sectorC', -12, -45, 48, 45, 'Danish sector'); b.areaRect('sectorS', -12, 45, 48, 130, 'German sector');
    b.area('artillery', -112, 0, 24, 'Artillery park');
    b.areaRect('rear', -165, -130, -85, 130, 'Rear area', { kind: 'warn' });
    b.area('bk1', 14, -100, 5, 'Bunker N'); b.area('bk2', 14, 0, 5, 'Bunker C'); b.area('bk3', 14, 100, 5, 'Bunker S');
    for (const [id, z] of [['sea1', -120], ['sea2', -70], ['sea3', -20], ['sea4', 25], ['sea5', 75], ['sea6', 120]]) b.spawn(id, 150, z);
    b.deploy('norway', -70, -88, H); b.deploy('denmark', -78, -2, H); b.deploy('germany', -70, 88, H);
    return b.done({ fieldMaxDist: 360, zombiesSwim: true });
  },
  DEF: {
    kits: 14, maxActive: 380,
    prep: { time: 420, radio: ['Naval Command', 'They are in the shallows. All units — Z-Day has begun!'] },
    fallback: 'command',
    forces: [
      { country: 'denmark', total: 300, units: [['mbt', 2], ['ifv', 3], ['apc', 3], ['artillery', 2, { at: [-110, -12], dz: 12 }], ['mortar_team', 2], ['hmg_nest', 4, { at: [[18, -30], [18, 30], [18, -12], [18, 12]] }], ['bunker', 2, { at: [[12, -22], [12, 22]], garrison: 6 }], ['engineer_vehicle', 1], ['supply_truck', 1], ['medevac', 1], ['heli_attack', 1]] },
      { country: 'norway', total: 200, units: [['mbt', 1], ['ifv', 2], ['apc', 2], ['artillery', 1, { at: [-118, -30] }], ['mortar_team', 2], ['hmg_nest', 2, { at: [[18, -80], [18, -120]] }], ['bunker', 1, { at: [12, -100], garrison: 6 }], ['heli_transport', 1], ['supply_truck', 1]] },
      { country: 'germany', total: 250, units: [['mbt', 3], ['ifv', 2], ['apc', 2], ['artillery', 2, { at: [-110, 24], dz: 12 }], ['mortar_team', 2], ['hmg_nest', 2, { at: [[18, 80], [18, 120]] }], ['bunker', 2, { at: [[12, 100], [12, 60]], garrison: 6 }], ['engineer_vehicle', 1], ['heli_attack', 1], ['medevac', 1]] },
    ],
    radio: [['Gen. Rasmussen', 'Seven minutes until they surface. Engineers to the bunkers. Every nation to its sector. Barricades on the beach!'], ['Oberst Becker', 'German sector south, artillery to the park behind the town.'], ['Maj. Vik', 'Norway has the north. We will not move.']],
    objectives: [
      { id: 'bunkers', type: 'collect', stage: 0, points: ['bk1', 'bk2', 'bk3'], time: 14, needs: 'engineer', vehicles: ['engineer_vehicle'], fatal: false, text: 'Prepare the coastal bunkers (engineers)', pointDone: ['Gen. Rasmussen', 'Bunker reinforced ({n}/{t}).'] },
      { id: 'deploy', type: 'position', stage: 0, fatal: false, reqs: [{ area: 'sectorN', n: 60, country: 'norway' }, { area: 'sectorC', n: 80, country: 'denmark' }, { area: 'sectorS', n: 70, country: 'germany' }], text: 'Deploy Danish, Norwegian and German troops to their sectors' },
      { id: 'lines', type: 'build', stage: 0, area: 'beach', n: 8, fatal: false, text: 'Establish the coastal defensive lines (8 barricades on the beach)' },
      { id: 'support', type: 'position', stage: 0, fatal: false, reqs: [{ area: 'artillery', n: 5, kind: 'artillery' }, { area: 'beach', n: 150, kind: 'infantry' }], text: 'Position infantry, machine-gun teams and artillery' },
      { id: 'depots', type: 'protect', stage: 0, until: 2, targets: ['ammo', 'medical'], allowLoss: 1, text: 'Protect the ammunition and medical depots', failText: 'Both supply depots were destroyed.' },
      { id: 'wave1', type: 'custom', stage: 1, text: 'Survive the first wave' },
      { id: 'breach', type: 'noBreach', stage: 1, until: 2, area: 'rear', max: 60, text: 'Prevent a breakthrough at the bunkers', failText: 'The horde broke through to the rear area.' },
      { id: 'command', type: 'protect', stage: 1, until: 2, targets: ['command'], text: 'Protect the allied command centre', failText: 'The allied command centre has fallen.' },
      { id: 'final', type: 'custom', stage: 2, text: 'Survive the final waves and secure the coastline' },
    ],
    hooks: {
      stage(m, s) { if (s === 1) hordeStart(m); },
      update(m, dt) { hordeUpdate(m, dt); },
      objective: {
        wave1(m, o) { const h = m.horde; if (!h) return; m.progress(o.id, h.wave < 0 ? 'surfacing…' : `${fmt(Math.max(0, h.plan[0].size - h.plan[0].seaDone - h.plan[0].defeatedSoFar))} left`); if (h.plan[0].cleared) m.complete(o); },
        final(m, o) { const h = m.horde; if (!h) return; m.progress(o.id, `wave ${Math.max(1, h.wave + 1)}/${WAVES}`); if (h.done) m.complete(o); },
      },
      status(m) {
        const h = m.horde;
        if (m.phase === 'prep') return null;
        if (!h) return null;
        const rem = Math.max(0, HORDE_TOTAL - h.defeated);
        const wave = h.state === 'pause' ? `NEXT WAVE IN ${Math.ceil(h.t)}s` : `WAVE ${h.wave + 1}/${WAVES}`;
        return `Z-DAY · ${wave} · HORDE REMAINING ${fmt(rem)} / ${fmt(HORDE_TOTAL)} · defeated at sea ${fmt(h.atSea)} · on the beaches ${fmt(h.onBeach)} · ashore ${m.world.zombies.length}`;
      },
    },
    victoryText: 'Z-Day: one hundred thousand infected stopped on the Danish coast.',
  },
};

// ======================================================================= #12 CANAL SIEGE
export const COPENHAGEN = {
  META: {
    number: 12, title: 'Canal Siege', location: 'Copenhagen, Denmark', country: 'denmark', allies: ['germany', 'norway'], difficulty: 4,
    faction: 'Danish Army + German Bundeswehr + Norwegian Army',
    story: 'The coast held, but Copenhagen was already infected by refugees who came over the bridges before Z-Day. Its canals divide the city into islands. Denmark and Germany, with a Norwegian company, hold the crossings long enough to evacuate the old town and then withdraw behind the water.',
    intro: [['Narrator', 'Copenhagen. Nyhavn, Christianshavn, the canals. Every bridge a gate.'], ['Kaptajn Freja Madsen', 'Block the streets, hold the crossings, get the people out. Then we go west and pull the bridges up behind us.'], ['Hauptmann Jonas Schneider', 'Our Leopard is at the north crossing. Tell us when to fire.']],
    outro: [['Kaptajn Madsen', 'All friendly units across. The canal is our moat now.'], ['Radio', 'Order from Danish command: all forces west over the Great Belt. Zealand cannot be held.'], ['Hauptmann Schneider', 'The bridge is damaged. Our engineers will need cover.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'copenhagen', name: 'Copenhagen — the canals', country: 'denmark', w: 240, h: 240, theme: 'urban', seed: 1212, palette: 'danish' });
    b.waterRect(-6, -120, 6, 120); b.waterRect(96, -120, 120, 120);
    for (const [z, n] of [[-60, 'Knippelsbro'], [0, 'Børsbroen'], [60, 'Langebro']]) b.bridge(-8, z - 5, 8, z + 5, 'x', n);
    b.city(-118, -118, -10, 118, { block: 32, road: 8, heights: [10, 17] });
    b.city(10, -118, 94, 118, { block: 30, road: 8, heights: [10, 17], keepOpen: [{ x0: 20, z0: -22, x1: 64, z1: 22 }], shops: ['BAGERI', 'APOTEK', 'KAFFE', 'SMØRREBRØD'] });
    b.road(-118, -65, 94, -55); b.road(-118, -5, 94, 5, 'Strøget', true); b.road(-118, 55, 94, 65);
    b.building(30, -50, 52, -36, { name: 'AMALIENBORG', h: 14, color: '#d9c99a', roof: 'flat', style: 'classic' });
    b.area('b1', 0, -60, 8, 'Knippelsbro'); b.area('b2', 0, 0, 8, 'Børsbroen'); b.area('b3', 0, 60, 8, 'Langebro');
    b.areaRect('east', 10, -118, 94, 118, 'Old town streets');
    b.areaRect('evac', 20, -20, 64, 20, 'Central evacuation zone', { kind: 'safe' });
    b.area('pN', 42, -36, 10, 'North perimeter'); b.area('pS', 42, 36, 10, 'South perimeter'); b.area('pE', 74, 0, 10, 'East perimeter');
    b.areaRect('west', -118, -80, -12, 80, 'West of the canal', { kind: 'safe' });
    b.civ('city', [[20, -80], [40, -100], [70, -70], [86, -40], [80, 40], [60, 90], [30, 100], [18, 70], [86, 90], [50, -90], [26, -30], [70, 30]]);
    for (const [id, x, z] of [['n1', 30, -118], ['n2', 80, -118], ['s1', 30, 118], ['s2', 80, 118], ['e', 92, 0]]) b.spawn(id, x, z);
    b.deploy('denmark', 42, 0, -H); b.deploy('germany', 30, -10, -H); b.deploy('norway', 30, 12, -H);
    return b.done();
  },
  DEF: {
    kits: 10,
    forces: [
      { country: 'denmark', total: 120, units: [['ifv', 1], ['apc', 2], ['armored_car', 1], ['boat_patrol', 1, { at: [0, -100] }], ['mortar_team', 1]] },
      { country: 'germany', total: 80, units: [['mbt', 1], ['ifv', 1], ['apc', 1]] },
      { country: 'norway', total: 30, units: [['apc', 1]] },
    ],
    civilians: [{ tag: 'city', to: 'evac', count: 14 }],
    ambient: [{ n: 60, rect: [10, -118, 94, 118], runners: 0.12, clearance: 25 }, { n: 15, rect: [-118, -118, -10, 118], clearance: 0 }],
    radio: [['Kaptajn Madsen', 'Crossings, streets, civilians — in that order, but all at once.']],
    objectives: [
      { id: 'crossings', type: 'position', stage: 0, reqs: [{ area: 'b1', n: 4 }, { area: 'b2', n: 4 }, { area: 'b3', n: 4 }], text: 'Secure the canal crossings' },
      { id: 'streets', type: 'build', stage: 0, area: 'east', n: 6, text: 'Block the streets (6 barricades)' },
      { id: 'civilians', type: 'rescue', stage: 0, tag: 'city', frac: 0.5, text: 'Rescue civilians (bring them to the evacuation zone)' },
      { id: 'positions', type: 'position', stage: 1, reqs: [{ area: 'pN', n: 8 }, { area: 'pS', n: 8 }, { area: 'pE', n: 8 }], text: 'Establish defensive positions around the evacuation zone' },
      { id: 'defend', type: 'defend', stage: 1, waves: [{ at: 10, n: 70, from: ['n1', 'n2'], runners: 0.15, brutes: 2, goal: 'evac' }, { at: 80, n: 90, from: ['s1', 's2', 'e'], runners: 0.18, brutes: 3, goal: 'evac' }, { at: 150, n: 120, from: ['n1', 'n2', 's1', 's2', 'e'], runners: 0.2, brutes: 4, goal: 'evac' }], text: 'Defend the central evacuation zone' },
      { id: 'withdraw', type: 'evacuate', stage: 2, area: 'west', frac: 0.7, spawnOnStart: [{ n: 60, from: ['n1', 'n2', 's1', 's2', 'e'], runners: 0.25, brutes: 2 }], text: 'Withdraw across the canal', done: ['Kaptajn Madsen', 'Everyone is across!'] },
    ],
    victoryText: 'Copenhagen\'s old town was evacuated and the allies withdrew behind the canal.',
  },
};

// ======================================================================= #13 THE GREAT BELT
export const GREATBELT = {
  META: {
    number: 13, title: 'The Great Belt', location: 'Great Belt Bridge, Funen', country: 'denmark', allies: ['germany', 'norway'], difficulty: 4,
    faction: 'Danish Army + German Bundeswehr + Norwegian Army',
    story: 'Everything left on Zealand must cross the Great Belt Bridge to Funen — but two spans were damaged in the panic. Danish and German engineers must repair them under fire while the armour holds the approaches, then every transport and every soldier crosses before the horde catches up.',
    intro: [['Narrator', 'Storebælt. Eighteen kilometres of bridge. Two holes in it.'], ['Major Emil Kristensen', 'Engineers to the gaps. Armour on the approach. Nobody crosses until the spans are down.'], ['Oberstleutnant Hannah Weber', 'Kodiak and Wisent are ready. Give us twenty minutes of quiet.']],
    outro: [['Major Kristensen', 'Last vehicle is on Funen. Zealand is gone.'], ['Oberstleutnant Weber', 'Jutland next. If Aarhus falls, the road south to Germany closes.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'greatbelt', name: 'The Great Belt Bridge', country: 'denmark', w: 330, h: 200, theme: 'grass', seed: 1313, palette: 'danish' });
    b.waterFn((x, z) => x > -95 + 6 * Math.sin(z * 0.05) && x < 95 + 6 * Math.sin(z * 0.04 + 1));
    b.bridge(-110, -8, 110, 8, 'x', 'Storebæltsbroen');
    b.road(110, -8, 165, 8, 'E20', true); b.road(-165, -8, -110, 8, 'E20', true);
    b.prop('gap', -30, 0, 0, 'gap1', { w: 10, d: 15.5, invulnerable: true, gap: true });
    b.prop('gap', 40, 0, 0, 'gap2', { w: 10, d: 15.5, invulnerable: true, gap: true });
    b.village(140, -60, 22, 8); b.village(140, 60, 22, 8); b.village(-140, -50, 18, 5);
    b.structure('toll', 'toll', 125, -20, { w: 12, d: 6, hp: 3000, name: 'Toll station', invulnerable: true });
    b.forest(110, -98, 165, 98, 0.004, { avoid: [{ x0: 110, z0: -15, x1: 165, z1: 15 }] });
    b.forest(-165, -98, -110, 98, 0.004, { avoid: [{ x0: -165, z0: -15, x1: -110, z1: 15 }] });
    b.area('bridge_e', 100, 0, 10, 'Bridge — east end'); b.areaRect('approach', 108, -50, 165, 50, 'East approach');
    b.area('gap1', -30, 11, 6, 'Damaged span 1'); b.area('gap2', 40, 11, 6, 'Damaged span 2');
    b.areaRect('bridge', -110, -9, 100, 9, 'Bridge deck', { kind: 'warn' });
    b.areaRect('west_end', -165, -40, -112, 40, 'Funen', { kind: 'safe' });
    b.route('trucks', [[150, 0], [110, 0], [40, 0], [-30, 0], [-110, 0], [-150, 0]]);
    for (const [id, x, z] of [['e1', 162, -90], ['e2', 162, 90], ['e3', 162, 0], ['ne', 120, -98], ['se', 120, 98]]) b.spawn(id, x, z);
    b.deploy('denmark', 135, -28, -H); b.deploy('germany', 135, 28, -H); b.deploy('norway', 150, 0, -H);
    return b.done({ fieldMaxDist: 360 });
  },
  DEF: {
    kits: 8,
    forces: [
      { country: 'denmark', total: 150, units: [['mbt', 1], ['ifv', 2], ['apc', 2], ['engineer_vehicle', 2], ['truck', 2], ['artillery', 1]] },
      { country: 'germany', total: 100, units: [['mbt', 2], ['ifv', 1], ['engineer_vehicle', 1], ['apc', 1]] },
      { country: 'norway', total: 40, units: [['ifv', 1]] },
    ],
    convoys: [{ tag: 'trucks', route: 'trucks', country: 'denmark', vehicles: [['truck', 6]], name: 'Refugee transport', spacing: 13, stagger: 4, speed: 0.75 }],
    ambient: [{ n: 50, rect: [108, -98, 165, 98], runners: 0.12, clearance: 20 }],
    radio: [['Major Kristensen', 'Take the bridgehead and clear the approach. Then the engineers go out.']],
    objectives: [
      { id: 'secure', type: 'reach', stage: 0, area: 'bridge_e', n: 12, text: 'Secure the Great Belt Bridge' },
      { id: 'approach', type: 'clear', stage: 0, area: 'approach', max: 4, garrison: { n: 40, runners: 0.15, brutes: 0.04 }, text: 'Clear the bridge approaches' },
      { id: 'repair', type: 'collect', stage: 1, points: ['gap1', 'gap2'], time: 32, needs: 'engineer', vehicles: ['engineer_vehicle'], text: 'Protect the engineering teams while they repair the damaged spans', pointDone: ['Oberstleutnant Weber', 'Span repaired ({n}/{t}).'], ambush: [{ n: 60, from: ['e1', 'e2', 'e3'], runners: 0.2, brutes: 2, goal: 'bridge_e' }] },
      { id: 'deck', type: 'noBreach', stage: 1, until: 2, area: 'bridge', max: 30, text: 'Prevent the bridge defenses from being overwhelmed', failText: 'The horde swarmed the bridge.' },
      { id: 'escort', type: 'escort', stage: 2, convoy: 'trucks', need: 4, text: 'Escort the transports across the bridge', done: ['Major Kristensen', 'Transports are on Funen.'] },
      { id: 'cross', type: 'evacuate', stage: 2, area: 'west_end', frac: 0.7, text: 'Hold until all friendly forces have crossed to Funen', spawnOnStart: [{ n: 80, from: ['e1', 'e2', 'e3', 'ne', 'se'], runners: 0.2, brutes: 3, goal: 'bridge_e' }] },
    ],
    hooks: {
      update(m) {
        const o = m.obj('repair');
        if (!o?.rt?.prog) return;
        o.rt.prog.forEach((p, i) => { if (p >= 1) { const b = m.world.barricades.find((q) => q.tag === `gap${i + 1}` && q.alive); if (b) { m.world.removeBarricade(b); m.events.emit('spanRepaired', { index: i }); } } });
      },
    },
    victoryText: 'The Great Belt Bridge was repaired and every transport crossed to Funen.',
  },
};

// ======================================================================= #14 JUTLAND RETREAT
export const JUTLAND = {
  META: {
    number: 14, title: 'Jutland Retreat', location: 'Aarhus, Denmark', country: 'denmark', allies: ['germany', 'norway'], difficulty: 4,
    faction: 'Danish Army + German Bundeswehr + Norwegian Army',
    story: 'Aarhus is the last big Danish city still standing. It cannot be held for long. Denmark and Germany defend the centre while civilians stream west, burn the supplies they cannot carry, and then retreat north in good order towards the ferries — and the war that waits across the Baltic in Finland.',
    intro: [['Narrator', 'Aarhus. The streets are full of carts, cars, and people walking west.'], ['Oberst Clara Poulsen', 'We buy time with the city centre. Then we leave it with nothing the infected can use.'], ['Hauptmann Felix Wagner', 'German artillery is laid on the main roads. We will cover your retreat.']],
    outro: [['Oberst Poulsen', 'The column is moving north. Denmark will not fall in a day.'], ['Radio', 'Helsinki calling all Nordic forces. The capital is under siege. The government is still inside.'], ['Maj. Vik', 'Finland came for us in Stockholm. We go for them.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'aarhus', name: 'Aarhus — city centre', country: 'denmark', w: 240, h: 240, theme: 'urban', seed: 1414, palette: 'danish' });
    b.coast('e', 100, 3, 0.04, 1);
    b.city(-118, -118, 96, 118, { block: 34, road: 9, heights: [9, 16], keepOpen: [{ x0: -20, z0: -20, x1: 20, z1: 20 }, { x0: 40, z0: -90, x1: 90, z1: -50 }], shops: ['BAGERI', 'APOTEK', 'KIOSK'] });
    b.building(-14, -40, 14, -26, { name: 'AARHUS RÅDHUS', h: 18, color: '#9aa0a5', roof: 'flat', style: 'modern' });
    b.structure('stack1', 'supply_stack', 52, -72, { w: 5, d: 5, hp: 1400, invulnerable: true, ignoreZ: true, name: 'Abandoned supplies' });
    b.structure('stack2', 'supply_stack', 66, -60, { w: 5, d: 5, hp: 1400, invulnerable: true, ignoreZ: true, name: 'Abandoned supplies' });
    b.structure('stack3', 'supply_stack', 78, -78, { w: 5, d: 5, hp: 1400, invulnerable: true, ignoreZ: true, name: 'Abandoned supplies' });
    b.structure('depot', 'depot_ammo', 62, -84, { w: 8, d: 6, hp: 3000, supply: 12, name: 'Supply depot' });
    b.areaRect('centre', -20, -20, 20, 20, 'City centre');
    b.area('depotA', 64, -70, 14, 'Supply depot');
    b.area('west', -112, 0, 14, 'West exit', { kind: 'safe' });
    b.area('north', 0, -112, 14, 'North road', { kind: 'safe' });
    b.route('wounded', [[0, 8], [-40, 6], [-80, 4], [-112, 0]]);
    b.civ('civ', [[-60, -60], [-40, 40], [40, 40], [60, 80], [-80, 80], [30, -40], [-30, -80], [80, 20], [-90, -20], [10, 90]]);
    for (const [id, x, z] of [['s1', -60, 118], ['s2', 60, 118], ['e1', 98, 60], ['e2', 98, -20], ['sw', -118, 100]]) b.spawn(id, x, z);
    b.deploy('denmark', 0, 0, Math.PI); b.deploy('germany', -12, 10, Math.PI); b.deploy('norway', 12, 10, Math.PI);
    return b.done();
  },
  DEF: {
    kits: 8,
    forces: [
      { country: 'denmark', total: 100, units: [['mbt', 1], ['apc', 2], ['supply_truck', 1], ['medevac', 1], ['truck', 2]] },
      { country: 'germany', total: 70, units: [['ifv', 1], ['apc', 1], ['artillery', 1]] },
      { country: 'norway', total: 30, units: [['armored_car', 1]] },
    ],
    convoys: [{ tag: 'wounded', route: 'wounded', country: 'denmark', vehicles: [['truck', 2], ['bus', 2]], name: 'Rearguard column', spacing: 13, stagger: 4, speed: 0.7 }],
    civilians: [{ tag: 'civ', to: 'west' }],
    ambient: [{ n: 45, rect: [-118, -118, 96, 118], runners: 0.12, clearance: 35 }],
    radio: [['Oberst Poulsen', 'Hold the centre. Somebody get to the supply depot before the infected do.']],
    objectives: [
      { id: 'centre', type: 'defend', stage: 0, waves: [{ at: 20, n: 60, from: ['s1', 's2'], runners: 0.15, goal: 'centre' }, { at: 90, n: 80, from: ['e1', 'e2', 'sw'], runners: 0.18, brutes: 2, goal: 'centre' }], text: 'Defend the city centre' },
      { id: 'depot', type: 'reach', stage: 0, area: 'depotA', n: 6, text: 'Secure the supply depot' },
      { id: 'civ', type: 'rescue', stage: 1, tag: 'civ', frac: 0.6, text: 'Evacuate civilians to the west' },
      { id: 'rearguard', type: 'escort', stage: 1, convoy: 'wounded', need: 3, text: 'Protect the retreating Danish and German units', done: ['Hauptmann Wagner', 'Rearguard column is clear.'] },
      { id: 'burn', type: 'destroy', stage: 2, targets: ['stack1', 'stack2', 'stack3'], charge: 5, text: 'Destroy the abandoned supplies', done: ['Oberst Poulsen', 'Nothing left for them.'] },
      { id: 'north', type: 'evacuate', stage: 3, area: 'north', frac: 0.7, spawnOnStart: [{ n: 90, from: ['s1', 's2', 'e1', 'e2', 'sw'], runners: 0.25, brutes: 3, goal: 'centre' }], text: 'Conduct an organised retreat north', done: ['Oberst Poulsen', 'Column is moving. Well done, all of you.'] },
    ],
    victoryText: 'Aarhus was evacuated and the allied column retreated north in good order.',
  },
};

export const DENMARK_OPS = [ZDAY, COPENHAGEN, GREATBELT, JUTLAND];
void OBJ;
