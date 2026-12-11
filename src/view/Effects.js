// Pooled visual effects: bullet tracers, particles (blood, sparks, infection haze, debris),
// ground decals (blood pools) and order markers.
import * as THREE from 'three';
import { radialTexture } from './Textures.js';

export class Effects {
  constructor(scene) {
    this.scene = scene;
    // tracers
    this.maxT = 256;
    const tg = new THREE.BufferGeometry();
    this.tPos = new Float32Array(this.maxT * 6); this.tCol = new Float32Array(this.maxT * 6);
    tg.setAttribute('position', new THREE.BufferAttribute(this.tPos, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(this.tCol, 3));
    this.tracers = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.tracers.frustumCulled = false; scene.add(this.tracers);
    this.tLife = new Float32Array(this.maxT); this.tIdx = 0;
    // particles
    this.maxP = 2000;
    const pg = new THREE.BufferGeometry();
    this.pPos = new Float32Array(this.maxP * 3); this.pCol = new Float32Array(this.maxP * 3);
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.points = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.22, vertexColors: true, map: radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false }));
    this.points.frustumCulled = false; scene.add(this.points);
    this.pVel = new Float32Array(this.maxP * 3); this.pLife = new Float32Array(this.maxP); this.pGrav = new Float32Array(this.maxP); this.pIdx = 0;
    for (let i = 0; i < this.maxP; i++) this.pPos[i * 3 + 1] = -100;
    // big particles (fire, smoke, water spray) for explosions
    this.maxB = 600;
    const bg = new THREE.BufferGeometry();
    this.bPos = new Float32Array(this.maxB * 3); this.bCol = new Float32Array(this.maxB * 3);
    bg.setAttribute('position', new THREE.BufferAttribute(this.bPos, 3));
    bg.setAttribute('color', new THREE.BufferAttribute(this.bCol, 3));
    this.big = new THREE.Points(bg, new THREE.PointsMaterial({ size: 2.2, vertexColors: true, map: radialTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false }));
    this.big.frustumCulled = false; scene.add(this.big);
    this.bVel = new Float32Array(this.maxB * 3); this.bLife = new Float32Array(this.maxB); this.bMax = new Float32Array(this.maxB); this.bBase = new Float32Array(this.maxB * 3); this.bIdx = 0;
    for (let i = 0; i < this.maxB; i++) this.bPos[i * 3 + 1] = -100;
    this.flashes = [];
    // decals
    this.maxD = 220;
    this.decals = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 16), new THREE.MeshBasicMaterial({ color: 0x5a0000, transparent: true, opacity: 0.8, depthWrite: false }), this.maxD);
    this.decals.rotation.x = 0; this.decals.renderOrder = 1; this.dIdx = 0; this.decals.count = 0;
    this.decals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.decals);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    // markers
    this.markers = [];
    this.markerGeo = new THREE.RingGeometry(0.6, 0.85, 28);
  }

  tracer(x0, y0, z0, x1, y1, z1, color = [1, 0.85, 0.5]) {
    const i = this.tIdx; this.tIdx = (this.tIdx + 1) % this.maxT;
    const p = this.tPos, c = this.tCol, k = i * 6;
    p[k] = x0; p[k + 1] = y0; p[k + 2] = z0; p[k + 3] = x1; p[k + 4] = y1; p[k + 5] = z1;
    c[k] = color[0] * 0.3; c[k + 1] = color[1] * 0.3; c[k + 2] = color[2] * 0.3; c[k + 3] = color[0]; c[k + 4] = color[1]; c[k + 5] = color[2];
    this.tLife[i] = 0.07;
  }
  burst(x, y, z, n, color, speed = 2, grav = 9, life = 0.6, spread = 1) {
    for (let j = 0; j < n; j++) {
      const i = this.pIdx; this.pIdx = (this.pIdx + 1) % this.maxP;
      this.pPos[i * 3] = x; this.pPos[i * 3 + 1] = y; this.pPos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2, u = Math.random();
      this.pVel[i * 3] = Math.cos(a) * speed * spread * u; this.pVel[i * 3 + 1] = speed * (0.4 + Math.random()); this.pVel[i * 3 + 2] = Math.sin(a) * speed * spread * u;
      const v = 0.8 + Math.random() * 0.4;
      this.pCol[i * 3] = color[0] * v; this.pCol[i * 3 + 1] = color[1] * v; this.pCol[i * 3 + 2] = color[2] * v;
      this.pLife[i] = life * (0.6 + Math.random() * 0.6); this.pGrav[i] = grav;
    }
  }
  puff(x, y, z, color, vx, vy, vz, life) {
    const i = this.bIdx; this.bIdx = (this.bIdx + 1) % this.maxB;
    this.bPos[i * 3] = x; this.bPos[i * 3 + 1] = y; this.bPos[i * 3 + 2] = z;
    this.bVel[i * 3] = vx; this.bVel[i * 3 + 1] = vy; this.bVel[i * 3 + 2] = vz;
    this.bBase[i * 3] = color[0]; this.bBase[i * 3 + 1] = color[1]; this.bBase[i * 3 + 2] = color[2];
    this.bLife[i] = this.bMax[i] = life;
  }
  explosion(x, z, r = 3, heavy = false, water = false) {
    const n = Math.min(40, Math.round(8 + r * 4 * (heavy ? 1.5 : 1)));
    if (water) {
      for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, u = Math.random(); this.puff(x + Math.cos(a) * u, 0, z + Math.sin(a) * u, [0.85, 0.92, 1], Math.cos(a) * u * 2, 6 + Math.random() * 8, Math.sin(a) * u * 2, 1.2 + Math.random() * 0.6); }
      this.burst(x, 0.2, z, 20, [0.8, 0.9, 1], 6, 12, 1.2, 0.6);
      return;
    }
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, u = Math.random() * r * 0.5;
      this.puff(x + Math.cos(a) * u, 0.6 + Math.random(), z + Math.sin(a) * u, [1, 0.55 + Math.random() * 0.3, 0.15], Math.cos(a) * r * 0.6, 2 + Math.random() * 3, Math.sin(a) * r * 0.6, 0.35 + Math.random() * 0.25);
      this.puff(x + Math.cos(a) * u, 1, z + Math.sin(a) * u, [0.22, 0.21, 0.2], Math.cos(a) * r * 0.25, 1.5 + Math.random() * 2, Math.sin(a) * r * 0.25, 1.8 + Math.random() * 1.5);
    }
    this.burst(x, 0.8, z, Math.round(n * 0.8), [0.35, 0.3, 0.25], 6, 14, 1.1, 1.2);
    this.burst(x, 1, z, 12, [1, 0.8, 0.3], 8, 10, 0.4, 1.4);
    this.decal(x, z, Math.min(3, r * 0.5));
  }
  blood(x, z, n = 8) { this.burst(x, 0.7, z, n, [0.6, 0.02, 0.02], 2.2, 9, 0.5); }
  sparks(x, z) { this.burst(x, 0.9, z, 5, [1, 0.8, 0.3], 3, 10, 0.25); }
  debris(x, z, n = 14) { this.burst(x, 0.8, z, n, [0.45, 0.42, 0.38], 3.5, 12, 0.9, 1.4); }
  infection(x, z, n = 6) { this.burst(x, 0.6, z, n, [0.35, 1, 0.25], 0.8, -0.6, 1.4, 0.6); }
  decal(x, z, r = 0.7) {
    const i = this.dIdx; this.dIdx = (this.dIdx + 1) % this.maxD;
    this._m.compose(new THREE.Vector3(x, 0.16 + (i % 10) * 0.001, z), this._q, new THREE.Vector3(r, r, 1));
    this.decals.setMatrixAt(i, this._m);
    this.decals.count = Math.max(this.decals.count, i + 1);
    this.decals.instanceMatrix.needsUpdate = true;
  }
  marker(x, z, color = 0x6cff6c) {
    let m = this.markers.find((k) => k.life <= 0);
    if (!m) {
      const mesh = new THREE.Mesh(this.markerGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2; this.scene.add(mesh);
      m = { mesh, life: 0 }; this.markers.push(m);
    }
    m.mesh.material.color.set(color); m.mesh.position.set(x, 0.2, z); m.life = 0.6; m.mesh.visible = true;
  }
  update(dt) {
    // tracers
    let any = false;
    for (let i = 0; i < this.maxT; i++) {
      if (this.tLife[i] > 0) {
        this.tLife[i] -= dt; any = true;
        if (this.tLife[i] <= 0) { const k = i * 6; for (let j = 0; j < 6; j++) this.tCol[k + j] = 0; }
      }
    }
    if (any) { this.tracers.geometry.attributes.position.needsUpdate = true; this.tracers.geometry.attributes.color.needsUpdate = true; }
    // particles
    const P = this.pPos, V = this.pVel;
    for (let i = 0; i < this.maxP; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pLife[i] -= dt;
      V[i * 3 + 1] -= this.pGrav[i] * dt;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      if (P[i * 3 + 1] < 0.15 && this.pGrav[i] > 0) { P[i * 3 + 1] = 0.15; V[i * 3] *= 0.5; V[i * 3 + 2] *= 0.5; V[i * 3 + 1] = 0; }
      if (this.pLife[i] <= 0) P[i * 3 + 1] = -100;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    const BP = this.bPos, BV = this.bVel, BC = this.bCol; let anyB = false;
    for (let i = 0; i < this.maxB; i++) {
      if (this.bLife[i] <= 0) continue;
      anyB = true;
      this.bLife[i] -= dt;
      const k = this.bLife[i] / this.bMax[i];
      BV[i * 3] *= 1 - dt * 1.5; BV[i * 3 + 2] *= 1 - dt * 1.5; BV[i * 3 + 1] = BV[i * 3 + 1] * (1 - dt * 1.2) - (this.bBase[i * 3 + 2] > 0.9 ? 9 * dt : 0);
      BP[i * 3] += BV[i * 3] * dt; BP[i * 3 + 1] += BV[i * 3 + 1] * dt; BP[i * 3 + 2] += BV[i * 3 + 2] * dt;
      const f = Math.max(0, k);
      BC[i * 3] = this.bBase[i * 3] * f; BC[i * 3 + 1] = this.bBase[i * 3 + 1] * f; BC[i * 3 + 2] = this.bBase[i * 3 + 2] * f;
      if (this.bLife[i] <= 0) BP[i * 3 + 1] = -100;
    }
    if (anyB) { this.big.geometry.attributes.position.needsUpdate = true; this.big.geometry.attributes.color.needsUpdate = true; }
    for (const m of this.markers) {
      if (m.life <= 0) continue;
      m.life -= dt; const t = Math.max(0, m.life / 0.6);
      m.mesh.scale.setScalar(0.4 + t); m.mesh.material.opacity = t;
      if (m.life <= 0) m.mesh.visible = false;
    }
  }
}
