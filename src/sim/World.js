// The simulation world: owns entities, navigation, combat rules and the infection/reanimation cycle.
// It knows nothing about rendering; views and UI subscribe to `world.events`.
import { EventBus } from '../core/EventBus.js';
import { RNG } from '../core/Random.js';
import { dist, dist2, yawTo } from '../core/math.js';
import { DIFFICULTY } from '../data/difficulty.js';
import { PROPS } from '../data/props.js';
import { Grid } from './Grid.js';
import { Pathfinder } from './Pathfinder.js';
import { FlowField } from './FlowField.js';
import { SpatialHash } from './SpatialHash.js';
import { Human, Zombie, Barricade, Structure } from './Entities.js';
import { updateControllable } from './HumanAI.js';
import { updateZombie } from './ZombieAI.js';
import { updateCivilian } from './CivilianAI.js';

export class World {
  constructor({ map, seed = 1, difficulty = 'normal' }) {
    this.events = new EventBus();
    this.rng = new RNG(seed);
    this.map = map;
    this.diff = DIFFICULTY[difficulty] || DIFFICULTY.normal;
    const B = map.bounds;
    this.grid = new Grid(B.minX, B.minZ, B.w, B.h, 1);
    for (const b of map.buildings) this.grid.blockRect(b.x0, b.z0, b.x1, b.z1);
    for (const o of map.obstacles || []) {
      if (o.r) this.grid.blockCircle(o.x, o.z, o.r); else this.grid.blockRect(o.x0, o.z0, o.x1, o.z1);
    }
    this.pathfinder = new Pathfinder(this.grid);
    this.field = new FlowField(this.grid);
    this.zHash = new SpatialHash(B.minX, B.minZ, B.w, B.h, 4);
    this.hHash = new SpatialHash(B.minX, B.minZ, B.w, B.h, 4);
    this.humans = []; this.zombies = []; this.corpses = []; this.barricades = []; this.structures = [];
    this.barricadeById = new Map();
    this.time = 0; this.fieldT = 0; this.fieldDirty = true;
    this.safeZone = null; this.shelterPoint = null; this.fallbackPoint = null;
    this.resources = { barrierKits: 0 };
    this.stats = { zombiesKilled: 0, officersLost: 0, civiliansLost: 0, rescued: 0, converted: 0, shotsFired: 0 };
    this.cheats = { godMode: false };
    this._tmp = []; this._tmp2 = [];
    this.structuresAttract = false;
  }

  // ---------- spawning ----------
  spawnHuman(typeId, x, z, opts = {}) {
    const h = new Human(typeId, x, z, opts);
    this.humans.push(h);
    this.events.emit('humanSpawned', { unit: h });
    return h;
  }
  spawnZombie(typeId, x, z, opts = {}) {
    const zz = new Zombie(typeId, x, z, { ...opts, diff: this.diff, rand: this.rng.next() });
    this.zombies.push(zz);
    this.events.emit('zombieSpawned', { zombie: zz });
    return zz;
  }
  addBarricade(propId, x, z, rot, opts = {}) {
    const b = new Barricade(propId, x, z, rot, opts);
    b.placedByPlayer = !!opts.player;
    this.barricades.push(b);
    this.barricadeById.set(b.id, b);
    this.stampBarricade(b);
    this.events.emit('barricadeAdded', { barricade: b });
    return b;
  }
  addStructure(name, x, z, hp, opts) {
    const s = new Structure(name, x, z, hp, opts);
    this.structures.push(s);
    return s;
  }

