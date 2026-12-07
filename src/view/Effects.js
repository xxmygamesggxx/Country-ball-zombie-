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
    for (const m of this.markers) {
      if (m.life <= 0) continue;
      m.life -= dt; const t = Math.max(0, m.life / 0.6);
      m.mesh.scale.setScalar(0.4 + t); m.mesh.material.opacity = t;
      if (m.life <= 0) m.mesh.visible = false;
    }
  }
}
