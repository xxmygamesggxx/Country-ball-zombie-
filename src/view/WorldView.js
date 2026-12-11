// Mirrors simulation entities as animated 3D countryballs and props. Pure presentation: reads sim
// state every frame and reacts to sim events (shots, deaths, reanimation) with effects and sound.
import * as THREE from 'three';
import { createCountryball } from './CountryballFactory.js';
import { createProp } from './PropFactory.js';
import { createVehicle } from './VehicleFactory.js';
import { createStructure } from './OperationBuilder.js';
import { lerpAngle } from '../core/math.js';

const RING_GEO = new THREE.RingGeometry(0.62, 0.78, 32);
const ringMat = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthWrite: false });

export class WorldView {
  constructor(world, scene, effects, audio) {
    this.world = world; this.scene = scene; this.fx = effects; this.audio = audio;
    this.views = new Map();       // entity id -> view
    this.propViews = new Map();
    this.dying = [];
    this.selection = new Set();
    this.hover = null;
    this.time = 0;
    this.root = new THREE.Group(); scene.add(this.root);
    this.ghost = null;
    this.structViews = new Map();
    this.winter = ['snow', 'arctic'].includes(world.map.theme) || !world.map.kind;
    this.wire();
  }

  wire() {
    const ev = this.world.events, fx = this.fx, au = this.audio;
    ev.on('shot', (e) => {
      const v = this.views.get(e.shooter.id);
      let sx = e.x0, sz = e.z0, sy = 0.55;
      const fl = v && (v.cb ? v.cb.flash : v.parts?.flash);
      if (fl) { const p = this._tmpV || (this._tmpV = new THREE.Vector3()); fl.getWorldPosition(p); sx = p.x; sy = p.y; sz = p.z; }
      if (v && v.parts) v.fire = 0.1;
      if (e.indirect) { fx.burst(sx, sy + 0.5, sz, 10, [0.55, 0.55, 0.55], 2.5, -0.3, 1.2, 0.5); au?.cannon?.(e.x0, e.z0, true); return; }
      if (e.explosive) { fx.tracer(sx, sy, sz, e.x1, 0.6, e.z1, [1, 0.55, 0.2]); fx.burst(sx, sy, sz, 6, [0.6, 0.6, 0.6], 2, -0.4, 0.8, 0.4); au?.cannon?.(e.x0, e.z0, false); return; }
      fx.tracer(sx, sy, sz, e.x1, 0.55 + Math.random() * 0.2, e.z1, e.shooter.isVehicle ? [1, 0.6, 0.25] : e.shooter.typeId === 'army_rifleman' ? [1, 0.7, 0.35] : [1, 0.9, 0.55]);
      if (e.hit) fx.blood(e.x1, e.z1, 4); else fx.sparks(e.x1, e.z1);
      au?.shot(e.x0, e.z0, e.weapon);
    });
    ev.on('zombieKilled', ({ zombie }) => {
      const v = this.views.get(zombie.id);
      if (v) { this.views.delete(zombie.id); v.dieT = 0; v.fallDir = Math.random() < 0.5 ? 1 : -1; this.dying.push(v); }
      fx.blood(zombie.x, zombie.z, 12); fx.decal(zombie.x + (Math.random() - 0.5) * 0.4, zombie.z + (Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.5);
      au?.zombieDeath(zombie.x, zombie.z);
    });
    ev.on('explosion', (e) => { if (e.offmap) return; fx.explosion(e.x, e.z, e.r || 3, !!e.heavy, !!e.water); au?.boom?.(e.x, e.z, !!e.heavy); });
    ev.on('vehicleDestroyed', ({ unit }) => { fx.explosion(unit.x, unit.z, 6, true, false); fx.burst(unit.x, 2, unit.z, 30, [0.15, 0.15, 0.15], 3, -1, 3, 1.5); });
    ev.on('structureDestroyed', ({ structure }) => { fx.explosion(structure.x, structure.z, 5, true, false); au?.crash(structure.x, structure.z); });
    ev.on('humanHit', ({ unit }) => { if (unit.isVehicle) { fx.sparks(unit.x, unit.z); return; } fx.blood(unit.x, unit.z, 6); au?.hurt(unit.x, unit.z, unit.controllable); });
    ev.on('humanDied', ({ unit }) => { if (unit.isVehicle) return; fx.blood(unit.x, unit.z, 16); fx.decal(unit.x, unit.z, 0.9); au?.scream(unit.x, unit.z, true); });
    ev.on('humanTurning', ({ unit }) => { fx.infection(unit.x, unit.z, 16); au?.turning(unit.x, unit.z); });
    ev.on('humanReanimated', ({ human, zombie }) => {
      const hv = this.views.get(human.id);
      if (hv) { this.dispose(hv); this.views.delete(human.id); }
      this.ensure(zombie);
      fx.infection(zombie.x, zombie.z, 24);
      au?.groan(zombie.x, zombie.z, true);
    });
    ev.on('barricadeHit', ({ barricade }) => { if (Math.random() < 0.3) fx.debris(barricade.x + (Math.random() - 0.5) * barricade.w, barricade.z + (Math.random() - 0.5) * barricade.d, 3); au?.thud(barricade.x, barricade.z); });
    ev.on('barricadeDestroyed', ({ barricade }) => {
      fx.debris(barricade.x, barricade.z, 40); au?.crash(barricade.x, barricade.z);
      const pv = this.propViews.get(barricade.id);
      if (pv) { pv.dying = 0; }
    });
    ev.on('civilianRescued', ({ civilian }) => { const v = this.views.get(civilian.id); if (v) { this.views.delete(civilian.id); v.rescueT = 0; this.dying.push(v); } au?.ui('rescue'); });
    ev.on('scream', ({ unit }) => au?.scream(unit.x, unit.z, false));
    ev.on('zombieAlerted', ({ zombie }) => { if (Math.random() < 0.25) au?.groan(zombie.x, zombie.z); });
    ev.on('structureHit', ({ structure }) => au?.thud(structure.x, structure.z));
    ev.on('propPlaced', ({ prop }) => { fx.debris(prop.x, prop.z, 8); au?.thud(prop.x, prop.z, true); });
    ev.on('barrierBuilt', ({ barricade }) => { fx.debris(barricade.x, barricade.z, 6); au?.ui('build'); });
  }

  ensure(e) {
    let v = this.views.get(e.id);
    if (v) return v;
    if (e.isVehicle) {
      const vv = createVehicle(e.type.model, e.country, { winter: this.winter });
      vv.root.position.set(e.x, 0, e.z); vv.root.rotation.y = e.yaw;
      this.root.add(vv.root);
      v = { e, vehicle: true, cb: null, root: vv.root, hull: vv.hull, parts: vv.parts, vv, phase: Math.random() * 10, ring: null, fire: 0 };
      vv.parts.shadow.scale.set((e.type.w || 2.5) * 0.7, (e.type.d || 5) * 0.6, 1);
      this.views.set(e.id, v);
      return v;
    }
    const isZ = e.kind === 'zombie';
    const mode = isZ ? 'zombie' : e.controllable ? 'stern' : 'normal';
    const cb = createCountryball({ country: e.country, outfit: e.outfit, variant: e.variant, mode, weapon: isZ ? null : e.weapon?.model, scale: e.scale || 1, gear: e.type?.gear || null, armed: !isZ && (e.controllable || !!e.weapon) });
    cb.root.position.set(e.x, 0, e.z); cb.root.rotation.y = e.yaw;
    this.root.add(cb.root);
    v = { e, cb, phase: Math.random() * 10, kind: e.kind, ring: null, lie: 0 };
    if (isZ && e.state === 'rising') { v.lie = 1; cb.body.rotation.x = -1.35; cb.body.position.y = 0.42; }
    this.views.set(e.id, v);
    return v;
  }
  dispose(v) { if (v.vehicle) { this.root.remove(v.root); v.vv.dispose(); return; } this.root.remove(v.cb.root); v.cb.dispose(); }

  ensureProp(b) {
    let pv = this.propViews.get(b.id);
    if (pv) return pv;
    const g = createProp(b.propId, b.variant, { w: b.w, d: b.d, model: b.model });
    g.position.set(b.x, 0, b.z); g.rotation.y = b.yaw;
    this.root.add(g);
    pv = { b, g, shake: 0 };
    this.propViews.set(b.id, pv);
    return pv;
  }

  setRing(v, color) {
    if (!color) { if (v.ring) v.ring.visible = false; return; }
    if (!v.ring) {
      v.ring = new THREE.Mesh(RING_GEO, ringMat(color)); v.ring.rotation.x = -Math.PI / 2; v.ring.position.y = 0.2;
      if (v.vehicle) { const r = Math.max(1.2, v.e.radius * 1.5); v.ring.scale.setScalar(r); v.root.add(v.ring); } else v.cb.root.add(v.ring);
    }
    v.ring.visible = true; v.ring.material.color.set(color);
  }

  // Level of detail: far-away countryballs drop uniform pieces, weapons and blob shadows (the flag ball
  // stays), which keeps 600-unit battles like Z-Day at a sane number of draw calls.
  lod(v, e) {
    const c = this._camPos; if (!c) return;
    const d2 = (c.x - e.x) ** 2 + (c.z - e.z) ** 2 + c.y * c.y;
    const lim = this._lodR2;
    const hi = d2 < lim;
    if (v.hi === hi) return;
    v.hi = hi;
    const cb = v.cb;
    cb.parts.visible = hi; cb.shadow.visible = hi; cb.ball.castShadow = hi;
    if (cb.gun) cb.gun.visible = hi;
  }

  update(dt) {
    this.time += dt;
    const w = this.world, t = this.time;
    const crowd = w.humans.length + w.zombies.length;
    this._lodR2 = (crowd > 500 ? 48 : crowd > 220 ? 60 : 85) ** 2;
    const seen = this._seen || (this._seen = new Set()); seen.clear();
    for (const h of w.humans) { seen.add(h.id); const v = this.ensure(h); if (v.vehicle) this.animVehicle(v, dt, t); else this.animHuman(v, dt, t); }
    for (const c of w.corpses) { seen.add(c.id); const v = this.views.get(c.id); if (v) this.animCorpse(v, dt, t); }
    for (const z of w.zombies) { seen.add(z.id); this.animZombie(this.ensure(z), dt, t); }
    for (const [id, v] of this.views) if (!seen.has(id)) { this.dispose(v); this.views.delete(id); }

    // dying zombies / rescued civilians
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const v = this.dying[i], b = v.cb.body;
      if (v.rescueT !== undefined) {
        v.rescueT += dt; const s = Math.max(0, 1 - v.rescueT / 0.6); v.cb.root.scale.setScalar(s);
        if (s <= 0) { this.dispose(v); this.dying.splice(i, 1); }
        continue;
      }
      v.dieT += dt;
      b.rotation.x += (1.45 - b.rotation.x) * Math.min(1, dt * 8);
      b.rotation.z += (v.fallDir * 0.4 - b.rotation.z) * Math.min(1, dt * 6);
      b.position.y += (0.4 - b.position.y) * Math.min(1, dt * 6);
      v.cb.ballMat.emissive.setRGB(0, 0, 0);
      if (v.dieT > 9) { const s = Math.max(0, 1 - (v.dieT - 9) / 1.5); v.cb.root.scale.setScalar(s); v.cb.root.position.y = -(1 - s) * 0.5; }
      if (v.dieT > 10.5 || this.dying.length > 70 && v.dieT > 3) { this.dispose(v); this.dying.splice(i, 1); }
    }

    // props / barricades
    const pseen = this._pseen || (this._pseen = new Set()); pseen.clear();
    for (const b of w.barricades) {
      pseen.add(b.id);
      const pv = this.ensureProp(b);
      const carried = !!b.carrier;
      const k = carried ? Math.min(1, dt * 12) : 1;
      pv.g.position.x += (b.x - pv.g.position.x) * k; pv.g.position.z += (b.z - pv.g.position.z) * k;
      pv.g.rotation.y = lerpAngle(pv.g.rotation.y, b.yaw, k);
      pv.g.position.y = carried && !b.def.drivable ? 0.08 + Math.abs(Math.sin(t * 9)) * 0.05 : 0;
      if (b.anim.hit > 0) { pv.g.children[0].position.x = (Math.random() - 0.5) * 0.08; pv.g.children[0].position.z = (Math.random() - 0.5) * 0.08; }
      else { pv.g.children[0].position.x = 0; pv.g.children[0].position.z = 0; }
      const lights = pv.g.children[0].userData.lights;
      if (lights) {
        const on = Math.floor(t * 6) % 2 === 0;
        lights[0].material.emissiveIntensity = on ? 3 : 0.2; lights[1].material.emissiveIntensity = on ? 0.2 : 3;
        lights[0].material.emissive.setHex(0x0033ff); lights[1].material.emissive.setHex(on ? 0x0033ff : 0xff2a2a);
      }
      // damage darkening
      if (b.propId === 'wreck' && Math.random() < dt * 4) this.fx.burst(b.x + (Math.random() - 0.5) * 1.5, 1.6, b.z + (Math.random() - 0.5) * 1.5, 1, [0.12, 0.12, 0.12], 0.8, -0.8, 2.5, 0.3);
      const dmg = 1 - b.hp / b.maxHp;
      if (dmg > 0.5 && !pv.smoked && Math.random() < dt * 3) this.fx.burst(b.x, 1.4, b.z, 1, [0.2, 0.2, 0.2], 0.6, -0.5, 1.5, 0.3);
    }
    this.updateStructures(dt, t);
    for (const [id, pv] of this.propViews) {
      if (pseen.has(id)) continue;
      pv.dying = (pv.dying ?? 0) + dt;
      pv.g.scale.y = Math.max(0.05, 1 - pv.dying * 2);
      pv.g.rotation.z = pv.dying * 0.5;
      if (pv.dying > 0.5) { this.root.remove(pv.g); this.propViews.delete(id); }
    }
  }

