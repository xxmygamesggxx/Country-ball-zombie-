// Multi-source Dijkstra "scent" field toward humans. Every zombie follows the gradient, so hundreds of
// zombies navigate around buildings for the cost of one search. Barricades are traversable at high
// cost: zombies route around them when possible (surrounding the defenders), otherwise they break through.
import { MinHeap } from '../core/Heap.js';

const SQ2 = Math.SQRT2;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ2], [1, -1, SQ2], [-1, 1, SQ2], [-1, -1, SQ2]];

export class FlowField {
  constructor(grid) {
    this.g = grid;
    this.dist = new Float64Array(grid.n).fill(Infinity);
    this.heap = new MinHeap(8192);
    this.barricadeCost = 14;
    this.maxDist = 220;
  }

  compute(sources) {
    const g = this.g, D = this.dist, heap = this.heap, W = g.w;
    D.fill(Infinity);
    heap.clear();
    for (const s of sources) {
      const i = g.indexAt(s.x, s.z);
      if (i < 0 || g.zblock[i]) continue;
      const v = s.bias || 0;
      if (v < D[i]) { D[i] = v; heap.push(v, i); }
    }
    while (heap.size > 0) {
      const cur = heap.pop();
      const dcur = heap.lastPri;
      if (dcur > D[cur]) continue;
      if (dcur > this.maxDist) break;
      const cx = cur % W, cz = (cur / W) | 0;
      for (let k = 0; k < 8; k++) {
        const d = DIRS[k];
        const nx = cx + d[0], nz = cz + d[1];
        if (nx < 0 || nz < 0 || nx >= W || nz >= g.h) continue;
        if (g.zblock[nz * W + nx]) continue;
        // diagonals require both orthogonal cells to be fully open (static and barricade)
        if (k >= 4 && (g.isZBlocked(cx + d[0], cz) || g.isZBlocked(cx, cz + d[1]))) continue;
        const ni = nz * W + nx;
        let nd = dcur + d[2];
        if (g.barricade[ni] !== 0) nd += this.barricadeCost;
        else if (g.water[ni]) nd += 0.8; // wading along the sea bed is slower
        if (nd < D[ni]) { D[ni] = nd; heap.push(nd, ni); }
      }
    }
  }

  // Best neighbouring cell to step into from world position. Returns cell index or -1.
  bestStep(x, z) {
    const g = this.g, D = this.dist;
    const cx = g.cx(x), cz = g.cz(z);
    if (!g.inb(cx, cz)) return -1;
    const here = g.idx(cx, cz);
    let best = -1, bd = D[here];
    for (let k = 0; k < 8; k++) {
      const d = DIRS[k];
      const nx = cx + d[0], nz = cz + d[1];
      if (!g.inb(nx, nz) || g.zblock[g.idx(nx, nz)]) continue;
      if (k >= 4 && (g.isZBlocked(cx + d[0], cz) || g.isZBlocked(cx, cz + d[1]))) continue;
      const ni = g.idx(nx, nz);
      const v = D[ni] + (k >= 4 ? 0.01 : 0);
      if (v < bd) { bd = v; best = ni; }
    }
    return best;
  }
  valueAt(x, z) { const i = this.g.indexAt(x, z); return i < 0 ? Infinity : this.dist[i]; }
}
