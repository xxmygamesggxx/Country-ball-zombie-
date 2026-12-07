// The six opening cutscenes of Campaign 1. Cutscenes 1–4 run on the Blackfrost set; 5–6 run in the
// real Oslo game world with the simulation live (the outbreak in cutscene 5 is the actual infection system).
import * as THREE from 'three';
import { blackfrostWorld, AREA } from './BlackfrostSets.js';
import { Stage } from './Stage.js';
import { World } from '../sim/World.js';

const V = (x, y, z) => [x, y, z];
const C = AREA.CAMP, F = AREA.FAC, W = AREA.WASH;

function env(B, { bg, fog, density, hemi, sun = 1, snow = true, center }) {
  B.scene.background = new THREE.Color(bg);
  B.scene.fog = density ? new THREE.FogExp2(fog, density) : null;
  B.hemi.intensity = hemi; B.sun.intensity = sun;
  B.snow.points.visible = snow;
  if (center) B.snowCenter = center;
}
function bfStage(ctx) {
  const B = blackfrostWorld();
  const st = new Stage(B.scene);
  st.B = B; st.scene = B.scene;
  st.update = (dt, t) => { Stage.prototype.update.call(st, dt, t); B.update(dt, t); };
  st.end = () => { st.clearActors(); ctx.audio.stopAll(); };
  return st;
}
function tracer(st, from, to) {
  const g = new THREE.BufferGeometry().setFromPoints([from, to]);
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffe9a0, transparent: true }));
  st.scene.add(l); setTimeout(() => { st.scene.remove(l); g.dispose(); }, 70);
}

