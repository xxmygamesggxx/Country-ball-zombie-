// Plain data entities. Logic lives in the AI modules; rendering lives in /view. This separation keeps the
// simulation deterministic, headless-testable and multiplayer-friendly in the future.
import { HUMAN_TYPES, WEAPONS, ZOMBIE_TYPES } from '../data/units.js';
import { PROPS } from '../data/props.js';

let NEXT_ID = 1;
export const nextId = () => NEXT_ID++;

export class Human {
  constructor(typeId, x, z, opts = {}) {
    const t = HUMAN_TYPES[typeId];
    if (!t) throw new Error('Unknown human type ' + typeId);
    this.id = nextId(); this.kind = 'human'; this.type = t; this.typeId = typeId;
    this.team = opts.team || t.team; this.controllable = opts.controllable ?? !!t.controllable;
    this.x = x; this.z = z; this.vx = 0; this.vz = 0; this.yaw = opts.yaw ?? 0; this.radius = 0.42;
    this.hp = this.maxHp = t.hp; this.speed = t.speed * (opts.speedMul || 1);
    this.weapon = t.weapon ? WEAPONS[t.weapon] : null;
    this.ammo = this.weapon ? this.weapon.mag : 0; this.reloadT = 0; this.cooldown = 0;
    this.alive = true; this.removed = false; this.state = opts.state || 'active';
    this.order = { type: 'idle', x, z }; this.path = null; this.pathIdx = 0; this.repathT = 0;
    this.autoTarget = null; this.scanT = (this.id % 7) * 0.03;
    this.infected = false; this.infectT = 0; this.deadT = 0; this.turning = false;
    this.country = opts.country || 'norway'; this.outfit = opts.outfit || t.outfit;
    this.variant = opts.variant ?? ((this.id * 7919) % 1000);
    this.name = opts.name || t.label; this.rank = opts.rank || '';
    this.hidden = false; this.inVehicle = false; this.carrying = null;
    this.leader = null; this.fleeT = 0; this.route = opts.route || null; this.routeIdx = 0;
    this.invulnerable = false;
    this.anim = { shoot: 0, hit: 0, build: 0, panic: 0 };
    this.stuck = { t: 0, x, z, n: 0 };
    this.tag = opts.tag || null;
  }
}

export class Zombie {
  constructor(typeId, x, z, opts = {}) {
    const t = ZOMBIE_TYPES[typeId] || ZOMBIE_TYPES.walker;
    const diff = opts.diff || { zombieHp: 1, zombieDmg: 1, zombieSpeed: 1 };
    const r = opts.rand ?? Math.random();
    this.id = nextId(); this.kind = 'zombie'; this.type = t; this.typeId = t.id;
    this.x = x; this.z = z; this.vx = 0; this.vz = 0; this.yaw = opts.yaw ?? r * 6.28;
    this.scale = t.scale || 1; this.radius = 0.42 * this.scale;
    this.hp = this.maxHp = t.hp * diff.zombieHp;
    this.speed = (t.speed[0] + (t.speed[1] - t.speed[0]) * r) * diff.zombieSpeed;
    this.dmg = t.dmg * diff.zombieDmg; this.reach = t.reach; this.sight = t.sight;
    this.attackCd = t.attackCd; this.barricadeDmg = t.barricadeDmg; this.cooldown = r;
    this.alive = true; this.removed = false;
    this.state = opts.rising ? 'rising' : 'active'; this.riseT = opts.rising ? 1.7 : 0;
    this.aggro = !!opts.aggro; this.prey = null; this.scanT = r * 0.3;
    this.wanderYaw = this.yaw; this.wanderT = r * 3;
    // Appearance: converted humans keep their uniform and nationality.
    const src = opts.from;
    this.country = src ? src.country : opts.country || 'norway';
    this.outfit = src ? src.outfit : opts.outfit || 'civilian';
    this.variant = src ? src.variant : opts.variant ?? ((this.id * 104729) % 1000);
    this.formerName = src ? src.name : null; this.formerTeam = src ? src.team : null;
    this.fromId = src ? src.id : null;
    this.anim = { attack: 0, hit: 0 };
    this.tag = opts.tag || null;
  }
}

export class Barricade {
  constructor(propId, x, z, rot, opts = {}) {
    const def = PROPS[propId];
    if (!def) throw new Error('Unknown prop ' + propId);
    this.id = nextId(); this.kind = 'barricade'; this.def = def; this.propId = propId;
    this.x = x; this.z = z; this.yaw = rot; this.w = def.w; this.d = def.d;
    this.hp = this.maxHp = def.hp; this.movable = !!def.movable;
    this.cells = []; this.stamped = false; this.carrier = null; this.reserved = null;
    this.alive = true; this.removed = false; this.placedByPlayer = false;
    this.anim = { hit: 0 }; this.variant = opts.variant ?? ((this.id * 31) % 100);
    this.tag = opts.tag || null;
  }
}

export class Structure {
  constructor(name, x, z, hp, opts = {}) {
    this.id = nextId(); this.kind = 'structure'; this.name = name;
    this.x = x; this.z = z; this.hp = this.maxHp = hp; this.alive = true;
    this.radius = opts.radius ?? 1.4; this.anim = { hit: 0 };
  }
}
