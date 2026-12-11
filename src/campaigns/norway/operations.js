// Norway, Campaigns 2–6: Blackfrost → Bergen → Trondheim → Sognefjord → Svalbard.
// Each mission: META (selection screen + briefing + cutscene script), createMap(), DEF (Operation).
import { MapBuilder } from '../../mission/MapBuilder.js';

const H = Math.PI / 2;
const fence = (b, x0, z0, x1, z1, gaps = []) => {
  // thin fence lines with gate gaps [{side, at, w}]
  const seg = (ax0, az0, ax1, az1) => b.map.lateObstacles.push({ x0: ax0, z0: az0, x1: ax1, z1: az1 });
  const side = (s, a0, a1, fixed, horiz) => {
    const gs = gaps.filter((g) => g.side === s).sort((p, q) => p.at - q.at);
    let cur = a0;
    for (const g of gs) { if (g.at - g.w / 2 > cur) (horiz ? seg(cur, fixed - 0.3, g.at - g.w / 2, fixed + 0.3) : seg(fixed - 0.3, cur, fixed + 0.3, g.at - g.w / 2)); cur = g.at + g.w / 2; }
    if (cur < a1) (horiz ? seg(cur, fixed - 0.3, a1, fixed + 0.3) : seg(fixed - 0.3, cur, fixed + 0.3, a1));
  };
  side('n', x0, x1, z0, true); side('s', x0, x1, z1, true); side('w', z0, z1, x0, false); side('e', z0, z1, x1, false);
  b.map.decor.push({ type: 'fence', x0, z0, x1, z1, gaps });
};

