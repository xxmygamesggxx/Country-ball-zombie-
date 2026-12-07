// Uniform bucket grid for neighbour queries (separation, target acquisition, noise).
export class SpatialHash {
  constructor(minX, minZ, w, h, cs = 4) {
    this.minX = minX; this.minZ = minZ; this.cs = cs;
    this.cols = Math.ceil(w / cs); this.rows = Math.ceil(h / cs);
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
  }
  clear() { for (const c of this.cells) c.length = 0; }
  _i(x, z) {
    const cx = Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.minX) / this.cs)));
    const cz = Math.min(this.rows - 1, Math.max(0, Math.floor((z - this.minZ) / this.cs)));
    return cz * this.cols + cx;
  }
  insert(e) { this.cells[this._i(e.x, e.z)].push(e); }
  query(x, z, r, out = [], filter = null) {
    out.length = 0;
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor((x - r - this.minX) / this.cs)), x1 = Math.min(this.cols - 1, Math.floor((x + r - this.minX) / this.cs));
    const z0 = Math.max(0, Math.floor((z - r - this.minZ) / this.cs)), z1 = Math.min(this.rows - 1, Math.floor((z + r - this.minZ) / this.cs));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      for (const e of this.cells[j * this.cols + i]) {
        const dx = e.x - x, dz = e.z - z;
        if (dx * dx + dz * dz <= r2 && (!filter || filter(e))) out.push(e);
      }
    }
    return out;
  }
}
