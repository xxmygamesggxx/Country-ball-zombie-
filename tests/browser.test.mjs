// Browser smoke test (Playwright + Chromium). Loads the game, checks for page errors, plays the
// mission with real mouse/keyboard input, steps through every cutscene and saves screenshots.
// Usage: node tests/browser.test.mjs [outDir]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const OUT = process.argv[2] || 'test-shots';
mkdirSync(OUT, { recursive: true });
const server = await serve(8137);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`  ${ok ? '✔' : '✘'} ${name} ${info}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(query, opts = { viewport: { width: 1280, height: 720 } }) {
  const page = await browser.newPage(opts);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${query}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${query}] ${e.message}`));
  await page.goto(`http://localhost:8137/index.html?${query}`);
  return page;
}

try {
  console.log('— Title');
  let page = await open('quality=low');
  await page.waitForFunction(() => window.__game?.titleSession, null, { timeout: 30000 });
  await wait(1500);
  await page.screenshot({ path: `${OUT}/title.png` });
  check('Title screen with live background', await page.isVisible('#screen-title'));
  await page.click('#btn-campaigns');
  check('Campaign map lists 101 campaigns', (await page.$$('#campaign-grid .cg')).length === 101);
  check('9 chapters', (await page.$$('#campaign-grid .cg-region')).length === 9);
  const grid = await page.evaluate(() => [...document.querySelectorAll('#campaign-grid .cg')].slice(0, 19).map((e) => ({ n: +e.dataset.n, s: e.dataset.status, t: e.querySelector('.t').textContent })));
  check('Z-Day is #11, after Island Fortress', grid[9].t === 'Island Fortress' && grid[10].t === 'Z-Day' && grid[11].t === 'Canal Siege');
  check('Mission 1 available, 2–18 locked on a fresh save', grid[0].s === 'available' && grid.slice(1, 18).every((g) => g.s === 'locked') && grid[18].s === 'planned');
  await page.screenshot({ path: `${OUT}/campaigns.png` });
  await page.close();

  console.log('— Briefings');
  page = await open('quality=low&unlock=1');
  await page.waitForFunction(() => window.__game?.titleSession, null, { timeout: 30000 });
  await page.click('#btn-campaigns');
  check('?unlock=1 opens all 18 Scandinavia missions', (await page.$$('#campaign-grid .cg.available')).length === 18);
  await page.click('#campaign-grid .cg[data-n="11"]');
  check('Z-Day briefing', await page.isVisible('#screen-briefing') && (await page.textContent('#br-title')) === 'Z-DAY');
  const forces = await page.textContent('#br-forces');
  check('Z-Day forces: Denmark 300, Norway 200, Germany 250', /Denmark — 300/.test(forces) && /Norway — 200/.test(forces) && /Germany — 250/.test(forces), forces.slice(0, 120));
  await page.screenshot({ path: `${OUT}/briefing-zday.png` });
  await page.click('#screen-briefing .back');
  await page.click('#campaign-grid .cg[data-n="18"]');
  check('Iceland briefing says alone', /on its own/.test(await page.textContent('#br-forces')));
  await page.close();

  console.log('— Scandinavia missions 2–18');
  const EXPECT = { 2: { norway: 80 }, 3: { norway: 100 }, 4: { norway: 120, sweden: 40 }, 5: { norway: 150, sweden: 50 }, 6: { norway: 100, sweden: 30 }, 7: { sweden: 120, norway: 40, finland: 30 }, 8: { sweden: 150, norway: 50, finland: 40 }, 9: { sweden: 90, norway: 30, finland: 20 }, 10: { sweden: 130, norway: 40, finland: 30 }, 11: { denmark: 300, norway: 200, germany: 250 }, 12: { denmark: 120, germany: 80, norway: 30 }, 13: { denmark: 150, germany: 100, norway: 40 }, 14: { denmark: 100, germany: 70, norway: 30 }, 15: { finland: 140, sweden: 40, norway: 30 }, 16: { finland: 100, sweden: 30, norway: 25 }, 17: { finland: 80, sweden: 25, norway: 20 }, 18: { iceland: 60 } };
  for (let n = 2; n <= 18; n++) {
    page = await open(`mission=${n}&quality=low&nointro`);
    await page.waitForFunction(() => window.__game?.mode === 'mission', null, { timeout: 60000 });
    await wait(1200);
    const r = await page.evaluate(() => {
      const s = __game.session, m = s.mission, per = {};
      for (const c of new Set(s.world.humans.filter((h) => h.controllable).map((h) => h.country))) per[c] = m.personnel(c);
      return { per, title: document.querySelector('#mission-name').textContent, flag: s.campaign.country, fac: document.querySelectorAll('#factions .fac').length, objs: m.objectives.length };
    });
    const exp = EXPECT[n];
    const ok = Object.keys(exp).length === Object.keys(r.per).length && Object.entries(exp).every(([c, v]) => r.per[c] === v);
    check(`#${n} ${r.title.split('— ')[1]}: forces ${JSON.stringify(r.per)}`, ok && r.fac === Object.keys(exp).length && r.objs >= 6);
    if (n === 11 || n === 18 || n === 9) await page.screenshot({ path: `${OUT}/mission-${n}.png` });
    await page.close();
  }

  console.log('— Victory flow (outro → debrief → next mission)');
  page = await open('mission=2&quality=low');
  await page.waitForFunction(() => window.__game?.player.active, null, { timeout: 60000 });
  check('Mission intro cinematic plays', await page.evaluate(() => __game.player.active.script.id === 'intro-2'));
  await page.evaluate(() => __game.player.skip());
  await page.waitForFunction(() => window.__game?.mode === 'mission', null, { timeout: 60000 });
  await page.evaluate(() => __game.session.admin('win'));
  await page.waitForFunction(() => __game.player.active?.script.id === 'outro-2', null, { timeout: 15000 });
  check('Victory outro cinematic plays', true);
  await page.evaluate(() => __game.player.skip());
  await page.waitForSelector('#screen-debrief:not(.hidden)', { timeout: 10000 });
  check('Debrief offers the next mission', await page.isVisible('#btn-db-next') && /Personnel surviving/.test(await page.textContent('#db-stats')));
  await page.click('#btn-db-next');
  await page.waitForSelector('#screen-briefing:not(.hidden)', { timeout: 10000 });
  check('Next mission briefing is #3 Harbour Evacuation', (await page.textContent('#br-title')) === 'HARBOUR EVACUATION');
  await page.close();

  console.log('— Mission');
  page = await open('mission=1&quality=low&admin=1');
  await page.waitForFunction(() => window.__game?.mode === 'mission', null, { timeout: 30000 });
  await wait(1500);
  await page.screenshot({ path: `${OUT}/mission-start.png` });
  const st = await page.evaluate(() => { const s = __game.session; return { officers: s.world.controllables().length, objs: s.mission.objectives.length, hud: !document.querySelector('#hud').classList.contains('hidden') }; });
  check('Mission started with 8 officers', st.officers === 8);
  check('Objectives listed', st.objs >= 6);
  check('HUD visible', st.hud);
  const box = await page.evaluate(() => {
    const s = __game.session, cam = s.renderer.camera;
    const pts = s.world.controllables().map((u) => { const v = cam.position.clone().set(u.x, 0.6, u.z).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return [Math.min(...xs) - 30, Math.min(...ys) - 30, Math.max(...xs) + 30, Math.max(...ys) + 30];
  });
  await page.mouse.move(box[0], box[1]); await page.mouse.down();
  await page.mouse.move((box[0] + box[2]) / 2, (box[1] + box[3]) / 2, { steps: 4 }); await page.mouse.move(box[2], box[3], { steps: 4 });
  await page.mouse.up();
  const sel = await page.evaluate(() => __game.session.selection.size);
  check('Box selection selects officers', sel >= 6, `(${sel})`);
  const before = await page.evaluate(() => { const u = [...__game.session.selection][0]; return { x: u.x, z: u.z }; });
  await page.mouse.click(640, 520, { button: 'right' });
  await wait(2500);
  const moved = await page.evaluate((b) => { const u = [...__game.session.selection][0]; return { d: Math.hypot(u.x - b.x, u.z - b.z), order: u.order.type }; }, before);
  check('Right-click move order executes', moved.d > 1, `(${moved.d.toFixed(1)}m, ${moved.order})`);
  await page.keyboard.press('h');
  check('Hold hotkey', await page.evaluate(() => [...__game.session.selection].every((u) => u.order.type === 'hold')));
  const cam0 = await page.evaluate(() => ({ ...__game.session.rig.goal }));
  await page.keyboard.down('d'); await wait(400); await page.keyboard.up('d');
  await page.mouse.move(640, 360); await page.mouse.wheel(0, 400); await wait(300);
  const cam1 = await page.evaluate(() => ({ ...__game.session.rig.goal }));
  check('Camera pans with keyboard', Math.abs(cam1.x - cam0.x) + Math.abs(cam1.z - cam0.z) > 1);
  check('Camera zooms with wheel', cam1.dist > cam0.dist);
  await page.mouse.move(400, 300); await page.mouse.down({ button: 'right' }); await page.mouse.move(600, 300, { steps: 6 }); await page.mouse.up({ button: 'right' });
  await wait(200);
  const cam2 = await page.evaluate(() => ({ ...__game.session.rig.goal }));
  check('Camera rotates with right-drag', Math.abs(cam2.yaw - cam1.yaw) > 0.2);
  await page.click('#btn-camreset');
  await page.click('.speed[data-speed="3"]');
  check('3x speed', await page.evaluate(() => __game.session.speed === 3));
  await page.click('.speed[data-speed="1"]');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  check('Pause menu opens', await page.isVisible('#screen-pause'));
  await page.click('#btn-resume');
  check('Resume', await page.evaluate(() => !__game.session.paused));
  await page.evaluate(() => { const s = __game.session; s.admin('defense'); s.setSpeed(3); });
  await wait(8000);
  await page.screenshot({ path: `${OUT}/mission-combat.png` });
  const cs = await page.evaluate(() => { const s = __game.session; return { z: s.world.zombies.length, killed: s.world.stats.zombiesKilled, fps: Math.round(__game.fps), sim: +s.simMs.toFixed(2), phase: s.mission.phase }; });
  check('Defense phase running', cs.phase === 'defense', JSON.stringify(cs));
  await page.evaluate(() => __game.session.admin('win'));
  await page.waitForSelector('#screen-debrief:not(.hidden)', { timeout: 10000 });
  await page.screenshot({ path: `${OUT}/debrief.png` });
  check('Debrief shown after victory', true);
  await page.close();

  console.log('— Cutscenes');
  page = await open('story=1&quality=low');
  for (let i = 0; i < 6; i++) {
    await page.waitForFunction((n) => window.__game?.player.active?.script.id === `c${n}`, i + 1, { timeout: 60000 });
    const dur = await page.evaluate(() => __game.player.active.script.duration);
    for (const frac of [0.3, 0.65]) {
      await page.waitForFunction((f) => !__game.player.active || __game.player.active.t >= f, dur * frac, { timeout: 90000 }).catch(() => {});
      await page.screenshot({ path: `${OUT}/cutscene${i + 1}-${Math.round(frac * 100)}.png` });
    }
    check(`Cutscene ${i + 1} plays`, true);
    if (i < 5) await page.evaluate(() => __game.player.skip());
  }
  await page.waitForFunction(() => __game.mode === 'mission', null, { timeout: 90000 });
  await wait(1200);
  await page.screenshot({ path: `${OUT}/after-story.png` });
  const ps = await page.evaluate(() => { const s = __game.session; return { n: s.world.controllables().length, inVeh: s.world.controllables().filter((u) => u.inVehicle).length, cine: s.cinematic }; });
  check('Story transitions into the mission', ps.n === 8 && ps.inVeh === 0 && !ps.cine, JSON.stringify(ps));
  await page.close();

  console.log('— Mobile');
  page = await open('mission=1&quality=low', { ...devices['Pixel 7'] });
  await page.waitForFunction(() => window.__game?.mode === 'mission', null, { timeout: 30000 });
  await wait(1500);
  await page.screenshot({ path: `${OUT}/mobile.png` });
  check('Mobile command bar visible', await page.isVisible('#commands'));
  await page.close();
} catch (e) {
  fail++; console.log('  ✘ exception', e.message.split('\n')[0]);
}
check('No page errors', errors.length === 0, errors.slice(0, 8).join('\n    '));
await browser.close();
server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