// ------------------------------------------------------------------ 1
export const C1 = {
  id: 'c1', chapter: 'CUTSCENE 1', title: 'THE DISCOVERY', location: 'Finnmark plateau, Northern Norway — 72 hours earlier', duration: 38, music: 'dread',
  build(ctx) {
    const st = bfStage(ctx), B = st.B, A = B.anim;
    env(B, { bg: 0x8ea7c4, fog: 0x9fb4cc, density: 0.006, hemi: 1.0, sun: 1.1, center: { x: C.x, z: C.z } });
    ctx.audio.wind(true, 0.25);
    A.core.g.position.set(0, -2, 0); A.core.light.intensity = 0;
    A.case.position.set(4, 0, 4); A.case.visible = true;
    if (A.heli.parent !== B.scene) B.scene.attach(A.heli);
    A.heli.position.set(C.x + 16, 0, C.z + 10); A.heli.rotation.set(0, -2.2, 0); A.heli.userData.spin = 0;
    A.drill.userData.spin = false;
    st.add('vik', { outfit: 'arctic', variant: 1, x: C.x + 1.8, z: C.z - 2.4, yaw: -0.6 });
    st.add('lars', { outfit: 'arctic', variant: 2, x: C.x - 1.9, z: C.z + 1.2, yaw: 2.2 });
    st.add('tech', { outfit: 'arctic', variant: 3, x: C.x + 3.2, z: C.z + 2.0, yaw: -2.0 });
    st.add('guard', { outfit: 'army', variant: 1, x: C.x - 7, z: C.z + 7, yaw: 0.6 });
    let heliPhase = 0;
    st.onUpdate((dt, t) => {
      if (st.coreRise) { A.core.g.position.y = Math.min(1.5, A.core.g.position.y + dt * 1.3); A.core.light.intensity = Math.min(6, A.core.light.intensity + dt * 3); }
      if (st.caseFollow) { const v = st.a('lars'); A.case.position.set(v.x - C.x + 0.6, 0.5, v.z - C.z); }
      if (st.heliUp) {
        heliPhase += dt;
        const h = A.heli;
        h.userData.spin = Math.min(30, (h.userData.spin || 0) + dt * 14);
        if (heliPhase > 1.5) { h.position.y = Math.min(14, h.position.y + dt * 3.5); h.rotation.z = Math.sin(t) * 0.04; }
        A.case.position.set(h.position.x - C.x, h.position.y - 0.4, h.position.z - C.z);
      }
      if (st.heliFly) { const h = A.heli; h.position.x -= dt * 26; h.position.y = 14 + Math.sin(t) * 0.3; h.rotation.set(0.12, -Math.PI / 2, 0); A.case.position.set(h.position.x - C.x, h.position.y - 0.4, h.position.z - C.z); }
      if (st.heliLand) { const h = A.heli; const tx = F.x + 28, tz = F.z + 22; h.position.x += (tx - h.position.x) * Math.min(1, dt * 0.8); h.position.z += (tz - h.position.z) * Math.min(1, dt * 0.8); h.position.y = Math.max(0, h.position.y - dt * 2.6); h.rotation.set(0, -Math.PI / 2, 0); A.case.visible = false; }
    });
    return st;
  },
  events: [
    [8.5, (st) => { st.B.anim.drill.userData.spin = true; }],
    [12.5, (st, ctx) => { st.B.anim.drill.userData.spin = false; st.coreRise = true; ctx.audio.thud(); }],
    [16.5, (st, ctx) => { ctx.audio.heartbeat(); st.a('vik').walkTo(C.x + 1.1, C.z - 1.1, 0.8); }],
    [19.5, (st, ctx) => ctx.audio.heartbeat()],
    [21.5, (st) => { st.a('lars').walkTo(C.x + 4, C.z + 4, 1.6); }],
    [23.0, (st) => { st.caseFollow = true; st.a('lars').walkTo(C.x + 15, C.z + 9, 1.8); st.a('vik').walkTo(C.x + 13, C.z + 7.5, 1.8); }],
    [26.0, (st) => { st.caseFollow = false; st.heliUp = true; }],
    [29.5, (st) => { st.heliUp = false; st.heliFly = true; st.B.anim.heli.position.set(C.x - 40, 14, C.z + 10); }],
    [32.5, (st) => { st.heliFly = false; st.heliLand = true; st.B.anim.heli.position.set(F.x + 70, 12, F.z + 40); st.B.snowCenter = { x: F.x, z: F.z }; }],
  ],
  lines: [
    { t: 4.5, style: 'narr', text: 'Northern Norway. This ice has not thawed in forty thousand years.', dur: 4.5 },
    { t: 9.5, who: 'Lars (drill tech)', text: 'Core forty-seven coming up. Depth one hundred and twelve metres.', dur: 3.5 },
    { t: 13.5, who: 'Dr. Ingrid Vik', text: 'Stop the drill... Look at that. There is something inside the ice.', dur: 3.8 },
    { t: 17.6, who: 'Lars', text: 'Is it... moving?', dur: 2 },
    { t: 19.8, who: 'Dr. Ingrid Vik', text: 'Impossible. Get it into a containment case. Now.', dur: 3 },
    { t: 23.5, who: 'Dr. Ingrid Vik', style: 'radio', text: 'Blackfrost, Field Team Two. Sample BF-0 recovered. Bringing it in.', dur: 3.4 },
    { t: 27.2, who: 'Blackfrost Control', style: 'radio', text: 'Copy, Field Team Two. Lab Four is standing by.', dur: 2.6 },
    { t: 33.0, style: 'narr', text: 'BLACKFROST RESEARCH FACILITY. Officially, it does not exist.', dur: 4.5 },
  ],
  shots: [
    { t: 0, dur: 8.5, from: { p: V(C.x - 80, 42, 90), l: V(C.x, 3, 0) }, to: { p: V(C.x - 32, 13, 32), l: V(C.x, 2, 0) } },
    { t: 8.5, dur: 4, from: { p: V(C.x + 8, 3.2, 8), l: V(C.x, 2.5, 0) }, to: { p: V(C.x + 6, 2.6, 6.5), l: V(C.x, 2, 0) } },
    { t: 12.5, dur: 4, from: { p: V(C.x + 3.5, 1.6, 4.5), l: V(C.x, 0.5, 0) }, to: { p: V(C.x + 3, 2, 3.8), l: V(C.x, 1.4, 0) } },
    { t: 16.5, dur: 5, from: { p: V(C.x + 1.9, 1.7, 1.7), l: V(C.x, 1.5, 0) }, to: { p: V(C.x + 1.4, 1.6, 1.2), l: V(C.x, 1.5, 0) }, fov: [45, 35] },
    { t: 21.5, dur: 4.5, from: { p: V(C.x - 6, 4, 18), l: V(C.x + 10, 1.5, 6) }, to: { p: V(C.x - 3, 5, 20), l: V(C.x + 14, 2, 8) } },
    { t: 26, dur: 3.5, from: { p: V(C.x + 2, 2, 22), l: V(C.x + 16, 3, 10) }, to: { p: V(C.x + 4, 3, 24), l: V(C.x + 16, 8, 10) } },
    { t: 29.5, dur: 3, from: { p: (st) => { const h = st.B.anim.heli.position; return [h.x + 10, h.y + 3, h.z + 16]; }, l: (st) => { const h = st.B.anim.heli.position; return [h.x, h.y, h.z]; } } },
    { t: 32.5, dur: 5.5, from: { p: V(F.x - 40, 22, 90), l: V(F.x, 4, 0) }, to: { p: V(F.x - 20, 14, 70), l: V(F.x + 10, 3, 5) } },
  ],
};

