// Turns an operation map (Campaigns 2–18) into scenery: a terrain mesh that dips under water, an animated
// water plane, rect and polyline roads, city blocks, buildings, bridges, piers, instanced forests and
// rocks, carved rock masses (mines/vaults), trenches and walls, objective area markers and map labels.
// Objective structures are built per-entity by WorldView via createStructure (they can be destroyed).
import * as THREE from 'three';
import { groundTexture, facadeTexture, textTexture } from './Textures.js';
import { M, box, cyl, createFlagPole, createLamp } from './PropFactory.js';
import { createVehicle } from './VehicleFactory.js';

const THEMES = {
  snow: { land: 0xe9eef3, bank: 0xb8c2cc, bed: 0x23384a, road: 0x6c7075, water: 0x284a63, tree: 0x2c4a33, treeTop: 0xeef3f6 },
  arctic: { land: 0xf1f5f8, bank: 0xc4ccd4, bed: 0x1d3346, road: 0x7a7f85, water: 0x1f4058, tree: 0x2a4532, treeTop: 0xf4f8fa },
  grass: { land: 0x6d8a4f, bank: 0x8c8a6a, bed: 0x22394a, road: 0x55595e, water: 0x2a5068, tree: 0x2f5233, treeTop: 0x3f6a3e },
  urban: { land: 0x8c9196, bank: 0x7a7e82, bed: 0x1f3446, road: 0x4b4f54, water: 0x27475e, tree: 0x2f4d35, treeTop: 0xdfe6eb },
};

