// Behaviour for controllable units (police, soldiers, vehicles, emplacements, aircraft, boats):
// orders, auto-engagement, transport, repair, hauling and building; plus the convoy driver AI.
import { dist, yawTo, lerpAngle, angleDiff } from '../core/math.js';
import { PROPS } from '../data/props.js';
import { tickWeapons, fireControl, maxDirectRange } from './Combat.js';

export function followPath(e, speed) {
  for (let guard = 0; guard < 3; guard++) {
    if (!e.path || e.pathIdx >= e.path.length) { e.path = null; e.vx = 0; e.vz = 0; return true; }
    const p = e.path[e.pathIdx];
    const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
    const last = e.pathIdx === e.path.length - 1;
    const tol = e.isVehicle ? (last ? 0.9 : 2.0) : (last ? 0.3 : 0.75);
    if (d < tol) { e.pathIdx++; continue; }
    let sp = speed;
    if (last && d < 1.2) sp *= Math.max(0.35, d / 1.2);
    if (e.isVehicle && !e.air) {
      // vehicles turn before they drive: slow down for sharp corners
      const want = yawTo(dx, dz), diff = Math.abs(angleDiff(e.yaw, want));
      sp *= Math.max(0.2, Math.cos(Math.min(diff, 1.4)));
    }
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

function validTarget(z) { return z && z.alive && !z.removed; }
function unitSpeed(h) {
  let s = h.speed;
  if (h.isVehicle && h.fuel <= 0) s *= 0.25;
  return s;
}

export function updateControllable(w, h, dt) {
  tickWeapons(h, dt);
  if (h.noiseT > 0) h.noiseT -= dt;
  if (h.inVehicle && !h.carrying) { updatePassenger(w, h, dt); return; }
  const o = h.order;
  const range = maxDirectRange(h);

  // acquire targets periodically
  h.scanT -= dt;
  if (h.scanT <= 0) {
    h.scanT = 0.2 + w.rng.next() * 0.12;
    if (range > 0) {
      const keep = validTarget(h.autoTarget) && dist(h.x, h.z, h.autoTarget.x, h.autoTarget.z) <= range && (h.air || w.grid.los(h.x, h.z, h.autoTarget.x, h.autoTarget.z));
      if (!keep) h.autoTarget = w.findZombieTarget(h, range);
    } else h.autoTarget = null;
  }
  if (!validTarget(h.autoTarget)) h.autoTarget = null;

  let canShoot = h.ws.length > 0;
  let moving = false;
  let forced = null, bombard = null;
  const baseSpeed = unitSpeed(h);

  if (h.static && !['idle', 'hold', 'attack', 'bombard', 'defend', 'guard'].includes(o.type)) { h.order = { type: 'hold', x: h.x, z: h.z }; }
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
      if (h.autoTarget && !h.air) { h.vx = 0; h.vz = 0; }
      else {
        if (!h.path) w.setPath(h, o.x, o.z);
        const done = followPath(h, baseSpeed); moving = !done;
        if (done) w.setIdle(h); else checkStuck(w, h, dt, o.x, o.z);
      }
      break;
    }
    case 'attack': {
      const t = o.target;
      if (!t || !t.alive || t.removed) { w.setIdle(h); break; }
      forced = t;
      const reach = t.kind === 'structure' ? Math.max(0, t.edgeDist(h.x, h.z)) : dist(h.x, h.z, t.x, t.z);
      const effRange = t.kind === 'zombie' ? Math.max(range, 1) : Math.max(...h.ws.map((s) => (s.w.splash || t.kind === 'structure' ? s.w.range : 0)), 0);
      if (effRange <= 0) { w.setIdle(h); break; }
      const los = h.air || t.kind !== 'zombie' || w.grid.los(h.x, h.z, t.x, t.z);
      if (reach <= effRange * 0.9 && los) { h.vx = 0; h.vz = 0; h.path = null; if (t.kind === 'zombie') h.autoTarget = t; }
      else {
        if (h.static) { w.setIdle(h); break; }
        h.repathT -= dt;
        if (h.repathT <= 0 || !h.path) { h.repathT = 0.8; w.setPath(h, t.x, t.z); }
        moving = !followPath(h, baseSpeed);
        if (t.kind === 'zombie' && reach <= range && los) h.autoTarget = t;
      }
      break;
    }
    case 'bombard': {
      h.vx = 0; h.vz = 0;
      const hasIndirect = h.ws.some((s) => s.w.indirect && (s.ammo > 0 || s.reserve > 0));
      if (!hasIndirect) { w.setIdle(h); break; }
      bombard = o;
      if (o.rounds !== undefined) { const fired = w.stats.shotsFired; if (o._last === undefined) o._last = fired; }
      break;
    }
    case 'defend':
    case 'guard': {
      if (h.static) { h.vx = 0; h.vz = 0; break; }
      const leash = o.type === 'guard' ? o.r : 3;
      const threat = w.findZombieNear(o.x, o.z, leash + (range ? range * 0.6 : 4));
      const dHome = dist(h.x, h.z, o.x, o.z);
      if (threat && !h.autoTarget && dHome < leash && range) {
        moving = !steerTo(h, threat.x, threat.z, baseSpeed, range * 0.8);
      } else if (!threat && dHome > (h.isVehicle ? 2 : 0.8)) {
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
      const gap = 2.6 + h.radius + L.radius;
      if (d > gap) {
        h.repathT -= dt;
        if (h.repathT <= 0 || !h.path) { h.repathT = 0.7; w.setPath(h, L.x, L.z); }
        moving = !followPath(h, baseSpeed * (d > 8 ? 1.15 : 1));
      } else { h.vx = 0; h.vz = 0; h.path = null; }
      break;
    }
    case 'retreat': {
      canShoot = h.isVehicle;
      const done = followPath(h, baseSpeed * (h.isVehicle ? 1 : 1.25));
      moving = !done;
      if (done) { h.order = { type: 'defend', x: o.x, z: o.z }; w.events.emit('orderChanged', { unit: h }); }
      else checkStuck(w, h, dt, o.x, o.z);
      break;
    }
    case 'enter': {
      const v = o.target;
      if (!v || !v.alive || v.passengers.length >= v.seats) { if (v && v.alive && v.passengers.length >= v.seats) w.events.emit('vehicleFull', { unit: h, vehicle: v }); w.setIdle(h); break; }
      if (v.air && v.type.lands) v.landReq = 2;
      const reach = v.radius + (v.naval ? 3.2 : 1.6);
      const d = dist(h.x, h.z, v.x, v.z);
      if (d <= reach && (!v.air || v.alt < 1.2)) { w.board(h, v); break; }
      if (d <= reach) { h.vx = 0; h.vz = 0; break; } // wait for the helicopter to land
      h.repathT -= dt;
      if (h.repathT <= 0 || !h.path) {
        h.repathT = 1.0;
        const p = v.naval ? (w.grid.nearestFree(v.x, v.z, false, 6) || v) : v;
        w.setPath(h, p.x, p.z);
      }
      moving = !followPath(h, baseSpeed);
      break;
    }
    case 'repair': {
      const b = o.target;
      const rate = h.type.repair || 22;
      if (!b || !b.alive || b.hp >= b.maxHp) { w.setIdle(h); break; }
      const size = b.kind === 'barricade' ? Math.max(b.w, b.d) / 2 : b.kind === 'structure' ? (b.w ? Math.max(b.w, b.d) / 2 : b.radius) : b.radius;
      const reach = size + h.radius + 1.0;
      if (dist(h.x, h.z, b.x, b.z) > reach) {
        if (h.static) { w.setIdle(h); break; }
        h.repathT -= dt;
        if (!h.path || (b.isVehicle && h.repathT <= 0)) { h.repathT = 1; w.setPath(h, b.x, b.z); }
        moving = !followPath(h, baseSpeed);
        checkStuck(w, h, dt, b.x, b.z);
      } else {
        h.vx = 0; h.vz = 0; h.path = null; canShoot = h.isVehicle; h.anim.build = 0.2;
        if (!h.isVehicle) h.yaw = lerpAngle(h.yaw, yawTo(b.x - h.x, b.z - h.z), Math.min(1, dt * 8));
        b.hp = Math.min(b.maxHp, b.hp + rate * dt);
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
  if (!h.isVehicle) {
    const ci = w.grid.indexAt(h.x, h.z);
    if (ci >= 0 && w.grid.barricade[ci] !== 0 && !h.carrying) { h.vx *= 0.5; h.vz *= 0.5; }
  }
  if (h.isVehicle && moving && (h.vx || h.vz)) { h.fuel -= dt; if (h.fuel < 0) h.fuel = 0; }

  const turnRate = h.isVehicle ? (h.air ? 3 : h.naval ? 1.6 : 2.6) : 10;
  if (moving && (h.vx || h.vz)) h.yaw = lerpAngle(h.yaw, yawTo(h.vx, h.vz), Math.min(1, dt * turnRate));
  if (canShoot) {
    const shootWhileMoving = !(o.type === 'haul' || (o.type === 'retreat' && !h.isVehicle));
    if (!moving || shootWhileMoving) fireControl(w, h, dt, { moving, direct: h.autoTarget, forced, bombard });
    const t = h.autoTarget || forced;
    if (!moving && t && !h.isVehicle) h.yaw = lerpAngle(h.yaw, yawTo(t.x - h.x, t.z - h.z), Math.min(1, dt * 14));
    if (h.isVehicle && t) h.turretYaw = lerpAngle(h.turretYaw, yawTo(t.x - h.x, t.z - h.z), Math.min(1, dt * 6));
    else if (h.isVehicle) h.turretYaw = lerpAngle(h.turretYaw, h.yaw, Math.min(1, dt * 2));
  }
  if (h.air) updateAltitude(h, dt, moving);
}

// Infantry inside a bunker fire through its embrasures; everyone else rides along.
function updatePassenger(w, h, dt) {
  const v = h.vehicle;
  if (!v) { h.vx = 0; h.vz = 0; return; } // scripted (e.g. riding in on a cutscene truck)
  if (!v.alive) { h.inVehicle = false; h.vehicle = null; return; }
  h.x = v.x; h.z = v.z; h.vx = 0; h.vz = 0;
  if (!v.type.garrisonFire || !h.ws.length) return;
  h.scanT -= dt;
  const range = maxDirectRange(h) + 2;
  if (h.scanT <= 0) { h.scanT = 0.25 + w.rng.next() * 0.1; h.autoTarget = range > 2 ? w.findZombieTarget(v, range) : null; }
  if (!validTarget(h.autoTarget)) h.autoTarget = null;
  if (h.autoTarget) fireControl(w, h, dt, { moving: false, direct: h.autoTarget, ox: v.x, oz: v.z });
}

function updateAltitude(h, dt, moving) {
  const cruise = h.type.alt || 10;
  if (h.landReq > 0) h.landReq -= dt;
  let goal = moving ? cruise : cruise * 0.8;
  if (h.type.lands && !moving && (h.landReq > 0 || h.wantUnload)) goal = 0;
  h.altGoal = goal;
  h.alt += Math.max(-4 * dt, Math.min(4 * dt, goal - h.alt));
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
    if (dist(h.x, h.z, o.tx, o.tz) < 1.8 + (h.isVehicle ? h.radius + 1 : 0)) { o.phase = 'build'; o.t = (PROPS[o.propId].buildTime || 2.5) / (h.isVehicle ? 2.5 : h.type.builder ? 1.4 : 1); h.path = null; h.vx = 0; h.vz = 0; return true; }
    if (!h.path) w.setPath(h, o.tx, o.tz);
    followPath(h, h.speed);
    checkStuck(w, h, dt, o.tx, o.tz);
    return true;
  }
  h.vx = 0; h.vz = 0; h.anim.build = 0.2;
  if (!h.isVehicle) h.yaw = lerpAngle(h.yaw, yawTo(o.tx - h.x, o.tz - h.z), Math.min(1, dt * 8));
  o.t -= dt;
  if (o.t <= 0) {
    o.kitUsed = true;
    const b = w.addBarricade(o.propId, o.tx, o.tz, o.trot, { player: true });
    w.events.emit('barrierBuilt', { unit: h, barricade: b });
    w.setIdle(h);
  }
  return false;
}

// Mission-driven vehicles (escorted convoys, supply boats): drive the route, stop when the road ahead
// is blocked by the infected, fire any mounted weapons, report arrival.
export function updateConvoy(w, h, dt) {
  tickWeapons(h, dt);
  if (h.noiseT > 0) h.noiseT -= dt;
  h.scanT -= dt;
  const range = maxDirectRange(h);
  if (h.scanT <= 0) { h.scanT = 0.3; h.autoTarget = range ? w.findZombieTarget(h, range) : null; h.blockedAhead = threatAhead(w, h); }
  if (!validTarget(h.autoTarget)) h.autoTarget = null;
  let moving = false;
  if (h.convoyGo && !h.arrived && h.route && h.routeIdx < h.route.length) {
    // a blocked driver waits briefly for the escort to clear the road, then pushes through slowly instead of being swarmed
    const blocked = h.blockedAhead && (h.waitT || 0) < 2.5;
    if (h.blockedAhead) h.waitT = (h.waitT || 0) + dt;
    if (blocked) { h.vx = 0; h.vz = 0; }
    else {
      if (!h.blockedAhead) h.waitT = 0;
      const p = h.route[h.routeIdx];
      if (!h.path) { w.setPath(h, p.x, p.z); if (!h.path) h.path = [p]; }
      const done = followPath(h, h.speed * (h.convoySpeed || 1) * (h.blockedAhead ? 0.45 : 1));
      moving = !done;
      if (done) { h.routeIdx++; h.path = null; if (h.routeIdx >= h.route.length) { h.arrived = true; w.events.emit('convoyArrived', { unit: h }); } }
      else checkStuck(w, h, dt, p.x, p.z);
    }
  } else { h.vx = 0; h.vz = 0; }
  if (moving && (h.vx || h.vz)) h.yaw = lerpAngle(h.yaw, yawTo(h.vx, h.vz), Math.min(1, dt * 2.2));
  if (h.ws.length) fireControl(w, h, dt, { moving, direct: h.autoTarget });
  if (h.autoTarget) h.turretYaw = lerpAngle(h.turretYaw, yawTo(h.autoTarget.x - h.x, h.autoTarget.z - h.z), Math.min(1, dt * 6));
}
function threatAhead(w, h) {
  const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
  const list = w.zHash.query(h.x + fx * 5, h.z + fz * 5, 5.5, w._convTmp || (w._convTmp = []));
  for (const z of list) if (z.alive && z.state !== 'rising' && ((z.x - h.x) * fx + (z.z - h.z) * fz) > 0) return true;
  return false;
}
