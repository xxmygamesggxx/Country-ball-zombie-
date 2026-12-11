// Vehicles, barricade props and street furniture built from primitives.
import * as THREE from 'three';
import { checkerTexture, stripeTexture, textTexture, radialTexture, flagTexture } from './Textures.js';

const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  wheel: new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14),
  cone: new THREE.ConeGeometry(1, 1, 10),
  sphere: new THREE.SphereGeometry(1, 12, 8),
  plane: new THREE.PlaneGeometry(1, 1),
  bag: new THREE.CapsuleGeometry(0.22, 0.6, 4, 8),
};
const mc = new Map();
export function M(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!mc.has(k)) mc.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...o }));
  return mc.get(k);
}
export function box(m, w, h, d, x = 0, y = 0, z = 0, parent) {
  const o = new THREE.Mesh(G.box, m); o.scale.set(w, h, d); o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true;
  if (parent) parent.add(o);
  return o;
}
export function cyl(m, r, h, x, y, z, parent, rt) {
  const o = new THREE.Mesh(G.cyl, m); o.scale.set(r, h, r); o.position.set(x, y, z); o.castShadow = true;
  if (rt) o.rotation.set(...rt);
  if (parent) parent.add(o);
  return o;
}
const glass = () => M(0x1c2a38, { roughness: 0.15, metalness: 0.6 });
const black = () => M(0x111111, { roughness: 0.9 });

function wheels(g, w, d, y = 0.36) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const wh = new THREE.Mesh(G.wheel, black()); wh.rotation.z = Math.PI / 2;
    wh.position.set(sx * (w / 2 - 0.08), y, sz * (d / 2 - 0.85)); g.add(wh);
  }
}

function carBody(g, color, w, d, { cabinColor, tall = false } = {}) {
  const bodyM = M(color, { metalness: 0.35, roughness: 0.4 });
  box(bodyM, w, tall ? 1.3 : 0.7, d, 0, tall ? 1.05 : 0.65, 0, g);
  if (!tall) {
    box(glass(), w * 0.86, 0.55, d * 0.5, 0, 1.25, -0.15, g);
    box(M(cabinColor ?? color, { metalness: 0.35, roughness: 0.4 }), w * 0.88, 0.07, d * 0.46, 0, 1.55, -0.15, g);
  } else {
    box(glass(), w * 1.01, 0.5, 1.0, 0, 1.3, d / 2 - 0.7, g);
  }
  box(M(0xfff6c8, { emissive: 0xffe9a0, emissiveIntensity: 0.6 }), 0.35, 0.15, 0.05, -w / 2 + 0.35, tall ? 0.85 : 0.72, d / 2 + 0.01, g);
  box(M(0xfff6c8, { emissive: 0xffe9a0, emissiveIntensity: 0.6 }), 0.35, 0.15, 0.05, w / 2 - 0.35, tall ? 0.85 : 0.72, d / 2 + 0.01, g);
  box(M(0x8a0000, { emissive: 0x550000 }), 0.3, 0.12, 0.05, -w / 2 + 0.3, tall ? 0.85 : 0.72, -d / 2 - 0.01, g);
  box(M(0x8a0000, { emissive: 0x550000 }), 0.3, 0.12, 0.05, w / 2 - 0.3, tall ? 0.85 : 0.72, -d / 2 - 0.01, g);
  wheels(g, w, d);
}

