// Sweden, Campaigns 7–10: Stockholm → Gothenburg → Kiruna → Gotland. Norway and Finland assist.
import { MapBuilder } from '../../mission/MapBuilder.js';

const H = Math.PI / 2;

// ======================================================================= #7 BRIDGES OF STOCKHOLM
export const STOCKHOLM = {
  META: {
    number: 7, title: 'Bridges of Stockholm', location: 'Stockholm, Sweden', country: 'sweden', allies: ['norway', 'finland'], difficulty: 3,
    faction: 'Swedish Army + Norwegian Army + Finnish Army',
    story: 'The refugees from Trondheim brought more than hope. Stockholm is a city of islands, and its bridges are the only way out of the old town. Sweden leads; Norwegian units who crossed with the trains and a Finnish detachment rushed over the Baltic join them to keep the crossings open for the last civilian convoys.',
    intro: [['Narrator', 'Stockholm. Fourteen islands, fifty-seven bridges. Tonight, three of them matter.'], ['Överste Viktor Nyberg', 'Gamla stan is the bottleneck. The buses come over Strömbron, through the old town, and out west.'], ['Maj. Ingrid Vik', 'Norway owes you for Trondheim, Colonel. We will take the west bridges.'], ['Kapteeni Eero Virtanen', 'Finnish detachment, ready. Tell us where.']],
    outro: [['Överste Nyberg', 'Last bus is across. Blow nothing — we may need these bridges again.'], ['Radio', 'Gothenburg reports the port is lost. Survivor ships are trapped at the quays.'], ['Maj. Vik', 'Then we go west. Again.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'stockholm', name: 'Stockholm — Gamla stan', country: 'sweden', w: 240, h: 220, theme: 'urban', seed: 707, palette: 'harbour' });
    b.waterRect(-72, -110, -40, 110); b.waterRect(40, -110, 72, 110);
    b.bridge(-74, -22, -38, -12, 'x', 'Riksbron'); b.bridge(-74, 14, -38, 24, 'x', 'Vasabron'); b.bridge(38, -6, 74, 6, 'x', 'Strömbron');
    b.road(-38, -6, 38, 6, 'Västerlånggatan', true); b.road(-38, -22, -20, -12); b.road(-38, 14, -20, 24);
    b.road(-120, -22, -74, -12); b.road(-120, 14, -74, 24); b.road(74, -6, 120, 6, 'Strandvägen', true);
    b.city(-36, -108, 36, 108, { block: 26, road: 7, heights: [10, 18], keepOpen: [{ x0: -38, z0: -24, x1: 38, z1: 26 }], shops: ['KONDITORI', 'APOTEK', 'BOKHANDEL'] });
    b.building(-30, -40, -8, -26, { name: 'KUNGLIGA SLOTTET', h: 16, color: '#d9c99a', roof: 'flat', style: 'classic' });
    b.city(-120, -108, -76, 108, { block: 30, road: 8, heights: [12, 20], keepOpen: [{ x0: -120, z0: -30, x1: -76, z1: 30 }] });
    b.city(76, -108, 120, 108, { block: 30, road: 8, heights: [12, 20], keepOpen: [{ x0: 76, z0: -14, x1: 120, z1: 14 }] });
    b.area('bridgeW1', -56, -17, 8, 'Riksbron'); b.area('bridgeW2', -56, 19, 8, 'Vasabron'); b.area('bridgeE', 56, 0, 9, 'Strömbron');
    b.area('nearW1', -30, -17, 9, 'Riksbron approach'); b.area('nearW2', -30, 19, 9, 'Vasabron approach'); b.area('nearE', 30, 0, 9, 'Strömbron approach');
    b.areaRect('island', -38, -26, 38, 28, 'Gamla stan crossings');
    b.areaRect('evac', -120, -30, -78, 30, 'Evacuation zone', { kind: 'safe' });
    b.route('buses', [[112, 0], [80, 0], [56, 0], [20, 0], [-20, 0], [-30, -17], [-56, -17], [-90, -17], [-110, -5]]);
    b.route('last', [[112, 0], [80, 0], [56, 0], [20, 0], [-20, 0], [-30, 19], [-56, 19], [-90, 19], [-110, 8]]);
    for (const [id, x, z] of [['e1', 115, -90], ['e2', 115, 90], ['e3', 115, 30], ['n', 0, -105], ['s', 0, 105], ['ne', 95, -105]]) b.spawn(id, x, z);
    b.deploy('sweden', 0, -4, -H); b.deploy('norway', -100, -40, H); b.deploy('finland', -100, 50, H);
    return b.done({ fieldMaxDist: 260 });
  },
  DEF: {
    kits: 8,
    forces: [
      { country: 'sweden', total: 120, units: [['mbt', 1], ['ifv', 2], ['apc', 2], ['armored_car', 1], ['mortar_team', 1], ['boat_patrol', 1, { at: [56, -60] }]] },
      { country: 'norway', total: 40, units: [['ifv', 1], ['apc', 1]] },
      { country: 'finland', total: 30, units: [['apc', 1]] },
    ],
    convoys: [
      { tag: 'buses', route: 'buses', country: 'sweden', vehicles: [['bus', 6]], name: 'SL evacuation bus', spacing: 16, stagger: 5, speed: 0.75 },
      { tag: 'last', route: 'last', country: 'sweden', vehicles: [['bus', 2]], name: 'Last convoy', spacing: 16, stagger: 6, speed: 0.75 },
    ],
    ambient: [{ n: 40, rect: [-36, -108, 36, 108], runners: 0.12, clearance: 20 }, { n: 40, rect: [76, -108, 120, 108], runners: 0.15, clearance: 0 }],
    radio: [['Överste Nyberg', 'Secure the three bridges. Clear the buildings around them — they come out of doorways.']],
    objectives: [
      { id: 'bridges', type: 'position', stage: 0, reqs: [{ area: 'bridgeW1', n: 4 }, { area: 'bridgeW2', n: 4 }, { area: 'bridgeE', n: 8 }], text: 'Secure the bridges', done: ['Överste Nyberg', 'All three bridges are ours.'] },
      { id: 'buildings', type: 'killGroups', stage: 0, groups: [{ area: 'nearW1', n: 12 }, { area: 'nearW2', n: 12 }, { area: 'nearE', n: 14 }], max: 3, text: 'Clear the buildings near the crossings' },
      { id: 'checkpoints', type: 'build', stage: 1, area: 'island', n: 5, text: 'Set up checkpoints in the old town (5 barricades — leave the bus route open!)', done: ['Kapteeni Virtanen', 'Checkpoints manned.'] },
      { id: 'buses', type: 'escort', stage: 2, convoy: 'buses', need: 4, text: 'Keep the bridges open for the civilian evacuation', done: ['Överste Nyberg', 'Main convoy is through.'] },
      { id: 'evac', type: 'noBreach', stage: 2, until: 3, area: 'evac', max: 20, text: 'Stop the infected crossing into the evacuation zone', failText: 'The infected overran the evacuation zone.' },
      { id: 'pressure', type: 'defend', stage: 2, periodic: { every: 35, n: 30, count: 5, growth: 0.15, from: ['e1', 'e2', 'e3', 'n', 's'], runners: 0.2, brutes: 1, goal: 'bridgeE' }, text: 'Hold back the infected pursuing the convoy' },
      { id: 'central', type: 'hold', stage: 3, time: 150, periodic: { every: 30, n: 40, growth: 0.15, from: ['e1', 'e2', 'e3', 'ne'], runners: 0.2, brutes: 2, goal: 'bridgeE' }, text: 'Hold the central bridge until the last convoy escapes', done: ['Överste Nyberg', 'Pull back west!'] },
      { id: 'last', type: 'escort', stage: 3, convoy: 'last', need: 1, text: 'Get the last convoy out' },
    ],
    victoryText: 'The bridges stayed open. The civilian convoys escaped Stockholm.',
  },
};

// ======================================================================= #8 PORT OF NO RETURN
export const GOTHENBURG = {
  META: {
    number: 8, title: 'Port of No Return', location: 'Gothenburg, Sweden', country: 'sweden', allies: ['norway', 'finland'], difficulty: 4,
    faction: 'Swedish Army + Norwegian Army + Finnish Army',
    story: 'Scandinavia\'s largest port has fallen, but two ships full of survivors are still tied up at the container quays. Sweden, Norway and Finland must take back the port, seize the fuel and ammunition the ships need, and hold off the horde pouring out of the industrial district until the vessels can sail.',
    intro: [['Narrator', 'Gothenburg. Ten thousand containers. Every one of them a place to hide.'], ['Major Oskar Karlsson', 'Two ships, Stena Freja and Älvsborg, crews alive, no fuel. We give them fuel, they give us a way out for three thousand people.'], ['Capt. Sigrid Berg', 'Norwegian armour, at your service. We remember Bergen.']],
    outro: [['Major Karlsson', 'Both ships are under way. We stayed long enough.'], ['Radio', 'LKAB reports miners trapped underground at Kiruna. The infection is inside the mine.'], ['Major Karlsson', 'No tanks where we are going. Infantry only.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'gothenburg', name: 'Gothenburg — Skandiahamnen', country: 'sweden', w: 260, h: 240, theme: 'urban', seed: 808, palette: 'industrial' });
    b.coast('n', -72, 2, 0.05, 1);
    b.structure('ship1', 'ship', 60, -84, { w: 36, d: 12, hp: 7000, name: 'Stena Freja' });
    b.structure('ship2', 'ship', -10, -84, { w: 36, d: 12, hp: 7000, name: 'Älvsborg' });
    b.road(-130, -66, 130, -58, 'Quay', true); b.road(-130, 22, 130, 32, 'Hamnvägen', true); b.road(-6, -58, 4, 120); b.road(-60, -58, -52, 120);
    b.building(30, -2, 60, 18, { name: 'TERMINAL 1', h: 10, color: '#7d858c', roof: 'flat', style: 'modern' });
    b.building(70, -2, 100, 18, { name: 'TERMINAL 2', h: 10, color: '#6b7178', roof: 'flat', style: 'modern' });
    b.building(-40, -50, -14, -34, { name: 'TERMINAL 3', h: 9, color: '#8c7b65', roof: 'flat', style: 'modern' });
    for (let x = 22; x < 118; x += 9) for (let z = -52; z < -12; z += 8.5) if ((x * 7 + z * 3) % 5 !== 0) b.prop('container', x, z, H);
    b.structure('fuel', 'depot_fuel', -95, -40, { w: 10, d: 8, hp: 3000, supply: 12, name: 'Fuel depot' });
    b.structure('ammo', 'depot_ammo', -95, -8, { w: 8, d: 6, hp: 3000, supply: 12, name: 'Ammunition depot' });
    for (let i = 0; i < 10; i++) b.building(-125 + (i % 5) * 22, 45 + Math.floor(i / 5) * 35, -110 + (i % 5) * 22, 70 + Math.floor(i / 5) * 35, { h: 12, color: b.rng.pick(['#7d858c', '#9aa0a5', '#6b7178', '#a9a18f']), roof: 'flat', style: 'modern' });
    b.city(10, 40, 128, 118, { block: 34, road: 9, heights: [8, 14] });
    b.areaRect('port', 18, -56, 120, -10, 'Container port');
    b.area('t1', 45, 24, 9, 'Terminal 1'); b.area('t2', 85, 24, 9, 'Terminal 2'); b.area('t3', -27, -28, 9, 'Terminal 3');
    b.area('depotF', -95, -30, 6, 'Fuel depot'); b.area('depotA', -95, 2, 6, 'Ammo depot');
    b.areaRect('quay', -50, -72, 100, -58, 'Quayside', { kind: 'safe' });
    for (const [id, x, z] of [['sw1', -125, 115], ['sw2', -75, 115], ['s', 0, 115], ['se', 120, 115], ['w', -128, 20]]) b.spawn(id, x, z);
    b.deploy('sweden', -20, -2, H); b.deploy('norway', -70, -20, H); b.deploy('finland', -70, 10, H);
    return b.done({ fieldMaxDist: 280 });
  },
  DEF: {
    kits: 6,
    forces: [
      { country: 'sweden', total: 150, units: [['mbt', 2], ['ifv', 2], ['apc', 2], ['supply_truck', 1], ['engineer_vehicle', 1], ['mortar_team', 2], ['boat_patrol', 1, { at: [-80, -90] }]] },
      { country: 'norway', total: 50, units: [['mbt', 1], ['apc', 1]] },
      { country: 'finland', total: 40, units: [['ifv', 1]] },
    ],
    ambient: [{ n: 40, rect: [-128, 36, 128, 118], runners: 0.12, clearance: 30 }],
    radio: [['Major Karlsson', 'The port first. Tanks lead, infantry clears between the container stacks.']],
    objectives: [
      { id: 'port', type: 'clear', stage: 0, area: 'port', max: 4, garrison: { n: 45, runners: 0.15, brutes: 0.05 }, text: 'Capture the container port', done: ['Major Karlsson', 'Port is ours.'] },
      { id: 'terminals', type: 'killGroups', stage: 1, groups: [{ area: 't1', n: 15 }, { area: 't2', n: 15 }, { area: 't3', n: 15, brutes: 0.07 }], max: 3, text: 'Clear the cargo terminals' },
      { id: 'depots', type: 'collect', stage: 1, points: ['depotF', 'depotA'], time: 10, text: 'Secure the fuel and ammunition depots (they resupply nearby units)', pointDone: ['Major Karlsson', 'Depot secured ({n}/{t}).'] },
      { id: 'ships', type: 'protect', stage: 2, until: 3, targets: ['ship1', 'ship2'], text: 'Protect the survivor ships', failText: 'A survivor ship was overrun.' },
      { id: 'industrial', type: 'defend', stage: 2, waves: [{ at: 0, n: 75, from: ['sw1', 'sw2', 'w'], runners: 0.15, brutes: 2, goal: 'quay' }, { at: 65, n: 95, from: ['sw1', 'sw2', 's'], runners: 0.2, brutes: 3, goal: 'quay' }, { at: 135, n: 120, from: ['sw1', 'sw2', 's', 'se', 'w'], runners: 0.2, brutes: 5, goal: 'quay' }], text: 'Repel the attack from the industrial district' },
      { id: 'depart', type: 'hold', stage: 3, time: 200, periodic: { every: 35, n: 45, growth: 0.12, from: ['sw1', 'sw2', 's', 'se', 'w'], runners: 0.2, brutes: 2, goal: 'quay' }, text: 'Hold until the evacuation vessels depart', done: ['Major Karlsson', 'Ships are clear of the harbour!'] },
    ],
    victoryText: 'Stena Freja and Älvsborg sailed from Gothenburg with three thousand survivors.',
  },
};

// ======================================================================= #9 DEEP MINE
const MINE_TUNNELS = [
  [-3, -40, 3, 34], [-92, -44, 92, -37], [-62, -100, -56, -44], [56, -100, 62, -44], [-62, -103, 62, -96],
  [-104, -52, -84, -28], [84, -52, 106, -28], [-12, -116, 12, -96], [100, -40, 106, 34],
];
export const KIRUNA = {
  META: {
    number: 9, title: 'Deep Mine', location: 'Kiruna, Sweden', country: 'sweden', allies: ['norway', 'finland'], difficulty: 4,
    faction: 'Swedish Army + Norwegian Army + Finnish Army',
    story: 'In the world\'s largest underground iron mine, a shift of miners sealed themselves in when the infection reached the surface town. Now the infected are inside the drifts too. No tanks fit down there — this is infantry work, in the dark, with the mountain overhead.',
    intro: [['Narrator', 'Kiruna. Five hundred metres under the snow. The lights went out eleven hours ago.'], ['Löjtnant Hugo Sjöberg', 'Twelve miners, last heard near the old chambers. Emergency lighting panels on each level.'], ['Sgt. Even Dahl', 'Norway is with you. Stay close and count your magazines.'], ['Luutnantti Helmi Laine', 'Finland is with you too. We are used to the dark.']],
    outro: [['Löjtnant Sjöberg', 'All miners we could reach are on the surface. Seal the adit.'], ['Radio', 'Gotland reports bodies washing ashore and standing up. They are coming across the Baltic.'], ['Löjtnant Sjöberg', 'Gotland is the shield for the whole coast. Get us there.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'kiruna', name: 'Kiruna — LKAB mine', country: 'sweden', w: 240, h: 250, theme: 'snow', seed: 909, night: true, palette: 'industrial' });
    b.carve(-120, -125, 120, 34, MINE_TUNNELS, { cell: 2, h: 13 });
    b.path([[0, 125], [0, 40]], 8, 'Mine road'); b.path([[103, 125], [103, 40]], 6);
    b.building(-60, 60, -30, 80, { name: 'LKAB', h: 9, color: '#6b7178', roof: 'flat', style: 'modern' });
    b.building(20, 60, 50, 80, { h: 8, color: '#7d858c', roof: 'flat', style: 'modern' });
    b.building(-100, 90, -80, 110, { h: 6, roof: 'pitched', style: 'old' }); b.building(60, 95, 80, 112, { h: 6, roof: 'pitched', style: 'old' });
    b.structure('headframe', 'headframe', -20, 50, { w: 6, d: 6, hp: 3500, name: 'Headframe', invulnerable: true });
    b.forest(-120, 40, 120, 125, 0.004, { avoid: [{ x0: -10, z0: 36, x1: 10, z1: 125 }, { x0: 95, z0: 36, x1: 112, z1: 125 }, { x0: -70, z0: 50, x1: 60, z1: 85 }] });
    b.area('adit', 0, -10, 6, 'Main drift');
    b.areaRect('tunnels', -106, -116, 106, 34, 'Mine tunnels');
    b.areaRect('surface', -120, 38, 120, 125, 'Surface facilities', { kind: 'warn' });
    b.area('light1', -59, -60, 4, 'Lighting panel W'); b.area('light2', 59, -60, 4, 'Lighting panel E'); b.area('light3', 0, -106, 4, 'Lighting panel — level 2');
    b.area('exit2', 103, 44, 9, 'Secondary exit', { kind: 'safe' });
    b.civ('miners', [[-98, -46], [-90, -32], [-100, -36], [90, -46], [100, -32], [96, -40], [-6, -112], [6, -112], [0, -108], [-8, -100], [8, -100], [-94, -50]]);
    for (const [id, x, z] of [['deepW', -59, -98], ['deepE', 59, -98], ['deepC', 0, -112], ['sw', -115, 120], ['se', 60, 120]]) b.spawn(id, x, z);
    b.deploy('sweden', 0, 60, Math.PI); b.deploy('norway', -40, 100, Math.PI); b.deploy('finland', 40, 100, Math.PI);
    return b.done({ fieldMaxDist: 300 });
  },
  DEF: {
    kits: 6,
    forces: [
      { country: 'sweden', total: 90, units: [['apc', 1], ['truck', 1], ['medevac', 1]] },
      { country: 'norway', total: 30 },
      { country: 'finland', total: 20 },
    ],
    civilians: [{ tag: 'miners', type: 'miner', to: 'exit2', name: 'Miner' }],
    ambient: [{ n: 50, area: 'tunnels', runners: 0.2, clearance: 0, brutes: 0.04, avoid: ['adit'] }],
    radio: [['Löjtnant Sjöberg', 'Vehicles stay on the surface. Infantry, follow me down the main drift.']],
    objectives: [
      { id: 'enter', type: 'reach', stage: 0, area: 'adit', n: 8, text: 'Enter the mine', done: ['Löjtnant Sjöberg', 'We are in. Flashlights on.'] },
      { id: 'locate', type: 'find', stage: 1, tag: 'miners', n: 8, text: 'Locate the trapped miners', done: ['Luutnantti Laine', 'Found them! They are alive!'] },
      { id: 'lights', type: 'collect', stage: 1, points: ['light1', 'light2', 'light3'], time: 7, text: 'Restore the emergency lighting', pointDone: ['Löjtnant Sjöberg', 'Lighting restored on panel {n} of {t}.'] },
      { id: 'clear', type: 'clear', stage: 2, area: 'tunnels', max: 6, text: 'Clear the tunnels', spawnOnStart: [{ n: 45, from: ['deepW', 'deepE', 'deepC'], runners: 0.3, brutes: 2, goal: 'adit' }] },
      { id: 'surface', type: 'noBreach', stage: 2, until: 3, area: 'surface', max: 15, text: 'Prevent the infected from reaching the surface facilities', failText: 'The infected poured out onto the surface.' },
      { id: 'evac', type: 'rescue', stage: 3, tag: 'miners', frac: 0.6, text: 'Evacuate the miners through the secondary exit', spawnOnStart: [{ n: 40, from: ['deepW', 'deepE', 'deepC'], runners: 0.3, brutes: 2 }], done: ['Löjtnant Sjöberg', 'Miners are out!'] },
    ],
    hooks: {
      complete(m, o) { if (o.id === 'lights') m.world.lightsOn = true; },
      setup(m) { m.world.underground = true; },
    },
    victoryText: 'The Kiruna miners were brought out alive.',
  },
};

// ======================================================================= #10 ISLAND FORTRESS
export const GOTLAND = {
  META: {
    number: 10, title: 'Island Fortress', location: 'Gotland, Sweden', country: 'sweden', allies: ['norway', 'finland'], difficulty: 4,
    faction: 'Swedish Army + Norwegian Army & Navy + Finnish Army',
    story: 'Gotland sits in the middle of the Baltic. Whoever holds it can watch the sea — and the infected are now walking out of it, washed ashore from the drowned cities of the coast. Sweden fortifies Visby with Norwegian and Finnish help, to keep an outpost that can warn the whole Nordic coast.',
    intro: [['Narrator', 'Visby. A medieval wall, an airstrip, a harbour. And the sea, giving back its dead.'], ['Överstelöjtnant Ebba Holm', 'Coastal batteries north and south. Then the town. Then we hold this rock.'], ['Kapteeni Lauri Nieminen', 'Finland has the airstrip road. We do not lose aircraft today.']],
    outro: [['Överstelöjtnant Holm', 'The outpost stands. Our radars can see the Danish straits from here.'], ['Radar operator', 'Ma\'am... contacts on the seabed. Thousands. Moving south-west, under the Øresund.'], ['Överstelöjtnant Holm', 'They are walking to Denmark. Send everything we have to Copenhagen.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'gotland', name: 'Gotland — Visby', country: 'sweden', w: 260, h: 260, theme: 'grass', seed: 1010 });
    b.coast('w', -90, 6, 0.03, 4);
    b.pier(-104, -16, -88, -8);
    const wall = (x0, z0, x1, z1) => { b.map.lateObstacles.push({ x0, z0, x1, z1 }); b.decor('wall', (x0 + x1) / 2, (z0 + z1) / 2, { w: x1 - x0, d: z1 - z0 }); };
    wall(-80, -52, -55, -49); wall(-45, -52, -18, -49); wall(-80, 29, -55, 32); wall(-45, 29, -18, 32); wall(-21, -52, -18, -15); wall(-21, -5, -18, 32); wall(-83, -52, -80, 32);
    b.city(-78, -46, -24, 26, { block: 18, road: 6, heights: [6, 10], alley: 2 });
    b.building(-62, -30, -50, -18, { name: 'S:TA MARIA', h: 16, color: '#cfc6b0', roof: 'pitched', style: 'old' });
    b.road(-18, -5, 130, 5, 'Visby road', true); b.road(28, 58, 125, 76, 'Runway', true);
    b.structure('tower', 'tower', 40, 40, { w: 6, d: 6, hp: 3000, name: 'Control tower' });
    b.structure('hangar', 'hangar', 70, 38, { w: 22, d: 14, hp: 4500, name: 'Hangar' });
    b.structure('harbour', 'harbour_office', -78, -6, { w: 8, d: 8, hp: 3000, name: 'Harbour office', supply: 10 });
    b.village(80, -70, 26, 6); b.village(40, 100, 20, 5); b.village(100, 20, 14, 4);
    b.forest(-10, -128, 128, 128, 0.004, { avoid: [{ x0: -20, z0: -10, x1: 130, z1: 10 }, { x0: 20, z0: 30, x1: 130, z1: 80 }, { x0: 50, z0: -95, x1: 110, z1: -45 }] });
    b.area('battN', -84, -72, 8, 'North coastal battery'); b.area('battS', -84, 58, 8, 'South coastal battery');
    b.areaRect('town', -80, -50, -20, 30, 'Visby');
    b.area('farm1', 80, -70, 14, 'Follingbo'); b.area('farm2', 40, 100, 12, 'Roma'); b.area('farm3', 100, 20, 10, 'Dalhem');
    b.area('airstrip', 60, 55, 18, 'Airstrip', { kind: 'safe' });
    for (const [id, x, z] of [['b1', -86, -120], ['b2', -88, -95], ['b3', -86, 95], ['b4', -86, 120], ['b5', -100, 10], ['e', 125, -100]]) b.spawn(id, x, z);
    b.deploy('sweden', 40, 0, -H); b.deploy('norway', 30, -28, -H); b.deploy('finland', 30, 26, -H);
    return b.done({ fieldMaxDist: 300 });
  },
  DEF: {
    kits: 8,
    forces: [
      { country: 'sweden', total: 130, units: [['mbt', 1], ['ifv', 2], ['artillery', 1], ['hmg_nest', 1, { at: [-80, -68] }], ['hmg_nest', 1, { at: [-80, 62] }], ['mortar_team', 1], ['heli_attack', 1], ['supply_truck', 1]] },
      { country: 'norway', total: 40, units: [['ifv', 1], ['boat_patrol', 1, { at: [-110, -30] }]] },
      { country: 'finland', total: 30, units: [['armored_car', 1]] },
    ],
    ambient: [{ n: 30, rect: [0, -128, 128, 128], runners: 0.12, clearance: 30 }],
    radio: [['Överstelöjtnant Holm', 'Batteries first — six soldiers at each. Then clear the old town street by street.']],
    objectives: [
      { id: 'batteries', type: 'position', stage: 0, reqs: [{ area: 'battN', n: 6 }, { area: 'battS', n: 6 }], text: 'Secure the coastal defenses' },
      { id: 'town', type: 'clear', stage: 0, area: 'town', max: 4, garrison: { n: 45, runners: 0.15 }, text: 'Clear the town of Visby', done: ['Överstelöjtnant Holm', 'Visby is clear.'] },
      { id: 'protect', type: 'protect', stage: 1, until: 3, targets: ['tower', 'hangar', 'harbour'], allowLoss: 1, text: 'Protect the airstrip and the harbour', failText: 'The airstrip and harbour were overrun.' },
      { id: 'countryside', type: 'killGroups', stage: 1, groups: [{ area: 'farm1', n: 18 }, { area: 'farm2', n: 16 }, { area: 'farm3', n: 14, brutes: 0.06 }], max: 3, text: 'Destroy the infected groups in the countryside' },
      { id: 'assault', type: 'defend', stage: 2, waves: [{ at: 0, n: 80, from: ['b1', 'b2'], runners: 0.15, brutes: 2, goal: 'town' }, { at: 60, n: 90, from: ['b3', 'b4', 'b5'], runners: 0.18, brutes: 3, goal: 'airstrip' }, { at: 130, n: 130, from: ['b1', 'b2', 'b3', 'b4', 'b5'], runners: 0.2, brutes: 5 }], text: 'Defend against the major coastal assault', done: ['Överstelöjtnant Holm', 'The beaches are ours.'] },
      { id: 'outpost', type: 'hold', stage: 3, time: 180, periodic: { every: 35, n: 40, growth: 0.1, from: ['b1', 'b2', 'b3', 'b4', 'b5', 'e'], runners: 0.2, brutes: 2 }, text: 'Maintain the Gotland outpost', done: ['Överstelöjtnant Holm', 'Gotland holds.'] },
    ],
    stages: { 2: { radio: [['Spotter', 'Movement in the surf! They are walking out of the water!']] } },
    victoryText: 'Gotland holds — an outpost in the middle of the Baltic.',
  },
};

export const SWEDEN_OPS = [STOCKHOLM, GOTHENBURG, KIRUNA, GOTLAND];
