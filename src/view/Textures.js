// Procedural canvas textures: countryball faces (flag projected onto a sphere + cartoon eyes),
// zombie variants, building facades, ground, signs. Everything is generated — no external assets.
import * as THREE from 'three';
import { paintFlag } from '../data/flags.js';
import { COUNTRIES } from '../data/countries.js';

const cache = new Map();
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function tex(c, { repeat = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}

// ---------- countryballs ----------
const FW = 256, FH = 256, EW = 512, EH = 256;

function drawEyes(c, kind, rng) {
  const W = FW, H = FH;
  const eye = (cx, cy, rx, ry, lid = 0, rot = 0) => {
    c.save(); c.translate(cx * W, cy * H); c.rotate(rot);
    c.beginPath(); c.ellipse(0, 0, rx * W, ry * H, 0, 0, Math.PI * 2);
    c.fillStyle = '#ffffff'; c.fill();
    c.lineWidth = W * 0.022; c.strokeStyle = '#111'; c.stroke();
    if (lid) { // heavy eyelid
      c.save(); c.clip(); c.fillStyle = '#111';
      c.fillRect(-rx * W * 1.2, -ry * H * 1.2, rx * W * 2.4, ry * H * 2.4 * lid); c.restore();
    }
    c.restore();
  };
  switch (kind) {
    case 'stern': // police: determined, slightly narrowed
      eye(0.34, 0.42, 0.085, 0.11, 0.28, 0.12); eye(0.66, 0.42, 0.085, 0.11, 0.28, -0.12); break;
    case 'scared':
      eye(0.33, 0.4, 0.1, 0.14); eye(0.67, 0.4, 0.1, 0.14);
      c.fillStyle = '#111'; c.beginPath(); c.arc(0.33 * W, 0.42 * H, 0.025 * W, 0, 7); c.arc(0.67 * W, 0.42 * H, 0.025 * W, 0, 7); c.fill();
      break;
    case 'closed':
      c.strokeStyle = '#111'; c.lineWidth = W * 0.022; c.lineCap = 'round';
      c.beginPath(); c.arc(0.34 * W, 0.4 * H, 0.07 * W, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      c.beginPath(); c.arc(0.66 * W, 0.4 * H, 0.07 * W, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      break;
    case 'zombie': {
      eye(0.33, 0.43, 0.08, 0.09, 0.35, 0.25);       // droopy small eye
      eye(0.66, 0.41, 0.115, 0.15);                  // big crazed eye
      c.fillStyle = '#b00000';
      c.beginPath(); c.arc(0.67 * W, 0.43 * H, 0.03 * W, 0, 7); c.fill();
      c.beginPath(); c.arc(0.335 * W, 0.45 * H, 0.018 * W, 0, 7); c.fill();
      // bloody mouth smear & drips
      c.fillStyle = 'rgba(120,0,0,0.9)';
      c.beginPath(); c.ellipse(0.5 * W, 0.66 * H, 0.12 * W, 0.04 * H, 0.1, 0, 7); c.fill();
      for (let i = 0; i < 5; i++) { const x = 0.4 + rng() * 0.22; c.fillRect(x * W, 0.66 * H, 0.014 * W, (0.05 + rng() * 0.14) * H); }
      // stitches / scar
      c.strokeStyle = '#2a1a12'; c.lineWidth = W * 0.01;
      c.beginPath(); c.moveTo(0.18 * W, 0.22 * H); c.lineTo(0.3 * W, 0.3 * H); c.stroke();
      for (let i = 0; i < 4; i++) { const t = i / 3; const x = 0.18 + 0.12 * t, y = 0.22 + 0.08 * t; c.beginPath(); c.moveTo(x * W - 5, y * H + 6); c.lineTo(x * W + 5, y * H - 6); c.stroke(); }
      break;
    }
    default:
      eye(0.34, 0.41, 0.09, 0.125); eye(0.66, 0.41, 0.09, 0.125);
  }
}

function zombify(c, rng) {
  const img = c.getImageData(0, 0, FW, FH), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const l = 0.3 * r + 0.59 * g + 0.11 * b;
    d[i] = (r * 0.45 + l * 0.55) * 0.72;
    d[i + 1] = (g * 0.45 + l * 0.55) * 0.86 + 12;
    d[i + 2] = (b * 0.45 + l * 0.55) * 0.66;
  }
  c.putImageData(img, 0, 0);
  // rot blotches
  for (let i = 0; i < 26; i++) {
    const x = rng() * FW, y = rng() * FH, r = 6 + rng() * 22;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const dark = rng() < 0.5;
    g.addColorStop(0, dark ? 'rgba(40,50,20,0.55)' : 'rgba(110,130,60,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  }
  // blood spatter
  for (let i = 0; i < 9; i++) {
    c.fillStyle = `rgba(${110 + rng() * 40},0,0,${0.6 + rng() * 0.3})`;
    c.beginPath(); c.arc(rng() * FW, FH * (0.5 + rng() * 0.5), 3 + rng() * 9, 0, 7); c.fill();
  }
}

function sickify(c) {
  const img = c.getImageData(0, 0, FW, FH), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    d[i] = d[i] * 0.55 + l * 0.45 + 20; d[i + 1] = d[i + 1] * 0.55 + l * 0.45 + 18; d[i + 2] = d[i + 2] * 0.55 + l * 0.45 + 22;
  }
  c.putImageData(img, 0, 0);
}

// Project a flat front image onto an equirectangular texture so that the flag reads correctly
// when the ball is viewed from the front (+Z, u = 0.25 in three.js sphere UVs).
function projectToSphere(flat, eyes) {
  const out = canvas(EW, EH), oc = out.getContext('2d');
  const fd = flat.getContext('2d').getImageData(0, 0, FW, FH).data;
  const ed = eyes.getContext('2d').getImageData(0, 0, FW, FH).data;
  const o = oc.createImageData(EW, EH), od = o.data;
  const fxLUT = new Int32Array(EW), fyLUT = new Int32Array(EH);
  for (let u = 0; u < EW; u++) {
    const uu = u / EW, m = uu <= 0.5 ? uu : 1 - uu;
    fxLUT[u] = Math.min(FW - 1, Math.floor(((1 - Math.cos(2 * Math.PI * m)) / 2) * FW));
  }
  for (let v = 0; v < EH; v++) fyLUT[v] = Math.min(FH - 1, Math.floor(((1 - Math.cos(Math.PI * (v / EH))) / 2) * FH));
  for (let v = 0; v < EH; v++) for (let u = 0; u < EW; u++) {
    const si = (fyLUT[v] * FW + fxLUT[u]) * 4, di = (v * EW + u) * 4;
    let r = fd[si], g = fd[si + 1], b = fd[si + 2];
    if (u < EW / 2) {
      const a = ed[si + 3] / 255;
      if (a > 0) { r = r * (1 - a) + ed[si] * a; g = g * (1 - a) + ed[si + 1] * a; b = b * (1 - a) + ed[si + 2] * a; }
    }
    od[di] = r; od[di + 1] = g; od[di + 2] = b; od[di + 3] = 255;
  }
  oc.putImageData(o, 0, 0);
  return out;
}

export function ballTexture(country, mode = 'normal', seed = 1) {
  const key = `${country}|${mode}|${mode === 'zombie' ? seed % 4 : 0}`;
  if (cache.has(key)) return cache.get(key);
  let s = seed * 9301 + 49297; const rng = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const flagId = COUNTRIES[country]?.flag || country;
  const flat = canvas(FW, FH), fc = flat.getContext('2d');
  paintFlag(fc, flagId, FW, FH);
  if (mode === 'zombie') zombify(fc, rng);
  if (mode === 'sick') sickify(fc);
  // subtle shading so the ball does not look flat
  const g = fc.createRadialGradient(FW * 0.42, FH * 0.35, FW * 0.1, FW * 0.5, FH * 0.5, FW * 0.75);
  g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0.10)');
  fc.fillStyle = g; fc.fillRect(0, 0, FW, FH);
  const eyes = canvas(FW, FH);
  const eyeKind = mode === 'zombie' ? 'zombie' : mode === 'sick' ? 'closed' : mode;
  drawEyes(eyes.getContext('2d'), eyeKind, rng);
  const t = tex(projectToSphere(flat, eyes));
  cache.set(key, t);
  return t;
}

// Flat flag texture (for signs, flags on poles, UI)
export function flagTexture(flagId) {
  const key = 'flag|' + flagId;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(176, 128); paintFlag(c.getContext('2d'), flagId, 176, 128);
  const t = tex(c); cache.set(key, t); return t;
}
export function flagDataURL(flagId, w = 44, h = 32) {
  const c = canvas(w, h); paintFlag(c.getContext('2d'), flagId, w, h); return c.toDataURL();
}

// ---------- misc ----------
export function checkerTexture(a = '#111', b = '#eee', n = 16) {
  const key = `checker|${a}|${b}|${n}`;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(n * 8, 16), x = c.getContext('2d');
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? a : b; x.fillRect(i * 8, j * 8, 8, 8); }
  const t = tex(c, { repeat: true }); t.magFilter = THREE.NearestFilter; cache.set(key, t); return t;
}
export function stripeTexture(a = '#d11', b = '#fff', n = 6) {
  const key = `stripe|${a}|${b}|${n}`;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(128, 32), x = c.getContext('2d');
  x.fillStyle = b; x.fillRect(0, 0, 128, 32);
  x.fillStyle = a;
  for (let i = -2; i < n + 2; i++) { x.beginPath(); x.moveTo(i * 128 / n, 32); x.lineTo(i * 128 / n + 12, 0); x.lineTo(i * 128 / n + 12 + 128 / n / 2, 0); x.lineTo(i * 128 / n + 128 / n / 2, 32); x.fill(); }
  const t = tex(c, { repeat: true }); cache.set(key, t); return t;
}
export function radialTexture(inner = 'rgba(0,0,0,0.55)', outer = 'rgba(0,0,0,0)', size = 64) {
  const key = `radial|${inner}|${outer}`;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(size, size), x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = tex(c); cache.set(key, t); return t;
}
export function textTexture(text, { w = 512, h = 96, bg = '#1d2b4a', fg = '#fff', font = 'bold 54px Arial', border = null } = {}) {
  const key = `text|${text}|${w}|${h}|${bg}|${fg}|${font}`;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(w, h), x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  if (border) { x.strokeStyle = border; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6); }
  x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, w / 2, h / 2 + 2);
  const t = tex(c); cache.set(key, t); return t;
}

