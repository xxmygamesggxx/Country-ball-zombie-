// Data-driven mission engine for Campaigns 2–18. A mission module describes its forces, map markup,
// objectives (grouped in stages), zombie waves and radio script; this class runs it. Campaign 1
// (First Response) keeps its own hand-written Mission subclass.
//
// Objective types: reach, clear, rescue, interact, collect, destroy, defend, hold, escort, protect,
// noBreach, position, evacuate, killGroups, build, custom. Objectives in the same `stage` run together;
// the next stage begins when every blocking primary objective of the current stage is complete.
// `protect` / `noBreach` objectives are "ongoing": they last until the stage named by `until` ends.
import { Mission, OBJ } from './Mission.js';
import { dist, formatTime } from '../core/math.js';
import { HUMAN_TYPES, crewOf, unitLabel } from '../data/units.js';
import { DIFFICULTY } from '../data/difficulty.js';
import { soldierName, countryName } from '../data/countries.js';

const ONGOING = new Set(['protect', 'noBreach']);
const RANK = { officer: 'Lt.', medic: 'Medic', engineer: 'Eng.', recon: 'Scout', machinegunner: 'Cpl.', at_soldier: 'Pvt.', army_rifleman: 'Pvt.', crewman: 'Crew' };
export const DEFAULT_MIX = { machinegunner: 0.12, at_soldier: 0.08, engineer: 0.06, medic: 0.06, recon: 0.05 };

// Split a country's personnel total into vehicle crews and infantry roles. Exported for tests/briefing.
export function planForce(f) {
  const vehicles = [];
  let crew = 0;
  for (const v of f.units || []) {
    const [type, n = 1, o = {}] = v;
    const t = HUMAN_TYPES[type];
    if (!t) throw new Error('Unknown unit ' + type);
    for (let i = 0; i < n; i++) { vehicles.push({ type, o, i }); crew += crewOf(t); }
  }
  const infantry = f.total - crew;
  if (infantry < 0) throw new Error(`${f.country}: vehicles need ${crew} crew but total is ${f.total}`);
  const roles = {};
  if (f.roles) Object.assign(roles, f.roles);
  else {
    const mix = { ...DEFAULT_MIX, ...(f.mix || {}) };
    const officers = infantry >= 6 ? Math.max(1, Math.round(infantry / 25)) : 0;
    roles.officer = officers;
    let used = officers;
    for (const [k, frac] of Object.entries(mix)) { const n = Math.floor(infantry * frac); roles[k] = n; used += n; }
    roles[f.baseRole || 'army_rifleman'] = (roles[f.baseRole || 'army_rifleman'] || 0) + infantry - used;
  }
  const inf = Object.values(roles).reduce((a, b) => a + b, 0);
  if (inf !== infantry) throw new Error(`${f.country}: roles add up to ${inf}, expected ${infantry}`);
  return { vehicles, crew, infantry, roles };
}

export class Operation extends Mission {
  constructor(world, opts = {}, def) {
    super(world, opts);
    this.def = def;
    this.map = world.map;
    this.d = world.diff;
    this.waveMul = this.d.waveSize / DIFFICULTY.normal.waveSize;
    this.spawnQueue = [];
    this.waveIdx = 0;
    this.stage = -1;
    this.areas = {};
    this.S = {};          // structures by id
    this.units = {};      // spawned forces by country
    this.tagged = {};     // tagged humans (convoys, VIPs)
    this.civs = {};       // civilians by tag
    this.maxActive = def.maxActive ?? 230;
    this.spawnRate = def.spawnRate ?? 14;
    this.breached = false;
    this.civTotal = 0;
    this.personnelStart = 0;
    this.prepLeft = 0;
    this.tickT = 0;
    this.statusExtra = '';
  }