  // ---------- barricade occupancy ----------
  stampBarricade(b) {
    const g = this.grid;
    g.obbCells(b.x, b.z, b.w, b.d, b.yaw, b.cells);
    b.cells = b.cells.filter((i) => !g.blocked[i]);
    for (const i of b.cells) if (g.barricade[i] === 0) g.barricade[i] = b.id;
    b.stamped = true; g.version++; this.fieldDirty = true;
    // push zombies out of newly blocked cells
    for (const zz of this.zombies) {
      const i = g.indexAt(zz.x, zz.z);
      if (i >= 0 && g.barricade[i] === b.id) { const p = g.nearestFree(zz.x, zz.z, true, 5); if (p) { zz.x = p.x; zz.z = p.z; } }
    }
  }
  unstampBarricade(b) {
    const g = this.grid;
    for (const i of b.cells) if (g.barricade[i] === b.id) g.barricade[i] = 0;
    b.cells = []; b.stamped = false; g.version++; this.fieldDirty = true;
    // other barricades may have overlapped these cells — re-stamp them
    for (const o of this.barricades) if (o !== b && o.alive && o.stamped) for (const i of o.cells) if (g.barricade[i] === 0) g.barricade[i] = o.id;
  }
  damageBarricade(b, dmg, attacker) {
    if (!b.alive) return;
    b.hp -= dmg; b.anim.hit = 0.25;
    this.events.emit('barricadeHit', { barricade: b, attacker });
    if (b.hp <= 0) {
      b.hp = 0; b.alive = false;
      this.unstampBarricade(b);
      this.barricadeById.delete(b.id);
      if (b.carrier) { b.carrier.carrying = null; b.carrier.inVehicle = false; }
      this.events.emit('barricadeDestroyed', { barricade: b });
    }
  }
  damageStructure(s, dmg, attacker) {
    if (!s.alive) return;
    s.hp -= dmg; s.anim.hit = 0.25;
    this.events.emit('structureHit', { structure: s, attacker });
    if (s.hp <= 0) { s.hp = 0; s.alive = false; this.events.emit('structureDestroyed', { structure: s }); }
  }

  // Can a prop be placed here? (≥80% of its footprint on open ground, inside the map)
  canPlace(propId, x, z, rot, ignore = null) {
    const def = PROPS[propId];
    const cells = this.grid.obbCells(x, z, def.w, def.d, rot, []);
    if (!cells.length) return false;
    let bad = 0;
    for (const i of cells) {
      if (this.grid.blocked[i]) bad++;
      else { const o = this.grid.barricade[i]; if (o && (!ignore || o !== ignore.id)) bad += 0.6; }
    }
    const B = this.map.bounds;
    if (x < B.minX + 2 || z < B.minZ + 2 || x > B.minX + B.w - 2 || z > B.minZ + B.h - 2) return false;
    return bad / cells.length <= 0.2;
  }
  dropProp(h, prop, x, z, rot) {
    prop.x = x; prop.z = z; prop.yaw = rot; prop.carrier = null; prop.placedByPlayer = true;
    h.carrying = null;
    this.stampBarricade(prop);
    if (h.inVehicle) {
      h.inVehicle = false;
      const side = prop.w / 2 + 0.9;
      const p = this.grid.nearestFree(x - Math.cos(rot) * side, z + Math.sin(rot) * side) || { x, z };
      h.x = p.x; h.z = p.z;
    }
    this.events.emit('propPlaced', { unit: h, prop });
    this.setIdle(h);
  }

  // ---------- queries ----------
  findZombieTarget(h, range) {
    const list = this.zHash.query(h.x, h.z, range, this._tmp);
    list.sort((a, b) => dist2(h.x, h.z, a.x, a.z) - dist2(h.x, h.z, b.x, b.z));
    let checks = 0;
    for (const z of list) {
      if (!z.alive) continue;
      if (this.grid.los(h.x, h.z, z.x, z.z)) return z;
      if (++checks > 5) break;
    }
    return null;
  }
  findZombieNear(x, z, r) {
    const list = this.zHash.query(x, z, r, this._tmp2);
    let best = null, bd = Infinity;
    for (const zz of list) {
      if (!zz.alive || zz.state === 'rising') continue;
      const d = dist2(x, z, zz.x, zz.z);
      if (d < bd) { bd = d; best = zz; }
    }
    return best;
  }
  findPrey(z) {
    const list = this.hHash.query(z.x, z.z, z.sight, this._tmp2);
    let best = null, bd = Infinity;
    for (const h of list) {
      if (!h.alive || h.hidden || h.inVehicle) continue;
      const d = dist2(z.x, z.z, h.x, h.z);
      if (d < bd && (d < 4 || this.grid.los(z.x, z.z, h.x, h.z))) { bd = d; best = h; }
    }
    return best;
  }
  findRescuer(c) {
    const list = this.hHash.query(c.x, c.z, 6.5, this._tmp2);
    for (const h of list) if (h.alive && h.controllable && !h.inVehicle && this.grid.los(c.x, c.z, h.x, h.z)) return h;
    return null;
  }
  inSafeZone(x, z) {
    const s = this.safeZone;
    return !!s && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1;
  }
  controllables() { return this.humans.filter((h) => h.alive && h.controllable); }

