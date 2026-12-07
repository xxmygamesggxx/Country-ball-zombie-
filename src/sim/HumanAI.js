// Behaviour for controllable units (police / military): orders, auto-engagement, hauling and building.
import { dist, yawTo, lerpAngle } from '../core/math.js';
import { PROPS } from '../data/props.js';

export function followPath(e, speed) {
  for (let guard = 0; guard < 3; guard++) {
    if (!e.path || e.pathIdx >= e.path.length) { e.path = null; e.vx = 0; e.vz = 0; return true; }
    const p = e.path[e.pathIdx];
    const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
    const last = e.pathIdx === e.path.length - 1;
    if (d < (last ? 0.3 : 0.75)) { e.pathIdx++; continue; }
    let sp = speed;
    if (last && d < 1.2) sp *= Math.max(0.35, d / 1.2);
    e.vx = (dx / d) * sp; e.vz = (dz / d) * sp;
    return false;
  }
  return false;
}

export function steerTo(e, x, z, speed, stopDist = 0) {
  const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
  if (d <= stopDist || d < 1e-4) { e.vx = 0; e.vz = 0; return true; }
  e.vx = (dx / d) * speed; e.vz = (dz / d) * speed;
  return false;
}

// Stuck detection: repath if a moving unit made no progress.
function checkStuck(w, h, dt, tx, tz) {
  const s = h.stuck;
  s.t += dt;
  if (s.t < 1.2) return;
  const moved = dist(s.x, s.z, h.x, h.z);
  s.t = 0; s.x = h.x; s.z = h.z;
  if (h.path && moved < 0.25) {
    s.n++;
    if (s.n > 3) { h.path = null; s.n = 0; return; }
    w.setPath(h, tx, tz);
  } else s.n = 0;
}

function shootAt(w, h, z, moving) {
  const wpn = h.weapon;
  if (!wpn || h.reloadT > 0 || h.cooldown > 0) return;
  h.cooldown = wpn.rof * (moving ? 1.35 : 1) * (0.9 + w.rng.next() * 0.2);
  h.ammo--;
  if (h.ammo <= 0) { h.reloadT = wpn.reload; w.events.emit('reload', { unit: h }); }
  const d = dist(h.x, h.z, z.x, z.z);
  const falloff = Math.min(1, Math.max(0.45, 1.15 - d / (wpn.range * 1.5)));
  const p = wpn.acc * falloff * (moving ? 0.7 : 1) * (h.type.commander ? 1.1 : 1);
  const hit = w.rng.next() < p;
  h.yaw = yawTo(z.x - h.x, z.z - h.z);
  h.anim.shoot = 0.12;
  let tx = z.x, tz = z.z;
  if (!hit) { tx += (w.rng.next() - 0.5) * 2.2; tz += (w.rng.next() - 0.5) * 2.2; }
  w.events.emit('shot', { shooter: h, x0: h.x, z0: h.z, x1: tx, z1: tz, hit, weapon: wpn.id });
  w.noise(h.x, h.z, wpn.noise);
  if (hit) {
    const crit = w.rng.next() < 0.12;
    w.damageZombie(z, wpn.dmg * (crit ? 2.2 : 1), h);
  }
}

function validTarget(z) { return z && z.alive && !z.removed; }

