// A playable session on one map: owns the 3D scene, the simulation world, the mission script, the
// view mirror, the HUD and input. Also used as the stage for in-engine cutscenes and the title screen.
import * as THREE from 'three';
import { World } from '../sim/World.js';
import { addLighting, Snowfall } from '../view/Renderer.js';
import { CameraRig } from '../view/CameraRig.js';
import { buildCity } from '../view/CityBuilder.js';
import { buildOperationMap } from '../view/OperationBuilder.js';
import { Effects } from '../view/Effects.js';
import { WorldView } from '../view/WorldView.js';
import { createArmyTruck } from '../view/PropFactory.js';
import { HUD } from '../ui/HUD.js';
import { Input } from '../ui/Input.js';
import { Overlay } from '../ui/Overlay.js';
import { Minimap } from '../ui/Minimap.js';

const SIM_DT = 1 / 30;

// Lighting per operation theme: day/overcast for most, deep night for night maps, near-dark underground.
function lightingFor(map) {
  if (map.id === 'kiruna') return { sky: 0x8a8a96, ground: 0x2a2620, hemi: 0.42, sun: 0x9fb0c8, sunI: 0.35, fog: 0x07080a, fogDensity: 0.008, bg: 0x07080a };
  if (map.night) return { sky: 0x8ea4d0, ground: 0x2a3140, hemi: 0.95, sun: 0xb8c8f0, sunI: 1.0, fog: 0x0e141e, fogDensity: 0.006, bg: 0x0b1018 };
  if (map.theme === 'grass') return { sky: 0xb8c8dc, ground: 0x4a5a3a, hemi: 1.0, sun: 0xfff0d8, sunI: 1.6, fog: 0x8a98a8, fogDensity: 0.0035, bg: 0x8a98a8 };
  if (map.theme === 'urban') return { sky: 0xa8b4c4, ground: 0x3a3f46, hemi: 0.95, sun: 0xf4ecdc, sunI: 1.35, fog: 0x6e7a88, fogDensity: 0.0045, bg: 0x6e7a88 };
  return { sky: 0xc4d0e0, ground: 0x6a7480, hemi: 0.95, sun: 0xf0f4ff, sunI: 1.3, fog: 0xaeb8c4, fogDensity: 0.0045, bg: 0xaeb8c4 };
}
function homeView(map) {
  const d = Object.values(map.deploy || {});
  if (!d.length) return { x: 0, z: 0 };
  return { x: d[0].x, z: d[0].z };
}

export class Session {
  constructor(app, { campaign, difficulty = 'normal', seed = 7 }) {
    this.app = app; this.renderer = app.renderer; this.audio = app.audio;
    this.campaign = campaign; this.difficulty = difficulty; this.seed = seed;
    this.map = campaign.createMap();
    this.scene = new THREE.Scene();
    const op = this.map.kind === 'operation';
    this.lights = addLighting(this.scene, { shadowSize: app.settings.quality === 'high' ? 2048 : 1024, ...(op ? lightingFor(this.map) : {}) });
    if (app.settings.quality === 'low') this.lights.sun.castShadow = false;
    this.city = op ? buildOperationMap(this.map, this.scene) : buildCity(this.map, this.scene);
    this.effects = new Effects(this.scene);
    const snowy = !op || this.map.theme === 'snow' || this.map.theme === 'arctic';
    this.snow = app.settings.quality === 'low' || !snowy || this.map.id === 'kiruna' ? null : new Snowfall(this.scene, { count: app.settings.quality === 'high' ? 2400 : 1200 });
    if (op) { // headlamp so night / underground maps stay readable around the camera focus
      this.lamp = new THREE.PointLight(0xffe2b0, this.map.id === 'kiruna' ? 1.7 : this.map.night ? 0.8 : 0, 55, 0);
      this.lamp.position.set(0, 14, 0); this.scene.add(this.lamp);
    }
    const home = op ? homeView(this.map) : { x: 0, z: 6 };
    this.rig = new CameraRig(this.renderer.camera, { x: home.x, z: home.z, yaw: 0, pitch: 0.98, dist: op ? 52 : 40, bounds: this.map.bounds });
    this.selection = new Set();
    this.speed = 1; this.paused = false; this.time = 0; this.acc = 0; this.simMs = 0;
    this.cinematic = false; this.running = true;
    this.trucks = [];
    this.setWorld(new World({ map: this.map, seed, difficulty }));
  }