// ======================================================================= #2 BLACKFROST
export const BLACKFROST = {
  META: {
    number: 2, title: 'Blackfrost', location: 'Finnmark, Norway', country: 'norway', allies: [], difficulty: 2,
    faction: 'Norwegian Army — Finnmark Land Command',
    story: 'Oslo bought the country one night. Intelligence traced the outbreak to Blackfrost, a remote research station on the Finnmark plateau where Dr. Erik Solberg worked before he came south. A small Norwegian task force with armoured transports drives through the polar night to find out what was made there — and to destroy it.',
    intro: [['Narrator', 'Finnmark. Seventy kilometres from the nearest town. The station went silent three days before Oslo.'], ['Maj. Ingrid Vik', 'Blackfrost is where it started. We go in, we find the scientists, we take their research, and we burn the rest.'], ['Lt. Henrik Lie', 'Armour is light, sir. Two Sisu carriers and the Bv206s. Eighty of us.'], ['Maj. Ingrid Vik', 'Then nobody gets left behind. Move out.']],
    outro: [['Lt. Henrik Lie', 'Containment is burning. We have the hard drives and the survivors.'], ['Dr. Aino Laine', 'Solberg was not the first. The samples were shipped south months ago — to Bergen.'], ['Maj. Ingrid Vik', 'Then Bergen is next. Get everyone on the trucks.']],
    forcesNote: 'Small team, armoured transport, no tanks.',
  },
  createMap() {
    const b = new MapBuilder({ id: 'blackfrost', name: 'Blackfrost Research Station', country: 'norway', w: 220, h: 220, theme: 'arctic', seed: 202, night: true, palette: 'industrial' });
    b.path([[0, 110], [0, 60], [0, 25]], 8, 'Station road');
    b.path([[0, 60], [45, 85]], 6);
    fence(b, -45, -60, 45, 25, [{ side: 's', at: 0, w: 12 }, { side: 'n', at: 0, w: 10 }]);
    b.building(-32, -46, -12, -30, { name: 'LAB A', h: 7, color: '#9aa0a5', roof: 'flat', style: 'modern' });
    b.building(12, -46, 32, -30, { name: 'LAB B', h: 7, color: '#9aa0a5', roof: 'flat', style: 'modern' });
    b.building(-10, -18, 10, -6, { name: 'ADMIN', h: 8, color: '#b8bec3', roof: 'flat', style: 'modern' });
    b.building(-40, 0, -26, 14, { h: 5, color: '#7d858c', roof: 'flat', style: 'modern' });
    b.building(26, 0, 40, 14, { h: 5, color: '#7d858c', roof: 'flat', style: 'modern' });
    b.structure('containment', 'containment', 0, -47, { w: 14, d: 10, hp: 3800, name: 'Containment block', ignoreZ: true, invulnerable: true });
    b.structure('pylon', 'radio', 36, -52, { w: 3, d: 3, hp: 900, invulnerable: true, ignoreZ: true, name: 'Radio mast' });
    b.forest(-110, -110, 110, 110, 0.006, { kind: 'pine', avoid: [{ x0: -55, z0: -70, x1: 55, z1: 35 }, { x0: -12, z0: 25, x1: 12, z1: 110 }, { x0: 20, z0: 60, x1: 70, z1: 105 }] });
    b.rocks(-110, -110, 110, 110, 40, { avoid: [{ x0: -55, z0: -70, x1: 55, z1: 110 }] });
    b.area('gate', 0, 30, 10, 'Main gate');
    b.areaRect('compound', -45, -60, 45, 25, 'Blackfrost compound');
    b.area('docA', -22, -26.5, 3.5, 'Lab A records');
    b.area('docB', 22, -26.5, 3.5, 'Lab B records');
    b.area('docC', 0, -4, 3.5, 'Admin servers');
    b.area('camp', 0, 92, 14, 'Forward camp', { kind: 'safe' });
    b.area('lz', 45, 85, 14, 'Extraction', { kind: 'safe' });
    b.civ('sci', [[-36, -40], [-20, -50], [28, -26], [36, -42], [-14, -2], [14, -12], [-34, 18], [32, 18]]);
    for (const [id, x, z] of [['n', 0, -105], ['ne', 95, -95], ['nw', -95, -95], ['e', 105, -10], ['w', -105, -10], ['se', 105, 60]]) b.spawn(id, x, z);
    b.deploy('norway', 0, 92, Math.PI);
    b.label('BLACKFROST', 0, -66);
    return b.done({ fieldMaxDist: 260 });
  },
  DEF: {
    kits: 3,
    forces: [{ country: 'norway', total: 80, units: [['apc', 2], ['bv206', 2], ['armored_car', 1], ['medevac', 1]] }],
    civilians: [{ tag: 'sci', type: 'scientist', to: 'camp', name: 'Scientist' }],
    ambient: [{ n: 26, rect: [-110, -110, 110, 60], runners: 0.15, clearance: 50 }],
    radio: [['Maj. Vik', 'Task force, this is Vik. The gate is two kilometres north. Keep the carriers together.'], ['Lt. Lie', 'Thermal shows movement inside the fence. A lot of it.']],
    objectives: [
      { id: 'reach', type: 'reach', stage: 0, area: 'gate', n: 10, text: 'Reach the Blackfrost research facility', done: ['Lt. Lie', 'At the gate. Fence is intact — they are all inside.'] },
      { id: 'perimeter', type: 'clear', stage: 1, area: 'compound', max: 4, garrison: { n: 46, runners: 0.18, brutes: 0.05 }, text: 'Secure the facility perimeter', done: ['Maj. Vik', 'Perimeter secure. Search the labs.'] },
      { id: 'scientists', type: 'rescue', stage: 2, tag: 'sci', frac: 0.5, text: 'Search the labs for surviving scientists (escort them to the forward camp)', done: ['Dr. Aino Laine', 'Thank God. We barricaded ourselves in for nine days.'] },
      { id: 'docs', type: 'collect', stage: 2, points: ['docA', 'docB', 'docC'], time: 9, text: 'Recover documents and research data', pointDone: ['Lt. Lie', 'Research data recovered ({n}/{t}).'], ambush: { n: 26, from: ['n', 'nw'], runners: 0.3 }, ambushRadio: ['Lt. Lie', 'Contact north! They heard the generators!'] },
      { id: 'containment', type: 'destroy', stage: 3, targets: ['containment'], charge: 7, text: 'Destroy the containment area (engineers plant charges, or use heavy weapons)', done: ['Maj. Vik', 'Containment is gone. Nothing comes out of there again.'] },
      { id: 'evac', type: 'evacuate', stage: 4, area: 'lz', frac: 0.7, spawnOnStart: [{ n: 70, from: ['n', 'ne', 'nw'], runners: 0.2, brutes: 3, goal: 'compound' }, { n: 45, from: ['e', 'w'], runners: 0.2, goal: 'lz' }], text: 'Evacuate before the facility is overrun', done: ['Maj. Vik', 'Everyone aboard. Blackfrost is finished.'] },
    ],
    stages: { 4: { radio: [['Lt. Lie', 'The explosion woke the whole plateau — they are coming from every direction!'], ['Maj. Vik', 'All units to the extraction point. Now!']] } },
    victoryText: 'Blackfrost destroyed, research recovered, survivors extracted.',
  },
};

