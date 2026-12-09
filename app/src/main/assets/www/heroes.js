// Data hero dan lukisan watak (koordinat ikut kotak 120x200, kaki di (60,190))
'use strict';

const HEROES = [
  { id: 'bayu', name: 'Laksamana Bayu', origin: 'Pahlawan Melayu', art: 'Silat', element: 'Angin', color: '#22D3EE',
    special: 'Keris Puting Beliung', kuasa: 85, laju: 88, tahan: 60,
    skin: '#C68A5E', top: '#0F766E', bottom: '#0F766E', trim: '#F59E0B', skirt: false },
  { id: 'melati', name: 'Srikandi Melati', origin: 'Srikandi Melayu', art: 'Silat', element: 'Petir', color: '#FACC15',
    special: 'Selendang Halilintar', kuasa: 80, laju: 92, tahan: 55,
    skin: '#C68A5E', top: '#BE185D', bottom: '#BE185D', trim: '#FACC15', skirt: true },
  { id: 'weilong', name: 'Tan Wei Long', origin: 'Pahlawan Cina', art: 'Kung Fu', element: 'Api', color: '#F97316',
    special: 'Tombak Naga Api', kuasa: 92, laju: 70, tahan: 70,
    skin: '#E8C3A0', top: '#1F2937', bottom: '#111827', trim: '#F8FAFC', skirt: false },
  { id: 'meilin', name: 'Lim Mei Lin', origin: 'Srikandi Cina', art: 'Wushu', element: 'Bunga', color: '#F472B6',
    special: 'Kipas Seribu Kelopak', kuasa: 72, laju: 90, tahan: 62,
    skin: '#E8C3A0', top: '#DC2626', bottom: '#111827', trim: '#FACC15', skirt: false },
  { id: 'arjun', name: 'Arjun Vel', origin: 'Pahlawan India', art: 'Silambam', element: 'Bumi', color: '#A3E635',
    special: 'Putaran Silambam', kuasa: 88, laju: 65, tahan: 88,
    skin: '#9A5B3A', top: '#7F1D1D', bottom: '#F5F0E1', trim: '#F59E0B', skirt: false },
  { id: 'devi', name: 'Devi Kaveri', origin: 'Srikandi India', art: 'Kalaripayattu', element: 'Air', color: '#60A5FA',
    special: 'Ombak Urumi', kuasa: 84, laju: 80, tahan: 66,
    skin: '#9A5B3A', top: '#6D28D9', bottom: '#6D28D9', trim: '#FACC15', skirt: true }
];
const HERO_BY_ID = {};
HEROES.forEach((h, i) => { h.index = i; HERO_BY_ID[h.id] = h; });

// ---------- Pose ----------
// bx,by: anjakan badan; lean: condong (radian); bl/fl: [lutut, kaki] belakang/depan; ba/fa: [siku, tangan]; hd: kepala
function P(bx, by, lean, bl, fl, ba, fa) { return { bx, by, lean, bl, fl, ba, fa }; }
const POSES = {
  idle:  P(0, 0, 0,     [[36,146],[26,184]], [[84,146],[94,184]], [[40,86],[52,94]],  [[84,82],[98,70]]),
  walkA: P(0, -2, 0.05, [[44,146],[30,184]], [[78,144],[96,182]], [[40,86],[52,94]],  [[84,82],[98,70]]),
  walkB: P(0, -2, 0.05, [[40,148],[44,184]], [[76,146],[80,184]], [[40,86],[52,94]],  [[84,82],[98,70]]),
  punch: P(8, 0, 0.12,  [[34,146],[22,184]], [[86,146],[98,184]], [[42,84],[54,92]],  [[98,68],[132,64]]),
  kick:  P(-4, 0, -0.18,[[50,148],[46,186]], [[94,104],[134,94]], [[40,80],[50,70]],  [[80,80],[92,68]]),
  block: P(-2, 6, -0.05,[[36,148],[28,184]], [[82,148],[92,184]], [[70,84],[80,56]],  [[88,82],[90,54]]),
  jump:  P(0, 0, 0,     [[44,128],[40,152]], [[80,124],[88,150]], [[40,82],[50,70]],  [[86,78],[100,64]]),
  hit:   P(-10, 2, -0.3,[[38,146],[30,184]], [[80,146],[88,184]], [[38,60],[28,46]],  [[84,60],[96,44]]),
  ult:   P(10, 0, 0.15, [[32,146],[18,184]], [[88,146],[102,184]], [[80,76],[120,72]], [[100,66],[134,60]]),
  dodge: P(14, 6, 0.35, [[30,150],[10,184]], [[90,140],[110,180]], [[36,90],[24,100]], [[84,84],[96,90]]),
  win:   P(0, 0, 0,     [[40,146],[32,184]], [[80,146],[88,184]], [[40,86],[52,94]],  [[76,50],[82,22]])
};

