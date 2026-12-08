// Zombie behaviour: wander → detect (sight / noise) → chase via flow field → bite / break barricades.
import { dist, yawTo, lerpAngle } from '../core/math.js';
import { steerTo } from './HumanAI.js';
import { isPrey } from './World.js';

function preyValid(p) { return p && isPrey(p); }

export function updateZombie(w, z, dt) {
  if (z.state === 'rising') {
    z.vx = 0; z.vz = 0; z.riseT -= dt;
    if (z.riseT <= 0) { z.state = 'active'; w.events.emit('zombieRisen', { zombie: z }); }
    return;
  }
  if (z.cooldown > 0) z.cooldown -= dt;
  z.scanT -= dt;
  if (z.scanT <= 0) {
    z.scanT = 0.25 + w.rng.next() * 0.2;
    const p = w.findPrey(z);
    if (p) { if (!z.aggro) w.events.emit('zombieAlerted', { zombie: z }); z.aggro = true; z.prey = p; }
    else if (!preyValid(z.prey) || dist(z.x, z.z, z.prey.x, z.prey.z) > z.sight * 1.5) z.prey = null;
  }
  if (!preyValid(z.prey)) z.prey = null;
  const sp = z.speed;

  // Melee
  const prey = z.prey;
  if (prey) {
    const d = dist(z.x, z.z, prey.x, prey.z);
    // cannot bite across a barricade (unless the victim is standing on/in it)
    if (d <= z.radius + prey.radius + z.reach && (d < 0.95 || w.grid.los(z.x, z.z, prey.x, prey.z, true))) {
      z.vx = 0; z.vz = 0;
      z.yaw = lerpAngle(z.yaw, yawTo(prey.x - z.x, prey.z - z.z), Math.min(1, dt * 10));
      if (z.cooldown <= 0) {
        z.cooldown = z.attackCd; z.anim.attack = 0.35;
        w.damageHuman(prey, z.dmg, z);
      }
      return;
    }
  }
  // Structures (e.g. shelter doors)
  for (const s of w.structures) {
    if (!s.alive || s.invulnerable || s.ignoreZ) continue;
    if (s.edgeDist(z.x, z.z) < z.radius + 0.45) {
      z.vx = 0; z.vz = 0; z.aggro = true;
      z.yaw = lerpAngle(z.yaw, yawTo(s.x - z.x, s.z - z.z), Math.min(1, dt * 8));
      if (z.cooldown <= 0) { z.cooldown = z.attackCd; z.anim.attack = 0.35; w.damageStructure(s, z.barricadeDmg, z); }
      return;
    }
  }

  if (!z.aggro && !z.goal) { wander(w, z, dt); return; }

  // Direct chase when close with an unobstructed line (ignores the grid quantisation).
  if (prey) {
    const d = dist(z.x, z.z, prey.x, prey.z);
    if (d < 8 && w.grid.los(z.x, z.z, prey.x, prey.z, true)) {
      steerTo(z, prey.x, prey.z, sp);
      face(z, dt);
      return;
    }
  }

  const g = w.grid;
  const step = w.field.bestStep(z.x, z.z);
  if (step < 0 || (z.goal && w.field.dist[g.indexAt(z.x, z.z)] === Infinity)) {
    if (prey) steerTo(z, prey.x, prey.z, sp);
    else if (z.goal) { if (steerTo(z, z.goal.x, z.goal.z, sp, 2)) z.goal = null; }
    else wander(w, z, dt, 0.6);
    face(z, dt);
    return;
  }
  const scx = step % g.w, scz = (step / g.w) | 0;
  const bid = g.barricade[step];
  if (bid) {
    const b = w.barricadeById.get(bid);
    // distance from zombie to the barricade cell box
    const x0 = g.minX + scx, z0 = g.minZ + scz;
    const px = Math.max(x0, Math.min(z.x, x0 + 1)), pz = Math.max(z0, Math.min(z.z, z0 + 1));
    const dd = Math.hypot(z.x - px, z.z - pz);
    if (b && dd < z.radius + 0.35) {
      z.vx = 0; z.vz = 0;
      z.yaw = lerpAngle(z.yaw, yawTo(px - z.x, pz - z.z), Math.min(1, dt * 8));
      if (z.cooldown <= 0) { z.cooldown = z.attackCd; z.anim.attack = 0.35; w.damageBarricade(b, z.barricadeDmg, z); }
      return;
    }
    steerTo(z, g.centerX(scx), g.centerZ(scz), sp);
    face(z, dt);
    return;
  }
  // look one more step ahead for smoother motion
  let tx = g.centerX(scx), tz = g.centerZ(scz);
  const step2 = w.field.bestStep(tx, tz);
  if (step2 >= 0 && !g.barricade[step2]) {
    const x2 = g.centerX(step2 % g.w), z2 = g.centerZ((step2 / g.w) | 0);
    if (g.los(z.x, z.z, x2, z2, true)) { tx = (tx + x2) / 2; tz = (tz + z2) / 2; }
  }
  // slight per-zombie lateral jitter so hordes spread out instead of single-file
  const jitter = Math.sin(w.time * 0.7 + z.id) * 0.25;
  const dx = tx - z.x, dz = tz - z.z, L = Math.hypot(dx, dz) || 1;
  z.vx = (dx / L + (-dz / L) * jitter) * sp; z.vz = (dz / L + (dx / L) * jitter) * sp;
  face(z, dt);
}

function face(z, dt) {
  if (z.vx || z.vz) z.yaw = lerpAngle(z.yaw, yawTo(z.vx, z.vz), Math.min(1, dt * 6));
}

function wander(w, z, dt, mul = 0.35) {
  z.wanderT -= dt;
  if (z.wanderT <= 0) {
    z.wanderT = 1.5 + w.rng.next() * 4;
    z.wanderYaw = z.yaw + (w.rng.next() - 0.5) * 2.6;
    z.wanderIdle = w.rng.next() < 0.35;
  }
  if (z.wanderIdle) { z.vx = 0; z.vz = 0; return; }
  const fx = Math.sin(z.wanderYaw), fz = Math.cos(z.wanderYaw);
  if (w.grid.blockedAt(z.x + fx * 1.2, z.z + fz * 1.2, true)) { z.wanderYaw += Math.PI * (0.5 + w.rng.next()); return; }
  z.vx = fx * z.speed * mul; z.vz = fz * z.speed * mul;
  z.yaw = lerpAngle(z.yaw, z.wanderYaw, Math.min(1, dt * 3));
}