// ------------------------------------------------------------------ 2
export const C2 = {
  id: 'c2', chapter: 'CUTSCENE 2', title: 'THE EXPERIMENT', location: 'Blackfrost Research Facility — Lab 4, 48 hours later', duration: 35, music: 'lab',
  build(ctx) {
    const st = bfStage(ctx), B = st.B, A = B.anim;
    env(B, { bg: 0x000000, density: 0, hemi: 0.35, sun: 0, snow: false });
    ctx.audio.hum(true);
    A.monitor.mode = 'slow'; A.monitor.bpm = 52; A.monitor.onBeat = () => ctx.audio.beep(980, 0.07, 0.07);
    A.alarm.intensity = 0; A.lights.forEach((l) => (l.intensity = 9));
    A.syringe.visible = false;
    st.add('patient', { outfit: 'patient', mode: 'sick', variant: 1, x: 0, z: 0.3, y: 1.0, yaw: Math.PI }).lie(true, true);
    st.a('patient').lieK = 1;
    st.add('vik', { outfit: 'scientist', variant: 1, x: 2.6, z: 2.4, yaw: -2.4 });
    st.add('erik', { outfit: 'scientist', variant: 2, x: -1.8, z: 2.0, yaw: 2.6 });
    st.add('g1', { outfit: 'guard', variant: 1, x: 6.6, z: 4.2, yaw: -1.9, weapon: 'pistol' });
    st.add('g2', { outfit: 'guard', variant: 2, x: 6.8, z: 2.2, yaw: -1.6, weapon: 'pistol' });
    st.onUpdate(() => {
      if (st.syr) { const v = st.a('vik'); A.syringe.position.set(v.x - 0.45, 1.25, v.z - 0.55); A.syringe.rotation.y = v.yaw; }
    });
    return st;
  },
  events: [
    [18.5, (st) => { st.a('vik').walkTo(0.9, 1.0, 0.9); st.B.anim.syringe.visible = true; st.syr = true; }],
    [21.5, (st, ctx) => { ctx.audio.syringe(); st.a('patient').shake(0.6, 0.06); }],
    [23.0, (st) => { st.syr = false; st.B.anim.syringe.visible = false; st.a('vik').walkTo(1.8, 2.2, 0.8); }],
    [23.5, (st) => { st.B.anim.monitor.bpm = 40; }],
    [25.0, (st) => { st.B.anim.monitor.bpm = 24; }],
    [26.6, (st, ctx) => { st.B.anim.monitor.mode = 'flat'; ctx.audio.flatline(true); }],
    [30.5, (st, ctx) => { ctx.audio.flatline(false); }],
  ],
  lines: [
    { t: 4.5, who: 'Director Aune', style: 'radio', text: 'Recording. Subject 001: male, sixty-one, terminal organ failure. Hours left — perhaps less.', dur: 5 },
    { t: 10, who: 'Dr. Erik Solberg', text: 'Ingrid... are we sure about this? We barely understand what BF-0 is.', dur: 4 },
    { t: 14.3, who: 'Dr. Ingrid Vik', text: 'It rebuilds dead tissue, Erik. You saw the cultures. If this works, nobody has to die like this again.', dur: 4.2 },
    { t: 19, who: 'Dr. Ingrid Vik', text: 'Administering BF-0. Two millilitres.', dur: 2.6 },
    { t: 23.6, who: 'Dr. Erik Solberg', text: 'Heart rate dropping... forty... twenty...', dur: 3 },
    { t: 27.5, who: 'Dr. Ingrid Vik', text: '...Time of death, fourteen thirty-two.', dur: 3 },
    { t: 31, who: 'Director Aune', style: 'radio', text: 'Note it. Trial failed. Nothing happened.', dur: 3 },
  ],
  shots: [
    { t: 0, dur: 6, from: { p: V(-2, 2.5, -9), l: V(0, 1.2, 0.5) }, to: { p: V(-1.6, 2.2, -5.4), l: V(0, 1.2, 0.5) } },
    { t: 6, dur: 8, from: { p: V(3.8, 2.1, 5.2), l: V(0, 1.3, 1.2) }, to: { p: V(3.2, 1.9, 4.6), l: V(-0.4, 1.3, 1.3) } },
    { t: 14, dur: 4.5, from: { p: V(0.4, 1.7, 4.4), l: V(2.6, 1.2, 2.4) }, to: { p: V(0.8, 1.6, 4.0), l: V(2.4, 1.2, 2.2) }, fov: 38 },
    { t: 18.5, dur: 5, from: { p: V(1.9, 2.4, 2.4), l: V(0, 1.4, 0.3) }, to: { p: V(1.4, 2.1, 1.8), l: V(0, 1.4, 0.3) }, fov: 40 },
    { t: 23.5, dur: 4, from: { p: V(3.1, 1.95, 0.6), l: V(1.8, 1.85, -0.8) }, to: { p: V(2.8, 1.92, 0.25), l: V(1.8, 1.85, -0.8) }, fov: 35 },
    { t: 27.5, dur: 7.5, from: { p: V(6, 3.6, 5.5), l: V(0, 1, 0.3) }, to: { p: V(5, 4, 4.5), l: V(0, 1, 0.3) } },
  ],
};

