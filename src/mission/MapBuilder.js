// Authoring helpers for operation maps (Campaigns 2–18). A map is plain data consumed by the sim (nav
// grid, water, objectives) and by the view (terrain mesh, buildings, forests, structures, markers).
import { RNG } from '../core/Random.js';

const PALETTES = {
  nordic: ['#c9a27a', '#d8c39a', '#b5654a', '#e2d6bf', '#9fa7a8', '#c48a5c', '#efe4cf', '#8e6f5c', '#d4b483', '#a35d4b', '#bfc8c4', '#e6c9a8'],
  harbour: ['#b5654a', '#e3c77d', '#e8e2d2', '#8a3b2e', '#d9a441', '#f0ead8', '#c75b39', '#6f8f9b'],
  industrial: ['#7d858c', '#9aa0a5', '#6b7178', '#a9a18f', '#8c7b65', '#5d6670'],
  danish: ['#d9a441', '#c75b39', '#e8d8b0', '#7f9c8c', '#b5654a', '#e6c9a8', '#4d7a8a', '#efe4cf'],
  finnish: ['#e9e4d8', '#d6c9a8', '#a9b4b8', '#c2a77f', '#eadfc8', '#8e9aa0'],
  wood: ['#8a3b2e', '#a34a32', '#c9a24a', '#e8e2d2', '#5b6f7a', '#7b4a2e'],
};

export class MapBuilder {
  constructor({ id, name, country, w = 240, h = 240, theme = 'snow', seed = 1, palette = 'nordic', night = false }) {
    this.rng = new RNG(seed);
    this.palette = PALETTES[palette] || PALETTES.nordic;
    this.map = {
      id, name, country, kind: 'operation', theme, night,
      bounds: { minX: -w / 2, minZ: -h / 2, w, h },
      roads: [], blocks: [], buildings: [], obstacles: [], lateObstacles: [], props: [], decor: [], signs: [],
      water: [], land: [], waterFns: [], bridges: [], trees: [], rocks: [], structures: [], areas: [], spawns: [],
      civSpots: {}, deploy: {}, routes: {}, observation: [], piers: [], labels: [],
    };
  }
  get b() { return this.map.bounds; }

  // ----- terrain -----
  waterRect(x0, z0, x1, z1) { this.map.water.push({ x0, z0, x1, z1 }); return this; }
  // Arbitrary water shape: fn(x, z) → true where there is water. Combined with OR.
  waterFn(fn) { this.map.waterFns.push(fn); return this; }
  landRect(x0, z0, x1, z1) { this.map.land.push({ x0, z0, x1, z1 }); return this; }
  isWater(x, z) {
    const m = this.map;
    for (const l of m.land) if (x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1) return false;
    for (const r of m.water) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return true;
    for (const f of m.waterFns) if (f(x, z)) return true;
    return false;
  }
  // Wavy coastline: water on one side of a noisy line. side: 'n' | 's' | 'e' | 'w'; at = coordinate.
  coast(side, at, amp = 6, freq = 0.035, seed = 1) {
    const n = (t) => Math.sin(t * freq + seed) * amp + Math.sin(t * freq * 2.7 + seed * 3) * amp * 0.35;
    const f = {
      n: (x, z) => z < at + n(x), s: (x, z) => z > at + n(x), w: (x, z) => x < at + n(z), e: (x, z) => x > at + n(z),
    }[side];
    return this.waterFn(f);
  }
  // Bridge deck: land over water, railings along the long sides. axis 'x' = runs along X.
  bridge(x0, z0, x1, z1, axis = 'x', name = null) {
    this.landRect(x0, z0, x1, z1);
    const m = this.map;
    if (axis === 'x') { m.lateObstacles.push({ x0, z0: z0 - 0.6, x1, z1: z0 }); m.lateObstacles.push({ x0, z0: z1, x1, z1: z1 + 0.6 }); }
    else { m.lateObstacles.push({ x0: x0 - 0.6, z0, x1: x0, z1 }); m.lateObstacles.push({ x0: x1, z0, x1: x1 + 0.6, z1 }); }
    m.bridges.push({ x0, z0, x1, z1, axis, name });
    return this;
  }
  pier(x0, z0, x1, z1) { this.landRect(x0, z0, x1, z1); this.map.piers.push({ x0, z0, x1, z1 }); return this; }