function policeLivery(g, w, d, tall) {
  const chk = new THREE.MeshStandardMaterial({ map: checkerTexture('#1d4fa8', '#ffd21f', 10), roughness: 0.5 });
  chk.map = chk.map.clone(); chk.map.needsUpdate = true; chk.map.repeat.set(Math.round(d * 2), 1);
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(G.plane, chk); p.scale.set(d * 0.96, 0.22, 1);
    p.position.set(sx * (w / 2 + 0.01), tall ? 0.9 : 0.62, 0); p.rotation.y = sx * Math.PI / 2; g.add(p);
    const t = new THREE.Mesh(G.plane, new THREE.MeshBasicMaterial({ map: textTexture('POLITI', { bg: null, fg: '#1d3f8a', font: 'bold 70px Arial' }), transparent: true }));
    t.scale.set(1.8, 0.34, 1); t.position.set(sx * (w / 2 + 0.015), tall ? 1.25 : 0.88, -0.3); t.rotation.y = sx * Math.PI / 2; g.add(t);
  }
  // light bar
  const bar = new THREE.Group(); bar.position.set(0, tall ? 1.76 : 1.62, -0.15);
  const l = box(M(0x2244ff, { emissive: 0x0033ff, emissiveIntensity: 2 }), 0.55, 0.14, 0.26, -0.3, 0, 0, bar);
  const r = box(M(0x2244ff, { emissive: 0x0033ff, emissiveIntensity: 2 }), 0.55, 0.14, 0.26, 0.3, 0, 0, bar);
  l.material = l.material.clone(); r.material = r.material.clone();
  g.add(bar);
  g.userData.lights = [l, r];
}

const CAR_COLORS = [0x8b1e2d, 0x23395d, 0xc7c9cc, 0x2b2b2b, 0x4f6d4a, 0xb5651d, 0xe8e8e8, 0x3c5a7a];

