// THE LAST REVIVAL — application shell: menus, settings, save data, the story flow
// (6 opening cutscenes → Campaign 1) and the main render loop.
import { Renderer } from './view/Renderer.js';
import { audio } from './audio/Audio.js';
import { CutscenePlayer } from './cutscenes/CutscenePlayer.js';
import { OPENING } from './cutscenes/Opening.js';
import { Session } from './game/Session.js';
import { World } from './sim/World.js';
import { CAMPAIGNS, getCampaign } from './campaigns/index.js';
import { flagDataURL } from './view/Textures.js';
import { OBJ } from './mission/Mission.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const params = new URLSearchParams(location.search);
const isTouch = matchMedia('(pointer: coarse)').matches;

const DEFAULT_SETTINGS = { difficulty: 'normal', quality: isTouch ? 'medium' : 'high', master: 0.8, music: 0.55, sfx: 0.9, subs: true, tts: false, edge: false, admin: false };
const store = {
  load(k, d) { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return { ...d }; } },
  save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

class App {
  constructor() {
    this.settings = store.load('tlr.settings', DEFAULT_SETTINGS);
    if (params.has('admin')) this.settings.admin = true;
    if (params.get('quality')) this.settings.quality = params.get('quality');
    if (params.get('difficulty')) this.settings.difficulty = params.get('difficulty');
    this.progress = store.load('tlr.progress', { stars: {}, storySeen: false });
    this.renderer = new Renderer($('#stage'), { quality: this.settings.quality });
    this.audio = audio;
    this.player = new CutscenePlayer(this);
    this.session = null; this.titleSession = null;
    this.mode = 'title';
    this.fps = 60; this._fpsAcc = 0; this._fpsN = 0;
    this.campaign = getCampaign(1);
    this.bindUI();
    this.applySettings();
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
    window.__game = this;
  }

