// Oslo — Karl Johan district. Pure data: consumed by the sim (nav grid) and the view (city meshes).
// North is -Z. The safe-zone plaza (Eidsvolls plass) sits at the centre with four street entrances.
import { RNG } from '../../core/Random.js';

const PALETTE = ['#c9a27a', '#d8c39a', '#b5654a', '#e2d6bf', '#9fa7a8', '#c48a5c', '#efe4cf', '#8e6f5c', '#d4b483', '#a35d4b', '#bfc8c4', '#e6c9a8'];

export function buildOsloDistrict() {
  const rng = new RNG(1814);
  const map = {
    id: 'oslo_karl_johan', name: 'Oslo — Karl Johan District', country: 'norway',
    bounds: { minX: -80, minZ: -80, w: 160, h: 160 },
    roads: [], blocks: [], buildings: [], obstacles: [], props: [], decor: [], signs: [],
    spawnPoints: [], civilianSpots: [], zombieSpots: [],
  };
  const R = 5;
  const roadC = [-52, 0, 52];
  const roadNames = { '-52': 'Kristian IVs gate', 0: 'Karl Johans gate', 52: 'Prinsens gate' };
  const nsNames = { '-52': 'Universitetsgata', 0: 'Akersgata', 52: 'Kongens gate' };
  for (const c of roadC) {
    map.roads.push({ x0: -80, x1: 80, z0: c - R, z1: c + R, dir: 'ew', name: roadNames[c], main: c === 0 });
    map.roads.push({ x0: c - R, x1: c + R, z0: -80, z1: 80, dir: 'ns', name: nsNames[c] });
  }
  const iv = [[-80, -57], [-47, -5], [5, 47], [57, 80]];
  const addB = (x0, z0, x1, z1, o = {}) => {
    if (x1 - x0 < 2 || z1 - z0 < 2) return;
    map.buildings.push({
      x0, z0, x1, z1,
      h: o.h ?? rng.float(9, 21),
      color: o.color ?? rng.pick(PALETTE),
      roof: o.roof ?? (rng.chance(0.35) ? 'pitched' : 'flat'),
      style: o.style ?? rng.pick(['classic', 'classic', 'modern', 'old']),
      name: o.name || null,
      shop: o.shop ?? (rng.chance(0.4) ? rng.pick(['KIOSK', 'APOTEK', 'BAKERI', 'KAFÉ', 'BOKHANDEL', 'BAR', 'MOTE', 'SPORT']) : null),
    });
  };
  for (let ix = 0; ix < 4; ix++) for (let iz = 0; iz < 4; iz++) {
    const [bx0, bx1] = iv[ix], [bz0, bz1] = iv[iz];
    map.blocks.push({ x0: bx0, x1: bx1, z0: bz0, z1: bz1 });
    const central = (ix === 1 || ix === 2) && (iz === 1 || iz === 2);
    if (central) {
      const sx = ix === 1 ? -1 : 1, sz = iz === 1 ? -1 : 1;
      const lots = [[16, 30, 5.5, 30], [5.5, 16, 16, 30], [33, 44.5, 7.5, 20], [33, 44.5, 23, 44.5], [7.5, 30, 33, 44.5]];
      lots.forEach(([a, b, c, d], k) => {
        const xs = [sx * a, sx * b].sort((p, q) => p - q), zs = [sz * c, sz * d].sort((p, q) => p - q);
        const o = {};
        if (k === 1 && sx < 0 && sz < 0) Object.assign(o, { name: 'STORTINGET', h: 15, color: '#d9b77e', roof: 'flat', style: 'parliament', shop: null });
        if (k === 1 && sx > 0 && sz < 0) Object.assign(o, { name: 'GRAND HOTEL', h: 19, color: '#e8dcc6', style: 'classic', shop: null });
        if (k === 0 && sx > 0 && sz > 0) Object.assign(o, { h: 13, color: '#c48a5c', shop: 'APOTEK' });
        if (k === 0 && sx < 0 && sz > 0) Object.assign(o, { name: 'NATIONALTHEATRET', h: 16, color: '#efe4cf', style: 'classic', shop: null });
        addB(xs[0], zs[0], xs[1], zs[1], o);
      });
      continue;
    }
    // generic block: inset from roads, split into lots with alleys
    const x0 = bx0 === -80 ? -80 : bx0 + 2.5, x1 = bx1 === 80 ? 80 : bx1 - 2.5;
    const z0 = bz0 === -80 ? -80 : bz0 + 2.5, z1 = bz1 === 80 ? 80 : bz1 - 2.5;
    const splitX = x1 - x0 > 24 ? [x0 + (x1 - x0) * rng.float(0.4, 0.6)] : [];
    const splitZ = z1 - z0 > 24 ? [z0 + (z1 - z0) * rng.float(0.4, 0.6)] : [];
    const xsArr = [x0, ...splitX, x1], zsArr = [z0, ...splitZ, z1];
    for (let a = 0; a < xsArr.length - 1; a++) for (let b = 0; b < zsArr.length - 1; b++) {
      const lx0 = xsArr[a] + (a > 0 ? 1.5 : 0), lx1 = xsArr[a + 1] - (a < xsArr.length - 2 ? 1.5 : 0);
      const lz0 = zsArr[b] + (b > 0 ? 1.5 : 0), lz1 = zsArr[b + 1] - (b < zsArr.length - 2 ? 1.5 : 0);
      if (rng.chance(0.12) && Math.abs(lx0) < 70) { map.decor.push({ type: 'parking', x: (lx0 + lx1) / 2, z: (lz0 + lz1) / 2, w: lx1 - lx0, d: lz1 - lz0 }); continue; }
      addB(lx0, lz0, lx1, lz1);
    }
  }

  // Safe zone and entrances
  map.safeZone = { x0: -16, z0: -16, x1: 16, z1: 16, center: { x: 0, z: 2 } };
  map.entrances = [
    { id: 'N', name: 'North — Akersgata', x: 0, z: -16, axis: 'x', span: [-5.5, 5.5], outward: { x: 0, z: -1 } },
    { id: 'S', name: 'South — Akersgata', x: 0, z: 16, axis: 'x', span: [-5.5, 5.5], outward: { x: 0, z: 1 } },
    { id: 'E', name: 'East — Karl Johans gate', x: 16, z: 0, axis: 'z', span: [-5.5, 5.5], outward: { x: 1, z: 0 } },
    { id: 'W', name: 'West — Karl Johans gate', x: -16, z: 0, axis: 'z', span: [-5.5, 5.5], outward: { x: -1, z: 0 } },
  ];
  map.shelter = { name: 'Stortinget Shelter', x: -10.75, z: -15.2, doorYaw: 0 };
  map.fallback = { name: 'Storting Steps', x: -10.8, z: -12.5, x0: -16, z0: -16, x1: -5.5, z1: -9 };
  // pre-built secondary line (sandbags) enclosing the shelter doorway
  map.props.push({ type: 'sandbags', x: -14.2, z: -8.6, rot: 0, tag: 'fallback' });
  map.props.push({ type: 'sandbags', x: -10.6, z: -8.6, rot: 0, tag: 'fallback' });
  map.props.push({ type: 'sandbags', x: -7.0, z: -8.6, rot: 0, tag: 'fallback' });
  map.props.push({ type: 'sandbags', x: -5.2, z: -14.2, rot: Math.PI / 2, tag: 'fallback' });
  map.props.push({ type: 'sandbags', x: -5.2, z: -10.6, rot: Math.PI / 2, tag: 'fallback' });

  // Christmas tree on the plaza (it is December)
  map.obstacles.push({ x: 9, z: 9.5, r: 1.3 });
  map.decor.push({ type: 'xmastree', x: 9, z: 9.5 });

  // Police arrival
  map.policeStart = { x: 0, z: 5 };
  map.props.push({ type: 'police_car', x: -4.5, z: 9.5, rot: 0.35 });
  map.props.push({ type: 'police_car', x: 4.2, z: 12.5, rot: -0.25 });
  map.props.push({ type: 'police_van', x: 11.5, z: -4.5, rot: 0.15 });

  // Abandoned cars, dumpsters (movable barricade material)
  const H = Math.PI / 2;
  [
    [24, 2.4, H], [33, -2.6, H + 0.2], [-24, -2.2, -H], [-36, 2.4, -H + 0.3],
    [2.4, -26, 0.1], [-2.5, -36, Math.PI], [2.3, 25, Math.PI + 0.15], [-2.4, 37, 0.2],
    [21, -2.5, H - 0.4], [-21.5, 2.6, H + 0.5], [44, 2.2, H], [-2.2, 21.5, 0.6],
  ].forEach(([x, z, r]) => map.props.push({ type: 'car', x, z, rot: r }));
  [[6.3, -20, 0], [-6.3, 20.5, 0], [20, 6.3, H], [-20, -6.3, H], [31.5, -10, 0], [-31.5, 10, 0]]
    .forEach(([x, z, r]) => map.props.push({ type: 'dumpster', x, z, rot: r }));
  // crashed tram on Karl Johan far east (static obstacle)
  map.props.push({ type: 'bus', x: 64, z: 1.5, rot: H + 0.25 });

  // Street trees & lamps (anything that would land inside a building is filtered below)
  const nearCross = (t) => roadC.some((rc) => Math.abs(t - rc) < 8);
  for (let x = -76; x <= 76; x += 9) {
    if (Math.abs(x) < 31 || nearCross(x)) continue;
    for (const z of [-6.4, 6.4]) { map.obstacles.push({ x, z, r: 0.45 }); map.decor.push({ type: 'tree', x, z }); }
  }
  for (const c of roadC) for (let t = -74; t <= 74; t += 13) {
    if (nearCross(t) || (Math.abs(t) < 20)) continue;
    for (const side of [-1, 1]) {
      const o = c + side * 6.2;
      map.decor.push({ type: 'lamp', x: t, z: o, yaw: side > 0 ? Math.PI : 0 });
      map.decor.push({ type: 'lamp', x: o, z: t, yaw: side > 0 ? -H : H });
    }
  }
  // plaza lamps & benches
  for (const [x, z] of [[-12, 12], [12, -12], [-12, -4], [13, 4]]) map.decor.push({ type: 'lamp', x, z, yaw: 0 });
  for (const [x, z, r] of [[-9, 3, H], [9, -3, H], [-3, 12.5, 0], [6, -12.5, 0]]) map.decor.push({ type: 'bench', x, z, yaw: r });

  // Wave spawn points (road ends)
  for (const c of roadC) {
    map.spawnPoints.push({ x: c, z: -77, dir: 'N' }, { x: c, z: 77, dir: 'S' }, { x: 77, z: c, dir: 'E' }, { x: -77, z: c, dir: 'W' });
  }

  // Civilians hiding in alleys, doorways and parked lots
  map.civilianSpots = [
    [31.5, -14], [-31.5, 14], [31.5, 22], [-31.5, -22], [-24, -31.5], [24, 31.5],
    [7, -40], [-7, 41], [40, 6.8], [-41, -6.8], [46, -30], [-46, 30], [27, -46], [-27, 46],
  ].map(([x, z]) => ({ x, z }));

  const inside = (x, z, m = 0.3) => map.buildings.some((b) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m);
  map.decor = map.decor.filter((d) => d.type === 'parking' || !inside(d.x, d.z));
  map.obstacles = map.obstacles.filter((o) => !o.r || !inside(o.x, o.z, -0.1));
  map.civilianSpots = map.civilianSpots.filter((p) => !inside(p.x, p.z, 0.6));
  map.signs.push({ text: 'KARL JOHANS GATE', x: 17.6, z: 6.4, yaw: 0 });
  map.signs.push({ text: 'AKERSGATA', x: 6.4, z: -17.6, yaw: Math.PI / 2 });
  return map;
}
