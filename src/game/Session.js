// A playable session on one map: owns the 3D scene, the simulation world, the mission script, the
// view mirror, the HUD and input. Also used as the stage for in-engine cutscenes and the title screen.
import * as THREE from 'three';
import { World } from '../sim/World.js';
import { addLighting, Snowfall } from '../view/Renderer.js';
import { CameraRig } from '../view/CameraRig.js';
import { buildCity } from '../view/CityBuilder.js';
import { Effects } from '../view/Effects.js';
import { WorldView } from '../view/WorldView.js';
import { createArmyTruck } from '../view/PropFactory.js';
import { HUD } from '../ui/HUD.js';
import { Input } from '../ui/Input.js';
import { Overlay } from '../ui/Overlay.js';
import { Minimap } from '../ui/Minimap.js';

const SIM_DT = 1 / 30;

export class Session {
  constructor(app, { campaign, difficulty = 'normal', seed = 7 }) {
    this.app = app; this.renderer = app.renderer; this.audio = app.audio;
    this.campaign = campaign; this.difficulty = difficulty; this.seed = seed;
    this.map = campaign.createMap();
    this.scene = new THREE.Scene();
    this.lights = addLighting(this.scene, { shadowSize: app.settings.quality === 'high' ? 2048 : 1024 });
    if (app.settings.quality === 'low') this.lights.sun.castShadow = false;
    this.city = buildCity(this.map, this.scene);
    this.effects = new Effects(this.scene);
    this.snow = app.settings.quality === 'low' ? null : new Snowfall(this.scene, { count: app.settings.quality === 'high' ? 2400 : 1200 });
    this.rig = new CameraRig(this.renderer.camera, { x: 0, z: 6, yaw: 0, pitch: 0.98, dist: 40, bounds: this.map.bounds });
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
    ev.on('reinforcementsArrived', ({ units, groups }) => this.reinforcementVisuals(units, groups));
    ev.on('missionEnd', ({ result }) => {
      au.music(result.status === 'victory' ? 'victory' : 'dread');
      au.siren(false);
      hud.alert(result.status === 'victory' ? 'DISTRICT SECURED' : 'MISSION FAILED', 4);
      setTimeout(() => this.app.showDebrief(this, result), 4200);
    });
  }

  tutorial() {
    const hud = this.hud, w = this.world;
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
  commandBuild(x, z, rot) {
    const u = this.nearestSelected(x, z);
    if (!u) return this.audio.ui('error');
    if (!this.world.issue(u, { type: 'build', propId: 'road_barrier', tx: x, tz: z, trot: rot })) return this.audio.ui('error');
    this.effects.marker(x, z, 0xffb347); this.ack();
  }
  commandRepair(b) {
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