  animHuman(v, dt, t) {
    const e = v.e, cb = v.cb, b = cb.body;
    cb.root.visible = !e.inVehicle;
    if (e.inVehicle) return;
    this.lod(v, e);
    cb.root.position.x = e.x; cb.root.position.z = e.z;
    cb.root.rotation.y = lerpAngle(cb.root.rotation.y, e.yaw, Math.min(1, dt * 14));
    const sp = Math.hypot(e.vx, e.vz);
    v.phase += dt * sp * 3.2;
    const hop = sp > 0.15 ? Math.abs(Math.sin(v.phase)) : 0;
    b.position.y = 0.5 + hop * 0.16;
    b.scale.set(1 + hop * 0.03, 1 - (1 - hop) * (sp > 0.15 ? 0.05 : 0) + Math.sin(t * 2 + e.id) * 0.008, 1 + hop * 0.03);
    b.rotation.x = sp > 0.15 ? 0.1 : 0;
    b.rotation.z = 0;
    if (e.anim.shake > 0) { e.anim.shake -= dt; b.rotation.z = Math.sin(t * 45) * 0.12; b.position.x = Math.sin(t * 37) * 0.04; }
    if (e.anim.build > 0) b.position.y = 0.5 + Math.abs(Math.sin(t * 14)) * 0.12;
    // hit flash / infected glow
    const hit = Math.max(0, e.anim.hit) * 4;
    const inf = e.infected ? (0.12 + Math.sin(t * 6) * 0.08) : 0;
    cb.ballMat.emissive.setRGB(hit, inf, 0);
    if (e.infected && Math.random() < dt * 1.5) this.fx.infection(e.x, e.z, 1);
    // shooting
    if (cb.flash) {
      const s = e.anim.shoot;
      cb.flash.visible = s > 0.06;
      if (cb.flash.visible) { cb.flash.rotation.z = Math.random() * 6; cb.flash.lookAt(this._camPos || cb.flash.position); }
      cb.gun.position.z = 0.32 - Math.max(0, s) * 0.6;
      cb.gun.visible = !!e.weapon && v.hi !== false;
    }
    // civilians: scared face while panicking, hidden ones crouch
    if (!e.controllable) {
      const scared = e.anim.panic > 0 || e.state === 'panic';
      if (e.faceMode && !scared) cb.setMode(e.faceMode);
      else if (e.state !== 'hidden') cb.setMode(scared ? 'scared' : 'normal'); else cb.setMode('scared');
      if (e.state === 'hidden') { b.position.y = 0.42; b.scale.y = 0.88; b.position.x = Math.sin(t * 20 + e.id) * 0.01; }
      else if (!(e.anim.shake > 0)) b.position.x = 0;
    }
    // selection ring
    const sel = this.selection.has(e);
    this.setRing(v, sel ? (e.infected ? 0xb6ff3b : 0x46ff7a) : (this.hover === e ? 0xffffff : null));
  }