  // ------------------------------------------------------------------ setup
  setup() {
    const w = this.world, m = this.map, def = this.def;
    for (const a of m.areas) this.areas[a.id] = a;
    w.resources.barrierKits = def.kits ?? 4;
    w.fallbackPoint = def.fallback ? this.pt(def.fallback) : null;
    if (def.observation) for (const o of def.observation) m.observation.push(o);
    for (const p of m.props) { const b = w.addBarricade(p.type, p.x, p.z, p.rot, { tag: p.tag, ...(p.o || {}) }); if (p.o?.gap) b.gap = true; }
    for (const s of m.structures) {
      this.S[s.id] = w.addStructure(s.name, s.x, s.z, s.hp, { w: s.w, d: s.d, id: s.id, model: s.model, label: s.label, supply: s.supply, heal: s.heal, invulnerable: s.invulnerable, attract: s.attract, yaw: s.yaw, country: s.country, ignoreZ: s.ignoreZ, radius: Math.max(s.w, s.d) / 2 });
    }
    for (const f of def.forces) this.spawnForce(f);
    this.personnelStart = this.personnel();
    for (const c of def.civilians || []) this.spawnCivilians(c);
    for (const a of def.ambient || []) this.spawnAmbient(a);
    for (const c of def.convoys || []) this.spawnConvoy(c);
    // objectives: everything listed up front (later stages shown as pending)
    for (const od of def.objectives) {
      const o = this.addObjective({ ...od, primary: od.primary !== false, status: OBJ.PENDING, stage: od.stage ?? 0, def: od, rt: {} });
      o.hidden = !!od.hiddenUntilActive;
    }
    this.setupGarrisons();
    def.hooks?.setup?.(this);
    this.events.on('civilianRescued', ({ civilian }) => { this.rescuedByTag[civilian.tag] = (this.rescuedByTag[civilian.tag] || 0) + 1; });
    this.events.on('humanDied', ({ unit }) => { if (unit.tag && !unit.controllable) this.lostByTag[unit.tag] = (this.lostByTag[unit.tag] || 0) + 1; });
    this.events.on('structureDestroyed', ({ structure }) => this.onStructureDestroyed(structure));
    for (const [i, line] of (def.radio || []).entries()) this.after(1.5 + i * 5.5, () => this.radio(line[0], line[1]));
    if (def.prep) {
      this.phase = 'prep';
      this.prepLeft = def.prep.time * (this.d.prepTime / DIFFICULTY.normal.prepTime);
    } else this.phase = 'combat';
    this.activateStage(0);
    return this;
  }
  rescuedByTag = {};
  lostByTag = {};

  pt(p) {
    if (!p) return null;
    if (typeof p === 'string') { const a = this.areas[p] || this.map.areas.find((q) => q.id === p); if (a) return { x: a.x, z: a.z, r: a.r || Math.max(a.x1 - a.x0, a.z1 - a.z0) / 2 }; const d = this.map.deploy[p]; if (d) return d; const s = this.map.spawns.find((q) => q.id === p); return s; }
    if (Array.isArray(p)) return { x: p[0], z: p[1] };
    return p;
  }
  area(id) { return this.areas[id]; }
  inArea(a, x, z) {
    if (!a) return false;
    if (a.r) return (x - a.x) ** 2 + (z - a.z) ** 2 <= a.r * a.r;
    return x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1;
  }
  unitsIn(a, filter) { let n = 0; for (const h of this.world.humans) if (h.alive && h.controllable && this.inArea(a, h.x, h.z) && (!filter || filter(h))) n++; return n; }
  zombiesIn(a) { let n = 0; for (const z of this.world.zombies) if (z.alive && this.inArea(a, z.x, z.z)) n++; return n; }
  personnel(country) {
    let n = 0;
    for (const h of this.world.humans) if (h.alive && h.controllable && (!country || h.country === country)) n += h.isVehicle ? crewOf(h.type) : 1;
    return n;
  }

