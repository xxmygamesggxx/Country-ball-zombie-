// Builds countryball characters: a flag-faced sphere plus national uniform pieces (caps, helmets, vests,
// backpacks, weapons). Zombie versions keep the same outfit, darkened and torn, so a fallen officer is
// still recognisable after turning.
import * as THREE from 'three';
import { COUNTRIES } from '../data/countries.js';
import { ballTexture, checkerTexture, radialTexture, flagTexture } from './Textures.js';

const R = 0.5;
const G = {};
function geo() {
  if (G.ball) return G;
  G.ball = new THREE.SphereGeometry(R, 28, 18);
  G.lower = new THREE.SphereGeometry(R * 1.035, 28, 8, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4);
  G.coat = new THREE.SphereGeometry(R * 1.04, 28, 9, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45);
  G.stripe = new THREE.SphereGeometry(R * 1.045, 28, 2, 0, Math.PI * 2, Math.PI * 0.63, Math.PI * 0.045);
  G.helmet = new THREE.SphereGeometry(R * 1.1, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.42);
  G.beanie = new THREE.SphereGeometry(R * 1.06, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.3);
  G.capTop = new THREE.CylinderGeometry(0.33, 0.29, 0.16, 24);
  G.capBand = new THREE.CylinderGeometry(0.295, 0.295, 0.07, 24, 1, true);
  G.brim = new THREE.CylinderGeometry(0.2, 0.2, 0.025, 20, 1, false, -Math.PI / 2, Math.PI);
  G.pom = new THREE.SphereGeometry(0.08, 10, 8);
  G.box = new THREE.BoxGeometry(1, 1, 1);
  G.torus = new THREE.TorusGeometry(0.44, 0.075, 8, 28);
  G.ring = new THREE.TorusGeometry(0.065, 0.012, 6, 16);
  G.shadow = new THREE.PlaneGeometry(1.3, 1.3);
  G.flash = new THREE.PlaneGeometry(0.45, 0.45);
  G.hood = new THREE.TorusGeometry(0.43, 0.1, 8, 24);
  G.lid = new THREE.SphereGeometry(R * 1.08, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.3);
  G.patch = new THREE.PlaneGeometry(0.42, 0.3);
  G.tube = new THREE.CylinderGeometry(0.07, 0.07, 0.9, 10);
  return G;
}

const flagMatCache = new Map();
function flagMat(country) {
  const id = COUNTRIES[country]?.flag || country;
  if (!flagMatCache.has(id)) flagMatCache.set(id, new THREE.MeshStandardMaterial({ map: flagTexture(id), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
  return flagMatCache.get(id);
}
const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...opts });
  matCache.set(key, m);
  return m;
}
function zcol(color) { // dirty/rotten version of a colour for zombie uniforms
  const c = new THREE.Color(color);
  c.lerp(new THREE.Color(0x4a5a2a), 0.35).multiplyScalar(0.7);
  return c.getHex();
}
function mesh(g, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o;
}

function weaponMesh(kind, z) {
  const g = geo(), grp = new THREE.Group();
  const black = mat(z ? 0x2a2a22 : 0x1b1d20, { metalness: 0.4, roughness: 0.5 });
  if (kind === 'pistol') {
    grp.add(mesh(g.box, black, 0, 0, 0.06, 0.07, 0.09, 0.22));
    grp.add(mesh(g.box, black, 0, -0.08, -0.01, 0.06, 0.12, 0.07));
  } else if (kind === 'smg') {
    grp.add(mesh(g.box, black, 0, 0, 0.1, 0.08, 0.11, 0.42));
    grp.add(mesh(g.box, black, 0, -0.11, 0.16, 0.05, 0.16, 0.06));
    grp.add(mesh(g.box, black, 0, -0.03, -0.17, 0.05, 0.08, 0.16));
  } else if (kind === 'rifle') {
    const olive = mat(z ? 0x3a3a2a : 0x3c3f33, { roughness: 0.6 });
    grp.add(mesh(g.box, black, 0, 0, 0.18, 0.08, 0.1, 0.7));
    grp.add(mesh(g.box, olive, 0, -0.12, 0.12, 0.06, 0.18, 0.08));
    grp.add(mesh(g.box, olive, 0, -0.02, -0.26, 0.07, 0.12, 0.2));
  }
  return grp;
}

