// 2D canvas overlay drawn over the 3D view: health bars, infection timers, SOS markers for hidden
// civilians, barricade integrity, entrance status labels and off-screen wave indicators.
import * as THREE from 'three';

export class Overlay {
  constructor(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.v = new THREE.Vector3();
    this.resize(); window.addEventListener('resize', () => this.resize());
    this.waveDirs = [];
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.dpr = dpr; this.c.width = innerWidth * dpr; this.c.height = innerHeight * dpr;
  }
  project(x, y, z, cam) {
    const v = this.v.set(x, y, z).project(cam);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, on: Math.abs(v.x) <= 1.05 && Math.abs(v.y) <= 1.05 };
  }
  clear() { this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, this.c.width, this.c.height); }
  bar(x, y, w, h, frac, col, bg = 'rgba(0,0,0,0.65)') {
    const c = this.ctx;
    c.fillStyle = bg; c.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
    c.fillStyle = col; c.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, frac)), h);
  }
  draw(session) {
    this.clear();
    const c = this.ctx, cam = session.renderer.camera, w = session.world, m = session.mission, t = session.time;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.font = '600 11px Segoe UI, Arial'; c.textAlign = 'center';
    const zoomScale = Math.max(0.6, Math.min(1.3, 40 / session.rig.cur.dist));
    const sel = session.selection;
    for (const h of w.humans) {
      if (h.inVehicle) continue;
      const p = this.project(h.x, 1.45, h.z, cam); if (!p || !p.on) continue;
      if (h.controllable) {
        const bw = 30 * zoomScale;
        this.bar(p.x, p.y, bw, 4, h.hp / h.maxHp, h.hp / h.maxHp < 0.35 ? '#ff5a52' : h.typeId === 'army_rifleman' ? '#9fd36a' : '#5cff8f');
        if (h.reloadT > 0) { c.fillStyle = '#ffcf5a'; c.fillText('reloading', p.x, p.y - 4); }
        if (sel.has(h) || session.view.hover === h) { c.fillStyle = '#e6edf5'; c.fillText(h.name, p.x, p.y - (h.reloadT > 0 ? 15 : 4)); }
        if (h.order.type === 'hold' || h.order.type === 'defend' || h.order.type === 'guard') { c.fillStyle = '#6aa8ff'; c.fillText(h.order.type === 'hold' ? '■' : h.order.type === 'guard' ? '◎' : '⛨', p.x + bw / 2 + 8, p.y + 5); }
      }
      if (h.infected) {
        const f = Math.max(0, h.infectT / (h.infectMax || 60));
        c.fillStyle = '#9dff3b'; c.font = '700 13px Segoe UI, Arial';
        c.fillText('☣ ' + Math.ceil(h.infectT) + 's', p.x, p.y - 20);
        c.font = '600 11px Segoe UI, Arial';
        this.bar(p.x, p.y + 7, 30 * zoomScale, 3, f, '#9dff3b');
      }
      if (!h.controllable && h.state === 'hidden') {
        const pulse = 0.6 + Math.sin(t * 5) * 0.4;
        c.fillStyle = `rgba(255,207,90,${pulse})`; c.font = '800 13px Segoe UI, Arial';
        c.fillText('SOS', p.x, p.y - 6); c.font = '600 11px Segoe UI, Arial';
      } else if (!h.controllable && (h.state === 'following' || h.state === 'toShelter')) {
        c.fillStyle = '#ffe9a8'; c.fillText(h.state === 'following' ? '•••' : '➜', p.x, p.y - 2);
      }
    }
    for (const z of w.zombies) {
      if (z.hp >= z.maxHp || z.state === 'rising') continue;
      const p = this.project(z.x, 1.3 * z.scale, z.z, cam); if (!p || !p.on) continue;
      this.bar(p.x, p.y, 20 * zoomScale * z.scale, 3, z.hp / z.maxHp, '#ff5a52');
    }
    for (const b of w.barricades) {
      if (b.hp >= b.maxHp && !session.input.showAllProps) continue;
      if (!b.placedByPlayer && b.tag !== 'fallback' && b.hp >= b.maxHp) continue;
      const p = this.project(b.x, 1.9, b.z, cam); if (!p || !p.on) continue;
      const f = b.hp / b.maxHp;
      this.bar(p.x, p.y, 40 * zoomScale, 4, f, f < 0.3 ? '#ff5a52' : f < 0.6 ? '#ffb347' : '#e6edf5');
    }
    for (const s of w.structures) {
      const p = this.project(s.x, 4.2, s.z, cam); if (!p || !p.on) continue;
      if (s.hp < s.maxHp) this.bar(p.x, p.y, 60, 5, s.hp / s.maxHp, '#ffb347');
      c.fillStyle = '#ffe9a8'; c.fillText('SHELTER', p.x, p.y - 4);
    }
    if (m && m.entrances) {
      for (const e of m.entrances) {
        const p = this.project(e.x + e.outward.x * 1.5, 0.3, e.z + e.outward.z * 1.5, cam); if (!p || !p.on) continue;
        c.font = '800 12px Segoe UI, Arial';
        c.fillStyle = e.sealed ? 'rgba(92,255,143,0.95)' : `rgba(255,90,82,${0.6 + Math.sin(t * 4) * 0.35})`;
        c.fillText(e.sealed ? `✔ ${e.id} SEALED` : `✖ ${e.id} OPEN`, p.x, p.y);
        c.font = '600 11px Segoe UI, Arial';
      }
    }
    // off-screen indicators for incoming waves
    this.waveDirs = this.waveDirs.filter((d) => t - d.t < 8);
    for (const d of this.waveDirs) {
      const p = this.project(d.x, 0.5, d.z, cam);
      let sx, sy;
      if (p && p.on) { sx = p.x; sy = p.y; }
      else {
        const v = this.v.set(d.x, 0.5, d.z).project(cam);
        let nx = v.x, ny = -v.y; if (v.z > 1) { nx = -nx; ny = -ny; }
        const k = 0.9 / Math.max(Math.abs(nx), Math.abs(ny), 0.001);
        sx = (nx * k * 0.5 + 0.5) * innerWidth; sy = (ny * k * 0.5 + 0.5) * innerHeight;
      }
      c.fillStyle = `rgba(255,70,60,${0.5 + Math.sin(t * 8) * 0.4})`;
      c.font = '900 22px Segoe UI, Arial'; c.fillText('⚠', sx, sy); c.font = '700 11px Segoe UI, Arial'; c.fillText('INCOMING', sx, sy + 14);
    }
    // move-order destinations for selected units
    c.strokeStyle = 'rgba(108,255,108,0.35)'; c.lineWidth = 1; c.setLineDash([4, 4]);
    for (const u of sel) {
      if (!u.alive || !u.path || u.pathIdx >= u.path.length) continue;
      const a = this.project(u.x, 0.2, u.z, cam), last = u.path[u.path.length - 1], b = this.project(last.x, 0.2, last.z, cam);
      if (!a || !b) continue;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    }
    c.setLineDash([]);
  }
}
