// In-engine opening and ending cinematics for Campaigns 2–18. They run on the mission's own live scene
// (terrain, structures, deployed forces) with the simulation frozen, using the shared CutscenePlayer:
// chapter card, letterbox, subtitles / radio lines from META.intro / META.outro, and camera moves built
// from the map (wide establishing shot → objective → the deployed force). Z-Day adds the underwater horde:
// thousands of infected silhouettes walking along the sea bed towards the Danish coast.
import * as THREE from 'three';
import { ballTexture } from '../view/Textures.js';

const LINE = 4.4;

function freezeStage(session, extra = {}) {
  const st = {
    session, scene: session.scene,
    update(dt) {
      session.view.update(dt * 0.6);
      session.effects.update(dt);
      const c = session.renderer.camera.position;
      if (session.snow) session.snow.update(dt, c.x, c.z);
      const t = session.camTarget || { x: 0, z: 0 };
      session.lights.follow(t.x, t.z);
      if (session.lamp) session.lamp.position.set(t.x, 14, t.z);
      if (session.city.anim.water) session.city.anim.water.position.y = -0.42 + Math.sin(performance.now() / 1250) * 0.04;
      extra.update?.(dt);
    },
    end() { extra.end?.(); },
  };
  return st;
}

function lines(list, t0, style) {
  return (list || []).map(([who, text], i) => ({ t: t0 + i * LINE, who: who === 'Narrator' ? null : who, text, dur: LINE - 0.3, style: who === 'Narrator' ? 'narr' : style || (/radio|command|control|operator/i.test(who) ? 'radio' : undefined) }));
}

function focusPoints(map) {
  const B = map.bounds, cx = B.minX + B.w / 2, cz = B.minZ + B.h / 2;
  const dep = Object.values(map.deploy || {})[0] || { x: cx, z: cz };
  const obj = (map.areas || []).find((a) => a.kind === 'obj') || (map.structures || [])[0] || { x: cx, z: cz };
  return { B, cx, cz, dep, obj };
}

// Opening: wide aerial → objective → down to the deployed force.
export function missionIntro(campaign, session) {
  const M = campaign.META, map = session.map;
  const { B, cx, cz, dep, obj } = focusPoints(map);
  const ls = M.intro || [];
  const special = !!M.special;
  const t0 = special ? 6 : 4;
  const dur = Math.max(16, t0 + ls.length * LINE + 3);
  const R = Math.max(B.w, B.h);
  const shots = [];
  if (special) {
    // underwater horde: camera skims the Øresund looking at the sea bed
    shots.push({ t: 0, dur: 9, ease: 'linear', from: { p: [B.minX + B.w + 10, 3, cz + 40], l: [B.minX + B.w - 40, -3, cz + 10] }, to: { p: [B.minX + B.w - 30, 2, cz + 10], l: [B.minX + B.w - 90, -2, cz - 10] }, fov: 55 });
    shots.push({ t: 9, dur: 7, from: { p: [B.minX + B.w - 30, 30, cz + 60], l: [B.minX + B.w - 60, 0, cz] }, to: { p: [cx + 40, 60, cz + 90], l: [cx + 20, 0, cz] }, fov: 50 });
  } else {
    shots.push({ t: 0, dur: 8, ease: 'inOut', from: { p: [cx + R * 0.55, R * 0.42, cz + R * 0.55], l: [cx, 0, cz] }, to: { p: [cx + R * 0.3, R * 0.3, cz + R * 0.45], l: [obj.x, 0, obj.z] }, fov: 48 });
  }
  const tA = special ? 16 : 8;
  shots.push({ t: tA, dur: Math.max(6, (dur - tA) * 0.5), from: { p: [obj.x + 30, 26, obj.z + 34], l: [obj.x, 1, obj.z] }, to: { p: [obj.x - 24, 18, obj.z + 26], l: [obj.x, 1, obj.z] }, fov: 46 });
  const tB = tA + Math.max(6, (dur - tA) * 0.5);
  shots.push({ t: tB, dur: dur - tB, from: { p: [dep.x + 16, 9, dep.z + 18], l: [dep.x, 1, dep.z] }, to: { p: [dep.x + 6, 30, dep.z + 26], l: [dep.x, 0, dep.z] }, fov: 50 });

  let horde = null;
  return {
    id: `intro-${campaign.number}`, chapter: `MISSION ${campaign.number}`, title: campaign.title.toUpperCase(), location: `${M.location} · ${M.faction || ''}`, chapterDur: 5.5,
    duration: dur, music: special ? 'dread' : 'tension',
    shots, lines: lines(ls, t0),
    build(ctx) {
      ctx.audio.wind(true, 0.12);
      const wm = session.city.anim.water?.material, op = wm?.opacity;
      if (special) { horde = underwaterHorde(session.scene, map); if (wm) wm.opacity = 0.42; }
      return freezeStage(session, { update: (dt) => horde?.update(dt), end: () => { horde?.dispose(); if (wm) wm.opacity = op; } });
    },
  };
}

