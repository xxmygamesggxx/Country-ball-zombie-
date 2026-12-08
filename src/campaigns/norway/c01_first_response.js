// CAMPAIGN 1 — FIRST RESPONSE (Oslo, Norway). Player faction: Norwegian Police, 8 officers.
import { Mission, OBJ } from '../../mission/Mission.js';
import { buildOsloDistrict } from './oslo_district.js';
import { dist } from '../../core/math.js';
import { formatTime } from '../../core/math.js';

export const META = {
  id: 'no-01', number: 1, country: 'norway', title: 'First Response', location: 'Oslo, Norway',
  faction: 'Norwegian Police', briefing: 'The Karl Johan district is overrun. Establish a safe zone on Eidsvolls plass, evacuate survivors to the Storting shelter and hold until reinforcements arrive.',
};

export function createMap() { return buildOsloDistrict(); }

const OFFICERS = [
  { type: 'police_sergeant', name: 'Sgt. Haugen', rank: 'Sergeant' },
  { type: 'police_smg', name: 'Ofc. Berg' }, { type: 'police_smg', name: 'Ofc. Larsen' },
  { type: 'police_officer', name: 'Ofc. Nilsen' }, { type: 'police_officer', name: 'Ofc. Dahl' },
  { type: 'police_officer', name: 'Ofc. Moen' }, { type: 'police_officer', name: 'Ofc. Strand' },
  { type: 'police_officer', name: 'Ofc. Bakken' },
];

export class FirstResponse extends Mission {
  constructor(world, opts = {}) {
    super(world, opts);
    this.map = world.map;
    this.d = world.diff;
    this.entrances = this.map.entrances.map((e) => ({ ...e, sealed: false, everSealed: false }));
    this.spawnQueue = [];
    this.waves = [];
    this.waveIdx = 0;
    this.defenseT = 0;
    this.breached = false;
    this.civTotal = 0;
    this.maxZombies = opts.maxZombies ?? 180;
    this.prepLeft = this.d.prepTime;
    this.reinforceLeft = this.d.reinforceTime;
    this.sealT = 0;
  }

  setup({ skipRoamers = false } = {}) {
    const w = this.world, m = this.map, rng = w.rng;
    w.safeZone = m.safeZone;
    w.shelterPoint = { x: m.shelter.x, z: m.shelter.z + 0.9 };
    w.fallbackPoint = { x: m.fallback.x, z: m.fallback.z };
    w.resources.barrierKits = 6;
    this.shelter = w.addStructure('Storting shelter door', m.shelter.x, m.shelter.z, 2200, { radius: 1.3 });

    for (const p of m.props) w.addBarricade(p.type, p.x, p.z, p.rot, { tag: p.tag });

    // eight police officers
    this.officers = OFFICERS.map((o, i) => {
      const a = (i / OFFICERS.length) * Math.PI * 2;
      return w.spawnHuman(o.type, m.policeStart.x + Math.cos(a) * 2.2, m.policeStart.z + Math.sin(a) * 2.2, { name: o.name, rank: o.rank, country: 'norway', yaw: Math.PI });
    });

    // civilians hiding throughout the district
    for (const s of m.civilianSpots) {
      const p = w.grid.nearestFree(s.x, s.z);
      if (!p) continue;
      const c = w.spawnHuman('civilian', p.x, p.z, { country: 'norway', state: 'hidden', name: 'Civilian' });
      c.hidden = true;
      this.civTotal++;
    }

    // roaming infected
    if (!skipRoamers) {
      let placed = 0, tries = 0;
      while (placed < 46 && tries++ < 4000) {
        const x = rng.float(-76, 76), z = rng.float(-76, 76);
        if (Math.abs(x) < 24 && Math.abs(z) < 24) continue;
        if (w.grid.blockedAt(x, z, true)) continue;
        if (m.civilianSpots.some((c) => dist(c.x, c.z, x, z) < 8)) continue;
        w.spawnZombie('walker', x, z, { outfit: rng.chance(0.15) ? 'police' : 'civilian', variant: rng.int(0, 999) });
        placed++;
      }
    }

    // wave schedule (seconds after the defense begins)
    const S = this.d.waveSize;
    this.waves = [[4, 10], [34, 14], [68, 18], [100, 22], [134, 28], [170, 32], [205, 38], [240, 30]]
      .map(([t, n], i) => ({ t, n: Math.round(n * S), dirs: 2 + Math.min(2, Math.floor(i / 3)), brute: i >= 5 ? 1 : 0, runners: i >= 3 ? Math.round(2 * S) : 0 }));

    this.addObjective({ id: 'safezone', text: 'Establish a safe zone — barricade all 4 entrances to the plaza', progress: '0/4 sealed' });
    this.addObjective({ id: 'evacuate', text: 'Find civilians and escort them into the safe zone', progress: `0 rescued (need 4)` });
    this.addObjective({ id: 'prepare', text: 'Position at least 6 officers inside the safe zone', progress: '' });
    this.addObjective({ id: 'defend', text: 'Defend the safe zone against the horde', status: OBJ.PENDING });
    this.addObjective({ id: 'reinforce', text: 'Survive until police & military reinforcements arrive', status: OBJ.PENDING, progress: 'Dispatched once the defense begins' });
    this.addObjective({ id: 'shelter', text: 'Do not let the infected breach the Storting shelter', progress: '' });
    this.addObjective({ id: 'opt_allciv', text: `Rescue every civilian (${this.civTotal})`, primary: false });
    this.addObjective({ id: 'opt_noloss', text: 'Lose no officers', primary: false });
    this.addObjective({ id: 'opt_fallback', text: 'Line broken! Retreat to the secondary position (Storting steps)', primary: false, status: OBJ.PENDING, hidden: true });

    this.phase = 'prep';
    this.wireEvents();
    this.intro();
  }

