// Cutscene actors: countryballs that can walk, hop, jump, lie down, shake and shoot on a timeline.
import * as THREE from 'three';
import { createCountryball } from '../view/CountryballFactory.js';
import { lerpAngle, yawTo } from '../core/math.js';

export class Actor {
  constructor(stage, { country = 'norway', outfit = 'civilian', variant = 1, mode = 'normal', weapon = null, x = 0, z = 0, y = 0, yaw = 0, scale = 1, name = '' } = {}) {
    this.stage = stage; this.name = name;
    this.cb = createCountryball({ country, outfit, variant, mode, weapon, scale });
    this.root = this.cb.root; this.body = this.cb.body;
    this.x = x; this.z = z; this.y = y; this.yaw = yaw; this.targetYaw = yaw;
    this.root.position.set(x, y, z); this.root.rotation.y = yaw;
    this.walk = null; this.jump = null; this.lieK = 0; this.lieTarget = 0; this.lieFaceUp = true;
    this.shakeT = 0; this.shakeA = 0.12; this.phase = Math.random() * 10; this.flashT = 0; this.tilt = 0;
    stage.scene.add(this.root);
  }
  walkTo(x, z, speed = 1.3) { this.walk = { x, z, speed }; return this; }
  face(target) { this.targetYaw = typeof target === 'number' ? target : yawTo(target.x - this.x, target.z - this.z); return this; }
  jumpTo(x, z, h = 1.2, dur = 0.6, y1 = 0) { this.jump = { x0: this.x, z0: this.z, y0: this.y, x, z, y1, h, dur, t: 0 }; this.face({ x, z }); return this; }
  lie(on = true, faceUp = true) { this.lieTarget = on ? 1 : 0; this.lieFaceUp = faceUp; return this; }
  shake(dur = 1, amp = 0.12) { this.shakeT = dur; this.shakeA = amp; return this; }
  mode(m) { this.cb.setMode(m); return this; }
  fire() { this.flashT = 0.08; return this; }
  muzzle(out = new THREE.Vector3()) { if (this.cb.flash) this.cb.flash.getWorldPosition(out); else out.set(this.x, 0.6, this.z); return out; }
  update(dt, t) {
    let moving = false;
    if (this.walk) {
      const dx = this.walk.x - this.x, dz = this.walk.z - this.z, d = Math.hypot(dx, dz);
      const step = this.walk.speed * dt;
      if (d <= step) { this.x = this.walk.x; this.z = this.walk.z; this.walk = null; }
      else { this.x += (dx / d) * step; this.z += (dz / d) * step; this.targetYaw = yawTo(dx, dz); moving = true; }
    }
    let hop = 0;
    if (this.jump) {
      const j = this.jump; j.t += dt; const k = Math.min(1, j.t / j.dur);
      this.x = j.x0 + (j.x - j.x0) * k; this.z = j.z0 + (j.z - j.z0) * k;
      this.y = j.y0 + (j.y1 - j.y0) * k + Math.sin(k * Math.PI) * j.h;
      if (k >= 1) this.jump = null;
    } else if (moving) { this.phase += dt * this.walk?.speed * 3.4 || dt * 4; hop = Math.abs(Math.sin(this.phase)) * 0.14; }
    this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, dt * 8));
    this.root.position.set(this.x, this.y, this.z); this.root.rotation.y = this.yaw;
    this.lieK += (this.lieTarget - this.lieK) * Math.min(1, dt * 7);
    const b = this.body;
    b.position.y = 0.5 + hop - this.lieK * 0.06;
    b.rotation.x = (this.lieFaceUp ? -1.35 : 1.4) * this.lieK + this.tilt;
    b.rotation.z = 0; b.position.x = 0;
    if (this.shakeT > 0) { this.shakeT -= dt; b.rotation.z = Math.sin(t * 45) * this.shakeA; b.position.x = Math.sin(t * 37) * this.shakeA * 0.4; }
    if (this.cb.flash) { this.flashT -= dt; this.cb.flash.visible = this.flashT > 0; if (this.flashT > 0) this.cb.flash.rotation.z = Math.random() * 6; }
  }
  remove() { this.stage.scene.remove(this.root); }
}

export class Stage {
  constructor(scene) { this.scene = scene; this.actors = {}; this.updaters = []; }
  add(id, opts) { const a = new Actor(this, opts); this.actors[id] = a; return a; }
  a(id) { return this.actors[id]; }
  onUpdate(fn) { this.updaters.push(fn); }
  update(dt, t) {
    for (const k in this.actors) this.actors[k].update(dt, t);
    for (const f of this.updaters) f(dt, t);
  }
  clearActors() { for (const k in this.actors) this.actors[k].remove(); this.actors = {}; this.updaters = []; }
}