export function buildOperationMap(map, scene) {
  const root = new THREE.Group(); root.name = 'operation';
  const T = THEMES[map.theme] || THEMES.snow;
  const B = map.bounds, cx = B.minX + B.w / 2, cz = B.minZ + B.h / 2;
  const anim = { bulbs: [], flags: [], water: null, beacons: [], areas: [] };
  const deckRects = [...(map.bridges || []), ...(map.piers || [])];
  const inRect = (x, z, r, m = 0) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m;
  // terrain water ignores bridge decks and piers (those are drawn as structures over the water)
  const wet = (x, z) => {
    if (!map.isWaterAt) return map.water.some((r) => inRect(x, z, r));
    if (deckRects.some((r) => inRect(x, z, r))) {
      const around = [[-8, 0], [8, 0], [0, -8], [0, 8]].filter(([dx, dz]) => map.isWaterAt(x + dx, z + dz)).length;
      return around >= 1;
    }
    return map.isWaterAt(x, z);
  };

  // ---- terrain ----
  const margin = 90, W = B.w + margin * 2, H = B.h + margin * 2;
  const step = Math.max(2, Math.min(3.5, Math.sqrt((W * H) / 52000)));
  const sx = Math.round(W / step), sz = Math.round(H / step);
  const geo = new THREE.PlaneGeometry(W, H, sx, sz); geo.rotateX(-Math.PI / 2); geo.translate(cx, 0, cz);
  const pos = geo.attributes.position, n = pos.count;
  const wetA = new Uint8Array(n);
  for (let i = 0; i < n; i++) wetA[i] = wet(pos.getX(i), pos.getZ(i)) ? 1 : 0;
  const cols = new Float32Array(n * 3);
  const cLand = new THREE.Color(T.land), cBank = new THREE.Color(T.bank), cBed = new THREE.Color(T.bed), tmp = new THREE.Color();
  const row = sx + 1;
  for (let i = 0; i < n; i++) {
    const ix = i % row, iz = (i / row) | 0;
    let near = 0;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const jx = ix + dx, jz = iz + dz; if (jx < 0 || jz < 0 || jx > sx || jz > sz) continue;
      if (wetA[jz * row + jx] !== wetA[i]) near = Math.max(near, 3 - Math.max(Math.abs(dx), Math.abs(dz)));
    }
    const x = pos.getX(i), z = pos.getZ(i);
    const noise = Math.sin(x * 0.11) * Math.cos(z * 0.13) * 0.5 + Math.sin(x * 0.031 + z * 0.027) * 0.5;
    if (wetA[i]) {
      pos.setY(i, near ? -0.9 - (3 - near) * 0.4 : -2.2);
      tmp.copy(cBed).lerp(cBank, near / 4);
    } else {
      const outside = x < B.minX || x > B.minX + B.w || z < B.minZ || z > B.minZ + B.h;
      pos.setY(i, near ? -0.12 * (near - 1) : outside ? Math.max(0, noise * 1.2) : 0);
      tmp.copy(cLand).lerp(cBank, near ? near / 4 : 0).multiplyScalar(0.96 + noise * 0.05);
    }
    cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const gtex = groundTexture(map.theme === 'grass' ? 'snow' : map.theme === 'urban' ? 'sidewalk' : 'snow').clone(); gtex.needsUpdate = true; gtex.repeat.set(W / 10, H / 10);
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: gtex, vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true; root.add(ground);
  // water plane (also outside the bounds so coasts continue)
  if (wetA.some((v) => v)) {
    const wm = new THREE.MeshStandardMaterial({ color: T.water, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.86 });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wm);
    water.rotation.x = -Math.PI / 2; water.position.set(cx, -0.42, cz); water.receiveShadow = true; root.add(water);
    anim.water = water;
  }

  // ---- roads ----
  const asphalt = groundTexture('asphalt');
  const roadMat = (w, d) => { const t = asphalt.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, w / 8), Math.max(1, d / 8)); return new THREE.MeshStandardMaterial({ map: t, color: T.road === 0x4b4f54 ? 0xffffff : 0xdedede, roughness: 0.9 }); };
  const lineM = M(0xd8dde2, { roughness: 0.7 });
  const lines = [];
  for (const r of map.roads) {
    if (r.poly) {
      const m = M(map.theme === 'snow' || map.theme === 'arctic' ? 0xa9aeb3 : 0x5a5e63, { roughness: 1 });
      for (let i = 0; i < r.poly.length - 1; i++) {
        const [ax, az] = r.poly[i], [bx, bz] = r.poly[i + 1];
        const len = Math.hypot(bx - ax, bz - az);
        const seg = new THREE.Mesh(new THREE.PlaneGeometry(r.width, len + r.width * 0.5), m);
        seg.rotation.x = -Math.PI / 2; seg.rotation.z = -Math.atan2(bx - ax, bz - az) + Math.PI;
        // PlaneGeometry lies on XY; after rotateX the long side is along Z, so rotate around world Y:
        seg.rotation.set(-Math.PI / 2, 0, Math.atan2(bx - ax, bz - az));
        seg.position.set((ax + bx) / 2, 0.03 + i * 0.0005, (az + bz) / 2); seg.receiveShadow = true; root.add(seg);
      }
      continue;
    }
    const w = r.x1 - r.x0, d = r.z1 - r.z0;
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat(w, d));
    slab.rotation.x = -Math.PI / 2; slab.position.set((r.x0 + r.x1) / 2, 0.025, (r.z0 + r.z1) / 2); slab.receiveShadow = true; root.add(slab);
    const along = r.dir === 'ew', c = along ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2;
    if (Math.min(w, d) >= 7) for (let t = (along ? r.x0 : r.z0) + 2; t < (along ? r.x1 : r.z1) - 2; t += 6) lines.push(along ? [t, c, 3, 0.18] : [c, t, 0.18, 3]);
  }
  if (lines.length) {
    const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), lineM, lines.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    lines.forEach(([x, z, w, d], i) => { m4.compose(new THREE.Vector3(x, 0.04, z), q, new THREE.Vector3(w, d, 1)); inst.setMatrixAt(i, m4); });
    root.add(inst);
  }
  // sidewalks
  const swT = groundTexture('sidewalk');
  for (const b of map.blocks) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0;
    const t = swT.clone(); t.needsUpdate = true; t.repeat.set(w / 6, d / 6);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), [M(0x8d939a), M(0x8d939a), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }), M(0x8d939a), M(0x8d939a), M(0x8d939a)]);
    m.position.set((b.x0 + b.x1) / 2, 0.07, (b.z0 + b.z1) / 2); m.receiveShadow = true; root.add(m);
  }

  // ---- buildings ----
  const snowy = map.theme === 'snow' || map.theme === 'arctic';
  const roofTop = snowy ? M(0xe6ebf0, { roughness: 1 }) : M(0x5a3a32, { roughness: 0.9 });
  const rockM = M(0x6d6a66, { roughness: 1 });
  map.buildings.forEach((b, i) => {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, h = b.h, px = (b.x0 + b.x1) / 2, pz = (b.z0 + b.z1) / 2;
    if (b.style === 'rock') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rockM); m.position.set(px, h / 2, pz); m.castShadow = true; m.receiveShadow = true; root.add(m);
      if (snowy) box(M(0xf0f4f7, { roughness: 1 }), w * 0.98, 0.3, d * 0.98, px, h + 0.15, pz, root);
      return;
    }
    const fac = facadeTexture(b.style === 'modern' ? 'modern' : 'classic', i);
    const lit = map.night ? 0.9 : 0.25;
    const mk = (fw) => {
      const mp = fac.map.clone(); mp.needsUpdate = true; mp.repeat.set(Math.max(1, Math.round(fw / 9)), h / 12.8);
      const em = fac.emissive.clone(); em.needsUpdate = true; em.repeat.copy(mp.repeat);
      return new THREE.MeshStandardMaterial({ map: mp, color: new THREE.Color(b.color), emissive: 0xffffff, emissiveMap: em, emissiveIntensity: lit, roughness: 0.85 });
    };
    const sX = mk(d), sZ = mk(w);
    const flat = M(0x4a4f55, { roughness: 1 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sX, sX, b.roof === 'flat' ? flat : roofTop, flat, sZ, sZ]);
    mesh.position.set(px, h / 2, pz); mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh);
    if (b.roof === 'pitched') {
      const alongX = w >= d, span = alongX ? d : w, len = alongX ? w : d;
      const shp = new THREE.Shape(); shp.moveTo(-span / 2, 0); shp.lineTo(span / 2, 0); shp.lineTo(0, Math.min(5, span * 0.4)); shp.closePath();
      const pg = new THREE.ExtrudeGeometry(shp, { depth: len, bevelEnabled: false }); pg.translate(0, 0, -len / 2);
      const prism = new THREE.Mesh(pg, roofTop); if (alongX) prism.rotation.y = Math.PI / 2;
      prism.position.set(px, h, pz); prism.castShadow = true; root.add(prism);
    } else if (snowy) box(M(0xe6ebf0, { roughness: 1 }), w * 0.95, 0.06, d * 0.95, px, h + 0.03, pz, root);
    if (b.name) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(9, w * 0.85), 1.1), new THREE.MeshStandardMaterial({ map: textTexture(b.name, { bg: '#e9dfc8', fg: '#3a2a16', font: 'bold 56px Georgia', w: 640 }), roughness: 0.8 }));
      sign.position.set(px, Math.min(h - 1, 6), b.z1 + 0.05); root.add(sign);
    }
  });

  // ---- carved rock (mines, vaults): instanced so thousands of strips stay cheap ----
  if (map.rockRects?.length) {
    const rr = map.rockRects;
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M(0x3e3a35, { roughness: 1 }), rr.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    rr.forEach((r, i) => { const h = r.h * (0.85 + ((i * 37) % 10) / 40); m4.compose(new THREE.Vector3((r.x0 + r.x1) / 2, h / 2, (r.z0 + r.z1) / 2), q, new THREE.Vector3(r.x1 - r.x0, h, r.z1 - r.z0)); inst.setMatrixAt(i, m4); });
    inst.castShadow = true; inst.receiveShadow = true; root.add(inst);
    // tunnel floor: darker gravel
    for (const t of map.tunnels || []) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(t[2] - t[0], t[3] - t[1]), M(0x4a443c, { roughness: 1 }));
      f.rotation.x = -Math.PI / 2; f.position.set((t[0] + t[2]) / 2, 0.02, (t[1] + t[3]) / 2); f.receiveShadow = true; root.add(f);
    }
    // mine lamps along the tunnels (lit once the generator is restored)
    for (const t of map.tunnels || []) {
      const len = Math.max(t[2] - t[0], t[3] - t[1]), along = t[2] - t[0] > t[3] - t[1];
      for (let k = 6; k < len; k += 14) {
        const x = along ? t[0] + k : (t[0] + t[2]) / 2, z = along ? (t[1] + t[3]) / 2 : t[1] + k;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffc860, emissiveIntensity: 0.05 }));
        bulb.position.set(x, 3.2, z); root.add(bulb); anim.beacons.push(bulb);
      }
    }
  }

  // ---- bridges & piers ----
  const deckM = M(0x7d8186, { roughness: 0.9 }), railM = M(0x9aa1a8, { metalness: 0.4, roughness: 0.5 }), pillarM = M(0x6a6e73, { roughness: 1 });
  for (const br of map.bridges || []) {
    const w = br.x1 - br.x0, d = br.z1 - br.z0, px = (br.x0 + br.x1) / 2, pz = (br.z0 + br.z1) / 2;
    const deck = box(deckM, w, 0.6, d, px, -0.28, pz, root); deck.receiveShadow = true;
    const at = groundTexture('asphalt').clone(); at.needsUpdate = true; at.repeat.set(w / 8, d / 8);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: at, roughness: 0.9 })); top.rotation.x = -Math.PI / 2; top.position.set(px, 0.035, pz); top.receiveShadow = true; root.add(top);
    if (br.axis === 'x') {
      box(railM, w, 0.9, 0.25, px, 0.45, br.z0 - 0.3, root); box(railM, w, 0.9, 0.25, px, 0.45, br.z1 + 0.3, root);
      for (let x = br.x0 + 6; x < br.x1; x += 18) for (const z of [br.z0 + 1, br.z1 - 1]) box(pillarM, 1.4, 4, 1.4, x, -2.4, z, root);
      for (let x = br.x0 + 4; x < br.x1; x += 22) { const l = createLamp(); l.position.set(x, 0, br.z0 - 0.3); root.add(l); }
    } else {
      box(railM, 0.25, 0.9, d, br.x0 - 0.3, 0.45, pz, root); box(railM, 0.25, 0.9, d, br.x1 + 0.3, 0.45, pz, root);
      for (let z = br.z0 + 6; z < br.z1; z += 18) for (const x of [br.x0 + 1, br.x1 - 1]) box(pillarM, 1.4, 4, 1.4, x, -2.4, z, root);
    }
  }
  const woodM = M(0x6b5238, { roughness: 1 });
  for (const p of map.piers || []) {
    const w = p.x1 - p.x0, d = p.z1 - p.z0;
    box(woodM, w, 0.4, d, (p.x0 + p.x1) / 2, -0.15, (p.z0 + p.z1) / 2, root).receiveShadow = true;
    for (let x = p.x0 + 1; x < p.x1; x += 5) for (let z = p.z0 + 1; z < p.z1; z += 5) cyl(woodM, 0.2, 2.4, x, -1.2, z, root);
  }

  // ---- forests & rocks (instanced) ----
  const trees = map.trees || [];
  if (trees.length) {
    const trunkG = new THREE.CylinderGeometry(0.16, 0.22, 1.6, 6), coneG = new THREE.ConeGeometry(1.3, 3.6, 7), capG = new THREE.ConeGeometry(0.8, 1.6, 7);
    const trunks = new THREE.InstancedMesh(trunkG, M(0x4a3527, { roughness: 1 }), trees.length);
    const cones = new THREE.InstancedMesh(coneG, M(T.tree, { roughness: 1 }), trees.length);
    const caps = new THREE.InstancedMesh(capG, M(T.treeTop, { roughness: 1 }), trees.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    trees.forEach((t, i) => {
      const s = t.s; e.set(0, (i * 1.7) % 6.28, 0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(t.x, 0.8 * s, t.z), q, new THREE.Vector3(s, s, s)); trunks.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(t.x, 3.0 * s, t.z), q, new THREE.Vector3(s, s, s)); cones.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(t.x, 4.6 * s, t.z), q, new THREE.Vector3(s, s, s)); caps.setMatrixAt(i, m4);
    });
    for (const im of [trunks, cones, caps]) { im.castShadow = true; im.receiveShadow = true; root.add(im); }
  }
  const rocks = map.rocks || [];
  if (rocks.length) {
    const im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), M(snowy ? 0x8a8e93 : 0x77736c, { roughness: 1, flatShading: true }), rocks.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    rocks.forEach((r, i) => { e.set(i * 0.7, i * 1.3, i * 0.4); q.setFromEuler(e); m4.compose(new THREE.Vector3(r.x, r.s * 0.35, r.z), q, new THREE.Vector3(r.s, r.s * 0.7, r.s)); im.setMatrixAt(i, m4); });
    im.castShadow = true; im.receiveShadow = true; root.add(im);
  }

  // ---- decor ----
  for (const d of map.decor || []) {
    if (d.type === 'trench') {
      const w = d.w || 3, dd = d.d || 20;
      const tr = new THREE.Mesh(new THREE.PlaneGeometry(w, dd), M(0x3b3328, { roughness: 1 })); tr.rotation.x = -Math.PI / 2; tr.position.set(d.x, 0.045, d.z); root.add(tr);
      const bag = M(0xb59c6a, { roughness: 1 });
      box(bag, 0.7, 0.45, dd, d.x + w / 2 + 0.35, 0.22, d.z, root);
    } else if (d.type === 'wall') {
      box(M(0x8e9196, { roughness: 1 }), Math.max(0.4, d.w), 2.2, Math.max(0.4, d.d), d.x, 1.1, d.z, root);
    } else if (d.type === 'parking') {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.d), M(0x4a4e54, { roughness: 1 })); p.rotation.x = -Math.PI / 2; p.position.set(d.x, 0.05, d.z); p.receiveShadow = true; root.add(p);
    }
  }

  // ---- objective areas & labels ----
  const AREA_COL = { obj: 0xffcf5a, safe: 0x6aa8ff, warn: 0xff5a52 };
  for (const a of map.areas || []) {
    const col = a.color ?? AREA_COL[a.kind] ?? 0xffcf5a;
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false });
    let mk;
    if (a.x0 !== undefined) {
      const w = a.x1 - a.x0, d = a.z1 - a.z0, t = 0.35;
      mk = new THREE.Group();
      for (const [x, z, sw, sd] of [[a.x, a.z0, w, t], [a.x, a.z1, w, t], [a.x0, a.z, t, d], [a.x1, a.z, t, d]]) {
        const s = new THREE.Mesh(new THREE.PlaneGeometry(sw, sd), mat); s.rotation.x = -Math.PI / 2; s.position.set(x, 0.07, z); mk.add(s);
      }
    } else {
      mk = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.5, a.r - 0.35), a.r, 48), mat); mk.rotation.x = -Math.PI / 2; mk.position.set(a.x, 0.07, a.z);
    }
    mk.renderOrder = 2; root.add(mk);
    // progress fill for work objectives (repair, restore power, load cargo...) — grows from the centre
    const fm = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3, depthWrite: false });
    const fg = a.x0 !== undefined ? new THREE.PlaneGeometry(a.x1 - a.x0, a.z1 - a.z0) : new THREE.CircleGeometry(a.r, 40);
    const fill = new THREE.Mesh(fg, fm); fill.rotation.x = -Math.PI / 2; fill.position.set(a.x, 0.065, a.z); fill.visible = false; fill.renderOrder = 2; root.add(fill);
    anim.areas.push({ a, mat, fill });
    if (a.label) root.add(labelSprite(a.label, a.x, a.x0 !== undefined ? a.z0 + 2 : a.z - a.r - 1, col));
  }
  for (const l of map.labels || []) root.add(labelSprite(l.text, l.x, l.z, 0xffffff, 1.6));

  // national flags at each deployment point
  for (const [country, d] of Object.entries(map.deploy || {})) {
    const fp = createFlagPole(country, 6); fp.position.set(d.x + 3, 0, d.z + 3); root.add(fp); anim.flags.push(fp.userData.flag);
  }

  scene.add(root);
  return { root, anim };
}