  // ----- roads & buildings -----
  road(x0, z0, x1, z1, name = null, main = false) {
    const dir = x1 - x0 >= z1 - z0 ? 'ew' : 'ns';
    this.map.roads.push({ x0, z0, x1, z1, dir, name, main });
    return this;
  }
  // Polyline road for countryside (visual only; vehicles drive anywhere that is open).
  path(points, width = 7, name = null) { this.map.roads.push({ poly: points, width, name }); return this; }
  building(x0, z0, x1, z1, o = {}) {
    if (x1 - x0 < 2 || z1 - z0 < 2) return null;
    const r = this.rng;
    const b = {
      x0, z0, x1, z1,
      h: o.h ?? r.float(8, 18), color: o.color ?? r.pick(this.palette),
      roof: o.roof ?? (r.chance(0.4) ? 'pitched' : 'flat'), style: o.style ?? r.pick(['classic', 'classic', 'modern', 'old']),
      name: o.name || null, shop: o.shop ?? null,
    };
    this.map.buildings.push(b);
    return b;
  }
  // A grid of city blocks between roads. Returns the road centre lines.
  city(x0, z0, x1, z1, { block = 44, road = 10, alley = 3, density = 1, shops = [], keepOpen = [], heights = [8, 18] } = {}) {
    const r = this.rng;
    const xs = [], zs = [];
    for (let x = x0; x <= x1 + 0.1; x += block + road) xs.push(x);
    for (let z = z0; z <= z1 + 0.1; z += block + road) zs.push(z);
    for (const x of xs) if (x - road / 2 > x0 - road && x < x1) this.road(x - road / 2, z0, x + road / 2, z1);
    for (const z of zs) if (z < z1) this.road(x0, z - road / 2, x1, z + road / 2);
    const open = (bx0, bz0, bx1, bz1) => keepOpen.some((k) => bx0 < k.x1 && bx1 > k.x0 && bz0 < k.z1 && bz1 > k.z0);
    for (let i = 0; i < xs.length; i++) for (let j = 0; j < zs.length; j++) {
      const bx0 = xs[i] + road / 2, bz0 = zs[j] + road / 2;
      const bx1 = Math.min(bx0 + block, x1), bz1 = Math.min(bz0 + block, z1);
      if (bx1 - bx0 < 8 || bz1 - bz0 < 8) continue;
      this.map.blocks.push({ x0: bx0, z0: bz0, x1: bx1, z1: bz1 });
      const ix0 = bx0 + 2, iz0 = bz0 + 2, ix1 = bx1 - 2, iz1 = bz1 - 2;
      const sx = ix1 - ix0 > 22 ? [ix0 + (ix1 - ix0) * r.float(0.4, 0.6)] : [];
      const sz = iz1 - iz0 > 22 ? [iz0 + (iz1 - iz0) * r.float(0.4, 0.6)] : [];
      const X = [ix0, ...sx, ix1], Z = [iz0, ...sz, iz1];
      for (let a = 0; a < X.length - 1; a++) for (let c = 0; c < Z.length - 1; c++) {
        const lx0 = X[a] + (a > 0 ? alley / 2 : 0), lx1 = X[a + 1] - (a < X.length - 2 ? alley / 2 : 0);
        const lz0 = Z[c] + (c > 0 ? alley / 2 : 0), lz1 = Z[c + 1] - (c < Z.length - 2 ? alley / 2 : 0);
        if (open(lx0, lz0, lx1, lz1) || this.isWater((lx0 + lx1) / 2, (lz0 + lz1) / 2)) continue;
        if (r.next() > density) { this.map.decor.push({ type: 'parking', x: (lx0 + lx1) / 2, z: (lz0 + lz1) / 2, w: lx1 - lx0, d: lz1 - lz0 }); continue; }
        this.building(lx0, lz0, lx1, lz1, { h: r.float(heights[0], heights[1]), shop: shops.length && r.chance(0.35) ? r.pick(shops) : null });
      }
    }
    return { xs, zs };
  }
  // Scattered houses (villages, suburbs).
  village(cx, cz, rad, n, { size = [6, 10], h = [4, 7], avoid = [] } = {}) {
    const r = this.rng;
    let placed = 0;
    for (let k = 0; k < n * 6 && placed < n; k++) {
      const a = r.next() * Math.PI * 2, d = Math.sqrt(r.next()) * rad;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      const w = r.float(size[0], size[1]), dd = r.float(size[0], size[1]);
      const x0 = x - w / 2, z0 = z - dd / 2, x1 = x + w / 2, z1 = z + dd / 2;
      if (this.overlaps(x0 - 3, z0 - 3, x1 + 3, z1 + 3) || avoid.some((q) => x1 > q.x0 && x0 < q.x1 && z1 > q.z0 && z0 < q.z1)) continue;
      if (this.isWater(x0, z0) || this.isWater(x1, z1) || this.isWater(x0, z1) || this.isWater(x1, z0)) continue;
      this.building(x0, z0, x1, z1, { h: r.float(h[0], h[1]), roof: 'pitched', style: 'old' });
      placed++;
    }
    return this;
  }
  overlaps(x0, z0, x1, z1) {
    const m = this.map;
    if (m.buildings.some((b) => x1 > b.x0 && x0 < b.x1 && z1 > b.z0 && z0 < b.z1)) return true;
    if (m.structures.some((s) => s.block && x1 > s.x - s.w / 2 && x0 < s.x + s.w / 2 && z1 > s.z - s.d / 2 && z0 < s.z + s.d / 2)) return true;
    if (m.roads.some((q) => !q.poly && x1 > q.x0 && x0 < q.x1 && z1 > q.z0 && z0 < q.z1)) return true;
    if (m.roads.some((q) => q.poly && polyNear(q.poly, (x0 + x1) / 2, (z0 + z1) / 2, q.width / 2 + Math.max(x1 - x0, z1 - z0) / 2))) return true;
    return false;
  }

