// Finland, Campaigns 15–17 (Sweden and Norway assist) and Iceland, Campaign 18 (alone).
import { MapBuilder } from '../../mission/MapBuilder.js';
import { formatTime } from '../../core/math.js';

const H = Math.PI / 2;

// ======================================================================= #15 WINTER CAPITAL
export const HELSINKI = {
  META: {
    number: 15, title: 'Winter Capital', location: 'Helsinki, Finland', country: 'finland', allies: ['sweden', 'norway'], difficulty: 4,
    faction: 'Finnish Defence Forces + Swedish Army + Norwegian Army',
    story: 'Helsinki is under siege in the dead of winter. The Finnish government is still working from the Senate Square district, and the communication buildings that keep Finland talking to its people are surrounded. Finland leads; Sweden and Norway, who owe Finland for Stockholm, come across the frozen Gulf to help.',
    intro: [['Narrator', 'Helsinki. Minus twenty-two. The cathedral is white against a white sky.'], ['Eversti Juho Korhonen', 'The government stays until the communications are safe. Then we take them to the harbour.'], ['Kapten Axel Holm', 'Sweden is here. You came for us at Stockholm.'], ['Maj. Ingrid Vik', 'And Norway. Every capital we save is one more voice on the radio.']],
    outro: [['Eversti Korhonen', 'The ministers are aboard. Finland\'s government is alive.'], ['Radio', 'Lapland: Border Guard ranger patrols are missing in the Rovaniemi wilderness. Villages cut off.'], ['Eversti Korhonen', 'Then the Jäger go north.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'helsinki', name: 'Helsinki — Senate Square', country: 'finland', w: 240, h: 240, theme: 'snow', seed: 1515, palette: 'finnish' });
    b.coast('s', 95, 3, 0.04, 2); b.pier(10, 92, 22, 112);
    b.city(-118, -118, 118, 90, { block: 32, road: 9, heights: [10, 18], keepOpen: [{ x0: -24, z0: -34, x1: 24, z1: 14 }, { x0: -10, z0: 60, x1: 50, z1: 95 }] });
    b.building(-14, -56, 14, -36, { name: 'TUOMIOKIRKKO', h: 22, color: '#f1efe8', roof: 'pitched', style: 'classic' });
    b.building(28, -30, 48, 6, { name: 'VALTIONEUVOSTO', h: 14, color: '#e8d8b0', roof: 'flat', style: 'classic' });
    b.structure('comm1', 'radio', -66, -66, { w: 5, d: 5, hp: 2500, name: 'YLE transmitter' });
    b.structure('comm2', 'comm', 72, -50, { w: 8, d: 6, hp: 2500, name: 'Communications centre' });
    b.areaRect('gov', -24, -34, 24, 14, 'Government district'); b.areaRect('senate', -24, -34, 24, 14, 'Senate Square');
    b.area('c1', -66, -58, 6, 'YLE transmitter'); b.area('c2', 72, -42, 6, 'Communications centre');
    b.area('harbour', 18, 86, 12, 'Kauppatori harbour', { kind: 'safe' });
    b.route('officials', [[0, -10], [0, 30], [8, 60], [18, 84]]);
    b.civ('civ', [[-60, 20], [60, 30], [-90, -30], [90, -80], [-40, 70], [40, 50], [-100, 60], [100, 20], [-20, -90], [20, -100], [-70, -100], [80, 70]]);
    for (const [id, x, z] of [['n1', -60, -118], ['n2', 60, -118], ['w', -118, -10], ['e', 118, -10], ['sw', -118, 80]]) b.spawn(id, x, z);
    b.deploy('finland', 0, -10, Math.PI); b.deploy('sweden', -10, 30, Math.PI); b.deploy('norway', 10, 30, Math.PI);
    return b.done();
  },
  DEF: {
    kits: 10,
    forces: [
      { country: 'finland', total: 140, units: [['mbt', 1], ['ifv', 2], ['apc', 2], ['mortar_team', 2], ['armored_car', 1]] },
      { country: 'sweden', total: 40, units: [['ifv', 1]] },
      { country: 'norway', total: 30, units: [['apc', 1]] },
    ],
    convoys: [{ tag: 'officials', route: 'officials', country: 'finland', vehicles: [['bus', 1], ['truck', 2]], name: 'Government convoy', spacing: 13, stagger: 4, speed: 0.7 }],
    civilians: [{ tag: 'civ', to: 'senate', count: 14 }],
    ambient: [{ n: 60, rect: [-118, -118, 118, 90], runners: 0.12, clearance: 35 }],
    radio: [['Eversti Korhonen', 'Thirty soldiers around the government buildings, and get those transmitters back.']],
    objectives: [
      { id: 'gov', type: 'position', stage: 0, reqs: [{ area: 'gov', n: 30 }], text: 'Defend the government district' },
      { id: 'comms', type: 'collect', stage: 0, points: ['c1', 'c2'], time: 12, text: 'Secure the communication buildings', pointDone: ['Eversti Korhonen', 'Communications restored ({n}/{t}).'], ambush: { n: 30, from: ['n1', 'n2'], runners: 0.2 } },
      { id: 'civ', type: 'rescue', stage: 1, tag: 'civ', frac: 0.5, text: 'Rescue civilians (bring them to Senate Square)' },
      { id: 'square', type: 'build', stage: 1, area: 'senate', n: 6, text: 'Establish defensive positions around Senate Square (6 barricades)' },
      { id: 'assault', type: 'defend', stage: 2, waves: [{ at: 5, n: 80, from: ['n1', 'n2', 'w'], runners: 0.15, brutes: 2, goal: 'senate' }, { at: 75, n: 100, from: ['e', 'sw', 'n2'], runners: 0.18, brutes: 3, goal: 'senate' }, { at: 150, n: 130, from: ['n1', 'n2', 'w', 'e', 'sw'], runners: 0.2, brutes: 5, goal: 'senate' }], text: 'Repel the major assault' },
      { id: 'officials', type: 'escort', stage: 2, convoy: 'officials', need: 2, text: 'Protect the evacuation of government personnel to the harbour', done: ['Eversti Korhonen', 'Government is at the harbour.'] },
    ],
    victoryText: 'Helsinki held long enough to evacuate the Finnish government.',
  },
};

// ======================================================================= #16 LAPLAND RANGERS
export const LAPLAND = {
  META: {
    number: 16, title: 'Lapland Rangers', location: 'Rovaniemi, Finland', country: 'finland', allies: ['sweden', 'norway'], difficulty: 4,
    faction: 'Finnish Jäger + Swedish Army + Norwegian Army',
    story: 'North of the Arctic Circle the war is fought on skis and in tracked carriers. Border Guard rangers have gone missing in the forests around Rovaniemi, villages are cut off, and the infected have made camps out of abandoned supply dumps. Finnish Jäger lead the patrol, with Swedish and Norwegian snow units on their flanks.',
    intro: [['Narrator', 'Lapland. Forest without end, and a sun that does not rise in December.'], ['Kapteeni Onni Mäkinen', 'Six rangers missing. Two villages silent. Three infected camps on the old supply routes.'], ['Sgt. Even Dahl', 'Norwegian Bv206s on your left. We know snow.']],
    outro: [['Kapteeni Mäkinen', 'The outpost gates are shut behind the last sledge.'], ['Radio', 'Åland reports the archipelago is overrun. The islands must be retaken or the Gulf is lost.'], ['Kapteeni Mäkinen', 'Boats, then. Always boats.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'lapland', name: 'Lapland — Rovaniemi wilderness', country: 'finland', w: 280, h: 280, theme: 'arctic', seed: 1616, palette: 'wood' });
    b.waterFn((x, z) => Math.abs(z - 20 - 18 * Math.sin(x * 0.025)) < 6 && x < 60);
    b.waterFn((x, z) => (x + 90) ** 2 / 900 + (z + 70) ** 2 / 400 < 1);
    b.landRect(-30, -20, -20, 80);
    b.path([[0, 135], [0, 60], [-20, 30], [-25, 0], [10, -60], [0, -125]], 7, 'Ranger trail');
    b.village(-70, 60, 20, 7); b.village(80, -20, 20, 7);
    b.structure('camp1', 'camp', 90, 80, { w: 8, d: 6, hp: 1600, invulnerable: true, ignoreZ: true, name: 'Infected camp' });
    b.structure('camp2', 'camp', -100, -10, { w: 8, d: 6, hp: 1600, invulnerable: true, ignoreZ: true, name: 'Infected camp' });
    b.structure('camp3', 'camp', 50, -100, { w: 8, d: 6, hp: 1600, invulnerable: true, ignoreZ: true, name: 'Infected camp' });
    b.structure('outpost', 'outpost', 0, -128, { w: 16, d: 8, hp: 5000, invulnerable: true, name: 'Northern outpost' });
    b.forest(-140, -140, 140, 140, 0.012, { kind: 'pine', avoid: [{ x0: -90, z0: 40, x1: -50, z1: 80 }, { x0: 60, z0: -40, x1: 100, z1: 0 }, { x0: -15, z0: -140, x1: 15, z1: -110 }, { x0: -8, z0: 100, x1: 8, z1: 140 }] });
    b.area('wp1', -40, 90, 6, 'Patrol point Aho'); b.area('wp2', 60, 40, 6, 'Patrol point Kemi'); b.area('wp3', -60, -40, 6, 'Patrol point Napa');
    b.area('v1', -70, 60, 22, 'Village of Ylikylä'); b.area('v2', 80, -20, 22, 'Village of Saarenkylä');
    b.area('outpostA', 0, -112, 14, 'Northern outpost', { kind: 'safe' });
    b.civ('rangers', [[-110, 100], [110, 110], [120, 30], [-120, -60], [30, -60], [-40, -110]]);
    b.civ('villagers', [[-75, 55], [-62, 70], [-80, 66], [75, -25], [88, -14], [72, -10], [-66, 48], [84, -30]]);
    for (const [id, x, z] of [['sw', -135, 130], ['se', 135, 130], ['w', -135, 20], ['e', 135, -40], ['nw', -135, -120], ['ne', 135, -120]]) b.spawn(id, x, z);
    b.deploy('finland', 0, 118, Math.PI); b.deploy('sweden', -30, 125, Math.PI); b.deploy('norway', 30, 125, Math.PI);
    return b.done({ fieldMaxDist: 320 });
  },
  DEF: {
    kits: 6,
    forces: [
      { country: 'finland', total: 100, units: [['bv206', 3], ['recon_vehicle', 1], ['heli_recon', 1]], mix: { recon: 0.12, machinegunner: 0.1, engineer: 0.06, medic: 0.06, at_soldier: 0.04 } },
      { country: 'sweden', total: 30, units: [['bv206', 1]] },
      { country: 'norway', total: 25, units: [['bv206', 1]] },
    ],
    civilians: [{ tag: 'rangers', type: 'ranger', to: 'outpostA', name: 'Ranger', country: 'finland' }, { tag: 'villagers', to: 'outpostA' }],
    ambient: [{ n: 55, rect: [-140, -140, 140, 100], runners: 0.18, clearance: 40 }],
    radio: [['Kapteeni Mäkinen', 'Patrol the three points. Watch for ranger signal flares.']],
    objectives: [
      { id: 'patrol', type: 'collect', stage: 0, points: ['wp1', 'wp2', 'wp3'], time: 3, text: 'Patrol the frozen wilderness', pointDone: ['Kapteeni Mäkinen', 'Patrol point checked ({n}/{t}).'] },
      { id: 'rangers', type: 'find', stage: 0, tag: 'rangers', n: 4, text: 'Locate the missing rangers', done: ['Kapteeni Mäkinen', 'Rangers found. They will head for the outpost.'] },
      { id: 'v1', type: 'clear', stage: 1, area: 'v1', max: 2, garrison: { n: 22, runners: 0.15 }, text: 'Secure the village of Ylikylä' },
      { id: 'v2', type: 'clear', stage: 1, area: 'v2', max: 2, garrison: { n: 22, runners: 0.15, brutes: 0.05 }, text: 'Secure the village of Saarenkylä' },
      { id: 'camps', type: 'destroy', stage: 1, targets: ['camp1', 'camp2', 'camp3'], charge: 5, text: 'Destroy the infected supply camps' },
      { id: 'escort', type: 'rescue', stage: 2, tag: 'villagers', frac: 0.5, text: 'Escort the survivors through the forest to the outpost', spawnOnStart: [{ n: 50, from: ['w', 'e', 'nw', 'ne'], runners: 0.3, brutes: 1 }] },
      { id: 'outpost', type: 'reach', stage: 2, area: 'outpostA', n: 20, text: 'Reach the northern outpost' },
    ],
    hooks: {
      setup(m) {
        // infected loiter around their camps
        for (const id of ['camp1', 'camp2', 'camp3']) { const s = m.S[id]; m.spawnAmbient({ n: 10, area: null, rect: [s.x - 14, s.z - 14, s.x + 14, s.z + 14], clearance: 0, tag: 'camp' }); }
      },
    },
    victoryText: 'The rangers and villagers reached the northern outpost.',
  },
};

// ======================================================================= #17 ARCHIPELAGO
const ISLES = [[-40, 20, 72, 60], [70, -70, 24, 20], [90, 55, 22, 18], [-30, -100, 20, 16]];
const onIsle = (x, z) => ISLES.some(([cx, cz, rx, rz]) => ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 < 1 + 0.06 * Math.sin(x * 0.3 + z * 0.2));
export const ALAND = {
  META: {
    number: 17, title: 'Archipelago', location: 'Åland Islands, Finland', country: 'finland', allies: ['sweden', 'norway'], difficulty: 4,
    faction: 'Finnish Navy & Coastal Jäger + Swedish Navy + Norwegian Navy',
    story: 'Six thousand islands between Finland and Sweden. Whoever holds Åland holds the sea lanes of the northern Baltic. The infected have reached Mariehamn. Finnish coastal troops, with Swedish and Norwegian boats, retake the harbour, then the islands one by one, and build a safe zone that will last.',
    intro: [['Narrator', 'Åland. Granite, pine, and the grey Baltic in every direction.'], ['Kommendörkapten Siiri Heikkinen', 'Harbour first. Then we load the Jehu boats and take the islands.'], ['Örlogskapten Axel Holm', 'Swedish boats ready. This sea is ours as much as yours.']],
    outro: [['Kommendörkapten Heikkinen', 'Åland is a safe zone. Permanent. The sea lanes are open.'], ['Radio', '...this is Reykjavík. Is anyone receiving? We are alone. Repeat, we are alone.'], ['Kommendörkapten Heikkinen', 'Iceland. We cannot reach them. Nobody can.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'aland', name: 'Åland — Mariehamn', country: 'finland', w: 260, h: 260, theme: 'grass', seed: 1717, palette: 'wood' });
    b.waterFn((x, z) => !onIsle(x, z));
    b.pier(28, 12, 44, 20);
    b.city(-80, -20, 10, 60, { block: 22, road: 7, heights: [6, 10] });
    b.structure('radio1', 'radio', 70, -70, { w: 4, d: 4, hp: 3200, name: 'Coastal station Kökar' });
    b.structure('radio2', 'radio', 92, 55, { w: 4, d: 4, hp: 3200, name: 'Coastal station Föglö' });
    b.village(-30, -100, 10, 4);
    b.forest(-110, -40, 30, 80, 0.006, { avoid: [{ x0: -82, z0: -22, x1: 12, z1: 62 }, { x0: 0, z0: 0, x1: 45, z1: 30 }] });
    b.area('harbourA', 20, 16, 12, 'Mariehamn harbour'); b.areaRect('town', -80, -20, 10, 60, 'Mariehamn');
    b.area('isl1', 70, -66, 14, 'Kökar'); b.area('isl2', 90, 50, 13, 'Föglö'); b.area('isl3', -30, -96, 12, 'Lemland');
    b.areaRect('safezone', -10, -10, 30, 40, 'Safe zone', { kind: 'safe' });
    for (const [id, x, z] of [['w', -100, 30], ['nw', -70, -25], ['sw', -70, 70], ['n', -20, -30], ['isl', -30, -100]]) b.spawn(id, x, z);
    b.deploy('finland', 18, 26, -H); b.deploy('sweden', 8, 36, -H); b.deploy('norway', 6, 10, -H);
    return b.done({ fieldMaxDist: 260 });
  },
  DEF: {
    kits: 10,
    forces: [
      { country: 'finland', total: 80, units: [['boat_transport', 3, { at: [52, 8], dx: 0, dz: 14 }], ['boat_patrol', 1, { at: [60, 36] }]] },
      { country: 'sweden', total: 25, units: [['boat_transport', 1, { at: [55, -10] }]] },
      { country: 'norway', total: 20, units: [['boat_patrol', 1, { at: [40, -12] }]] },
    ],
    ambient: [{ n: 20, rect: [-110, -40, 0, 80], runners: 0.1, clearance: 30 }],
    radio: [['Kommendörkapten Heikkinen', 'Clear the harbour and the town. Load infantry into the boats: select infantry, right-click a boat. Unload with U.']],
    objectives: [
      { id: 'harbour', type: 'clear', stage: 0, area: 'harbourA', max: 2, garrison: { n: 18, runners: 0.1 }, text: 'Secure the harbour' },
      { id: 'town', type: 'clear', stage: 0, area: 'town', max: 4, garrison: { n: 35, runners: 0.12 }, text: 'Clear the settlements' },
      { id: 'islands', type: 'position', stage: 1, reqs: [{ area: 'isl1', n: 4 }, { area: 'isl2', n: 4 }, { area: 'isl3', n: 4 }], text: 'Capture the nearby islands using the transport boats' },
      { id: 'stations', type: 'protect', stage: 1, until: 2, targets: ['radio1', 'radio2'], text: 'Protect the coastal communication stations', failText: 'A coastal station was destroyed.' },
      { id: 'attacks', type: 'defend', stage: 2, waves: [{ at: 0, n: 60, from: ['w', 'nw', 'sw'], runners: 0.15, goal: 'safezone' }, { at: 70, n: 80, from: ['n', 'nw', 'sw', 'w'], runners: 0.2, brutes: 3, goal: 'safezone' }], text: 'Defend against attacks from multiple directions' },
      { id: 'safe', type: 'build', stage: 2, area: 'safezone', n: 6, text: 'Establish a permanent safe zone (6 barricades)' },
    ],
    hooks: {
      setup(m) {
        for (const [a, n] of [['isl1', 10], ['isl2', 10], ['isl3', 12]]) m.spawnAmbient({ n, area: a, clearance: 0, tag: 'isle', runners: 0.1 });
      },
    },
    victoryText: 'Åland is retaken and a permanent safe zone holds the archipelago.',
  },
};

// ======================================================================= #18 AIRLIFT
export const REYKJAVIK = {
  META: {
    number: 18, title: 'Airlift', location: 'Reykjavík, Iceland', country: 'iceland', allies: [], alone: true, difficulty: 5,
    faction: 'Icelandic Coast Guard & Special Unit — alone',
    story: 'Iceland has no army. It has a Coast Guard, a police special unit, airport security and a few hundred volunteers — and an ocean between it and every ally. No one is coming. Sixty Icelanders must secure Reykjavík airport, find the survivors in the city, repair two aircraft and fly out as many people as they can.',
    intro: [['Narrator', 'Reykjavík. The northernmost capital on Earth. The ferries stopped. The radio is quiet.'], ['Commander Guðrún Sigurðardóttir', 'Sixty of us. Two aircraft that might fly. Nobody else.'], ['Jón Ólafsson', 'Every seat on those planes is a life. Let us fill them.']],
    outro: [['Commander Sigurðardóttir', 'The last flight is airborne. We stay to keep the runway for the next one.'], ['Narrator', 'Scandinavia did not fall. It bent, it burned, and it held.'], ['Narrator', 'But Patient Zero was never in the North. The trail leads south — to the rest of Europe.']],
  },
  createMap() {
    const b = new MapBuilder({ id: 'reykjavik', name: 'Reykjavík — city airport', country: 'iceland', w: 240, h: 240, theme: 'snow', seed: 1818, palette: 'nordic' });
    b.coast('s', 92, 4, 0.05, 2);
    b.road(-110, 38, 110, 56, 'Runway 13/31', true); b.road(-60, 8, 60, 34, 'Apron');
    b.building(-60, -10, -26, 6, { name: 'TERMINAL', h: 8, color: '#d8dde2', roof: 'flat', style: 'modern' });
    b.building(70, 0, 98, 20, { name: 'HANGAR', h: 10, color: '#7d858c', roof: 'flat', style: 'modern' });
    b.structure('plane1', 'aircraft', 0, 22, { w: 24, d: 8, hp: 4500, name: 'Aircraft TF-FXA' });
    b.structure('plane2', 'aircraft', 40, 22, { w: 24, d: 8, hp: 4500, name: 'Aircraft TF-FXB' });
    b.structure('tower', 'tower', -80, 20, { w: 6, d: 6, hp: 3000, name: 'Control tower', invulnerable: true });
    b.city(-118, -118, 118, -22, { block: 32, road: 9, heights: [7, 14], shops: ['BAKARÍ', 'APÓTEK', 'KAFFI'] });
    b.building(-14, -100, 14, -76, { name: 'HALLGRÍMSKIRKJA', h: 24, color: '#e6e6e0', roof: 'pitched', style: 'classic' });
    b.area('apron', 0, 20, 14, 'Apron'); b.areaRect('terminal', -64, -16, -22, 10, 'Terminal'); b.areaRect('runway', -110, 36, 110, 58, 'Runway');
    b.area('gate', -43, 14, 8, 'Departure gate', { kind: 'safe' });
    b.area('fix1', 0, 30, 6, 'Aircraft TF-FXA'); b.area('fix2', 40, 30, 6, 'Aircraft TF-FXB');
    b.civ('city', [[-90, -60], [-50, -90], [-20, -50], [30, -60], [70, -90], [100, -40], [-100, -100], [60, -40], [-70, -40], [10, -110], [90, -110], [-30, -30]]);
    for (const [id, x, z] of [['n1', -80, -118], ['n2', 0, -118], ['n3', 80, -118], ['w', -118, 45], ['e', 118, 45]]) b.spawn(id, x, z);
    b.deploy('iceland', -10, 44, Math.PI);
    return b.done();
  },
  DEF: {
    kits: 6,
    forces: [{ country: 'iceland', total: 60, units: [['security_vehicle', 3], ['heli_transport', 1], ['truck', 1]], mix: { engineer: 0.12, medic: 0.08, machinegunner: 0.08, recon: 0.04, at_soldier: 0.02 } }],
    civilians: [{ tag: 'city', to: 'gate', count: 16, country: 'iceland' }],
    ambient: [{ n: 50, rect: [-118, -118, 118, -20], runners: 0.12, clearance: 30 }],
    radio: [['Cmdr. Sigurðardóttir', 'Apron first. Then clear the terminal and the runway. We are alone — use every bullet well.']],
    objectives: [
      { id: 'apron', type: 'reach', stage: 0, area: 'apron', n: 8, text: 'Secure the airport' },
      { id: 'terminal', type: 'clear', stage: 0, area: 'terminal', max: 2, garrison: { n: 16, runners: 0.1 }, text: 'Clear the terminal' },
      { id: 'runway', type: 'clear', stage: 0, area: 'runway', max: 3, garrison: { n: 18, runners: 0.15 }, text: 'Clear the runway' },
      { id: 'civ', type: 'rescue', stage: 1, tag: 'city', frac: 0.5, text: 'Rescue civilians trapped in the city (bring them to the departure gate)' },
      { id: 'repair', type: 'collect', stage: 2, points: ['fix1', 'fix2'], time: 24, needs: 'engineer', text: 'Repair the aircraft and prepare the evacuation flights (engineers)', pointDone: ['Jón Ólafsson', 'Aircraft {n} of {t} is airworthy.'], ambush: { n: 40, from: ['n1', 'n2', 'n3'], runners: 0.2, goal: 'apron' } },
      { id: 'planes', type: 'protect', stage: 2, until: 4, targets: ['plane1', 'plane2'], allowLoss: 1, text: 'Protect the aircraft', failText: 'Both aircraft were destroyed.' },
      { id: 'runwayDef', type: 'defend', stage: 3, waves: [{ at: 0, n: 60, from: ['n1', 'n2', 'w'], runners: 0.15, brutes: 1, goal: 'runway' }, { at: 70, n: 80, from: ['n2', 'n3', 'e'], runners: 0.2, brutes: 2, goal: 'runway' }], text: 'Defend the runway' },
      { id: 'flights', type: 'custom', stage: 4, text: 'Evacuate as many survivors as possible (3 flights)' },
    ],
    hooks: {
      stage(m, s) {
        if (s === 4) { m.flights = { k: 0, t: 50, carried: 0 }; m.queueWave({ n: 50, from: ['n1', 'n2', 'n3', 'w', 'e'], runners: 0.25, brutes: 2, goal: 'runway' }); m.radio('Cmdr. Sigurðardóttir', 'First flight boarding. Hold the runway for fifty seconds!'); }
      },
      objective: {
        flights(m, o, dt) {
          const f = m.flights; if (!f) return;
          f.t -= dt;
          m.progress(o.id, `flight ${Math.min(3, f.k + 1)}/3 departs in ${formatTime(f.t)}`);
          if (f.t <= 0) {
            const planes = ['plane1', 'plane2'].filter((id) => m.S[id]?.alive).length;
            f.k++; f.carried += planes * 90;
            m.events.emit('flightDeparted', { index: f.k, planes });
            m.radio('Tower', f.k < 3 ? `Flight ${f.k} is airborne with ${planes * 90} aboard. Next aircraft is boarding.` : `Final flight airborne. ${f.carried} people evacuated from Reykjavík.`);
            if (f.k >= 3) { m.world.stats.rescued += 0; m.complete(o); return; }
            f.t = 50;
            m.queueWave({ n: 45 + f.k * 20, from: ['n1', 'n2', 'n3', 'w', 'e'], runners: 0.25, brutes: 2 + f.k, goal: 'runway' });
          }
        },
      },
      status(m) { if (m.flights) return `AIRLIFT · flight ${Math.min(3, m.flights.k + 1)}/3 · ${m.flights.carried} evacuated by air · Infected nearby: ${m.world.zombies.length}`; return null; },
    },
    victoryText: 'The Reykjavík airlift flew out its survivors. Iceland stood alone — and held.',
  },
};

export const FINLAND_OPS = [HELSINKI, LAPLAND, ALAND];
export const ICELAND_OPS = [REYKJAVIK];
