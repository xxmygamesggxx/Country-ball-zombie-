// Headless simulation tests: navigation, combat, infection/reanimation, barricades and full mission playthroughs.
import { World } from '../src/sim/World.js';
import { FirstResponse, createMap } from '../src/campaigns/norway/c01_first_response.js';
import { scriptedPlayer } from './scripted-player.mjs';

let failures = 0, passes = 0;
function check(name, cond, extra = '') {
  if (cond) { passes++; console.log('  ✔', name, extra); }
  else { failures++; console.log('  ✘', name, extra); }
}
const DT = 1 / 30;
function run(world, mission, seconds, each) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    world.update(DT);
    mission && mission.update(DT);
    each && each(i * DT);
    if (mission && mission.status !== 'running') break;
  }
}
function finite(world) {
  return [...world.humans, ...world.zombies].every((e) => Number.isFinite(e.x) && Number.isFinite(e.z));
}

console.log('— Navigation');
{
  const world = new World({ map: createMap(), seed: 3 });
  const t0 = performance.now();
  const p = world.pathfinder.find(0, 0, 70, 70);
  const p2 = world.pathfinder.find(-70, -70, 31.5, -14);
  const t1 = performance.now();
  check('A* finds path across the district', !!p && p.length > 0, `(${p?.length} waypoints)`);
  check('A* reaches alley civilian spot', !!p2);
  check('A* is fast', t1 - t0 < 60, `${(t1 - t0).toFixed(1)}ms for 2 paths`);
  check('Smoothed path does not cross buildings', p.every((q, i) => i === 0 || world.grid.los(p[i - 1].x, p[i - 1].z, q.x, q.z)));
  world.spawnHuman('police_officer', 0, 0);
  world.field.compute([{ x: 0, z: 0 }]);
  const f0 = performance.now();
  world.field.compute([{ x: 0, z: 0 }]);
  check('Flow field computes quickly', performance.now() - f0 < 40, `${(performance.now() - f0).toFixed(1)}ms`);
  check('Flow field reaches map corner', Number.isFinite(world.field.valueAt(52, 70)));
}

console.log('— Infection & reanimation');
{
  const world = new World({ map: createMap(), seed: 5 });
  const cop = world.spawnHuman('police_officer', 0, 0, { name: 'Ofc. Test' });
  cop.weapon = null; // unarmed, to guarantee death
  world.spawnZombie('walker', 3, 0, { aggro: true });
  world.spawnZombie('walker', -3, 0, { aggro: true });
  let died = false, reanimated = null;
  world.events.on('humanDied', () => (died = true));
  world.events.on('humanReanimated', (e) => (reanimated = { ...e, gap: Math.hypot(e.zombie.x - e.human.x, e.zombie.z - e.human.z) }));
  run(world, null, 40);
  check('Officer killed by zombies', died);
  check('Dead officer rises as a zombie', !!reanimated);
  check('Converted zombie keeps police uniform', reanimated && reanimated.zombie.outfit === 'police' && reanimated.zombie.formerName === 'Ofc. Test');
  check('Body stayed on the battlefield before turning', reanimated && reanimated.gap < 0.01);
}

console.log('— Combat');
{
  const world = new World({ map: createMap(), seed: 7 });
  for (let i = 0; i < 4; i++) world.spawnHuman('police_officer', i * 1.2, 0);
  for (let i = 0; i < 8; i++) world.spawnZombie('walker', -1 + i * 0.7, -14, { aggro: true });
  run(world, null, 20);
  check('Officers kill approaching zombies', world.stats.zombiesKilled >= 6, `${world.stats.zombiesKilled} killed`);
  check('Positions stay finite', finite(world));
}

