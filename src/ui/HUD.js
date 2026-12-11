// DOM heads-up display: objectives, mission status, radio chatter, selection cards, command bar.
import { flagDataURL } from '../view/Textures.js';
import { formatTime } from '../core/math.js';
import { countryName } from '../data/countries.js';
import { unitLabel } from '../data/units.js';

const $ = (s) => document.querySelector(s);
const ORDER_LABEL = { enter: 'Boarding', bombard: 'Fire mission', idle: 'Idle', move: 'Moving', attackMove: 'Attack-move', attack: 'Attacking', hold: 'Holding', defend: 'Defending', guard: 'Guarding', follow: 'Following', retreat: 'Retreating', haul: 'Barricading', build: 'Building', repair: 'Repairing' };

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
    const c = session.campaign;
    $('#mission-flag').src = flagDataURL(c.country || 'norway', 28, 20);
    $('#mission-name').textContent = `CAMPAIGN ${c.number || 1} — ${(c.title || 'First Response').toUpperCase()}`;
    this.buildFactions();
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
  destroy() { this._h.forEach((f) => f()); this.radio.innerHTML = ''; this.objList.innerHTML = ''; $('#factions').innerHTML = ''; $('#horde').classList.add('hidden'); }
  // One button per nation in the mission: infantry / vehicles of that country. Hidden for single-
  // nation police missions (Campaign 1).
  buildFactions() {
    const box = $('#factions'); box.innerHTML = '';
    const w = this.s.world;
    const countries = [...new Set(w.humans.filter((h) => h.controllable).map((h) => h.country))];
    this.factions = countries;
    if (this.s.campaign.legacy || !countries.length) return;
    for (const c of countries) {
      const b = document.createElement('div'); b.className = 'fac';
      const hasVeh = w.humans.some((h) => h.controllable && h.isVehicle && h.country === c);
      b.innerHTML = `<img src="${flagDataURL(c, 44, 30)}" alt=""><span class="inf" title="Select ${countryName(c)} infantry">${countryName(c)} <small data-n="${c}"></small></span>${hasVeh ? `<span class="veh" title="Select ${countryName(c)} vehicles">🚚</span>` : ''}`;
      b.querySelector('.inf').addEventListener('click', (e) => { e.stopPropagation(); this.s.selectFaction(c, e.shiftKey ? null : 'infantry'); });
      b.querySelector('.veh')?.addEventListener('click', (e) => { e.stopPropagation(); this.s.selectFaction(c, 'vehicles'); });
      box.appendChild(b);
    }
  }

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
    this.facT = (this.facT || 0) - dt;
    if (this.facT <= 0 && this.factions) {
      this.facT = 0.5;
      for (const c of this.factions) { const el = document.querySelector(`#factions small[data-n="${c}"]`); if (el) el.textContent = m.personnel ? m.personnel(c) : ''; }
      const anyVeh = s.world.humans.some((h) => h.controllable && h.isVehicle && h.seats > 0 && h.alive);
      document.querySelectorAll('.cmd.veh-only').forEach((b) => b.classList.toggle('hidden', !anyVeh));
    }
    const hp = $('#horde');
    if (m.horde) {
      hp.classList.remove('hidden');
      const h = m.horde, total = h.total || 100000, left = Math.max(0, Math.round(total - h.defeated));
      const fill = $('#horde-fill'); fill.style.width = `${(left / total) * 100}%`;
      $('#horde-wave').textContent = h.done ? 'DEFEATED' : `WAVE ${Math.min(h.plan.length, h.wave + 1)} / ${h.plan.length}${h.state === 'pause' ? ` · next in ${Math.ceil(Math.max(0, h.t))}s` : ''}`;
      $('#horde-text').textContent = `${left.toLocaleString('en')} of ${total.toLocaleString('en')} remaining · ${Math.round(h.atSea || 0).toLocaleString('en')} destroyed at sea · ${Math.round(h.onBeach || 0).toLocaleString('en')} on the beaches · ${s.world.zombies.length} ashore`;
    } else hp.classList.add('hidden');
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
    const key = sel.map((u) => `${u.id}:${Math.ceil(u.hp / 5)}:${u.infected ? Math.ceil(u.infectT) : ''}:${u.order.type}:${u.reloadT > 0}:${ammoText(u)}:${u.passengers?.length ?? ''}:${Math.ceil((u.fuel || 0) / 30)}`).join('|');
    if (key === this.cardsKey) return;
    this.cardsKey = key;
    if (sel.length === 1) {
      const u = sel[0];
      const extra = u.isVehicle
        ? `<br><small>${u.seats ? `Troops ${u.passengers.length}/${u.seats} · ` : ''}${Number.isFinite(u.maxFuel) ? `Fuel ${Math.round((u.fuel / u.maxFuel) * 100)}% · ` : ''}Armour ${Math.round((u.type.armor || 0) * 100)}%</small>`
        : '';
      box.innerHTML = `<div class="card single ${u.infected ? 'infected' : ''}"><img src="${this.portrait(u)}"><div><b>${u.isVehicle ? unitLabel(u) : u.name}</b> <small>${countryName(u.country)}</small><br>${u.type.label}${u.ws?.length ? ' · ' + ammoText(u) : ''}${extra}<br><span class="ord">${ORDER_LABEL[u.order.type] || u.order.type}${u.reloadT > 0 ? ' · reloading' : ''}${u.infected ? ` · <span style="color:#9dff3b">INFECTED ${formatTime(u.infectT)}</span>` : ''}</span><div class="hp"><i style="width:${(u.hp / u.maxHp) * 100}%"></i></div><small>Kills: ${u.kills || 0}</small></div></div>`;
    } else {
      const groups = groupSel(sel);
      if (sel.length > 16) {
        box.innerHTML = groups.map((g) => `<div class="card grp" data-type="${g.key}"><img src="${this.portrait(g.units[0])}"><b>${g.units.length}×</b> ${g.units[0].type.short || g.units[0].type.label}<div class="hp"><i style="width:${g.hp * 100}%;background:${g.hp < 0.35 ? '#ff5a52' : '#5cff8f'}"></i></div></div>`).join('');
        box.querySelectorAll('.card.grp').forEach((c) => c.addEventListener('click', (e) => {
          const g = groups.find((x) => x.key === c.dataset.type); if (!g) return;
          if (e.shiftKey) g.units.forEach((u) => this.s.selection.delete(u)); else this.s.setSelection(g.units);
        }));
        return;
      }
      box.innerHTML = sel.slice(0, 16).map((u) => `<div class="card ${u.infected ? 'infected' : ''}" data-id="${u.id}"><img src="${this.portrait(u)}">${u.isVehicle ? (u.type.short || 'VEH') : u.name.replace(/^(Ofc|Sgt|Pvt|Cpl|Lt|Capt|Maj)\. /, '')}<div class="hp"><i style="width:${(u.hp / u.maxHp) * 100}%;background:${u.hp / u.maxHp < 0.35 ? '#ff5a52' : '#5cff8f'}"></i></div><div class="ord">${ORDER_LABEL[u.order.type] || ''}</div></div>`).join('');
      box.querySelectorAll('.card').forEach((c) => c.addEventListener('click', (e) => {
        const u = sel.find((x) => x.id === +c.dataset.id);
        if (!u) return;
        if (e.shiftKey) this.s.selection.delete(u); else { this.s.setSelection([u]); this.s.rig.focus(u.x, u.z); }
      }));
    }
  }
}

function ammoText(u) {
  if (!u.ws || !u.ws.length) return '';
  const p = u.ws[0];
  if (u.outOfAmmo) return 'NO AMMO';
  if (p.reloadT > 0) return 'reloading';
  return `${p.ammo}/${Number.isFinite(p.reserve) ? p.reserve : '∞'}`;
}
function groupSel(sel) {
  const m = new Map();
  for (const u of sel) { const k = `${u.country}:${u.typeId}`; if (!m.has(k)) m.set(k, []); m.get(k).push(u); }
  return [...m.entries()].map(([key, units]) => ({ key, units, hp: units.reduce((a, u) => a + u.hp / u.maxHp, 0) / units.length }));
}