  animCorpse(v, dt, t) {
    const e = v.e, cb = v.cb, b = cb.body;
    cb.root.visible = true;
    this.setRing(v, null);
    if (cb.flash) cb.flash.visible = false;
    b.rotation.x += (-1.35 - b.rotation.x) * Math.min(1, dt * 8);
    b.position.y += (0.42 - b.position.y) * Math.min(1, dt * 8);
    b.scale.set(1, 1, 1);
    if (e.turning) {
      const k = Math.max(0, 1 - e.deadT / 1.8);
      b.rotation.z = Math.sin(t * 40) * 0.12 * k;
      b.position.x = Math.sin(t * 33) * 0.05 * k;
      cb.ballMat.emissive.setRGB(0.05 * k, 0.5 * k * (0.5 + 0.5 * Math.sin(t * 12)), 0);
      if (Math.random() < dt * 12) this.fx.infection(e.x, e.z, 1);
      if (k > 0.6) cb.setMode('zombie');
    } else {
      cb.ballMat.emissive.setRGB(0, 0, 0);
      cb.setMode('closed');
    }
  }

  animZombie(v, dt, t) {
    const e = v.e, cb = v.cb, b = cb.body;
    this.lod(v, e);
    cb.root.position.x = e.x; cb.root.position.z = e.z;
    cb.root.rotation.y = lerpAngle(cb.root.rotation.y, e.yaw, Math.min(1, dt * 8));
    if (e.state === 'rising') {
      const k = 1 - Math.max(0, e.riseT) / 1.7; // 0→1
      const jerk = k < 0.6 ? Math.sin(t * 30) * 0.15 * (1 - k) : 0;
      b.rotation.x = -1.35 * (1 - easeOutBack(k)) + jerk;
      b.position.y = 0.42 + 0.08 * k;
      b.rotation.z = Math.sin(t * 25) * 0.1 * (1 - k);
      cb.ballMat.emissive.setRGB(0, 0.35 * (1 - k), 0);
      return;
    }
    const sp = Math.hypot(e.vx, e.vz);
    v.phase += dt * (1.5 + sp * 2.4);
    const lurch = Math.abs(Math.sin(v.phase));
    const sub = this.world.map.zombiesSwim && this.world.grid.isWater(e.x, e.z);
    v.sub = (v.sub || 0) + ((sub ? 1 : 0) - (v.sub || 0)) * Math.min(1, dt * 2);
    cb.root.position.y = -v.sub * 0.95;
    if (sub && Math.random() < dt * 0.6) this.fx.burst(e.x, -0.3, e.z, 2, [0.75, 0.85, 0.95], 1.2, 6, 0.5, 0.5);
    b.position.y = 0.5 + (sp > 0.1 ? lurch * 0.1 : 0);
    b.rotation.z = Math.sin(v.phase * 0.5 + e.id) * (sp > 0.1 ? 0.2 : 0.08);
    b.rotation.x = 0.22 + Math.sin(t * 1.3 + e.id) * 0.05;
    const atk = Math.max(0, e.anim.attack);
    if (atk > 0) { const a = Math.sin((1 - atk / 0.35) * Math.PI); b.position.z = a * 0.35; b.rotation.x = 0.22 + a * 0.5; }
    else b.position.z = 0;
    cb.ballMat.emissive.setRGB(Math.max(0, e.anim.hit) * 3, 0, 0);
    this.setRing(v, this.hover === e ? 0xff4040 : (this.attackTargets?.has(e) ? 0xff7b00 : null));
  }

