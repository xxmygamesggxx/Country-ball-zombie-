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
import { updateControllable, updateConvoy } from './HumanAI.js';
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
    // water: rectangles and/or a function (x,z)=>bool; bridges/piers restore land over water
    for (const r of map.water || []) this.grid.waterRect(r.x0, r.z0, r.x1, r.z1);
    if (map.waterFn) { const g = this.grid; for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) if (map.waterFn(g.centerX(i), g.centerZ(j))) g.water[g.idx(i, j)] = 1; }
    for (const r of map.land || []) this.grid.landRect(r.x0, r.z0, r.x1, r.z1);
    for (const o of map.lateObstacles || []) {
      if (o.r) this.grid.blockCircle(o.x, o.z, o.r); else this.grid.blockRect(o.x0, o.z0, o.x1, o.z1);
    }
    this.grid.finalize({ zombiesSwim: !!map.zombiesSwim });
    this.pathfinder = new Pathfinder(this.grid);
    this.field = new FlowField(this.grid);
    if (map.fieldMaxDist) this.field.maxDist = map.fieldMaxDist;
    // coarse visibility grid (8 m) used for artillery spotting and minimap fog
    this.visCell = 8; this.visW = Math.ceil(B.w / 8); this.visH = Math.ceil(B.h / 8);
    this.vis = new Uint8Array(this.visW * this.visH); this.spotted = []; this.spotT = 0; this.supportT = 0;
    this.impacts = [];
    this.zHash = new SpatialHash(B.minX, B.minZ, B.w, B.h, 4);
    this.hHash = new SpatialHash(B.minX, B.minZ, B.w, B.h, 4);
    this.humans = []; this.zombies = []; this.corpses = []; this.barricades = []; this.structures = [];
    this.barricadeById = new Map();
    this.time = 0; this.fieldT = 0; this.fieldDirty = true;
    this.safeZone = null; this.shelterPoint = null; this.fallbackPoint = null;
    this.resources = { barrierKits: 0 };
    this.stats = { zombiesKilled: 0, officersLost: 0, civiliansLost: 0, rescued: 0, converted: 0, shotsFired: 0, vehiclesLost: 0, lostByCountry: {}, abstractKills: 0 };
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
    b.placedByPlayer = !!opts.player; b.invulnerable = !!opts.invulnerable;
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
    if (!b.alive || b.invulnerable) return;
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
  removeBarricade(b) { if (!b.alive) return; b.alive = false; this.unstampBarricade(b); this.barricadeById.delete(b.id); this.events.emit('barricadeDestroyed', { barricade: b, removed: true }); }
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
      if (!z.alive || z.state === 'rising') continue;
      if (h.air || this.grid.los(h.x, h.z, z.x, z.z)) return z;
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
  // Prey for a zombie: anyone on the ground (helicopters only when landed, people inside vehicles are safe).
  findPrey(z) {
    const list = this.hHash.query(z.x, z.z, z.sight + 2, this._tmp2);
    let best = null, bd = Infinity;
    for (const h of list) {
      if (!isPrey(h)) continue;
      const d = dist2(z.x, z.z, h.x, h.z) - h.radius * h.radius;
      if (d < bd && (d < 4 || this.grid.los(z.x, z.z, h.x, h.z))) { bd = d; best = h; }
    }
    return best;
  }
  findRescuer(c) {
    const list = this.hHash.query(c.x, c.z, 6.5, this._tmp2);
    for (const h of list) if (h.alive && h.controllable && !h.inVehicle && !h.air && this.grid.los(c.x, c.z, h.x, h.z)) return h;
    return null;
  }
  inSafeZone(x, z) {
    const s = this.safeZone;
    return !!s && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1;
  }
  controllables() { return this.humans.filter((h) => h.alive && h.controllable); }
  visAt(x, z) {
    const i = Math.floor((x - this.grid.minX) / this.visCell), j = Math.floor((z - this.grid.minZ) / this.visCell);
    return i >= 0 && j >= 0 && i < this.visW && j < this.visH && this.vis[j * this.visW + i] === 1;
  }

  noise(x, z, r) {
    const list = this.zHash.query(x, z, r, this._tmp2);
    for (const zz of list) {
      if (!zz.aggro) { zz.aggro = true; this.events.emit('zombieAlerted', { zombie: zz }); }
      if (!zz.prey) zz.goal = { x, z };
    }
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
    if (h.type.armor) dmg *= 1 - h.type.armor;
    h.hp -= dmg; h.anim.hit = 0.25;
    this.events.emit('humanHit', { unit: h, by });
    if (!h.isVehicle && !h.infected && h.hp > 0 && by && by.kind === 'zombie' && this.rng.next() < this.diff.infectChance) this.infect(h);
    if (h.hp <= 0) this.killHuman(h, by && by.kind === 'zombie' ? 'bite' : 'blast');
  }
  infect(h, t) {
    if (h.infected || h.isVehicle) return;
    h.infected = true;
    h.infectT = t ?? (40 + this.rng.next() * 35);
    h.infectMax = h.infectT;
    this.events.emit('humanInfected', { unit: h });
  }
  killHuman(h, cause) {
    if (!h.alive) return;
    if (h.isVehicle) { this.destroyVehicle(h, cause); return; }
    h.alive = false; h.hp = 0; h.state = 'dead'; h.vx = 0; h.vz = 0; h.path = null;
    if (h.carrying) { const p = h.carrying; this.dropProp(h, p, p.x, p.z, p.yaw); }
    if (h.order && h.order.type === 'build' && !h.order.kitUsed) this.resources.barrierKits++;
    if (h.vehicle) {
      const v = h.vehicle; v.passengers = v.passengers.filter((p) => p !== h);
      const p = this.grid.nearestFree(v.x, v.z, false, 10) || v; h.x = p.x; h.z = p.z;
    }
    h.inVehicle = false; h.carrying = null; h.vehicle = null;
    h.deadT = this.diff.reanimateDelay * (0.85 + this.rng.next() * 0.3);
    h.cause = cause;
    if (h.controllable) { this.stats.officersLost++; this.stats.lostByCountry[h.country] = (this.stats.lostByCountry[h.country] || 0) + 1; }
    else this.stats.civiliansLost++;
    this.corpses.push(h);
    this.events.emit('humanDied', { unit: h, cause });
  }
  // A destroyed vehicle explodes, throws out its passengers, leaves a wreck that blocks the road and
  // about half of its crew bail out; the rest die and — like everyone else — come back.
  destroyVehicle(v, cause) {
    v.alive = false; v.hp = 0; v.state = 'dead'; v.vx = 0; v.vz = 0; v.path = null; v.removed = true;
    this.stats.vehiclesLost++;
    this.events.emit('vehicleDestroyed', { unit: v, cause });
    const t = v.type;
    this.explode(v.x, v.z, v.radius + 2.5, 110, null, { heavy: true, noFriendly: true });
    const ring = (k, n) => {
      const a = (k / Math.max(1, n)) * Math.PI * 2 + v.id;
      const rr = v.radius + 1.4;
      return this.grid.nearestFree(v.x + Math.cos(a) * rr, v.z + Math.sin(a) * rr, false, v.naval ? 12 : 6);
    };
    const pass = v.passengers.slice(); v.passengers = [];
    pass.forEach((p, k) => {
      p.inVehicle = false; p.vehicle = null;
      const q = ring(k, pass.length);
      if (!q) { this.killHuman(p, 'drowned'); return; }
      p.x = q.x; p.z = q.z; p.order = { type: 'idle', x: q.x, z: q.z };
      if (!p.controllable) { p.state = 'toShelter'; p.path = null; }
      this.damageHuman(p, 25 + this.rng.next() * 30, null);
      this.events.emit('unboarded', { unit: p, vehicle: v });
    });
    const crew = t.crew || 1;
    const survivors = Math.floor(crew / 2);
    for (let k = 0; k < crew; k++) {
      const q = ring(k + pass.length, crew + pass.length);
      if (!q) { this.stats.officersLost++; this.stats.lostByCountry[v.country] = (this.stats.lostByCountry[v.country] || 0) + 1; continue; }
      const c = this.spawnHuman('crewman', q.x, q.z, { country: v.country, name: `${v.name} crew`, team: v.team, controllable: v.controllable });
      if (k >= survivors) { c.cause = 'vehicle'; this.killHuman(c, 'vehicle'); }
      else this.damageHuman(c, 20 + this.rng.next() * 40, null);
    }
    if (!v.naval && !t.infantryLike) {
      const s = 0.85;
      const b = this.addBarricade('wreck', v.x, v.z, v.yaw, { w: (t.w || 3) * s, d: (t.d || 5) * s, hp: Math.round(v.maxHp * 0.6 + 400), model: v.typeId, country: v.country });
      b.wreck = true;
    }
    this.events.emit('humanDied', { unit: v, cause });
  }
  explode(x, z, r, dmg, by, opts = {}) {
    const zs = this.zHash.query(x, z, r, this._expTmp || (this._expTmp = []));
    for (const zz of zs) {
      const d = dist(x, z, zz.x, zz.z);
      this.damageZombie(zz, dmg * (1 - 0.55 * d / r), by);
    }
    {
      const hs = this.hHash.query(x, z, r * 0.75, this._expTmp2 || (this._expTmp2 = []));
      for (const h of hs) {
        if (!h.alive || h === by || h.air || h.inVehicle) continue;
        const d = dist(x, z, h.x, h.z);
        this.damageHuman(h, dmg * (opts.noFriendly ? 0.4 : 0.22) * (1 - 0.6 * d / r), null);
      }
    }
    this.events.emit('explosion', { x, z, r, heavy: !!opts.heavy });
    if (this.noiseExplT === undefined || this.time - this.noiseExplT > 0.5) { this.noiseExplT = this.time; this.noise(x, z, opts.heavy ? 60 : 40); }
  }
  scheduleImpact(t, x, z, wpn, by) { this.impacts.push({ t, x, z, wpn, by }); }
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

  // ---------- transport ----------
  board(h, v) {
    if (!v.alive || v.passengers.length >= v.seats || h.isVehicle) return false;
    h.inVehicle = true; h.vehicle = v; h.path = null; h.vx = 0; h.vz = 0; h.autoTarget = null;
    h.order = { type: 'idle', x: v.x, z: v.z };
    v.passengers.push(h);
    this.events.emit('boarded', { unit: h, vehicle: v });
    this.events.emit('orderChanged', { unit: h });
    return true;
  }
  // Unload everyone. Helicopters land first; boats need a shore within reach.
  unload(v) {
    if (!v.alive || !v.passengers.length) return 'empty';
    if (v.air && v.alt > 1.2) { v.wantUnload = true; v.landReq = 3; v.vx = 0; v.vz = 0; v.path = null; if (v.order.type === 'move') this.setIdle(v); return 'landing'; }
    const out = [];
    const pass = v.passengers.slice();
    for (let k = 0; k < pass.length; k++) {
      const a = (k / pass.length) * Math.PI * 2 + 0.4;
      const rr = v.radius + 1.3 + (k % 2) * 0.9;
      const q = this.grid.nearestFree(v.x + Math.cos(a) * rr, v.z + Math.sin(a) * rr, false, v.naval ? 14 : 8);
      if (!q) { this.events.emit('cantUnload', { vehicle: v }); break; }
      const p = pass[k];
      p.inVehicle = false; p.vehicle = null; p.x = q.x; p.z = q.z; p.order = { type: 'idle', x: q.x, z: q.z };
      if (!p.controllable) { p.state = 'toShelter'; p.path = null; }
      out.push(p);
      this.events.emit('unboarded', { unit: p, vehicle: v });
    }
    v.passengers = v.passengers.filter((p) => !out.includes(p));
    v.wantUnload = false;
    return out.length ? 'ok' : 'blocked';
  }

  // ---------- orders ----------
  setPath(e, x, z) {
    const B = this.map.bounds;
    if (e.navMode === 'air') {
      e.path = [{ x: Math.max(B.minX + 3, Math.min(B.minX + B.w - 3, x)), z: Math.max(B.minZ + 3, Math.min(B.minZ + B.h - 3, z)) }];
      e.pathIdx = 0; return true;
    }
    e.path = this.pathfinder.find(e.x, e.z, x, z, { mode: e.navMode || 'foot', k: e.navK || 1, radius: Math.min(0.4, e.radius || 0.4) });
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
    if (!h.alive || !h.controllable || h.inVehicle) return false;
    if (h.carrying) return false; // finish the haul first
    if (h.static && !['idle', 'hold', 'attack', 'bombard', 'defend', 'guard'].includes(order.type)) return false;
    if (order.type === 'enter' && (h.isVehicle || !order.target || !order.target.seats)) return false;
    if ((order.type === 'haul' || order.type === 'build') && h.isVehicle && !(order.type === 'build' && h.type.builder)) return false;
    this.cancelOrder(h);
    h.wantUnload = false;
    h.order = order; h.path = null; h.repathT = 0; h.stuck.n = 0;
    switch (order.type) {
      case 'move': case 'attackMove': case 'retreat':
        this.setPath(h, order.x, order.z); break;
      case 'defend': case 'guard':
        if (!h.static) this.setPath(h, order.x, order.z); break;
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
    let cx = 0, cz = 0, maxR = 0.42;
    for (const u of units) { cx += u.x; cz += u.z; maxR = Math.max(maxR, u.radius); }
    cx /= n; cz /= n;
    const yaw = yawTo(x - cx, z - cz);
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
    const cols = Math.ceil(Math.sqrt(n * 1.6)), sp = maxR > 0.6 ? maxR * 2 + 1.2 : 1.5;
    const slots = [], rows = Math.ceil(n / cols);
    // the block is centred on the ordered point (big groups would otherwise trail far behind it)
    const back = rows > 3 ? (rows - 1) / 2 : 0;
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      const ox = (c - (cols - 1) / 2) * sp, oz = (back - r) * sp;
      let px = x + rx * ox + fx * oz, pz = z + rz * ox + fz * oz;
      if (this.grid.blockedAt(px, pz)) { const p = this.grid.nearestFree(px, pz) || { x, z }; px = p.x; pz = p.z; }
      slots.push({ x: px, z: pz });
    }
    // greedy assignment: each slot to the closest remaining unit (large groups: keep order, it's O(n²))
    if (n > 60) return slots;
    const remaining = units.slice(), out = new Map();
    for (const s of slots) {
      let bi = 0, bd = Infinity;
      remaining.forEach((u, i) => { const d = dist2(u.x, u.z, s.x, s.z); if (d < bd) { bd = d; bi = i; } });
      out.set(remaining[bi], s); remaining.splice(bi, 1);
    }
    return units.map((u) => out.get(u));
  }
  orderGroup(units, type, x, z, extra = {}) {
    units = units.filter((u) => u.alive && u.controllable && !u.carrying && !u.inVehicle);
    if (units.some((u) => u.static)) {
      units.filter((u) => u.static).forEach((u) => this.issue(u, { type: type === 'move' ? 'hold' : type, x: u.x, z: u.z, ...extra }));
      units = units.filter((u) => !u.static);
    }
    if (!units.length) return 0;
    const slots = this.formationSlots(units, x, z);
    units.forEach((u, i) => this.issue(u, { type, x: slots[i].x, z: slots[i].z, ...extra }));
    return units.length;
  }

  // ---------- periodic support: spotting, resupply, medics, repairs, command ----------
  updateSpotting() {
    const V = this.vis, W = this.visW, H = this.visH, cs = this.visCell, g = this.grid;
    V.fill(0);
    for (const h of this.humans) {
      if (!h.alive || !h.controllable || h.inVehicle) continue;
      const r = h.sight, i0 = Math.max(0, Math.floor((h.x - r - g.minX) / cs)), i1 = Math.min(W - 1, Math.floor((h.x + r - g.minX) / cs));
      const j0 = Math.max(0, Math.floor((h.z - r - g.minZ) / cs)), j1 = Math.min(H - 1, Math.floor((h.z + r - g.minZ) / cs));
      const r2 = (r + cs * 0.5) ** 2;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const cx = g.minX + (i + 0.5) * cs, cz = g.minZ + (j + 0.5) * cs;
        if ((cx - h.x) ** 2 + (cz - h.z) ** 2 <= r2) V[j * W + i] = 1;
      }
    }
    for (const a of this.map.observation || []) { // observation posts / radar give permanent coverage
      const i0 = Math.max(0, Math.floor((a.x - a.r - g.minX) / cs)), i1 = Math.min(W - 1, Math.floor((a.x + a.r - g.minX) / cs));
      const j0 = Math.max(0, Math.floor((a.z - a.r - g.minZ) / cs)), j1 = Math.min(H - 1, Math.floor((a.z + a.r - g.minZ) / cs));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) V[j * W + i] = 1;
    }
    this.spotted.length = 0;
    for (const z of this.zombies) if (z.alive && z.state !== 'rising' && this.visAt(z.x, z.z)) this.spotted.push(z);
  }
  updateSupport() {
    const dt = 0.5;
    const near = this._supTmp || (this._supTmp = []);
    for (const h of this.humans) h.inspired = false;
    const refill = (u, frac) => {
      let did = false;
      for (const ws of u.ws) if (Number.isFinite(ws.maxReserve) && ws.reserve < ws.maxReserve) { ws.reserve = Math.min(ws.maxReserve, ws.reserve + Math.max(1, Math.ceil(ws.maxReserve * frac))); did = true; }
      if (u.isVehicle && Number.isFinite(u.maxFuel) && u.fuel < u.maxFuel) { u.fuel = Math.min(u.maxFuel, u.fuel + u.maxFuel * frac * 1.5); did = true; }
      return did;
    };
    const suppliers = this._suppliers || (this._suppliers = []);
    suppliers.length = 0;
    for (const s of this.structures) if (s.alive && (s.supply || s.heal)) suppliers.push({ x: s.x, z: s.z, r: (s.supply || s.heal) + (s.w ? Math.max(s.w, s.d) / 2 : 0), supply: !!s.supply, heal: s.heal ? 8 : 0, src: s });
    for (const h of this.humans) {
      if (!h.alive || h.inVehicle) continue;
      const t = h.type;
      if (t.supplies) suppliers.push({ x: h.x, z: h.z, r: t.supplies, supply: true, heal: 0, src: h });
      if (t.heal) suppliers.push({ x: h.x, z: h.z, r: t.healR || 7, supply: false, heal: t.heal, src: h, medic: !t.vehicle });
      if (t.autoRepair) {
        this.hHash.query(h.x, h.z, 9 + h.radius, near);
        for (const o of near) if (o.alive && o.isVehicle && o.hp < o.maxHp) { o.hp = Math.min(o.maxHp, o.hp + t.autoRepair * dt); h.anim.build = 0.6; }
      }
      if (t.commander) {
        this.hHash.query(h.x, h.z, 14, near);
        for (const o of near) if (o.controllable && o.country === h.country) o.inspired = true;
      }
    }
    for (const s of suppliers) {
      this.hHash.query(s.x, s.z, s.r + 2, near);
      for (const o of near) {
        if (!o.alive || o.inVehicle || o === s.src) continue;
        if (s.supply && o.controllable && refill(o, 0.06)) { o.resupplied = 1; }
        if (s.heal && !o.isVehicle) {
          if (o.hp < o.maxHp) o.hp = Math.min(o.maxHp, o.hp + s.heal * dt);
          if (o.infected) o.infectT += dt * 0.5; // treatment slows the infection to half speed
        }
      }
      // vehicles carry their passengers' supplies too
      if (s.supply && s.src.isVehicle) for (const p of s.src.passengers) refill(p, 0.06);
    }
    for (const h of this.humans) if (h.inVehicle && h.vehicle && h.vehicle.type.heal) { if (h.hp < h.maxHp) h.hp = Math.min(h.maxHp, h.hp + h.vehicle.type.heal * dt); if (h.infected) h.infectT += dt * 0.5; }
  }

  // ---------- main update ----------
  update(dt) {
    this.time += dt;
    // spatial hashes
    this.zHash.clear(); this.hHash.clear();
    for (const z of this.zombies) if (z.alive) this.zHash.insert(z);
    for (const h of this.humans) if (h.alive && !h.inVehicle) this.hHash.insert(h);

    // zombie scent field
    this.fieldT -= dt;
    if (this.fieldT <= 0 || (this.fieldDirty && this.fieldT < 0.35)) {
      this.fieldT = 0.5; this.fieldDirty = false;
      const src = this._fieldSrc || (this._fieldSrc = []);
      src.length = 0;
      for (const h of this.humans) if (isPrey(h)) src.push(h);
      if (this.structuresAttract) for (const s of this.structures) if (s.alive && !s.invulnerable) src.push({ x: s.x, z: s.z, bias: 3 });
      for (const s of this.structures) if (s.alive && s.attract && !this.structuresAttract) src.push({ x: s.x, z: s.z, bias: 4 });
      this.field.compute(src);
    }
    this.spotT -= dt;
    if (this.spotT <= 0) { this.spotT = 0.5; this.updateSpotting(); }
    this.supportT -= dt;
    if (this.supportT <= 0) { this.supportT = 0.5; this.updateSupport(); }

    // artillery shells in flight
    if (this.impacts.length) {
      for (const im of this.impacts) {
        im.t -= dt;
        if (im.t <= 0) { im.done = true; this.explode(im.x, im.z, im.wpn.splash, im.wpn.dmg, im.by, { heavy: !!im.wpn.heavy }); }
      }
      this.impacts = this.impacts.filter((im) => !im.done);
    }

    for (const h of this.humans) {
      if (!h.alive) continue;
      if (h.infected) {
        h.infectT -= dt;
        if (h.infectT <= 0) { this.killHuman(h, 'infection'); continue; }
      }
      if (h.ai === 'convoy') updateConvoy(this, h, dt);
      else if (h.controllable) updateControllable(this, h, dt);
      else if (h.isVehicle) { h.vx = 0; h.vz = 0; }
      else updateCivilian(this, h, dt);
      if (h.wantUnload && h.alive && (!h.air || h.alt <= 1.2)) this.unload(h);
      // passengers ride along: keep their position on the vehicle so area objectives count them
      if (h.isVehicle && h.passengers?.length) {
        for (const p of h.passengers) { p.x = h.x; p.z = h.z; }
        // civilians carried by a transport are safe once it reaches their shelter
        for (const p of h.passengers.slice()) {
          if (p.controllable || p.state !== 'riding') continue;
          const sh = p.shelter || this.shelterPoint;
          if (sh && dist2(h.x, h.z, sh.x, sh.z) < ((sh.r || 6) + 16) ** 2) { h.passengers = h.passengers.filter((q) => q !== p); p.inVehicle = false; p.vehicle = null; this.rescueCivilian(p); }
        }
      }
      if (h.resupplied > 0) h.resupplied -= dt;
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
    const B = this.map.bounds;
    const movers = this._movers || (this._movers = []);
    movers.length = 0;
    for (const h of this.humans) if (h.alive && !h.inVehicle && !h.static) movers.push(h);
    for (const z of this.zombies) if (z.alive && z.state !== 'rising') movers.push(z);
    for (const e of movers) {
      let k = 1;
      if (e.kind === 'zombie' && this.grid.zombiesSwim && this.grid.isWater(e.x, e.z)) k = 0.62;
      e.x += e.vx * dt * k; e.z += e.vz * dt * k;
    }

    // separation (soft). Vehicles shove people and the infected aside; emplacements never move.
    const near = this._near || (this._near = []);
    for (const e of movers) {
      const isZ = e.kind === 'zombie';
      if (e.air && e.alt > 1.2) continue;
      for (let pass = 0; pass < 2; pass++) {
        const hash = pass === 0 ? this.zHash : this.hHash;
        hash.query(e.x, e.z, e.radius + (pass === 0 ? 0.7 : 2.5), near);
        for (const o of near) {
          if (o === e || !o.alive || o.inVehicle || o.state === 'rising' || (o.air && o.alt > 1.2)) continue;
          const dx = e.x - o.x, dz = e.z - o.z;
          const min = e.radius + o.radius;
          const d2 = dx * dx + dz * dz;
          if (d2 >= min * min) continue;
          const d = Math.sqrt(d2) || 0.01;
          const overlap = (min - d);
          let share = 0.5;
          const oIsZ = o.kind === 'zombie';
          if (o.static) share = 1;
          else if (e.isVehicle && !o.isVehicle) {
            share = oIsZ ? (e.type.tracked ? 0.1 : 0.3) : 0.05;
            if (oIsZ && e.type.crush && (e.vx * e.vx + e.vz * e.vz) > 1) this.damageZombie(o, 260 * dt, e);
          } else if (!e.isVehicle && o.isVehicle) share = oIsZ || isZ ? (o.type.tracked ? 0.9 : 0.7) : 0.95;
          else if (isZ && !oIsZ) share = 0.85; else if (!isZ && oIsZ) share = 0.15;
          const k = overlap * share * 0.6;
          e.x += (dx / d) * k; e.z += (dz / d) * k;
        }
      }
    }
    for (const e of movers) {
      if (e.air) {
        e.x = Math.max(B.minX + 2, Math.min(B.minX + B.w - 2, e.x)); e.z = Math.max(B.minZ + 2, Math.min(B.minZ + B.h - 2, e.z));
        continue;
      }
      this.collide(e, e.kind === 'zombie', dt);
    }
  }

  collide(e, zombie, dt = 0) {
    const g = this.grid;
    const mode = zombie ? 'z' : e.navMode || 'foot';
    let blk;
    if (mode === 'z') blk = (i, j) => g.isZBlocked(i, j);
    else if (mode === 'boat') blk = (i, j) => !g.inb(i, j) || g.water[g.idx(i, j)] === 0 || g.solid[g.idx(i, j)] === 1;
    else if (mode === 'veh') blk = (i, j) => g.isBlocked(i, j) || g.barricade[g.idx(i, j)] !== 0;
    else blk = (i, j) => g.isBlocked(i, j);
    const cx = g.cx(e.x), cz = g.cz(e.z);
    if (blk(cx, cz)) {
      const p = mode === 'boat' ? g.nearestMode(e.x, e.z, 'boat', 1, 8) : mode === 'veh' ? g.nearestMode(e.x, e.z, 'veh', 1, 8) : g.nearestFree(e.x, e.z, zombie, 6);
      if (p) { const dx = p.x - e.x, dz = p.z - e.z, L = Math.hypot(dx, dz) || 1; const s = Math.min(L, 0.4) / L; e.x += dx * s; e.z += dz * s; }
      return;
    }
    const r = e.radius, R = Math.ceil(r);
    for (let j = cz - R; j <= cz + R; j++) for (let i = cx - R; i <= cx + R; i++) {
      if (!blk(i, j)) continue;
      const x0 = g.minX + i, z0 = g.minZ + j;
      const px = Math.max(x0, Math.min(e.x, x0 + 1)), pz = Math.max(z0, Math.min(e.z, z0 + 1));
      const dx = e.x - px, dz = e.z - pz, d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-9) { const d = Math.sqrt(d2), push = r - d; e.x += (dx / d) * push; e.z += (dz / d) * push; }
    }
    // heavy vehicles crush barricades and wrecks they drive into
    if (mode === 'tank' && dt > 0 && (e.vx || e.vz)) {
      const i = g.indexAt(e.x + Math.sin(e.yaw) * (r + 0.6), e.z + Math.cos(e.yaw) * (r + 0.6));
      const bid = i >= 0 ? g.barricade[i] : 0;
      if (bid) {
        const b = this.barricadeById.get(bid);
        if (b) { this.damageBarricade(b, 420 * dt, e); e.x -= e.vx * dt * 0.7; e.z -= e.vz * dt * 0.7; }
      }
    }
  }
}

export function isPrey(h) { return h.alive && !h.removed && !h.hidden && !h.inVehicle && !(h.air && h.alt > 1.2) && h.state !== 'dead' && !h.ignoredByZombies; }
