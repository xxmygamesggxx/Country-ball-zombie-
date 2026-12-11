// Player input: RTS mouse + keyboard controls and touch gestures, command modes and placement ghosts.
import { PROPS } from '../data/props.js';
import { dist } from '../core/math.js';

const MODE_TEXT = {
  attack: 'ATTACK — click an infected to attack it, or the ground to attack-move',
  guard: 'GUARD — click the area to guard',
  follow: 'FOLLOW — click the officer to follow',
  move: 'MOVE — click a destination',
  pickProp: 'BARRICADE — click a car, dumpster, barrier or police vehicle to move it',
  placeProp: 'PLACE — click where it goes (T / ↻ rotates, Esc cancels). Green = valid',
  build: 'BUILD BARRIER — click where to build (T / ↻ rotates; engineers build concrete)',
  repair: 'REPAIR — click a damaged barricade or vehicle',
};

export class Input {
  constructor(session) {
    this.s = session;
    this.dom = session.renderer.r.domElement;
    this.mode = null; this.prop = null;
    this.keys = new Set();
    this.pointers = new Map();
    this.ghostRot = 0; this.manualRot = false;
    this.boxMode = false;
    this.groups = {};
    this.mouse = { x: innerWidth / 2, y: innerHeight / 2, inside: false };
    this.selbox = document.getElementById('selbox');
    this.enabled = true;
    this.bind();
  }

  bind() {
    const d = this.dom;
    this.h = {
      down: (e) => this.onDown(e), move: (e) => this.onMove(e), up: (e) => this.onUp(e),
      wheel: (e) => this.onWheel(e), ctx: (e) => e.preventDefault(), dbl: (e) => this.onDbl(e),
      kd: (e) => this.onKey(e, true), ku: (e) => this.onKey(e, false), blur: () => this.keys.clear(),
      leave: () => { this.mouse.inside = false; },
    };
    d.addEventListener('pointerdown', this.h.down);
    window.addEventListener('pointermove', this.h.move);
    window.addEventListener('pointerup', this.h.up);
    window.addEventListener('pointercancel', this.h.up);
    d.addEventListener('wheel', this.h.wheel, { passive: false });
    d.addEventListener('contextmenu', this.h.ctx);
    d.addEventListener('dblclick', this.h.dbl);
    d.addEventListener('pointerleave', this.h.leave);
    window.addEventListener('keydown', this.h.kd);
    window.addEventListener('keyup', this.h.ku);
    window.addEventListener('blur', this.h.blur);
    const fab = document.getElementById('fab-box');
    this.h.fab = () => { this.boxMode = !this.boxMode; fab.classList.toggle('active', this.boxMode); };
    fab.addEventListener('click', this.h.fab);
    this.h.all = () => this.selectAll();
    document.getElementById('fab-all').addEventListener('click', this.h.all);
  }
  destroy() {
    const d = this.dom;
    d.removeEventListener('pointerdown', this.h.down); window.removeEventListener('pointermove', this.h.move);
    window.removeEventListener('pointerup', this.h.up); window.removeEventListener('pointercancel', this.h.up);
    d.removeEventListener('wheel', this.h.wheel); d.removeEventListener('contextmenu', this.h.ctx); d.removeEventListener('dblclick', this.h.dbl);
    d.removeEventListener('pointerleave', this.h.leave);
    window.removeEventListener('keydown', this.h.kd); window.removeEventListener('keyup', this.h.ku); window.removeEventListener('blur', this.h.blur);
    document.getElementById('fab-box').removeEventListener('click', this.h.fab);
    document.getElementById('fab-all').removeEventListener('click', this.h.all);
    this.s.view.hideGhost();
  }

