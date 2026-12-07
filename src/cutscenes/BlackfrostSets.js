// The Blackfrost world for cutscenes 1–4: an Arctic drilling camp, the facility exterior, Lab 4 and
// the staff washroom. Built once into one scene; each cutscene frames a different area.
import * as THREE from 'three';
import { groundTexture, textTexture, radialTexture } from '../view/Textures.js';
import { M, box, cyl, createHelicopter, createProp, createFlagPole } from '../view/PropFactory.js';
import { Snowfall } from '../view/Renderer.js';

export const AREA = { LAB: { x: 0, z: 0 }, WASH: { x: 40, z: 0 }, FAC: { x: 200, z: 0 }, CAMP: { x: 600, z: 0 } };

let built = null;
export function blackfrostWorld() {
  if (built) return built;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0f1a2a);
  scene.fog = new THREE.FogExp2(0x9fb4cc, 0.012);
  const hemi = new THREE.HemisphereLight(0xc6d8ff, 0x3a4250, 1.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc89a, 1.1); sun.position.set(400, 40, 200); sun.target.position.set(600, 0, 0); scene.add(sun, sun.target);
  const anim = { drill: null, heli: null, monitor: null, lights: [], core: null, fac: [] };

  // snowy terrain beyond interiors
  const snowT = groundTexture('snow').clone(); snowT.needsUpdate = true; snowT.repeat.set(120, 60);
  const geo = new THREE.PlaneGeometry(1400, 700, 140, 70);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + 300, y = pos.getY(i);
    const nearCamp = Math.hypot(x - 600, y) < 40, nearFac = Math.hypot(x - 200, y) < 70, nearIn = x < 70 && Math.abs(y) < 30;
    let h = Math.sin(x * 0.02) * Math.cos(y * 0.025) * 3 + Math.sin(x * 0.07 + y * 0.05) * 1.2;
    if (nearCamp || nearFac || nearIn) h = 0;
    else h *= Math.min(1, (Math.min(Math.hypot(x - 600, y) - 40, Math.hypot(x - 200, y) - 70)) / 60);
    pos.setZ(i, Math.max(0, h));
  }
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: snowT, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(300, -0.02, 0); scene.add(ground);
  const snow = new Snowfall(scene, { count: 1800, area: 80, height: 30, speed: 3 });

  // ===== CAMP =====
  {
    const C = AREA.CAMP, g = new THREE.Group(); g.position.set(C.x, 0, C.z); scene.add(g);
    // ice cliff
    const ice = new THREE.MeshStandardMaterial({ color: 0x9fd4ff, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88, emissive: 0x0a2a44 });
    for (let i = 0; i < 26; i++) {
      const b = box(ice, 4 + Math.random() * 6, 6 + Math.random() * 12, 4 + Math.random() * 5, -50 + i * 4 + Math.random() * 2, 3, -22 - Math.random() * 6, g);
      b.rotation.y = Math.random() * 0.5; b.rotation.z = (Math.random() - 0.5) * 0.15;
    }
    // drilling rig
    const rig = new THREE.Group(); g.add(rig);
    const steel = M(0xd14b1f, { metalness: 0.5, roughness: 0.5 });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; const leg = cyl(steel, 0.12, 9, Math.cos(a) * 1.6, 4.2, Math.sin(a) * 1.6, rig); leg.rotation.set(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18); }
    box(steel, 1.2, 0.8, 1.2, 0, 8.6, 0, rig);
    const bit = cyl(M(0x777777, { metalness: 0.8, roughness: 0.3 }), 0.18, 7, 0, 3.6, 0, rig);
    box(M(0x333333), 3, 1.2, 2, -3.5, 0.6, -1.5, rig); // engine
    anim.drill = bit;
    // ice core with something inside
    const core = new THREE.Group(); core.position.set(0, -2, 0); g.add(core);
    const coreIce = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 2.4, 20), new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.6, roughness: 0.05, emissive: 0x1a4a5a }));
    core.add(coreIce);
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 1), new THREE.MeshStandardMaterial({ color: 0x40ff60, emissive: 0x30ff40, emissiveIntensity: 2.5, roughness: 0.4 }));
    core.add(blob);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(80,255,90,0.9)', 'rgba(40,255,60,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(2.5, 2.5, 1); core.add(glow);
    const coreLight = new THREE.PointLight(0x50ff60, 0, 8, 1.5); core.add(coreLight);
    anim.core = { g: core, blob, glow, light: coreLight };
    // containment case
    const caseG = new THREE.Group(); caseG.position.set(4, 0, 4); g.add(caseG);
    box(M(0xb8bec6, { metalness: 0.8, roughness: 0.3 }), 1.4, 0.6, 0.8, 0, 0.3, 0, caseG);
    box(M(0xffd400), 1.42, 0.08, 0.82, 0, 0.45, 0, caseG);
    anim.case = caseG;
    // tents, snowmobiles, lights, flag
    for (const [x, z, r] of [[-10, 6, 0.4], [-14, -4, -0.3], [11, -8, 1]]) {
      const tent = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.6, 4), M(0xe8591a, { roughness: 1 })); tent.position.set(x, 1.3, z); tent.rotation.y = r + Math.PI / 4; g.add(tent);
    }
    for (const [x, z, r] of [[-5, 10, 0.3], [-2, 12, 0.1]]) {
      const sm = new THREE.Group(); sm.position.set(x, 0, z); sm.rotation.y = r; g.add(sm);
      box(M(0xffd400, { metalness: 0.3 }), 0.9, 0.6, 2.4, 0, 0.6, 0, sm); box(M(0x222222), 1.2, 0.1, 2.8, 0, 0.1, 0, sm); box(glass(), 0.8, 0.35, 0.1, 0, 1.05, 0.6, sm);
    }
    for (const [x, z] of [[-7, -6], [8, 6]]) {
      cyl(M(0x333333), 0.06, 5, x, 2.5, z, g);
      box(M(0xffffff, { emissive: 0xfff2d0, emissiveIntensity: 3 }), 0.8, 0.4, 0.3, x, 5, z, g);
      const pl = new THREE.PointLight(0xfff0d0, 25, 30, 1.5); pl.position.set(x, 4.8, z); g.add(pl);
    }
    const fp = createFlagPole('norway', 6); fp.position.set(-3, 0, -8); g.add(fp); anim.campFlag = fp.userData.flag;
    // helicopter on the ice
    const heli = createHelicopter(); heli.position.set(16, 0, 10); heli.rotation.y = -2.2; g.add(heli);
    anim.heli = heli;
  }

  // ===== FACILITY EXTERIOR =====
  {
    const F = AREA.FAC, g = new THREE.Group(); g.position.set(F.x, 0, F.z); scene.add(g);
    const wall = M(0x6f7780, { roughness: 0.8 }), dark = M(0x3b4148), winM = M(0x9fd0ff, { emissive: 0x6fa8e8, emissiveIntensity: 1.2 });
    box(wall, 46, 9, 20, 0, 4.5, -12, g);
    box(dark, 47, 0.6, 21, 0, 9.3, -12, g);
    for (let i = 0; i < 14; i++) box(winM, 1.8, 1.2, 0.1, -19 + i * 3, 6, -1.95, g);
    for (let i = 0; i < 14; i++) box(winM, 1.8, 1.2, 0.1, -19 + i * 3, 3, -1.95, g);
    box(wall, 18, 6, 14, -32, 3, 12, g); box(wall, 12, 5, 12, 30, 2.5, 14, g);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(0xf2f4f6, { roughness: 0.5 })); dome.position.set(14, 9.6, -16); g.add(dome);
    cyl(M(0x888888, { metalness: 0.7 }), 0.15, 14, -16, 16, -16, g);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(18, 1.6), new THREE.MeshStandardMaterial({ map: textTexture('BLACKFROST RESEARCH FACILITY', { w: 1024, h: 96, bg: '#10161d', fg: '#d6e6f5', font: 'bold 60px Arial' }), emissive: 0xffffff, emissiveMap: textTexture('BLACKFROST RESEARCH FACILITY', { w: 1024, h: 96, bg: '#000', fg: '#9fd0ff', font: 'bold 60px Arial' }), emissiveIntensity: 0.9 }));
    sign.position.set(0, 7.8, -1.9); g.add(sign);
    box(M(0x2a2f35), 4, 3.2, 0.2, 0, 1.6, -1.9, g); // entrance
    box(M(0xffe9a0, { emissive: 0xffd070, emissiveIntensity: 1.6 }), 3.6, 0.15, 0.6, 0, 3.35, -1.6, g);
    // fence
    const fm = M(0x55606b, { metalness: 0.6 });
    for (let x = -60; x <= 60; x += 4) { cyl(fm, 0.06, 3, x, 1.5, 34, g); }
    box(new THREE.MeshStandardMaterial({ color: 0x55606b, transparent: true, opacity: 0.35 }), 120, 2.6, 0.05, 0, 1.5, 34, g);
    // guard booth + barrier at gate
    box(M(0xdfe3e8), 3, 2.8, 3, 8, 1.4, 30, g); box(winM, 2.6, 1, 0.1, 8, 1.9, 31.55, g);
    const arm = box(M(0xd4141a), 7, 0.15, 0.15, 3, 1.1, 32, g); anim.gateArm = arm;
    // helipad
    const pad = new THREE.Mesh(new THREE.CircleGeometry(7, 32), M(0x3a3f46)); pad.rotation.x = -Math.PI / 2; pad.position.set(28, 0.03, 22); g.add(pad);
    const H = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: textTexture('H', { w: 128, h: 128, bg: null, fg: '#ffffff', font: 'bold 110px Arial' }), transparent: true })); H.rotation.x = -Math.PI / 2; H.position.set(28, 0.05, 22); g.add(H);
    // floodlights
    for (const [x, z] of [[-24, 4], [24, 4], [0, 20], [28, 30]]) {
      cyl(M(0x333333), 0.1, 7, x, 3.5, z, g);
      box(M(0xffffff, { emissive: 0xf0f6ff, emissiveIntensity: 3 }), 1, 0.4, 0.4, x, 7, z, g);
      const pl = new THREE.PointLight(0xe8f0ff, 60, 40, 1.4); pl.position.set(x, 6.8, z); g.add(pl);
    }
    // parked car for Solberg
    const car = createProp('car', 3); car.position.set(-14, 0, 18); car.rotation.y = Math.PI / 2; g.add(car); anim.solbergCar = car;
    for (let i = 0; i < 4; i++) { const c = createProp('car', i + 5); c.position.set(-22 - i * 3, 0, 18); c.rotation.y = Math.PI / 2; g.add(c); }
  }

  // ===== LAB 4 (interior) =====
  {
    const L = AREA.LAB, g = new THREE.Group(); g.position.set(L.x, 0, L.z); scene.add(g);
    room(g, 16, 12, 4.2, 0xd5dde3, 'tiles');
    // observation window on the north wall
    box(new THREE.MeshStandardMaterial({ color: 0x223344, transparent: true, opacity: 0.5, roughness: 0.05, metalness: 0.6 }), 7, 2, 0.1, -2, 2.2, -5.9, g);
    box(M(0x8a96a0), 7.2, 0.15, 0.3, -2, 1.15, -5.85, g);
    // bed
    const bed = new THREE.Group(); bed.position.set(0, 0, 0.5); g.add(bed);
    box(M(0xc4ccd3, { metalness: 0.6, roughness: 0.3 }), 1.6, 0.12, 3, 0, 0.85, 0, bed);
    box(M(0xf2f5f8, { roughness: 1 }), 1.5, 0.15, 2.9, 0, 0.97, 0, bed);
    box(M(0xe6f0fa, { roughness: 1 }), 1.1, 0.18, 0.5, 0, 1.12, -1.1, bed);
    for (const [x, z] of [[-0.7, -1.4], [0.7, -1.4], [-0.7, 1.4], [0.7, 1.4]]) cyl(M(0x9aa3ab, { metalness: 0.7 }), 0.04, 0.85, x, 0.42, z, bed);
    // heart monitor with live ECG canvas
    const mon = new THREE.Group(); mon.position.set(1.8, 0, -0.8); g.add(mon);
    cyl(M(0x666e76, { metalness: 0.6 }), 0.05, 1.6, 0, 0.8, 0, mon);
    box(M(0x23272c), 0.9, 0.65, 0.12, 0, 1.85, 0, mon);
    const ecgC = document.createElement('canvas'); ecgC.width = 256; ecgC.height = 160;
    const ecgT = new THREE.CanvasTexture(ecgC);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.55), new THREE.MeshBasicMaterial({ map: ecgT }));
    screen.position.set(0, 1.85, 0.065); mon.add(screen); mon.rotation.y = -0.7;
    anim.monitor = { canvas: ecgC, tex: ecgT, mode: 'slow', bpm: 52, hist: new Array(256).fill(80), x: 0, beatT: 0 };
    // IV stand, cabinets, desk, computers
    cyl(M(0xb0b8c0, { metalness: 0.7 }), 0.03, 2.2, -1.3, 1.1, -0.4, g);
    box(new THREE.MeshStandardMaterial({ color: 0xcff0ff, transparent: true, opacity: 0.7 }), 0.2, 0.32, 0.08, -1.3, 2.0, -0.4, g);
    for (let i = 0; i < 4; i++) box(M(0xe8ecef), 1.4, 2.2, 0.6, -7.3, 1.1, -4 + i * 1.5, g).rotation.y = Math.PI / 2;
    box(M(0x8c939a), 3, 0.08, 1.2, 5.2, 1.0, -4.2, g);
    for (const x of [4.4, 6]) { box(M(0x1a1d21), 0.9, 0.6, 0.06, x, 1.45, -4.6, g); box(M(0x4fa8ff, { emissive: 0x2a6fbf, emissiveIntensity: 1.3 }), 0.8, 0.5, 0.02, x, 1.45, -4.56, g); }
    box(M(0xf2c200), 1.5, 0.5, 0.05, 6.5, 3.0, 5.95, g).material = new THREE.MeshStandardMaterial({ map: textTexture('LAB 4 · BIOHAZARD', { w: 512, h: 128, bg: '#f2c200', fg: '#111', font: 'bold 48px Arial' }) });
    // sealed sample canister glowing green on the counter
    const can = cyl(new THREE.MeshStandardMaterial({ color: 0x80ff90, emissive: 0x30ff50, emissiveIntensity: 1.5, transparent: true, opacity: 0.8 }), 0.12, 0.35, 5.6, 1.22, -4.0, g);
    anim.canister = can;
    // syringe prop
    const syr = new THREE.Group(); g.add(syr); syr.visible = false;
    box(new THREE.MeshStandardMaterial({ color: 0xc8ffd0, emissive: 0x30ff50, emissiveIntensity: 1, transparent: true, opacity: 0.8 }), 0.05, 0.05, 0.28, 0, 0, 0, syr);
    box(M(0xcccccc, { metalness: 0.8 }), 0.01, 0.01, 0.16, 0, 0, 0.21, syr);
    anim.syringe = syr;
    // lights
    for (const [x, z] of [[-4, -2], [3, -2], [0, 3]]) {
      box(M(0xffffff, { emissive: 0xffffff, emissiveIntensity: 2 }), 1.6, 0.05, 0.4, x, 4.15, z, g);
      const pl = new THREE.PointLight(0xeaf4ff, 9, 12, 1.5); pl.position.set(x, 3.9, z); g.add(pl); anim.lights.push(pl);
    }
    const red = new THREE.PointLight(0xff2020, 0, 14, 1.5); red.position.set(0, 3.5, 0); g.add(red); anim.alarm = red;
  }

  // ===== WASHROOM =====
  {
    const W = AREA.WASH, g = new THREE.Group(); g.position.set(W.x, 0, W.z); scene.add(g);
    room(g, 8, 6, 3.2, 0xbfd1cf, 'tiles');
    box(M(0xf2f4f6), 1.6, 0.25, 0.6, 0, 1.0, -2.65, g); // sink
    cyl(M(0xb0b8c0, { metalness: 0.9, roughness: 0.2 }), 0.03, 0.3, 0, 1.25, -2.85, g);
    box(new THREE.MeshStandardMaterial({ color: 0x9fb3c8, metalness: 1, roughness: 0.05 }), 1.6, 1.1, 0.04, 0, 2.0, -2.95, g); // mirror
    for (let i = 0; i < 5; i++) box(M(0x5a7a8c), 0.6, 2, 0.5, -3.6, 1, -2 + i * 0.65, g);
    const pl = new THREE.PointLight(0xf0fff4, 6, 9, 1.5); pl.position.set(0, 2.9, -1); g.add(pl);
    box(M(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1.6 }), 1.2, 0.05, 0.3, 0, 3.15, -1, g);
    anim.washLight = pl;
  }

  built = { scene, hemi, sun, anim, snow, update(dt, t) { updateAnim(built, dt, t); } };
  return built;
}

