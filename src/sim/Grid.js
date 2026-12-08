// Navigation grid. Layers:
//   solid    — walls, rocks, trees: block movement AND line of sight
//   water    — sea / rivers / canals: block walkers and wheeled vehicles, carry boats
//   blocked  — derived "foot" mask (solid | water | static emplacements); used by infantry & vehicles
//   zblock   — static zombie mask (same as blocked, except water when zombies can walk on the sea bed)
//   barricade— dynamic barricade occupancy (entity id)
//   clear    — clearance in cells from the nearest foot obstacle (vehicles need room to fit)
//   wclear   — clearance in cells inside water (boats)
export class Grid {
  constructor(minX, minZ, w, h, cell = 1) {
    this.minX = minX; this.minZ = minZ; this.w = w; this.h = h; this.cell = cell;
    this.n = w * h;
    this.solid = new Uint8Array(this.n);
    this.water = new Uint8Array(this.n);
    this.blocked = new Uint8Array(this.n);      // foot mask (kept in sync by finalize/stamp*)
    this.zblock = new Uint8Array(this.n);
    this.barricade = new Int32Array(this.n);    // barricade entity id occupying the cell (0 = none)
    this.clear = new Uint8Array(this.n);
    this.wclear = new Uint8Array(this.n);
    this.zombiesSwim = false;
    this.version = 0;                           // bumps whenever barricade occupancy changes
  }
  cx(x) { return Math.floor((x - this.minX) / this.cell); }
  cz(z) { return Math.floor((z - this.minZ) / this.cell); }
  idx(cx, cz) { return cz * this.w + cx; }
  inb(cx, cz) { return cx >= 0 && cz >= 0 && cx < this.w && cz < this.h; }
  centerX(cx) { return this.minX + (cx + 0.5) * this.cell; }
  centerZ(cz) { return this.minZ + (cz + 0.5) * this.cell; }
  indexAt(x, z) { const cx = this.cx(x), cz = this.cz(z); return this.inb(cx, cz) ? this.idx(cx, cz) : -1; }

