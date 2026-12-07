// Turns a map definition into city meshes: ground, roads, sidewalks, buildings with lit windows,
// shop fronts, street furniture, the Storting with its flag, and the Christmas tree.
import * as THREE from 'three';
import { groundTexture, facadeTexture, textTexture } from './Textures.js';
import { M, box, createTree, createLamp, createBench, createChristmasTree, createFlagPole, createStreetSign } from './PropFactory.js';

export function buildCity(map, scene) {
  const root = new THREE.Group(); root.name = 'city';
  const B = map.bounds;
  const cx = B.minX + B.w / 2, cz = B.minZ + B.h / 2;
  const anim = { bulbs: [], flags: [] };

  // outer snowy ground
  const snowT = groundTexture('snow').clone(); snowT.needsUpdate = true; snowT.repeat.set(60, 60);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ map: snowT, roughness: 1 }));
  outer.rotation.x = -Math.PI / 2; outer.position.set(cx, -0.05, cz); outer.receiveShadow = true; root.add(outer);
  // asphalt base
  const asphalt = groundTexture('asphalt').clone(); asphalt.needsUpdate = true; asphalt.repeat.set(B.w / 8, B.h / 8);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(B.w, B.h), new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.85 }));
  base.rotation.x = -Math.PI / 2; base.position.set(cx, 0, cz); base.receiveShadow = true; root.add(base);

  // sidewalk slabs per block
  const swT = groundTexture('sidewalk');
  for (const b of map.blocks) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0;
    const t = swT.clone(); t.needsUpdate = true; t.repeat.set(w / 6, d / 6);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), [M(0x8d939a), M(0x8d939a), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }), M(0x8d939a), M(0x8d939a), M(0x8d939a)]);
    m.position.set((b.x0 + b.x1) / 2, 0.07, (b.z0 + b.z1) / 2); m.receiveShadow = true; root.add(m);
  }
  // plaza paving (Eidsvolls plass)
  if (map.safeZone) {
    const s = map.safeZone, w = s.x1 - s.x0, d = s.z1 - s.z0;
    const pt = groundTexture('plaza').clone(); pt.needsUpdate = true; pt.repeat.set(w / 5, d / 5);
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.9 }));
    p.position.set((s.x0 + s.x1) / 2, 0.05, (s.z0 + s.z1) / 2); p.receiveShadow = true; root.add(p);
  }
  // road markings
  const lineM = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.7 });
  const lines = [];
  for (const r of map.roads) {
    const along = r.dir === 'ew';
    const len = along ? r.x1 - r.x0 : r.z1 - r.z0;
    const c = along ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2;
    for (let t = (along ? r.x0 : r.z0) + 2; t < (along ? r.x1 : r.z1); t += 6) {
      if (map.roads.some((o) => o.dir !== r.dir && t > (along ? o.x0 : o.z0) - 3 && t < (along ? o.x1 : o.z1) + 3)) continue;
      if (map.safeZone && Math.abs(t) < 17 && Math.abs(c) < 1) continue;
      lines.push(along ? [t, c, 3, 0.18] : [c, t, 0.18, 3]);
    }
    void len;
  }
  // crosswalk stripes outside the plaza entrances
  for (const e of map.entrances || []) {
    for (let s = -4; s <= 4; s += 1.2) {
      const off = 4.2;
      if (e.axis === 'x') lines.push([s, e.z + e.outward.z * off, 0.6, 2.4]);
      else lines.push([e.x + e.outward.x * off, s, 2.4, 0.6]);
    }
  }
  const lineGeo = new THREE.PlaneGeometry(1, 1);
  const inst = new THREE.InstancedMesh(lineGeo, lineM, lines.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  lines.forEach(([x, z, w, d], i) => { m4.compose(new THREE.Vector3(x, 0.02, z), q, new THREE.Vector3(w, d, 1)); inst.setMatrixAt(i, m4); });
  inst.receiveShadow = true; root.add(inst);

  // buildings
  const roofSnow = M(0xe6ebf0, { roughness: 1 });
  map.buildings.forEach((b, i) => {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, h = b.h;
    const fac = facadeTexture(b.style === 'modern' ? 'modern' : b.style === 'parliament' ? 'parliament' : 'classic', i);
    const mk = (fw) => {
      const map_ = fac.map.clone(); map_.needsUpdate = true; map_.repeat.set(Math.max(1, Math.round(fw / 9)), h / 12.8);
      const em = fac.emissive.clone(); em.needsUpdate = true; em.repeat.copy(map_.repeat);
      return new THREE.MeshStandardMaterial({ map: map_, color: new THREE.Color(b.color), emissive: 0xffffff, emissiveMap: em, emissiveIntensity: 0.9, roughness: 0.85 });
    };
    const sideX = mk(d), sideZ = mk(w);
    const roof = b.roof === 'flat' ? M(0x4a4f55, { roughness: 1 }) : roofSnow;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sideX, sideX, roof, roof, sideZ, sideZ]);
    mesh.position.set((b.x0 + b.x1) / 2, h / 2, (b.z0 + b.z1) / 2);
    mesh.castShadow = true; mesh.receiveShadow = true;
    root.add(mesh);
    // roof details
    if (b.roof === 'pitched') {
      const alongX = w >= d;
      const span = alongX ? d : w, len = alongX ? w : d;
      const shp = new THREE.Shape(); shp.moveTo(-span / 2, 0); shp.lineTo(span / 2, 0); shp.lineTo(0, Math.min(5, span * 0.35)); shp.closePath();
      const pg = new THREE.ExtrudeGeometry(shp, { depth: len, bevelEnabled: false }); pg.translate(0, 0, -len / 2);
      const prism = new THREE.Mesh(pg, roofSnow);
      if (alongX) prism.rotation.y = Math.PI / 2;
      prism.position.set(mesh.position.x, h, mesh.position.z);
      prism.castShadow = true; root.add(prism);
    } else {
      box(M(0x3a3f45), w, 0.6, 0.3, mesh.position.x, h + 0.3, b.z0 + 0.15, root);
      box(M(0x3a3f45), w, 0.6, 0.3, mesh.position.x, h + 0.3, b.z1 - 0.15, root);
      box(roofSnow, w * 0.95, 0.06, d * 0.95, mesh.position.x, h + 0.03, mesh.position.z, root);
      if (w * d > 120 && i % 3 === 0) box(M(0x6a7077), 2, 1.4, 2, mesh.position.x + w * 0.2, h + 0.7, mesh.position.z, root);
    }
    // ground floor shop / door on the face nearest a road
    const faces = [
      { n: [0, -1], x: mesh.position.x, z: b.z0, len: w }, { n: [0, 1], x: mesh.position.x, z: b.z1, len: w },
      { n: [-1, 0], x: b.x0, z: mesh.position.z, len: d }, { n: [1, 0], x: b.x1, z: mesh.position.z, len: d },
    ];
    const roadDist = (f) => Math.min(...map.roads.map((r) => {
      const px = f.x + f.n[0] * 4, pz = f.z + f.n[1] * 4;
      const dx = Math.max(r.x0 - px, 0, px - r.x1), dz = Math.max(r.z0 - pz, 0, pz - r.z1);
      return Math.hypot(dx, dz);
    }));
    const face = faces.slice().sort((a, b2) => roadDist(a) - roadDist(b2))[0];
    const yaw = Math.atan2(face.n[0], face.n[1]);
    const fx = face.x + face.n[0] * 0.03, fz = face.z + face.n[1] * 0.03;
    if (b.shop) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(6, face.len * 0.6), 0.9), new THREE.MeshStandardMaterial({ map: textTexture(b.shop, { bg: '#1b1e22', fg: '#ffcf6b', font: 'bold 60px Georgia' }), emissive: 0xffffff, emissiveMap: textTexture(b.shop, { bg: '#000', fg: '#ffcf6b', font: 'bold 60px Georgia' }), emissiveIntensity: 0.8 }));
      sign.position.set(fx, 3.6, fz); sign.rotation.y = yaw; root.add(sign);
      const awn = box(M([0x8b1e2d, 0x23395d, 0x2f6b3a][i % 3]), Math.min(6, face.len * 0.6), 0.12, 1.2, fx + face.n[0] * 0.6, 3.0, fz + face.n[1] * 0.6, root);
      awn.rotation.y = yaw; awn.rotation.x = 0.15 * (face.n[1] || 0);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(5, face.len * 0.5), 2.0), M(0xffd28a, { emissive: 0xffb84d, emissiveIntensity: 0.9 }));
      win.position.set(fx + face.n[0] * 0.01, 1.4, fz + face.n[1] * 0.01); win.rotation.y = yaw; root.add(win);
    }
    if (b.name) {
      // the named landmark faces the plaza
      const toC = [-mesh.position.x, -mesh.position.z];
      const pf = faces.slice().sort((a, b2) => (b2.n[0] * toC[0] + b2.n[1] * toC[1]) - (a.n[0] * toC[0] + a.n[1] * toC[1]))[0];
      const py = Math.atan2(pf.n[0], pf.n[1]);
      const nm = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(9, pf.len * 0.85), 1.1), new THREE.MeshStandardMaterial({ map: textTexture(b.name, { bg: '#e9dfc8', fg: '#3a2a16', font: 'bold 56px Georgia', w: 640 }), roughness: 0.8 }));
      nm.position.set(pf.x + pf.n[0] * 0.04, h - 2.2, pf.z + pf.n[1] * 0.04); nm.rotation.y = py; root.add(nm);
    }
  });

  // Storting shelter entrance: portico, door, Norwegian flag
  if (map.shelter) {
    const s = map.shelter;
    const g = new THREE.Group(); g.position.set(s.x, 0, s.z - 0.8);
    box(M(0xcfc6b0), 7, 0.4, 2.8, 0, 0.2, 1.0, g);
    box(M(0xcfc6b0), 6, 0.3, 2.2, 0, 0.5, 0.7, g);
    for (const x of [-2.6, -1.0, 1.0, 2.6]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 5.5, 12), M(0xe8e0cc)); c.position.set(x, 3.2, 1.9); c.castShadow = true; g.add(c); }
    box(M(0xd9cdb0), 7, 0.7, 2.6, 0, 6.2, 1.0, g);
    const door = box(M(0x4a2c18, { roughness: 0.7 }), 2.2, 3.2, 0.25, 0, 2.2, 0.35, g);
    g.userData.door = door;
    root.add(g);
    const fp = createFlagPole('norway', 9); fp.position.set(s.x + 4.5, 0, s.z + 0.8); root.add(fp); anim.flags.push(fp.userData.flag);
    anim.shelter = g;
  }

  for (const d of map.decor) {
    let o = null;
    if (d.type === 'tree') o = createTree();
    else if (d.type === 'lamp') o = createLamp();
    else if (d.type === 'bench') o = createBench();
    else if (d.type === 'xmastree') { o = createChristmasTree(); anim.bulbs.push(...o.userData.bulbs); }
    else if (d.type === 'parking') {
      o = new THREE.Group();
      const p = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.d), M(0x4a4e54, { roughness: 1 }));
      p.rotation.x = -Math.PI / 2; p.position.y = 0.15; o.add(p);
      for (let x = -d.w / 2 + 2.5; x < d.w / 2; x += 2.6) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 4), lineM); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.16, -d.d / 2 + 2.5); o.add(l); }
    }
    if (!o) continue;
    o.position.set(d.x, d.type === 'parking' ? 0 : 0.14, d.z);
    if (d.yaw) o.rotation.y = d.yaw;
    root.add(o);
  }
  for (const s of map.signs || []) { const o = createStreetSign(s.text); o.position.set(s.x, 0.14, s.z); o.rotation.y = s.yaw; root.add(o); }

  scene.add(root);
  return { root, anim };
}