  // ----- nature -----
  forest(x0, z0, x1, z1, density = 0.02, { kind = 'pine', avoid = [], block = true } = {}) {
    const r = this.rng;
    const n = Math.round((x1 - x0) * (z1 - z0) * density);
    for (let k = 0; k < n; k++) {
      const x = r.float(x0, x1), z = r.float(z0, z1);
      if (avoid.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1)) continue;
      if (this.isWater(x, z) || this.overlaps(x - 1.5, z - 1.5, x + 1.5, z + 1.5)) continue;
      const s = r.float(0.8, 1.5);
      this.map.trees.push({ x, z, s, kind });
      if (block) this.map.obstacles.push({ x, z, r: 0.45 * s });
    }
    return this;
  }
  rocks(x0, z0, x1, z1, n, { size = [1, 2.6], avoid = [] } = {}) {
    const r = this.rng;
    for (let k = 0; k < n; k++) {
      const x = r.float(x0, x1), z = r.float(z0, z1), s = r.float(size[0], size[1]);
      if (avoid.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1)) continue;
      if (this.isWater(x, z) || this.overlaps(x - s, z - s, x + s, z + s)) continue;
      this.map.rocks.push({ x, z, s });
      this.map.obstacles.push({ x, z, r: s * 0.8 });
    }
    return this;
  }
  // Solid rock mass (mountains / mine walls): blocks movement and sight.
  cliff(x0, z0, x1, z1, h = 14) {
    this.map.buildings.push({ x0, z0, x1, z1, h, color: '#6d6a66', roof: 'flat', style: 'rock' });
    return this;
  }

  // Solid rock mass with carved passages (mines, vaults). Rock is emitted as row strips for the nav grid
  // and as instanced boxes for rendering; tunnels are rectangles [x0, z0, x1, z1].
  carve(x0, z0, x1, z1, tunnels, { cell = 2, h = 12 } = {}) {
    for (let z = z0; z < z1; z += cell) {
      const za = z, zb = Math.min(z1, z + cell);
      const open = tunnels.filter((t) => t[1] < zb && t[3] > za).map((t) => [Math.max(x0, t[0]), Math.min(x1, t[2])]).sort((a, c) => a[0] - c[0]);
      let cur = x0;
      const emit = (a, c) => { if (c - a > 0.01) { this.map.obstacles.push({ x0: a, z0: za, x1: c, z1: zb }); this.map.rockRects = this.map.rockRects || []; this.map.rockRects.push({ x0: a, z0: za, x1: c, z1: zb, h }); } };
      for (const [a, c] of open) { if (a > cur) emit(cur, a); cur = Math.max(cur, c); }
      if (cur < x1) emit(cur, x1);
    }
    this.map.tunnels = (this.map.tunnels || []).concat(tunnels);
    return this;
  }

  // ----- gameplay markup -----
  // Objective structure. block=true makes it solid (units walk around; the infected attack its walls).
  structure(id, model, x, z, o = {}) {
    const s = { id, model, x, z, w: o.w ?? 6, d: o.d ?? 6, hp: o.hp ?? 3000, name: o.name || model, label: o.label || o.name || model, block: o.block ?? true, yaw: o.yaw || 0, supply: o.supply || 0, heal: o.heal || 0, invulnerable: !!o.invulnerable, attract: !!o.attract, country: o.country || this.map.country, h: o.h, color: o.color };
    this.map.structures.push(s);
    if (s.block) this.map.obstacles.push({ x0: x - s.w / 2, z0: z - s.d / 2, x1: x + s.w / 2, z1: z + s.d / 2 });
    return s;
  }
  // Named objective areas (circles or rectangles). Rendered as ground markers and minimap outlines.
  area(id, x, z, r, label = null, o = {}) { this.map.areas.push({ id, x, z, r, label, kind: o.kind || 'obj', color: o.color }); return this; }
  areaRect(id, x0, z0, x1, z1, label = null, o = {}) { this.map.areas.push({ id, x: (x0 + x1) / 2, z: (z0 + z1) / 2, x0, z0, x1, z1, label, kind: o.kind || 'obj', color: o.color }); return this; }
  spawn(id, x, z) { this.map.spawns.push({ id, x, z }); return this; }
  civ(tag, pts) { (this.map.civSpots[tag] ||= []).push(...pts.map(([x, z]) => ({ x, z }))); return this; }
  deploy(country, x, z, yaw = 0) { this.map.deploy[country] = { x, z, yaw }; return this; }
  route(id, pts) { this.map.routes[id] = pts.map(([x, z]) => ({ x, z })); return this; }
  prop(type, x, z, rot = 0, tag = null, o = null) { this.map.props.push({ type, x, z, rot, tag, o }); return this; }
  decor(type, x, z, o = {}) { this.map.decor.push({ type, x, z, ...o }); return this; }
  label(text, x, z) { this.map.labels.push({ text, x, z }); return this; }
  observe(x, z, r) { this.map.observation.push({ x, z, r }); return this; }

  done({ fieldMaxDist, zombiesSwim } = {}) {
    const m = this.map;
    if (m.waterFns.length) { const fns = m.waterFns; m.waterFn = (x, z) => fns.some((f) => f(x, z)); }
    const inside = (x, z, mg = 0.3) => m.buildings.some((b) => x > b.x0 - mg && x < b.x1 + mg && z > b.z0 - mg && z < b.z1 + mg);
    m.decor = m.decor.filter((d) => d.type === 'parking' || !inside(d.x, d.z));
    for (const k in m.civSpots) m.civSpots[k] = m.civSpots[k].filter((p) => !inside(p.x, p.z, 0.6));
    if (fieldMaxDist) m.fieldMaxDist = fieldMaxDist;
    if (zombiesSwim) m.zombiesSwim = true;
    m.isWaterAt = (x, z) => this.isWater(x, z);
    return m;
  }
}

function polyNear(pts, x, z, r) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const px = ax + dx * t, pz = az + dz * t;
    if ((x - px) ** 2 + (z - pz) ** 2 < r * r) return true;
  }
  return false;
}
