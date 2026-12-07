// RTS camera: smooth pan / rotate / zoom around a ground target, clamped to map bounds.
import * as THREE from 'three';
import { clamp } from '../core/math.js';

export class CameraRig {
  constructor(camera, { x = 0, z = 0, yaw = 0.0, pitch = 0.95, dist = 34, bounds = null } = {}) {
    this.camera = camera;
    this.home = { x, z, yaw, pitch, dist };
    this.goal = { x, z, yaw, pitch, dist };
    this.cur = { x, z, yaw, pitch, dist };
    this.bounds = bounds;
    this.minDist = 9; this.maxDist = 95;
    this.minPitch = 0.42; this.maxPitch = 1.42;
    this.shake = 0;
    this.enabled = true;
  }
  forward() { return { x: -Math.sin(this.goal.yaw), z: -Math.cos(this.goal.yaw) }; }
  right() { return { x: Math.cos(this.goal.yaw), z: -Math.sin(this.goal.yaw) }; }
  pan(dx, dz) { // dx: right, dz: forward, in metres
    const f = this.forward(), r = this.right();
    this.goal.x += r.x * dx + f.x * dz;
    this.goal.z += r.z * dx + f.z * dz;
    this.clampGoal();
  }
  panScreen(px, py, viewH) { // drag in pixels → metres at the current zoom
    const m = (this.cur.dist * 1.0) / viewH;
    this.pan(-px * m, py * m / Math.max(0.5, Math.sin(this.cur.pitch)));
  }
  rotate(dyaw, dpitch = 0) {
    this.goal.yaw += dyaw;
    this.goal.pitch = clamp(this.goal.pitch + dpitch, this.minPitch, this.maxPitch);
  }
  zoom(factor) { this.goal.dist = clamp(this.goal.dist * factor, this.minDist, this.maxDist); }
  focus(x, z, dist) { this.goal.x = x; this.goal.z = z; if (dist) this.goal.dist = dist; this.clampGoal(); }
  reset() { Object.assign(this.goal, this.home); }
  snap() { Object.assign(this.cur, this.goal); this.apply(); }
  clampGoal() {
    const b = this.bounds; if (!b) return;
    this.goal.x = clamp(this.goal.x, b.minX, b.minX + b.w);
    this.goal.z = clamp(this.goal.z, b.minZ, b.minZ + b.h);
  }
  update(dt) {
    const k = 1 - Math.exp(-dt * 9), kr = 1 - Math.exp(-dt * 12);
    const c = this.cur, g = this.goal;
    c.x += (g.x - c.x) * k; c.z += (g.z - c.z) * k;
    c.yaw += (g.yaw - c.yaw) * kr; c.pitch += (g.pitch - c.pitch) * kr;
    c.dist += (g.dist - c.dist) * k;
    this.apply();
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2);
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
    }
  }
  apply() {
    const c = this.cur;
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    this.camera.position.set(c.x + Math.sin(c.yaw) * cp * c.dist, sp * c.dist, c.z + Math.cos(c.yaw) * cp * c.dist);
    this.camera.lookAt(c.x, 0, c.z);
  }
  // Screen → ground plane (y=0) intersection
  groundPoint(ndcX, ndcY, out = new THREE.Vector3()) {
    const rc = this._rc || (this._rc = new THREE.Raycaster());
    rc.setFromCamera({ x: ndcX, y: ndcY }, this.camera);
    const plane = this._pl || (this._pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
    return rc.ray.intersectPlane(plane, out);
  }
}
