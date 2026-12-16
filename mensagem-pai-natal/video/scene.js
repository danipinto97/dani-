(function () {
const W = 1080, H = 1920, PI = Math.PI, TAU = PI * 2;
const cv = document.getElementById('c'), X = cv.getContext('2d');
const D = window.DATA, FPS = D.fps;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, k) => a + (b - a) * k;
const ss = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function ew(k, t, ri = .35, ro = .45) {
  let w = 0;
  for (const e of D.ev) { if (e.k !== k) continue; const v = Math.min(ss(e.a - ri * .4, e.a + ri * .6, t), 1 - ss(e.b - ro * .5, e.b + ro * .5, t)); if (v > w) w = v; }
  return w;
}
const EV = k => D.ev.find(e => e.k === k);
function circlesPath(c, cs) { c.beginPath(); for (const [x, y, r] of cs) { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); } }
function cloud(c, cs, fill, line, lw) {
  circlesPath(c, cs);
  if (line) { c.lineWidth = lw * 2; c.strokeStyle = line; c.stroke(); }
  c.fillStyle = fill; c.fill();
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function poly(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); }

/* ------------------------------------------------------------------ fundo fixo */
const PAL = { x: 165, base: 1125 };
const SPIRES = [[62, 40, 905], [112, 58, 800], [165, 84, 690], [222, 58, 815], [270, 40, 915]];
const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
(function () {
  const c = bg.getContext('2d');
  let g = c.createLinearGradient(0, 0, 0, 1150);
  g.addColorStop(0, '#040b22'); g.addColorStop(.45, '#0d2050'); g.addColorStop(.8, '#1c3b74'); g.addColorStop(1, '#2f5590');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  g = c.createRadialGradient(860, 250, 60, 860, 250, 360); g.addColorStop(0, 'rgba(255,244,200,.32)'); g.addColorStop(1, 'rgba(255,244,200,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, 800);
  g = c.createRadialGradient(835, 222, 10, 860, 250, 92); g.addColorStop(0, '#fffbea'); g.addColorStop(1, '#f1dfa2');
  c.fillStyle = g; c.beginPath(); c.arc(860, 250, 90, 0, TAU); c.fill();
  c.fillStyle = 'rgba(200,178,110,.32)';
  [[828, 232, 17], [886, 276, 12], [872, 212, 8], [838, 288, 9], [900, 236, 6]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); });
  // montanhas
  const far = [[0, 1000], [90, 925], [200, 985], [330, 870], [450, 955], [560, 895], [690, 970], [800, 885], [930, 955], [1080, 895], [1080, 1400], [0, 1400]];
  c.fillStyle = '#34558e'; poly(c, far); c.fill();
  c.fillStyle = '#c7d9f1';
  [[90, 925], [330, 870], [560, 895], [800, 885], [1080, 895]].forEach(([x, y]) => { poly(c, [[x, y], [x + 34, y + 30], [x + 14, y + 24], [x, y + 34], [x - 14, y + 24], [x - 34, y + 30]]); c.fill(); });
  const near = [[0, 1075], [120, 1015], [260, 1070], [400, 1005], [540, 1062], [700, 995], [860, 1060], [980, 1015], [1080, 1050], [1080, 1400], [0, 1400]];
  c.fillStyle = '#5577b0'; poly(c, near); c.fill();
  // palácio de gelo (desenho original)
  g = c.createLinearGradient(0, 700, 0, 1130); g.addColorStop(0, '#f1fbff'); g.addColorStop(1, '#a7d1f1');
  for (const [x, w, top] of SPIRES) {
    const tip = top + w * 1.25;
    c.fillStyle = g; c.beginPath(); c.moveTo(x - w / 2, PAL.base); c.lineTo(x - w / 2, tip); c.lineTo(x, top); c.lineTo(x + w / 2, tip); c.lineTo(x + w / 2, PAL.base); c.closePath(); c.fill();
    c.fillStyle = 'rgba(70,130,200,.28)'; c.beginPath(); c.moveTo(x, top); c.lineTo(x + w / 2, tip); c.lineTo(x + w / 2, PAL.base); c.lineTo(x, PAL.base); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - w * .25, tip + 20); c.lineTo(x - w * .25, PAL.base - 30); c.stroke();
  }
  c.fillStyle = g; c.fillRect(30, 1040, 270, 90);
  c.fillStyle = 'rgba(70,130,200,.25)'; c.fillRect(165, 1040, 135, 90);
  c.fillStyle = '#3d68a8'; c.beginPath(); c.moveTo(140, 1128); c.lineTo(140, 1085); c.arc(165, 1085, 25, PI, 0); c.lineTo(190, 1128); c.closePath(); c.fill();
  // casa
  c.fillStyle = '#8f3a2e'; c.fillRect(850, 1010, 200, 150);
  c.fillStyle = '#6e2b22'; c.fillRect(985, 935, 34, 70);
  c.fillStyle = '#f5f9ff'; c.beginPath(); c.moveTo(830, 1022); c.lineTo(950, 925); c.lineTo(1070, 1022); c.quadraticCurveTo(950, 1002, 830, 1022); c.fill();
  c.fillStyle = '#f5f9ff'; rr(c, 980, 925, 44, 16, 8); c.fill();
  c.fillStyle = '#5b241c'; rr(c, 930, 1080, 40, 80, 6); c.fill();
  // chão com neve
  g = c.createLinearGradient(0, 1100, 0, 1700); g.addColorStop(0, '#e6f0fd'); g.addColorStop(1, '#a9c1e3');
  c.fillStyle = g; c.beginPath(); c.moveTo(0, 1130); c.quadraticCurveTo(300, 1095, 560, 1125); c.quadraticCurveTo(820, 1150, 1080, 1120); c.lineTo(1080, H); c.lineTo(0, H); c.fill();
  // pinheiros
  function pine(x, b, h) {
    c.fillStyle = '#5a3b2a'; c.fillRect(x - 8, b - h * .12, 16, h * .12);
    [[.08, .5, .34], [.32, .76, .27], [.56, 1, .19]].forEach(([bs, ap, hw]) => {
      const by = b - h * bs, ay = b - h * ap, w = h * hw;
      c.fillStyle = '#1f5a45'; c.beginPath(); c.moveTo(x - w, by); c.lineTo(x, ay); c.lineTo(x, by); c.fill();
      c.fillStyle = '#2c7457'; c.beginPath(); c.moveTo(x, ay); c.lineTo(x + w, by); c.lineTo(x, by); c.fill();
      c.fillStyle = '#eef5ff'; c.beginPath(); c.moveTo(x - w * .45, ay + (by - ay) * .45); c.lineTo(x, ay); c.lineTo(x + w * .45, ay + (by - ay) * .45); c.quadraticCurveTo(x, ay + (by - ay) * .55, x - w * .45, ay + (by - ay) * .45); c.fill();
    });
  }
  pine(42, 1215, 250); pine(1050, 1235, 230); pine(330, 1160, 120); pine(790, 1165, 110);
})();
const vig = document.createElement('canvas'); vig.width = W; vig.height = H;
(function () {
  const c = vig.getContext('2d');
  const g = c.createRadialGradient(540, 860, 380, 540, 960, 1250); g.addColorStop(0, 'rgba(0,0,10,0)'); g.addColorStop(1, 'rgba(0,4,20,.55)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
})();
// floco suave
const soft = document.createElement('canvas'); soft.width = soft.height = 32;
(function () { const c = soft.getContext('2d'); const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); })();
// floco de neve grande
const flakeImg = document.createElement('canvas'); flakeImg.width = flakeImg.height = 160;
(function () {
  const c = flakeImg.getContext('2d'); c.translate(80, 80);
  c.shadowColor = '#bfe6ff'; c.shadowBlur = 14; c.strokeStyle = '#ffffff'; c.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    c.save(); c.rotate(i * PI / 3);
    c.lineWidth = 7; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -60); c.stroke();
    c.lineWidth = 5;
    for (const [y, l] of [[-24, 16], [-42, 13]]) { c.beginPath(); c.moveTo(0, y); c.lineTo(-l, y - l); c.moveTo(0, y); c.lineTo(l, y - l); c.stroke(); }
    c.restore();
  }
  c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 9, 0, TAU); c.fill();
})();
// estrela brilhante
function sparkle(x, y, r, a) {
  X.save(); X.globalAlpha = a; X.translate(x, y); X.fillStyle = '#fffbe6';
  X.beginPath();
  for (let i = 0; i < 8; i++) { const rad = i % 2 ? r * .22 : r, an = i * PI / 4; X.lineTo(Math.cos(an) * rad, Math.sin(an) * rad); }
  X.closePath(); X.fill(); X.restore();
}

