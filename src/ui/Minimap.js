// Tactical minimap: buildings, safe zone, entrances, units, zombies and camera view cone.
// Left-click/drag pans the camera, right-click orders selected units to move.
const NATION = { norway: '#4da3ff', sweden: '#ffd23f', denmark: '#ff9fd0', finland: '#9ff0ff', germany: '#d8b070', iceland: '#7fe0b0' };
export class Minimap {
  constructor(canvas, session) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.s = session;
    const b = session.world.map.bounds; this.b = b;
    this.bg = document.createElement('canvas'); this.bg.width = this.bg.height = 200;
    this.drawBg();
    this.drag = false;
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: b.minX + ((e.clientX - r.left) / r.width) * b.w, z: b.minZ + ((e.clientY - r.top) / r.height) * b.h }; };
    this.onDown = (e) => {
      e.preventDefault(); e.stopPropagation();
      const p = pos(e);
      if (e.button === 2) { session.commandMove(p.x, p.z); return; }
      this.drag = true; session.rig.focus(p.x, p.z);
      canvas.setPointerCapture(e.pointerId);
    };
    this.onMove = (e) => { if (this.drag) { const p = pos(e); session.rig.focus(p.x, p.z); } };
    this.onUp = () => { this.drag = false; };
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  destroy() { this.c.removeEventListener('pointerdown', this.onDown); this.c.removeEventListener('pointermove', this.onMove); this.c.removeEventListener('pointerup', this.onUp); }
  X(x) { return ((x - this.b.minX) / this.b.w) * 200; }
  Z(z) { return ((z - this.b.minZ) / this.b.h) * 200; }
  drawBg() {
    const x = this.bg.getContext('2d'), m = this.s.world.map;
    const op = m.kind === 'operation';
    x.fillStyle = op ? ({ grass: '#3d4a33', snow: '#8a939c', arctic: '#959ea6', urban: '#3a3f46' }[m.theme] || '#2a2f36') : '#2a2f36'; x.fillRect(0, 0, 200, 200);
    if (op && m.isWaterAt) {
      x.fillStyle = '#1e3a52';
      const st = this.b.w / 200, sz = this.b.h / 200;
      for (let j = 0; j < 200; j += 2) for (let i = 0; i < 200; i += 2) if (m.isWaterAt(this.b.minX + (i + 1) * st, this.b.minZ + (j + 1) * sz)) x.fillRect(i, j, 2, 2);
    }
    if (op) {
      x.strokeStyle = '#6c7178'; x.lineCap = 'round';
      for (const r of m.roads) {
        if (r.poly) { x.lineWidth = Math.max(1.5, (r.width / this.b.w) * 200); x.beginPath(); r.poly.forEach(([px, pz], i) => (i ? x.lineTo(this.X(px), this.Z(pz)) : x.moveTo(this.X(px), this.Z(pz)))); x.stroke(); }
        else { x.fillStyle = '#4f545b'; x.fillRect(this.X(r.x0), this.Z(r.z0), this.X(r.x1) - this.X(r.x0), this.Z(r.z1) - this.Z(r.z0)); }
      }
      x.fillStyle = '#7d8186';
      for (const b of m.bridges || []) x.fillRect(this.X(b.x0), this.Z(b.z0), this.X(b.x1) - this.X(b.x0), this.Z(b.z1) - this.Z(b.z0));
      x.fillStyle = '#26381f';
      for (const t of m.trees || []) x.fillRect(this.X(t.x) - 0.6, this.Z(t.z) - 0.6, 1.2, 1.2);
      x.fillStyle = '#2b2824';
      for (const r of m.rockRects || []) x.fillRect(this.X(r.x0), this.Z(r.z0), Math.max(1, this.X(r.x1) - this.X(r.x0)), Math.max(1, this.Z(r.z1) - this.Z(r.z0)));
    }
    x.fillStyle = '#596270';
    for (const b of m.blocks) x.fillRect(this.X(b.x0), this.Z(b.z0), this.X(b.x1) - this.X(b.x0), this.Z(b.z1) - this.Z(b.z0));
    x.fillStyle = '#8b96a6';
    for (const b of m.buildings) x.fillRect(this.X(b.x0), this.Z(b.z0), this.X(b.x1) - this.X(b.x0), this.Z(b.z1) - this.Z(b.z0));
    for (const a of m.areas || []) {
      x.strokeStyle = { safe: 'rgba(106,168,255,0.8)', warn: 'rgba(255,90,82,0.7)' }[a.kind] || 'rgba(255,207,90,0.8)'; x.lineWidth = 1;
      if (a.x0 !== undefined) x.strokeRect(this.X(a.x0), this.Z(a.z0), this.X(a.x1) - this.X(a.x0), this.Z(a.z1) - this.Z(a.z0));
      else { x.beginPath(); x.arc(this.X(a.x), this.Z(a.z), (a.r / this.b.w) * 200, 0, Math.PI * 2); x.stroke(); }
    }
    if (m.safeZone) { const s = m.safeZone; x.fillStyle = 'rgba(106,168,255,0.25)'; x.fillRect(this.X(s.x0), this.Z(s.z0), this.X(s.x1) - this.X(s.x0), this.Z(s.z1) - this.Z(s.z0)); }
  }
  draw() {
    const x = this.ctx, s = this.s, w = s.world, t = s.time;
    x.drawImage(this.bg, 0, 0);
    const m = s.mission;
    if (m && m.entrances) for (const e of m.entrances) {
      x.fillStyle = e.sealed ? '#5cff8f' : '#ff5a52';
      if (e.axis === 'x') x.fillRect(this.X(e.span[0]), this.Z(e.z) - 1.5, this.X(e.span[1]) - this.X(e.span[0]), 3);
      else x.fillRect(this.X(e.x) - 1.5, this.Z(e.span[0]), 3, this.Z(e.span[1]) - this.Z(e.span[0]));
    }
    for (const b of w.barricades) { x.fillStyle = b.placedByPlayer ? '#ffb347' : b.tag === 'fallback' ? '#c9a46a' : '#7a6a5a'; x.fillRect(this.X(b.x) - 1.5, this.Z(b.z) - 1.5, 3, 3); }
    x.fillStyle = '#ff4a3d';
    for (const z of w.zombies) x.fillRect(this.X(z.x) - 1, this.Z(z.z) - 1, 2.2, 2.2);
    for (const h of w.humans) {
      if (h.inVehicle) continue;
      if (h.isVehicle) {
        x.fillStyle = s.selection.has(h) ? '#ffffff' : h.controllable ? '#c9e86a' : '#ffe9a8';
        const r = h.air ? 4 : 4.4;
        if (h.air) { x.beginPath(); x.moveTo(this.X(h.x), this.Z(h.z) - r); x.lineTo(this.X(h.x) + r, this.Z(h.z) + r); x.lineTo(this.X(h.x) - r, this.Z(h.z) + r); x.fill(); }
        else x.fillRect(this.X(h.x) - r / 2, this.Z(h.z) - r / 2, r, r);
        continue;
      }
      if (h.controllable) x.fillStyle = s.selection.has(h) ? '#ffffff' : w.map.kind === 'operation' ? (NATION[h.country] || '#9fd36a') : h.typeId === 'army_rifleman' ? '#9fd36a' : '#4da3ff';
      else if (h.state === 'hidden') x.fillStyle = `rgba(255,207,90,${0.5 + Math.sin(t * 5) * 0.5})`;
      else x.fillStyle = '#ffe9a8';
      const r = h.controllable ? 3.4 : 2.8;
      x.fillRect(this.X(h.x) - r / 2, this.Z(h.z) - r / 2, r, r);
    }
    for (const st of w.structures) {
      x.strokeStyle = st.alive ? '#ffe9a8' : '#7a3030';
      const hw = Math.max(3, ((st.w || 6) / this.b.w) * 100), hd = Math.max(3, ((st.d || 6) / this.b.h) * 100);
      x.strokeRect(this.X(st.x) - hw, this.Z(st.z) - hd, hw * 2, hd * 2);
    }
    // camera footprint
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => s.rig.groundPoint(a, b));
    if (corners.every(Boolean)) {
      x.strokeStyle = 'rgba(255,255,255,0.7)'; x.lineWidth = 1; x.beginPath();
      corners.forEach((p, i) => { const px = this.X(p.x), pz = this.Z(p.z); i ? x.lineTo(px, pz) : x.moveTo(px, pz); });
      x.closePath(); x.stroke();
    }
  }
}