function glass() { return M(0x1c2a38, { roughness: 0.15, metalness: 0.6 }); }

function room(g, w, d, h, wallCol, floorKind) {
  const ft = groundTexture(floorKind).clone(); ft.needsUpdate = true; ft.repeat.set(w / 2, d / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.4 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02; g.add(floor);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: wallCol, side: THREE.BackSide, roughness: 0.9 }));
  walls.position.y = h / 2; g.add(walls);
  box(M(0x6b7680), w, 0.2, 0.05, 0, 0.1, -d / 2 + 0.03, g);
}

function updateAnim(B, dt, t) {
  const a = B.anim;
  if (a.drill && a.drill.userData.spin) a.drill.rotation.y += dt * 12;
  if (a.heli) { a.heli.userData.rotor.rotation.y += dt * (a.heli.userData.spin || 0); a.heli.userData.tail.rotation.x += dt * (a.heli.userData.spin || 0) * 1.5; }
  if (a.core) { const k = 0.5 + Math.sin(t * 3) * 0.5; a.core.blob.material.emissiveIntensity = 1.5 + k * 2; a.core.glow.material.opacity = 0.5 + k * 0.5; a.core.blob.rotation.y += dt; a.core.blob.scale.setScalar(1 + Math.sin(t * 7) * 0.06); }
  if (a.campFlag) { const p = a.campFlag.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(t * 6 + x * 3) * 0.15 * (x + 0.9)); } p.needsUpdate = true; }
  if (a.canister) a.canister.material.emissiveIntensity = 1.2 + Math.sin(t * 4) * 0.5;
  // ECG monitor
  const m = a.monitor;
  if (m) {
    m.beatT += dt;
    const period = 60 / Math.max(1, m.bpm);
    const steps = Math.ceil(dt * 120);
    for (let s = 0; s < steps; s++) {
      let y = 80;
      if (m.mode !== 'flat') {
        const ph = (m.beatT % period) / period;
        if (ph < 0.04) y = 80 - Math.sin(ph / 0.04 * Math.PI) * (m.mode === 'erratic' ? 60 : 45);
        else if (ph < 0.07) y = 80 + Math.sin((ph - 0.04) / 0.03 * Math.PI) * 18;
        if (m.mode === 'erratic') y += (Math.random() - 0.5) * 30;
      }
      m.hist[m.x] = y; m.x = (m.x + 1) % 256;
    }
    if (m.mode !== 'flat' && m.beatT % period < dt && m.onBeat) m.onBeat();
    const c = m.canvas.getContext('2d');
    c.fillStyle = '#031208'; c.fillRect(0, 0, 256, 160);
    c.strokeStyle = m.mode === 'flat' ? '#ff4040' : '#3dff6a'; c.lineWidth = 2; c.beginPath();
    for (let i = 0; i < 256; i++) { const idx = (m.x + i) % 256; i ? c.lineTo(i, m.hist[idx]) : c.moveTo(i, m.hist[idx]); }
    c.stroke();
    c.fillStyle = m.mode === 'flat' ? '#ff4040' : '#3dff6a'; c.font = 'bold 26px monospace'; c.fillText(m.mode === 'flat' ? '---' : String(Math.round(m.bpm)), 180, 150);
    c.font = '14px monospace'; c.fillText('HR', 150, 150);
    m.tex.needsUpdate = true;
  }
  B.snow.update(dt, B.snowCenter?.x ?? 600, B.snowCenter?.z ?? 0, 2.5);
}