  spawnForce(f) {
    const w = this.world, plan = planForce(f);
    const at = this.pt(f.at || f.country) || { x: 0, z: 0 };
    const yaw = f.yaw ?? at.yaw ?? 0;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
    const list = (this.units[f.country] ||= []);
    let vi = 0;
    const placed = [];
    const vehicles = [];
    // vehicles: explicit positions, or rows behind the deploy point
    for (const v of plan.vehicles) {
      const t = HUMAN_TYPES[v.type];
      let p = v.o.at ? this.pt(Array.isArray(v.o.at[0]) ? v.o.at[v.i] : v.o.at) : null;
      if (p && v.o.at && !Array.isArray(v.o.at[0]) && v.i > 0) p = { x: p.x + (v.o.dx ?? 0) * v.i, z: p.z + (v.o.dz ?? (t.radius * 2 + 2)) * v.i };
      if (!p) {
        const row = Math.floor(vi / 5), col = (vi % 5) - 2; vi++;
        const back = (f.vehBack ?? 10) + row * 9;
        p = { x: at.x + rx * col * 6.5 - fx * back, z: at.z + rz * col * 6.5 - fz * back };
      }
      const mode = t.naval ? 'boat' : t.air || t.static ? null : t.smashes ? 'tank' : t.infantryLike ? 'foot' : 'veh';
      if (mode) {
        const k = Math.ceil((t.radius || 1) + 0.35);
        const q = w.grid.nearestWhere(p.x, p.z, (i, j) => w.grid.inb(i, j) && w.grid.passable(w.grid.idx(i, j), mode === 'foot' ? 'foot' : mode, mode === 'foot' ? 1 : k) && !placed.some((o) => dist(o.x, o.z, w.grid.centerX(i), w.grid.centerZ(j)) < o.r + t.radius + 0.8), 30);
        if (q) p = q;
      }
      const u = w.spawnHuman(v.type, p.x, p.z, { country: f.country, yaw: v.o.yaw ?? yaw, tag: v.o.tag || f.tag || null });
      u.name = `${unitLabel(u)} ${f.callsign || countryName(f.country).slice(0, 2).toUpperCase()}-${list.filter((q) => q.typeId === v.type).length + 1}`;
      if (u.air && v.o.landed) u.alt = 0;
      if (v.o.hold || t.static) u.order = { type: 'hold', x: u.x, z: u.z };
      placed.push({ x: u.x, z: u.z, r: t.radius || 1 });
      list.push(u); vehicles.push({ u, o: v.o });
    }
    // infantry block in front of the vehicles
    const roles = Object.entries(plan.roles).flatMap(([r, n]) => Array(n).fill(r));
    roles.sort((a, b) => (a === 'officer' ? -1 : b === 'officer' ? 1 : 0));
    const N = roles.length, cols = Math.max(4, Math.ceil(Math.sqrt(N * 1.8)));
    const inf = [];
    roles.forEach((r, i) => {
      const c = i % cols, row = Math.floor(i / cols);
      const ox = (c - (cols - 1) / 2) * 1.7, oz = (f.infFwd ?? 2) - row * 1.7;
      let x = at.x + rx * ox + fx * oz, z = at.z + rz * ox + fz * oz;
      const q = w.grid.nearestFree(x, z, false, 14); if (q) { x = q.x; z = q.z; }
      const u = w.spawnHuman(r, x, z, { country: f.country, yaw, name: `${RANK[r] || 'Pvt.'} ${soldierName(f.country, list.length + i * 3)}`, tag: f.tag || null, rank: r === 'officer' ? 'Lieutenant' : '' });
      inf.push(u);
    });
    // embark infantry into transports / bunkers / boats / helicopters that request it
    let pool = inf.filter((u) => u.typeId !== 'officer');
    for (const { u, o } of vehicles) {
      const n = Math.min(o.embark || o.garrison || 0, u.seats, pool.length);
      for (let k = 0; k < n; k++) { const p = pool.shift(); w.board(p, u); }
    }
    list.push(...inf);
    return list;
  }

  spawnCivilians(c) {
    const w = this.world;
    const spots = this.map.civSpots[c.tag] || [];
    const dest = c.to ? this.pt(c.to) : null;
    const list = (this.civs[c.tag] ||= []);
    const n = c.count ?? spots.length;
    for (let i = 0; i < n; i++) {
      const s = spots[i % spots.length];
      if (!s) break;
      const p = w.grid.nearestFree(s.x + (i >= spots.length ? (w.rng.next() - 0.5) * 3 : 0), s.z + (i >= spots.length ? (w.rng.next() - 0.5) * 3 : 0), false, 8);
      if (!p) continue;
      const h = w.spawnHuman(c.type || 'civilian', p.x, p.z, { country: c.country || this.map.country, state: c.state || 'hidden', name: c.name || HUMAN_TYPES[c.type || 'civilian'].label, tag: c.tag });
      if (dest) h.shelter = { x: dest.x, z: dest.z, r: dest.r || 6 };
      if (h.state === 'hidden') h.hidden = true;
      list.push(h);
    }
    this.civTotal += list.length;
  }

  spawnAmbient(a) {
    const w = this.world, B = this.map.bounds;
    const n = Math.round(a.n * (a.fixed ? 1 : this.waveMul));
    const rect = a.area ? this.area(a.area) : a.rect ? { x0: a.rect[0], z0: a.rect[1], x1: a.rect[2], z1: a.rect[3] } : { x0: B.minX + 8, z0: B.minZ + 8, x1: B.minX + B.w - 8, z1: B.minZ + B.h - 8 };
    const avoid = (a.avoid || []).map((id) => this.area(id) || this.pt(id));
    const safe = Object.values(this.map.deploy);
    const civ = Object.values(this.map.civSpots).flat();
    let made = 0;
    for (let k = 0; k < n * 4 && made < n; k++) {
      let x, z;
      if (rect.r) { const t = w.rng.next() * Math.PI * 2, d = Math.sqrt(w.rng.next()) * rect.r; x = rect.x + Math.cos(t) * d; z = rect.z + Math.sin(t) * d; }
      else { x = w.rng.float(rect.x0, rect.x1); z = w.rng.float(rect.z0, rect.z1); }
      if (safe.some((d) => dist(d.x, d.z, x, z) < (a.clearance ?? 45))) continue;
      if (avoid.some((q) => q && dist(q.x, q.z, x, z) < (q.r || 10) + 4)) continue;
      if (civ.some((c) => dist(c.x, c.z, x, z) < 7)) continue;
      const p = w.grid.nearestFree(x, z, true, 4);
      if (!p || w.grid.isWater(p.x, p.z)) continue;
      w.spawnZombie(this.pickType(a), p.x, p.z, { aggro: !!a.aggro, tag: a.tag || 'ambient', country: a.country || this.map.country, outfit: a.outfit });
      made++;
    }
  }
  pickType(a) {
    const r = this.world.rng.next();
    if (r < (a.brutes ?? 0.03)) return 'brute';
    if (r < (a.brutes ?? 0.03) + (a.runners ?? 0.12)) return 'runner';
    return 'walker';
  }
  setupGarrisons() {
    for (const o of this.objectives) {
      const d = o.def;
      if (d.garrison) this.spawnAmbient({ ...d.garrison, area: d.garrison.area || d.area, tag: o.id, clearance: d.garrison.clearance ?? 0 });
      if (d.type === 'killGroups') for (const g of d.groups) this.spawnAmbient({ ...g, tag: o.id, clearance: g.clearance ?? 0 });
    }
  }