// --- outfits ---
const OUTFITS = {
  police(b, c, z, v, country) {
    const g = geo(), P = COUNTRIES[country]?.police || COUNTRIES.norway.police;
    b.add(mesh(g.lower, mat(z ? zcol(P.vest) : P.vest)));
    b.add(mesh(g.stripe, mat(z ? 0x8f9278 : P.trim, { emissive: z ? 0 : 0x222222 })));
    if (!z || v % 3 !== 0) {
      const cap = new THREE.Group(); cap.position.set(0, 0.9, 0); cap.rotation.x = -0.12;
      if (z) { cap.rotation.z = 0.35; cap.position.x = 0.08; }
      cap.add(mesh(g.capTop, mat(z ? zcol(P.cap) : P.cap), 0, 0.07, 0));
      const band = new THREE.MeshStandardMaterial({ map: checkerTexture('#111', z ? '#9a9a88' : '#eeeeee', 24), roughness: 0.7 });
      band.map.repeat.set(2, 1);
      cap.add(mesh(g.capBand, band, 0, -0.03, 0));
      cap.add(mesh(g.brim, mat(0x0b0d10, { roughness: 0.3 }), 0, -0.06, 0.12));
      cap.add(mesh(g.box, mat(0xd4af37, { metalness: 0.7, roughness: 0.3 }), 0, 0.05, 0.31, 0.08, 0.08, 0.02));
      b.add(cap);
    }
    // radio on the vest
    b.add(mesh(g.box, mat(0x111111), -0.27, 0.18, 0.36, 0.1, 0.14, 0.06));
  },
  police_sergeant(b, c, z, v, country) {
    OUTFITS.police(b, c, z, v, country);
    // gold rank chevrons on the vest
    b.add(mesh(g_box(), mat(0xd4af37, { metalness: 0.6, roughness: 0.3 }), 0.27, 0.2, 0.37, 0.14, 0.03, 0.03));
    b.add(mesh(g_box(), mat(0xd4af37, { metalness: 0.6, roughness: 0.3 }), 0.27, 0.15, 0.38, 0.14, 0.03, 0.03));
  },
  army(b, c, z, v, country, gear) {
    const g = geo(), A = COUNTRIES[country]?.army || COUNTRIES.norway.army;
    b.add(mesh(g.lower, mat(z ? zcol(A.camo) : A.camo)));
    if (gear === 'officer' && !z) {
      // beret in the national colour, flag on the front
      const beret = mesh(g.beanie, mat(A.accent ?? 0x6b1f2a, { roughness: 1 }), 0.02, 0.06, -0.02); beret.rotation.z = -0.25; b.add(beret);
    } else if (!z || v % 2) {
      const hm = mesh(gear === 'crew' ? g.beanie : g.lid, mat(z ? zcol(A.helmet) : gear === 'crew' ? 0x22252a : A.helmet, { roughness: 0.9 }), 0, 0.03, 0);
      if (z) hm.rotation.z = 0.3;
      b.add(hm);
      b.add(mesh(g.box, mat(0x222222), 0, 0.33, 0.47, 0.24, 0.05, 0.03)); // goggles band
    }
    if (!z) { // national flag on top of the helmet — readable from the RTS camera
      const f = mesh(g.patch, flagMat(country), 0, R * 1.085, 0); f.rotation.x = -Math.PI / 2; b.add(f);
    }
    b.add(mesh(g.box, mat(z ? zcol(0x4b5235) : 0x4b5235), 0, 0.05, -0.5, 0.44, 0.5, 0.24)); // backpack
    b.add(mesh(g.box, mat(z ? zcol(0x3f452c) : 0x3f452c), 0, 0.3, -0.52, 0.3, 0.12, 0.2));  // bedroll
    // national shoulder patch
    b.add(mesh(g.box, mat(A.accent ?? 0xba0c2f), 0.44, 0.08, 0.1, 0.03, 0.1, 0.14));
    if (z) return;
    // role gear
    if (gear === 'medic') { const w = mat(0xffffff), r = mat(0xd01a1a); b.add(mesh(g.box, w, -0.45, 0.05, 0.05, 0.04, 0.16, 0.2)); b.add(mesh(g.box, r, -0.47, 0.05, 0.05, 0.02, 0.12, 0.04)); b.add(mesh(g.box, r, -0.47, 0.05, 0.05, 0.02, 0.04, 0.12)); b.add(mesh(g.box, w, 0, 0.08, -0.63, 0.3, 0.3, 0.04)); b.add(mesh(g.box, r, 0, 0.08, -0.66, 0.2, 0.06, 0.02)); b.add(mesh(g.box, r, 0, 0.08, -0.66, 0.06, 0.2, 0.02)); }
    else if (gear === 'engineer') { b.add(mesh(g.box, mat(0xe07b1a), 0, 0.12, -0.66, 0.36, 0.28, 0.12)); b.add(mesh(g.box, mat(0x777777, { metalness: 0.5 }), -0.3, -0.1, -0.5, 0.06, 0.5, 0.06)); }
    else if (gear === 'at') { const t = mesh(g.tube, mat(0x4a5038), 0.2, 0.25, -0.55); t.rotation.z = 0.5; b.add(t); }
    else if (gear === 'mg') { b.add(mesh(g.box, mat(0x6b5a3a), 0.3, -0.15, 0.3, 0.2, 0.15, 0.15)); }
    else if (gear === 'recon') { const ant = mesh(g.box, mat(0x222222), -0.2, 0.55, -0.55, 0.02, 0.9, 0.02); b.add(ant); }
  },
  miner(b, c, z, v) {
    const g = geo();
    b.add(mesh(g.lower, mat(z ? zcol(0xe8701a) : 0xe8701a, { roughness: 1 })));
    b.add(mesh(g.stripe, mat(0xd9e3e8, { emissive: z ? 0x000000 : 0x333333 })));
    if (!z || v % 2) {
      b.add(mesh(g.lid, mat(z ? zcol(0xf2c200) : 0xf2c200, { roughness: 0.5 }), 0, 0.03, 0));
      b.add(mesh(g.box, mat(0xfff6c8, { emissive: z ? 0x000000 : 0xfff0a0, emissiveIntensity: 2 }), 0, 0.38, 0.46, 0.12, 0.1, 0.06)); // headlamp
    }
  },
  suit(b, c, z, v) {
    const g = geo();
    const col = [0x1f2733, 0x2b2b2b, 0x34302a][v % 3];
    b.add(mesh(g.lower, mat(z ? zcol(col) : col)));
    b.add(mesh(g.box, mat(0xf2f2f2), 0, -0.02, 0.47, 0.16, 0.2, 0.02));
    b.add(mesh(g.box, mat(z ? zcol(0x8b1e2d) : 0x8b1e2d), 0, -0.04, 0.485, 0.05, 0.18, 0.02));
  },
  civilian(b, c, z, v) {
    const g = geo();
    const coats = [0x2f4858, 0x7a3b2e, 0x33475b, 0x5a5a5a, 0x8a6d3b, 0x2e5e4e, 0x6b2737, 0x1f2a44];
    const hats = [0xc0392b, 0x2c3e50, 0xe67e22, 0x16a085, 0x8e44ad, 0xf1c40f];
    const coat = coats[v % coats.length];
    b.add(mesh(g.lower, mat(z ? zcol(coat) : coat)));
    if (v % 3 !== 1) { // scarf
      const sc = hats[(v >> 2) % hats.length];
      const scarf = mesh(g.torus, mat(z ? zcol(sc) : sc), 0, 0.2, 0); scarf.rotation.x = Math.PI / 2; b.add(scarf);
    }
    if (v % 4 === 0 && (!z || v % 8)) {
      const hc = hats[(v >> 1) % hats.length];
      const hat = mesh(g.beanie, mat(z ? zcol(hc) : hc, { roughness: 1 }), 0, 0.02, 0);
      hat.add(mesh(g.pom, mat(0xf4f4f4), 0, 0.53, 0));
      b.add(hat);
    }
    if (v % 5 === 2) b.add(mesh(g.box, mat(z ? 0x3a2a1a : 0x6b4423), 0.48, -0.1, 0, 0.08, 0.3, 0.32)); // handbag
  },
  scientist(b, c, z, v) {
    const g = geo();
    b.add(mesh(g.coat, mat(z ? 0xb9bca6 : 0xf4f6f8, { roughness: 0.9 })));
    const gl = new THREE.Group(); gl.position.set(0, 0.08, 0.5); // over the painted eyes (±0.16, 0.08)
    const fm = mat(0x222222, { metalness: 0.5 });
    const l = mesh(g.ring, fm, -0.16, 0, 0); const r = mesh(g.ring, fm, 0.16, 0, 0);
    gl.add(l, r, mesh(g.box, fm, 0, 0, 0, 0.18, 0.015, 0.015));
    b.add(gl);
    b.add(mesh(g.box, mat(0x3b82f6), 0.25, 0.25, 0.43, 0.1, 0.13, 0.02)); // ID badge
  },
  patient(b, c, z) {
    b.add(mesh(geo().lower, mat(z ? 0x7f9aa0 : 0xa8d0e6, { roughness: 1 })));
  },
  guard(b, c, z) {
    const g = geo();
    b.add(mesh(g.lower, mat(0x222831)));
    b.add(mesh(g.stripe, mat(0x9aa3ad)));
    const cap = new THREE.Group(); cap.position.set(0, 0.9, 0); cap.rotation.x = -0.12;
    cap.add(mesh(g.capTop, mat(0x3a4049), 0, 0.07, 0));
    cap.add(mesh(g.brim, mat(0x111111), 0, -0.06, 0.12));
    b.add(cap);
  },
  arctic(b, c, z, v) {
    const g = geo();
    const col = v % 2 ? 0xe8591a : 0xd63b1f;
    b.add(mesh(g.coat, mat(col, { roughness: 1 })));
    const hood = mesh(g.hood, mat(0xf1ece2, { roughness: 1 }), 0, 0.1, 0.0); hood.rotation.x = Math.PI / 2 - 0.3;
    hood.position.set(0, 0.25, -0.12); b.add(hood);
    b.add(mesh(g.box, mat(0x222222), 0, 0.78, 0.33, 0.42, 0.1, 0.1)); // goggles on forehead
    b.add(mesh(g.box, mat(0xf5b041, { emissive: 0x332200 }), 0, 0.78, 0.39, 0.34, 0.06, 0.02));
  },
};
const g_box = () => geo().box;