// Ending: slow orbit over the battlefield as it stands at the moment of victory.
export function missionOutro(campaign, session) {
  const M = campaign.META, map = session.map;
  const { cx, cz, dep } = focusPoints(map);
  const ls = M.outro || [];
  const dur = Math.max(12, 2 + ls.length * LINE + 2);
  const units = session.world.humans.filter((h) => h.alive && h.controllable && !h.inVehicle);
  let fx = dep.x, fz = dep.z;
  if (units.length) { fx = units.reduce((a, u) => a + u.x, 0) / units.length; fz = units.reduce((a, u) => a + u.z, 0) / units.length; }
  const orbit = (a) => [fx + Math.sin(a) * 34, 20, fz + Math.cos(a) * 34];
  return {
    id: `outro-${campaign.number}`, chapter: 'MISSION COMPLETE', title: campaign.title.toUpperCase(), location: M.location, chapterDur: 4,
    duration: dur, music: 'victory',
    shots: [
      { t: 0, dur: dur * 0.6, ease: 'linear', from: { p: orbit(0.3), l: [fx, 1, fz] }, to: { p: orbit(1.4), l: [fx, 1, fz] }, fov: 46 },
      { t: dur * 0.6, dur: dur * 0.4, from: { p: orbit(1.4), l: [fx, 1, fz] }, to: { p: [cx + 60, 90, cz + 90], l: [cx, 0, cz] }, fov: 50 },
    ],
    lines: lines(ls, 1.5),
    build() { return freezeStage(session); },
  };
}

// Instanced zombie countryballs walking on the sea bed (visual only; the simulated horde is separate).
function underwaterHorde(scene, map) {
  const B = map.bounds, n = 900;
  const geo = new THREE.SphereGeometry(0.5, 14, 10);
  const groups = [];
  const per = Math.ceil(n / 3);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  const xs = [], zs = [], ph = [];
  for (let k = 0; k < 3; k++) {
    const mat = new THREE.MeshStandardMaterial({ map: ballTexture(['sweden', 'denmark', 'norway'][k], 'zombie', k + 1), color: 0x8fb0a8, roughness: 0.9 });
    const im = new THREE.InstancedMesh(geo, mat, per); im.frustumCulled = false;
    scene.add(im); groups.push(im);
  }
  for (let i = 0; i < per * 3; i++) {
    xs.push(B.minX + B.w + 10 - Math.random() * 120); zs.push(B.minZ + Math.random() * B.h); ph.push(Math.random() * 6);
  }
  const murk = new THREE.Mesh(new THREE.PlaneGeometry(B.w, B.h), new THREE.MeshBasicMaterial({ color: 0x0c2a33, transparent: true, opacity: 0.35, depthWrite: false }));
  murk.rotation.x = -Math.PI / 2; murk.position.set(B.minX + B.w / 2, -0.6, B.minZ + B.h / 2); scene.add(murk);
  let t = 0;
  const update = (dt) => {
    t += dt;
    for (let k = 0; k < 3; k++) {
      const im = groups[k];
      for (let j = 0; j < per; j++) {
        const i = k * per + j;
        xs[i] -= dt * (0.9 + (i % 5) * 0.12);
        const bob = Math.abs(Math.sin(t * 3 + ph[i])) * 0.12;
        p.set(xs[i], -1.7 + bob, zs[i]); e.set(0.2, -Math.PI / 2, Math.sin(t * 2 + ph[i]) * 0.2); q.setFromEuler(e);
        m4.compose(p, q, sc); im.setMatrixAt(j, m4);
      }
      im.instanceMatrix.needsUpdate = true;
    }
  };
  update(0);
  return {
    update,
    dispose() { for (const im of groups) { scene.remove(im); im.material.dispose(); } geo.dispose(); scene.remove(murk); murk.geometry.dispose(); murk.material.dispose(); },
  };
}