  // ---------- picking ----------
  ndc(sx, sy) { return { x: (sx / innerWidth) * 2 - 1, y: -(sy / innerHeight) * 2 + 1 }; }
  ground(sx, sy) { const n = this.ndc(sx, sy); return this.s.rig.groundPoint(n.x, n.y); }
  pickEntity(sx, sy, list, radius = 26) {
    const ov = this.s.overlay, cam = this.s.renderer.camera;
    let best = null, bd = radius * radius;
    for (const e of list) {
      if (!e.alive || e.inVehicle) continue;
      const p = ov.project(e.x, e.air ? e.alt + 1 : e.isVehicle ? 1.2 : 0.55 * (e.scale || 1), e.z, cam);
      if (!p) continue;
      const d = (p.x - sx) ** 2 + (p.y - sy) ** 2;
      const rr = e.isVehicle ? 1 + e.radius * 0.6 : 1;
      if (d < bd * rr * rr) { bd = d / (rr * rr); best = e; }
    }
    return best;
  }
  pickUnit(sx, sy, r) { return this.pickEntity(sx, sy, this.s.world.humans.filter((h) => h.controllable), r); }
  pickZombie(sx, sy, r) { return this.pickEntity(sx, sy, this.s.world.zombies, r); }
  pickProp(gp) {
    if (!gp) return null;
    let best = null, bd = Infinity;
    for (const b of this.s.world.barricades) {
      if (b.carrier) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = gp.x - b.x, dz = gp.z - b.z;
      const u = dx * c - dz * s, v = dx * s + dz * c;
      if (Math.abs(u) <= b.w / 2 + 0.5 && Math.abs(v) <= b.d / 2 + 0.5) { const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = b; } }
    }
    return best;
  }

  // ---------- pointer ----------
  onDown(e) {
    if (!this.enabled) return;
    this.s.app.audio.init();
    this.dom.setPointerCapture?.(e.pointerId);
    const p = { id: e.pointerId, type: e.pointerType, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), button: e.button, moved: false, box: false };
    this.pointers.set(e.pointerId, p);
    if (e.pointerType === 'touch') {
      clearTimeout(this.lpTimer);
      if (this.pointers.size === 1) {
        if (this.boxMode) { p.box = true; }
        else this.lpTimer = setTimeout(() => { if (!p.moved && this.pointers.size === 1) { p.box = true; navigator.vibrate?.(15); this.showBox(p); } }, 420);
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        a.box = b.box = false; this.hideBox();
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        a.moved = b.moved = true;
      }
    }
  }
  onMove(e) {
    this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.inside = e.target === this.dom;
    const p = this.pointers.get(e.pointerId);
    if (!this.enabled) return;
    if (!p) { if (e.pointerType === 'mouse') this.updateHover(e.clientX, e.clientY); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    const tot = Math.hypot(p.x - p.x0, p.y - p.y0);
    if (tot > (p.type === 'touch' ? 10 : 5)) p.moved = true;
    const rig = this.s.rig;
    if (p.type === 'touch') {
      if (this.pointers.size >= 2 && this.pinch) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (this.pinch.d > 0) rig.zoom(this.pinch.d / Math.max(20, d));
        let da = ang - this.pinch.ang; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
        rig.rotate(-da);
        rig.panScreen(mx - this.pinch.mx, my - this.pinch.my, innerHeight);
        this.pinch = { d, ang, mx, my };
      } else if (p.box) this.showBox(p);
      else if (p.moved) { clearTimeout(this.lpTimer); rig.panScreen(dx, dy, innerHeight); }
      this.updatePlacement(p.x, p.y);
      return;
    }
    if (p.button === 2 && p.moved) { rig.rotate(-dx * 0.008, dy * 0.005); return; }
    if (p.button === 1) { rig.panScreen(dx, dy, innerHeight); return; }
    if (p.button === 0 && p.moved && !this.mode) { p.box = true; this.showBox(p); }
    this.updateHover(e.clientX, e.clientY);
  }
  onUp(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    clearTimeout(this.lpTimer);
    if (this.pointers.size < 2) this.pinch = null;
    if (!this.enabled) { this.hideBox(); return; }
    if (p.box) { this.boxSelect(p, e.shiftKey); this.hideBox(); return; }
    if (p.moved) return;
    if (p.type === 'touch') { if (performance.now() - p.t0 < 600) this.tap(p.x, p.y); return; }
    if (p.button === 0) this.leftClick(p.x, p.y, e.shiftKey);
    else if (p.button === 2) { if (this.mode) this.setMode(null); else this.contextCommand(p.x, p.y); }
  }
  onWheel(e) {
    e.preventDefault();
    if (!this.enabled) return;
    if ((this.mode === 'placeProp' || this.mode === 'build') && e.shiftKey) { this.rotateGhost(Math.sign(e.deltaY) * Math.PI / 12); return; }
    this.s.rig.zoom(Math.pow(1.0015, e.deltaY));
  }
  onDbl(e) {
    if (!this.enabled || this.mode) return;
    const u = this.pickUnit(e.clientX, e.clientY);
    if (!u) return;
    const cam = this.s.renderer.camera;
    const same = this.s.world.humans.filter((h) => h.controllable && !h.inVehicle && h.typeId === u.typeId && h.country === u.country && this.s.overlay.project(h.x, 0.5, h.z, cam)?.on);
    this.s.setSelection(same);
  }
  showBox(p) {
    const b = this.selbox;
    b.style.display = 'block';
    b.style.left = Math.min(p.x0, p.x) + 'px'; b.style.top = Math.min(p.y0, p.y) + 'px';
    b.style.width = Math.abs(p.x - p.x0) + 'px'; b.style.height = Math.abs(p.y - p.y0) + 'px';
  }
  hideBox() { this.selbox.style.display = 'none'; }
  boxSelect(p, add) {
    const x0 = Math.min(p.x0, p.x), x1 = Math.max(p.x0, p.x), y0 = Math.min(p.y0, p.y), y1 = Math.max(p.y0, p.y);
    const cam = this.s.renderer.camera, ov = this.s.overlay;
    const units = this.s.world.humans.filter((h) => {
      if (!h.controllable || !h.alive || h.inVehicle) return false;
      const q = ov.project(h.x, h.air ? h.alt : 0.5, h.z, cam);
      return q && q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
    });
    if (add) units.forEach((u) => this.s.selection.add(u)); else this.s.setSelection(units);
    if (units.length) this.s.app.audio.ui('select');
  }
  updateHover(sx, sy) {
    const v = this.s.view;
    v.hover = this.pickZombie(sx, sy, 22) || this.pickUnit(sx, sy, 22);
    this.updatePlacement(sx, sy);
  }

  // ---------- clicks ----------
  leftClick(sx, sy, shift) {
    if (this.mode) return this.modeClick(sx, sy, shift);
    const u = this.pickUnit(sx, sy);
    if (u) {
      if (shift) { if (this.s.selection.has(u)) this.s.selection.delete(u); else this.s.selection.add(u); }
      else this.s.setSelection([u]);
      this.s.app.audio.ui('select');
    } else if (!shift) this.s.setSelection([]);
  }
  tap(sx, sy) {
    if (this.mode) return this.modeClick(sx, sy, false);
    const r = 34;
    const u = this.pickUnit(sx, sy, r);
    if (u) { if (this.s.selection.has(u) && this.s.selection.size > 1) this.s.setSelection([u]); else this.s.setSelection([u]); this.s.app.audio.ui('select'); return; }
    if (this.s.selectedUnits().length) this.contextCommand(sx, sy, r);
  }
  contextCommand(sx, sy, r = 24) {
    const s = this.s;
    if (!s.selectedUnits().length) return;
    const z = this.pickZombie(sx, sy, r);
    if (z) return s.commandAttack(z);
    const f = this.pickUnit(sx, sy, r);
    const sel = s.selectedUnits();
    if (f && f.isVehicle && f.seats > 0 && !s.selection.has(f) && sel.some((u) => !u.isVehicle)) return s.commandEnter(f);
    if (f && f.isVehicle && f.hp < f.maxHp * 0.98 && !s.selection.has(f) && sel.some((u) => u.typeId === 'engineer' || u.type.repair)) return s.commandRepair(f);
    if (f && !s.selection.has(f)) return s.commandFollow(f);
    const gp = this.ground(sx, sy);
    if (!gp) return;
    if (sel.length && sel.every((u) => u.ws?.some((w) => w.w.indirect) && u.static !== true && u.type.deployFire)) {
      const near = sel.some((u) => Math.hypot(u.x - gp.x, u.z - gp.z) < 30);
      if (!near) { s.commandBombard(gp.x, gp.z); return; }
    }
    const b = this.pickProp(gp);
    if (b && b.hp < b.maxHp * 0.98 && (b.placedByPlayer || b.tag === 'fallback')) return s.commandRepair(b);
    if (b && b.movable && !b.carrier && !b.reserved) { this.prop = b; this.manualRot = false; this.ghostRot = b.yaw; return this.setMode('placeProp'); }
    s.commandMove(gp.x, gp.z);
  }
  modeClick(sx, sy, shift) {
    const s = this.s, gp = this.ground(sx, sy);
    const touch = [...this.pointers.values()].some((p) => p.type === 'touch');
    const r = touch ? 34 : 24;
    switch (this.mode) {
      case 'attack': {
        const z = this.pickZombie(sx, sy, r);
        if (z) s.commandAttack(z);
        else if (gp) { if (s.selectedUnits().some((u) => u.ws?.some((w) => w.w.indirect))) s.commandBombard(gp.x, gp.z); else s.commandMove(gp.x, gp.z, true); }
        break;
      }
      case 'guard': if (gp) s.commandGuard(gp.x, gp.z); break;
      case 'move': if (gp) s.commandMove(gp.x, gp.z); break;
      case 'follow': { const f = this.pickUnit(sx, sy, r); if (!f) return s.app.audio.ui('error'); s.commandFollow(f); break; }
      case 'repair': {
        const v = this.pickUnit(sx, sy, r);
        if (v && v.isVehicle && v.hp < v.maxHp) { s.commandRepair(v); break; }
        const b = this.pickProp(gp); if (!b || b.hp >= b.maxHp) return s.app.audio.ui('error'); s.commandRepair(b); break;
      }
      case 'pickProp': {
        const b = this.pickProp(gp);
        if (!b || !b.movable || b.carrier) { s.app.audio.ui('error'); s.hud.hint('Pick a movable object: a car, police vehicle, dumpster or road barrier.', 4); return; }
        this.prop = b; this.manualRot = false; this.ghostRot = b.yaw; this.setMode('placeProp'); return;
      }
      case 'placeProp': {
        if (!gp) return;
        const rot = this.placementRot(gp.x, gp.z, this.prop.def);
        if (!s.world.canPlace(this.prop.propId, gp.x, gp.z, rot, this.prop)) { s.app.audio.ui('error'); return; }
        s.commandHaul(this.prop, gp.x, gp.z, rot);
        break;
      }
      case 'build': {
        if (!gp) return;
        const bp = s.buildProp();
        const rot = this.placementRot(gp.x, gp.z, PROPS[bp]);
        if (s.world.resources.barrierKits <= 0) { s.app.audio.ui('error'); s.hud.hint('No barrier kits left.', 3); this.setMode(null); return; }
        if (!s.world.canPlace(bp, gp.x, gp.z, rot)) { s.app.audio.ui('error'); return; }
        s.commandBuild(gp.x, gp.z, rot);
        if (shift && s.world.resources.barrierKits > 0) return;
        break;
      }
    }
    if (!shift) this.setMode(null);
  }

  // ---------- modes ----------
  setMode(m) {
    this.mode = m;
    if (m !== 'placeProp') this.prop = m === 'pickProp' ? null : this.prop;
    if (m !== 'placeProp' && m !== 'build') this.s.view.hideGhost();
    this.showAllProps = m === 'pickProp';
    if (m) this.updatePlacement(this.mouse.x, this.mouse.y);
  }
  modeText() {
    if (this.mode) return MODE_TEXT[this.mode] + (this.mode === 'placeProp' && this.prop ? ` (${this.prop.def.label})` : '');
    return '';
  }
  commandButton(cmd) {
    const s = this.s;
    s.app.audio.init(); s.app.audio.ui('click');
    const need = () => { if (!s.selectedUnits().length) { s.hud.hint('Select units first (click, drag-box, or Tab for all).', 3); s.app.audio.ui('error'); return false; } return true; };
    switch (cmd) {
      case 'hold': case 'defend': case 'stop': case 'retreat': if (need()) s.commandSimple(cmd); break;
      case 'attack': case 'guard': case 'follow': case 'move': case 'repair': if (need()) this.setMode(this.mode === cmd ? null : cmd); break;
      case 'barricade': if (need()) this.setMode(this.mode === 'pickProp' || this.mode === 'placeProp' ? null : 'pickProp'); break;
      case 'build': if (need()) { if (s.world.resources.barrierKits <= 0) { s.hud.hint('No barrier kits left — use cars, dumpsters and vans instead.', 4); return; } this.manualRot = false; this.setMode(this.mode === 'build' ? null : 'build'); } break;
      case 'rotate': this.rotateGhost(Math.PI / 4); break;
      case 'load': if (need()) s.commandLoad(); break;
      case 'unload': if (need()) s.commandUnload(); break;
      case 'ready': s.beginDefense(); break;
    }
  }
  rotateGhost(a) { this.ghostRot += a; this.manualRot = true; this.updatePlacement(this.mouse.x, this.mouse.y); }
  // Auto-orient props to span a street entrance; otherwise use the manual rotation.
  placementRot(x, z, def) {
    if (this.manualRot) return this.ghostRot;
    const m = this.s.mission;
    if (m && m.entrances) {
      for (const e of m.entrances) {
        const along = e.axis === 'x' ? x : z, depth = e.axis === 'x' ? z - e.z : x - e.x;
        if (along > e.span[0] - 3 && along < e.span[1] + 3 && Math.abs(depth) < 7) {
          const longAlongZ = def.d > def.w;
          return (e.axis === 'x') === longAlongZ ? Math.PI / 2 : 0;
        }
      }
    }
    return this.ghostRot;
  }
  updatePlacement(sx, sy) {
    const v = this.s.view;
    if (this.mode !== 'placeProp' && this.mode !== 'build') return;
    const gp = this.ground(sx, sy);
    if (!gp) { v.hideGhost(); return; }
    const id = this.mode === 'build' ? this.s.buildProp() : this.prop.propId;
    const def = PROPS[id];
    const rot = this.placementRot(gp.x, gp.z, def);
    v.showGhost(id, gp.x, gp.z, rot, this.s.world.canPlace(id, gp.x, gp.z, rot, this.prop));
  }

  // ---------- keyboard ----------
  onKey(e, down) {
    const k = e.key.toLowerCase();
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (!down || !this.enabled) return;
    const s = this.s;
    if (/^[0-9]$/.test(k)) {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.groups[k] = [...s.selection]; s.hud.hint(`Group ${k} assigned (${this.groups[k].length} units)`, 2); }
      else if (this.groups[k]) {
        const g = this.groups[k].filter((u) => u.alive);
        const now = performance.now();
        if (this.lastGroup === k && now - this.lastGroupT < 400 && g.length) s.rig.focus(g[0].x, g[0].z);
        this.lastGroup = k; this.lastGroupT = now;
        s.setSelection(g);
      }
      return;
    }
    const map = { l: 'load', u: 'unload', f: 'attack', h: 'hold', v: 'defend', g: 'guard', y: 'follow', r: 'retreat', x: 'stop', b: 'barricade', n: 'build', j: 'repair', m: 'move', t: 'rotate' };
    if (map[k]) { this.commandButton(map[k]); return; }
    switch (k) {
      case 'tab': e.preventDefault(); this.selectAll(); break;
      case 'escape': if (this.mode) this.setMode(null); else s.app.openPause(); break;
      case 'p': s.togglePause(); break;
      case 'home': s.rig.reset(); break;
      case ' ': { e.preventDefault(); const u = s.selectedUnits()[0]; if (u) s.rig.focus(u.x, u.z); else s.rig.reset(); break; }
      case 'o': document.getElementById('objectives').classList.toggle('collapsed'); break;
      case '+': case '=': s.setSpeed(Math.min(3, s.speed + 1)); break;
      case '-': s.setSpeed(Math.max(1, s.speed - 1)); break;
    }
  }
  selectAll() { this.s.setSelection(this.s.world.humans.filter((h) => h.controllable && h.alive && !h.inVehicle)); this.s.app.audio.ui('select'); }

  update(dt) {
    if (!this.enabled) return;
    const rig = this.s.rig, k = this.keys;
    const sp = rig.cur.dist * 1.1 * dt;
    let px = 0, pz = 0;
    if (k.has('w') || k.has('arrowup')) pz += sp;
    if (k.has('s') || k.has('arrowdown')) pz -= sp;
    if (k.has('a') || k.has('arrowleft')) px -= sp;
    if (k.has('d') || k.has('arrowright')) px += sp;
    if (this.s.app.settings.edge && this.mouse.inside && !this.pointers.size) {
      const m = 14;
      if (this.mouse.x < m) px -= sp; if (this.mouse.x > innerWidth - m) px += sp;
      if (this.mouse.y < m) pz += sp; if (this.mouse.y > innerHeight - m) pz -= sp;
    }
    if (px || pz) rig.pan(px, pz);
    if (k.has('q')) rig.rotate(dt * 1.8);
    if (k.has('e')) rig.rotate(-dt * 1.8);
    if (k.has('pageup')) rig.zoom(1 - dt * 1.5);
    if (k.has('pagedown')) rig.zoom(1 + dt * 1.5);
    if ((px || pz || k.has('q') || k.has('e')) && (this.mode === 'placeProp' || this.mode === 'build')) this.updatePlacement(this.mouse.x, this.mouse.y);
    // drop selection of dead units
    for (const u of this.s.selection) if (!u.alive) this.s.selection.delete(u);
    if (this.mode === 'placeProp' && (!this.prop || !this.prop.alive || this.prop.carrier)) this.setMode(null);
    void dist;
  }
}