  noise(x, z, r) {
    const list = this.zHash.query(x, z, r, this._tmp2);
    for (const zz of list) if (!zz.aggro) { zz.aggro = true; this.events.emit('zombieAlerted', { zombie: zz }); }
  }

  // ---------- combat ----------
  damageZombie(z, dmg, by) {
    if (!z.alive) return;
    z.hp -= dmg; z.anim.hit = 0.2; z.aggro = true;
    if (z.hp <= 0) this.killZombie(z, by);
  }
  killZombie(z, by) {
    if (!z.alive) return;
    z.alive = false; z.hp = 0;
    this.stats.zombiesKilled++;
    if (by) by.kills = (by.kills || 0) + 1;
    this.events.emit('zombieKilled', { zombie: z, by });
  }
  damageHuman(h, dmg, by) {
    if (!h.alive || h.invulnerable || (this.cheats.godMode && h.controllable)) return;
    h.hp -= dmg; h.anim.hit = 0.25;
    this.events.emit('humanHit', { unit: h, by });
    if (!h.infected && h.hp > 0 && this.rng.next() < this.diff.infectChance) this.infect(h);
    if (h.hp <= 0) this.killHuman(h, 'bite');
  }
  infect(h, t) {
    if (h.infected) return;
    h.infected = true;
    h.infectT = t ?? (40 + this.rng.next() * 35);
    h.infectMax = h.infectT;
    this.events.emit('humanInfected', { unit: h });
  }
  killHuman(h, cause) {
    if (!h.alive) return;
    h.alive = false; h.hp = 0; h.state = 'dead'; h.vx = 0; h.vz = 0; h.path = null;
    if (h.carrying) { const p = h.carrying; this.dropProp(h, p, p.x, p.z, p.yaw); }
    if (h.order && h.order.type === 'build' && !h.order.kitUsed) this.resources.barrierKits++;
    h.inVehicle = false; h.carrying = null;
    h.deadT = this.diff.reanimateDelay * (0.85 + this.rng.next() * 0.3);
    h.cause = cause;
    if (h.controllable) this.stats.officersLost++; else this.stats.civiliansLost++;
    this.corpses.push(h);
    this.events.emit('humanDied', { unit: h, cause });
  }
  reanimate(h) {
    h.removed = true;
    const z = this.spawnZombie('walker', h.x, h.z, { rising: true, from: h, aggro: true, yaw: h.yaw });
    this.stats.converted++;
    this.events.emit('humanReanimated', { human: h, zombie: z });
    return z;
  }
  rescueCivilian(c) {
    c.state = 'rescued'; c.alive = false; c.removed = true;
    this.stats.rescued++;
    this.events.emit('civilianRescued', { civilian: c });
  }