export function createProp(propId, variant = 0, o = {}) {
  const g = new THREE.Group();
  const inner = new THREE.Group(); g.add(inner);
  switch (propId) {
    case 'police_car': carBody(inner, 0xf4f6f8, 2.0, 4.6, { cabinColor: 0xf4f6f8 }); policeLivery(inner, 2.0, 4.6, false); break;
    case 'police_van': carBody(inner, 0xf4f6f8, 2.2, 5.4, { tall: true }); policeLivery(inner, 2.2, 5.4, true); break;
    case 'car': carBody(inner, CAR_COLORS[variant % CAR_COLORS.length], 2.0, 4.4); inner.rotation.z = (variant % 5 - 2) * 0.01; break;
    case 'dumpster': {
      box(M(0x2f6b3a, { roughness: 0.8 }), 2.6, 1.25, 1.6, 0, 0.72, 0, inner);
      const lid = box(M(0x1f4a28, { roughness: 0.8 }), 2.62, 0.1, 1.0, 0, 1.4, -0.35, inner); lid.rotation.x = -0.35;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(black(), 0.09, 0.18, sx * 1.1, 0.09, sz * 0.6, inner);
      break;
    }
    case 'road_barrier': {
      const sm = new THREE.MeshStandardMaterial({ map: stripeTexture('#d4141a', '#ffffff', 6), roughness: 0.5 });
      box(sm, 3.4, 0.35, 0.12, 0, 0.95, 0, inner);
      box(sm, 3.4, 0.25, 0.12, 0, 0.45, 0, inner);
      for (const sx of [-1.4, 1.4]) { box(M(0x333333), 0.08, 1.15, 0.08, sx, 0.6, 0, inner); box(M(0x333333), 0.12, 0.06, 0.7, sx, 0.03, 0, inner); }
      box(M(0xffb000, { emissive: 0xff8800, emissiveIntensity: 1.2 }), 0.14, 0.14, 0.14, -1.4, 1.22, 0, inner);
      break;
    }
    case 'sandbags': {
      const bm = M(0xb59c6a, { roughness: 1 });
      for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - (row === 2 ? 1 : 0); i++) {
        const b = new THREE.Mesh(G.bag, bm); b.rotation.z = Math.PI / 2;
        b.position.set(-1.35 + i * 0.9 + (row % 2) * 0.45, 0.22 + row * 0.38, (row % 2 ? 0.1 : -0.1)); b.castShadow = true; inner.add(b);
        const b2 = b.clone(); b2.position.z = row % 2 ? -0.25 : 0.25; if (row < 2) inner.add(b2);
      }
      break;
    }
    case 'bus': { // crashed Oslo tram
      box(M(0x2f63b5, { roughness: 0.5 }), 2.6, 2.4, 11, 0, 1.6, 0, inner);
      box(glass(), 2.65, 0.9, 10, 0, 2.1, 0, inner);
      box(M(0xf2f2f2), 2.66, 0.25, 11, 0, 0.6, 0, inner);
      inner.rotation.z = 0.12;
      break;
    }
    case 'concrete': { // Jersey barrier
      const c = M(0xb9bbb6, { roughness: 1 });
      box(c, 3.3, 0.35, 0.85, 0, 0.18, 0, inner); box(c, 3.3, 0.6, 0.35, 0, 0.65, 0, inner);
      box(M(0xd9a400), 3.32, 0.12, 0.37, 0, 0.9, 0, inner);
      break;
    }
    case 'hedgehog': { // Czech hedgehogs
      const st = M(0x3a3632, { roughness: 0.7, metalness: 0.4 });
      for (const x of [-1.2, 0, 1.2]) for (let k = 0; k < 3; k++) { const b = box(st, 0.16, 1.8, 0.16, x, 0.7, 0, inner); b.rotation.set(k === 0 ? 0.9 : k === 1 ? -0.9 : 0, k === 2 ? 0 : 0.3, k === 2 ? Math.PI / 2 - 0.2 : 0); }
      break;
    }
    case 'container': {
      const col = [0x9b2f20, 0x2f6b9b, 0x9b8a2f, 0x2f7b4a, 0x6b6f75][variant % 5];
      box(M(col, { roughness: 0.7, metalness: 0.3 }), 2.45, 2.6, 6.05, 0, 1.3, 0, inner);
      for (let z = -2.6; z <= 2.6; z += 0.5) box(M(col, { roughness: 0.6 }), 2.5, 2.5, 0.08, 0, 1.3, z, inner);
      break;
    }
    case 'checkpoint': {
      const c = M(0xb9bbb6, { roughness: 1 });
      box(c, 1.2, 1.1, 1.2, -2.4, 0.55, 0, inner); box(c, 1.2, 1.1, 1.2, 2.4, 0.55, 0, inner);
      const arm = box(M(0xf2f2f2), 4.4, 0.18, 0.18, 0, 1.0, 0, inner); void arm;
      for (let i = -1.8; i <= 1.8; i += 0.9) box(M(0xd01a1a), 0.4, 0.2, 0.2, i, 1.0, 0, inner);
      box(c, 5.8, 0.5, 0.7, 0, 0.25, 0.3, inner);
      break;
    }
    case 'log_pile': {
      const wd = M(0x6b4a2e, { roughness: 1 });
      for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) cyl(wd, 0.3, 3.4, 0, 0.3 + r * 0.5, -0.6 + i * 0.6 + r * 0.3, inner, [0, 0, Math.PI / 2]);
      break;
    }
    case 'gap': { // collapsed bridge span: a hole in the deck with broken edges
      const w = o.w ?? 10, d = o.d ?? 15;
      const hole = new THREE.Mesh(G.plane, M(0x0b1622, { roughness: 0.3 })); hole.rotation.x = -Math.PI / 2; hole.scale.set(w * 0.9, d * 0.9, 1); hole.position.y = 0.03; inner.add(hole);
      const rub = M(0x77787a, { roughness: 1 });
      for (let i = 0; i < 10; i++) { const b = box(rub, 1 + (i % 3) * 0.5, 0.5, 0.8, (i / 9 - 0.5) * w * 0.9, 0.2, (i % 2 ? 1 : -1) * d * 0.46, inner); b.rotation.y = i * 0.7; }
      break;
    }
    case 'wreck': {
      const wr = createWreckLite(o.w ?? 3, o.d ?? 6, o.model || '');
      inner.add(wr);
      break;
    }
    default: box(M(0x888888), 2, 1, 2, 0, 0.5, 0, inner);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export function createTree() {
  const g = new THREE.Group();
  cyl(M(0x4a3426, { roughness: 1 }), 0.15, 1.6, 0, 0.8, 0, g);
  const green = M(0x1f3d2b, { roughness: 1 }), snow = M(0xeef3f7, { roughness: 1 });
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(G.cone, green); c.scale.set(1.3 - i * 0.3, 1.4, 1.3 - i * 0.3); c.position.y = 1.9 + i * 0.75; c.castShadow = true; g.add(c);
    const s = new THREE.Mesh(G.cone, snow); s.scale.set(0.8 - i * 0.2, 0.45, 0.8 - i * 0.2); s.position.y = 2.38 + i * 0.75; g.add(s);
  }
  return g;
}

