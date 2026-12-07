// Shared WebGL renderer + scene helpers (night lighting, fog, falling snow).
import * as THREE from 'three';

export class Renderer {
  constructor(container, { quality = 'high' } = {}) {
    this.quality = quality;
    const r = new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 2 : 1.25));
    r.setSize(container.clientWidth, container.clientHeight);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = quality !== 'low';
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(r.domElement);
    r.domElement.id = 'gl';
    this.r = r; this.container = container;
    this.camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.1, 600);
    window.addEventListener('resize', () => this.resize());
  }
  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.r.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  render(scene, camera = this.camera) { this.r.render(scene, camera); }
}

// Night-time Oslo / generic outdoor lighting rig.
export function addLighting(scene, { sky = 0x8ea4c8, ground = 0x2a2f38, hemi = 0.85, sun = 0xbfd0ff, sunI = 1.25, fog = 0x18202c, fogDensity = 0.0085, bg = 0x121a26, shadowSize = 2048 } = {}) {
  scene.background = new THREE.Color(bg);
  scene.fog = new THREE.FogExp2(fog, fogDensity);
  const h = new THREE.HemisphereLight(sky, ground, hemi); scene.add(h);
  const d = new THREE.DirectionalLight(sun, sunI);
  d.position.set(-30, 60, 25);
  d.castShadow = true;
  d.shadow.mapSize.set(shadowSize, shadowSize);
  const c = d.shadow.camera; c.left = -45; c.right = 45; c.top = 45; c.bottom = -45; c.near = 1; c.far = 160;
  d.shadow.bias = -0.0006; d.shadow.normalBias = 0.03;
  scene.add(d); scene.add(d.target);
  return { hemi: h, sun: d, follow(x, z) { d.position.set(x - 30, 60, z + 25); d.target.position.set(x, 0, z); } };
}

export class Snowfall {
  constructor(scene, { count = 2200, area = 90, height = 40, speed = 2.2 } = {}) {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { p[i * 3] = (Math.random() - 0.5) * area; p[i * 3 + 1] = Math.random() * height; p[i * 3 + 2] = (Math.random() - 0.5) * area; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    const m = new THREE.PointsMaterial({ size: 0.28, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.85 });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false;
    this.area = area; this.height = height; this.speed = speed; this.count = count;
    scene.add(this.points);
  }
  update(dt, cx, cz, wind = 0.6) {
    const a = this.points.geometry.attributes.position, p = a.array, A = this.area;
    const t = performance.now() * 0.001;
    for (let i = 0; i < this.count; i++) {
      const k = i * 3;
      p[k + 1] -= this.speed * dt * (0.7 + (i % 7) * 0.08);
      p[k] += (wind + Math.sin(t + i) * 0.3) * dt;
      if (p[k + 1] < 0) { p[k + 1] = this.height; p[k] = cx + (Math.random() - 0.5) * A; p[k + 2] = cz + (Math.random() - 0.5) * A; }
      if (p[k] - cx > A / 2) p[k] -= A; else if (p[k] - cx < -A / 2) p[k] += A;
      if (p[k + 2] - cz > A / 2) p[k + 2] -= A; else if (p[k + 2] - cz < -A / 2) p[k + 2] += A;
    }
    a.needsUpdate = true;
  }
}