  setWorld(world) {
    if (this.view) { this.scene.remove(this.view.root); }
    this.world = world;
    this.view = new WorldView(world, this.scene, this.effects, this.audio);
    this.view.selection = this.selection;
    this.view._camPos = this.renderer.camera.position;
    this.selection.clear();
  }

  // ----- mission lifecycle -----
  createMission() {
    this.mission = new this.campaign.Mission(this.world, {});
    return this.mission;
  }
  startGameplay() {
    const m = this.mission;
    this.overlay = new Overlay(document.getElementById('overlay'));
    this.hud = new HUD(this);
    this.input = new Input(this);
    this.minimap = new Minimap(document.getElementById('minimap'), this);
    document.getElementById('admin').classList.toggle('hidden', !this.app.settings.admin);
    document.getElementById('mobile-fab').classList.toggle('hidden', !matchMedia('(pointer: coarse)').matches);
    this.wireMission(m);
    this.hud.renderObjectives(m);
    this.hud.show(true);
    this.cinematic = false;
    this.audio.music('tension');
    this.audio.wind(true, 0.08);
    this.tutorial();
  }

  wireMission(m) {
    const ev = this.world.events, hud = this.hud, au = this.audio;
    ev.on('objectivesChanged', () => hud.renderObjectives(m));
    ev.on('objectiveStatus', ({ objective: o }) => {
      hud.flashObjective(o.id);
      if (o.status === 'complete') { au.ui('objective'); if (o.primary) hud.alert('OBJECTIVE COMPLETE', 2); }
      if (o.status === 'failed') { au.ui('error'); }
      if (o.id === 'opt_fallback' && o.status === 'active') hud.alert('LINE BREACHED — FALL BACK!', 3.5);
    });
    ev.on('radio', (r) => { hud.addRadio(r); au.radio(); this.app.speak(r.speaker, r.text); });
    ev.on('waveIncoming', ({ index }) => {
      hud.alert(`WAVE ${index + 1}`, 2.2); au.ui('alert');
      const pts = m.spawnQueue.slice(-6);
      for (const p of pts) this.overlay.waveDirs.push({ x: p.x, z: p.z, t: this.time });
    });
    ev.on('phaseChanged', ({ phase }) => { if (phase === 'defense') { au.music('combat'); hud.alert('THE HORDE IS COMING', 3); } });
    ev.on('lineBreached', () => au.heartbeat());
    ev.on('humanInfected', ({ unit }) => { if (unit.controllable && !this._infHint) { this._infHint = true; hud.hint(`${unit.name} is infected (☣ timer). When it runs out they turn — move them away from the squad.`, 9); } });
    ev.on('civilianFound', () => au.ui('rescue'));
    ev.on('entranceSealed', () => au.ui('build'));
    ev.on('hordeWave', ({ index, size }) => { hud.alert(`HORDE WAVE ${index + 1} / 12 — ${size.toLocaleString('en')} CONTACTS`, 3.5); au.ui('alert'); au.siren(true, 0.07); });
    ev.on('hordePause', ({ t }) => { hud.alert(`WAVE BROKEN — ${Math.round(t)} s TO REPAIR AND REARM`, 3.5); au.siren(false); });
    ev.on('stageStarted', () => au.ui('objective'));
    ev.on('vehicleDestroyed', ({ unit }) => { if (unit.controllable) hud.hint(`${unit.name} destroyed — surviving crew bailed out.`, 5); });
    ev.on('vehicleFull', () => hud.hint('That vehicle is full.', 3));
    ev.on('cantUnload', () => hud.hint('No room to unload here — move to open ground (helicopters land first).', 4));
    ev.on('flightDeparted', ({ planes }) => { hud.alert('AIRCRAFT DEPARTED', 2.5); void planes; });
    ev.on('spanRepaired', () => { hud.alert('BRIDGE SPAN REPAIRED', 2.5); au.ui('build'); });
    ev.on('reinforcementsArrived', ({ units, groups }) => this.reinforcementVisuals(units, groups));
    ev.on('missionEnd', ({ result }) => {
      au.music(result.status === 'victory' ? 'victory' : 'dread');
      au.siren(false);
      hud.alert(result.status === 'victory' ? (this.campaign.legacy ? 'DISTRICT SECURED' : 'MISSION ACCOMPLISHED') : 'MISSION FAILED', 4);
      au.rotor?.(false);
      setTimeout(() => (result.status === 'victory' ? this.app.playOutro(this, result) : this.app.showDebrief(this, result)), 4200);
    });
  }

