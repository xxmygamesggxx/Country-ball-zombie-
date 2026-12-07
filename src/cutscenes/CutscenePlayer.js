// Plays scripted cinematic sequences: camera shots with easing, subtitles / radio lines, timed
// actions, chapter cards, letterbox bars, fades and skipping.
import * as THREE from 'three';
import { easeInOut, smoothstep } from '../core/math.js';

const $ = (s) => document.querySelector(s);
const EASE = { linear: (t) => t, inOut: easeInOut, smooth: smoothstep, out: (t) => 1 - (1 - t) * (1 - t), in: (t) => t * t };

export class CutscenePlayer {
  constructor(app) {
    this.app = app;
    this.active = null;
    this.look = new THREE.Vector3();
    $('#btn-skip').addEventListener('click', () => this.skip());
    $('#btn-skipall').addEventListener('click', () => this.skip(true));
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.key === 'Escape') this.skip(true);
      else if (e.key === ' ' || e.key === 'Enter') this.skip();
    });
  }

  play(script, ctx) {
    return new Promise((resolve) => {
      ctx.player = this;
      const stage = script.build(ctx);
      const events = [...(script.events || [])].sort((a, b) => a[0] - b[0]);
      const lines = [...(script.lines || [])].sort((a, b) => a.t - b.t);
      this.active = { script, ctx, stage, t: 0, events, lines, resolve, shots: script.shots || [], lineIdx: 0, evIdx: 0, curLine: null };
      $('#cine').classList.remove('hidden');
      $('#subtitle').innerHTML = '';
      const cam = this.app.renderer.camera;
      cam.fov = 45; cam.updateProjectionMatrix();
      this.app.fade(false, 1.2);
      if (script.chapter) this.chapter(script);
      if (script.music !== undefined) this.app.audio.music(script.music);
      this.applyCamera(0);
    });
  }

  chapter(script) {
    const c = $('#chapter');
    c.querySelector('.ch-num').textContent = script.chapter;
    c.querySelector('.ch-title').textContent = script.title;
    c.querySelector('.ch-loc').textContent = '';
    setTimeout(() => c.classList.add('show'), 400);
    // typewriter location line
    const loc = script.location || '';
    let i = 0;
    const tick = () => { if (!this.active || this.active.script !== script) return; c.querySelector('.ch-loc').textContent = loc.slice(0, ++i); if (i < loc.length) setTimeout(tick, 38); };
    setTimeout(tick, 1100);
    setTimeout(() => c.classList.remove('show'), (script.chapterDur || 5) * 1000);
  }

  line(l) {
    const s = $('#subtitle');
    if (!this.app.settings.subs) { s.innerHTML = ''; return; }
    const cls = l.style === 'radio' ? 'radio' : l.style === 'narr' ? 'narr' : '';
    s.innerHTML = `<span class="${cls}">${l.who ? `<span class="who">${l.who}${l.style === 'radio' ? ' [radio]' : ''}:</span>` : ''}${l.text}</span>`;
    if (l.style === 'radio') this.app.audio.radio();
    this.app.speak(l.who, l.text, l.style);
  }

  applyCamera(t) {
    const A = this.active, cam = this.app.renderer.camera;
    let shot = null;
    for (const s of A.shots) if (s.t <= t) shot = s;
    if (!shot) return;
    const k = EASE[shot.ease || 'inOut'](Math.min(1, Math.max(0, (t - shot.t) / (shot.dur || 1))));
    const val = (v) => (typeof v === 'function' ? v(A.stage, t) : v);
    const f = shot.from, to = shot.to || shot.from;
    const fp = val(f.p), tp = val(to.p), fl = val(f.l), tl = val(to.l);
    cam.position.set(fp[0] + (tp[0] - fp[0]) * k, fp[1] + (tp[1] - fp[1]) * k, fp[2] + (tp[2] - fp[2]) * k);
    this.look.set(fl[0] + (tl[0] - fl[0]) * k, fl[1] + (tl[1] - fl[1]) * k, fl[2] + (tl[2] - fl[2]) * k);
    if (shot.shake) { cam.position.x += (Math.random() - 0.5) * shot.shake; cam.position.y += (Math.random() - 0.5) * shot.shake; }
    if (A.shake > 0) { cam.position.x += (Math.random() - 0.5) * A.shake; cam.position.y += (Math.random() - 0.5) * A.shake; }
    cam.lookAt(this.look);
    const fov = shot.fov ? (Array.isArray(shot.fov) ? shot.fov[0] + (shot.fov[1] - shot.fov[0]) * k : shot.fov) : 45;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (A.stage.session) A.stage.session.camTarget = { x: this.look.x, z: this.look.z };
  }

  update(dt) {
    const A = this.active; if (!A) return;
    A.t += dt;
    if (A.shake > 0) A.shake = Math.max(0, A.shake - dt * 1.5);
    while (A.evIdx < A.events.length && A.events[A.evIdx][0] <= A.t) { const fn = A.events[A.evIdx++][1]; fn(A.stage, A.ctx, this); }
    while (A.lineIdx < A.lines.length && A.lines[A.lineIdx].t <= A.t) { const l = A.lines[A.lineIdx++]; this.line(l); A.curLine = l; }
    if (A.curLine && A.t > A.curLine.t + (A.curLine.dur || 4)) { $('#subtitle').innerHTML = ''; A.curLine = null; }
    A.stage.update?.(dt, A.t, this);
    this.applyCamera(A.t);
    if (A.t >= A.script.duration - 1.1 && !A.fadingOut && !A.script.noFadeOut) { A.fadingOut = true; this.app.fade(true, 1); }
    if (A.t >= A.script.duration) this.finish('done');
  }
  render() { const A = this.active; if (A) this.app.renderer.render(A.stage.scene); }
  shake(a) { if (this.active) this.active.shake = a; }

  skip(all = false) {
    if (!this.active) return;
    this.app.audio.ui('click');
    this.finish(all ? 'skipAll' : 'skipped');
  }
  finish(result) {
    const A = this.active; if (!A) return;
    this.active = null;
    $('#subtitle').innerHTML = '';
    $('#chapter').classList.remove('show');
    window.speechSynthesis?.cancel();
    A.stage.end?.(result);
    A.resolve(result);
  }
  hide() { $('#cine').classList.add('hidden'); }
}
