// Navigation grid: static obstacles (buildings) + dynamic barricade occupancy.
export class Grid {
  constructor(minX, minZ, w, h, cell = 1) {
    this.minX = minX; this.minZ = minZ; this.w = w; this.h = h; this.cell = cell;
    this.n = w * h;
    this.blocked = new Uint8Array(this.n);      // 1 = static obstacle
    this.barricade = new Int32Array(this.n);    // barricade entity id occupying the cell (0 = none)
    this.version = 0;                           // bumps whenever barricade occupancy changes
  }
  cx(x) { return Math.floor((x - this.minX) / this.cell); }
  cz(z) { return Math.floor((z - this.minZ) / this.cell); }
  idx(cx, cz) { return cz * this.w + cx; }
  inb(cx, cz) { return cx >= 0 && cz >= 0 && cx < this.w && cz < this.h; }
  centerX(cx) { return this.minX + (cx + 0.5) * this.cell; }
  centerZ(cz) { return this.minZ + (cz + 0.5) * this.cell; }
  indexAt(x, z) { const cx = this.cx(x), cz = this.cz(z); return this.inb(cx, cz) ? this.idx(cx, cz) : -1; }

  blockRect(x0, z0, x1, z1) {
    const a = Math.max(0, this.cx(x0 + 0.01)), b = Math.min(this.w - 1, this.cx(x1 - 0.01));
    const c = Math.max(0, this.cz(z0 + 0.01)), d = Math.min(this.h - 1, this.cz(z1 - 0.01));
    for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) this.blocked[this.idx(x, z)] = 1;
  }
  blockCircle(x, z, r) {
    const a = this.cx(x - r), b = this.cx(x + r), c = this.cz(z - r), d = this.cz(z + r);
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
      if (!this.inb(i, j)) continue;
      const dx = this.centerX(i) - x, dz = this.centerZ(j) - z;
      if (dx * dx + dz * dz <= r * r) this.blocked[this.idx(i, j)] = 1;
    }
  }
  // Static obstacle test (buildings). Out of bounds counts as blocked.
  isBlocked(cx, cz) { return !this.inb(cx, cz) || this.blocked[this.idx(cx, cz)] === 1; }
  // Zombie-blocked: static or barricade.
  isZBlocked(cx, cz) {
    if (!this.inb(cx, cz)) return true;
    const i = this.idx(cx, cz);
    return this.blocked[i] === 1 || this.barricade[i] !== 0;
  }
  blockedAt(x, z, zombie = false) {
    const cx = this.cx(x), cz = this.cz(z);
    return zombie ? this.isZBlocked(cx, cz) : this.isBlocked(cx, cz);
  }

  // Cells covered by an oriented box (yaw rot). Minimum half-extent keeps thin props at least one cell thick.
  obbCells(x, z, w, d, rot, out = []) {
    out.length = 0;
    const c = Math.cos(rot), s = Math.sin(rot);
    const hw = Math.max(w / 2 + 0.15, 0.55), hd = Math.max(d / 2 + 0.15, 0.55);
    const r = Math.hypot(hw, hd);
    const a = this.cx(x - r), b = this.cx(x + r), e = this.cz(z - r), f = this.cz(z + r);
    for (let j = e; j <= f; j++) for (let i = a; i <= b; i++) {
      if (!this.inb(i, j)) continue;
      const dx = this.centerX(i) - x, dz = this.centerZ(j) - z;
      const u = dx * c - dz * s;   // along local X
      const v = dx * s + dz * c;   // along local Z
      if (Math.abs(u) <= hw && Math.abs(v) <= hd) out.push(this.idx(i, j));
    }
    return out;
  }

  // Line of sight by sampling. zombie=true also treats barricades as blocking.
  los(x0, z0, x1, z1, zombie = false) {
    const dx = x1 - x0, dz = z1 - z0;
    const d = Math.hypot(dx, dz);
    const steps = Math.ceil(d / 0.4);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.blockedAt(x0 + dx * t, z0 + dz * t, zombie)) return false;
    }
    return true;
  }

  // Nearest free cell centre to a world point (spiral search).
  nearestFree(x, z, zombie = false, maxR = 12) {
    const cx = this.cx(x), cz = this.cz(z);
    const test = zombie ? (i, j) => this.isZBlocked(i, j) : (i, j) => this.isBlocked(i, j);
    if (!test(cx, cz)) return { x, z };
    for (let r = 1; r <= maxR; r++) {
      let best = null, bd = Infinity;
      for (let j = cz - r; j <= cz + r; j++) for (let i = cx - r; i <= cx + r; i++) {
        if (Math.max(Math.abs(i - cx), Math.abs(j - cz)) !== r) continue;
        if (test(i, j)) continue;
        const px = this.centerX(i), pz = this.centerZ(j);
        const dd = (px - x) ** 2 + (pz - z) ** 2;
        if (dd < bd) { bd = dd; best = { x: px, z: pz }; }
      }
      if (best) return best;
    }
    return null;
  }
}