console.log('— Barricades');
{
  const world = new World({ map: createMap(), seed: 9 });
  const cop = world.spawnHuman('police_officer', 0, 0); cop.weapon = null; cop.invulnerable = true;
  // seal a narrow test: wall the officer in with barricades at radius ~4
  for (let a = 0; a < 8; a++) { const ang = (a / 8) * Math.PI * 2; world.addBarricade('road_barrier', Math.sin(ang) * 4, Math.cos(ang) * 4, ang); }
  const z = world.spawnZombie('walker', 0, -12, { aggro: true });
  let hits = 0; world.events.on('barricadeHit', () => hits++);
  run(world, null, 15);
  check('Zombie attacks barricade blocking its path', hits > 0, `${hits} hits`);
  check('Zombie did not pass the barricade while it stood', world.barricades.some((b) => !b.alive) || Math.hypot(z.x, z.z) > 3);
  // haul
  const w2 = new World({ map: createMap(), seed: 11 });
  const h = w2.spawnHuman('police_officer', 0, 0);
  const car = w2.addBarricade('car', 6, 2, 0);
  const ok = w2.canPlace('car', 0, -14, Math.PI / 2, car);
  w2.issue(h, { type: 'haul', prop: car, tx: 0, tz: -14, trot: Math.PI / 2 });
  run(w2, null, 25);
  check('Placement validity check accepts open street', ok);
  check('Officer hauls a car to a new position', Math.hypot(car.x - 0, car.z + 14) < 0.01 && car.stamped, `car at ${car.x.toFixed(1)},${car.z.toFixed(1)}`);
  const pc = w2.addBarricade('police_car', -3, 6, 0);
  w2.issue(h, { type: 'haul', prop: pc, tx: -8, tz: -20, trot: 0 });
  run(w2, null, 25);
  check('Officer drives a police car into position', Math.hypot(pc.x + 8, pc.z + 20) < 0.01 && !h.inVehicle);
  w2.resources.barrierKits = 1;
  w2.issue(h, { type: 'build', propId: 'road_barrier', tx: 0, tz: 14, trot: 0 });
  run(w2, null, 20);
  check('Officer builds a road barrier from a kit', w2.barricades.some((b) => b.propId === 'road_barrier' && Math.abs(b.z - 14) < 0.01) && w2.resources.barrierKits === 0);
}

const wins = { easy: 0, normal: 0, hard: 0 };
const RUNS = [['easy', 42], ['normal', 42], ['normal', 7], ['normal', 13], ['hard', 42]];
for (const [diff, seed] of RUNS) {
  console.log(`— Full mission playthrough (${diff}, seed ${seed})`);
  const world = new World({ map: createMap(), seed, difficulty: diff });
  const mission = new FirstResponse(world);
  mission.setup();
  const player = scriptedPlayer(world, mission);
  let maxZ = 0, worst = 0;
  const t0 = performance.now();
  const steps = Math.round(1200 / DT);
  for (let i = 0; i < steps && mission.status === 'running'; i++) {
    const a = performance.now();
    world.update(DT); mission.update(DT);
    worst = Math.max(worst, performance.now() - a);
    if (i % 15 === 0) player(i * DT);
    maxZ = Math.max(maxZ, world.zombies.length);
  }
  const ms = performance.now() - t0;
  const r = mission.result || {};
  console.log(`    result=${mission.status} (${r.reason}) t=${mission.time.toFixed(0)}s sealedAt? ${mission.obj('safezone').status} rescued=${r.rescued}/${r.civTotal} officersAlive=${r.officersAlive} kills=${r.zombiesKilled} converted=${r.converted} stars=${r.stars} maxZombies=${maxZ}`);
  console.log(`    sim cost: ${(ms / (mission.time / DT)).toFixed(2)} ms/tick avg, worst ${worst.toFixed(1)} ms`);
  check(`[${diff}] mission terminates`, mission.status !== 'running');
  check(`[${diff}] safe zone sealed by scripted player`, mission.obj('safezone').status === 'complete');
  check(`[${diff}] civilians rescued`, (r.rescued || 0) > 0, `${r.rescued}`);
  check(`[${diff}] positions finite`, finite(world));
  if (mission.status === 'victory') wins[diff]++;
  check(`[${diff}] sim tick stays cheap`, ms / (mission.time / DT) < 2);
}

check('[easy] competent defense wins', wins.easy === 1);
check('[normal] competent defense wins most seeds', wins.normal >= 2, `${wins.normal}/3`);

console.log('— Defeat path (no barricades, no defense)');
{
  const world = new World({ map: createMap(), seed: 4, difficulty: 'hard' });
  const mission = new FirstResponse(world);
  mission.setup();
  mission.beginDefense();
  // send all officers out of the plaza into the horde
  world.orderGroup(world.controllables(), 'move', 60, 60);
  run(world, mission, 900);
  check('Mission can be lost', mission.status === 'defeat', mission.result?.reason);
  check('Defeat reason reported', !!mission.result?.reason);
}

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