// ======================================================================= #3 HARBOUR EVACUATION
export const BERGEN = {
  META: {
    number: 3, title: 'Harbour Evacuation', location: 'Bergen, Norway', country: 'norway', allies: [], difficulty: 2,
    faction: 'Norwegian Army — Brigade Nord detachment',
    story: 'The Blackfrost samples reached Bergen by ship. Now the city is burning and thousands wait on the docks of Vågen for the last two evacuation ships. One hundred Norwegian soldiers must open the harbour, clear the warehouses and keep the ships afloat while the civilians board.',
    intro: [['Narrator', 'Bergen. The rain has not stopped in four days. Neither have they.'], ['Capt. Sigrid Berg', 'Two ships: Nordlys and Kong Harald. They sail with whoever is aboard at dawn.'], ['Sgt. Even Dahl', 'The harbour entrance is overrun, and the warehouses are full of them.'], ['Capt. Sigrid Berg', 'Then we empty the warehouses.']],
    outro: [['Capt. Sigrid Berg', 'Nordlys is clear of the breakwater. We are the last ones aboard.'], ['Radio', 'Bergen command to all units: Trondheim is holding a line at the Nidelva. Swedish units are crossing the border to help.'], ['Sgt. Even Dahl', 'Then that is where we go.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'bergen', name: 'Bergen — Vågen harbour', country: 'norway', w: 240, h: 240, theme: 'urban', seed: 303, palette: 'harbour' });
    b.coast('n', -50, 3, 0.04, 2);
    b.pier(-52, -96, -44, -50); b.pier(24, -96, 32, -50); b.pier(-10, -70, 6, -50);
    b.structure('ship1', 'ship', -58.5, -74, { w: 12, d: 34, hp: 6500, name: 'MS Nordlys', label: 'MS Nordlys' });
    b.structure('ship2', 'ship', 38.5, -74, { w: 12, d: 34, hp: 6500, name: 'MS Kong Harald', label: 'MS Kong Harald' });
    b.road(-120, -28, 120, -18, 'Bryggen', true);
    for (const [x0, x1, n] of [[-100, -70, 'WAREHOUSE 1'], [-34, -6, 'WAREHOUSE 2'], [55, 85, 'WAREHOUSE 3']]) b.building(x0, -46, x1, -32, { name: n, h: 9, color: '#8a3b2e', roof: 'pitched', style: 'old' });
    b.city(-120, -14, 120, 120, { block: 40, road: 10, heights: [9, 16], shops: ['KAFÉ', 'FISK', 'APOTEK', 'BAKERI'], keepOpen: [{ x0: 60, z0: 70, x1: 120, z1: 120 }] });
    b.area('entrance', 100, -23, 16, 'Harbour entrance');
    b.area('whA', -85, -28, 11, 'Warehouse 1'); b.area('whB', -20, -28, 11, 'Warehouse 2'); b.area('whC', 70, -28, 11, 'Warehouse 3');
    b.areaRect('board1', -56, -98, -40, -46, 'Boarding — Nordlys', { kind: 'safe' });
    b.areaRect('board2', 20, -98, 36, -46, 'Boarding — Kong Harald', { kind: 'safe' });
    b.civ('dock', [[-110, -24], [-62, -22], [-40, -36], [-4, -24], [12, -36], [44, -24], [90, -36], [110, -14], [-90, -14], [30, -14], [0, -40], [-60, -38]]);
    for (const [id, x, z] of [['s1', -100, 115], ['s2', 0, 115], ['s3', 100, 115], ['w', -115, -5], ['w2', -115, 60], ['e', 115, 40]]) b.spawn(id, x, z);
    b.deploy('norway', 92, 95, -2.4);
    for (const [x, z, r] of [[-80, -22, 0.2], [-15, -24, 1.4], [20, -22, -0.4], [60, -24, 1.1], [95, -21, 0.3]]) b.prop('car', x, z, r);
    b.prop('container', -66, -38, 0); b.prop('container', 8, -40, H); b.prop('container', 46, -40, 0);
    return b.done();
  },
  DEF: {
    kits: 4,
    forces: [{ country: 'norway', total: 100, at: 'norway', units: [['apc', 2], ['armored_car', 2], ['truck', 1], ['medevac', 1], ['mortar_team', 2], ['boat_patrol', 1, { at: [-20, -82] }]] }],
    civilians: [{ tag: 'dock', to: 'board1', count: 18 }],
    ambient: [{ n: 50, rect: [-120, -50, 120, 120], runners: 0.12, clearance: 40 }],
    radio: [['Capt. Berg', 'All units: the harbour entrance first. The ships cannot reach the quay until it is clear.']],
    objectives: [
      { id: 'entrance', type: 'clear', stage: 0, area: 'entrance', max: 3, garrison: { n: 26, runners: 0.15 }, text: 'Secure the harbour entrance', done: ['Capt. Berg', 'Entrance is ours. Nordlys and Kong Harald are coming alongside.'] },
      { id: 'warehouses', type: 'killGroups', stage: 1, groups: [{ area: 'whA', n: 16 }, { area: 'whB', n: 16 }, { area: 'whC', n: 16, brutes: 0.08 }], max: 3, text: 'Clear the warehouses along the quay', done: ['Sgt. Dahl', 'Warehouses clear. Civilians are coming out of hiding.'] },
      { id: 'civilians', type: 'rescue', stage: 2, tag: 'dock', frac: 0.6, text: 'Rescue civilians near the docks (lead them to MS Nordlys)', done: ['Capt. Berg', 'Civilians are boarding. Keep those gangways clear!'] },
      { id: 'ships', type: 'protect', stage: 2, until: 4, targets: ['ship1', 'ship2'], allowLoss: 1, text: 'Protect the evacuation ships while civilians board', failText: 'Both evacuation ships were lost.' },
      { id: 'attack', type: 'defend', stage: 3, waves: [{ at: 0, n: 60, from: ['s1', 's2', 'w'], runners: 0.15, goal: 'board1' }, { at: 55, n: 75, from: ['s2', 's3', 'e'], runners: 0.2, brutes: 2, goal: 'board2' }, { at: 120, n: 95, from: ['s1', 's2', 's3', 'w2'], runners: 0.2, brutes: 4, goal: 'board1' }], text: 'Defend the harbour against a large attack', done: ['Sgt. Dahl', 'They are breaking off. Now is our chance!'] },
      { id: 'withdraw', type: 'evacuate', stage: 4, area: 'board1', frac: 0.6, spawnOnStart: [{ n: 40, from: ['s1', 's2', 'w', 'w2'], runners: 0.3, goal: 'board1' }], text: 'Withdraw to MS Nordlys with the remaining soldiers', done: ['Capt. Berg', 'Last boat is in. Cast off!'] },
    ],
    stages: { 3: { radio: [['Sgt. Dahl', 'The sirens drew them in. Large groups from the south and west!']] } },
    victoryText: 'The evacuation ships left Bergen with civilians and soldiers aboard.',
  },
};

// ======================================================================= #4 THE TRONDHEIM LINE
export const TRONDHEIM = {
  META: {
    number: 4, title: 'The Trondheim Line', location: 'Trondheim, Norway', country: 'norway', allies: ['sweden'], difficulty: 3,
    faction: 'Norwegian Army + Swedish Army',
    story: 'The infection has swept up the coast. At Trondheim the Nidelva river is the last natural barrier before the evacuation trains to Sweden. Norway digs in on the west bank; for the first time, Swedish armour crosses the border to stand beside them.',
    intro: [['Narrator', 'Trondheim. The river bends around the old city like a moat. Tonight it is one.'], ['Col. Magnus Haugen', 'Two bridges. Whatever we cannot blow, we hold.'], ['Kapten Elsa Lindqvist', 'Swedish Army, Jämtland battlegroup. We heard you could use company.'], ['Col. Magnus Haugen', 'Welcome to the line, Captain.']],
    outro: [['Col. Magnus Haugen', 'The last train has left for Östersund. Fall back by companies.'], ['Kapten Elsa Lindqvist', 'Norway held. Now let us get your supplies down the fjord before the roads close.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'trondheim', name: 'Trondheim — Nidelva line', country: 'norway', w: 260, h: 240, theme: 'snow', seed: 404 });
    b.waterFn((x, z) => Math.abs(x - 6 * Math.sin(z * 0.03)) < 9);
    b.bridge(-20, -60, 22, -50, 'x', 'Gamle Bybro'); b.bridge(-20, 40, 22, 50, 'x', 'Elgeseter bru');
    b.road(-130, -6, -18, 6, 'Supply route', true);
    b.road(-60, -120, -50, 120, 'Kongens gate');
    b.road(-130, -60, -18, -50); b.road(-130, 40, -18, 50);
    b.road(18, -60, 130, -50); b.road(18, 40, 130, 50);
    b.building(-48, -32, -30, -14, { name: 'NIDAROSDOMEN', h: 18, color: '#7f8a86', roof: 'pitched', style: 'old' });
    b.city(-128, -118, -62, 118, { block: 30, road: 8, heights: [8, 14] });
    b.village(70, -10, 50, 16, { avoid: [{ x0: 18, z0: -62, x1: 130, z1: -48 }, { x0: 18, z0: 38, x1: 130, z1: 52 }] });
    b.forest(30, -118, 128, 118, 0.004, { avoid: [{ x0: 18, z0: -62, x1: 130, z1: -48 }, { x0: 18, z0: 38, x1: 130, z1: 52 }] });
    b.structure('station', 'train', -112, 18, { w: 30, d: 6, hp: 5000, name: 'Evacuation train', label: 'Evacuation train' });
    b.structure('depot', 'depot_ammo', -80, -8, { w: 6, d: 5, hp: 2400, supply: 12, name: 'Ammunition depot' });
    b.areaRect('line', -40, -110, -14, 110, 'West bank line');
    b.area('bridgeN', -14, -55, 9, 'Gamle Bybro'); b.area('bridgeS', -14, 45, 9, 'Elgeseter bru');
    b.area('battery', -95, -40, 14, 'Artillery park');
    b.areaRect('supply', -130, -8, -40, 8, 'Supply route', { kind: 'warn' });
    b.area('evac', -112, 28, 12, 'Station platform', { kind: 'safe' });
    for (const [id, x, z] of [['e1', 125, -95], ['e2', 125, -30], ['e3', 125, 30], ['e4', 125, 95], ['ne', 60, -115], ['se', 60, 115]]) b.spawn(id, x, z);
    b.deploy('norway', -70, 0, H); b.deploy('sweden', -75, 70, H);
    return b.done({ fieldMaxDist: 300 });
  },
  DEF: {
    kits: 12,
    prep: { time: 300, radio: ['Col. Haugen', 'Contact east! Here they come — hold the bridges!'] },
    fallback: 'evac',
    forces: [
      { country: 'norway', total: 120, units: [['mbt', 2], ['ifv', 2], ['apc', 2], ['artillery', 1, { at: 'battery' }], ['mortar_team', 2], ['engineer_vehicle', 1], ['supply_truck', 1]] },
      { country: 'sweden', total: 40, units: [['ifv', 1], ['apc', 1], ['mortar_team', 1]] },
    ],
    ambient: [{ n: 30, rect: [25, -118, 128, 118], runners: 0.1, clearance: 0 }],
    radio: [['Col. Haugen', 'Engineers: barricades along the west bank. Everyone else: bridges and the artillery park. We have five minutes.'], ['Kapten Lindqvist', 'Swedish units standing by. Give us a sector.']],
    objectives: [
      { id: 'line', type: 'build', stage: 0, area: 'line', n: 6, fatal: false, text: 'Establish a defensive line on the west bank (6 barricades)' },
      { id: 'bridges', type: 'position', stage: 0, fatal: false, reqs: [{ area: 'bridgeN', n: 6 }, { area: 'bridgeS', n: 6 }], text: 'Secure the bridges and river crossings' },
      { id: 'support', type: 'position', stage: 0, fatal: false, reqs: [{ area: 'line', n: 40, kind: 'infantry' }, { area: 'battery', n: 2, kind: 'artillery' }], text: 'Position infantry on the line and support weapons in the artillery park' },
      { id: 'waves', type: 'defend', stage: 1, waves: [{ at: 0, n: 70, from: ['e1', 'e2', 'ne'], runners: 0.12, goal: 'bridgeN' }, { at: 70, n: 90, from: ['e3', 'e4', 'se'], runners: 0.15, brutes: 2, goal: 'bridgeS' }, { at: 150, n: 115, from: ['e1', 'e2', 'e3', 'e4'], runners: 0.2, brutes: 4 }], text: 'Defend against waves of infected', done: ['Col. Haugen', 'They are piling up at the bridges. Good. Hold!'] },
      { id: 'supply', type: 'noBreach', stage: 1, until: 2, area: 'supply', max: 20, text: 'Keep the supply route open', failText: 'The infected cut the supply route.' },
      { id: 'hold', type: 'hold', stage: 2, time: 240, periodic: { every: 40, n: 40, growth: 0.15, from: ['e1', 'e2', 'e3', 'e4', 'ne', 'se'], runners: 0.2, brutes: 1 }, text: 'Hold the line until the evacuation is complete', done: ['Col. Haugen', 'Train is moving. You did it.'] },
      { id: 'train', type: 'protect', stage: 1, until: 2, targets: ['station'], text: 'Protect the evacuation train', failText: 'The evacuation train was overrun.' },
    ],
    victoryText: 'The Trondheim line held until the last evacuation train left.',
  },
};

// ======================================================================= #5 FJORD CONVOY
export const FJORD = {
  META: {
    number: 5, title: 'Fjord Convoy', location: 'Sognefjord, Norway', country: 'norway', allies: ['sweden'], difficulty: 3,
    faction: 'Norwegian Army & Navy + Swedish Navy',
    story: 'With the roads choked, the only way to move food, fuel and medicine to the inland refugee camps is the Sognefjord. Supply boats and a road column will run the length of the fjord while Norwegian and Swedish units clear the shoreline villages and fight off attacks from both banks.',
    intro: [['Narrator', 'Sognefjord. Two hundred kilometres of water between mountains. The infected cannot swim. Yet.'], ['Kommandørkaptein Astrid Solberg', 'Four supply vessels and a truck column. They go when the villages are clear.'], ['Örlogskapten Axel Holm', 'Swedish Stridsbåt 90s will take the south shore.']],
    outro: [['Kommandørkaptein Solberg', 'Convoy is alongside in Lærdal. Twenty thousand people will eat this week.'], ['Radio', 'Priority message from Svalbard: the Global Seed Vault has lost contact. Scientists trapped inside.'], ['Kommandørkaptein Solberg', 'If we lose the seeds, we lose whatever comes after. Prepare the aircraft.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'sognefjord', name: 'Sognefjord', country: 'norway', w: 300, h: 190, theme: 'snow', seed: 505 });
    const half = (x) => 22 - 9 * Math.exp(-(((x - 10) / 22) ** 2));
    b.waterFn((x, z) => Math.abs(z - 7 * Math.sin(x * 0.02)) < half(x));
    b.cliff(-150, -95, 150, -66, 22); b.cliff(-150, 66, 150, 95, 22);
    b.path([[-150, -42], [-60, -44], [0, -40], [60, -42], [150, -40]], 7, 'North shore road');
    b.path([[-150, 42], [-60, 44], [0, 40], [60, 42], [150, 40]], 7, 'South shore road');
    b.village(-60, -48, 16, 8); b.village(50, 50, 16, 8); b.village(-110, 50, 12, 5);
    b.pier(124, -36, 132, -20); b.building(120, -60, 140, -50, { name: 'LÆRDAL HAVN', h: 7, roof: 'pitched', style: 'old' });
    b.forest(-150, -64, 150, -32, 0.008, { avoid: [{ x0: -80, z0: -64, x1: -40, z1: -30 }, { x0: 110, z0: -64, x1: 150, z1: -20 }] });
    b.forest(-150, 32, 150, 64, 0.008, { avoid: [{ x0: 30, z0: 30, x1: 70, z1: 66 }, { x0: -125, z0: 35, x1: -95, z1: 66 }] });
    b.areaRect('villageA', -78, -62, -42, -32, 'Kaupanger'); b.areaRect('villageB', 32, 34, 68, 64, 'Vangsnes');
    b.area('harbour', 130, -40, 18, 'Lærdal — safe harbour', { kind: 'safe' });
    b.route('boats', [[-140, 0], [-80, 3], [-20, 0], [10, 0], [50, 3], [100, 0], [126, -12]]);
    b.route('trucks', [[-145, -42], [-100, -43], [-60, -44], [0, -40], [60, -42], [100, -41], [128, -40]]);
    b.civ('stranded', [[-120, -40], [-30, -38], [20, -42], [80, -38], [-90, 40], [-20, 38], [90, 40], [10, 44], [-60, -36], [60, 38]]);
    for (const [id, x, z] of [['nw', -145, -55], ['n1', -20, -60], ['n2', 70, -60], ['sw', -145, 55], ['s1', -10, 60], ['s2', 100, 60], ['e', 148, 40]]) b.spawn(id, x, z);
    b.deploy('norway', -128, -44, H); b.deploy('sweden', -128, 44, H);
    return b.done({ fieldMaxDist: 320 });
  },
  DEF: {
    kits: 4,
    forces: [
      { country: 'norway', total: 150, units: [['boat_transport', 3, { at: [-118, -6], dx: 14, dz: 0 }], ['boat_patrol', 2, { at: [-100, 8], dx: 18, dz: 0 }], ['truck', 3], ['apc', 2], ['armored_car', 2], ['heli_transport', 1], ['supply_truck', 1]] },
      { country: 'sweden', total: 50, units: [['boat_transport', 1, { at: [-130, 10] }], ['boat_patrol', 1, { at: [-80, 10] }], ['ifv', 1]] },
    ],
    convoys: [
      { tag: 'convoy', alsoTag: 'boats', route: 'boats', country: 'norway', vehicles: [['supply_boat', 3]], name: 'MV Sogn', spacing: 26, speed: 0.75 },
      { tag: 'convoy', route: 'trucks', country: 'norway', vehicles: [['truck', 3]], name: 'Supply truck', spacing: 12, speed: 0.7 },
    ],
    civilians: [{ tag: 'stranded', to: 'harbour' }],
    ambient: [{ n: 40, rect: [-150, -64, 150, 64], runners: 0.1, clearance: 30 }],
    radio: [['Cdr. Solberg', 'Clear Kaupanger and Vangsnes first. The convoy sails when the banks are safe.']],
    objectives: [
      { id: 'villages', type: 'killGroups', stage: 0, groups: [{ area: 'villageA', n: 22 }, { area: 'villageB', n: 22, brutes: 0.05 }], max: 3, text: 'Clear the shoreline settlements', done: ['Cdr. Solberg', 'Both banks clear. Convoy, you are cleared to sail.'] },
      { id: 'escort', type: 'escort', stage: 1, convoy: 'convoy', need: 4, text: 'Escort the convoy to Lærdal', done: ['Cdr. Solberg', 'Convoy has arrived.'] },
      { id: 'boats', type: 'protect', stage: 1, until: 1, tag: 'boats', allowLoss: 1, text: 'Protect the supply boats and transports', failText: 'The supply boats were lost.' },
      { id: 'banks', type: 'defend', stage: 1, waves: [{ at: 15, n: 35, from: ['n1', 's1'], runners: 0.25 }, { at: 80, n: 45, from: ['n2', 's2'], runners: 0.25, brutes: 1 }, { at: 150, n: 55, from: ['n2', 's2', 'e'], runners: 0.3, brutes: 2 }], text: 'Defend the convoy from shoreline attacks' },
      { id: 'stranded', type: 'rescue', stage: 1, tag: 'stranded', frac: 0.5, text: 'Rescue stranded survivors (lead them to Lærdal — ferry the south bank by boat)' },
      { id: 'harbour', type: 'reach', stage: 1, area: 'harbour', n: 12, text: 'Reach the final safe harbour', done: ['Cdr. Solberg', 'Lærdal is secure.'] },
    ],
    victoryText: 'The convoy reached Lærdal. The inland camps will be fed.',
  },
};

// ======================================================================= #6 SEED VAULT
export const SVALBARD = {
  META: {
    number: 6, title: 'Seed Vault', location: 'Svalbard, Norway', country: 'norway', allies: ['sweden'], difficulty: 3,
    faction: 'Norwegian Army + Swedish Army',
    story: 'On Svalbard, inside a mountain, lies the Global Seed Vault — a backup of the world\'s crops. The power is out, the scientists are trapped in the tunnels and the infected have reached Longyearbyen. If the vault freezes wrong or falls, whatever survives this war will have nothing to plant.',
    intro: [['Narrator', 'Svalbard. Seventy-eight degrees north. A door in the mountain, and behind it, every seed on Earth.'], ['Maj. Ole Nilsen', 'The generator room is at the far end of the cross tunnel. Scientists are holed up near the vault.'], ['Löjtnant Saga Eriksson', 'Swedish Bv 410s are on the ice. We will keep the road open.']],
    outro: [['Maj. Ole Nilsen', 'Power is back. The vault is sealed and cold.'], ['Dr. Venla Koskinen', 'Thank you. Whatever happens now, there will be something to grow.'], ['Radio', 'All Norwegian units: Stockholm is falling. Sweden asks for help.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'svalbard', name: 'Svalbard Global Seed Vault', country: 'norway', w: 220, h: 220, theme: 'arctic', seed: 606, palette: 'industrial' });
    // mountain with carved tunnels (rock masses around the open corridors)
    for (const r of [[-110, -110, -44, -20], [44, -110, 110, -20], [-44, -110, 44, -98], [-20, -98, 20, -72], [-44, -64, -3, -20], [3, -64, 44, -20], [-44, -72, -40, -64], [40, -72, 44, -64]]) b.cliff(...r, 16);
    b.path([[0, 110], [0, 40], [0, -18]], 8, 'Vault road');
    b.path([[0, 40], [60, 80]], 6);
    b.village(-60, 60, 30, 9); b.village(60, 30, 20, 5);
    b.structure('seeds', 'seeds', -32, -90, { w: 12, d: 6, hp: 4500, name: 'Seed collection', label: 'Seed collection' });
    b.structure('generator', 'generator', 32, -91, { w: 7, d: 5, hp: 2600, name: 'Vault generator', invulnerable: true });
    b.structure('portal', 'vault_portal', 0, -16, { w: 10, d: 3, hp: 3000, invulnerable: true, ignoreZ: true, name: 'Vault portal' });
    b.rocks(-110, -15, 110, 110, 30, { avoid: [{ x0: -12, z0: -20, x1: 12, z1: 110 }] });
    b.area('entrance', 0, -6, 12, 'Vault entrance');
    b.areaRect('tunnels', -44, -98, 44, -20, 'Vault tunnels');
    b.area('genroom', 32, -82, 7, 'Generator room');
    b.area('lz', 60, 80, 14, 'Helicopter pad', { kind: 'safe' });
    b.civ('sci', [[-38, -78], [-26, -80], [-36, -94], [26, -78], [38, -80], [0, -68], [-30, -68], [30, -68]]);
    for (const [id, x, z] of [['sw', -105, 100], ['s', 0, 108], ['se', 105, 100], ['w', -105, 5], ['e', 105, 5]]) b.spawn(id, x, z);
    b.deploy('norway', 20, 70, Math.PI); b.deploy('sweden', -20, 80, Math.PI);
    return b.done({ fieldMaxDist: 280 });
  },
  DEF: {
    kits: 6,
    forces: [
      { country: 'norway', total: 100, units: [['bv206', 2], ['apc', 1], ['mortar_team', 1], ['heli_transport', 1, { at: [60, 80], landed: true }], ['medevac', 1]] },
      { country: 'sweden', total: 30, units: [['bv206', 1]] },
    ],
    civilians: [{ tag: 'sci', type: 'scientist', to: 'lz', name: 'Scientist' }],
    ambient: [{ n: 30, rect: [-110, -15, 110, 60], runners: 0.12, clearance: 35 }],
    radio: [['Maj. Nilsen', 'Up the road to the portal. Stay out of the snowfields — they hide in the drifts.']],
    objectives: [
      { id: 'reach', type: 'reach', stage: 0, area: 'entrance', n: 8, text: 'Reach the vault complex', done: ['Maj. Nilsen', 'At the portal. Door is open — that is not good.'] },
      { id: 'tunnels', type: 'clear', stage: 1, area: 'tunnels', max: 3, garrison: { n: 48, runners: 0.25, brutes: 0.04 }, text: 'Clear the entrance and the underground passages', done: ['Maj. Nilsen', 'Tunnels clear. Scientists, if you can hear us, come out.'] },
      { id: 'protect', type: 'protect', stage: 2, until: 4, targets: ['seeds'], tag: 'sci', allowLoss: 4, text: 'Protect the seed collection and the scientists', failText: 'The seed collection was destroyed.' },
      { id: 'power', type: 'interact', stage: 2, area: 'genroom', time: 24, text: 'Restore power to the vault (engineers work twice as fast)', ambush: { n: 30, from: ['sw', 's', 'se'], runners: 0.25, goal: 'entrance' }, ambushRadio: ['Löjtnant Eriksson', 'The generators are loud — movement from Longyearbyen!'], done: ['Dr. Koskinen', 'Power is back! Cooling restored.'] },
      { id: 'horde', type: 'defend', stage: 3, waves: [{ at: 0, n: 60, from: ['sw', 's'], runners: 0.15, goal: 'entrance' }, { at: 60, n: 80, from: ['s', 'se', 'e'], runners: 0.2, brutes: 3, goal: 'entrance' }, { at: 130, n: 100, from: ['sw', 's', 'se', 'w', 'e'], runners: 0.2, brutes: 4, goal: 'entrance' }], text: 'Defend the vault against the horde', done: ['Maj. Nilsen', 'The mountain is ours.'] },
      { id: 'extract', type: 'rescue', stage: 4, tag: 'sci', frac: 0.5, text: 'Extract the survivors to the helicopter pad' },
      { id: 'secure', type: 'clear', stage: 4, area: 'tunnels', max: 4, text: 'Secure the vault' },
    ],
    victoryText: 'The Svalbard Global Seed Vault is powered and secure.',
  },
};

export const NORWAY_OPS = [BLACKFROST, BERGEN, TRONDHEIM, FJORD, SVALBARD];