  intro() {
    this.after(1.0, () => this.radio('Operations', 'All units on Karl Johan: the district is lost. Do NOT pursue the infected. Establish a safe zone on Eidsvolls plass.', 'radio', 7));
    this.after(8.5, () => this.radio('Sgt. Haugen', 'Grab anything heavy — patrol cars, dumpsters, wrecks — and block all four streets into the plaza.', 'radio', 7));
    this.after(16, () => this.radio('Sgt. Haugen', 'There are still people hiding out there. Sweep the alleys, bring them back to the Storting.', 'radio', 7));
    this.after(24, () => this.radio('Operations', 'The van carries six road barriers. Army units are mobilising — reinforcements will be sent once you hold the plaza.', 'radio', 7));
  }

  wireEvents() {
    const ev = this.events;
    ev.on('humanDied', ({ unit }) => {
      if (unit.controllable) {
        this.setObjective('opt_noloss', OBJ.FAILED);
        this.radio('Operations', `${unit.name} is down. Watch the body — they will turn.`, 'alert', 5);
      } else if (unit.team === 'civilian') {
        if (!unit.hidden) this.radio('Sgt. Haugen', 'We lost a civilian!', 'alert', 4);
        this.updateEvac();
      }
    });
    ev.on('humanReanimated', ({ human }) => {
      if (human.controllable) this.radio('Sgt. Haugen', `${human.name} has turned! Put them down!`, 'alert', 5);
    });
    ev.on('humanInfected', ({ unit }) => {
      if (unit.controllable) this.radio('Medic line', `${unit.name} was bitten — infected. They will turn within the minute.`, 'alert', 6);
    });
    ev.on('civilianFound', ({ rescuer }) => this.radio(rescuer.name, 'Found a survivor! Bringing them in.', 'radio', 4));
    ev.on('civilianRescued', () => this.updateEvac());
    ev.on('structureDestroyed', ({ structure }) => { if (structure === this.shelter) { this.setObjective('shelter', OBJ.FAILED); this.end('defeat', 'The infected broke into the Storting shelter.'); } });
    ev.on('structureHit', ({ structure }) => {
      if (structure === this.shelter && (!this._shelterWarn || this.time - this._shelterWarn > 15)) { this._shelterWarn = this.time; this.radio('Shelter', 'They are at the shelter doors! Help us!', 'alert', 5); }
    });
    ev.on('barricadeDestroyed', ({ barricade }) => {
      if (barricade.placedByPlayer || barricade.tag === 'fallback') this.radio('Sgt. Haugen', `A ${barricade.def.label.toLowerCase()} barricade just went down!`, 'alert', 4);
      this.sealT = 0;
    });
  }