  tutorial() {
    const hud = this.hud, w = this.world;
    if (!this.campaign.legacy) {
      const touch = matchMedia('(pointer: coarse)').matches;
      this.tutorialSteps = [
        { t: 2, when: () => true, text: touch ? 'Faction buttons (top) select each nation\'s forces. Tap a unit or use the box tool to select, tap the ground to move.' : 'Faction buttons (top) select each nation\'s forces. Drag-select, right-click to move. Double-click a unit to select its type.' },
        { t: 16, when: () => w.humans.some((h) => h.isVehicle && h.seats && h.controllable), text: touch ? 'Transports: select infantry and tap Load, or tap a vehicle to board. Select the vehicle and tap Unload.' : 'Transports: select infantry and right-click a vehicle to board. Select the vehicle and press U to unload.' },
        { t: 34, when: () => true, text: touch ? 'Supply trucks and depots rearm nearby units; medics and ambulances heal and slow infection. Engineers repair vehicles and build barriers.' : 'Supply trucks and depots rearm nearby units; medics and ambulances heal and slow infection. Engineers repair vehicles and build (N).' },
      ];
      return;
    }
    const steps = [
      { t: 3, when: () => true, text: 'Select your officers: drag a box around them, or press Tab (mobile: ⚇). Right-click / tap the ground to move.' },
      { t: 14, when: () => !w.barricades.some((b) => b.placedByPlayer), text: 'Block the streets: select an officer, right-click a car or dumpster (or press B), then click the red OPEN entrance.' },
      { t: 32, when: () => !w.barricades.some((b) => b.placedByPlayer), text: 'Police cars are fast — officers drive them into place. The van has 6 road barriers: press N to build one.' },
      { t: 60, when: () => this.mission.civTotal && w.stats.rescued === 0, text: 'Civilians are hiding where you see SOS. Send an officer close — they will follow back to the safe zone.' },
      { t: 95, when: () => (this.mission.sealedCount || 0) >= 2, text: 'Use Defend (V) or Hold (H) to station officers behind the barricades. Right-click damaged barricades to repair them.' },
    ];
    this.tutorialSteps = steps;
  }

  reinforcementVisuals(units, groups) {
    for (const u of units) { u.inVehicle = true; u.invulnerable = true; }
    groups.forEach((g, i) => {
      const truck = createArmyTruck();
      const dir = { x: Math.sign(g.x), z: Math.sign(g.z) };
      truck.position.set(g.x + dir.x * 40, 0, g.z + dir.z * 40);
      truck.rotation.y = Math.atan2(-dir.x, -dir.z);
      this.scene.add(truck);
      this.trucks.push({ mesh: truck, from: { x: truck.position.x, z: truck.position.z }, to: { x: g.x + dir.x * 4, z: g.z + dir.z * 4 }, t: 0, dur: 4 + i * 0.6, units: units.slice(i * 6, i * 6 + 6) });
    });
    this.audio.siren(true, 0.08);
    this.hud.alert('REINFORCEMENTS ARRIVING', 3);
  }