// ------------------------------------------------------------------ 3
export const C3 = {
  id: 'c3', chapter: 'CUTSCENE 3', title: 'THE FIRST ATTACK', location: 'Lab 4 — seventeen minutes later', duration: 31, music: 'silence',
  build(ctx) {
    const st = bfStage(ctx), B = st.B, A = B.anim;
    env(B, { bg: 0x000000, density: 0, hemi: 0.35, sun: 0, snow: false });
    ctx.audio.hum(true);
    A.monitor.mode = 'flat'; A.monitor.bpm = 0; A.monitor.onBeat = () => ctx.audio.beep(1250, 0.04, 0.08);
    A.alarm.intensity = 0; A.lights.forEach((l) => (l.intensity = 9));
    st.add('patient', { outfit: 'patient', mode: 'closed', variant: 1, x: 0, z: 0.3, y: 1.0, yaw: Math.PI }).lie(true, true);
    st.a('patient').lieK = 1;
    st.add('vik', { outfit: 'scientist', variant: 1, x: 5.0, z: -3.3, yaw: Math.PI });
    st.add('erik', { outfit: 'scientist', variant: 2, x: -1.3, z: 1.6, yaw: 2.4 });
    st.add('g1', { outfit: 'guard', variant: 1, x: 6.6, z: 4.2, yaw: -1.9, weapon: 'pistol' });
    st.add('g2', { outfit: 'guard', variant: 2, x: 6.8, z: 2.2, yaw: -1.6, weapon: 'pistol' });
    st.onUpdate(() => { if (st.alarm) A.alarm.intensity = 10 + Math.sin(performance.now() * 0.012) * 10; });
    return st;
  },
  events: [
    [4.0, (st) => st.a('erik').walkTo(-0.9, 1.3, 0.5)],
    [7.6, (st, ctx) => { const m = st.B.anim.monitor; m.mode = 'erratic'; m.bpm = 150; ctx.audio.beep(1250, 0.1, 0.1); st.a('patient').shake(1.8, 0.1); }],
    [9.6, (st, ctx) => { st.a('patient').mode('zombie'); ctx.audio.groan(undefined, undefined, true); ctx.audio.heartbeat(); }],
    [10.9, (st, ctx) => { st.a('patient').lie(false); st.a('patient').jumpTo(-1.0, 1.3, 0.9, 0.42, 0); st.a('erik').face({ x: 0, z: 0.3 }); ctx.audio.scream(undefined, undefined, true); }],
    [11.35, (st, ctx) => { st.a('erik').lie(true, true).shake(1.6, 0.15); st.a('patient').shake(1.8, 0.2); st.a('patient').jumpTo(-1.25, 1.6, 0.1, 0.15, 0.55); ctx.audio.bite(); st.alarm = true; ctx.player.shake(0.15); }],
    [12.6, (st) => { st.a('g1').face({ x: -1.2, z: 1.6 }); st.a('g2').face({ x: -1.2, z: 1.6 }); st.a('vik').walkTo(4.2, -2.2, 1.5); }],
    ...[14.2, 14.55, 14.8, 15.2].map((t, i) => [t, (st, ctx, pl) => {
      const g = st.a(i % 2 ? 'g2' : 'g1'); g.fire();
      tracer(st, g.muzzle(), new THREE.Vector3(-1.0, 1.0, 1.4));
      ctx.audio.shot(undefined, undefined, 'pistol'); pl.shake(0.2);
      if (i === 1) { const p = st.a('patient'); p.jumpTo(-0.3, 0.8, 0.3, 0.3, 0); p.lie(true, false); p.shake(0.5, 0.2); ctx.audio.zombieDeath(); }
    }]),
    [17.5, (st) => { st.a('vik').walkTo(-0.2, 2.3, 2.2); st.a('g1').walkTo(0.6, 2.6, 1.2); }],
    [20.5, (st) => { st.a('erik').lie(false); st.a('erik').face({ x: -0.2, z: 2.3 }); }],
  ],
  lines: [
    { t: 4.2, who: 'Dr. Erik Solberg', text: 'Ingrid... his skin. The colour is changing.', dur: 3 },
    { t: 7.2, who: 'Dr. Ingrid Vik', text: 'Post-mortem changes. Cover him up, we—', dur: 1.6 },
    { t: 8.6, who: 'Dr. Erik Solberg', text: 'The monitor! He has a pulse!', dur: 1.6 },
    { t: 12.6, who: 'Guard', text: 'GET BACK! Get away from him!', dur: 2 },
    { t: 17.3, who: 'Dr. Ingrid Vik', text: 'Erik! Erik — are you hurt?', dur: 2.6 },
    { t: 20.6, who: 'Dr. Erik Solberg', text: 'No... no. I\'m fine. He only knocked me down.', dur: 3.2 },
    { t: 24.2, who: 'Director Aune', style: 'radio', text: 'Lock down Lab Four. Incinerate the subject. Nobody speaks of this. Nobody.', dur: 4 },
  ],
  shots: [
    { t: 0, dur: 4, from: { p: V(-3.4, 1.9, 3.6), l: V(0, 1.3, 0.4) }, to: { p: V(-3.0, 1.8, 3.2), l: V(-0.2, 1.3, 0.6) } },
    { t: 4, dur: 3.6, from: { p: V(2.6, 1.8, -0.6), l: V(5, 1.3, -3.4) }, to: { p: V(2.9, 1.7, -1.0), l: V(5, 1.3, -3.4) } },
    { t: 7.6, dur: 2, from: { p: V(3.0, 1.95, 0.3), l: V(1.8, 1.85, -0.8) }, to: { p: V(2.7, 1.92, 0.05), l: V(1.8, 1.85, -0.8) }, fov: 32 },
    { t: 9.6, dur: 1.3, from: { p: V(0.05, 2.55, 0.75), l: V(0, 1.5, 0.3) }, to: { p: V(0.05, 2.35, 0.6), l: V(0, 1.5, 0.3) }, fov: 40 },
    { t: 10.9, dur: 3.3, from: { p: V(4.4, 2.6, 4.8), l: V(-0.6, 1, 1.0) }, to: { p: V(4.0, 2.3, 4.2), l: V(-0.8, 0.9, 1.2) } },
    { t: 14.2, dur: 3.3, from: { p: V(7.5, 1.7, 4.0), l: V(-0.6, 0.9, 1.2) }, to: { p: V(7.3, 1.7, 3.6), l: V(-0.6, 0.9, 1.2) } },
    { t: 17.5, dur: 6.5, from: { p: V(-3.8, 1.5, 4.2), l: V(-1.0, 0.7, 1.5) }, to: { p: V(-3.4, 1.4, 3.8), l: V(-1.0, 0.8, 1.6) } },
    { t: 24, dur: 7, from: { p: V(-0.2, 1.05, 3.4), l: V(-1.25, 0.55, 1.6) }, to: { p: V(-0.6, 0.95, 2.7), l: V(-1.25, 0.55, 1.6) }, fov: [40, 30] },
  ],
};