function lerpPt(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
function lerpPose(cur, tgt, k) {
  if (!cur) return JSON.parse(JSON.stringify(tgt));
  const o = { bx: cur.bx + (tgt.bx - cur.bx) * k, by: cur.by + (tgt.by - cur.by) * k, lean: cur.lean + (tgt.lean - cur.lean) * k };
  for (const key of ['bl', 'fl', 'ba', 'fa']) o[key] = [lerpPt(cur[key][0], tgt[key][0], k), lerpPt(cur[key][1], tgt[key][1], k)];
  return o;
}

// ---------- Lukisan ----------
function limb(ctx, a, b, c, color, w) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
}
function circle(ctx, x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function poly(ctx, pts, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); }
function path(ctx, d, fill, stroke, w) {
  const p = new Path2D(d);
  if (fill) { ctx.fillStyle = fill; ctx.fill(p); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w || 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(p); }
}

// Lukis hero dalam koordinat SVG (panggil selepas translate ke kaki & skala)
function drawHero(ctx, h, pose, t) {
  const id = h.id;
  const bx = pose.bx, by = pose.by;
  const hipB = [52 + bx, 110 + by], hipF = [68 + bx, 110 + by];
  // titik bahu ikut condong badan
  const cosL = Math.cos(pose.lean), sinL = Math.sin(pose.lean);
  const rot = (x, y) => { const dx = x - 60, dy = y - 110; return [60 + bx + dx * cosL - dy * sinL, 110 + by + dx * sinL + dy * cosL]; };
  const shB = rot(48, 70), shF = rot(72, 70), head = rot(60, 44);
  const sleeve = id === 'arjun' ? h.skin : h.top;

  // bayang
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(60, 191, 44, 6, 0, 0, Math.PI * 2); ctx.fill();

  // senjata panjang di belakang badan
  const handF = pose.fa[1], handB = pose.ba[1];
  if (id === 'weilong' || id === 'arjun') {
    const dx = handF[0] - handB[0], dy = handF[1] - handB[1];
    const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const back = id === 'weilong' ? 50 : 60, fwd = id === 'weilong' ? 70 : 60;
    const s = [handB[0] - ux * back, handB[1] - uy * back], e = [handF[0] + ux * fwd, handF[1] + uy * fwd];
    ctx.strokeStyle = id === 'weilong' ? '#7C4A1E' : '#A16207'; ctx.lineWidth = id === 'weilong' ? 4 : 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
    if (id === 'weilong') {
      poly(ctx, [e[0] + ux * 14, e[1] + uy * 14, e[0] - uy * 5, e[1] + ux * 5, e[0] + uy * 5, e[1] - ux * 5], '#CBD5E1');
      circle(ctx, e[0] - ux * 4, e[1] - uy * 4 + 5, 5, '#DC2626');
    } else {
      ctx.strokeStyle = '#451A03'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(s[0] + ux * 6, s[1] + uy * 6); ctx.moveTo(e[0], e[1]); ctx.lineTo(e[0] - ux * 6, e[1] - uy * 6); ctx.stroke();
    }
  }
  // selendang Melati berkibar
  if (id === 'melati') {
    const w = Math.sin(t * 6) * 8;
    path(ctx, `M${shB[0]} ${shB[1] - 4} Q${shB[0] - 26} ${shB[1] + 4 + w} ${shB[0] - 36} ${shB[1] + 30} Q${shB[0] - 42} ${shB[1] + 56 - w} ${shB[0] - 30} ${shB[1] + 74} Q${shB[0] - 30 + w} ${shB[1] + 46} ${shB[0] - 14} ${shB[1] + 12} Z`, 'rgba(250,204,21,0.9)');
  }
  // tocang Devi
  if (id === 'devi') {
    const sw = Math.sin(t * 5) * 4;
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(head[0] - 12, head[1] - 4); ctx.quadraticCurveTo(head[0] - 24 + sw, head[1] + 30, head[0] - 20 + sw, head[1] + 66); ctx.stroke();
    for (let i = 0; i < 4; i++) circle(ctx, head[0] - 17 - i * 1.5 + sw * (i / 4), head[1] + 16 + i * 13, 2.2, '#F8FAFC');
  }

  // kaki
  if (!h.skirt) {
    const lw = id === 'arjun' ? 20 : 16;
    limb(ctx, hipB, pose.bl[0], pose.bl[1], h.bottom, lw);
    limb(ctx, hipF, pose.fl[0], pose.fl[1], h.bottom, lw);
    if (id === 'bayu') { ctx.strokeStyle = h.trim; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(pose.fl[1][0] - 6, pose.fl[1][1] - 14); ctx.lineTo(pose.fl[1][0] + 6, pose.fl[1][1] - 12); ctx.stroke(); }
  } else {
    // kaki bawah kain, kain ikut lutut
    const kB = pose.bl[0], kF = pose.fl[0];
    limb(ctx, kB, kB, pose.bl[1], h.skin, 9); limb(ctx, kF, kF, pose.fl[1], h.skin, 9);
    const lowB = [kB[0] - 10, kB[1] + 26], lowF = [kF[0] + 10, kF[1] + 26];
    ctx.fillStyle = h.bottom; ctx.beginPath();
    ctx.moveTo(44 + bx, 104 + by); ctx.lineTo(76 + bx, 104 + by); ctx.lineTo(lowF[0], lowF[1]);
    ctx.quadraticCurveTo((lowB[0] + lowF[0]) / 2, Math.max(lowB[1], lowF[1]) + 8, lowB[0], lowB[1]); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = h.trim; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(lowF[0], lowF[1] - 3);
    ctx.quadraticCurveTo((lowB[0] + lowF[0]) / 2, Math.max(lowB[1], lowF[1]) + 5, lowB[0], lowB[1] - 3); ctx.stroke();
  }
  ctx.fillStyle = '#1C1917';
  ctx.beginPath(); ctx.ellipse(pose.bl[1][0] - 2, pose.bl[1][1] + 3, 11, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(pose.fl[1][0] + 2, pose.fl[1][1] + 3, 11, 5, 0, 0, Math.PI * 2); ctx.fill();

  // lengan belakang
  limb(ctx, shB, pose.ba[0], pose.ba[1], sleeve, 10);

  // badan (dengan condong)
  ctx.save();
  ctx.translate(60 + bx, 110 + by); ctx.rotate(pose.lean); ctx.translate(-60, -110);
  path(ctx, 'M44 64 Q60 56 76 64 L74 112 L46 112 Z', h.top);
  path(ctx, 'M60 62 L56 112 L46 112 L44 64 Z', 'rgba(0,0,0,0.15)');
  if (id === 'bayu') {
    path(ctx, 'M60 60 L60 84', null, h.trim, 2);
    circle(ctx, 60, 68, 1.6, '#FACC15'); circle(ctx, 60, 76, 1.6, '#FACC15');
    path(ctx, 'M42 94 L78 94 L84 128 L36 128 Z', '#9A3412');
    path(ctx, 'M41 102 L79 102 M39 112 L81 112 M37 122 L83 122', null, '#FACC15', 1.5);
  } else if (id === 'melati') {
    circle(ctx, 60, 72, 1.8, '#FACC15'); circle(ctx, 60, 82, 1.8, '#FACC15'); circle(ctx, 60, 92, 1.8, '#FACC15');
    path(ctx, 'M45 100 L75 100 L75 106 L45 106 Z', '#FACC15');
  } else if (id === 'weilong') {
    path(ctx, 'M56 70 L66 70 M56 78 L66 78 M56 86 L66 86 M56 94 L66 94', null, '#F8FAFC', 2);
    path(ctx, 'M44 100 L76 100 L76 108 L44 108 Z', '#DC2626');
    path(ctx, 'M70 106 L76 126 L80 124 L74 106 Z', '#DC2626');
  } else if (id === 'meilin') {
    path(ctx, 'M45 100 L75 100 L80 146 L64 146 L60 118 L56 146 L40 146 Z', h.top);
    path(ctx, 'M52 62 Q60 72 70 66', null, '#FACC15', 2.5);
    path(ctx, 'M40 146 L56 146 M64 146 L80 146', null, '#FACC15', 3);
    circle(ctx, 52, 84, 3, '#FACC15'); circle(ctx, 68, 128, 3, '#FACC15');
  } else if (id === 'arjun') {
    path(ctx, 'M70 62 L76 66 L52 112 L44 110 Z', '#F59E0B');
    path(ctx, 'M45 100 L75 100 L75 107 L45 107 Z', '#F59E0B');
  } else if (id === 'devi') {
    path(ctx, 'M44 66 L54 62 L78 108 L68 112 Z', '#FACC15');
    path(ctx, 'M44 66 L50 63 L72 112 L68 112 Z', '#EA580C');
  }
  ctx.restore();

  // leher & kepala
  ctx.fillStyle = h.skin; ctx.fillRect(head[0] - 5, head[1] + 8, 10, 10);
  drawHead(ctx, h, head[0], head[1]);

  // lengan depan
  limb(ctx, shF, pose.fa[0], pose.fa[1], sleeve, 10);
  if (id !== 'arjun') {
    ctx.strokeStyle = h.trim; ctx.lineWidth = 10; ctx.lineCap = 'butt';
    const e = pose.fa[0], hd = pose.fa[1], k = 0.82;
    ctx.beginPath(); ctx.moveTo(e[0] + (hd[0] - e[0]) * k, e[1] + (hd[1] - e[1]) * k); ctx.lineTo(e[0] + (hd[0] - e[0]) * 0.92, e[1] + (hd[1] - e[1]) * 0.92); ctx.stroke();
  }
  circle(ctx, pose.ba[1][0], pose.ba[1][1], 6.5, h.skin);
  circle(ctx, handF[0], handF[1], 6.5, h.skin);

  // senjata di tangan depan
  const fe = pose.fa[0];
  const ang = Math.atan2(handF[1] - fe[1], handF[0] - fe[0]);
  ctx.save(); ctx.translate(handF[0], handF[1]); ctx.rotate(ang);
  if (id === 'bayu') {
    path(ctx, 'M2 -3 L10 -3 Q16 -8 22 -2 Q28 4 34 -2 Q40 -8 46 0 L34 3 Q28 6 22 2 Q16 -2 10 3 L2 3 Z', '#E2E8F0');
    path(ctx, 'M-4 -6 L4 -6 L4 6 L-4 6 Z', '#78350F');
  } else if (id === 'melati') {
    path(ctx, 'M4 -2 Q20 -4 24 -16 Q22 -2 6 4 Z', '#E2E8F0');
  } else if (id === 'meilin') {
    ctx.rotate(-1.2);
    path(ctx, 'M0 0 L-6 -26 A26 26 0 0 1 22 -16 Z', '#FACC15', '#B45309', 1.5);
    path(ctx, 'M0 0 L4 -26 M0 0 L12 -22 M0 0 L-2 -26', null, '#B45309', 1);
  } else if (id === 'devi') {
    const w = Math.sin(t * 10) * 10;
    path(ctx, `M4 0 Q24 ${-14 + w} 40 ${w} Q56 ${14 - w} 70 ${w * 0.5} Q82 ${-8 + w} 92 ${4}`, null, '#E2E8F0', 2.5);
  }
  ctx.restore();
}

function drawHead(ctx, h, cx, cy) {
  const id = h.id;
  ctx.save(); ctx.translate(cx - 60, cy - 44);
  if (id === 'melati') {
    path(ctx, 'M43 50 Q42 26 60 26 Q78 26 77 50 L84 68 L36 68 Z', '#FEF3C7');
    path(ctx, 'M36 68 L84 68 L82 62 L38 62 Z', '#FACC15');
    ctx.fillStyle = h.skin; ctx.beginPath(); ctx.ellipse(60, 46, 10, 11, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    circle(ctx, 60, 44, 14, h.skin);
    path(ctx, 'M46 44 Q45 28 60 28 Q75 28 74 44 Q70 34 60 34 Q50 34 46 44 Z', '#111827');
  }
  if (id === 'bayu') {
    path(ctx, 'M44 38 L50 24 L62 20 L74 26 L78 38 Z', '#9A3412');
    path(ctx, 'M74 26 L86 14 L78 32 Z', '#9A3412');
    path(ctx, 'M44 38 L78 38', null, '#FACC15', 2.5);
    path(ctx, 'M52 26 L60 34 L68 24', null, '#FACC15', 1.5);
  } else if (id === 'weilong') {
    circle(ctx, 60, 25, 6, '#111827'); ctx.fillStyle = '#DC2626'; ctx.fillRect(56, 28, 8, 3);
  } else if (id === 'meilin') {
    circle(ctx, 47, 30, 6.5, '#111827'); circle(ctx, 73, 30, 6.5, '#111827'); circle(ctx, 73, 25, 2, '#F472B6');
  } else if (id === 'arjun') {
    ctx.fillStyle = '#DC2626'; ctx.fillRect(46, 36, 28, 4);
    path(ctx, 'M46 40 Q36 44 34 54', null, '#DC2626', 3);
    path(ctx, 'M54 54 Q60 58 66 54', null, '#111827', 2);
  } else if (id === 'devi') {
    circle(ctx, 60, 40, 1.6, '#DC2626'); circle(ctx, 73, 48, 1.8, '#FACC15');
  }
  path(ctx, 'M63 46 L67 45 M70 46 L73 46', null, '#111827', 2);
  ctx.restore();
}

// Gambar kecil hero untuk kad (canvas)
function renderHeroThumb(canvas, h) {
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const cw = canvas.clientWidth || canvas.width, ch = canvas.clientHeight || canvas.height;
  canvas.width = cw * dpr; canvas.height = ch * dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
  const s = Math.min(canvas.width / 140, canvas.height / 205);
  ctx.translate(canvas.width / 2 - 64 * s, canvas.height - 200 * s);
  ctx.scale(s, s);
  drawHero(ctx, h, POSES.idle, 0);
}
