// DOM heads-up display: objectives, mission status, radio chatter, selection cards, command bar.
import { flagDataURL } from '../view/Textures.js';
import { formatTime } from '../core/math.js';

const $ = (s) => document.querySelector(s);
const ORDER_LABEL = { idle: 'Idle', move: 'Moving', attackMove: 'Attack-move', attack: 'Attacking', hold: 'Holding', defend: 'Defending', guard: 'Guarding', follow: 'Following', retreat: 'Retreating', haul: 'Barricading', build: 'Building', repair: 'Repairing' };

export class HUD {
  constructor(session) {
    this.s = session;
    this.el = $('#hud');
    this.objList = $('#obj-list');
    this.radio = $('#radio');
    this.msgs = [];
    this.cardsKey = '';
    this.alertT = 0; this.hintT = 0;
    this.portraits = new Map();
    $('#mission-flag').src = flagDataURL('norway', 28, 20);
    this.bindButtons();
  }
  show(v) { this.el.classList.toggle('hidden', !v); }
  bindButtons() {
    const s = this.s;
    this._h = [];
    const on = (el, ev, fn) => { el.addEventListener(ev, fn); this._h.push(() => el.removeEventListener(ev, fn)); };
    document.querySelectorAll('#commands .cmd').forEach((b) => on(b, 'click', (e) => { e.stopPropagation(); s.input.commandButton(b.dataset.cmd); }));
    document.querySelectorAll('.speed').forEach((b) => on(b, 'click', () => s.setSpeed(+b.dataset.speed)));
    on($('#btn-pause'), 'click', () => s.togglePause());
    on($('#btn-camreset'), 'click', () => s.rig.reset());
    on($('#btn-menu'), 'click', () => s.app.openPause());
    on($('#btn-objectives'), 'click', () => $('#objectives').classList.toggle('collapsed'));
    document.querySelectorAll('#admin button').forEach((b) => on(b, 'click', () => s.admin(b.dataset.admin, b)));
  }
  destroy() { this._h.forEach((f) => f()); this.radio.innerHTML = ''; this.objList.innerHTML = ''; }

  renderObjectives(m) {
    const html = m.objectives.filter((o) => !o.hidden).map((o) => `<li data-id="${o.id}" class="${o.status} ${o.primary ? '' : 'optional'}">${o.primary ? '' : '<span class="tag">OPTIONAL</span>'}${o.text}${o.progress ? `<span class="prog">${o.progress}</span>` : ''}</li>`).join('');
    if (html !== this._objHtml) { this.objList.innerHTML = html; this._objHtml = html; }
  }
  flashObjective(id) {
    const li = this.objList.querySelector(`li[data-id="${id}"]`);
    if (li) { li.classList.remove('flash'); void li.offsetWidth; li.classList.add('flash'); }
  }
  addRadio({ speaker, text, kind = 'radio', dur = 6 }) {
    const d = document.createElement('div');
    d.className = 'msg ' + kind;
    d.innerHTML = `<b>${speaker}:</b>${text}`;
    this.radio.appendChild(d);
    const item = { d, t: dur };
    this.msgs.push(item);
    while (this.msgs.length > 4) this.msgs.shift().d.remove();
  }
  alert(text, dur = 2.5) { const a = $('#alert'); a.textContent = text; a.classList.add('show'); this.alertT = dur; }
  hint(text, dur = 7) { const h = $('#hint'); h.textContent = text; h.classList.add('show'); this.hintT = dur; }