// ------------------------------------------------------------------ 4
export const C4 = {
  id: 'c4', chapter: 'CUTSCENE 4', title: 'THE SILENT INFECTION', location: 'Blackfrost — staff washroom, 15:10', duration: 34, music: 'dread',
  build(ctx) {
    const st = bfStage(ctx), B = st.B, A = B.anim;
    env(B, { bg: 0x000000, density: 0, hemi: 0.3, sun: 0, snow: false });
    ctx.audio.hum(true, 0.03);
    const e = st.add('erik', { outfit: 'scientist', variant: 2, x: W.x, z: W.z - 1.9, yaw: Math.PI });
    // bite wound + bandage + coat flap attached to the ball's right side
    const wound = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshStandardMaterial({ color: 0x5a0000, roughness: 0.4, emissive: 0x220000 }));
    wound.scale.set(0.35, 1, 1); wound.position.set(0.49, -0.05, 0.05); e.body.add(wound);
    const bandage = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.36), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 1 }));
    bandage.position.set(0.5, -0.05, 0.05); bandage.visible = false; e.body.add(bandage);
    const blood = new THREE.Mesh(new THREE.CircleGeometry(0.06, 10), new THREE.MeshBasicMaterial({ color: 0x8a0000 }));
    blood.position.set(0.035, 0.03, 0); blood.rotation.y = Math.PI / 2; bandage.add(blood);
    const flap = new THREE.Mesh(new THREE.SphereGeometry(0.53, 16, 8, -0.5, 1.0, Math.PI * 0.32, Math.PI * 0.4), new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.9, side: THREE.DoubleSide }));
    flap.rotation.y = Math.PI / 2; flap.visible = false; e.body.add(flap);
    st.wound = { wound, bandage, flap };
    st.add('guard', { outfit: 'guard', variant: 1, x: F.x + 8, z: F.z + 28.4, yaw: 0, weapon: 'pistol' });
    st.onUpdate((dt) => {
      if (st.drive) { const car = A.solbergCar; car.position.x += dt * st.drive * Math.cos(st.driveYaw); car.position.z += dt * st.drive * Math.sin(st.driveYaw); }
      if (st.gateUp && A.gateArm.rotation.z < 1.3) A.gateArm.rotation.z += dt * 1.5;
    });
    A.solbergCar.position.set(-14, 0, 18); A.solbergCar.rotation.y = Math.PI / 2; A.gateArm.rotation.z = 0;
    return st;
  },
  events: [
    [1.0, (st) => st.a('erik').face(Math.PI / 2 + Math.PI)],
    [3.5, (st, ctx) => { ctx.audio.heartbeat(); }],
    [9.5, (st) => { st.wound.bandage.visible = true; st.wound.wound.visible = false; st.a('erik').shake(0.4, 0.04); }],
    [12.5, (st) => { st.wound.flap.visible = true; st.a('erik').face(Math.PI); }],
    [14.0, (st, ctx) => { ctx.audio.thud(); setTimeout(() => ctx.audio.thud(), 250); }],
    [19.0, (st, ctx) => { st.a('erik').mode('sick'); ctx.audio.heartbeat(); }],
    [19.9, (st) => st.a('erik').mode('normal')],
    [21.5, (st, ctx) => {
      env(st.B, { bg: 0x1a2438, fog: 0x2a3a55, density: 0.01, hemi: 0.55, sun: 0.2, snow: true, center: { x: F.x, z: F.z } });
      ctx.audio.hum(false); ctx.audio.wind(true, 0.15);
      const e = st.a('erik'); e.x = F.x + 0; e.z = F.z - 0.5; e.yaw = e.targetYaw = 0.3; e.walkTo(F.x - 6, F.z + 20, 1.5);
    }],
    [25.6, (st) => { st.a('erik').walkTo(F.x - 13, F.z + 19.2, 1.4); }],
    [27.6, (st) => { st.a('erik').root.visible = false; }],
    [28.0, (st, ctx) => { st.drive = 6; st.driveYaw = 0.6; st.gateUp = true; ctx.audio.thud(); }],
  ],
  lines: [
    { t: 3.0, who: 'Dr. Erik Solberg', text: '(whispering) It\'s just a scratch. Just a scratch...', dur: 3.6 },
    { t: 7.2, who: 'Dr. Erik Solberg', text: 'If they see this, they will lock me in Lab Four with him.', dur: 3.4 },
    { t: 14.4, who: 'Dr. Ingrid Vik', text: '(through the door) Erik? Debrief in ten minutes.', dur: 3 },
    { t: 17.6, who: 'Dr. Erik Solberg', text: 'Coming! I\'ll... be right there.', dur: 2.6 },
    { t: 23.2, who: 'Gate guard', text: 'Long day, Doctor Solberg?', dur: 2.2 },
    { t: 25.6, who: 'Dr. Erik Solberg', text: '...You have no idea. Good night.', dur: 2.4 },
    { t: 28.8, style: 'narr', text: 'He told no one. That evening he boarded the last flight to Oslo.', dur: 4.6 },
  ],
  shots: [
    { t: 0, dur: 6, from: { p: V(W.x + 2.2, 1.8, W.z + 1.4), l: V(W.x, 1.0, W.z - 2.0) }, to: { p: V(W.x + 1.6, 1.4, W.z + 0.2), l: V(W.x, 0.9, W.z - 1.9) } },
    { t: 6, dur: 7, from: { p: V(W.x + 1.4, 1.2, W.z - 1.6), l: V(W.x + 0.2, 0.5, W.z - 1.9) }, to: { p: V(W.x + 1.1, 1.0, W.z - 1.75), l: V(W.x + 0.2, 0.5, W.z - 1.9) }, fov: 36 },
    { t: 13, dur: 6, from: { p: V(W.x + 2.6, 1.7, W.z + 1.8), l: V(W.x, 1.0, W.z - 1.9) }, to: { p: V(W.x + 2.3, 1.6, W.z + 1.4), l: V(W.x, 1.0, W.z - 1.9) } },
    { t: 19, dur: 2.5, from: { p: V(W.x + 0.05, 1.15, W.z - 0.4), l: V(W.x, 0.95, W.z - 1.9) }, to: { p: V(W.x + 0.05, 1.05, W.z - 0.7), l: V(W.x, 0.95, W.z - 1.9) }, fov: 34 },
    { t: 21.5, dur: 6.5, from: { p: V(F.x + 14, 4, F.z + 30), l: V(F.x - 4, 1, F.z + 12) }, to: { p: V(F.x + 10, 3.5, F.z + 32), l: V(F.x - 10, 1, F.z + 18) } },
    { t: 28, dur: 6, from: { p: V(F.x + 30, 8, F.z + 60), l: V(F.x, 1, F.z + 24) }, to: { p: V(F.x + 34, 14, F.z + 70), l: V(F.x + 10, 1, F.z + 34) } },
  ],
};