  // ----- selection & commands -----
  selectedUnits() { return [...this.selection].filter((u) => u.alive && u.controllable); }
  setSelection(list) { this.selection.clear(); for (const u of list) if (u.alive && u.controllable) this.selection.add(u); }
  ack(kind = 'order') { this.audio.ui(kind); }
  commandMove(x, z, attackMove = false) {
    const units = this.selectedUnits(); if (!units.length) return;
    this.world.orderGroup(units, attackMove ? 'attackMove' : 'move', x, z);
    this.effects.marker(x, z, attackMove ? 0xff7b00 : 0x6cff6c); this.ack();
  }
  commandAttack(z) {
    for (const u of this.selectedUnits()) this.world.issue(u, { type: 'attack', target: z });
    this.effects.marker(z.x, z.z, 0xff3030); this.ack();
  }
  commandGuard(x, z) {
    const units = this.selectedUnits();
    const slots = this.world.formationSlots(units.filter((u) => !u.carrying), x, z);
    units.filter((u) => !u.carrying).forEach((u, i) => this.world.issue(u, { type: 'guard', x: slots[i].x, z: slots[i].z, r: 8 }));
    this.effects.marker(x, z, 0x6aa8ff); this.ack();
  }
  commandFollow(leader) {
    for (const u of this.selectedUnits()) if (u !== leader) this.world.issue(u, { type: 'follow', leader });
    this.effects.marker(leader.x, leader.z, 0x6aa8ff); this.ack();
  }
  commandSimple(type) {
    const units = this.selectedUnits();
    if (type === 'retreat') {
      const fb = this.world.fallbackPoint || { x: 0, z: 0 };
      this.world.orderGroup(units, 'retreat', fb.x, fb.z);
      this.effects.marker(fb.x, fb.z, 0xffcf5a);
    } else if (type === 'stop') units.forEach((u) => this.world.setIdle(u));
    else units.forEach((u) => this.world.issue(u, { type, x: u.x, z: u.z }));
    this.ack();
  }
  nearestSelected(x, z) {
    let best = null, bd = Infinity;
    for (const u of this.selectedUnits()) {
      if (u.carrying || u.order.type === 'haul' || u.order.type === 'build') continue;
      const d = (u.x - x) ** 2 + (u.z - z) ** 2; if (d < bd) { bd = d; best = u; }
    }
    return best || this.selectedUnits().find((u) => !u.carrying);
  }
  commandHaul(prop, x, z, rot) {
    const u = this.nearestSelected(prop.x, prop.z);
    if (!u) return this.audio.ui('error');
    this.world.issue(u, { type: 'haul', prop, tx: x, tz: z, trot: rot });
    this.effects.marker(x, z, 0xffb347); this.ack();
  }
  // Engineers (and engineer vehicles) build concrete barriers; police and other troops build road barriers.
  buildProp() { return this.selectedUnits().some((u) => u.type.builder) ? 'concrete' : 'road_barrier'; }
  commandBuild(x, z, rot) {
    const propId = this.buildProp();
    let u = null, bd = Infinity;
    for (const c of this.selectedUnits()) {
      if (c.carrying || c.order.type === 'build' || (propId === 'concrete' && !c.type.builder)) continue;
      const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < bd) { bd = d; u = c; }
    }
    u ||= this.nearestSelected(x, z);
    if (!u) return this.audio.ui('error');
    if (!this.world.issue(u, { type: 'build', propId, tx: x, tz: z, trot: rot })) return this.audio.ui('error');
    this.effects.marker(x, z, 0xffb347); this.ack();
  }
  // Infantry board a transport; vehicles in the selection follow it instead.
  commandEnter(v) {
    const units = this.selectedUnits().filter((u) => u !== v);
    let n = 0, free = v.seats - v.passengers.length;
    for (const u of units) {
      if (!u.isVehicle && free > 0 && this.world.issue(u, { type: 'enter', target: v })) { n++; free--; }
      else if (u.isVehicle && !u.static) this.world.issue(u, { type: 'follow', leader: v });
    }
    if (!n) { this.hud?.hint(free <= 0 ? 'That vehicle is full.' : 'Only infantry can board.', 3); return this.audio.ui('error'); }
    this.effects.marker(v.x, v.z, 0x6aa8ff); this.ack();
  }
  // L: selected infantry board the nearest transport with free seats.
  commandLoad() {
    const inf = this.selectedUnits().filter((u) => !u.isVehicle);
    const trans = this.world.humans.filter((h) => h.alive && h.controllable && h.isVehicle && h.seats > h.passengers.length && !h.static);
    if (!inf.length || !trans.length) { this.hud?.hint('Select infantry near a transport with free seats.', 3); return this.audio.ui('error'); }
    for (const u of inf) {
      let best = null, bd = Infinity;
      for (const v of trans) { if (v.passengers.length + (v._claims || 0) >= v.seats) continue; const d = (v.x - u.x) ** 2 + (v.z - u.z) ** 2; if (d < bd) { bd = d; best = v; } }
      if (best && bd < 60 * 60) { best._claims = (best._claims || 0) + 1; this.world.issue(u, { type: 'enter', target: best }); }
    }
    for (const v of trans) v._claims = 0;
    this.ack();
  }
  commandUnload() {
    let any = false;
    for (const v of this.selectedUnits()) if (v.isVehicle && v.passengers.length) { this.world.unload(v); any = true; }
    if (!any) { this.hud?.hint('Select a transport carrying troops, then press U to unload.', 3); return this.audio.ui('error'); }
    this.ack();
  }
  // Indirect-fire units (artillery, mortars) shell a point; everyone else attack-moves to it.
  commandBombard(x, z) {
    const units = this.selectedUnits();
    const art = units.filter((u) => u.ws?.some((w) => w.w.indirect));
    for (const u of art) this.world.issue(u, { type: 'bombard', x, z });
    const rest = units.filter((u) => !art.includes(u));
    if (rest.length) this.world.orderGroup(rest, 'attackMove', x, z);
    this.effects.marker(x, z, 0xff3030); this.ack();
    return art.length;
  }
  selectFaction(country, kind = null) {
    const list = this.world.humans.filter((h) => h.alive && h.controllable && !h.inVehicle && h.country === country && (!kind || (kind === 'vehicles' ? h.isVehicle : !h.isVehicle)));
    this.setSelection(list);
    if (list.length) { this.audio.ui('select'); }
  }
  commandRepair(b) {
    if (b.isVehicle) {
      const eng = this.selectedUnits().filter((u) => (u.typeId === 'engineer' || u.type.repair) && u !== b);
      for (const u of eng) this.world.issue(u, { type: 'repair', target: b });
      if (eng.length) { this.effects.marker(b.x, b.z, 0x6aa8ff); this.ack(); } else this.audio.ui('error');
      return;
    }
    const u = this.nearestSelected(b.x, b.z);
    if (!u) return;
    this.world.issue(u, { type: 'repair', target: b });
    this.effects.marker(b.x, b.z, 0x6aa8ff); this.ack();
  }
  beginDefense() {
    if (!this.mission || this.mission.phase !== 'prep') return;
    this.mission.beginDefense('manual');
  }
  setSpeed(s) { this.speed = s; this.paused = false; this.audio.ui('click'); }
  togglePause() { this.paused = !this.paused; }

  admin(action, btn) {
    const w = this.world, m = this.mission;
    const t = this.rig.cur;
    switch (action) {
      case 'wave': if (m) { m.queueWave({ n: 20, dirs: 2, runners: 3, brute: 1 }); } break;
      case 'horde': for (let i = 0; i < 25; i++) { const p = w.grid.nearestFree(t.x + (Math.random() - 0.5) * 12, t.z + (Math.random() - 0.5) * 12, true); if (p) w.spawnZombie('walker', p.x, p.z, { aggro: true }); } break;
      case 'clear': for (const z of w.zombies) if (Math.hypot(z.x - t.x, z.z - t.z) < 30) w.killZombie(z, null); break;
      case 'god': w.cheats.godMode = !w.cheats.godMode; btn.textContent = `God mode: ${w.cheats.godMode ? 'ON' : 'off'}`; break;
      case 'kits': w.resources.barrierKits += 5; break;
      case 'defense': m?.beginDefense('manual'); break;
      case 'reinforce': if (m) { if (m.phase === 'prep') m.beginDefense('manual'); m.reinforceLeft = 0.1; } break;
      case 'win': m?.victory(); break;
      case 'lose': m?.end('defeat', 'Admin: forced defeat.'); break;
    }
  }

  // ----- frame -----
  update(dt) {
    const sdt = Math.min(dt, 0.1);
    this.time += sdt;
    if (this.running && !this.paused) {
      this.acc += sdt * this.speed;
      let n = 0;
      const t0 = performance.now();
      while (this.acc >= SIM_DT && n < 10) {
        this.world.update(SIM_DT);
        if (this.mission && !this.cinematic) this.mission.update(SIM_DT);
        this.acc -= SIM_DT; n++;
      }
      if (n) this.simMs = (performance.now() - t0) / n;
      if (n >= 10) this.acc = 0;
    }
    const vdt = this.paused ? 0 : sdt * (this.running ? this.speed : 1);
    if (this.input && !this.cinematic) this.input.update(sdt);
    if (!this.cinematic) this.rig.update(sdt);
    this.view.update(vdt);
    this.effects.update(vdt);
    const ct = this.cinematic ? this.renderer.camera.position : this.rig.cur;
    const fx = this.cinematic ? this.camTarget?.x ?? ct.x : this.rig.cur.x, fz = this.cinematic ? this.camTarget?.z ?? ct.z : this.rig.cur.z;
    this.lights.follow(fx, fz);
    this.audio.listener.x = fx; this.audio.listener.z = fz;
    if (this.snow) this.snow.update(sdt, this.renderer.camera.position.x, this.renderer.camera.position.z);
    // animated city bits
    const A = this.city.anim;
    if (A.areas) for (const v of A.areas) {
      const a = v.a, p = a.progress || 0;
      if (v.fill) { v.fill.visible = p > 0 && !a.done; if (v.fill.visible) { v.fill.scale.setScalar(Math.max(0.01, p)); v.fill.material.opacity = 0.25 + Math.sin(this.time * 4) * 0.08; } }
      if (a.done && !v.doneSet) { v.doneSet = true; v.mat.color.set(0x5cff8f); }
    }
    if (A.water) A.water.position.y = -0.42 + Math.sin(this.time * 0.8) * 0.04;
    if (A.beacons && A.beacons.length) { const on = !!this.world.lightsOn; for (const b of A.beacons) b.material.emissiveIntensity = on ? 2.2 : 0.05; }
    if (this.lamp) {
      this.lamp.position.set(fx, 14, fz);
      if (this.map.id === 'kiruna') { const k = this.world.lightsOn ? 0.95 : 0.42; this.lights.hemi.intensity += (k - this.lights.hemi.intensity) * Math.min(1, sdt * 2); }
    }
    if (this.world.humans.some((h) => h.air && h.alive && h.controllable)) {
      let best = Infinity; for (const h of this.world.humans) if (h.air && h.alive) best = Math.min(best, Math.hypot(h.x - fx, h.z - fz));
      this.audio.rotor?.(true, Math.max(0, 0.12 - best / 900));
    }
    const bulbs = this.city.anim.bulbs;
    for (let i = 0; i < bulbs.length; i++) bulbs[i].material.emissiveIntensity = 1.2 + Math.sin(this.time * 3 + i * 1.7) * 1;
    for (const f of this.city.anim.flags) { const p = f.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(this.time * 4 + x * 2.5) * 0.12 * (x + 0.9)); } p.needsUpdate = true; }
    if (this.city.anim.shelter && this.mission) {
      const d = this.city.anim.shelter.userData.door, s = this.mission.shelter;
      if (s) d.position.x = s.anim.hit > 0 ? (Math.random() - 0.5) * 0.08 : 0;
    }
    for (const tr of this.trucks) {
      if (tr.t >= tr.dur) continue;
      tr.t += vdt;
      const k = Math.min(1, tr.t / tr.dur), e = 1 - Math.pow(1 - k, 3);
      tr.mesh.position.x = tr.from.x + (tr.to.x - tr.from.x) * e; tr.mesh.position.z = tr.from.z + (tr.to.z - tr.from.z) * e;
      if (k >= 1) { for (const u of tr.units) { u.inVehicle = false; u.invulnerable = false; } this.effects.debris(tr.to.x, tr.to.z, 10); }
    }
    if (this.tutorialSteps && this.mission) {
      const st = this.tutorialSteps[0];
      if (st && this.mission.time >= st.t) { this.tutorialSteps.shift(); if (st.when()) this.hud.hint(st.text, 9); }
    }
    if (this.hud && !this.cinematic) {
      this.hud.update(sdt);
      this.overlay.draw(this);
      this.minimap.draw();
    }
  }
  render() { this.renderer.render(this.scene); }

  dispose() {
    this.running = false;
    this.input?.destroy(); this.hud?.destroy(); this.minimap?.destroy();
    this.overlay?.clear();
    this.hud?.show(false);
    this.world.events.clear();
    this.audio.siren(false);
    this.scene.traverse((o) => { if (o.geometry && !o.geometry._shared) o.geometry.dispose?.(); });
  }
}