export function createLamp() {
  const g = new THREE.Group();
  const pm = M(0x23272c, { metalness: 0.6, roughness: 0.4 });
  cyl(pm, 0.07, 5, 0, 2.5, 0, g);
  box(pm, 0.08, 0.08, 1.1, 0, 4.95, 0.5, g);
  box(M(0xffe2a6, { emissive: 0xffc46b, emissiveIntensity: 2.2 }), 0.4, 0.14, 0.4, 0, 4.85, 1.0, g);
  const glow = new THREE.Mesh(G.plane, new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,190,110,0.55)', 'rgba(255,160,80,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2; glow.scale.set(9, 9, 1); glow.position.set(0, 0.06, 1.0); g.add(glow);
  return g;
}

export function createBench() {
  const g = new THREE.Group();
  const wood = M(0x6e4b2a, { roughness: 0.9 }), iron = M(0x222222);
  box(wood, 1.8, 0.08, 0.5, 0, 0.5, 0, g); box(wood, 1.8, 0.4, 0.06, 0, 0.8, -0.24, g);
  for (const sx of [-0.8, 0.8]) box(iron, 0.06, 0.5, 0.5, sx, 0.25, 0, g);
  box(M(0xf4f7fa, { roughness: 1 }), 1.7, 0.05, 0.45, 0, 0.56, 0, g);
  return g;
}

export function createChristmasTree() {
  const g = new THREE.Group();
  cyl(M(0x4a3426), 0.3, 1.2, 0, 0.6, 0, g);
  const green = M(0x18402a, { roughness: 1 });
  const bulbs = [];
  for (let i = 0; i < 5; i++) {
    const c = new THREE.Mesh(G.cone, green); const s = 2.6 - i * 0.45; c.scale.set(s, 2.2, s); c.position.y = 2 + i * 1.3; c.castShadow = true; g.add(c);
    for (let k = 0; k < 9 - i; k++) {
      const a = (k / (9 - i)) * Math.PI * 2 + i;
      const col = [0xff3030, 0xffd700, 0x30a0ff, 0xffffff][k % 4];
      const b = new THREE.Mesh(G.sphere, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2 }));
      b.scale.setScalar(0.12); b.position.set(Math.cos(a) * s * 0.75, 1.3 + i * 1.3, Math.sin(a) * s * 0.75); g.add(b); bulbs.push(b);
    }
  }
  const star = new THREE.Mesh(G.sphere, M(0xffe066, { emissive: 0xffd700, emissiveIntensity: 3 })); star.scale.setScalar(0.3); star.position.y = 8.6; g.add(star);
  const light = new THREE.PointLight(0xffc070, 18, 18, 1.6); light.position.y = 4; g.add(light);
  g.userData.bulbs = bulbs;
  return g;
}

export function createFlagPole(flagId = 'norway', h = 7) {
  const g = new THREE.Group();
  cyl(M(0xdddddd, { metalness: 0.6 }), 0.06, h, 0, h / 2, 0, g);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.3, 8, 1), new THREE.MeshStandardMaterial({ map: flagTexture(flagId), side: THREE.DoubleSide, roughness: 0.8 }));
  f.position.set(0.95, h - 0.75, 0); g.add(f);
  g.userData.flag = f;
  return g;
}

export function createStreetSign(text) {
  const g = new THREE.Group();
  cyl(M(0x555555, { metalness: 0.5 }), 0.05, 2.8, 0, 1.4, 0, g);
  const p = new THREE.Mesh(G.plane, new THREE.MeshStandardMaterial({ map: textTexture(text, { bg: '#1f4e9c', fg: '#ffffff', font: 'bold 46px Arial', border: '#ffffff' }), side: THREE.DoubleSide }));
  p.scale.set(2.2, 0.42, 1); p.position.set(0, 2.6, 0); g.add(p);
  return g;
}

