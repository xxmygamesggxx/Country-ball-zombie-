// Weapon handling shared by infantry, vehicles, emplacements and aircraft: magazines and reserve
// ammunition, reloads, hitscan small arms, explosive direct fire (tank guns, rockets, autocannons) and
// indirect fire (mortars, artillery) that needs a spotted target and lands after a flight time.
import { dist, yawTo } from '../core/math.js';

export function tickWeapons(h, dt) {
  for (const ws of h.ws) {
    if (ws.cd > 0) ws.cd -= dt;
    if (ws.reloadT > 0) {
      ws.reloadT -= dt;
      if (ws.reloadT <= 0) { const take = Math.min(ws.w.mag, ws.reserve); ws.ammo = take; ws.reserve -= take; }
    } else if (ws.ammo <= 0 && ws.reserve > 0) ws.reloadT = Math.max(0.01, ws.w.reload);
  }
  const p = h.ws[0];
  h.reloadT = p ? p.reloadT : 0;
  h.outOfAmmo = h.ws.length > 0 && h.ws.every((ws) => ws.ammo <= 0 && ws.reserve <= 0 && ws.reloadT <= 0);
}
export function ready(ws) { return ws.cd <= 0 && ws.reloadT <= 0 && ws.ammo > 0; }
export function maxDirectRange(h) {
  let r = 0;
  for (const ws of h.ws) if (!ws.w.indirect && (ws.ammo > 0 || ws.reserve > 0)) r = Math.max(r, ws.w.range);
  return r;
}

// Best explosive target: the zombie with the most others within the blast (brutes count triple).
export function pickCluster(w, h, wpn, candidates, needLos) {
  const minR = wpn.minRange || 0, r2 = wpn.range * wpn.range, m2 = minR * minR;
  const list = w._clusterTmp || (w._clusterTmp = []);
  list.length = 0;
  for (const z of candidates) {
    if (!z.alive || z.state === 'rising') continue;
    const d2 = (z.x - h.x) ** 2 + (z.z - h.z) ** 2;
    if (d2 > r2 || d2 < m2) continue;
    list.push(z);
  }
  if (!list.length) return null;
  // evaluate a bounded sample (nearest first for direct fire, spread for indirect)
  if (needLos) list.sort((a, b) => ((a.x - h.x) ** 2 + (a.z - h.z) ** 2) - ((b.x - h.x) ** 2 + (b.z - h.z) ** 2));
  const n = Math.min(list.length, 14);
  const step = needLos ? 1 : Math.max(1, Math.floor(list.length / n));
  let best = null, bestScore = 0, checks = 0;
  const near = w._clusterNear || (w._clusterNear = []);
  for (let i = 0; i < list.length && checks < n; i += step) {
    const z = list[i]; checks++;
    if (needLos && !h.air && !w.grid.los(h.x, h.z, z.x, z.z)) continue;
    w.zHash.query(z.x, z.z, wpn.splash * 0.85, near);
    let score = 0;
    for (const o of near) if (o.alive) score += o.typeId === 'brute' ? 3 : 1;
    if (score > bestScore) { bestScore = score; best = z; }
  }
  return bestScore >= (wpn.cluster || 1) ? best : null;
}