// Building facade with a window grid. Returns { map, emissive } sharing one random layout so lit
// windows glow at night.
export function facadeTexture(style, seed) {
  const key = `facade|${style}|${seed % 6}`;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(256, 256), x = c.getContext('2d');
  const e = canvas(256, 256), ex = e.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, 256, 256);
  let s = seed * 7 + 3; const rng = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(0,0,0,${rng() * 0.05})`; x.fillRect(rng() * 256, rng() * 256, 2 + rng() * 4, 2 + rng() * 4); }
  const cols = 4, rows = 4;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const wx = k * 64 + 16, wy = r * 64 + 12, ww = 32, wh = style === 'modern' ? 44 : 40;
    x.fillStyle = style === 'modern' ? '#3b4148' : '#efe9dc'; x.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
    const lit = rng() < 0.38;
    const gl = x.createLinearGradient(wx, wy, wx, wy + wh);
    if (lit) { gl.addColorStop(0, '#ffd98a'); gl.addColorStop(1, '#f2a945'); ex.fillStyle = rng() < 0.3 ? '#9fb8ff' : '#ffc46b'; ex.fillRect(wx, wy, ww, wh); }
    else { gl.addColorStop(0, '#2a3a4e'); gl.addColorStop(1, '#141d29'); }
    x.fillStyle = gl; x.fillRect(wx, wy, ww, wh);
    x.fillStyle = style === 'modern' ? '#3b4148' : '#efe9dc';
    x.fillRect(wx + ww / 2 - 1.5, wy, 3, wh); x.fillRect(wx, wy + wh * 0.45, ww, 3);
    ex.fillStyle = '#000'; ex.fillRect(wx + ww / 2 - 1.5, wy, 3, wh); ex.fillRect(wx, wy + wh * 0.45, ww, 3);
    if (style === 'old' || style === 'parliament') { x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(wx - 6, wy + wh + 4, ww + 12, 4); }
  }
  x.fillStyle = 'rgba(0,0,0,0.12)'; for (let r = 0; r < rows; r++) x.fillRect(0, r * 64 + 60, 256, 3);
  const out = { map: tex(c, { repeat: true }), emissive: tex(e, { repeat: true }) };
  cache.set(key, out); return out;
}
// Emissive mask for lit windows (shared with facade generation via same seed path)
export function groundTexture(kind) {
  const key = 'ground|' + kind;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(256, 256), x = c.getContext('2d');
  let s = 17; const rng = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  if (kind === 'asphalt') {
    x.fillStyle = '#3b3f45'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2500; i++) { const v = 40 + rng() * 40; x.fillStyle = `rgba(${v},${v},${v + 4},0.5)`; x.fillRect(rng() * 256, rng() * 256, 2, 2); }
    // slush / snow patches
    for (let i = 0; i < 14; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 30); const px = rng() * 256, py = rng() * 256; x.save(); x.translate(px, py); g.addColorStop(0, 'rgba(230,235,240,0.35)'); g.addColorStop(1, 'rgba(230,235,240,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 30, 0, 7); x.fill(); x.restore(); }
  } else if (kind === 'sidewalk') {
    x.fillStyle = '#9aa0a6'; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(40,40,40,0.35)'; x.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
    for (let i = 0; i < 20; i++) { const px = rng() * 256, py = rng() * 256; const g = x.createRadialGradient(px, py, 0, px, py, 40); g.addColorStop(0, 'rgba(245,248,250,0.7)'); g.addColorStop(1, 'rgba(245,248,250,0)'); x.fillStyle = g; x.beginPath(); x.arc(px, py, 40, 0, 7); x.fill(); }
  } else if (kind === 'plaza') {
    x.fillStyle = '#b8b2a6'; x.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 16; r++) for (let k = 0; k < 16; k++) { x.fillStyle = `rgba(${(r + k) % 2 ? 0 : 255},${(r + k) % 2 ? 0 : 255},${(r + k) % 2 ? 0 : 255},0.05)`; x.fillRect(k * 16, r * 16 + (k % 2) * 8, 15, 15); }
    for (let i = 0; i < 26; i++) { const px = rng() * 256, py = rng() * 256; const g = x.createRadialGradient(px, py, 0, px, py, 34); g.addColorStop(0, 'rgba(250,250,252,0.75)'); g.addColorStop(1, 'rgba(250,250,252,0)'); x.fillStyle = g; x.beginPath(); x.arc(px, py, 34, 0, 7); x.fill(); }
  } else if (kind === 'snow') {
    x.fillStyle = '#e9eef3'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) { const v = 215 + rng() * 40; x.fillStyle = `rgba(${v},${v + 3},${v + 8},0.6)`; x.fillRect(rng() * 256, rng() * 256, 3, 3); }
  } else if (kind === 'tiles') {
    x.fillStyle = '#d9dee2'; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = '#aeb5bb'; x.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
  }
  const t = tex(c, { repeat: true }); cache.set(key, t); return t;
}
