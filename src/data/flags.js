// Flag registry. Each painter draws a flat flag into a 2D canvas context of size w×h.
// The view layer projects these flat flags onto countryball spheres. Pure canvas — no three.js.
const fill = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

function hStripes(cols) {
  return (c, w, h) => cols.forEach((col, i) => fill(c, col, 0, (h * i) / cols.length, w, h / cols.length + 1));
}
function vStripes(cols) {
  return (c, w, h) => cols.forEach((col, i) => fill(c, col, (w * i) / cols.length, 0, w / cols.length + 1, h));
}
// Nordic cross: cx = centre of vertical bar as fraction of width; widths as fractions.
function nordic(bg, outer, inner, cx, outerW, outerH, innerW, innerH) {
  return (c, w, h) => {
    fill(c, bg, 0, 0, w, h);
    fill(c, outer, w * cx - (w * outerW) / 2, 0, w * outerW, h);
    fill(c, outer, 0, h / 2 - (h * outerH) / 2, w, h * outerH);
    if (inner) {
      fill(c, inner, w * cx - (w * innerW) / 2, 0, w * innerW, h);
      fill(c, inner, 0, h / 2 - (h * innerH) / 2, w, h * innerH);
    }
  };
}
function star(c, x, y, r, col) {
  c.fillStyle = col; c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.42 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath(); c.fill();
}