  // ---------- orders ----------
  setPath(e, x, z) {
    e.path = this.pathfinder.find(e.x, e.z, x, z);
    e.pathIdx = 0;
    return !!e.path;
  }
  setIdle(h) {
    this.cancelOrder(h);
    h.order = { type: 'idle', x: h.x, z: h.z }; h.path = null; h.vx = 0; h.vz = 0;
    this.events.emit('orderChanged', { unit: h });
  }
  cancelOrder(h) {
    const o = h.order;
    if (!o) return;
    if (o.type === 'build' && !o.kitUsed) { this.resources.barrierKits++; o.kitUsed = true; }
    if (o.type === 'haul' && o.prop && o.prop.reserved === h && o.phase === 'toProp') o.prop.reserved = null;
  }
  issue(h, order) {
    if (!h.alive || !h.controllable) return false;
    if (h.carrying) return false; // finish the haul first
    this.cancelOrder(h);
    h.order = order; h.path = null; h.repathT = 0; h.stuck.n = 0;
    switch (order.type) {
      case 'move': case 'attackMove': case 'retreat':
        this.setPath(h, order.x, order.z); break;
      case 'defend': case 'guard':
        this.setPath(h, order.x, order.z); break;
      case 'hold': h.vx = 0; h.vz = 0; break;
      case 'haul': order.phase = 'toProp'; order.prop.reserved = h; this.setPath(h, order.prop.x, order.prop.z); break;
      case 'build':
        if (this.resources.barrierKits <= 0) { this.setIdle(h); return false; }
        this.resources.barrierKits--; order.phase = 'go'; order.kitUsed = false;
        this.setPath(h, order.tx, order.tz); break;
    }
    this.events.emit('orderChanged', { unit: h });
    return true;
  }
  // Group orders: spread units into a formation around the destination.
  formationSlots(units, x, z) {
    const n = units.length;
    if (n === 1) return [{ x, z }];
    let cx = 0, cz = 0;
    for (const u of units) { cx += u.x; cz += u.z; }
    cx /= n; cz /= n;
    const yaw = yawTo(x - cx, z - cz);
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
    const cols = Math.ceil(Math.sqrt(n * 1.6)), sp = 1.5;
    const slots = [];
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      const ox = (c - (cols - 1) / 2) * sp, oz = -r * sp;
      let px = x + rx * ox + fx * oz, pz = z + rz * ox + fz * oz;
      if (this.grid.blockedAt(px, pz)) { const p = this.grid.nearestFree(px, pz) || { x, z }; px = p.x; pz = p.z; }
      slots.push({ x: px, z: pz });
    }
    // greedy assignment: each slot to the closest remaining unit
    const remaining = units.slice(), out = new Map();
    for (const s of slots) {
      let bi = 0, bd = Infinity;
      remaining.forEach((u, i) => { const d = dist2(u.x, u.z, s.x, s.z); if (d < bd) { bd = d; bi = i; } });
      out.set(remaining[bi], s); remaining.splice(bi, 1);
    }
    return units.map((u) => out.get(u));
  }
  orderGroup(units, type, x, z, extra = {}) {
    units = units.filter((u) => u.alive && u.controllable && !u.carrying);
    const slots = this.formationSlots(units, x, z);
    units.forEach((u, i) => this.issue(u, { type, x: slots[i].x, z: slots[i].z, ...extra }));
    return units.length;
  }

  // ---------- main update ----------
  update(dt) {
    this.time += dt;
    // spatial hashes
    this.zHash.clear(); this.hHash.clear();
    for (const z of this.zombies) if (z.alive) this.zHash.insert(z);
    for (const h of this.humans) if (h.alive) this.hHash.insert(h);

    // zombie scent field
    this.fieldT -= dt;
    if (this.fieldT <= 0 || (this.fieldDirty && this.fieldT < 0.35)) {
      this.fieldT = 0.5; this.fieldDirty = false;
      const src = [];
      for (const h of this.humans) if (h.alive && !h.hidden && !h.inVehicle) src.push(h);
      if (this.structuresAttract) for (const s of this.structures) if (s.alive) src.push({ x: s.x, z: s.z, bias: 3 });
      this.field.compute(src);
    }

    for (const h of this.humans) {
      if (!h.alive) continue;
      if (h.infected) {
        h.infectT -= dt;
        if (h.infectT <= 0) { this.killHuman(h, 'infection'); continue; }
      }
      if (h.controllable) updateControllable(this, h, dt);
      else updateCivilian(this, h, dt);
      for (const k in h.anim) if (h.anim[k] > 0) h.anim[k] -= dt;
    }
    for (const z of this.zombies) {
      if (!z.alive) continue;
      updateZombie(this, z, dt);
      if (z.anim.attack > 0) z.anim.attack -= dt;
      if (z.anim.hit > 0) z.anim.hit -= dt;
    }
    this.integrate(dt);

    // corpses → reanimation
    for (const c of this.corpses) {
      if (c.removed) continue;
      c.deadT -= dt;
      if (c.deadT <= 1.8 && !c.turning) { c.turning = true; this.events.emit('humanTurning', { unit: c }); }
      if (c.deadT <= 0) this.reanimate(c);
    }
    for (const b of this.barricades) if (b.anim.hit > 0) b.anim.hit -= dt;
    for (const s of this.structures) if (s.anim.hit > 0) s.anim.hit -= dt;

    // cleanup
    if (this.humans.some((h) => !h.alive)) this.humans = this.humans.filter((h) => h.alive);
    if (this.zombies.some((z) => !z.alive)) this.zombies = this.zombies.filter((z) => z.alive);
    if (this.corpses.some((c) => c.removed)) this.corpses = this.corpses.filter((c) => !c.removed);
    if (this.barricades.some((b) => !b.alive)) this.barricades = this.barricades.filter((b) => b.alive);
  }

  integrate(dt) {
    const g = this.grid;
    const movers = this._movers || (this._movers = []);
    movers.length = 0;
    for (const h of this.humans) if (h.alive && !h.inVehicle) movers.push(h);
    for (const z of this.zombies) if (z.alive && z.state !== 'rising') movers.push(z);
    for (const e of movers) { e.x += e.vx * dt; e.z += e.vz * dt; }

    // separation (soft): zombies push each other; humans are heavier than zombies
    const near = this._near || (this._near = []);
    for (const e of movers) {
      const isZ = e.kind === 'zombie';
      for (const hash of [this.zHash, this.hHash]) {
        hash.query(e.x, e.z, 1.1, near);
        for (const o of near) {
          if (o === e || !o.alive || o.inVehicle || o.state === 'rising') continue;
          const dx = e.x - o.x, dz = e.z - o.z;
          const min = e.radius + o.radius;
          const d2 = dx * dx + dz * dz;
          if (d2 >= min * min) continue;
          const d = Math.sqrt(d2) || 0.01;
          const overlap = (min - d);
          const oIsZ = o.kind === 'zombie';
          let share = 0.5;
          if (isZ && !oIsZ) share = 0.85; else if (!isZ && oIsZ) share = 0.15;
          const k = overlap * share * 0.6;
          e.x += (dx / d) * k; e.z += (dz / d) * k;
        }
      }
    }
    for (const e of movers) this.collide(e, e.kind === 'zombie');
  }

  collide(e, zombie) {
    const g = this.grid;
    const blk = zombie ? (i, j) => g.isZBlocked(i, j) : (i, j) => g.isBlocked(i, j);
    const cx = g.cx(e.x), cz = g.cz(e.z);
    if (blk(cx, cz)) {
      const p = g.nearestFree(e.x, e.z, zombie, 6);
      if (p) { const dx = p.x - e.x, dz = p.z - e.z, L = Math.hypot(dx, dz) || 1; const s = Math.min(L, 0.4) / L; e.x += dx * s; e.z += dz * s; }
      return;
    }
    const r = e.radius;
    for (let j = cz - 1; j <= cz + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      if (!blk(i, j)) continue;
      const x0 = g.minX + i, z0 = g.minZ + j;
      const px = Math.max(x0, Math.min(e.x, x0 + 1)), pz = Math.max(z0, Math.min(e.z, z0 + 1));
      const dx = e.x - px, dz = e.z - pz, d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-9) { const d = Math.sqrt(d2), push = r - d; e.x += (dx / d) * push; e.z += (dz / d) * push; }
    }
  }
}