function labelSprite(text, x, z, color = 0xffffff, scale = 1) {
  const hex = '#' + new THREE.Color(color).getHexString();
  const tex = textTexture(text.toUpperCase(), { w: 512, h: 80, bg: 'rgba(10,14,20,0.55)', fg: hex, font: 'bold 40px Arial' });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, opacity: 0.85 }));
  s.scale.set(9 * scale, 1.4 * scale, 1); s.position.set(x, 3, z); s.renderOrder = 5;
  return s;
}

// ------------------------------------------------------------------------------------- structures
// Objective structures are sized to their footprint (w × d) so the sim's collision box matches.
export function createStructure(model, w = 6, d = 6, country = 'norway') {
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
  const S = STRUCT[model] || STRUCT.generic;
  S(inner, w, d, country, g.userData);
  inner.traverse((o) => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
const conc = () => M(0x9a9da1, { roughness: 1 });
const metal = (c = 0x6b7178) => M(c, { roughness: 0.55, metalness: 0.4 });
const STRUCT = {
  generic(g, w, d) { box(conc(), w, 3, d, 0, 1.5, 0, g); },
  containment(g, w, d) {
    box(M(0xd8dde2), w, 5, d, 0, 2.5, 0, g);
    box(M(0xffcf00), w + 0.1, 0.4, d + 0.1, 0, 1.0, 0, g);
    for (let i = 0; i < 3; i++) cyl(metal(0x8a9096), 0.6, 2, -w / 3 + (i * w) / 3, 6, 0, g);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.8, 8), 1.2), new THREE.MeshStandardMaterial({ map: textTexture('☣ BIOHAZARD', { bg: '#ffcf00', fg: '#111', font: 'bold 54px Arial' }) }));
    sign.position.set(0, 3.6, d / 2 + 0.03); g.add(sign);
  },
  radio(g, w, d, c, ud) {
    box(M(0xb5654a), w * 0.6, 3, d * 0.6, 0, 1.5, 0, g);
    const mast = new THREE.Group(); g.add(mast);
    for (let y = 0; y < 18; y += 2) { const r = box(metal(0xd0d0d0), 0.12, 2.1, 0.12, w * 0.3, y + 1, -d * 0.25, mast); void r; }
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff0000, emissiveIntensity: 2 }));
    tip.position.set(w * 0.3, 18.3, -d * 0.25); g.add(tip); ud.beacon = tip;
  },
  ship(g, w, d) {
    const hull = M(0x2b3a4f), white = M(0xe8ecef);
    box(hull, w, 3.2, d * 0.85, 0, 0.6, -d * 0.05, g);
    const bow = box(hull, w * 0.7, 3.2, d * 0.2, 0, 0.6, d * 0.42, g); void bow;
    box(M(0xa52a2a), w + 0.05, 0.4, d * 0.85, 0, -0.6, -d * 0.05, g);
    box(white, w * 0.8, 5, d * 0.22, 0, 4.6, -d * 0.28, g);
    box(M(0x1c2a38, { roughness: 0.2 }), w * 0.82, 0.8, d * 0.2, 0, 6.0, -d * 0.28, g);
    cyl(M(0x222222), 0.8, 3, 0, 8, -d * 0.35, g);
    for (let i = 0; i < 4; i++) box(M([0x9b2f20, 0x2f6b9b, 0x9b8a2f, 0x2f7b4a][i]), w * 0.7, 1.6, 3, 0, 3.0, -d * 0.05 + i * 3.4, g);
  },
  train(g, w, d) {
    const n = Math.max(2, Math.round(d / 14));
    for (let i = 0; i < n; i++) {
      const z = -d / 2 + (i + 0.5) * (d / n);
      box(M(i === 0 ? 0xc8102e : 0x8a8f96), w * 0.9, 3.4, d / n - 0.8, 0, 2.2, z, g);
      box(M(0x1c2a38, { roughness: 0.2 }), w * 0.92, 0.8, d / n - 2, 0, 2.8, z, g);
    }
    for (const sx of [-0.7, 0.7]) box(metal(0x555555), 0.15, 0.15, d + 4, sx, 0.1, 0, g);
  },
  depot_ammo(g, w, d) {
    box(M(0x5a6146), w, 3.2, d, 0, 1.6, 0, g);
    const roof = box(M(0x4a5038), w + 0.4, 0.3, d + 0.4, 0, 3.35, 0, g); void roof;
    for (let i = 0; i < 4; i++) box(M(0x6b5a3a), 1, 0.7, 1, -w / 2 + 1 + i * 1.2, 0.35, d / 2 + 0.9, g);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.8, 5), 0.8), new THREE.MeshStandardMaterial({ map: textTexture('AMMUNITION', { bg: '#2d331f', fg: '#ffcf5a', font: 'bold 50px Arial' }) }));
    s.position.set(0, 2.4, d / 2 + 0.03); g.add(s);
  },
  depot_fuel(g, w, d) {
    for (let i = 0; i < 3; i++) cyl(M(0xd0d4d8, { metalness: 0.3 }), Math.min(w, d) * 0.28, 4, -w / 3 + (i * w) / 3, 2, 0, g);
    box(M(0xd01a1a), w, 0.3, 0.3, 0, 0.5, d / 2, g);
  },
  seeds(g, w, d) { // Svalbard vault entrance wedge
    const shp = new THREE.Shape(); shp.moveTo(-d / 2, 0); shp.lineTo(d / 2, 0); shp.lineTo(d / 2, 4); shp.lineTo(-d / 2, 7); shp.closePath();
    const ge = new THREE.ExtrudeGeometry(shp, { depth: w, bevelEnabled: false }); ge.translate(0, 0, -w / 2);
    const m = new THREE.Mesh(ge, conc()); m.rotation.y = Math.PI / 2; g.add(m);
    const art = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.5, 2.5), new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x4fc8ff, emissiveIntensity: 1.4 }));
    art.position.set(0, 4.2, d / 2 + 0.05); g.add(art);
  },
  vault_portal(g, w, d) { STRUCT.seeds(g, w, d); },
  generator(g, w, d, c, ud) {
    box(M(0x3f6b3a), w, 2.2, d, 0, 1.1, 0, g);
    for (let i = 0; i < 3; i++) box(metal(0x333333), w * 0.9, 0.08, 0.1, 0, 1.4 + i * 0.25, d / 2 + 0.02, g);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshStandardMaterial({ color: 0x66ff66, emissive: 0x22ff22, emissiveIntensity: 0.2 }));
    l.position.set(w / 2 - 0.4, 2.4, d / 2 - 0.4); g.add(l); ud.beacon = l;
  },
  headframe(g, w, d) {
    box(M(0x8a3b2e), w, 6, d, 0, 3, 0, g);
    for (const sx of [-1, 1]) { const leg = box(metal(0x55585c), 0.5, 22, 0.5, sx * w * 0.3, 11, 0, g); leg.rotation.z = sx * -0.08; }
    box(metal(0x55585c), w * 0.7, 2, d * 0.5, 0, 22, 0, g);
    cyl(metal(0x222222), 1.4, 0.4, 0, 23, 0, g, [Math.PI / 2, 0, 0]);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w, 6), 1), new THREE.MeshStandardMaterial({ map: textTexture('LKAB', { bg: '#1f3c6b', fg: '#fff', font: 'bold 60px Arial' }) }));
    s.position.set(0, 4.6, d / 2 + 0.03); g.add(s);
  },
  tower(g, w, d, c, ud) { // airport / harbour control tower
    cyl(conc(), Math.min(w, d) * 0.22, 14, 0, 7, 0, g);
    const cab_ = cyl(M(0x1c2a38, { roughness: 0.15, metalness: 0.6 }), Math.min(w, d) * 0.45, 2.6, 0, 15.3, 0, g); void cab_;
    cyl(M(0xdedede), Math.min(w, d) * 0.5, 0.4, 0, 16.8, 0, g);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff0000, emissiveIntensity: 2 }));
    b.position.set(0, 17.4, 0); g.add(b); ud.beacon = b;
    box(conc(), w, 3, d, 0, 1.5, 0, g);
  },
  hangar(g, w, d) {
    const half = new THREE.CylinderGeometry(Math.min(w, 20) / 2, Math.min(w, 20) / 2, d, 20, 1, false, -Math.PI / 2, Math.PI);
    const m = new THREE.Mesh(half, metal(0x8c9298)); m.rotation.x = Math.PI / 2; m.rotation.z = Math.PI / 2; m.scale.set(1, 1, 0.6); g.add(m);
    box(M(0x333333), w * 0.7, 5, 0.2, 0, 2.5, d / 2, g);
  },
  harbour_office(g, w, d) {
    box(M(0xe3c77d), w, 7, d, 0, 3.5, 0, g);
    const prism = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 3, 4), M(0x8a3b2e)); prism.position.y = 8.5; prism.rotation.y = Math.PI / 4; g.add(prism);
    for (let i = 0; i < 3; i++) box(M(0xffd28a, { emissive: 0xffb84d, emissiveIntensity: 0.6 }), 1, 1.2, 0.05, -w / 3 + (i * w) / 3, 4.5, d / 2 + 0.03, g);
  },
  command(g, w, d, c, ud) {
    box(M(0x5a6146), w, 2.8, d, 0, 1.4, 0, g);
    const net = box(M(0x4a5a34, { roughness: 1 }), w + 2, 0.1, d + 2, 0, 3.2, 0, g); void net;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(metal(0x444444), 0.06, 3.2, sx * (w / 2 + 0.8), 1.6, sz * (d / 2 + 0.8), g);
    for (let i = 0; i < 2; i++) cyl(metal(0x888888), 0.05, 6, w / 2 - 0.5 - i, 5.5, -d / 2 + 0.5, g);
    const fp = createFlagPole(c, 6); fp.position.set(-w / 2 - 1.5, 0, d / 2); g.add(fp); ud.flag = fp.userData.flag;
  },
  medical(g, w, d) {
    box(M(0xe8ecef), w, 3, d, 0, 1.5, 0, g);
    const cross = (y, z, ry) => { const r = M(0xd01a1a); const a = box(r, 2.2, 0.6, 0.06, 0, y, z, g); a.rotation.y = ry; const b2 = box(r, 0.6, 2.2, 0.06, 0, y, z, g); b2.rotation.y = ry; };
    cross(1.8, d / 2 + 0.04, 0);
    const r = M(0xd01a1a); box(r, 2.6, 0.06, 0.7, 0, 3.04, 0, g); box(r, 0.7, 0.06, 2.6, 0, 3.04, 0, g);
  },
  observation(g, w, d) { STRUCT.tower(g, w, d, null, {}); },
  toll(g, w, d) {
    box(conc(), w, 0.4, d, 0, 0.2, 0, g);
    box(M(0xe8e8e8), w, 0.6, d * 0.8, 0, 6, 0, g);
    for (let x = -w / 2 + 2; x < w / 2; x += 5) box(conc(), 0.8, 5.8, 0.8, x, 3, 0, g);
  },
  supply_stack(g, w, d) {
    const crate = M(0x6b5a3a, { roughness: 1 }), drum = M(0x3f5a3a);
    for (let x = -w / 2 + 0.8; x < w / 2; x += 1.3) for (let z = -d / 2 + 0.8; z < d / 2; z += 1.3) {
      const k = Math.abs(Math.round(x * 3 + z * 7)) % 3;
      if (k === 0) cyl(drum, 0.45, 1.2, x, 0.6, z, g); else box(crate, 1.1, 0.9 + k * 0.4, 1.1, x, (0.9 + k * 0.4) / 2, z, g);
    }
  },
  camp(g, w, d) { // infected nest: wrecked tents, debris, green haze
    const cloth = M(0x5a5f4a, { roughness: 1 });
    for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(2, 2.4, 4), cloth); t.position.set(-w / 3 + (i * w) / 3, 1.2, (i % 2 ? 1 : -1) * d * 0.2); t.rotation.set(0.2 * i, i, 0.15); g.add(t); }
    const goo = new THREE.Mesh(new THREE.CircleGeometry(Math.min(w, d) * 0.45, 20), new THREE.MeshStandardMaterial({ color: 0x3f6a1a, emissive: 0x2a8a10, emissiveIntensity: 0.6, transparent: true, opacity: 0.8, depthWrite: false }));
    goo.rotation.x = -Math.PI / 2; goo.position.y = 0.06; g.add(goo);
  },
  outpost(g, w, d, c, ud) {
    const bag = M(0xb59c6a, { roughness: 1 });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; box(bag, 1.6, 0.9, 0.6, Math.cos(a) * w * 0.4, 0.45, Math.sin(a) * d * 0.4, g).rotation.y = -a + Math.PI / 2; }
    box(M(0x5a6146), w * 0.4, 2.4, d * 0.4, 0, 1.2, 0, g);
    const fp = createFlagPole(c, 6); fp.position.set(w * 0.25, 0, -d * 0.25); g.add(fp); ud.flag = fp.userData.flag;
  },
  comm(g, w, d, c, ud) {
    box(M(0x5a6146), w, 2.5, d, 0, 1.25, 0, g);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), M(0xdedede, { side: THREE.DoubleSide }));
    dish.position.set(0, 3.4, 0); dish.rotation.x = -0.9; g.add(dish); ud.dish = dish;
    cyl(metal(0x888888), 0.05, 7, w / 2 - 0.4, 4.5, -d / 2 + 0.4, g);
  },
  aircraft(g, w, d, c) { // parked transport aircraft
    const body = M(c === 'iceland' ? 0xe8ecef : 0x8a929a, { roughness: 0.5, metalness: 0.2 });
    const L = Math.max(w, d), along = d >= w;
    const air = new THREE.Group(); g.add(air); if (!along) air.rotation.y = Math.PI / 2;
    const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, L * 0.9, 16), body); fus.rotation.x = Math.PI / 2; fus.position.y = 2.4; air.add(fus);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 10), body); nose.position.set(0, 2.4, L * 0.45); nose.scale.z = 1.4; air.add(nose);
    box(body, Math.min(w, d) * 2.2 + 8, 0.3, 3.2, 0, 2.6, 0, air);
    box(body, 0.3, 3.5, 2.4, 0, 4.6, -L * 0.42, air);
    box(body, 6, 0.25, 1.8, 0, 2.8, -L * 0.42, air);
    for (const sx of [-1, 1]) cyl(M(0x333333), 0.7, 2.2, sx * 5, 1.9, 0.6, air, [Math.PI / 2, 0, 0]);
    box(M(c === 'iceland' ? 0x1d2b46 : 0x444444), 3.3, 0.35, L * 0.9, 0, 2.4, 0, air).visible = c === 'iceland';
  },
};

// Static decorative vehicles in cutscenes (exported for the cinematic stager).
export function staticVehicle(model, country, x, z, yaw = 0, winter = false) {
  const v = createVehicle(model, country, { winter }); v.root.position.set(x, 0, z); v.root.rotation.y = yaw; return v;
}