const OUTFIT_WEAPON = { police: 'pistol', police_sergeant: 'smg', army: 'rifle', guard: 'pistol' };

export function createCountryball({ country = 'norway', outfit = 'civilian', variant = 0, mode = 'normal', weapon = null, scale = 1, gear = null, armed = true } = {}) {
  const g = geo();
  const zombie = mode === 'zombie';
  const root = new THREE.Group();
  const shadow = new THREE.Mesh(g.shadow, new THREE.MeshBasicMaterial({ map: radialTexture('rgba(0,0,0,0.5)'), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; shadow.renderOrder = 1;
  root.add(shadow);
  const body = new THREE.Group(); body.position.y = R;
  root.add(body);
  const ballMat = new THREE.MeshStandardMaterial({ map: ballTexture(country, mode, variant), roughness: 0.55, metalness: 0.02 });
  const ball = new THREE.Mesh(g.ball, ballMat);
  ball.castShadow = true;
  body.add(ball);
  const parts = new THREE.Group(); body.add(parts);
  (OUTFITS[outfit] || OUTFITS.civilian)(parts, country, zombie, variant, country, gear);
  let gun = null, flash = null;
  const wk = weapon || (!zombie && armed ? OUTFIT_WEAPON[outfit] : null);
  if (wk) {
    gun = weaponMesh(wk, zombie);
    gun.position.set(0.42, -0.02, 0.32);
    body.add(gun);
    flash = new THREE.Mesh(g.flash, new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,240,180,1)', 'rgba(255,140,0,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    flash.position.set(0, 0, wk === 'pistol' ? 0.32 : wk === 'smg' ? 0.45 : 0.62);
    flash.visible = false;
    gun.add(flash);
  }
  if (zombie && outfit !== 'patient') {
    // dangling shoulder/rot tint on parts for readability
    parts.rotation.z = (variant % 2 ? 1 : -1) * 0.06;
  }
  root.scale.setScalar(scale);
  const api = {
    root, body, ball, ballMat, parts, gun, flash, shadow, mode, country, outfit, variant,
    setMode(m) {
      if (m === api.mode) return;
      api.mode = m;
      ballMat.map = ballTexture(country, m, variant); ballMat.needsUpdate = true;
    },
    dispose() { ballMat.dispose(); shadow.material.dispose(); flash?.material.dispose(); },
  };
  return api;
}
