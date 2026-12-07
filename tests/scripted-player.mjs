import { PROPS } from '../src/data/props.js';

// Scripted commander: seals entrances, rescues civilians, defends.
export function scriptedPlayer(world, mission, { sealEntrances = true, rescue = true, defend = true } = {}) {
  const m = world.map;
  const plans = [];
  // 3 blocking items per entrance
  const spots = {
    N: [[-3.6, -17.2], [0, -17.2], [3.6, -17.2]], S: [[-3.6, 17.2], [0, 17.2], [3.6, 17.2]],
    E: [[17.2, -3.6], [17.2, 0], [17.2, 3.6]], W: [[-17.2, -3.6], [-17.2, 0], [-17.2, 3.6]],
  };
  const avail = world.barricades.filter((b) => b.movable && b.propId !== 'bus');
  const used = new Set();
  for (const e of m.entrances) {
    for (const [x, z] of spots[e.id]) {
      // choose nearest prop
      let best = null, bd = Infinity;
      for (const b of avail) { if (used.has(b)) continue; const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; best = b; } }
      if (best) { used.add(best); plans.push({ prop: best, x, z, ent: e }); }
      else plans.push({ build: true, x, z, ent: e });
    }
  }
  const rotFor = (p, ent) => {
    const def = p.prop ? p.prop.def : PROPS.road_barrier;
    const spanX = ent.axis === 'x';
    const longAlongZ = def.d > def.w;
    return spanX === longAlongZ ? Math.PI / 2 : 0;
  };
  let state = 'seal';
  const posts = [[0, -12.5], [0, 12.5], [12.5, 0], [-12.5, 0], [-2.5, -12.5], [2.5, 12.5], [12.5, 2.5], [-12.5, 2.5]];
  const post = (list) => list.forEach((h, i) => world.issue(h, { type: 'defend', x: posts[i % posts.length][0], z: posts[i % posts.length][1] }));
  const civSweep = [...m.civilianSpots];
  return (t) => {
    const cops = world.controllables().filter((h) => h.typeId.startsWith('police'));
    if (state === 'seal' && sealEntrances) {
      for (const h of cops) {
        if (h.order.type !== 'idle' && h.order.type !== 'defend') continue;
        const p = plans.find((q) => !q.taken);
        if (!p) break;
        p.taken = true;
        const rot = rotFor(p, p.ent);
        if (p.prop) world.issue(h, { type: 'haul', prop: p.prop, tx: p.x, tz: p.z, trot: rot });
        else world.issue(h, { type: 'build', propId: 'road_barrier', tx: p.x, tz: p.z, trot: rot });
      }
      if (plans.every((p) => p.taken) && cops.every((h) => h.order.type === 'idle' || h.order.type === 'defend')) {
        state = rescue ? 'rescue' : 'defend';
        post(cops.slice(rescue ? 2 : 0));
      }
    }
    if (state === 'rescue') {
      const team = cops.slice(0, 2);
      if (!team.length) { state = 'defend'; return; }
      if (team.every((h) => h.order.type === 'idle')) {
        const next = civSweep.shift();
        if (next) world.orderGroup(team, 'move', next.x, next.z);
        else { world.orderGroup(team, 'move', 0, 0); state = 'defend'; }
      }
      if (mission.phase === 'defense' && !mission._recalled) { mission._recalled = true; world.orderGroup(team, 'move', 0, 0); state = 'defend'; }
    }
    if (state === 'defend' && defend && !mission._posted) {
      if (cops.every((h) => h.order.type === 'idle' || h.order.type === 'defend')) { mission._posted = true; post(cops); }
    }
    if (mission.phase === 'prep' && mission.sealedCount === 4 && mission._posted && t > 240) mission.beginDefense();
  };
}