/* ------------------------------------------------------------------ elementos dinâmicos */
const STARS = (() => { const r = rng(5), a = []; for (let i = 0; i < 170; i++) { const x = r() * W, y = r() ** 1.4 * 860; if (Math.hypot(x - 860, y - 250) < 110) continue; a.push([x, y, .7 + r() * 1.9, r() * TAU, .6 + r() * 2.2]); } return a; })();
const SNOWB = (() => { const r = rng(9), a = []; for (let i = 0; i < 170; i++) a.push([r() * W, r() * H, 3 + r() * 6, 40 + r() * 60, r() * TAU, .3 + r() * .9, .4 + r() * .5]); return a; })();
const SNOWF = (() => { const r = rng(13), a = []; for (let i = 0; i < 34; i++) a.push([r() * W, r() * H, 12 + r() * 14, 120 + r() * 90, r() * TAU, .3 + r() * .6, .55 + r() * .35]); return a; })();
function snow(list, t, boost) {
  for (const [x0, y0, s, v, ph, fr, al] of list) {
    const x = ((x0 + t * 18 + Math.sin(t * fr + ph) * 30) % (W + 60) + W + 60) % (W + 60) - 30;
    const y = (y0 + t * v * boost) % (H + 60) - 30;
    X.globalAlpha = al; X.drawImage(soft, x - s / 2, y - s / 2, s, s);
  }
  X.globalAlpha = 1;
}
function aurora(t) {
  X.save(); X.globalCompositeOperation = 'lighter';
  for (const [base, ph, col, amp] of [[420, 0, '120,255,200', 1], [520, 2.1, '140,200,255', .8]]) {
    const g = X.createLinearGradient(0, base - 120, 0, base + 160);
    g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(.45, `rgba(${col},${.16 * amp})`); g.addColorStop(1, `rgba(${col},0)`);
    X.fillStyle = g; X.beginPath();
    for (let x = -40; x <= W + 40; x += 30) X.lineTo(x, base - 90 + Math.sin(x * .006 + t * .22 + ph) * 45 + Math.sin(x * .013 - t * .15) * 18);
    for (let x = W + 40; x >= -40; x -= 30) X.lineTo(x, base + 120 + Math.sin(x * .006 + t * .22 + ph + .6) * 45);
    X.closePath(); X.fill();
  }
  X.restore();
}
function palace(t, w) {
  // janelas
  const r = rng(3);
  for (const [x, wd, top] of SPIRES) {
    for (let k = 0; k < 2; k++) {
      const y = top + wd * 1.25 + 40 + k * 70; if (y > 1030) continue;
      const lit = w * (.75 + .25 * Math.sin(t * 3 + x));
      X.fillStyle = `rgba(${Math.round(lerp(70, 255, lit))},${Math.round(lerp(110, 214, lit))},${Math.round(lerp(170, 120, lit))},1)`;
      X.beginPath(); X.moveTo(x - 8, y + 26); X.lineTo(x - 8, y + 8); X.arc(x, y + 8, 8, PI, 0); X.lineTo(x + 8, y + 26); X.closePath(); X.fill();
    }
  }
  if (w <= 0.01) return;
  X.save(); X.globalCompositeOperation = 'lighter';
  const g = X.createRadialGradient(PAL.x, 900, 20, PAL.x, 900, 420); g.addColorStop(0, `rgba(170,225,255,${.55 * w})`); g.addColorStop(1, 'rgba(170,225,255,0)');
  X.fillStyle = g; X.fillRect(PAL.x - 420, 480, 840, 840);
  X.restore();
  for (const [x, , top] of SPIRES) sparkle(x, top - 6, 26 + 8 * Math.sin(t * 6 + x), w * (.7 + .3 * Math.sin(t * 5 + x)));
}
function house(t) {
  X.save(); X.globalCompositeOperation = 'lighter';
  const fl = .85 + .15 * Math.sin(t * 7) * Math.sin(t * 3.1);
  for (const x of [872, 990]) {
    const g = X.createRadialGradient(x + 22, 1055, 4, x + 22, 1055, 80); g.addColorStop(0, `rgba(255,190,90,${.45 * fl})`); g.addColorStop(1, 'rgba(255,190,90,0)');
    X.fillStyle = g; X.fillRect(x - 60, 975, 165, 165);
  }
  X.restore();
  for (const x of [872, 990]) { X.fillStyle = '#ffd27a'; X.fillRect(x, 1035, 44, 46); X.fillStyle = '#7a3a22'; X.fillRect(x + 20, 1035, 4, 46); X.fillRect(x, 1056, 44, 4); }
  for (let i = 0; i < 6; i++) {
    const a = (t * .3 + i / 6) % 1;
    X.globalAlpha = .13 * (1 - a) * ss(0, .1, a); X.fillStyle = '#dfe8f5';
    X.beginPath(); X.arc(1002 + Math.sin(a * 5 + i) * 16 + a * 40, 925 - a * 240, 12 + a * 34, 0, TAU); X.fill();
  }
  X.globalAlpha = 1;
}
function burst(t0, x, y, col, t, seed) {
  const age = t - t0; if (age < 0 || age > 2.3) return;
  const r = rng(seed), n = 70;
  X.save(); X.globalCompositeOperation = 'lighter';
  if (age < .3) { const g = X.createRadialGradient(x, y, 0, x, y, 170); g.addColorStop(0, `rgba(255,250,230,${.6 * (1 - age / .3)})`); g.addColorStop(1, 'rgba(255,250,230,0)'); X.fillStyle = g; X.fillRect(x - 170, y - 170, 340, 340); }
  X.strokeStyle = col; X.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const an = i / n * TAU + r() * .12, sp = 210 + r() * 200, k = 2.3;
    const P = a => { const d = sp * (1 - Math.exp(-k * a)) / k; return [x + Math.cos(an) * d, y + Math.sin(an) * d + 55 * a * a]; };
    const [px, py] = P(age), [qx, qy] = P(Math.max(0, age - .09));
    X.globalAlpha = clamp(1 - age / 2.3, 0, 1) * (.65 + .35 * Math.sin(age * 28 + i * 1.7));
    X.lineWidth = 6; X.beginPath(); X.moveTo(qx, qy); X.lineTo(px, py); X.stroke(); X.fillStyle = '#fff8e0'; X.beginPath(); X.arc(px, py, 3.2, 0, TAU); X.fill();
  }
  X.restore();
}
const FW = [[0, 300, 330, '#ffd166'], [.45, 800, 230, '#ff7eb6'], [.95, 540, 160, '#8fe3ff'], [1.5, 190, 520, '#b8ff8f'], [2.05, 880, 480, '#ffd166'], [2.7, 420, 280, '#ff9e6b'], [3.3, 690, 380, '#c9a7ff']];
const FWB = [[0, 230, 360, '#ffd166'], [.35, 850, 380, '#ff7eb6'], [.75, 540, 420, '#8fe3ff'], [1.3, 300, 470, '#c9a7ff'], [1.7, 780, 470, '#b8ff8f']];
function fireworks(t) {
  const e = EV('fireworks'); FW.forEach(([d, x, y, c], i) => burst(e.a + d, x, y, c, t, 100 + i));
  const b = EV('bell'); FWB.forEach(([d, x, y, c], i) => burst(b.a + d, x, y, c, t, 200 + i));
}
function flakes(t) {
  const w = ew('flakes', t, .8, 1.2); if (w <= 0.01) return;
  const e = EV('flakes'), a = t - e.a;
  for (let i = 0; i < 10; i++) {
    const an = i / 10 * TAU + a * .8, rx = 440, ry = 300;
    const x = 540 + Math.cos(an) * rx, y = 760 + Math.sin(an) * ry - 40 * Math.sin(a * 1.3 + i);
    const s = (70 + 40 * ((i * 7) % 3)) * (.85 + .15 * Math.sin(a * 3 + i));
    X.save(); X.globalAlpha = w * (.85 + .15 * Math.sin(a * 6 + i)); X.translate(x, y); X.rotate(a * (i % 2 ? 1 : -1) * .9 + i);
    X.drawImage(flakeImg, -s / 2, -s / 2, s, s); X.restore();
  }
}
function heart(x, y, s, col, a) {
  X.save(); X.globalAlpha = a; X.translate(x, y); X.scale(s, s); X.fillStyle = col;
  X.beginPath(); X.moveTo(0, 10); X.bezierCurveTo(-14, 0, -14, -14, 0, -7); X.bezierCurveTo(14, -14, 14, 0, 0, 10); X.fill(); X.restore();
}
function hearts(t) {
  const w = ew('family', t, .8, 1); if (w <= 0.01) return;
  const e = EV('family');
  for (let i = 0; i < 16; i++) {
    const a = ((t - e.a) * .32 + i / 16) % 1, side = i % 2 ? 1 : -1;
    const x = 540 + side * (330 + 90 * Math.sin(i * 2.3)) + Math.sin(a * 9 + i) * 26, y = 1500 - a * 1050;
    heart(x, y, 2.4 + (i % 3) * .7, i % 3 ? '#ff6b8a' : '#ffb3c6', w * Math.sin(a * PI) * .9);
  }
}
function deer(x, y, ph, col) {
  X.save(); X.translate(x, y); X.fillStyle = col; X.strokeStyle = col; X.lineCap = 'round';
  X.beginPath(); X.ellipse(0, 0, 26, 11, -.05, 0, TAU); X.fill();
  X.lineWidth = 7; X.beginPath(); X.moveTo(-18, -4); X.lineTo(-30, -20); X.stroke();
  X.beginPath(); X.ellipse(-35, -23, 10, 6, -.3, 0, TAU); X.fill();
  X.lineWidth = 3; X.beginPath(); X.moveTo(-31, -28); X.lineTo(-28, -42); X.lineTo(-22, -46); X.moveTo(-28, -38); X.lineTo(-36, -44); X.stroke();
  X.lineWidth = 4;
  const L = [[-16, 0], [-10, .6], [14, 2.2], [20, 2.8]];
  for (const [lx, o] of L) { const s = Math.sin(ph + o) * .7; X.beginPath(); X.moveTo(lx, 6); X.lineTo(lx + Math.sin(s) * 18, 6 + Math.cos(s) * 18); X.stroke(); }
  X.restore();
}
function sleigh(t) {
  const e = EV('sleigh'), a = t - e.a; if (a < 0 || a > e.b - e.a) return;
  const P = a => [1250 - a * 215, 245 + 45 * Math.sin(a * .7) - a * 5];
  const [x, y] = P(a), col = '#ffe3a3';
  X.save(); X.globalCompositeOperation = 'lighter';
  for (let k = 1; k < 40; k++) { const [px, py] = P(a - k * .05); sparkle(px + 30 + Math.sin(k * 3.1) * 10, py + 12 + Math.cos(k * 2.3) * 10, 9 * (1 - k / 40), .8 * (1 - k / 40)); }
  const g = X.createRadialGradient(x - 120, y, 10, x - 120, y, 260); g.addColorStop(0, 'rgba(255,220,150,.25)'); g.addColorStop(1, 'rgba(255,220,150,0)'); X.fillStyle = g; X.fillRect(x - 380, y - 260, 520, 520);
  X.restore();
  X.save(); X.shadowColor = 'rgba(255,214,120,.9)'; X.shadowBlur = 16;
  for (let i = 0; i < 4; i++) deer(x - 120 - i * 72, y - 8 + Math.sin(a * 9 + i) * 4, a * 11 + i * 1.3, col);
  X.strokeStyle = col; X.lineWidth = 2; X.beginPath(); X.moveTo(x - 30, y - 5); X.lineTo(x - 110, y - 10); X.stroke();
  X.fillStyle = col; X.beginPath(); X.moveTo(x - 40, y - 2); X.quadraticCurveTo(x - 36, y + 26, x + 10, y + 26); X.lineTo(x + 50, y + 26); X.lineTo(x + 56, y - 22); X.quadraticCurveTo(x + 40, y - 8, x + 20, y - 4); X.closePath(); X.fill();
  X.lineWidth = 4; X.strokeStyle = col; X.beginPath(); X.moveTo(x - 54, y + 22); X.quadraticCurveTo(x - 52, y + 36, x - 30, y + 36); X.lineTo(x + 64, y + 36); X.stroke();
  X.fillStyle = col; X.beginPath(); X.arc(x + 22, y - 20, 13, 0, TAU); X.fill(); X.beginPath(); X.moveTo(x + 12, y - 28); X.lineTo(x + 36, y - 30); X.lineTo(x + 40, y - 52); X.closePath(); X.fill();
  X.restore();
}