  // ----- authoring (map build time) -----
  forRect(x0, z0, x1, z1, fn) {
    const a = Math.max(0, this.cx(x0 + 0.01)), b = Math.min(this.w - 1, this.cx(x1 - 0.01));
    const c = Math.max(0, this.cz(z0 + 0.01)), d = Math.min(this.h - 1, this.cz(z1 - 0.01));
    for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) fn(this.idx(x, z));
  }
  forCircle(x, z, r, fn) {
    const a = this.cx(x - r), b = this.cx(x + r), c = this.cz(z - r), d = this.cz(z + r);
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
      if (!this.inb(i, j)) continue;
      const dx = this.centerX(i) - x, dz = this.centerZ(j) - z;
      if (dx * dx + dz * dz <= r * r) fn(this.idx(i, j));
    }
  }
  blockRect(x0, z0, x1, z1) { this.forRect(x0, z0, x1, z1, (i) => { this.solid[i] = 1; this.blocked[i] = 1; this.zblock[i] = 1; }); }
  blockCircle(x, z, r) { this.forCircle(x, z, r, (i) => { this.solid[i] = 1; this.blocked[i] = 1; this.zblock[i] = 1; }); }
  waterRect(x0, z0, x1, z1) { this.forRect(x0, z0, x1, z1, (i) => { this.water[i] = 1; }); }
  landRect(x0, z0, x1, z1) { this.forRect(x0, z0, x1, z1, (i) => { this.water[i] = 0; }); }
  // Emplacements (bunkers, gun nests): block movement but not sight, so they can shoot out.
  stampStatic(x, z, r) { this.forCircle(x, z, r, (i) => { this.blocked[i] = 1; this.zblock[i] = 1; }); this.version++; }

  // Derive foot/zombie masks from solid+water and compute clearance maps. Call once after authoring.
  finalize({ zombiesSwim = false } = {}) {
    this.zombiesSwim = zombiesSwim;
    for (let i = 0; i < this.n; i++) {
      const s = this.solid[i] || this.blocked[i];
      this.blocked[i] = s || this.water[i] ? 1 : 0;
      this.zblock[i] = s || (this.water[i] && !zombiesSwim) ? 1 : 0;
      if (this.solid[i]) this.water[i] = 0;
    }
    this.computeClearance(this.clear, (i) => this.blocked[i] === 1);
    this.computeClearance(this.wclear, (i) => this.water[i] === 0 || this.solid[i] === 1);
  }
  // Chebyshev distance transform (two passes). Out-of-bounds counts as an obstacle.
  computeClearance(out, isObstacle) {
    const W = this.w, H = this.h, BIG = 250;
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const i = z * W + x;
      if (isObstacle(i)) { out[i] = 0; continue; }
      let v = Math.min(x + 1, z + 1, BIG);
      if (x > 0) v = Math.min(v, out[i - 1] + 1);
      if (z > 0) { v = Math.min(v, out[i - W] + 1); if (x > 0) v = Math.min(v, out[i - W - 1] + 1); if (x < W - 1) v = Math.min(v, out[i - W + 1] + 1); }
      out[i] = v;
    }
    for (let z = H - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) {
      const i = z * W + x;
      if (out[i] === 0) continue;
      let v = Math.min(out[i], W - x, H - z);
      if (x < W - 1) v = Math.min(v, out[i + 1] + 1);
      if (z < H - 1) { v = Math.min(v, out[i + W] + 1); if (x < W - 1) v = Math.min(v, out[i + W + 1] + 1); if (x > 0) v = Math.min(v, out[i + W - 1] + 1); }
      out[i] = v;
    }
  }

  // ----- queries -----
  // Foot obstacle test (buildings, water, emplacements). Out of bounds counts as blocked.
  isBlocked(cx, cz) { return !this.inb(cx, cz) || this.blocked[this.idx(cx, cz)] === 1; }
  // Zombie-blocked: static or barricade.
  isZBlocked(cx, cz) {
    if (!this.inb(cx, cz)) return true;
    const i = this.idx(cx, cz);
    return this.zblock[i] === 1 || this.barricade[i] !== 0;
  }
  blockedAt(x, z, zombie = false) {
    const cx = this.cx(x), cz = this.cz(z);
    return zombie ? this.isZBlocked(cx, cz) : this.isBlocked(cx, cz);
  }
  isWater(x, z) { const i = this.indexAt(x, z); return i >= 0 && this.water[i] === 1; }
  // Movement predicate for a navigation mode: 'foot', 'veh' (needs clearance k) or 'boat'.
  passable(i, mode, k = 1) {
    if (mode === 'boat') return this.wclear[i] >= k;
    if (mode === 'veh') return this.clear[i] >= k && this.barricade[i] === 0;
    if (mode === 'tank') return this.clear[i] >= k;
    return this.blocked[i] === 0;
  }
  passableAt(x, z, mode, k) { const cx = this.cx(x), cz = this.cz(z); return this.inb(cx, cz) && this.passable(this.idx(cx, cz), mode, k); }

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

  // Line of sight by sampling solid cells (water and emplacements do not block sight).
  // zombie=true also treats barricades as blocking.
  los(x0, z0, x1, z1, zombie = false) {
    const dx = x1 - x0, dz = z1 - z0;
    const d = Math.hypot(dx, dz);
    const steps = Math.ceil(d / 0.4);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const cx = this.cx(x0 + dx * t), cz = this.cz(z0 + dz * t);
      if (!this.inb(cx, cz)) return false;
      const k = this.idx(cx, cz);
      if (this.solid[k] === 1 || (zombie && (this.barricade[k] !== 0 || this.zblock[k] === 1))) return false;
    }
    return true;
  }
  // Sampled straight-line test for a movement mode (path smoothing for vehicles and boats).
  lineClear(x0, z0, x1, z1, mode, k) {
    const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz), steps = Math.ceil(d / 0.5);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (!this.passableAt(x0 + dx * t, z0 + dz * t, mode, k)) return false;
    }
    return true;
  }

  // Nearest free cell centre to a world point (spiral search).
  nearestFree(x, z, zombie = false, maxR = 12) {
    const test = zombie ? (i, j) => this.isZBlocked(i, j) : (i, j) => this.isBlocked(i, j);
    return this.nearestWhere(x, z, (i, j) => !test(i, j), maxR);
  }
  nearestMode(x, z, mode, k, maxR = 14) {
    if (mode === 'foot') return this.nearestFree(x, z, false, maxR);
    return this.nearestWhere(x, z, (i, j) => this.inb(i, j) && this.passable(this.idx(i, j), mode, k), maxR);
  }
  nearestWhere(x, z, ok, maxR = 12) {
    const cx = this.cx(x), cz = this.cz(z);
    if (ok(cx, cz)) return { x, z };
    for (let r = 1; r <= maxR; r++) {
      let best = null, bd = Infinity;
      for (let j = cz - r; j <= cz + r; j++) for (let i = cx - r; i <= cx + r; i++) {
        if (Math.max(Math.abs(i - cx), Math.abs(j - cz)) !== r) continue;
        if (!ok(i, j)) continue;
        const px = this.centerX(i), pz = this.centerZ(j);
        const dd = (px - x) ** 2 + (pz - z) ** 2;
        if (dd < bd) { bd = dd; best = { x: px, z: pz }; }
      }
      if (best) return best;
    }
    return null;
  }
}
