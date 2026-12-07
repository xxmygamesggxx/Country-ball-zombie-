// Mirrors simulation entities as animated 3D countryballs and props. Pure presentation: reads sim
// state every frame and reacts to sim events (shots, deaths, reanimation) with effects and sound.
import * as THREE from 'three';
import { createCountryball } from './CountryballFactory.js';
import { createProp } from './PropFactory.js';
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
    this.wire();
  }

  wire() {
    const ev = this.world.events, fx = this.fx, au = this.audio;
    ev.on('shot', (e) => {
      const v = this.views.get(e.shooter.id);
      let sx = e.x0, sz = e.z0, sy = 0.55;
      if (v && v.cb.flash) { const p = new THREE.Vector3(); v.cb.flash.getWorldPosition(p); sx = p.x; sy = p.y; sz = p.z; }
      fx.tracer(sx, sy, sz, e.x1, 0.55 + Math.random() * 0.2, e.z1, e.shooter.typeId === 'army_rifleman' ? [1, 0.7, 0.35] : [1, 0.9, 0.55]);
      if (e.hit) fx.blood(e.x1, e.z1, 4); else fx.sparks(e.x1, e.z1);
      au?.shot(e.x0, e.z0, e.weapon);
    });
    ev.on('zombieKilled', ({ zombie }) => {
      const v = this.views.get(zombie.id);
      if (v) { this.views.delete(zombie.id); v.dieT = 0; v.fallDir = Math.random() < 0.5 ? 1 : -1; this.dying.push(v); }
      fx.blood(zombie.x, zombie.z, 12); fx.decal(zombie.x + (Math.random() - 0.5) * 0.4, zombie.z + (Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.5);
      au?.zombieDeath(zombie.x, zombie.z);
    });
    ev.on('humanHit', ({ unit }) => { fx.blood(unit.x, unit.z, 6); au?.hurt(unit.x, unit.z, unit.controllable); });
    ev.on('humanDied', ({ unit }) => { fx.blood(unit.x, unit.z, 16); fx.decal(unit.x, unit.z, 0.9); au?.scream(unit.x, unit.z, true); });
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
    const isZ = e.kind === 'zombie';
    const mode = isZ ? 'zombie' : e.controllable ? 'stern' : 'normal';
    const cb = createCountryball({ country: e.country, outfit: e.outfit, variant: e.variant, mode, weapon: isZ ? null : e.weapon?.model, scale: e.scale || 1 });
    cb.root.position.set(e.x, 0, e.z); cb.root.rotation.y = e.yaw;
    this.root.add(cb.root);
    v = { e, cb, phase: Math.random() * 10, kind: e.kind, ring: null, lie: 0 };
    if (isZ && e.state === 'rising') { v.lie = 1; cb.body.rotation.x = -1.35; cb.body.position.y = 0.42; }
    this.views.set(e.id, v);
    return v;
  }
  dispose(v) { this.root.remove(v.cb.root); v.cb.dispose(); }

  ensureProp(b) {
    let pv = this.propViews.get(b.id);
    if (pv) return pv;
    const g = createProp(b.propId, b.variant);
    g.position.set(b.x, 0, b.z); g.rotation.y = b.yaw;
    this.root.add(g);
    pv = { b, g, shake: 0 };
    this.propViews.set(b.id, pv);
    return pv;
  }

  setRing(v, color) {
    if (!color) { if (v.ring) v.ring.visible = false; return; }
    if (!v.ring) { v.ring = new THREE.Mesh(RING_GEO, ringMat(color)); v.ring.rotation.x = -Math.PI / 2; v.ring.position.y = 0.2; v.cb.root.add(v.ring); }
    v.ring.visible = true; v.ring.material.color.set(color);
  }

  update(dt) {
    this.time += dt;
    const w = this.world, t = this.time;
    const seen = this._seen || (this._seen = new Set()); seen.clear();
    for (const h of w.humans) { seen.add(h.id); this.animHuman(this.ensure(h), dt, t); }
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
      const dmg = 1 - b.hp / b.maxHp;
      if (dmg > 0.5 && !pv.smoked && Math.random() < dt * 3) this.fx.burst(b.x, 1.4, b.z, 1, [0.2, 0.2, 0.2], 0.6, -0.5, 1.5, 0.3);
    }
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
      cb.gun.visible = !!e.weapon;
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
    b.position.y = 0.5 + (sp > 0.1 ? lurch * 0.1 : 0);
    b.rotation.z = Math.sin(v.phase * 0.5 + e.id) * (sp > 0.1 ? 0.2 : 0.08);
    b.rotation.x = 0.22 + Math.sin(t * 1.3 + e.id) * 0.05;
    const atk = Math.max(0, e.anim.attack);
    if (atk > 0) { const a = Math.sin((1 - atk / 0.35) * Math.PI); b.position.z = a * 0.35; b.rotation.x = 0.22 + a * 0.5; }
    else b.position.z = 0;
    cb.ballMat.emissive.setRGB(Math.max(0, e.anim.hit) * 3, 0, 0);
    this.setRing(v, this.hover === e ? 0xff4040 : (this.attackTargets?.has(e) ? 0xff7b00 : null));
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