  // ---------------------------------------------------------------- UI wiring
  bindUI() {
    const unlock = () => { this.audio.init(); this.applyVolumes(); };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    $$('img[data-flag]').forEach((i) => (i.src = flagDataURL(i.dataset.flag, 66, 48)));
    $('#btn-new').onclick = () => { this.click(); this.startStory(); };
    $('#btn-continue').onclick = () => { this.click(); this.startMission(); };
    $('#btn-campaigns').onclick = () => { this.click(); this.showCampaigns(); };
    $('#btn-settings').onclick = () => { this.click(); this.openScreen('settings', this.screen); };
    $('#btn-howto').onclick = () => { this.click(); this.openScreen('howto', this.screen); };
    $$('.screen .back').forEach((b) => (b.onclick = () => { this.click(); this.back(); }));
    $('#btn-resume').onclick = () => { this.click(); this.closePause(); };
    $('#btn-restart').onclick = () => { this.click(); this.closeScreens(); this.startMission(); };
    $('#btn-pause-settings').onclick = () => { this.click(); this.openScreen('settings', 'pause'); };
    $('#btn-pause-howto').onclick = () => { this.click(); this.openScreen('howto', 'pause'); };
    $('#btn-quit').onclick = () => { this.click(); this.toTitle(); };
    $('#btn-db-retry').onclick = () => { this.click(); this.closeScreens(); this.startMission(); };
    $('#btn-db-map').onclick = () => { this.click(); this.toTitle(); this.showCampaigns(); };
    // settings controls
    const S = this.settings;
    const bind = (id, key, kind = 'value') => {
      const el = $(id); el[kind === 'check' ? 'checked' : 'value'] = S[key];
      el.addEventListener(kind === 'check' ? 'change' : 'input', () => {
        S[key] = kind === 'check' ? el.checked : kind === 'num' ? +el.value : el.value;
        this.applySettings(key); store.save('tlr.settings', S);
      });
    };
    bind('#set-difficulty', 'difficulty'); bind('#set-quality', 'quality');
    bind('#set-master', 'master', 'num'); bind('#set-music', 'music', 'num'); bind('#set-sfx', 'sfx', 'num');
    bind('#set-subs', 'subs', 'check'); bind('#set-tts', 'tts', 'check'); bind('#set-edge', 'edge', 'check'); bind('#set-admin', 'admin', 'check');
    // speed buttons & admin panel (session-independent delegation)
    document.addEventListener('click', (e) => {
      const sp = e.target.closest('.speed'); if (sp && this.session && this.mode === 'mission') this.session.setSpeed(+sp.dataset.speed);
      const ad = e.target.closest('[data-admin]'); if (ad && this.session && this.mode === 'mission') this.session.admin(ad.dataset.admin, ad);
    });
    window.addEventListener('keydown', (e) => {
      if (this.mode === 'mission' && (e.key === 'p' || e.key === 'P') && this.screen === 'pause') this.closePause();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'mission' && this.session && !this.session.paused) this.openPause(); });
    const orient = () => $('#rotate-hint').classList.toggle('show', isTouch && innerHeight > innerWidth);
    window.addEventListener('resize', orient); orient();
  }
  click() { this.audio.init(); this.audio.ui('click'); }
  applyVolumes() { const S = this.settings; this.audio.setVolume('master', S.master); this.audio.setVolume('music', S.music); this.audio.setVolume('sfx', S.sfx); }
  applySettings(key) {
    this.applyVolumes();
    if (key === 'admin' && this.session && this.mode === 'mission') $('#admin').classList.toggle('hidden', !this.settings.admin);
    if (key === 'tts' && !this.settings.tts) window.speechSynthesis?.cancel();
    if (key === 'quality') this.toast?.('Graphics quality applies to the next mission.');
  }

  // ---------------------------------------------------------------- screens
  openScreen(name, from = null) {
    $$('.screen').forEach((s) => s.classList.add('hidden'));
    $(`#screen-${name}`).classList.remove('hidden');
    this.prevScreen = from; this.screen = name;
  }
  back() {
    const to = this.prevScreen || (this.mode === 'mission' ? 'pause' : 'title');
    this.openScreen(to, to === 'pause' ? null : null);
  }
  closeScreens() { $$('.screen').forEach((s) => s.classList.add('hidden')); this.screen = null; }
  openPause() {
    if (this.mode !== 'mission' || !this.session) return;
    if (this.session.mission?.status !== 'running') return;
    this.session.paused = true;
    this.openScreen('pause');
  }
  closePause() { this.closeScreens(); if (this.session) this.session.paused = false; }

  showCampaigns() {
    const grid = $('#campaign-grid'); grid.innerHTML = '';
    let region = '';
    for (const c of CAMPAIGNS) {
      if (c.region !== region) { region = c.region; const h = document.createElement('div'); h.className = 'cg-region'; h.textContent = region.toUpperCase(); grid.appendChild(h); }
      const el = document.createElement('div');
      el.className = `cg ${c.status === 'available' ? 'available' : 'locked'}`;
      const stars = this.progress.stars[c.id] || 0;
      el.innerHTML = `<img src="${flagDataURL(c.country)}" alt=""><div><div class="n">#${c.number} · ${c.location}</div><div class="t">${c.title}</div>${c.status === 'available' ? `<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>` : '<div class="n">🔒 planned</div>'}</div>`;
      if (c.status === 'available') el.onclick = () => { this.click(); this.progress.storySeen ? this.startMission() : this.startStory(); };
      grid.appendChild(el);
    }
    this.openScreen('campaigns', 'title');
  }

  // ---------------------------------------------------------------- helpers used by sessions / cutscenes
  fade(on, dur = 0.8) {
    const f = $('#fade'); f.style.transitionDuration = `${dur}s`; f.classList.toggle('on', on);
    return new Promise((r) => setTimeout(r, dur * 1000));
  }
  speak(who, text, style) {
    if (!this.settings.tts || !window.speechSynthesis) return;
    const clean = text.replace(/\(.*?\)/g, '').trim(); if (!clean) return;
    const u = new SpeechSynthesisUtterance(clean);
    const voices = speechSynthesis.getVoices();
    const nb = voices.find((v) => /nb|no/i.test(v.lang)) && null; // English lines; keep default voice
    if (nb) u.voice = nb;
    u.rate = style === 'radio' ? 1.12 : 1.0; u.pitch = /Vik|Ingrid|Operations|Operator|Caller 2/.test(who || '') ? 1.25 : style === 'narr' ? 0.85 : 0.95;
    u.volume = Math.min(1, this.settings.master + 0.1);
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
  loading(on, text = 'Loading…') { $('#loading').classList.toggle('hidden', !on); $('#loading-text').textContent = text; }

  newSession() {
    this.disposeSession();
    this.session = new Session(this, { campaign: this.campaign, difficulty: this.settings.difficulty, seed: +(params.get('seed') || 7) });
    return this.session;
  }
  disposeSession() {
    if (this.session) { this.session.dispose(); this.session = null; }
    $('#hud').classList.add('hidden');
  }
  // Build the real mission world in a session (used by cutscene 6 and by direct mission start).
  prepareMission(s) {
    s.setWorld(new World({ map: s.map, seed: s.seed, difficulty: s.difficulty }));
    s.mission = null;
    s.createMission().setup();
    s.cinematic = false; s.running = true; s.speed = 1; s.paused = false;
    return s.mission;
  }
  // Move the RTS rig to wherever the cinematic camera is looking, then glide to the home view.
  handoffCamera(look) {
    const s = this.session; if (!s) return;
    const cam = this.renderer.camera, r = s.rig;
    if (look) {
      const dx = cam.position.x - look.x, dz = cam.position.z - look.z, dy = cam.position.y;
      const dist = Math.hypot(dx, dy, dz);
      Object.assign(r.cur, { x: look.x, z: look.z, dist, pitch: Math.asin(Math.min(1, dy / dist)), yaw: Math.atan2(dx, dz) });
      Object.assign(r.goal, r.home);
    } else { r.reset(); r.snap(); }
    cam.fov = 50; cam.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- flow
  async startStory() {
    this.closeScreens();
    this.stopTitle();
    this.mode = 'cutscene';
    this.audio.music('silence');
    await this.fade(true, 0.6);
    this.loading(true, 'Loading story…');
    await new Promise((r) => setTimeout(r, 30));
    const ctx = { app: this, audio: this.audio, session: null };
    let result = 'done';
    for (let i = 0; i < OPENING.length; i++) {
      const cs = OPENING[i];
      if (i === 4) { this.loading(true, 'Loading Oslo…'); await new Promise((r) => setTimeout(r, 30)); ctx.session = this.newSession(); }
      this.loading(false);
      this.mode = 'cutscene';
      result = await this.player.play(cs, ctx);
      if (result === 'skipAll') break;
      if (i < OPENING.length - 1) await this.fade(true, result === 'done' ? 0.4 : 0.3);
      this.audio.stopAll();
    }
    this.player.hide();
    this.progress.storySeen = true; store.save('tlr.progress', this.progress);
    if (result === 'skipAll' || !this.session || !this.session.mission) {
      await this.fade(true, 0.3);
      return this.startMission();
    }
    // cutscene 6 finished — continue seamlessly in the same world
    this.beginGameplay();
  }

  async startMission() {
    this.closeScreens();
    this.stopTitle();
    this.mode = 'loading';
    await this.fade(true, 0.4);
    this.loading(true, 'Deploying Patrol 21…');
    await new Promise((r) => setTimeout(r, 30));
    const s = this.newSession();
    this.prepareMission(s);
    s.rig.reset(); s.rig.snap();
    this.loading(false);
    this.beginGameplay();
  }

  beginGameplay() {
    const s = this.session;
    this.mode = 'mission';
    s.cinematic = false;
    this.renderer.camera.fov = 50; this.renderer.camera.updateProjectionMatrix();
    s.startGameplay();
    s.audio.siren(false);
    this.fade(false, 0.9);
  }

  showDebrief(session, result) {
    if (session !== this.session) return;
    session.paused = true;
    this.mode = 'debrief';
    const win = result.status === 'victory';
    const c = this.campaign;
    if (win) { const prev = this.progress.stars[c.id] || 0; this.progress.stars[c.id] = Math.max(prev, result.stars); store.save('tlr.progress', this.progress); }
    $('#db-title').textContent = win ? 'DISTRICT SECURED' : 'MISSION FAILED';
    $('#db-title').style.color = win ? 'var(--green)' : 'var(--red)';
    $('#db-reason').textContent = result.reason || '';
    $('#db-stars').textContent = win ? '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars) : '';
    const st = result;
    const mm = Math.floor((st.time || 0) / 60), ss = Math.floor((st.time || 0) % 60);
    const rows = [
      ['Civilians rescued', `${st.rescued ?? 0} / ${st.civTotal ?? 0}`], ['Civilians lost', st.civiliansLost ?? 0],
      ['Officers surviving', `${st.officersAlive ?? 0} / ${st.officersTotal ?? 8}`], ['Infected neutralised', st.zombiesKilled ?? 0],
      ['Infected who rose again', st.converted ?? 0], ['Mission time', `${mm}:${String(ss).padStart(2, '0')}`], ['Score', st.score ?? 0], ['Difficulty', session.difficulty],
    ];
    $('#db-stats').innerHTML = rows.map(([k, v]) => `<div>${k}<span>${v}</span></div>`).join('');
    $('#db-obj').innerHTML = (session.mission.objectives || []).filter((o) => !o.hidden)
      .map((o) => `<li class="${o.status}">${o.status === 'complete' ? '✔' : o.status === 'failed' ? '✘' : '•'} ${o.primary === false ? '(optional) ' : ''}${o.text}</li>`).join('');
    this.openScreen('debrief');
  }

  async toTitle() {
    this.closeScreens();
    await this.fade(true, 0.4);
    this.disposeSession();
    this.player.hide();
    this.audio.stopAll();
    this.mode = 'title';
    this.openScreen('title');
    this.startTitle();
    this.fade(false, 0.8);
  }

  // ---------------------------------------------------------------- title background: live Oslo outbreak
  startTitle() {
    if (this.titleSession) return;
    const s = new Session(this, { campaign: this.campaign, difficulty: 'normal', seed: 3 });
    const w = s.world;
    w.diff = { ...w.diff, infectChance: 0 };
    for (let i = 0; i < 26; i++) { const p = w.grid.nearestFree(w.rng.float(-60, 60), w.rng.float(-5, 5), true); if (p) w.spawnZombie(i % 9 === 0 ? 'runner' : 'walker', p.x, p.z, {}); }
    for (let i = 0; i < 10; i++) { const p = w.grid.nearestFree(w.rng.float(-50, 50), w.rng.float(-4, 4)); if (p) w.spawnHuman('civilian', p.x, p.z, { state: 'pedestrian', route: [{ x: p.x + 30, z: p.z }, { x: p.x - 30, z: p.z }] }); }
    for (const [x, z] of [[-3, 8], [3, 8]]) w.spawnHuman('police_officer', x, z, { state: 'active' });
    for (const p of s.map.props) if (p.type !== 'sandbags') w.addBarricade(p.type, p.x, p.z, p.rot);
    s.cinematic = true;
    this.titleSession = s; this.titleT = 0;
    this.audio.music('ambient');
  }
  stopTitle() {
    if (!this.titleSession) return;
    this.titleSession.dispose(); this.titleSession = null;
  }

  // ---------------------------------------------------------------- loop
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    this._fpsAcc += dt; this._fpsN++;
    if (this._fpsAcc > 0.5) { this.fps = this._fpsN / this._fpsAcc; this._fpsAcc = 0; this._fpsN = 0; }
    try {
      if (this.player.active) { this.player.update(dt); this.player.render(); }
      else if (this.session && (this.mode === 'mission' || this.mode === 'debrief')) { this.session.update(dt); this.session.render(); }
      else if (this.titleSession) {
        const s = this.titleSession; this.titleT += dt;
        const a = this.titleT * 0.05, cam = this.renderer.camera;
        cam.position.set(Math.sin(a) * 46, 24 + Math.sin(this.titleT * 0.1) * 4, Math.cos(a) * 46);
        cam.lookAt(0, 0, 0); s.camTarget = { x: 0, z: 0 };
        s.update(dt); s.render();
        // keep the outbreak alive
        if (s.world.zombies.length < 20) { const p = s.world.grid.nearestFree((Math.random() - 0.5) * 120, (Math.random() - 0.5) * 8, true); if (p) s.world.spawnZombie('walker', p.x, p.z, {}); }
      } else if (this.session) this.session.render();
    } catch (err) {
      console.error(err);
      if (!this._errShown) { this._errShown = true; setTimeout(() => (this._errShown = false), 3000); }
    }
  }

  boot() {
    $('#loading').classList.add('hidden');
    if (params.has('mission') || params.has('skip')) return this.startMission();
    if (params.has('story')) return this.startStory();
    this.openScreen('title');
    this.startTitle();
    this.fade(false, 1.2);
  }
}

const app = new App();
app.boot();