export const FLAGS = {
  // Norway 22:16 — red 6 | white 1 | blue 2 | white 1 | red 12
  norway: nordic('#BA0C2F', '#FFFFFF', '#00205B', 8 / 22, 4 / 22, 4 / 16, 2 / 22, 2 / 16),
  sweden: nordic('#006AA7', '#FECC00', null, 6 / 16, 2 / 16, 2 / 10),
  denmark: nordic('#C8102E', '#FFFFFF', null, 14 / 37, 4 / 37, 4 / 28),
  finland: nordic('#FFFFFF', '#002F6C', null, 6.5 / 18, 3 / 18, 3 / 11),
  iceland: nordic('#02529C', '#FFFFFF', '#DC1E35', 9 / 25, 4 / 25, 4 / 18, 2 / 25, 2 / 18),
  germany: hStripes(['#000000', '#DD0000', '#FFCE00']),
  netherlands: hStripes(['#AE1C28', '#FFFFFF', '#21468B']),
  russia: hStripes(['#FFFFFF', '#0039A6', '#D52B1E']),
  austria: hStripes(['#ED2939', '#FFFFFF', '#ED2939']),
  ukraine: hStripes(['#0057B7', '#FFD700']),
  poland: hStripes(['#FFFFFF', '#DC143C']),
  estonia: hStripes(['#0072CE', '#000000', '#FFFFFF']),
  hungary: hStripes(['#CD2A3E', '#FFFFFF', '#436F4D']),
  france: vStripes(['#002395', '#FFFFFF', '#ED2939']),
  italy: vStripes(['#009246', '#FFFFFF', '#CE2B37']),
  ireland: vStripes(['#169B62', '#FFFFFF', '#FF883E']),
  belgium: vStripes(['#000000', '#FDDA24', '#EF3340']),
  japan: (c, w, h) => { fill(c, '#FFFFFF', 0, 0, w, h); c.fillStyle = '#BC002D'; c.beginPath(); c.arc(w / 2, h / 2, h * 0.3, 0, Math.PI * 2); c.fill(); },
  china: (c, w, h) => { fill(c, '#EE1C25', 0, 0, w, h); star(c, w * 0.17, h * 0.27, h * 0.15, '#FFFF00'); },
  usa: (c, w, h) => {
    for (let i = 0; i < 13; i++) fill(c, i % 2 ? '#FFFFFF' : '#B22234', 0, (h * i) / 13, w, h / 13 + 1);
    fill(c, '#3C3B6E', 0, 0, w * 0.4, (h * 7) / 13);
    c.fillStyle = '#FFFFFF';
    for (let r = 0; r < 5; r++) for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(w * 0.035 + k * w * 0.066, h * 0.05 + r * h * 0.1, h * 0.018, 0, 7); c.fill(); }
  },
  uk: (c, w, h) => {
    fill(c, '#012169', 0, 0, w, h);
    c.lineCap = 'butt';
    c.strokeStyle = '#FFFFFF'; c.lineWidth = h * 0.2;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h); c.stroke();
    c.strokeStyle = '#C8102E'; c.lineWidth = h * 0.07;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h); c.stroke();
    fill(c, '#FFFFFF', w / 2 - h * 0.17, 0, h * 0.34, h); fill(c, '#FFFFFF', 0, h * 0.33, w, h * 0.34);
    fill(c, '#C8102E', w / 2 - h * 0.1, 0, h * 0.2, h); fill(c, '#C8102E', 0, h * 0.4, w, h * 0.2);
  },
  canada: (c, w, h) => { fill(c, '#FF0000', 0, 0, w, h); fill(c, '#FFFFFF', w * 0.25, 0, w * 0.5, h); star(c, w / 2, h / 2, h * 0.28, '#FF0000'); },
  spain: (c, w, h) => { fill(c, '#AA151B', 0, 0, w, h); fill(c, '#F1BF00', 0, h / 4, w, h / 2); },
  portugal: (c, w, h) => { fill(c, '#006600', 0, 0, w * 0.4, h); fill(c, '#FF0000', w * 0.4, 0, w * 0.6, h); c.fillStyle = '#FFCC00'; c.beginPath(); c.arc(w * 0.4, h / 2, h * 0.2, 0, 7); c.fill(); },
  switzerland: (c, w, h) => { fill(c, '#DA291C', 0, 0, w, h); fill(c, '#FFFFFF', w * 0.42, h * 0.2, w * 0.16, h * 0.6); fill(c, '#FFFFFF', w * 0.25, h * 0.4, w * 0.5, h * 0.2); },
  greece: (c, w, h) => { for (let i = 0; i < 9; i++) fill(c, i % 2 ? '#FFFFFF' : '#0D5EAF', 0, (h * i) / 9, w, h / 9 + 1); fill(c, '#0D5EAF', 0, 0, w * 0.37, (h * 5) / 9); fill(c, '#FFFFFF', w * 0.148, 0, w * 0.074, (h * 5) / 9); fill(c, '#FFFFFF', 0, (h * 2) / 9, w * 0.37, h / 9); },
  turkey: (c, w, h) => { fill(c, '#E30A17', 0, 0, w, h); c.fillStyle = '#FFF'; c.beginPath(); c.arc(w * 0.36, h / 2, h * 0.25, 0, 7); c.fill(); c.fillStyle = '#E30A17'; c.beginPath(); c.arc(w * 0.4, h / 2, h * 0.2, 0, 7); c.fill(); star(c, w * 0.53, h / 2, h * 0.11, '#FFF'); },
  egypt: hStripes(['#CE1126', '#FFFFFF', '#000000']),
  india: (c, w, h) => { hStripes(['#FF9933', '#FFFFFF', '#138808'])(c, w, h); c.strokeStyle = '#000080'; c.lineWidth = h * 0.02; c.beginPath(); c.arc(w / 2, h / 2, h * 0.13, 0, 7); c.stroke(); },
  brazil: (c, w, h) => { fill(c, '#009C3B', 0, 0, w, h); c.fillStyle = '#FFDF00'; c.beginPath(); c.moveTo(w * 0.08, h / 2); c.lineTo(w / 2, h * 0.1); c.lineTo(w * 0.92, h / 2); c.lineTo(w / 2, h * 0.9); c.fill(); c.fillStyle = '#002776'; c.beginPath(); c.arc(w / 2, h / 2, h * 0.24, 0, 7); c.fill(); },
  mexico: vStripes(['#006847', '#FFFFFF', '#CE1126']),
  argentina: (c, w, h) => { hStripes(['#74ACDF', '#FFFFFF', '#74ACDF'])(c, w, h); c.fillStyle = '#F6B40E'; c.beginPath(); c.arc(w / 2, h / 2, h * 0.1, 0, 7); c.fill(); },
  australia: (c, w, h) => { fill(c, '#012169', 0, 0, w, h); c.save(); c.scale(0.5, 0.5); FLAGS.uk(c, w, h); c.restore(); star(c, w * 0.25, h * 0.75, h * 0.12, '#FFF'); [[0.75, 0.25], [0.65, 0.5], [0.85, 0.45], [0.75, 0.82]].forEach(([x, y]) => star(c, w * x, h * y, h * 0.06, '#FFF')); },
  south_korea: (c, w, h) => { fill(c, '#FFFFFF', 0, 0, w, h); c.fillStyle = '#CD2E3A'; c.beginPath(); c.arc(w / 2, h / 2, h * 0.25, Math.PI, 0); c.fill(); c.fillStyle = '#0047A0'; c.beginPath(); c.arc(w / 2, h / 2, h * 0.25, 0, Math.PI); c.fill(); },
  south_africa: (c, w, h) => { fill(c, '#E03C31', 0, 0, w, h / 2); fill(c, '#001489', 0, h / 2, w, h / 2); fill(c, '#FFFFFF', 0, h * 0.34, w, h * 0.32); fill(c, '#007749', 0, h * 0.4, w, h * 0.2); c.fillStyle = '#000'; c.beginPath(); c.moveTo(0, h * 0.15); c.lineTo(w * 0.33, h / 2); c.lineTo(0, h * 0.85); c.fill(); },
  nigeria: vStripes(['#008751', '#FFFFFF', '#008751']),
  allied: (c, w, h) => { fill(c, '#1f3b73', 0, 0, w, h); c.strokeStyle = '#FFF'; c.lineWidth = h * 0.04; c.beginPath(); c.arc(w / 2, h / 2, h * 0.3, 0, 7); c.stroke(); star(c, w / 2, h / 2, h * 0.22, '#FFF'); },
  // Generic unknown flag (grey) as fallback
  unknown: (c, w, h) => fill(c, '#9AA0A6', 0, 0, w, h),
};

export function paintFlag(ctx, flagId, w, h) {
  (FLAGS[flagId] || FLAGS.unknown)(ctx, w, h);
}