  updateEvac() {
    const r = this.world.stats.rescued;
    const lost = this.world.stats.civiliansLost;
    const remaining = this.civTotal - r - lost;
    const need = Math.min(4, this.civTotal);
    this.progress('evacuate', `${r} rescued · ${lost} lost · ${remaining} remaining (need ${need})`);
    const o = this.obj('evacuate');
    if (o.status === OBJ.ACTIVE) {
      if (r >= need) { this.setObjective('evacuate', OBJ.COMPLETE); this.radio('Shelter', 'Civilians are safe inside the Storting. Keep them coming if you can!', 'radio', 5); }
      else if (r + remaining < need) this.setObjective('evacuate', OBJ.FAILED);
    }
    const all = this.obj('opt_allciv');
    if (all.status === OBJ.ACTIVE) {
      if (r === this.civTotal) this.setObjective('opt_allciv', OBJ.COMPLETE);
      else if (lost > 0) this.setObjective('opt_allciv', OBJ.FAILED);
    }
  }

  // Flood fill from the plaza centre through open cells; an entrance is open if its outer probe is reachable.
  checkSeal() {
    const g = this.world.grid, sz = this.map.safeZone, M = 3;
    const x0 = g.cx(sz.x0 - M), x1 = g.cx(sz.x1 + M - 0.01), z0 = g.cz(sz.z0 - M), z1 = g.cz(sz.z1 + M - 0.01);
    const W = x1 - x0 + 1, Hh = z1 - z0 + 1;
    const seen = new Uint8Array(W * Hh);
    let start = g.nearestFree(sz.center.x, sz.center.z, true, 8);
    if (!start) return;
    const q = [[g.cx(start.x), g.cz(start.z)]];
    seen[(q[0][1] - z0) * W + (q[0][0] - x0)] = 1;
    while (q.length) {
      const [cx, cz] = q.pop();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < x0 || nx > x1 || nz < z0 || nz > z1) continue;
        const k = (nz - z0) * W + (nx - x0);
        if (seen[k] || g.isZBlocked(nx, nz)) continue;
        seen[k] = 1; q.push([nx, nz]);
      }
    }
    let sealedCount = 0;
    for (const e of this.entrances) {
      let open = false;
      for (let s = Math.ceil(e.span[0]); s < e.span[1]; s++) {
        const px = e.axis === 'x' ? s + 0.5 : e.x + e.outward.x * (M - 0.5);
        const pz = e.axis === 'x' ? e.z + e.outward.z * (M - 0.5) : s + 0.5;
        const cx = g.cx(px), cz = g.cz(pz);
        if (cx < x0 || cx > x1 || cz < z0 || cz > z1) continue;
        if (seen[(cz - z0) * W + (cx - x0)]) { open = true; break; }
      }
      const was = e.sealed;
      e.sealed = !open;
      if (e.sealed) sealedCount++;
      if (e.sealed && !was) { e.everSealed = true; this.events.emit('entranceSealed', { entrance: e }); this.radio('Sgt. Haugen', `${e.name} entrance is sealed.`, 'radio', 3.5); }
      if (!e.sealed && was) this.events.emit('entranceOpened', { entrance: e });
    }
    this.sealedCount = sealedCount;
    return sealedCount;
  }

  officersInZone() {
    return this.world.controllables().filter((h) => !h.carrying && this.world.inSafeZone(h.x, h.z)).length;
  }
  zombiesInZone() {
    let n = 0;
    for (const z of this.world.zombies) if (z.alive && this.world.inSafeZone(z.x, z.z)) n++;
    return n;
  }

  canBeginDefense() { return this.phase === 'prep'; }
  beginDefense(reason = 'manual') {
    if (this.phase !== 'prep') return;
    this.phase = 'defense';
    this.defenseT = 0;
    this.world.structuresAttract = true;
    for (const z of this.world.zombies) z.aggro = true;
    this.setObjective('defend', OBJ.ACTIVE);
    this.setObjective('reinforce', OBJ.ACTIVE);
    if (this.obj('safezone').status === OBJ.ACTIVE && this.sealedCount < 4) this.radio('Sgt. Haugen', 'We are not sealed! Finish the barricades — NOW!', 'alert', 5);
    this.radio('Operations', reason === 'timer' ? 'The horde is moving on the plaza! Reinforcements dispatched — hold on.' : (this.sealedCount >= 4 ? 'Understood, plaza secured. ' : 'Understood. ') + 'Army and Delta are en route. Hold the line!', 'radio', 6);
    this.events.emit('phaseChanged', { phase: 'defense' });
  }

  queueWave(wave) {
    const w = this.world, rng = w.rng;
    const pts = rng.shuffle(this.map.spawnPoints.slice()).slice(0, wave.dirs);
    for (let i = 0; i < wave.n; i++) {
      const p = pts[i % pts.length];
      let type = 'walker';
      if (i < wave.runners) type = 'runner';
      if (i === wave.n - 1 && wave.brute) type = 'brute';
      this.spawnQueue.push({ x: p.x + rng.float(-3, 3), z: p.z + rng.float(-3, 3), type, delay: i * 0.25 });
    }
    this.events.emit('waveIncoming', { index: this.waveIdx, size: wave.n, dirs: pts.map((p) => p.dir) });
    const dirs = [...new Set(pts.map((p) => ({ N: 'north', S: 'south', E: 'east', W: 'west' })[p.dir]))].join(' and ');
    this.radio('Spotter', `Wave ${this.waveIdx + 1}: ${wave.n} infected coming from the ${dirs}!`, 'alert', 5);
  }

  processSpawns(dt) {
    const w = this.world;
    for (const s of this.spawnQueue) s.delay -= dt;
    while (this.spawnQueue.length && this.spawnQueue[0].delay <= 0) {
      if (w.zombies.length >= this.maxZombies) break;
      const s = this.spawnQueue.shift();
      const p = w.grid.nearestFree(s.x, s.z, true, 6);
      if (p) w.spawnZombie(s.type, p.x, p.z, { aggro: true, outfit: w.rng.chance(0.12) ? 'police' : 'civilian', variant: w.rng.int(0, 999) });
    }
  }

  update(dt) {
    super.update(dt);
    if (this.status !== 'running') return;
    const w = this.world;

    this.sealT -= dt;
    if (this.sealT <= 0) { this.sealT = 0.5; this.checkSeal(); }
    const sealed = this.sealedCount || 0;
    const so = this.obj('safezone');
    if (so.status === OBJ.ACTIVE) {
      this.progress('safezone', `${sealed}/4 sealed`);
      if (sealed === 4) { this.setObjective('safezone', OBJ.COMPLETE); this.radio('Sgt. Haugen', 'All streets blocked. The plaza is our safe zone.', 'radio', 5); }
    }
    const officers = w.controllables();
    const inZone = this.officersInZone();
    const po = this.obj('prepare');
    const needIn = Math.min(6, officers.length);
    if (po.status === OBJ.ACTIVE) {
      this.progress('prepare', `${inZone}/${needIn} inside`);
      if (inZone >= needIn && sealed === 4) this.setObjective('prepare', OBJ.COMPLETE);
    }

    this.processSpawns(dt);

    if (this.phase === 'prep') {
      this.prepLeft -= dt;
      this.statusLine = `PREPARE — horde arrives in ${formatTime(this.prepLeft)}`;
      this.reinforcementLine = 'Reinforcements: dispatched when the defense begins';
      // trickle of infected drawn by the sirens
      if (this.time > 90 && Math.floor(this.time / 35) !== Math.floor((this.time - dt) / 35)) {
        const p = w.rng.pick(this.map.spawnPoints);
        for (let i = 0; i < 3; i++) this.spawnQueue.push({ x: p.x + i, z: p.z, type: 'walker', delay: i * 0.4 });
      }
      if (this.prepLeft <= 0) this.beginDefense('timer');
    } else if (this.phase === 'defense') {
      this.defenseT += dt;
      this.reinforceLeft -= dt;
      while (this.waveIdx < this.waves.length && this.defenseT >= this.waves[this.waveIdx].t) {
        this.queueWave(this.waves[this.waveIdx]);
        this.waveIdx++;
      }
      const zin = this.zombiesInZone();
      this.statusLine = `DEFEND — wave ${Math.min(this.waveIdx, this.waves.length)}/${this.waves.length} · ${w.zombies.length} infected in district${zin ? ` · ${zin} INSIDE` : ''}`;
      this.reinforcementLine = `Reinforcements arrive in ${formatTime(this.reinforceLeft)}`;
      this.progress('reinforce', formatTime(this.reinforceLeft) + ' remaining');
      // breach detection
      if (!this.breached && sealed < 4 && zin >= 4) {
        this.breached = true;
        this.setObjective('opt_fallback', OBJ.ACTIVE);
        this.events.emit('lineBreached', {});
        this.radio('Sgt. Haugen', 'They are through! Fall back to the Storting steps! (Retreat command)', 'alert', 7);
        this.fallbackDeadline = this.time + 40;
      }
      if (this.breached && this.obj('opt_fallback').status === OBJ.ACTIVE) {
        const fb = this.map.fallback;
        const inFb = officers.filter((h) => h.x > fb.x0 && h.x < fb.x1 && h.z > fb.z0 && h.z < fb.z1).length;
        if (officers.length && inFb >= Math.ceil(officers.length * 0.6)) { this.setObjective('opt_fallback', OBJ.COMPLETE); this.radio('Sgt. Haugen', 'Behind the sandbags! Hold here!', 'radio', 4); }
        else if (this.time > this.fallbackDeadline) this.setObjective('opt_fallback', OBJ.FAILED);
      }
      if (this.reinforceLeft <= 0) this.reinforcementsArrive();
    } else if (this.phase === 'reinforcements') {
      this.arrivalT += dt;
      this.statusLine = 'REINFORCEMENTS ARRIVING — hold on!';
      this.reinforcementLine = 'Reinforcements on site';
      let near = 0;
      for (const z of w.zombies) if (Math.abs(z.x) < 30 && Math.abs(z.z) < 30) near++;
      if (this.arrivalT > 28 || (this.arrivalT > 8 && near < 5)) this.victory();
    }

    // defeat: nobody left to command
    if (officers.length === 0 && this.status === 'running') this.end('defeat', 'All officers have been lost. The district has fallen.');
  }

  reinforcementsArrive() {
    this.phase = 'reinforcements';
    this.arrivalT = 0;
    this.spawnQueue.length = 0;
    const w = this.world;
    const groups = [{ x: 0, z: 62, tx: 0, tz: 22 }, { x: 62, z: 0, tx: 22, tz: 0 }];
    const units = [];
    for (const g of groups) {
      for (let i = 0; i < 6; i++) {
        const p = w.grid.nearestFree(g.x + (i % 3) * 1.4 - 1.4, g.z + Math.floor(i / 3) * 1.4) || g;
        const u = w.spawnHuman('army_rifleman', p.x, p.z, { country: 'norway', infiniteAmmo: true, name: `Pvt. ${w.rng.pick(['Aas', 'Bråten', 'Eide', 'Foss', 'Grande', 'Holm', 'Kvam', 'Lund', 'Myhre', 'Rud', 'Sæther', 'Tangen'])}` });
        units.push(u);
      }
      w.orderGroup(units.slice(-6), 'attackMove', g.tx, g.tz);
    }
    this.setObjective('reinforce', OBJ.COMPLETE, 'Arrived');
    this.events.emit('reinforcementsArrived', { units, groups });
    this.radio('Telemark Battalion', 'Oslo police, this is Telemark Battalion. We are coming in from the south and east. Hold your fire on the trucks!', 'radio', 7);
  }

  victory() {
    if (this.obj('defend').status === OBJ.ACTIVE) this.setObjective('defend', OBJ.COMPLETE);
    if (this.obj('shelter').status === OBJ.ACTIVE) this.setObjective('shelter', OBJ.COMPLETE);
    if (this.obj('opt_noloss').status === OBJ.ACTIVE) this.setObjective('opt_noloss', OBJ.COMPLETE);
    for (const id of ['safezone', 'prepare']) if (this.obj(id).status === OBJ.ACTIVE) this.setObjective(id, OBJ.FAILED);
    if (this.obj('evacuate').status === OBJ.ACTIVE) this.setObjective('evacuate', this.world.stats.rescued >= 4 ? OBJ.COMPLETE : OBJ.FAILED);
    if (this.obj('opt_allciv').status === OBJ.ACTIVE) this.setObjective('opt_allciv', OBJ.FAILED);
    this.end('victory', 'Reinforcements have secured Eidsvolls plass.');
  }

  summary() {
    const w = this.world, s = w.stats;
    const officersAlive = w.humans.filter((h) => h.alive && h.controllable && h.typeId.startsWith('police')).length;
    const completed = this.objectives.filter((o) => o.status === OBJ.COMPLETE);
    const score = s.rescued * 150 + officersAlive * 200 + s.zombiesKilled * 5 + completed.length * 250 + (this.status === 'victory' ? 1000 : 0);
    let stars = 0;
    if (this.status === 'victory') { stars = 1; if (s.rescued >= Math.ceil(this.civTotal * 0.5) && officersAlive >= 5) stars = 2; if (s.rescued >= this.civTotal - 2 && officersAlive >= 7) stars = 3; }
    return {
      rescued: s.rescued, civTotal: this.civTotal, civiliansLost: s.civiliansLost, officersAlive, officersTotal: 8,
      zombiesKilled: s.zombiesKilled, converted: s.converted, time: this.time,
      objectives: this.objectives.map((o) => ({ text: o.text, status: o.status, primary: o.primary })), score, stars,
    };
  }
}