/* ------------------------------------------------------------------ Pai Natal */
const FURG = (y0, y1) => { const g = X.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#dbe4f0'); return g; };
const FUR_LINE = '#b9c6d8';
function bodyPath() {
  X.beginPath(); X.moveTo(-215, 175);
  X.bezierCurveTo(-300, 180, -345, 250, -362, 360);
  X.bezierCurveTo(-402, 520, -442, 700, -428, 880);
  X.bezierCurveTo(-418, 1020, -392, 1150, -382, 1420);
  X.lineTo(382, 1420);
  X.bezierCurveTo(392, 1150, 418, 1020, 428, 880);
  X.bezierCurveTo(442, 700, 402, 520, 362, 360);
  X.bezierCurveTo(345, 250, 300, 180, 215, 175); X.closePath();
}
function drawBody(S) {
  const g = X.createRadialGradient(-70, 560, 40, 0, 700, 560);
  g.addColorStop(0, '#ea4450'); g.addColorStop(.55, '#c92533'); g.addColorStop(1, '#7e111d');
  bodyPath(); X.fillStyle = g; X.fill(); X.lineWidth = 6; X.strokeStyle = '#650c16'; X.stroke();
  X.save(); bodyPath(); X.clip();
  const band = []; for (let y = 300; y <= 1420; y += 36) band.push([-26, y, 32], [26, y + 18, 32]);
  cloud(X, band, FURG(300, 1300), FUR_LINE, 2.5);
  X.beginPath(); X.moveTo(-470, 700); X.quadraticCurveTo(0, 772, 470, 700); X.lineTo(470, 784); X.quadraticCurveTo(0, 856, -470, 784); X.closePath();
  X.fillStyle = '#1c1920'; X.fill();
  X.strokeStyle = 'rgba(255,255,255,.10)'; X.lineWidth = 8; X.beginPath(); X.moveTo(-470, 712); X.quadraticCurveTo(0, 784, 470, 712); X.stroke();
  X.restore();
  X.lineWidth = 17; X.strokeStyle = '#f1bf4a'; rr(X, -64, 724, 128, 108, 16); X.stroke();
  X.lineWidth = 4; X.strokeStyle = '#b8862a'; rr(X, -74, 714, 148, 128, 22); X.stroke();
  const col = []; for (let a = -1; a <= 1.001; a += .125) col.push([a * 250, 205 + (1 - a * a) * 70, 42]);
  cloud(X, col, FURG(160, 320), FUR_LINE, 3);
}
function ik(S0, Hd, side) {
  const L1 = 232, L2 = 222; const dx = Hd[0] - S0[0], dy = Hd[1] - S0[1]; const d = Math.hypot(dx, dy) || 1;
  const dd = clamp(d, Math.abs(L1 - L2) + 6, L1 + L2 - 2);
  const a = Math.atan2(dy, dx), b = Math.acos(clamp((L1 * L1 + dd * dd - L2 * L2) / (2 * L1 * dd), -1, 1));
  const e1 = [S0[0] + L1 * Math.cos(a + b), S0[1] + L1 * Math.sin(a + b)], e2 = [S0[0] + L1 * Math.cos(a - b), S0[1] + L1 * Math.sin(a - b)];
  const E = side < 0 ? (e1[0] < e2[0] ? e1 : e2) : (e1[0] > e2[0] ? e1 : e2);
  const Hn = [S0[0] + dx / d * dd, S0[1] + dy / d * dd];
  return { S: S0, E, H: Hn };
}
function sleeve(A) {
  X.lineCap = 'round'; X.lineJoin = 'round';
  const path = () => { X.beginPath(); X.moveTo(A.S[0], A.S[1]); X.quadraticCurveTo(A.E[0], A.E[1], A.H[0], A.H[1]); };
  path(); X.lineWidth = 120; X.strokeStyle = '#650c16'; X.stroke();
  X.lineWidth = 108; X.strokeStyle = '#cf2b38'; X.stroke();
  X.save(); X.translate(-8, -12); path(); X.lineWidth = 30; X.strokeStyle = 'rgba(255,140,140,.2)'; X.stroke(); X.restore();
}
function glove(x, y, ang, pose, mir) {
  X.save(); X.translate(x, y); X.rotate(ang); if (mir) X.scale(1, -1);
  const shapes = [];
  shapes.push(c => c.ellipse(6, -34, 15, 25, -.75, 0, TAU));
  if (pose === 'point') shapes.push(c => { c.moveTo(78, -14); c.arc(78, -6, 13, -PI / 2, PI / 2); c.lineTo(30, 7); c.lineTo(30, -19); c.closePath(); });
  if (pose === 'open') for (let i = 0; i < 4; i++) { const an = -.55 + i * .36; shapes.push(c => { const ex = 24 + Math.cos(an) * 56, ey = 4 + Math.sin(an) * 56; c.moveTo(ex + 13, ey); c.arc(ex, ey, 13, 0, TAU); c.moveTo(24, 4); c.lineTo(ex, ey); }); }
  shapes.push(c => c.ellipse(20, 4, pose === 'point' ? 40 : 46, 40, 0, 0, TAU));
  X.beginPath(); for (const s of shapes) { s(X); } X.lineWidth = 10; X.strokeStyle = '#a7b1c2'; X.lineJoin = 'round'; X.stroke();
  if (pose === 'open') { X.lineWidth = 26; X.strokeStyle = '#f7f8fb'; X.lineCap = 'round'; X.beginPath(); for (let i = 0; i < 4; i++) { const an = -.55 + i * .36; X.moveTo(24, 4); X.lineTo(24 + Math.cos(an) * 56, 4 + Math.sin(an) * 56); } X.stroke(); }
  X.fillStyle = '#f7f8fb'; X.beginPath(); for (const s of shapes) { s(X); } X.fill();
  if (pose === 'mitt') { X.strokeStyle = '#c9d1dd'; X.lineWidth = 3; X.beginPath(); X.moveTo(40, -14); X.lineTo(62, -16); X.moveTo(42, 4); X.lineTo(66, 4); X.moveTo(40, 22); X.lineTo(62, 24); X.stroke(); }
  X.restore();
}
function fore(A) {
  sleeve(A);
  const dx = A.H[0] - A.E[0], dy = A.H[1] - A.E[1], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
  const ang = Math.atan2(uy, ux) + A.rot;
  glove(A.H[0] + ux * 30, A.H[1] + uy * 30, ang, A.pose, A.side < 0);
  const cs = []; for (let k = -2; k <= 2; k++) cs.push([A.H[0] - ux * 6 + -uy * k * 26, A.H[1] - uy * 6 + ux * k * 26, 27]);
  cloud(X, cs, FURG(A.H[1] - 60, A.H[1] + 60), FUR_LINE, 2.5);
}
function eyes(S, fx) {
  for (const s of [-1, 1]) {
    const x = s * 56 + fx * 1.15 + S.gaze * 6, y = -30;
    if (S.happy > .5) {
      X.lineWidth = 7.5; X.lineCap = 'round'; X.strokeStyle = '#3a2321'; X.beginPath(); X.arc(x, y + 10, 18, PI * 1.13, PI * 1.87); X.stroke();
      continue;
    }
    const lid = clamp(.22 - .2 * S.wide + .72 * S.blink, 0, 1), rx = 23, ry = 26;
    X.save(); X.beginPath(); X.ellipse(x, y, rx, ry, 0, 0, TAU); X.clip();
    X.fillStyle = '#ffffff'; X.fillRect(x - 30, y - 30, 60, 60);
    const px = x + S.gaze * 5;
    X.fillStyle = '#4a7bb5'; X.beginPath(); X.arc(px, y + 4, 14, 0, TAU); X.fill();
    X.fillStyle = '#1a1416'; X.beginPath(); X.arc(px, y + 4, 8, 0, TAU); X.fill();
    X.fillStyle = '#fff'; X.beginPath(); X.arc(px - 5, y - 1, 4.2, 0, TAU); X.fill();
    const ly = y - ry + 2 * ry * lid;
    X.fillStyle = '#f2c2a1'; X.beginPath(); X.moveTo(x - 30, y - 30); X.lineTo(x + 30, y - 30); X.lineTo(x + 30, ly + 6); X.quadraticCurveTo(x, ly - 9, x - 30, ly + 6); X.closePath(); X.fill();
    X.lineWidth = 5; X.strokeStyle = '#6b3d30'; X.beginPath(); X.moveTo(x - 30, ly + 6); X.quadraticCurveTo(x, ly - 9, x + 30, ly + 6); X.stroke();
    X.fillStyle = '#f6cdb0'; X.beginPath(); X.moveTo(x - 30, y + 30); X.lineTo(x - 30, y + 20); X.quadraticCurveTo(x, y + 9, x + 30, y + 20); X.lineTo(x + 30, y + 30); X.closePath(); X.fill();
    X.restore();
    X.lineWidth = 2.5; X.strokeStyle = 'rgba(150,95,75,.6)'; X.beginPath(); X.ellipse(x, y, rx, ry, 0, PI * .1, PI * .9); X.stroke();
  }
}
const STRANDS = (() => { const r = rng(21), a = []; for (let i = 0; i < 26; i++) { const x = (r() - .5) * 300, y = 110 + r() * 200; if (Math.abs(x) > 160 - (y - 110) * .45) continue; a.push([x, y, (r() - .5) * .6, 20 + r() * 22]); } return a; })();
function beard(jaw, fx) {
  const J = y => y + jaw * clamp((y - 50) / 250, 0, 1);
  const P = [[-166, -62, 40], [-182, -12, 46], [-186, 48, 50], [-178, 112, 54], [-152, 176, 56], [-112, 236, 58], [-60, 282, 58], [0, 300, 60], [60, 282, 58], [112, 236, 58], [152, 176, 56], [178, 112, 54], [186, 48, 50], [182, -12, 46], [166, -62, 40]];
  const top = [[-128, 26, 30], [-92, 50, 30], [-48, 66, 28], [0, 72, 26], [48, 66, 28], [92, 50, 30], [128, 26, 30]];
  const cs = P.concat(top).map(([x, y, r]) => [x + fx * .45, J(y), r]);
  const inner = [[-160, -40], [-140, 18], [-100, 50], [-50, 66], [0, 70], [50, 66], [100, 50], [140, 18], [160, -40], [180, 40], [150, 180], [60, 280], [0, 300], [-60, 280], [-150, 180], [-180, 40]].map(([x, y]) => [x + fx * .45, J(y)]);
  circlesPath(X, cs); X.moveTo(inner[0][0], inner[0][1]); for (const p of inner) X.lineTo(p[0], p[1]); X.closePath();
  X.lineWidth = 7; X.strokeStyle = FUR_LINE; X.stroke();
  X.fillStyle = FURG(-60, 340); X.fill();
  X.strokeStyle = 'rgba(165,182,205,.5)'; X.lineWidth = 4; X.lineCap = 'round';
  X.beginPath(); for (const [x, y, c, l] of STRANDS) { const yy = J(y); X.moveTo(x + fx * .45, yy); X.quadraticCurveTo(x + fx * .45 + c * 30, yy + l * .5, x + fx * .45 + c * 10, yy + l); } X.stroke();
}
function mouth(mo, mw, jaw, fx) {
  const cx = fx * .6, cy = 106 + jaw * .4, hw = 25 + 17 * mw - 5 * (1 - mw), hh = 3 + 34 * mo;
  if (mo < .06) { X.strokeStyle = '#9a4440'; X.lineWidth = 6; X.lineCap = 'round'; X.beginPath(); X.moveTo(cx - hw * .8, cy + 6); X.quadraticCurveTo(cx, cy + 16, cx + hw * .8, cy + 6); X.stroke(); return; }
  const my = cy + hh * .35;
  X.save(); X.beginPath(); X.ellipse(cx, my, hw, hh, 0, 0, TAU); X.fillStyle = '#4a1215'; X.fill(); X.clip();
  X.fillStyle = '#d6606a'; X.beginPath(); X.ellipse(cx, my + hh * .95, hw * .72, hh * .62, 0, 0, TAU); X.fill();
  X.fillStyle = '#fbfbfb'; X.fillRect(cx - hw, my - hh - 2, hw * 2, Math.min(13, hh * .42));
  X.restore();
  X.lineWidth = 5; X.strokeStyle = '#b4544f'; X.beginPath(); X.ellipse(cx, my, hw, hh, 0, 0, TAU); X.stroke();
}
function mustache(mo, fx, wig) {
  const up = mo * 7, L = [[26, 74, 34], [62, 80, 32], [98, 76, 27], [128, 64, 21], [148, 48, 15], [160, 34, 10]];
  const cs = []; for (const s of [-1, 1]) for (const [x, y, r] of L) cs.push([s * x + fx * .85, y - up - (x > 90 ? wig * 7 : 0) - (x > 140 ? 4 : 0), r]);
  cloud(X, cs, FURG(30, 115), FUR_LINE, 3);
}
function nose(fx) {
  const x = fx * .95, y = 30;
  const g = X.createRadialGradient(x - 10, y - 12, 3, x, y, 34); g.addColorStop(0, '#ffc2b3'); g.addColorStop(.6, '#eb8c80'); g.addColorStop(1, '#cc6a63');
  X.fillStyle = g; X.beginPath(); X.ellipse(x, y, 32, 28, 0, 0, TAU); X.fill();
  X.fillStyle = 'rgba(255,255,255,.7)'; X.beginPath(); X.ellipse(x - 11, y - 11, 8, 5, -.5, 0, TAU); X.fill();
}
function hat(t, S) {
  const sw = S.hatSway, tx = 252 + sw * 16, ty = -240 + Math.abs(sw) * 5;
  const g = X.createLinearGradient(-170, -380, 250, -140); g.addColorStop(0, '#ea4651'); g.addColorStop(1, '#b51b29');
  X.fillStyle = g; X.beginPath(); X.moveTo(-170, -140);
  X.bezierCurveTo(-168, -300, -40, -392, 110, -374);
  X.bezierCurveTo(196, -362, tx - 8, ty - 74, tx, ty);
  X.bezierCurveTo(tx - 34, ty - 12, 196, -292, 162, -262);
  X.bezierCurveTo(168, -220, 172, -180, 172, -140); X.closePath(); X.fill();
  X.lineWidth = 6; X.strokeStyle = '#740f1a'; X.stroke();
  X.strokeStyle = 'rgba(110,10,20,.3)'; X.lineWidth = 12; X.lineCap = 'round'; X.beginPath(); X.moveTo(-70, -320); X.quadraticCurveTo(50, -300, 158, -296); X.stroke();
  X.strokeStyle = 'rgba(255,170,170,.25)'; X.lineWidth = 16; X.beginPath(); X.moveTo(-120, -200); X.quadraticCurveTo(-110, -310, -10, -355); X.stroke();
  const br = []; for (let x = -184; x <= 184; x += 30.6) br.push([x, -140 + Math.sin(x * .07) * 3, 36]);
  cloud(X, br, FURG(-180, -100), FUR_LINE, 3);
  cloud(X, [[tx + 8, ty + 10, 42]], FURG(ty - 30, ty + 50), FUR_LINE, 3);
}
function drawHead(t, S) {
  const fx = S.turn * 18, jaw = S.mo * 17;
  cloud(X, [[-158, -96, 40], [-176, -52, 40], [-180, -2, 38], [158, -96, 40], [176, -52, 40], [180, -2, 38]], FURG(-140, 40), FUR_LINE, 3);
  X.fillStyle = '#efbb98'; X.beginPath(); X.arc(-150 + fx * .2, -14, 27, 0, TAU); X.arc(150 + fx * .2, -14, 27, 0, TAU); X.fill();
  let g = X.createRadialGradient(-30 + fx, -80, 20, fx * .3, -10, 200); g.addColorStop(0, '#fde3ce'); g.addColorStop(1, '#efb994');
  X.fillStyle = g; X.beginPath(); X.ellipse(fx * .4, -16, 148, 160, 0, 0, TAU); X.fill();
  for (const s of [-1, 1]) {
    const cx = s * 92 + fx, cg = X.createRadialGradient(cx, 30, 0, cx, 30, 58); cg.addColorStop(0, 'rgba(242,108,112,.55)'); cg.addColorStop(1, 'rgba(242,108,112,0)');
    X.fillStyle = cg; X.fillRect(cx - 58, -28, 116, 116);
  }
  eyes(S, fx);
  for (const s of [-1, 1]) {
    const lift = S.brow * 15 + (s < 0 ? S.browL : 0) * 10, by = -86 - lift, x0 = fx * 1.1;
    cloud(X, [[s * 32 + x0, by + 1, 13], [s * 56 + x0, by - 3, 17], [s * 82 + x0, by + 9, 14]], FURG(by - 20, by + 20), FUR_LINE, 2.5);
  }
  beard(jaw, fx);
  mouth(S.mo, S.mw, jaw, fx);
  mustache(S.mo, fx, S.wig);
  nose(fx);
  hat(t, S);
}

let BL = null;
function blinkAt(t) {
  if (!BL) { BL = []; const r = rng(77); let x = 1.2; while (x < D.dur + 5) { BL.push(x); x += 2.4 + r() * 2.6; } }
  let b = 0; for (const tb of BL) { const d = Math.abs(t - tb); if (d < .09) b = Math.max(b, 1 - d / .09); }
  return b;
}
function state(t, f) {
  const S = {};
  S.mo = D.mo[f] || 0; S.mw = D.mw[f] ?? .5;
  const wl = ew('laugh', t, .25, .4), ww = ew('whisper', t, .55, .6), we = ew('excited', t, .4, .7), wh = ew('hug', t, .45, .5),
    wp = ew('point', t, .4, .5), wk = ew('look', t, .5, .6), wv = ew('wave', t, .6, .5), wf = ew('family', t, .7, .7);
  const bounce = Math.abs(Math.sin(t * PI * 5.2));
  S.sc = .92 * (1 + .006 * Math.sin(t * 1.7)) * (1 + .07 * ww + .03 * we) * (1 + .015 * ss(0, D.dur, t));
  S.dx = 0; S.dy = -wl * bounce * 14 + 34 * ww - we * 8 * Math.abs(Math.sin(t * 8));
  S.rot = wl * .018 * Math.sin(t * 10) + wh * .05 * Math.sin(t * 4.5);
  S.tilt = .025 * Math.sin(t * .8) + .012 * Math.sin(t * 2.3 + 1) - .08 * ww + .05 * wk - .04 * wl * (1 - we) + .04 * wf;
  S.hx = 0; S.hy = -S.mo * 5 + 3 * Math.sin(t * 1.1);
  S.turn = .9 * wk - .35 * ww;
  S.gaze = .25 * Math.sin(t * .37) * Math.sin(t * .23) + 1.2 * wk - 1.1 * ww;
  S.happy = Math.max(wl, wh, wf * .0);
  S.wide = we; S.brow = we + .35 * wp + .45 * ww; S.browL = .6 * wp; S.worry = 0;
  S.blink = blinkAt(t);
  S.hatSway = Math.sin(t * 1.6) * .5 + wl * Math.sin(t * PI * 5.2) * .8 + we * Math.sin(t * 8) * .6;
  S.wig = wl * Math.sin(t * 28);
  // braços
  const RL = [-282 + 8 * Math.sin(t * 1.2), 640 + 6 * Math.sin(t * 1.5)], RR = [282 + 8 * Math.sin(t * 1.3 + 1), 640 + 6 * Math.sin(t * 1.4 + 2)];
  const wla = wl * (1 - we), shake = Math.sin(t * 22) * 8;
  const L = [[wla, [-160, 640 - bounce * 10], 'mitt', .3], [ww, [-188, 112], 'mitt', -.25], [we, [-388, -110 + shake], 'open', 0], [wh, [138, 325], 'mitt', 0],
    [wp, [-330 + Math.sin(t * 9) * 14, -40], 'point', -.15], [wf, [-58, 430], 'mitt', .4]];
  const R = [[wla, [160, 640 - bounce * 10], 'mitt', -.3], [we, [388, -110 - shake], 'open', 0], [wh, [-138, 300], 'mitt', 0],
    [wk, [430, 160], 'point', 0], [wv, [372, -86], 'open', Math.sin(t * 9) * .45], [wf, [58, 430], 'mitt', -.4]];
  S.arms = { L: blend(RL, L, -1), R: blend(RR, R, 1) };
  return S;
}
function blend(rest, list, side) {
  let sw = 0; for (const [w] of list) sw += w;
  const k = sw > 1 ? 1 / sw : 1, rw = 1 - Math.min(1, sw);
  let x = rest[0] * rw, y = rest[1] * rw, rot = 0, best = 'mitt', bw = 0;
  for (const [w, p, pose, r] of list) { x += p[0] * w * k; y += p[1] * w * k; rot += r * w * k; if (w > bw) { bw = w; best = pose; } }
  const A = ik([side * 245, 238], [x, y], side);
  A.pose = bw > .55 ? best : 'mitt'; A.rot = rot; A.side = side;
  return A;
}
function santa(t, S) {
  X.save();
  X.translate(540 + S.dx, 800 + S.dy); X.scale(S.sc, S.sc); X.rotate(S.rot);
  drawBody(S);
  X.save(); X.translate(0, 180); X.rotate(S.tilt); X.translate(S.hx, -180 + S.hy); X.scale(1.09, 1.09);
  drawHead(t, S);
  X.restore();
  fore(S.arms.L); fore(S.arms.R);
  X.restore();
}

/* ------------------------------------------------------------------ texto */
const capCache = new Map();
function layoutCap(c) {
  if (capCache.has(c)) return capCache.get(c);
  X.font = "800 58px Nunito"; const sp = X.measureText(' ').width;
  const lines = [[]]; let lw = 0;
  for (const w of c.w) {
    const ww = X.measureText(w[0]).width;
    if (lines[lines.length - 1].length && lw + sp + ww > 880) { lines.push([]); lw = 0; }
    const L = lines[lines.length - 1]; L.push({ w: w[0], st: w[1], en: w[2], wd: ww }); lw += (L.length > 1 ? sp : 0) + ww;
  }
  const out = { lines, sp }; capCache.set(c, out); return out;
}
function captions(t) {
  let c = null; for (const k of D.caps) if (t >= k.a - .15) c = k; if (!c || t >= c.b + .15) return;
  const al = Math.min(ss(c.a - .15, c.a + .05, t), 1 - ss(c.b - .05, c.b + .15, t));
  const { lines, sp } = layoutCap(c), LH = 74, h = lines.length * LH + 46, y0 = 1858 - h;
  X.save(); X.globalAlpha = al;
  rr(X, 54, y0, 972, h, 38); X.fillStyle = 'rgba(8,18,48,.78)'; X.fill(); X.lineWidth = 2; X.strokeStyle = 'rgba(255,255,255,.16)'; X.stroke();
  X.font = "800 58px Nunito"; X.textBaseline = 'middle';
  lines.forEach((L, i) => {
    let w = 0; L.forEach((o, j) => { w += o.wd + (j ? sp : 0); });
    let x = 540 - w / 2; const y = y0 + 23 + LH * i + LH / 2;
    for (const o of L) {
      X.fillStyle = t >= o.en ? '#ffffff' : t >= o.st - .02 ? '#ffd166' : 'rgba(255,255,255,.5)';
      X.fillText(o.w, x, y); x += o.wd + sp;
    }
  });
  X.restore();
}
function glowText(txt, x, y, size, a, col) {
  X.save(); X.globalAlpha = a; X.textAlign = 'center'; X.textBaseline = 'middle';
  X.font = `700 ${size}px 'Mountains of Christmas'`;
  X.shadowColor = 'rgba(255,230,160,.8)'; X.shadowBlur = 26; X.fillStyle = col; X.fillText(txt, x, y);
  X.shadowBlur = 0; X.lineWidth = 3; X.strokeStyle = 'rgba(60,20,10,.35)'; X.strokeText(txt, x, y); X.fillText(txt, x, y);
  X.restore();
}
function titles(t) {
  const a = ss(.3, 1.1, t) * (1 - ss(4.4, 5.4, t));
  if (a > 0) { glowText('Uma mensagem do', 540, 150, 92, a, '#ffffff'); glowText('Pai Natal para a Alice', 540, 255, 92, a, '#ffe6a6'); }
  const e = EV('endtitle'), k = t - e.a;
  if (k > 0) {
    const s = 1 + .25 * (1 - ss(0, .5, k)) * Math.cos(k * 14) * (1 - ss(0, .6, k));
    X.save(); X.translate(540, 210); X.scale(s, s); glowText('Feliz Natal, Alice!', 0, 0, 120, ss(0, .4, k), '#fff3c4'); X.restore();
    const r = rng(9);
    for (let i = 0; i < 14; i++) { const x = 90 + r() * 900, y = 120 + r() * 200, ph = r() * TAU; sparkle(x, y, 10 + 10 * r(), ss(0, .6, k) * Math.max(0, Math.sin(t * 4 + ph))); }
  }
}

/* ------------------------------------------------------------------ imagem */
window.renderFrame = function (f) {
  const t = f / FPS;
  X.setTransform(1, 0, 0, 1, 0, 0); X.globalAlpha = 1; X.globalCompositeOperation = 'source-over';
  X.drawImage(bg, 0, 0);
  for (const [x, y, r, ph, sp] of STARS) { X.globalAlpha = .45 + .55 * Math.abs(Math.sin(t * sp * .6 + ph)); X.fillStyle = '#fff'; X.beginPath(); X.arc(x, y, r, 0, TAU); X.fill(); }
  X.globalAlpha = 1;
  aurora(t);
  fireworks(t);
  sleigh(t);
  palace(t, Math.max(ew('palace', t, .5, 1.2), ew('castle', t, .5, 1.2)));
  house(t);
  const boost = 1 + 1.5 * ew('flakes', t, 1, 1.5);
  snow(SNOWB, t, boost);
  const g = X.createRadialGradient(540, 980, 50, 540, 980, 640); g.addColorStop(0, 'rgba(255,214,160,.16)'); g.addColorStop(1, 'rgba(255,214,160,0)');
  X.fillStyle = g; X.fillRect(0, 300, W, 1400);
  const S = state(t, f);
  santa(t, S);
  hearts(t);
  flakes(t);
  snow(SNOWF, t, boost);
  X.drawImage(vig, 0, 0);
  titles(t);
  captions(t);
  const fade = Math.max(1 - ss(0, .7, t), ss(D.dur - 1.3, D.dur - .1, t));
  if (fade > 0) { X.globalAlpha = fade; X.fillStyle = '#000'; X.fillRect(0, 0, W, H); X.globalAlpha = 1; }
};
window.grab = (q) => cv.toDataURL('image/jpeg', q || .92).slice(23);
})();