export function updateControllable(w, h, dt) {
  if (h.cooldown > 0) h.cooldown -= dt;
  if (h.reloadT > 0) { h.reloadT -= dt; if (h.reloadT <= 0) h.ammo = h.weapon.mag; }
  const o = h.order;

  // acquire targets periodically
  h.scanT -= dt;
  if (h.scanT <= 0) {
    h.scanT = 0.2 + w.rng.next() * 0.1;
    if (h.weapon && !h.inVehicle) {
      const keep = validTarget(h.autoTarget) && dist(h.x, h.z, h.autoTarget.x, h.autoTarget.z) <= h.weapon.range && w.grid.los(h.x, h.z, h.autoTarget.x, h.autoTarget.z);
      if (!keep) h.autoTarget = w.findZombieTarget(h, h.weapon.range);
    } else h.autoTarget = null;
  }
  if (!validTarget(h.autoTarget)) h.autoTarget = null;

  let canShoot = !!h.weapon && !h.inVehicle;
  let moving = false;
  let shootTarget = h.autoTarget;
  const baseSpeed = h.speed;

  switch (o.type) {
    case 'idle':
    case 'hold':
      h.vx = 0; h.vz = 0;
      break;
    case 'move': {
      const done = followPath(h, baseSpeed);
      moving = !done;
      if (done) w.setIdle(h); else checkStuck(w, h, dt, o.x, o.z);
      break;
    }
    case 'attackMove': {
      if (shootTarget) { h.vx = 0; h.vz = 0; }
      else {
        if (!h.path) w.setPath(h, o.x, o.z);
        const done = followPath(h, baseSpeed); moving = !done;
        if (done) w.setIdle(h); else checkStuck(w, h, dt, o.x, o.z);
      }
      break;
    }
    case 'attack': {
      const t = o.target;
      if (!validTarget(t)) { w.setIdle(h); break; }
      const d = dist(h.x, h.z, t.x, t.z);
      const inRange = d <= h.weapon.range * 0.92 && w.grid.los(h.x, h.z, t.x, t.z);
      if (inRange) { h.vx = 0; h.vz = 0; shootTarget = t; }
      else {
        h.repathT -= dt;
        if (h.repathT <= 0 || !h.path) { h.repathT = 0.8; w.setPath(h, t.x, t.z); }
        moving = !followPath(h, baseSpeed);
        if (d <= h.weapon.range && w.grid.los(h.x, h.z, t.x, t.z)) shootTarget = t;
      }
      break;
    }
    case 'defend':
    case 'guard': {
      const leash = o.type === 'guard' ? o.r : 3;
      const threat = w.findZombieNear(o.x, o.z, leash + (h.weapon ? h.weapon.range * 0.6 : 4));
      const dHome = dist(h.x, h.z, o.x, o.z);
      if (threat && !shootTarget && dHome < leash) {
        moving = !steerTo(h, threat.x, threat.z, baseSpeed, h.weapon.range * 0.8);
      } else if (!threat && dHome > 0.8) {
        if (!h.path) w.setPath(h, o.x, o.z);
        moving = !followPath(h, baseSpeed);
      } else if (dHome > leash + 1) {
        if (!h.path) w.setPath(h, o.x, o.z);
        moving = !followPath(h, baseSpeed);
      } else { h.vx = 0; h.vz = 0; h.path = null; }
      break;
    }
    case 'follow': {
      const L = o.leader;
      if (!L || !L.alive || L.removed) { w.setIdle(h); break; }
      const d = dist(h.x, h.z, L.x, L.z);
      if (d > 3.2) {
        h.repathT -= dt;
        if (h.repathT <= 0 || !h.path) { h.repathT = 0.7; w.setPath(h, L.x, L.z); }
        moving = !followPath(h, baseSpeed * (d > 8 ? 1.15 : 1));
      } else { h.vx = 0; h.vz = 0; h.path = null; }
      break;
    }
    case 'retreat': {
      canShoot = false;
      const done = followPath(h, baseSpeed * 1.25);
      moving = !done;
      if (done) { h.order = { type: 'defend', x: o.x, z: o.z }; w.events.emit('orderChanged', { unit: h }); }
      else checkStuck(w, h, dt, o.x, o.z);
      break;
    }
    case 'repair': {
      const b = o.target;
      if (!b || !b.alive || b.hp >= b.maxHp) { w.setIdle(h); break; }
      const reach = Math.max(b.w, b.d) / 2 + 1.0;
      if (dist(h.x, h.z, b.x, b.z) > reach) {
        if (!h.path) w.setPath(h, b.x, b.z);
        moving = !followPath(h, baseSpeed);
        checkStuck(w, h, dt, b.x, b.z);
      } else {
        h.vx = 0; h.vz = 0; h.path = null; canShoot = false; h.anim.build = 0.2;
        h.yaw = lerpAngle(h.yaw, yawTo(b.x - h.x, b.z - h.z), Math.min(1, dt * 8));
        b.hp = Math.min(b.maxHp, b.hp + 22 * dt);
        if (b.hp >= b.maxHp) { w.events.emit('repaired', { unit: h, barricade: b }); w.setIdle(h); }
      }
      break;
    }
    case 'haul':
      canShoot = updateHaul(w, h, dt, o);
      moving = true;
      break;
    case 'build':
      canShoot = updateBuild(w, h, dt, o);
      moving = o.phase === 'go';
      break;
  }

  // In barricade cells humans climb over slowly.
  const ci = w.grid.indexAt(h.x, h.z);
  if (ci >= 0 && w.grid.barricade[ci] !== 0 && !h.carrying) { h.vx *= 0.5; h.vz *= 0.5; }

  if (moving && (h.vx || h.vz)) h.yaw = lerpAngle(h.yaw, yawTo(h.vx, h.vz), Math.min(1, dt * 10));
  if (canShoot && shootTarget) {
    if (!moving || (o.type !== 'haul' && o.type !== 'retreat')) shootAt(w, h, shootTarget, moving);
    if (!moving) h.yaw = lerpAngle(h.yaw, yawTo(shootTarget.x - h.x, shootTarget.z - h.z), Math.min(1, dt * 14));
  }
}