// ------------------------------------------------------------------ 5 (in-engine, live simulation)
export const C5 = {
  id: 'c5', chapter: 'CUTSCENE 5', title: 'OSLO', location: 'Karl Johans gate, Oslo — 21:40, several hours later', duration: 41, music: 'ambient',
  build(ctx) {
    const s = ctx.session;
    s.setWorld(new World({ map: s.map, seed: 99, difficulty: 'normal' }));
    s.cinematic = true; s.running = true; s.speed = 1; s.paused = false;
    const w = s.world;
    w.diff = { ...w.diff, zombieDmg: 4, reanimateDelay: 2.4, infectChance: 0 };
    // crowd of pedestrians on Karl Johans gate
    const r = w.rng;
    for (let i = 0; i < 64; i++) {
      const x = r.float(18, 76), z = r.float(-4.2, 4.2);
      const east = r.chance(0.5);
      const p = w.grid.nearestFree(x, z); if (!p) continue;
      const route = r.chance(0.2) ? [] : [{ x: east ? 80 : 14, z: p.z }, { x: east ? 14 : 80, z: p.z }];
      const c = w.spawnHuman('civilian', p.x, p.z, { state: 'pedestrian', route, variant: r.int(0, 999), yaw: east ? Math.PI / 2 : -Math.PI / 2 });
      c.speed *= r.float(0.85, 1.15);
    }
    const sol = w.spawnHuman('scientist', 70, 1.2, { state: 'pedestrian', route: [{ x: 38, z: 1.2 }], name: 'Dr. Erik Solberg', variant: 2, yaw: -Math.PI / 2 });
    sol.faceMode = 'sick'; sol.speed = 3.4;
    const helper = w.spawnHuman('civilian', 34, 3.2, { state: 'idle', variant: 7 });
    const st = { scene: s.scene, session: s, sol, helper, focus: sol };
    w.events.on('humanReanimated', ({ human, zombie }) => { if (human === sol) { st.focus = zombie; st.solZ = zombie; } });
    st.update = (dt) => s.update(dt);
    st.end = () => { ctx.audio.crowd(false); ctx.audio.stopAll(); };
    s.renderer.camera.position.set(90, 30, 0);
    ctx.audio.crowd(true, 0.12); ctx.audio.wind(true, 0.06);
    return st;
  },
  events: [
    [13.2, (st) => { st.sol.route = []; st.sol.anim.shake = 1.4; st.sol.yaw = 0.3; }],
    [13.8, (st) => { st.helper.state = 'pedestrian'; st.helper.route = [{ x: st.sol.x - 0.9, z: st.sol.z + 1.0 }]; }],
    [15.6, (st, ctx) => { st.sol.anim.shake = 2; ctx.audio.heartbeat(); }],
    [17.4, (st, ctx) => { const w = st.session.world; w.killHuman(st.sol, 'infection'); st.sol.deadT = 1.9; ctx.audio.scream(st.sol.x, st.sol.z); }],
    [20.5, (st, ctx) => { ctx.audio.crowd(false); ctx.audio.music('tension'); }],
    [26, (st, ctx) => ctx.audio.siren(true, 0.04)],
    [38.5, (st, ctx) => ctx.audio.siren(false)],
  ],
  lines: [
    { t: 5.5, style: 'narr', text: 'Oslo\'s busiest street. Christmas shoppers, students, tourists.', dur: 4.4 },
    { t: 10.4, who: 'Dr. Erik Solberg', text: '(coughing) ...just get home... just get home...', dur: 3 },
    { t: 14.2, who: 'Passer-by', text: 'Sir? Are you alright? Do you need help?', dur: 3 },
    { t: 19.8, who: 'Passer-by', text: 'AAAH! He bit me! HE BIT ME!', dur: 2.4 },
    { t: 22.6, who: 'Crowd', text: 'Run! RUN!', dur: 1.8 },
    { t: 25.0, who: 'Emergency 112', style: 'radio', text: '112, what is your emergency?', dur: 2.2 },
    { t: 27.3, who: 'Caller', style: 'radio', text: 'There\'s a man on Karl Johan — he\'s biting people! There\'s blood everywhere!', dur: 3 },
    { t: 30.4, who: 'Caller 2', style: 'radio', text: 'They got back up! The ones he bit — they got back up!', dur: 2.8 },
    { t: 33.4, who: 'Operator', style: 'radio', text: 'All units: forty-three calls from the Karl Johan district. Multiple casualties.', dur: 3.4 },
    { t: 37.0, style: 'narr', text: 'Within the hour, the entire district was infected.', dur: 3.6 },
  ],
  shots: [
    { t: 0, dur: 9, from: { p: V(96, 26, 6), l: V(62, 1, 1) }, to: { p: V(78, 7, 7.5), l: (st) => [st.sol.x, 1, st.sol.z] } },
    { t: 9, dur: 4.2, from: { p: (st) => [st.sol.x - 3.2, 1.6, st.sol.z + 3.4], l: (st) => [st.sol.x, 0.9, st.sol.z] } },
    { t: 13.2, dur: 4.2, from: { p: (st) => [st.sol.x + 2.6, 1.4, st.sol.z + 3.2], l: (st) => [st.sol.x, 0.8, st.sol.z] }, to: { p: (st) => [st.sol.x + 1.8, 1.2, st.sol.z + 2.3], l: (st) => [st.sol.x, 0.8, st.sol.z] }, fov: [45, 36] },
    { t: 17.4, dur: 5, from: { p: (st) => [st.focus.x + 4, 2.0, st.focus.z + 4.6], l: (st) => [st.focus.x, 0.6, st.focus.z] } },
    { t: 22.4, dur: 9, from: { p: V(48, 9, 16), l: V(34, 0.5, 1) }, to: { p: V(56, 16, 22), l: V(36, 0.5, 0) } },
    { t: 31.4, dur: 9.6, from: { p: V(40, 30, 32), l: V(38, 0, 0) }, to: { p: V(30, 52, 40), l: V(32, 0, 0) } },
  ],
};

