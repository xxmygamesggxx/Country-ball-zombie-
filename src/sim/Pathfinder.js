// A* pathfinding on the nav grid (8-way, no corner cutting) with path smoothing.
// Modes: 'foot' (infantry, may climb barricades), 'veh' (wheeled/tracked vehicles: need `k` cells of
// clearance, avoid barricades), 'tank' (heavy vehicles: clearance, push through barricades),
// 'boat' (water only, clearance k).
import { MinHeap } from '../core/Heap.js';

const SQ2 = Math.SQRT2;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ2], [1, -1, SQ2], [-1, 1, SQ2], [-1, -1, SQ2]];

export class Pathfinder {
  constructor(grid) {
    this.g = grid;
    this.gScore = new Float64Array(grid.n);
    this.parent = new Int32Array(grid.n);
    this.seen = new Uint32Array(grid.n);
    this.closed = new Uint32Array(grid.n);
    this.gen = 0;
    this.heap = new MinHeap(4096);
    this.stats = { calls: 0, expanded: 0 };
  }

  // Returns smoothed array of {x,z} world waypoints, or null.
  find(sx, sz, tx, tz, opts = {}) {
    const g = this.g;
    const mode = opts.mode || 'foot', k = opts.k || 1, radius = opts.radius ?? 0.4;
    const barricadeCost = mode === 'tank' ? 10 : opts.barricadeCost ?? 3;
    const maxExpand = opts.maxExpand ?? 60000;
    this.stats.calls++;
    const s = g.nearestMode(sx, sz, mode, k, 6) || g.nearestMode(sx, sz, mode, 1, 16);
    const t = g.nearestMode(tx, tz, mode, k, 18);
    if (!s || !t) return null;
    const exactTarget = g.passableAt(tx, tz, mode, k) ? { x: tx, z: tz } : t;
    const scx = g.cx(s.x), scz = g.cz(s.z), tcx = g.cx(t.x), tcz = g.cz(t.z);
    const start = g.idx(scx, scz), goal = g.idx(tcx, tcz);
    if (start === goal) return [exactTarget];

    const gen = ++this.gen;
    const heap = this.heap; heap.clear();
    const G = this.gScore, P = this.parent, seen = this.seen, closed = this.closed;
    const W = g.w, H = g.h;
    const pass = (nx, nz) => nx >= 0 && nz >= 0 && nx < W && nz < H && g.passable(nz * W + nx, mode, k);
    G[start] = 0; P[start] = -1; seen[start] = gen;
    const h = (cx, cz) => { const dx = Math.abs(cx - tcx), dz = Math.abs(cz - tcz); return (dx + dz) + (SQ2 - 2) * Math.min(dx, dz); };
    heap.push(h(scx, scz), start);
    let found = false, expanded = 0;
    while (heap.size > 0) {
      const cur = heap.pop();
      if (closed[cur] === gen) continue;
      closed[cur] = gen;
      if (cur === goal) { found = true; break; }
      if (++expanded > maxExpand) break;
      const cx = cur % W, cz = (cur / W) | 0;
      for (let j = 0; j < 8; j++) {
        const d = DIRS[j];
        const nx = cx + d[0], nz = cz + d[1];
        if (!pass(nx, nz) && nz * W + nx !== start) continue;
        if (j >= 4 && (!pass(cx + d[0], cz) || !pass(cx, cz + d[1]))) continue;
        const ni = nz * W + nx;
        if (closed[ni] === gen) continue;
        let cost = d[2];
        if (g.barricade[ni] !== 0 && mode !== 'boat') cost += barricadeCost;
        const ng = G[cur] + cost;
        if (seen[ni] !== gen || ng < G[ni]) {
          seen[ni] = gen; G[ni] = ng; P[ni] = cur;
          heap.push(ng + h(nx, nz), ni);
        }
      }
    }
    this.stats.expanded += expanded;
    if (!found) return null;
    const cells = [];
    for (let c = goal; c !== -1; c = P[c]) cells.push(c);
    cells.reverse();
    const pts = cells.map((c) => ({ x: g.centerX(c % W), z: g.centerZ((c / W) | 0) }));
    pts[pts.length - 1] = exactTarget;
    pts[0] = { x: sx, z: sz };
    return this.smooth(pts, mode, k, radius);
  }

  // Greedy string pulling using line of sight.
  smooth(pts, mode = 'foot', k = 1, radius = 0.4) {
    if (pts.length <= 2) return pts.slice(1);
    const out = [];
    let anchor = 0;
    while (anchor < pts.length - 1) {
      let next = anchor + 1;
      const lim = Math.min(pts.length - 1, anchor + 80);
      for (let j = lim; j > anchor + 1; j--) {
        if (this.clearLine(pts[anchor], pts[j], mode, k, radius)) { next = j; break; }
      }
      out.push(pts[next]);
      anchor = next;
    }
    return out;
  }
  // Wider check (offsets either side) so smoothed paths do not clip corners.
  clearLine(a, b, mode = 'foot', k = 1, radius = 0.4) {
    const g = this.g;
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
    const ox = (-dz / L) * radius, oz = (dx / L) * radius;
    if (mode === 'foot') {
      const ok = (x0, z0, x1, z1) => g.lineClear(x0, z0, x1, z1, 'foot', 1);
      return ok(a.x, a.z, b.x, b.z) && ok(a.x + ox, a.z + oz, b.x + ox, b.z + oz) && ok(a.x - ox, a.z - oz, b.x - ox, b.z - oz);
    }
    return g.lineClear(a.x, a.z, b.x, b.z, mode, k);
  }
}
