// Civilians: hide until found, follow their rescuer, run for the shelter, panic near zombies.
// Also used for cutscene pedestrians ("pedestrian" / "panic" states).
import { dist, yawTo, lerpAngle } from '../core/math.js';
import { followPath, steerTo } from './HumanAI.js';

export function updateCivilian(w, c, dt) {
  if (c.inVehicle) { c.vx = 0; c.vz = 0; if (c.state !== 'riding') c.state = 'riding'; return; }
  // Panic overlay when zombies are close
  const threat = c.state === 'hidden' ? null : w.findZombieNear(c.x, c.z, c.state === 'pedestrian' || c.state === 'panic' ? 7 : 4.5);
  if (threat && c.fleeT <= 0) {
    c.fleeT = 1.2 + w.rng.next() * 0.6; c.fleeFrom = threat;
    c.anim.panic = 1;
    if (w.rng.next() < 0.45) w.events.emit('scream', { unit: c });
    if (c.state === 'pedestrian') c.state = 'panic';
  }
  if (c.fleeT > 0) {
    c.fleeT -= dt;
    const t = c.fleeFrom;
    let dx = c.x - t.x, dz = c.z - t.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    // avoid running into walls: rotate escape vector if blocked
    for (let k = 0; k < 6 && w.grid.blockedAt(c.x + dx * 1.2, c.z + dz * 1.2); k++) {
      const a = (k % 2 ? 1 : -1) * 0.6 * Math.ceil((k + 1) / 2);
      const ca = Math.cos(a), sa = Math.sin(a);
      [dx, dz] = [dx * ca - dz * sa, dx * sa + dz * ca];
    }
    c.vx = dx * c.speed * 1.1; c.vz = dz * c.speed * 1.1;
    c.yaw = lerpAngle(c.yaw, yawTo(c.vx, c.vz), Math.min(1, dt * 10));
    if (c.fleeT <= 0) c.path = null;
    return;
  }

  switch (c.state) {
    case 'hidden': {
      c.vx = 0; c.vz = 0;
      const rescuer = w.findRescuer(c);
      if (rescuer) {
        c.hidden = false; c.found = true; c.state = 'following'; c.leader = rescuer;
        w.events.emit('civilianFound', { civilian: c, rescuer });
      }
      break;
    }
    case 'riding': { c.vx = 0; c.vz = 0; if (!c.inVehicle) { c.state = 'toShelter'; c.path = null; } break; }
    case 'following': {
      const L = c.leader;
      // the escort climbed into a transport (a boat across the fjord, a truck out of town): climb in after them
      if (L && L.alive && L.inVehicle && L.vehicle?.alive && L.vehicle.seats > L.vehicle.passengers.length && dist(c.x, c.z, L.vehicle.x, L.vehicle.z) < 30) {
        const V = L.vehicle, dv = dist(c.x, c.z, V.x, V.z);
        // a boat lies off the shore: close enough to step across is close enough
        if (dv < V.radius + (V.naval ? 10 : 2.6)) { if (w.board(c, V)) { c.state = 'riding'; break; } }
        if (dv < 14) { c.path = null; steerTo(c, V.x, V.z, c.speed * 1.1, 0.5); break; }
        c.repathT -= dt;
        if (c.repathT <= 0 || !c.path) { c.repathT = 0.7; w.setPath(c, V.x, V.z); }
        if (c.path) { if (followPath(c, c.speed * 1.1)) c.path = null; } else steerTo(c, V.x, V.z, c.speed, 0.5);
        break;
      }
      if (!L || !L.alive || L.removed || L.inVehicle || (w.safeZone && w.inSafeZone(L.x, L.z)) || dist(c.x, c.z, L.x, L.z) > 24 || (c.shelter && dist(L.x, L.z, c.shelter.x, c.shelter.z) < (c.shelter.r || 8) + 6)) {
        c.state = 'toShelter'; c.path = null; break;
      }
      const d = dist(c.x, c.z, L.x, L.z);
      if (d > 2.4) {
        c.repathT -= dt;
        if (c.repathT <= 0 || !c.path) { c.repathT = 0.7; w.setPath(c, L.x, L.z); }
        followPath(c, c.speed * (d > 6 ? 1.1 : 0.9));
      } else { c.vx = 0; c.vz = 0; }
      break;
    }
    case 'toShelter': {
      const s = c.shelter || w.shelterPoint;
      if (!s) { c.vx = 0; c.vz = 0; break; }
      if (dist(c.x, c.z, s.x, s.z) < (c.shelter ? Math.max(2.5, (s.r || 4) * 0.6) : 1.6)) { w.rescueCivilian(c); break; }
      if (!c.path) { if (!w.setPath(c, s.x, s.z)) { c.vx = 0; c.vz = 0; break; } }
      if (followPath(c, c.speed)) c.path = null;
      break;
    }
    case 'pedestrian': {
      const r = c.route;
      if (!r || !r.length) { c.vx = 0; c.vz = 0; break; }
      const p = r[c.routeIdx % r.length];
      if (steerTo(c, p.x, p.z, c.speed * 0.36, 0.6)) c.routeIdx++;
      break;
    }
    case 'panic': {
      // keep running away from the infection area, then cower
      c.panicT = (c.panicT || 0) + dt;
      if (c.panicT > 6) { c.vx *= 0.9; c.vz *= 0.9; }
      break;
    }
    default:
      c.vx = 0; c.vz = 0;
  }
  if (c.vx || c.vz) c.yaw = lerpAngle(c.yaw, yawTo(c.vx, c.vz), Math.min(1, dt * 8));
}
