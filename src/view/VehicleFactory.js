// Military vehicles, emplacements, aircraft and boats built from primitives. Each nation gets its own
// paint (from COUNTRIES[c].army.camo, whitewashed on snow maps) and its flag on hull and turret, so mixed
// coalitions are readable at a glance. Returned parts (turret, rotor, flash...) are animated by WorldView.
import * as THREE from 'three';
import { COUNTRIES } from '../data/countries.js';
import { flagTexture } from './Textures.js';
import { M, box, cyl } from './PropFactory.js';

const G = {
  wheel: new THREE.CylinderGeometry(0.5, 0.5, 0.4, 14),
  road: new THREE.CylinderGeometry(0.34, 0.34, 0.3, 12),
  plane: new THREE.PlaneGeometry(1, 1),
  disc: new THREE.CircleGeometry(1, 24),
  sphere: new THREE.SphereGeometry(1, 14, 10),
  flash: new THREE.PlaneGeometry(1.1, 1.1),
};
const COAST_GUARD = { iceland: true };
const flagMats = new Map();
function flagMat(country) {
  const id = COUNTRIES[country]?.flag || country;
  if (!flagMats.has(id)) flagMats.set(id, new THREE.MeshStandardMaterial({ map: flagTexture(id), roughness: 0.7, side: THREE.DoubleSide }));
  return flagMats.get(id);
}
function paint(country, winter) {
  if (COAST_GUARD[country]) return { base: 0xe9ecef, dark: 0x1d2b46, accent: 0xff6a13 };
  const a = COUNTRIES[country]?.army || {};
  const c = new THREE.Color(a.camo ?? 0x55603e);
  if (winter) c.lerp(new THREE.Color(0xdfe4e8), 0.55);
  const d = c.clone().multiplyScalar(0.62);
  return { base: c.getHex(), dark: d.getHex(), accent: a.accent ?? 0xffffff };
}
function flagOn(g, country, w, h, x, y, z, ry = 0, rx = 0) {
  const f = new THREE.Mesh(G.plane, flagMat(country)); f.scale.set(w, h, 1); f.position.set(x, y, z); f.rotation.set(rx, ry, 0); g.add(f); return f;
}
function wheelsRow(g, n, w, d, y = 0.5, r = 1) {
  const m = M(0x16181a, { roughness: 0.95 });
  for (let i = 0; i < n; i++) for (const sx of [-1, 1]) {
    const wh = new THREE.Mesh(G.wheel, m); wh.rotation.z = Math.PI / 2; wh.scale.setScalar(r);
    wh.position.set(sx * (w / 2 - 0.1), y * r, -d / 2 + 1 + (i * (d - 2)) / Math.max(1, n - 1)); wh.castShadow = true; g.add(wh);
  }
}
function tracks(g, w, d, h = 1.0) {
  const t = M(0x1e1f20, { roughness: 1 }), rw = M(0x2e3134, { roughness: 0.8 });
  for (const sx of [-1, 1]) {
    box(t, 0.7, h, d, sx * (w / 2 - 0.35), h / 2, 0, g);
    for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(G.road, rw); r.rotation.z = Math.PI / 2; r.position.set(sx * (w / 2 + 0.02), h * 0.42, -d / 2 + 0.7 + (i * (d - 1.4)) / 5); g.add(r); }
  }
}
function muzzle(parent, z, y = 0, s = 1) {
  const m = new THREE.Mesh(G.flash, new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  m.position.set(0, y, z); m.scale.setScalar(s); m.visible = false; parent.add(m); return m;
}
function cab(g, p, w, x, y, z, h = 1.6, d = 2.0) {
  box(M(p.base), w, h, d, x, y + h / 2, z, g);
  box(M(0x1c2a38, { roughness: 0.2, metalness: 0.5 }), w * 0.9, h * 0.38, 0.06, x, y + h * 0.68, z + d / 2 + 0.01, g);
}
function redCross(g, x, y, z, s = 0.9, ry = 0) {
  const w = M(0xffffff), r = M(0xd01a1a);
  const p = box(w, s, s, 0.04, x, y, z, g); p.rotation.y = ry;
  const a = box(r, s * 0.7, s * 0.22, 0.05, x, y, z, g); a.rotation.y = ry;
  const b = box(r, s * 0.22, s * 0.7, 0.05, x, y, z, g); b.rotation.y = ry;
}

// ---------------------------------------------------------------------------------------------- models
const BUILD = {
  mbt(g, p, c, parts) {
    tracks(g, 3.7, 7.6, 1.0);
    box(M(p.base), 3.0, 0.9, 7.2, 0, 1.25, 0, g);
    box(M(p.dark), 3.6, 0.12, 7.0, 0, 1.0, 0, g);
    const t = parts.turret = new THREE.Group(); t.position.set(0, 1.7, -0.3); g.add(t);
    box(M(p.base), 2.5, 0.75, 3.0, 0, 0.35, 0, t);
    box(M(p.dark), 0.9, 0.35, 0.9, 0.7, 0.9, -0.6, t);
    const gun = cyl(M(p.dark), 0.12, 4.6, 0, 0.4, 3.6, t, [Math.PI / 2, 0, 0]); void gun;
    cyl(M(p.dark), 0.2, 0.6, 0, 0.4, 5.6, t, [Math.PI / 2, 0, 0]);
    flagOn(t, c, 0.9, 0.6, 1.26, 0.4, 0, Math.PI / 2); flagOn(t, c, 0.9, 0.6, -1.26, 0.4, 0, -Math.PI / 2);
    parts.flash = muzzle(t, 6.2, 0.4, 1.8);
  },
  ifv(g, p, c, parts) {
    tracks(g, 3.2, 6.6, 0.95);
    box(M(p.base), 2.7, 1.2, 6.4, 0, 1.45, 0, g);
    box(M(p.base), 2.6, 0.5, 1.4, 0, 1.0, 3.3, g).rotation.x = -0.5;
    const t = parts.turret = new THREE.Group(); t.position.set(0, 2.05, 0.3); g.add(t);
    box(M(p.dark), 1.7, 0.6, 1.9, 0, 0.3, 0, t);
    cyl(M(0x222222), 0.07, 2.6, 0, 0.35, 2.1, t, [Math.PI / 2, 0, 0]);
    flagOn(g, c, 0.9, 0.6, 1.36, 1.5, -1.6, Math.PI / 2); flagOn(g, c, 0.9, 0.6, -1.36, 1.5, -1.6, -Math.PI / 2);
    parts.flash = muzzle(t, 3.4, 0.35, 0.9);
  },
  apc(g, p, c, parts) {
    wheelsRow(g, 4, 2.9, 7.2, 0.5);
    box(M(p.base), 2.7, 1.5, 7.0, 0, 1.55, 0, g);
    box(M(p.base), 2.5, 0.7, 1.2, 0, 1.4, 3.6, g).rotation.x = -0.6;
    const t = parts.turret = new THREE.Group(); t.position.set(0, 2.35, 0.6); g.add(t);
    cyl(M(p.dark), 0.5, 0.3, 0, 0.15, 0, t);
    cyl(M(0x1a1a1a), 0.05, 1.5, 0, 0.35, 0.8, t, [Math.PI / 2, 0, 0]);
    flagOn(g, c, 0.9, 0.6, 1.36, 1.8, -1.5, Math.PI / 2); flagOn(g, c, 0.9, 0.6, -1.36, 1.8, -1.5, -Math.PI / 2);
    parts.flash = muzzle(t, 1.6, 0.35, 0.6);
  },
  armored_car(g, p, c, parts) {
    wheelsRow(g, 2, 2.4, 5.2, 0.5);
    box(M(p.base), 2.25, 1.3, 5.0, 0, 1.35, 0, g);
    box(M(0x1c2a38, { roughness: 0.2, metalness: 0.5 }), 2.0, 0.45, 0.06, 0, 1.75, 2.51, g);
    const t = parts.turret = new THREE.Group(); t.position.set(0, 2.05, -0.3); g.add(t);
    box(M(p.dark), 0.9, 0.45, 0.5, 0, 0.22, 0.15, t);
    cyl(M(0x1a1a1a), 0.05, 1.3, 0, 0.32, 0.8, t, [Math.PI / 2, 0, 0]);
    flagOn(g, c, 0.8, 0.55, 1.14, 1.4, -0.8, Math.PI / 2); flagOn(g, c, 0.8, 0.55, -1.14, 1.4, -0.8, -Math.PI / 2);
    parts.flash = muzzle(t, 1.5, 0.32, 0.6);
  },
  recon_vehicle(g, p, c, parts) {
    BUILD.armored_car(g, p, c, parts);
    const mast = cyl(M(0x2a2a2a), 0.05, 2.4, -0.7, 3.0, -1.6, g); void mast;
    box(M(p.dark), 0.5, 0.35, 0.35, -0.7, 4.2, -1.6, g);
  },
  security_vehicle(g, p, c, parts) {
    wheelsRow(g, 2, 2.2, 5.0, 0.45);
    box(M(0xf2f2f2), 2.1, 1.1, 4.8, 0, 1.15, 0, g);
    box(M(0xffb300), 2.12, 0.25, 4.82, 0, 1.0, 0, g);
    box(M(0x1c2a38, { roughness: 0.2 }), 1.9, 0.5, 2.4, 0, 1.95, -0.2, g);
    const bar = box(M(0xff8a00, { emissive: 0xff6a00, emissiveIntensity: 1.5 }), 1.2, 0.15, 0.3, 0, 2.3, 0.2, g); parts.beacon = bar;
    const t = parts.turret = new THREE.Group(); t.position.set(0, 2.25, -1.3); g.add(t);
    cyl(M(0x1a1a1a), 0.05, 1.2, 0, 0.2, 0.6, t, [Math.PI / 2, 0, 0]);
    flagOn(g, c, 0.7, 0.5, 1.06, 1.2, 0, Math.PI / 2); flagOn(g, c, 0.7, 0.5, -1.06, 1.2, 0, -Math.PI / 2);
    parts.flash = muzzle(t, 1.3, 0.2, 0.5);
  },
  bv206(g, p, c, parts) {
    for (const z of [1.9, -1.9]) {
      const sub = new THREE.Group(); sub.position.z = z; g.add(sub); tracks(sub, 2.0, 3.2, 0.8);
      box(M(p.base), 1.9, 1.5, 3.2, 0, 1.5, 0, sub);
      box(M(0x1c2a38, { roughness: 0.2 }), 1.8, 0.4, 0.05, 0, 1.9, 1.61, sub);
    }
    const t = parts.turret = new THREE.Group(); t.position.set(0, 2.3, 1.6); g.add(t);
    cyl(M(0x1a1a1a), 0.05, 1.2, 0, 0.2, 0.6, t, [Math.PI / 2, 0, 0]);
    flagOn(g, c, 0.8, 0.55, 0.96, 1.6, -1.9, Math.PI / 2); flagOn(g, c, 0.8, 0.55, -0.96, 1.6, -1.9, -Math.PI / 2);
    parts.flash = muzzle(t, 1.3, 0.2, 0.5);
  },
  truck(g, p, c, parts, o = {}) {
    wheelsRow(g, 3, 2.5, 7.0, 0.5);
    box(M(p.dark), 2.3, 0.35, 6.8, 0, 0.9, 0, g);
    cab(g, p, 2.4, 0, 1.05, 2.4, 1.7, 2.0);
    const cargo = o.cargo ?? 0x4d5236;
    box(M(cargo), 2.45, 1.9, 4.4, 0, 2.05, -1.0, g);
    flagOn(g, c, 0.9, 0.6, 1.23, 2.2, -1.0, Math.PI / 2); flagOn(g, c, 0.9, 0.6, -1.23, 2.2, -1.0, -Math.PI / 2);
    void parts;
  },
  supply_truck(g, p, c, parts) {
    BUILD.truck(g, p, c, parts, { cargo: p.base });
    const crate = M(0x6b5a3a);
    for (let i = 0; i < 3; i++) box(crate, 0.9, 0.6, 0.9, -0.6 + i * 0.6, 3.3, -1.2 + (i % 2) * 0.9, g);
    box(M(0xffcf5a), 2.46, 0.3, 0.06, 0, 2.6, 1.21, g);
  },
  medevac(g, p, c, parts) {
    wheelsRow(g, 3, 2.6, 6.4, 0.5);
    box(M(p.base), 2.5, 1.9, 6.2, 0, 1.7, 0, g);
    redCross(g, 1.27, 1.9, -0.6, 1.1, Math.PI / 2); redCross(g, -1.27, 1.9, -0.6, 1.1, -Math.PI / 2);
    const roof = new THREE.Group(); roof.position.set(0, 2.67, 0); roof.rotation.x = -Math.PI / 2; g.add(roof); redCross(roof, 0, 0, 0, 1.3, 0);
    const b = box(M(0x3a7bff, { emissive: 0x2a5bff, emissiveIntensity: 1.5 }), 0.8, 0.14, 0.25, 0, 2.72, 2.6, g); parts.beacon = b;
    flagOn(g, c, 0.7, 0.5, 1.26, 1.6, 2.0, Math.PI / 2);
  },
  engineer_vehicle(g, p, c, parts) {
    tracks(g, 3.4, 7.2, 1.0);
    box(M(p.base), 2.8, 1.1, 6.6, 0, 1.45, 0, g);
    box(M(0xd9a400), 3.6, 1.0, 0.35, 0, 0.75, 3.9, g); // dozer blade
    const t = parts.turret = new THREE.Group(); t.position.set(0, 2.0, -0.5); g.add(t);
    box(M(p.dark), 1.6, 0.8, 1.8, 0, 0.4, 0, t);
    const arm = box(M(0xd9a400), 0.3, 0.3, 3.4, 0.6, 1.2, 0.8, t); arm.rotation.x = -0.35;
    flagOn(g, c, 0.9, 0.6, 1.41, 1.5, -1.2, Math.PI / 2); flagOn(g, c, 0.9, 0.6, -1.41, 1.5, -1.2, -Math.PI / 2);
    parts.flash = muzzle(t, 1.2, 0.5, 0.5);
  },
  artillery(g, p, c, parts) {
    tracks(g, 3.5, 7.6, 1.0);
    box(M(p.base), 3.0, 1.0, 7.0, 0, 1.4, 0, g);
    const t = parts.turret = new THREE.Group(); t.position.set(0, 1.9, -1.0); g.add(t);
    box(M(p.base), 2.8, 1.3, 3.6, 0, 0.65, 0, t);
    const gun = new THREE.Group(); gun.position.set(0, 0.9, 1.7); gun.rotation.x = -0.55; t.add(gun); parts.gun = gun;
    cyl(M(p.dark), 0.14, 6.0, 0, 0, 3.0, gun, [Math.PI / 2, 0, 0]);
    flagOn(t, c, 0.9, 0.6, 1.41, 0.7, 0, Math.PI / 2); flagOn(t, c, 0.9, 0.6, -1.41, 0.7, 0, -Math.PI / 2);
    parts.flash = muzzle(gun, 6.2, 0, 2.2);
  },
  mortar_team(g, p, c, parts) {
    const bag = M(0x8a7a55, { roughness: 1 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; box(bag, 0.9, 0.35, 0.35, Math.cos(a) * 1.0, 0.18, Math.sin(a) * 1.0, g).rotation.y = -a; }
    const t = parts.turret = new THREE.Group(); t.position.set(0, 0.2, 0); g.add(t);
    const tube = new THREE.Group(); tube.rotation.x = -0.9; t.add(tube);
    cyl(M(0x2a2e26), 0.09, 1.3, 0, 0.65, 0, tube);
    flagOn(g, c, 0.5, 0.35, 0, 0.6, -1.15, Math.PI);
    parts.flash = muzzle(tube, 0, 1.35, 0.6);
  },
  hmg_nest(g, p, c, parts) {
    const bag = M(0x8a7a55, { roughness: 1 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; if (i === 2) continue; box(bag, 1.1, 0.7, 0.45, Math.cos(a) * 1.15, 0.35, Math.sin(a) * 1.15, g).rotation.y = -a + Math.PI / 2; }
    const t = parts.turret = new THREE.Group(); t.position.set(0, 0.75, 0); g.add(t);
    box(M(0x1a1a1a), 0.25, 0.25, 1.3, 0, 0.1, 0.4, t);
    const pole = cyl(M(0x666666), 0.03, 1.6, 0.9, 0.8, -0.9, g); void pole;
    flagOn(g, c, 0.7, 0.5, 1.25, 1.4, -0.9);
    parts.flash = muzzle(t, 1.15, 0.1, 0.6);
  },
  bunker(g, p, c, parts) {
    const conc = M(0x8e9196, { roughness: 1 });
    box(conc, 5.2, 2.2, 4.4, 0, 1.1, 0, g);
    box(M(0x111111), 3.4, 0.35, 0.1, 0, 1.4, 2.21, g);
    box(conc, 5.6, 0.3, 4.8, 0, 2.3, 0, g);
    const bag = M(0x8a7a55, { roughness: 1 });
    for (let i = -2; i <= 2; i++) box(bag, 1.0, 0.4, 0.5, i * 1.05, 0.2, 2.6, g);
    const t = parts.turret = new THREE.Group(); t.position.set(0, 1.4, 2.0); g.add(t);
    parts.flash = muzzle(t, 0.4, 0, 0.8);
    const pole = cyl(M(0x666666), 0.04, 3, 2.2, 3.8, -1.8, g); void pole;
    flagOn(g, c, 1.0, 0.7, 2.75, 4.8, -1.8);
  },
  heli_attack(g, p, c, parts) { heli(g, p, c, parts, { len: 12, body: 1.3, tail: 6, stub: true }); },
  heli_recon(g, p, c, parts) { heli(g, p, c, parts, { len: 9, body: 1.2, tail: 4.5, glass: true }); },
  heli_transport(g, p, c, parts) { heli(g, p, c, parts, { len: 14, body: 2.0, tail: 6.5, door: true }); },
  boat_transport(g, p, c, parts) { boat(g, p, c, parts, { len: 15, w: 3.6, cabin: 4 }); },
  boat_patrol(g, p, c, parts) { boat(g, p, c, parts, { len: 18, w: 4.0, cabin: 6, mast: true, gun: true }); },
  supply_boat(g, p, c, parts) {
    boat(g, { base: 0x2c3f5a, dark: 0x1a2433 }, c, parts, { len: 22, w: 5, cabin: 5, cargo: true });
  },
  bus(g, p, c, parts) {
    wheelsRow(g, 2, 2.6, 11, 0.5);
    box(M(0xd9d9d9), 2.6, 2.6, 11, 0, 1.75, 0, g);
    box(M(0xc81e2c), 2.62, 0.5, 11.02, 0, 1.0, 0, g);
    box(M(0x1c2a38, { roughness: 0.2 }), 2.64, 0.9, 9.6, 0, 2.3, -0.2, g);
    box(M(0x1c2a38, { roughness: 0.2 }), 2.3, 1.2, 0.06, 0, 2.2, 5.51, g);
    const sign = box(M(0xffb300, { emissive: 0xff9000, emissiveIntensity: 1 }), 1.8, 0.3, 0.05, 0, 2.9, 5.52, g); void sign;
    void p; void c; void parts;
  },
};
function heli(g, p, c, parts, o) {
  const hull = M(p.base);
  const body = new THREE.Mesh(G.sphere, hull); body.scale.set(o.body, o.body, o.len * 0.3); body.position.set(0, 1.4, 0.5); body.castShadow = true; g.add(body);
  box(hull, 0.5, 0.5, o.tail, 0, 1.7, -o.len * 0.32, g);
  box(hull, 0.15, 1.4, 1.0, 0, 2.3, -o.len * 0.32 - o.tail * 0.45, g);
  const glassM = M(0x1c2a38, { roughness: 0.15, metalness: 0.6 });
  const canopy = new THREE.Mesh(G.sphere, glassM); canopy.scale.set(o.body * 0.8, o.body * 0.6, o.body * 1.2); canopy.position.set(0, 1.8, o.len * 0.22); g.add(canopy);
  const skid = M(0x222222);
  for (const sx of [-1, 1]) box(skid, 0.1, 0.1, o.len * 0.4, sx * o.body * 0.8, 0.1, 0.3, g);
  if (o.stub) for (const sx of [-1, 1]) { box(hull, 1.6, 0.12, 0.6, sx * (o.body + 0.6), 1.3, 0.6, g); box(M(0x333333), 0.3, 0.3, 1.2, sx * (o.body + 1.2), 1.1, 0.6, g); }
  const rotor = parts.rotor = new THREE.Group(); rotor.position.set(0, 1.4 + o.body + 0.25, 0.3); g.add(rotor);
  const blade = M(0x1a1a1a);
  for (let i = 0; i < 4; i++) { const b = box(blade, 0.3, 0.05, o.len * 0.48, 0, 0, 0, rotor); b.rotation.y = (i * Math.PI) / 2; b.position.set(Math.sin((i * Math.PI) / 2) * o.len * 0.24, 0, Math.cos((i * Math.PI) / 2) * o.len * 0.24); }
  const disc = new THREE.Mesh(G.disc, new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.18, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.scale.setScalar(o.len * 0.48); rotor.add(disc);
  const tr = parts.tailRotor = new THREE.Group(); tr.position.set(0.3, 2.3, -o.len * 0.32 - o.tail * 0.45); g.add(tr);
  box(blade, 0.05, 1.5, 0.15, 0, 0, 0, tr); box(blade, 0.05, 0.15, 1.5, 0, 0, 0, tr);
  flagOn(g, c, 0.9, 0.6, 0.26, 1.75, -o.len * 0.3, Math.PI / 2); flagOn(g, c, 0.9, 0.6, -0.26, 1.75, -o.len * 0.3, -Math.PI / 2);
  const t = parts.turret = new THREE.Group(); t.position.set(0, 0.7, o.len * 0.3); g.add(t);
  cyl(M(0x1a1a1a), 0.06, 1.0, 0, 0, 0.5, t, [Math.PI / 2, 0, 0]);
  parts.flash = muzzle(t, 1.1, 0, 0.7);
  if (o.door) box(M(0x111111), 0.05, 1.2, 1.8, o.body * 0.98, 1.4, 0.6, g);
}
function boat(g, p, c, parts, o) {
  const hull = M(p.base);
  box(hull, o.w, 1.2, o.len * 0.8, 0, 0.5, -o.len * 0.08, g);
  const bow = box(hull, o.w * 0.72, 1.2, o.len * 0.24, 0, 0.5, o.len * 0.38, g); bow.rotation.y = 0;
  box(M(0xb8bcc0), o.w * 0.95, 0.08, o.len * 0.85, 0, 1.12, 0, g);
  box(M(p.dark), o.w * 0.7, 1.4, o.cabin, 0, 1.85, -o.len * 0.1, g);
  box(M(0x1c2a38, { roughness: 0.2 }), o.w * 0.66, 0.45, 0.06, 0, 2.2, -o.len * 0.1 + o.cabin / 2 + 0.01, g);
  if (o.mast) { cyl(M(0x666666), 0.08, 4, 0, 4.4, -o.len * 0.12, g); box(M(0x333333), 1.4, 0.1, 0.1, 0, 5.8, -o.len * 0.12, g); }
  if (o.cargo) for (let i = 0; i < 4; i++) box(M([0x9b2f20, 0x2f6b9b, 0x9b8a2f, 0x2f9b5a][i]), o.w * 0.7, 1.1, 2.4, 0, 1.75, -o.len * 0.35 + i * 2.6 - 4, g);
  const pole = cyl(M(0x666666), 0.04, 1.6, 0, 1.9, -o.len * 0.45, g); void pole;
  flagOn(g, c, 1.0, 0.7, 0.55, 2.4, -o.len * 0.45);
  const t = parts.turret = new THREE.Group(); t.position.set(0, 1.4, o.len * 0.3); g.add(t);
  if (o.gun) { cyl(M(p.dark), 0.5, 0.6, 0, 0.3, 0, t); cyl(M(0x222222), 0.08, 2.2, 0, 0.45, 1.2, t, [Math.PI / 2, 0, 0]); }
  else cyl(M(0x1a1a1a), 0.05, 1.2, 0, 0.3, 0.6, t, [Math.PI / 2, 0, 0]);
  parts.flash = muzzle(t, o.gun ? 2.4 : 1.3, 0.4, 0.8);
  // wake
  const wake = new THREE.Mesh(G.plane, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false }));
  wake.rotation.x = -Math.PI / 2; wake.scale.set(o.w * 1.3, o.len * 0.9, 1); wake.position.set(0, 0.05, -o.len * 0.75); g.add(wake); parts.wake = wake;
}

// Build a vehicle view. Returns { root, hull, parts, dispose }. `root` sits at ground level; `hull`
// carries bob/tilt/altitude; `parts.turret` yaws independently.
export function createVehicle(model, country, { winter = false } = {}) {
  const root = new THREE.Group(), hull = new THREE.Group(); root.add(hull);
  const parts = {};
  const p = paint(country, winter);
  (BUILD[model] || BUILD.truck)(hull, p, country, parts);
  hull.traverse((o) => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
  const shadow = new THREE.Mesh(G.disc, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.05; root.add(shadow); parts.shadow = shadow;
  return { root, hull, parts, dispose() { root.traverse((o) => { if (o.material && o.material.transparent && o.material !== shadow.material) o.material.dispose?.(); }); } };
}