  update(dt) {
    const s = this.s, m = s.mission;
    for (const it of this.msgs) { it.t -= dt; if (it.t < 0.6) it.d.classList.add('fade'); }
    this.msgs = this.msgs.filter((it) => { if (it.t <= 0) { it.d.remove(); return false; } return true; });
    if (this.alertT > 0) { this.alertT -= dt; if (this.alertT <= 0) $('#alert').classList.remove('show'); }
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) $('#hint').classList.remove('show'); }
    if (!m) return;
    $('#mission-status').textContent = (s.paused ? '⏸ PAUSED · ' : '') + m.statusLine;
    $('#mission-reinf').textContent = m.reinforcementLine;
    $('#kits').textContent = s.world.resources.barrierKits;
    const ready = $('#btn-ready');
    ready.classList.toggle('hidden', m.phase !== 'prep');
    ready.classList.toggle('pulse', m.obj('prepare')?.status === 'complete');
    document.querySelectorAll('.speed').forEach((b) => b.classList.toggle('active', +b.dataset.speed === s.speed && !s.paused));
    $('#btn-pause').classList.toggle('active', s.paused);
    document.querySelector('[data-cmd="retreat"]').classList.toggle('pulse', !!m.breached);
    const mode = s.input.mode;
    document.querySelectorAll('#commands .cmd').forEach((b) => b.classList.toggle('active', b.dataset.cmd === mode || (mode === 'placeProp' && b.dataset.cmd === 'barricade') || (mode === 'pickProp' && b.dataset.cmd === 'barricade')));
    $('#mode-line').textContent = s.input.modeText();
    this.renderSelection();
    if (s.app.settings.admin) {
      const w = s.world;
      $('#admin-stats').textContent = `zombies ${w.zombies.length}\nhumans  ${w.humans.length}\ncorpses ${w.corpses.length}\nkills   ${w.stats.zombiesKilled}\nfps     ${s.app.fps.toFixed(0)}\nsim ms  ${s.simMs.toFixed(2)}`;
    }
  }

  portrait(u) {
    const key = u.country;
    if (!this.portraits.has(key)) this.portraits.set(key, flagDataURL(u.country === 'norway' ? 'norway' : u.country, 30, 30));
    return this.portraits.get(key);
  }
  renderSelection() {
    const sel = this.s.selectedUnits();
    const box = $('#sel-cards');
    $('#sel-empty').style.display = sel.length ? 'none' : '';
    const key = sel.map((u) => `${u.id}:${Math.ceil(u.hp / 5)}:${u.infected ? Math.ceil(u.infectT) : ''}:${u.order.type}:${u.reloadT > 0}`).join('|');
    if (key === this.cardsKey) return;
    this.cardsKey = key;
    if (sel.length === 1) {
      const u = sel[0];
      box.innerHTML = `<div class="card single ${u.infected ? 'infected' : ''}"><img src="${this.portrait(u)}"><div><b>${u.name}</b><br>${u.type.label} · ${u.weapon ? u.weapon.name : ''}<br><span class="ord">${ORDER_LABEL[u.order.type] || u.order.type}${u.reloadT > 0 ? ' · reloading' : ''}${u.infected ? ` · <span style="color:#9dff3b">INFECTED ${formatTime(u.infectT)}</span>` : ''}</span><div class="hp"><i style="width:${(u.hp / u.maxHp) * 100}%"></i></div><small>Kills: ${u.kills || 0}</small></div></div>`;
    } else {
      box.innerHTML = sel.slice(0, 16).map((u) => `<div class="card ${u.infected ? 'infected' : ''}" data-id="${u.id}"><img src="${this.portrait(u)}">${u.name.replace(/^(Ofc|Sgt|Pvt)\. /, '')}<div class="hp"><i style="width:${(u.hp / u.maxHp) * 100}%;background:${u.hp / u.maxHp < 0.35 ? '#ff5a52' : '#5cff8f'}"></i></div><div class="ord">${ORDER_LABEL[u.order.type] || ''}</div></div>`).join('');
      box.querySelectorAll('.card').forEach((c) => c.addEventListener('click', (e) => {
        const u = sel.find((x) => x.id === +c.dataset.id);
        if (!u) return;
        if (e.shiftKey) this.s.selection.delete(u); else { this.s.setSelection([u]); this.s.rig.focus(u.x, u.z); }
      }));
    }
  }
}