  animVehicle(v, dt, t) {
    const e = v.e, P = v.parts, hull = v.hull;
    v.root.position.x = e.x; v.root.position.z = e.z;
    v.root.rotation.y = lerpAngle(v.root.rotation.y, e.yaw, Math.min(1, dt * 6));
    const sp = Math.hypot(e.vx, e.vz);
    if (P.turret) P.turret.rotation.y = lerpAngle(P.turret.rotation.y, (e.turretYaw ?? e.yaw) - v.root.rotation.y, Math.min(1, dt * 10));
    if (e.air) {
      hull.position.y = e.alt;
      hull.rotation.x = Math.min(0.25, sp * 0.02); hull.rotation.z = Math.sin(t * 0.9 + e.id) * 0.03;
      if (P.rotor) P.rotor.rotation.y += dt * (e.alt > 0.3 || sp > 0 ? 28 : 8);
      if (P.tailRotor) P.tailRotor.rotation.x += dt * 34;
      P.shadow.scale.setScalar(Math.max(1, 6 - e.alt * 0.2)); P.shadow.material.opacity = 0.25 * Math.max(0.3, 1 - e.alt / 25);
      if (e.alt < 2 && sp + e.alt > 0.2 && Math.random() < dt * 20) this.fx.burst(e.x + (Math.random() - 0.5) * 6, 0.3, e.z + (Math.random() - 0.5) * 6, 1, this.winter ? [0.95, 0.97, 1] : [0.6, 0.55, 0.45], 3, 1, 0.8, 2);
    } else if (e.naval) {
      hull.position.y = -0.55 + Math.sin(t * 1.6 + e.id) * 0.08;
      hull.rotation.z = Math.sin(t * 1.1 + e.id) * 0.04; hull.rotation.x = -Math.min(0.08, sp * 0.01);
      if (P.wake) P.wake.material.opacity = Math.min(0.45, sp * 0.06);
    } else {
      const bump = sp > 0.2 ? Math.sin(t * 18 + e.id) * 0.02 : 0;
      hull.position.y = bump; hull.rotation.x = -Math.min(0.04, sp * 0.004);
      if (e.type.tracked && sp > 0.3 && Math.random() < dt * 6) this.fx.burst(e.x - Math.sin(e.yaw) * 3, 0.3, e.z - Math.cos(e.yaw) * 3, 1, this.winter ? [0.95, 0.97, 1] : [0.45, 0.4, 0.33], 1.5, 4, 0.6, 1);
    }
    if (e.anim.hit > 0) { hull.position.x = (Math.random() - 0.5) * 0.08; } else hull.position.x = 0;
    if (P.gun && e.type.deployFire) P.gun.rotation.x = -0.55 - Math.sin(Math.min(1, (e.anim.shoot || 0) * 8)) * 0.1;
    if (P.flash) { P.flash.visible = (e.anim.shoot || 0) > 0.05 || (e.anim.fire2 || 0) > 0.05; if (P.flash.visible) { P.flash.rotation.z = Math.random() * 6; if (this._camPos) P.flash.lookAt(this._camPos); } }
    if (P.beacon) P.beacon.material.emissiveIntensity = Math.floor(t * 3) % 2 ? 2 : 0.2;
    // low HP smoke
    if (e.hp / e.maxHp < 0.4 && Math.random() < dt * 5) this.fx.burst(e.x, (e.alt || 0) + 2, e.z, 1, [0.15, 0.15, 0.15], 1, -1, 2, 0.4);
    const sel = this.selection.has(e);
    this.setRing(v, sel ? 0x46ff7a : (this.hover === e ? 0xffffff : null));
    if (v.ring) v.ring.position.y = 0.2;
  }