export function createArmyTruck() {
  const g = new THREE.Group();
  const olive = M(0x4e5a36, { roughness: 0.8 });
  box(olive, 2.4, 1.6, 2.2, 0, 1.5, 2.6, g);
  box(glass(), 2.2, 0.6, 0.05, 0, 1.9, 3.71, g);
  box(olive, 2.4, 0.4, 6, 0, 0.9, -0.6, g);
  box(M(0x5c6440, { roughness: 1 }), 2.5, 1.9, 4.6, 0, 2.05, -1.4, g);
  for (const z of [2.6, -0.5, -2.6]) for (const sx of [-1, 1]) {
    const wh = new THREE.Mesh(G.wheel, black()); wh.scale.set(1.3, 1.2, 1.3); wh.rotation.z = Math.PI / 2; wh.position.set(sx * 1.15, 0.45, z); g.add(wh);
  }
  box(M(0xfff6c8, { emissive: 0xffe9a0, emissiveIntensity: 1.5 }), 0.3, 0.2, 0.05, -0.8, 1.2, 3.72, g);
  box(M(0xfff6c8, { emissive: 0xffe9a0, emissiveIntensity: 1.5 }), 0.3, 0.2, 0.05, 0.8, 1.2, 3.72, g);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function createHelicopter() {
  const g = new THREE.Group();
  const body = M(0x2b3440, { metalness: 0.4, roughness: 0.5 });
  const cab = new THREE.Mesh(G.sphere, body); cab.scale.set(1.3, 1.2, 2.4); cab.position.y = 1.6; g.add(cab);
  box(glass(), 1.6, 0.8, 1.2, 0, 1.9, 1.6, g);
  box(body, 0.35, 0.35, 4.5, 0, 1.9, -3.8, g);
  box(body, 0.1, 1.2, 0.8, 0, 2.4, -5.9, g);
  for (const sx of [-1, 1]) box(M(0x111111), 0.1, 0.1, 3.2, sx * 1.1, 0.25, 0, g);
  const rotor = new THREE.Group(); rotor.position.y = 3.0; g.add(rotor);
  box(M(0x111111), 9, 0.05, 0.35, 0, 0, 0, rotor); box(M(0x111111), 0.35, 0.05, 9, 0, 0, 0, rotor);
  const tail = new THREE.Group(); tail.position.set(0.25, 2.3, -5.9); g.add(tail);
  box(M(0x111111), 0.04, 1.6, 0.18, 0, 0, 0, tail);
  box(M(0xff4d00, { emissive: 0xff2200, emissiveIntensity: 2 }), 0.12, 0.12, 0.12, 0, 0.75, -5.9, g);
  g.userData.rotor = rotor; g.userData.tail = tail;
  return g;
}

function createWreckLite(w, d, model) {
  const g = new THREE.Group();
  const burnt = M(0x2a2622, { roughness: 1 }), rust = M(0x4a2e1e, { roughness: 1 });
  if (/^heli/.test(model)) { box(burnt, w * 0.5, 1.4, d * 0.6, 0, 0.7, 0, g).rotation.z = 0.5; box(rust, 0.4, 0.4, d * 0.35, 0.3, 0.4, -d * 0.45, g).rotation.y = 0.4; return g; }
  box(burnt, w * 0.9, 1.1, d * 0.9, 0, 0.75, 0, g);
  box(rust, w * 0.7, 0.6, d * 0.4, 0.1, 1.55, -0.2, g).rotation.y = 0.25;
  if (/mbt|artillery|ifv|engineer/.test(model)) cyl(burnt, 0.14, d * 0.5, 0.4, 1.6, d * 0.3, g, [Math.PI / 2 - 0.25, 0.3, 0]);
  for (const sx of [-1, 1]) box(M(0x151515, { roughness: 1 }), 0.4, 0.7, d * 0.8, sx * w * 0.45, 0.35, 0, g);
  return g;
}