// ------------------------------------------------------------------ 6 (in-engine: mission world)
export const C6 = {
  id: 'c6', chapter: 'CUTSCENE 6', title: 'POLICE ARRIVAL', location: 'Eidsvolls plass, Oslo — 22:25', duration: 33, music: 'tension', noFadeOut: true,
  build(ctx) {
    const s = ctx.session;
    ctx.app.prepareMission(s);
    s.cinematic = true;
    const w = s.world, m = s.mission;
    const officers = m.officers;
    const vehicles = w.barricades.filter((b) => b.propId === 'police_car' || b.propId === 'police_van');
    const starts = [{ x: 1.8, z: 58 }, { x: -1.8, z: 67 }, { x: 1.9, z: 77 }];
    const drives = [];
    vehicles.forEach((v, i) => {
      const target = { x: v.x, z: v.z, rot: v.yaw };
      w.unstampBarricade(v); v.x = starts[i].x; v.z = starts[i].z; v.yaw = Math.PI; w.stampBarricade(v);
      const driver = officers[i];
      driver.x = v.x; driver.z = v.z;
      w.issue(driver, { type: 'haul', prop: v, tx: target.x, tz: target.z, trot: target.rot });
      drives.push({ v, driver, target, passengers: [] });
    });
    officers.slice(3).forEach((o, i) => { const d = drives[i % drives.length]; d.passengers.push(o); o.inVehicle = true; o.x = d.v.x; o.z = d.v.z; });
    // a few infected feeding near the plaza for drama
    for (const [x, z] of [[26, 2], [28, -1.5], [24, -3], [-27, 1], [-30, -2], [3, -30]]) { const p = w.grid.nearestFree(x, z, true); if (p) w.spawnZombie('walker', p.x, p.z, { variant: w.rng.int(0, 999) }); }
    for (let i = 0; i < 18; i++) s.effects.decal(w.rng.float(-40, 40), w.rng.float(-6, 6), w.rng.float(0.5, 1.2));
    const st = { scene: s.scene, session: s, drives, lead: drives[0] };
    st.update = (dt) => {
      for (const d of drives) {
        for (const p of d.passengers) {
          if (!p.inVehicle) continue;
          if (d.v.carrier || !d.v.stamped) { p.x = d.v.x; p.z = d.v.z; }
          else { p.inVehicle = false; const q = w.grid.nearestFree(d.v.x + (Math.random() - 0.5) * 4, d.v.z + (Math.random() - 0.5) * 4) || d.v; p.x = q.x; p.z = q.z; p.yaw = Math.PI; }
        }
      }
      s.update(dt);
    };
    st.finishArrival = () => {
      for (const d of drives) {
        if (d.driver.carrying) w.dropProp(d.driver, d.v, d.target.x, d.target.z, d.target.rot);
        for (const p of d.passengers) if (p.inVehicle) { p.inVehicle = false; const q = w.grid.nearestFree(d.target.x + 2, d.target.z + 1) || d.target; p.x = q.x; p.z = q.z; }
      }
      officers.forEach((o) => { if (o.alive && o.order.type !== 'idle') w.setIdle(o); });
    };
    st.end = (result) => { st.finishArrival(); ctx.audio.siren(false); if (result !== 'done') ctx.app.handoffCamera(null); };
    ctx.audio.siren(true, 0.1);
    return st;
  },
  events: [
    [11.5, (st, ctx) => ctx.audio.siren(false)],
    [12.5, (st) => { st.session.world.events.emit('cineHaugen', {}); }],
    [31.5, (st, ctx) => { ctx.app.handoffCamera(ctx.player.look); }],
  ],
  lines: [
    { t: 8.2, who: 'Sgt. Haugen', text: 'Mother of God...', dur: 2.5 },
    { t: 11.0, who: 'Sgt. Haugen', style: 'radio', text: 'Operations, Patrol 21 on scene at Karl Johan. The whole district... it\'s gone. They\'re everywhere.', dur: 5 },
    { t: 16.4, who: 'Operations', style: 'radio', text: 'Patrol 21, every unit in the city is committed. You are on your own for now.', dur: 4 },
    { t: 20.6, who: 'Operations', style: 'radio', text: 'Establish a safe zone on Eidsvolls plass and get any survivors into the Storting.', dur: 4.2 },
    { t: 25.0, who: 'Operations', style: 'radio', text: 'Army and Delta are mobilising. Hold until they reach you.', dur: 3.4 },
    { t: 28.6, who: 'Sgt. Haugen', text: 'You heard her. Block the streets. Find the survivors. Move!', dur: 3.4 },
  ],
  shots: [
    { t: 0, dur: 7.5, from: { p: (st) => [st.lead.v.x + 1.5, 2.2, st.lead.v.z + 9], l: (st) => [st.lead.v.x, 1, st.lead.v.z - 6] } },
    { t: 7.5, dur: 8.5, from: { p: V(6, 3, 26), l: V(0, 1, 8) }, to: { p: V(10, 22, 38), l: V(0, 0, 0) } },
    { t: 16, dur: 9, from: { p: V(-40, 34, 30), l: V(0, 0, -4) }, to: { p: V(40, 38, 30), l: V(0, 0, -4) } },
    { t: 25, dur: 4, from: { p: (st) => { const h = st.drives[0].driver; return [h.x + 1.2, 1.3, h.z + 2.6]; }, l: (st) => { const h = st.drives[0].driver; return [h.x, 0.9, h.z]; } }, fov: 38 },
    { t: 29, dur: 4, from: { p: (st) => { const h = st.drives[0].driver; return [h.x + 1.2, 1.3, h.z + 2.6]; }, l: (st) => { const h = st.drives[0].driver; return [h.x, 0.9, h.z]; } }, to: { p: V(0, 38, 26), l: V(0, 0, 4) }, ease: 'inOut' },
  ],
};

export const OPENING = [C1, C2, C3, C4, C5, C6];