// Fire one weapon at a world point / zombie. Returns true if a round was fired.
export function fireWeapon(w, h, ws, tx, tz, target, moving, ox = h.x, oz = h.z) {
  const wpn = ws.w;
  if (!ready(ws)) return false;
  ws.cd = wpn.rof * (moving ? 1.35 : 1) * (0.9 + w.rng.next() * 0.2);
  ws.ammo--;
  if (ws.ammo <= 0 && ws.reserve > 0) { ws.reloadT = Math.max(0.01, wpn.reload); if (wpn.reload > 1) w.events.emit('reload', { unit: h }); }
  w.stats.shotsFired++;
  const d = dist(ox, oz, tx, tz);
  const aimYaw = yawTo(tx - ox, tz - oz);
  if (h.isVehicle) h.turretYaw = aimYaw; else if (!h.inVehicle) h.yaw = aimYaw;
  if (ws === h.ws[0]) h.anim.shoot = 0.12; else h.anim.fire2 = 0.12;
  if (h.noiseT <= 0) { h.noiseT = 1.2; w.noise(ox, oz, wpn.noise); }

  if (wpn.indirect) {
    const sc = wpn.scatter || 3;
    const a = w.rng.next() * Math.PI * 2, r = Math.sqrt(w.rng.next()) * sc;
    const ix = tx + Math.cos(a) * r, iz = tz + Math.sin(a) * r;
    const flight = 1.1 + d / 85;
    w.scheduleImpact(flight, ix, iz, wpn, h);
    w.events.emit('shot', { shooter: h, x0: ox, z0: oz, x1: ix, z1: iz, hit: true, weapon: wpn.id, indirect: true, flight });
    return true;
  }
  if (wpn.splash) {
    const falloff = Math.min(1, Math.max(0.5, 1.15 - d / (wpn.range * 1.6)));
    let ix = tx, iz = tz;
    if (w.rng.next() > wpn.acc * falloff) { ix += (w.rng.next() - 0.5) * 4; iz += (w.rng.next() - 0.5) * 4; }
    w.events.emit('shot', { shooter: h, x0: ox, z0: oz, x1: ix, z1: iz, hit: true, weapon: wpn.id, explosive: true });
    if (target && target.kind === 'barricade') w.damageBarricade(target, wpn.dmg * 1.6, h);
    else if (target && target.kind === 'structure') w.damageStructure(target, wpn.dmg, h);
    w.explode(ix, iz, wpn.splash, wpn.dmg, h, { heavy: !!wpn.heavy });
    return true;
  }
  const falloff = Math.min(1, Math.max(0.45, 1.15 - d / (wpn.range * 1.5)));
  const p = wpn.acc * falloff * (moving ? 0.7 : 1) * (h.type.commander || h.inspired ? 1.12 : 1);
  const hit = w.rng.next() < p;
  let ix = tx, iz = tz;
  if (!hit) { ix += (w.rng.next() - 0.5) * 2.2; iz += (w.rng.next() - 0.5) * 2.2; }
  w.events.emit('shot', { shooter: h, x0: ox, z0: oz, x1: ix, z1: iz, hit, weapon: wpn.id });
  if (hit && target) {
    if (target.kind === 'zombie') { const crit = w.rng.next() < 0.12; w.damageZombie(target, wpn.dmg * (crit ? 2.2 : 1), h); }
    else if (target.kind === 'barricade') w.damageBarricade(target, wpn.dmg * 0.4, h);
    else if (target.kind === 'structure') w.damageStructure(target, wpn.dmg * 0.5, h);
  }
  return true;
}

// Automatic fire control for all of a unit's weapons. `forced` = player-ordered target (zombie,
// barricade or structure); `bombard` = player-ordered artillery point.
export function fireControl(w, h, dt, { moving, direct, forced, bombard, ox = h.x, oz = h.z }) {
  const deployed = !moving || !h.type.deployFire;
  for (const ws of h.ws) {
    const wpn = ws.w;
    if (!ready(ws)) continue;
    if (wpn.indirect) {
      if (!deployed) continue;
      if (bombard) { fireWeapon(w, h, ws, bombard.x, bombard.z, null, false, ox, oz); continue; }
      if (forced && forced.kind === 'zombie' && dist(ox, oz, forced.x, forced.z) <= wpn.range && dist(ox, oz, forced.x, forced.z) >= (wpn.minRange || 0)) { fireWeapon(w, h, ws, forced.x, forced.z, forced, false, ox, oz); continue; }
      if (!ws.target || !ws.target.alive || ws.retarget <= 0) { ws.target = pickCluster(w, h, wpn, w.spotted, false); ws.retarget = 1.2; }
      else ws.retarget -= dt;
      if (ws.target) fireWeapon(w, h, ws, ws.target.x, ws.target.z, ws.target, false, ox, oz);
      continue;
    }
    if (forced && forced.kind !== 'zombie') {
      // smash barricades / wrecks / objective structures
      const fd = forced.kind === 'structure' ? Math.max(0, forced.edgeDist(ox, oz)) : dist(ox, oz, forced.x, forced.z);
      if (fd <= wpn.range && (wpn.splash || forced.kind === 'structure')) fireWeapon(w, h, ws, forced.x, forced.z, forced, moving, ox, oz);
      continue;
    }
    if (wpn.splash && wpn.cluster) {
      let t = null;
      if (forced && forced.alive && dist(ox, oz, forced.x, forced.z) <= wpn.range && dist(ox, oz, forced.x, forced.z) >= (wpn.minRange || 0) && (forced.typeId === 'brute' || wpn.id !== 'at4')) t = forced;
      else {
        if (!ws.target || !ws.target.alive || ws.retarget <= 0) {
          const cand = w.zHash.query(ox, oz, wpn.range, w._fcTmp || (w._fcTmp = []));
          ws.target = pickCluster(w, { x: ox, z: oz, air: h.air }, wpn, cand, true);
          ws.retarget = 0.6;
        } else ws.retarget -= dt;
        t = ws.target;
      }
      if (t) fireWeapon(w, h, ws, t.x, t.z, t, moving, ox, oz);
      continue;
    }
    const t = direct;
    if (t && t.alive && dist(ox, oz, t.x, t.z) <= wpn.range) fireWeapon(w, h, ws, t.x, t.z, t, moving, ox, oz);
  }
}