function updateHaul(w, h, dt, o) {
  const prop = o.prop;
  if (!prop.alive) { w.setIdle(h); return true; }
  if (o.phase === 'toProp') {
    if (prop.carrier && prop.carrier !== h) { w.setIdle(h); return true; }
    const reach = Math.max(prop.w, prop.d) / 2 + 0.9;
    if (dist(h.x, h.z, prop.x, prop.z) <= reach) {
      // pick up
      w.unstampBarricade(prop);
      prop.carrier = h; h.carrying = prop;
      if (prop.def.drivable) { h.inVehicle = true; h.x = prop.x; h.z = prop.z; h.yaw = prop.yaw; }
      o.phase = 'carry';
      w.setPath(h, o.tx, o.tz);
      w.events.emit('propPickedUp', { unit: h, prop });
      return false;
    }
    if (!h.path) w.setPath(h, prop.x, prop.z);
    followPath(h, h.speed);
    checkStuck(w, h, dt, prop.x, prop.z);
    return true;
  }
  // carrying
  const sp = h.speed * (prop.def.haulSpeed || 0.6);
  const done = followPath(h, sp);
  if (h.vx || h.vz) h.yaw = lerpAngle(h.yaw, yawTo(h.vx, h.vz), Math.min(1, dt * (prop.def.drivable ? 4 : 6)));
  if (prop.def.drivable) { prop.x = h.x; prop.z = h.z; prop.yaw = h.yaw; }
  else {
    const off = prop.d / 2 + 0.75;
    prop.x = h.x + Math.sin(h.yaw) * off; prop.z = h.z + Math.cos(h.yaw) * off; prop.yaw = h.yaw;
  }
  const near = dist(h.x, h.z, o.tx, o.tz) < (prop.def.drivable ? 0.6 : prop.d / 2 + 1.2);
  if (done || near) w.dropProp(h, prop, o.tx, o.tz, o.trot);
  else checkStuck(w, h, dt, o.tx, o.tz);
  return false;
}

function updateBuild(w, h, dt, o) {
  if (o.phase === 'go') {
    if (dist(h.x, h.z, o.tx, o.tz) < 1.8) { o.phase = 'build'; o.t = PROPS[o.propId].buildTime || 2.5; h.path = null; h.vx = 0; h.vz = 0; return true; }
    if (!h.path) w.setPath(h, o.tx, o.tz);
    followPath(h, h.speed);
    checkStuck(w, h, dt, o.tx, o.tz);
    return true;
  }
  h.vx = 0; h.vz = 0; h.anim.build = 0.2;
  h.yaw = lerpAngle(h.yaw, yawTo(o.tx - h.x, o.tz - h.z), Math.min(1, dt * 8));
  o.t -= dt;
  if (o.t <= 0) {
    o.kitUsed = true;
    const b = w.addBarricade(o.propId, o.tx, o.tz, o.trot, { player: true });
    w.events.emit('barrierBuilt', { unit: h, barricade: b });
    w.setIdle(h);
  }
  return false;
}