  updateStructures(dt, t) {
    for (const st of this.world.structures) {
      let sv = this.structViews.get(st.id);
      if (!sv) {
        if (!st.model) continue;
        const g = createStructure(st.model, st.w || 6, st.d || 6, st.country || this.world.map.country);
        g.position.set(st.x, 0, st.z); g.rotation.y = st.yaw || 0;
        this.root.add(g); sv = { st, g, dead: 0 }; this.structViews.set(st.id, sv);
      }
      const inner = sv.g.children[0];
      if (!st.alive) {
        if (sv.dead < 1) { sv.dead = Math.min(1, sv.dead + dt * 0.8); inner.scale.y = 1 - sv.dead * 0.75; inner.rotation.z = sv.dead * 0.06; }
        if (Math.random() < dt * 3) this.fx.burst(st.x + (Math.random() - 0.5) * st.w * 0.6, 1.5, st.z + (Math.random() - 0.5) * st.d * 0.6, 1, [0.12, 0.12, 0.12], 1, -1, 3, 0.5);
        continue;
      }
      if (st.anim.hit > 0) { inner.position.x = (Math.random() - 0.5) * 0.1; } else inner.position.x = 0;
      const ud = sv.g.userData;
      if (ud.beacon) ud.beacon.material.emissiveIntensity = st.model === 'generator' ? (this.world.lightsOn ? 2 : 0.2) : (Math.floor(t * 1.5) % 2 ? 2.5 : 0.2);
      if (ud.dish) ud.dish.rotation.z = Math.sin(t * 0.3) * 0.5;
      if (st.hp / st.maxHp < 0.5 && Math.random() < dt * 2) this.fx.burst(st.x, 3, st.z, 1, [0.2, 0.2, 0.2], 1, -0.8, 2, 0.6);
    }
  }

  showGhost(propId, x, z, yaw, valid) {
    if (!this.ghost || this.ghost.userData.propId !== propId) {
      if (this.ghost) this.root.remove(this.ghost);
      this.ghost = createProp(propId, 3);
      this.ghost.userData.propId = propId;
      this.ghost.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; o.castShadow = false; } });
      this.root.add(this.ghost);
    }
    this.ghost.visible = true;
    this.ghost.position.set(x, 0, z); this.ghost.rotation.y = yaw;
    const col = valid ? 0x40ff70 : 0xff3030;
    this.ghost.traverse((o) => { if (o.isMesh) o.material.emissive?.setHex(col), o.material.emissiveIntensity = 0.6; });
  }
  hideGhost() { if (this.ghost) this.ghost.visible = false; }
}

function easeOutBack(x) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