  spawnConvoy(c) {
    const w = this.world;
    const route = this.map.routes[c.route];
    const list = (this.tagged[c.tag] ||= []);
    const start = route[0], next = route[1] || route[0];
    const yaw = Math.atan2(next.x - start.x, next.z - start.z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    c.vehicles.forEach(([type, n], gi) => {
      for (let i = 0; i < n; i++) {
        const k = list.length;
        const t = HUMAN_TYPES[type];
        const sp = c.spacing ?? (t.radius * 2 + 5);
        const p0 = { x: start.x - fx * sp * k, z: start.z - fz * sp * k };
        const mode = t.naval ? 'boat' : 'veh';
        const p = w.grid.nearestMode(p0.x, p0.z, mode, Math.ceil(t.radius + 0.35), 20) || p0;
        const u = w.spawnHuman(type, p.x, p.z, { country: c.country || this.map.country, yaw, ai: 'convoy', controllable: false, tag: c.tag });
        u.name = `${c.name || 'Convoy'} ${k + 1}`;
        if (c.alsoTag) (this.tagged[c.alsoTag] ||= []).push(u);
        u.route = route.slice(1); u.routeIdx = 0; u.convoyGo = false; u.convoyDelay = k * (c.stagger ?? 2.5); u.convoySpeed = c.speed ?? 0.85;
        // a convoy waiting for its escort order is parked behind the lines: it cannot be lost before the player is asked to protect it
        if ((this.def.objectives || []).some((o) => o.type === 'escort' && o.convoy === c.tag)) { u.invulnerable = true; u.ignoredByZombies = true; u.convoyWaiting = true; }
        list.push(u);
        void gi;
      }
    });
  }

  // ------------------------------------------------------------------ stages & objectives
  activateStage(s) {
    this.stage = s;
    const list = this.objectives.filter((o) => o.stage === s);
    if (!list.length && s > 0) return this.victory();
    for (const o of list) {
      o.hidden = false;
      o.rt = { t0: this.time };
      this.setObjective(o.id, OBJ.ACTIVE);
      this.startObjective(o);
    }
    const st = this.def.stages?.[s];
    if (st?.radio) st.radio.forEach((l, i) => this.after(0.5 + i * 5, () => this.radio(l[0], l[1])));
    if (st?.kits) this.world.resources.barrierKits += st.kits;
    this.def.hooks?.stage?.(this, s);
    this.events.emit('stageStarted', { stage: s });
  }
  stageDone(s) {
    return this.objectives.filter((o) => o.stage === s && o.primary && !ONGOING.has(o.type) && o.status !== OBJ.FAILED).every((o) => o.status === OBJ.COMPLETE)
      && this.objectives.some((o) => o.stage === s);
  }
  maxStage() { return Math.max(...this.objectives.map((o) => o.stage)); }

  startObjective(o) {
    const d = o.def, w = this.world;
    switch (o.type) {
      case 'defend': case 'hold':
        o.rt.waves = (d.waves || []).map((wv) => ({ ...wv, done: false }));
        o.rt.periodic = d.periodic ? { ...d.periodic, t: d.periodic.first ?? d.periodic.every, k: 0 } : null;
        break;
      case 'interact': case 'collect':
        o.rt.prog = (d.points || [d.area]).map(() => 0);
        if (d.ambush) o.rt.ambush = false;
        break;
      case 'escort':
        for (const [i, u] of (this.tagged[d.convoy] || []).entries()) { if (u.convoyWaiting) { u.convoyWaiting = false; u.invulnerable = false; u.ignoredByZombies = false; } u.convoyGo = false; this.after(u.convoyDelay || i * 2.5, () => { u.convoyGo = true; }); }
        break;
      case 'destroy':
        for (const id of d.targets) { const s = this.S[id]; if (s) { s.invulnerable = false; s.charge = 0; } }
        break;
      case 'rescue':
        for (const c of this.civs[d.tag] || []) if (c.state === 'idle') c.state = 'hidden';
        break;
      case 'noBreach': {
        const a = this.area(d.area);
        for (const z of w.zombies) if (this.inArea(a, z.x, z.z)) z.breached = true;
        break;
      }
    }
    if (d.spawnOnStart) for (const g of [].concat(d.spawnOnStart)) this.queueWave({ ...g, tag: g.tag || o.id });
  }

  updateObjective(o, dt) {
    const d = o.def, w = this.world;
    const T = this.time - (o.rt.t0 ?? 0);
    const done = () => this.complete(o);
    const fail = (why) => this.failObjective(o, why);
    switch (o.type) {
      case 'reach': {
        const a = this.area(d.area);
        const n = this.unitsIn(a, (h) => (!d.country || h.country === d.country) && (!h.air || h.alt < 2));
        this.progress(o.id, `${Math.min(n, d.n ?? 1)}/${d.n ?? 1}`);
        if (n >= (d.n ?? 1)) done();
        break;
      }
      case 'find': {
        const list = this.civs[d.tag] || [];
        const found = list.filter((c) => c.found).length;
        const need = d.n ?? Math.ceil(list.length * 0.6);
        this.progress(o.id, `${Math.min(found, need)}/${need}`);
        if (found >= need) done();
        else if (list.filter((c) => c.found || c.alive).length < need) fail('The missing were lost.');
        break;
      }
      case 'clear': {
        const a = this.area(d.area);
        const z = this.zombiesIn(a);
        this.progress(o.id, `${z} infected left`);
        if (z <= (d.max ?? 2) && (!d.needUnits || this.unitsIn(a) > 0) && T > 2) done();
        break;
      }
      case 'rescue': {
        const total = (this.civs[d.tag] || []).length, need = Math.ceil(total * (d.frac ?? 0.6)), got = this.rescuedByTag[d.tag] || 0;
        const lost = (this.civs[d.tag] || []).filter((c) => !c.alive && c.state !== 'rescued').length;
        this.progress(o.id, `${got}/${need}${total > need ? ` (of ${total})` : ''}`);
        if (got >= need) done();
        else if (total - lost < need) fail('Too many civilians were lost.');
        break;
      }
      case 'interact': case 'collect': {
        const pts = d.points || [d.area];
        let nDone = 0;
        pts.forEach((id, i) => {
          const a = this.area(id);
          if (o.rt.prog[i] >= 1) { nDone++; return; }
          let rate = 0;
          for (const h of w.humans) {
            if (!h.alive || !h.controllable || h.isVehicle || h.inVehicle || !this.inArea(a, h.x, h.z)) continue;
            rate = Math.max(rate, d.needs === 'engineer' ? (h.type.repair ? 1 : 0) : h.type.repair || h.type.heal ? 2 : 1);
          }
          if (d.vehicles) for (const h of w.humans) if (h.alive && h.isVehicle && h.controllable && this.inArea(a, h.x, h.z) && (d.vehicles === true || d.vehicles.includes(h.typeId))) rate = Math.max(rate, 1.5);
          if (rate > 0 && this.zombiesIn(a) > (d.contested ?? 4)) rate *= 0.25;
          o.rt.prog[i] = Math.min(1, o.rt.prog[i] + (rate * dt) / (d.time || 10));
          a.progress = o.rt.prog[i];
          if (o.rt.prog[i] >= 1) { a.done = true; nDone++; if (d.pointDone) this.radio(d.pointDone[0], d.pointDone[1].replace('{n}', nDone).replace('{t}', pts.length)); }
          if (d.ambush && !o.rt.ambush && o.rt.prog[i] > 0.3) { o.rt.ambush = true; for (const g of [].concat(d.ambush)) this.queueWave({ ...g, tag: o.id + '_amb' }); if (d.ambushRadio) this.radio(d.ambushRadio[0], d.ambushRadio[1]); }
        });
        const pct = pts.length === 1 ? `${Math.floor(o.rt.prog[0] * 100)}%` : `${nDone}/${pts.length}`;
        this.progress(o.id, pct);
        if (nDone >= pts.length) done();
        break;
      }
      case 'destroy': {
        let left = 0;
        for (const id of d.targets) {
          const s = this.S[id];
          if (!s || !s.alive) continue;
          left++;
          // engineers / anyone with demolition charges plant explosives when they stand next to it
          let planting = false;
          for (const h of w.hHash.query(s.x, s.z, Math.max(s.w, s.d) / 2 + 3, w._tmp2)) if (h.alive && h.controllable && h.type.demo && s.edgeDist(h.x, h.z) < 2.5) { planting = true; h.anim.build = 0.3; }
          if (planting) { s.charge = (s.charge || 0) + dt; if (s.charge >= (d.charge ?? 6)) { w.explode(s.x, s.z, Math.max(s.w, s.d) / 2 + 3, 400, null, { heavy: true }); w.damageStructure(s, s.hp + 1, null); } }
        }
        this.progress(o.id, `${d.targets.length - left}/${d.targets.length} destroyed`);
        if (!left) done();
        break;
      }
      case 'defend': case 'hold': {
        for (const wv of o.rt.waves) if (!wv.done && T >= (wv.at ?? 0)) { wv.done = true; this.queueWave({ ...wv, tag: o.id }); }
        const p = o.rt.periodic;
        if (p && (o.type === 'hold' ? T < d.time : true)) { p.t -= dt; if (p.t <= 0 && (!p.count || p.k < p.count)) { p.t = p.every; this.queueWave({ ...p, n: Math.round(p.n * (1 + (p.growth || 0) * p.k)), tag: o.id }); p.k++; } }
        if (o.type === 'hold') {
          const left = Math.max(0, d.time - T);
          this.progress(o.id, formatTime(left));
          if (left <= 0) done();
        } else {
          const pending = o.rt.waves.some((wv) => !wv.done) || (p && p.count && p.k < p.count) || this.spawnQueue.some((q) => q.tag === o.id);
          const alive = this.countTag(o.id);
          const tot = o.rt.waves.length + (p?.count || 0);
          const k = o.rt.waves.filter((wv) => wv.done).length + (p?.k || 0);
          this.progress(o.id, pending ? `wave ${k}/${tot}` : `${alive} left`);
          if (!pending && alive <= (d.left ?? 3) && T > 5) done();
        }
        break;
      }
      case 'escort': {
        const vs = this.tagged[d.convoy] || [];
        const arrived = vs.filter((v) => v.arrived).length, lost = vs.filter((v) => !v.alive).length;
        const need = d.need ?? Math.ceil(vs.length * 0.6);
        for (const v of vs) if (v.arrived && !v.invulnerable) { v.invulnerable = true; v.ignoredByZombies = true; }
        this.progress(o.id, `${arrived}/${need} arrived${lost ? ` · ${lost} lost` : ''}`);
        if (arrived >= need) done();
        else if (vs.length - lost < need) fail('Too many convoy vehicles were destroyed.');
        break;
      }
      case 'protect': {
        let lost = 0, tot = 0;
        for (const id of d.targets || []) { tot++; if (!this.S[id]?.alive) lost++; }
        if (d.tag) { const vs = (this.tagged[d.tag] || []).concat(this.civs[d.tag] || []); tot += vs.length; lost += vs.filter((v) => !v.alive && v.state !== 'rescued').length; }
        const allow = d.allowLoss ?? 0;
        const hp = (d.targets || []).map((id) => this.S[id]).filter((s) => s && s.alive).map((s) => Math.round((s.hp / s.maxHp) * 100));
        this.progress(o.id, hp.length && hp.length <= 3 ? hp.map((x) => x + '%').join(' · ') : `${tot - lost}/${tot} intact`);
        if (lost > allow) fail(d.failText || 'A protected target was lost.');
        else if (this.stageComplete(d.until ?? this.maxStage())) done();
        break;
      }
      case 'noBreach': {
        const a = this.area(d.area);
        o.rt.count = o.rt.count || 0;
        for (const z of w.zombies) if (z.alive && !z.breached && z.state !== 'rising' && this.inArea(a, z.x, z.z) && !z.insideStart) { z.breached = true; o.rt.count++; }
        this.breached = o.rt.count > (d.max ?? 10) * 0.6;
        this.progress(o.id, `${o.rt.count}/${d.max ?? 10} broke through`);
        if (o.rt.count > (d.max ?? 10)) fail(d.failText || 'The infected broke through the line.');
        else if (this.stageComplete(d.until ?? this.maxStage())) done();
        break;
      }
      case 'position': {
        let ok = 0;
        const txt = [];
        for (const r of d.reqs) {
          const a = this.area(r.area);
          const n = this.unitsIn(a, (h) => (!r.country || h.country === r.country) && (!r.kind || kindOf(h) === r.kind || (Array.isArray(r.kind) && r.kind.includes(kindOf(h)))) && (!r.types || r.types.includes(h.typeId)));
          if (n >= r.n) ok++;
          txt.push(`${Math.min(n, r.n)}/${r.n}`);
        }
        this.progress(o.id, txt.join(' · '));
        if (ok === d.reqs.length) { o.rt.okT = (o.rt.okT || 0) + dt; if (o.rt.okT > 1.5) done(); } else o.rt.okT = 0;
        break;
      }
      case 'evacuate': {
        const a = this.area(d.area);
        let alive = 0, inside = 0;
        for (const h of w.humans) {
          if (!h.alive || !h.controllable || h.static) continue;
          if (d.country && h.country !== d.country) continue;
          alive++; if (this.inArea(a, h.x, h.z)) inside++;
        }
        const need = d.n ?? Math.max(1, Math.ceil(alive * (d.frac ?? 0.75)));
        this.progress(o.id, `${inside}/${need}`);
        if (inside >= need) { o.rt.okT = (o.rt.okT || 0) + dt; if (o.rt.okT > 2) done(); } else o.rt.okT = 0;
        break;
      }
      case 'killGroups': {
        const left = this.countTag(o.id);
        const camps = (d.camps || []).filter((id) => this.S[id]?.alive).length;
        this.progress(o.id, `${left} infected${d.camps ? ` · ${camps} camps` : ''}`);
        if (left <= (d.max ?? 2) && !camps) done();
        if (d.camps) for (const id of d.camps) { const s = this.S[id]; if (s) s.invulnerable = false; }
        break;
      }
      case 'build': {
        const a = this.area(d.area);
        const n = w.barricades.filter((b) => b.alive && b.placedByPlayer && b.stamped && this.inArea(a, b.x, b.z)).length;
        this.progress(o.id, `${Math.min(n, d.n)}/${d.n}`);
        if (n >= d.n) done();
        break;
      }
      case 'custom':
        this.def.hooks?.objective?.[o.id]?.(this, o, dt, T);
        break;
    }
    if (o.status === OBJ.ACTIVE && d.timeLimit && T > d.timeLimit) { if (o.primary && d.fatal !== false) fail(d.timeText || 'Out of time.'); else this.failObjective(o); }
  }
  stageComplete(s) { return this.stage > s || (this.stage === s && this.stageDone(s)); }
  countTag(tag) { let n = 0; for (const z of this.world.zombies) if (z.alive && z.tag === tag) n++; for (const q of this.spawnQueue) if (q.tag === tag) n++; return n; }
  complete(o) {
    if (o.status !== OBJ.ACTIVE) return;
    this.setObjective(o.id, OBJ.COMPLETE);
    if (o.def.done) this.radio(o.def.done[0], o.def.done[1]);
    if (o.def.reward?.kits) this.world.resources.barrierKits += o.def.reward.kits;
    this.def.hooks?.complete?.(this, o);
  }
  failObjective(o, why) {
    if (o.status !== OBJ.ACTIVE) return;
    this.setObjective(o.id, OBJ.FAILED);
    if (o.primary && o.def.fatal !== false) this.end('defeat', why || `Objective failed: ${o.text}`);
  }
  onStructureDestroyed(s) {
    for (const o of this.objectives) if (o.status === OBJ.ACTIVE && o.type === 'protect' && (o.def.targets || []).includes(s.sid)) this.radio(o.def.lossSpeaker || 'Command', `${s.label} has been destroyed!`);
  }

  // ------------------------------------------------------------------ waves
  queueWave(spec) {
    const w = this.world;
    const froms = [].concat(spec.from || this.map.spawns.map((s) => s.id));
    const n = Math.max(1, Math.round((spec.n || 10) * (spec.fixed ? 1 : this.waveMul)));
    const goal = spec.goal ? this.pt(spec.goal) : null;
    for (let i = 0; i < n; i++) {
      const sp = this.pt(froms[i % froms.length]);
      if (!sp) continue;
      const j = spec.spread ?? 7;
      const type = i < (spec.brutes || 0) ? 'brute' : w.rng.next() < (spec.runners ?? 0.12) ? 'runner' : 'walker';
      this.spawnQueue.push({ x: sp.x + (w.rng.next() - 0.5) * j * 2, z: sp.z + (w.rng.next() - 0.5) * j * 2, type, goal, tag: spec.tag || 'wave', outfit: spec.outfit, country: spec.country });
    }
    this.events.emit('waveIncoming', { index: this.waveIdx++, n });
  }
  processSpawns(dt) {
    if (!this.spawnQueue.length) return;
    const w = this.world;
    this._spawnAcc = (this._spawnAcc || 0) + dt * this.spawnRate;
    while (this._spawnAcc >= 1 && this.spawnQueue.length && w.zombies.length < this.maxActive) {
      this._spawnAcc -= 1;
      const q = this.spawnQueue.shift();
      const p = w.grid.nearestFree(q.x, q.z, true, 8);
      if (!p) continue;
      const z = w.spawnZombie(q.type, p.x, p.z, { aggro: true, tag: q.tag, country: q.country || this.map.country, outfit: q.outfit });
      if (q.goal) z.goal = { x: q.goal.x + (w.rng.next() - 0.5) * 10, z: q.goal.z + (w.rng.next() - 0.5) * 10 };
    }
    if (this._spawnAcc > 3) this._spawnAcc = 3;
  }

  beginDefense() { if (this.phase === 'prep') this.prepLeft = 0; }
  victory() {
    if (this.status !== 'running') return;
    for (const o of this.objectives) if (o.status === OBJ.ACTIVE && ONGOING.has(o.type)) this.setObjective(o.id, OBJ.COMPLETE);
    for (const o of this.objectives) if ((o.status === OBJ.ACTIVE || o.status === OBJ.PENDING) && !o.primary) this.setObjective(o.id, OBJ.FAILED);
    this.end('victory', this.def.victoryText || 'Mission accomplished.');
  }

  // ------------------------------------------------------------------ main loop
  update(dt) {
    super.update(dt);
    if (this.status !== 'running') return;
    const w = this.world;
    this.processSpawns(dt);
    if (this.phase === 'prep') {
      this.prepLeft -= dt;
      if (this.prepLeft <= 0) {
        this.phase = 'combat';
        // unfinished preparation tasks count as failed but are not fatal
        for (const o of this.objectives) if (o.stage === this.stage && o.status === OBJ.ACTIVE && !ONGOING.has(o.type)) { if (o.def.fatal === false || !o.primary) this.setObjective(o.id, OBJ.FAILED); else this.complete(o); }
        this.events.emit('phaseChanged', { phase: 'defense' });
        if (this.def.prep.radio) this.radio(this.def.prep.radio[0], this.def.prep.radio[1]);
        this.activateStage(this.stage + 1);
      }
    }
    // convoy vehicles: idle until escort begins
    this.tickT -= dt;
    if (this.tickT <= 0) {
      const step = 0.25;
      this.tickT = step;
      for (const o of this.objectives) if (o.status === OBJ.ACTIVE) this.updateObjective(o, step);
      if (this.status !== 'running') return;
      if (this.phase !== 'prep' && this.stageDone(this.stage)) {
        if (this.stage >= this.maxStage()) { this.def.hooks?.beforeVictory?.(this); if (this.status === 'running') this.victory(); return; }
        this.activateStage(this.stage + 1);
      }
      // defeat: everyone gone
      if (!w.humans.some((h) => h.alive && h.controllable)) this.end('defeat', this.def.wipeText || 'All forces have been lost.');
    }
    this.def.hooks?.update?.(this, dt);
    this.statusLine = this.makeStatus();
    this.reinforcementLine = this.forceLine();
  }
  makeStatus() {
    if (this.def.hooks?.status) { const s = this.def.hooks.status(this); if (s) return s; }
    if (this.phase === 'prep') return `PREPARATION · ${formatTime(this.prepLeft)} until contact — press READY when set`;
    const z = this.world.zombies.length + this.spawnQueue.length;
    return `${this.def.meta.title.toUpperCase()} · Infected nearby: ${z}`;
  }
  forceLine() {
    const parts = [];
    for (const f of this.def.forces) if (!parts.some((p) => p.c === f.country)) parts.push({ c: f.country, n: this.personnel(f.country), t: this.def.forces.filter((g) => g.country === f.country).reduce((a, g) => a + g.total, 0) });
    return parts.map((p) => `${countryName(p.c)} ${p.n}/${p.t}`).join(' · ');
  }
  summary() {
    const w = this.world, alive = this.personnel();
    const lossFrac = 1 - alive / Math.max(1, this.personnelStart);
    const optOk = this.objectives.filter((o) => !o.primary).every((o) => o.status === OBJ.COMPLETE);
    const stars = this.status === 'victory' ? (lossFrac <= 0.22 && optOk ? 3 : lossFrac <= 0.5 ? 2 : 1) : 0;
    const kills = w.stats.zombiesKilled + (w.stats.abstractKills || 0);
    return {
      time: this.time, rescued: w.stats.rescued, civTotal: this.civTotal, civiliansLost: w.stats.civiliansLost,
      officersAlive: alive, officersTotal: this.personnelStart, personnel: true, zombiesKilled: kills, converted: w.stats.converted,
      vehiclesLost: w.stats.vehiclesLost, stars, lossFrac,
      score: Math.max(0, Math.round(kills * 10 + w.stats.rescued * 150 + alive * 20 - w.stats.converted * 40 + (this.status === 'victory' ? 2500 : 0))),
    };
  }
}

export function kindOf(h) {
  if (!h.isVehicle) return 'infantry';
  if (h.air) return 'air';
  if (h.naval) return 'naval';
  if (h.type.static) return 'static';
  if (h.type.weapons?.some((w) => w === 'howitzer' || w === 'mortar')) return 'artillery';
  return 'vehicle';
}

// Build a Mission class for a campaign module definition.
export function makeOperation(def) {
  return class extends Operation { constructor(world, opts) { super(world, opts, def); } };
}
