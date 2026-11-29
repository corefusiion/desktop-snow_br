'use strict';
// Симулация върху един екран: сезони, валеж, натрупване по прозорците и дръвчетата.
// Всички координати са в DIP спрямо екрана.

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
let W = 0, H = 0;
function resize() {
  const dpr = window.devicePixelRatio || 1;
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// ---------- Seasonи и материали ----------
const CW = 4;            // ширина на колона в натрупването
const SWEEP_R = 26;      // радиус на ръкавицата
const MAX_BITS = 1800;

const MAT = {
  snow:  { cap: 30, capTb: 18, dep: 1.35, colors: ['#ffffff'] },
  leaf:  { cap: 16, capTb: 12, dep: 1.6,  colors: ['#e8a33d', '#d9622b', '#c23b22', '#f2c14e', '#b5612a', '#e07b39', '#9c3d1c'] },
  petal: { cap: 7,  capTb: 6,  dep: 0.9,  colors: ['#f8c8dc', '#f4a7c3', '#fde2ec', '#ffffff', '#f7b6cf'] },
};

const SEASONS = {
  winter: { mat: 'snow',  kind: 'flake', count: { light: 45, steady: 115, flurry: 270 }, name: 'Winter' },
  spring: { mat: 'petal', kind: 'petal', count: { light: 14, steady: 34,  flurry: 80 },  name: 'Spring' },
  summer: { mat: null,    kind: 'fluff', count: { light: 8,  steady: 18,  flurry: 40 },  name: 'Summer' },
  autumn: { mat: 'leaf',  kind: 'leaf',  count: { light: 12, steady: 30,  flurry: 75 },  name: 'Autumn' },
};
const SPEED_MUL = { light: 0.85, steady: 1, flurry: 1.35 };

function seasonByDate(d = new Date()) {
  const m = d.getMonth();
  return m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
}

// ---------- Състояние ----------
let settings = {
  paused: false, fall: 'steady', tool: 'glove', wind: { x: 0, y: 0 }, digger: true, trees: true, season: 'winter',
  sizes: { winter: 1, spring: 1, summer: 1, autumn: 1 }, rain: false, lightning: false, thunder: false,
  throwEvery: 'sometimes',
};
const PRIMARY = new URLSearchParams(location.search).get('primary') === '1'; // само основният екран пуска звук
let season = 'winter';
let wins = [];
let ctrl = false, fullscreen = false;
const cur = { x: -1e4, y: -1e4, px: -1e4, py: -1e4, vx: 0, vy: 0, has: false };
const mouse = { x: 0, y: 0, vx: 0, vy: 0 };
const piles = new Map();
let pileList = [];       // сортирани по z (най-горният прозорец първи)
let fallers = [];        // падащи снежинки / листа / цветчета / пух
let bits = [];           // разпилян материал (от метене, падане)
let balls = [];          // снежни топки и купчинки
let trees = [];
let butterflies = [];
let held = null;
let drag = null;         // { kind: 'ball'|'digger', obj }
let wantMouse = false;
let lastStatus = 0;

const mat = () => SEASONS[season].mat;
const matCfg = () => MAT[mat()] || MAT.snow;

let lastSize = 1;
window.snow.on('settings', s => {
  settings = { ...settings, ...s };
  checkSeason();
  if (sizeMul() !== lastSize) { lastSize = sizeMul(); fallers = []; } // нов размер → нови частици
});
function sizeMul() {
  const v = settings.sizes && settings.sizes[season];
  return v > 0 ? Math.min(3, Math.max(0.5, v)) : 1;
}
window.snow.on('cursor', p => { cur.x = p.x; cur.y = p.y; cur.has = true; });
window.snow.on('clear', () => clearAll());
window.snow.on('state', s => {
  wins = s.wins;
  ctrl = s.ctrl;
  fullscreen = s.fs;
  syncPiles();
});

function status(text) {
  const now = performance.now();
  if (now - lastStatus < 1500) return;
  lastStatus = now;
  window.snow.status(text);
}

const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[(Math.random() * arr.length) | 0];
function hash(n) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return (n ^ (n >>> 16)) >>> 0;
}
function strHash(s) { let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0; return hash(h); }

function checkSeason() {
  const want = !settings.season || settings.season === 'auto' ? seasonByDate() : settings.season;
  if (want === season) return;
  clearAll();
  season = want;
  fallers = [];
  for (const t of trees) for (const sh of t.shelves) sh.h.fill(0);
  butterflies = [];
  const msg = { winter: 'Winter — snow is falling ❄', spring: 'Spring — blossoms are falling 🌸', summer: 'Summer — butterflies are out ☀', autumn: 'Autumn — leaves are falling 🍂' };
  status(msg[season]);
}
setInterval(checkSeason, 60000);

// ---------- Натрупване по ръбовете на прозорците ----------
function slopes(n) {
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = rand(0.8, 2.4);
  return a;
}

function makePile(w) {
  const n = Math.max(2, Math.floor((w.r - w.l) / CW));
  return {
    id: w.id, l: w.l, t: w.t, r: w.r, b: w.b, tb: w.tb, n,
    h: new Float32Array(n), s: slopes(n), vis: new Uint8Array(n), dirty: false, z: 0, catches: false,
  };
}

function resizePile(p, w) {
  const n = Math.max(2, Math.floor((w.r - w.l) / CW));
  if (n === p.n) return;
  const h = new Float32Array(n);
  for (let i = 0; i < n; i++) h[i] = p.h[Math.min(p.n - 1, Math.floor((i * p.n) / n))];
  p.h = h; p.s = slopes(n); p.vis = new Uint8Array(n); p.n = n; p.dirty = true;
}

function capAt(p, i) {
  const c = matCfg();
  const m = p.tb ? c.capTb : c.cap;
  return m * Math.min(1, (i + 0.6) / 6, (p.n - i - 0.4) / 6);
}

function colX(p, i) { return p.l + ((p.r - p.l) * (i + 0.5)) / p.n; }
function colAt(p, x) { return Math.floor(((x - p.l) / (p.r - p.l)) * p.n); }

function syncPiles() {
  const seen = new Set();
  for (let k = 0; k < wins.length; k++) {
    const w = wins[k];
    seen.add(w.id);
    let p = piles.get(w.id);
    if (!p) {
      p = makePile(w);
      piles.set(w.id, p);
    } else {
      const dx = w.l - p.l, dy = w.t - p.t;
      const sp = Math.hypot(dx, dy);
      p.l = w.l; p.t = w.t; p.r = w.r;
      resizePile(p, w);
      if (sp > 16) shed(p, Math.min(0.55, (sp - 16) * 0.015), dx, dy);
    }
    p.b = w.b; p.tb = w.tb; p.z = k;

    // кои прозорци над този пресичат горния му ръб?
    const covers = [];
    for (let j = 0; j < k; j++) {
      const o = wins[j];
      if (o.r > p.l && o.l < p.r && o.t < p.t - 1 && o.b > p.t + 1) covers.push(o);
    }
    // максимизиран прозорец (горе до ръба на екрана) не задържа нищо
    p.catches = p.t > 6 && p.t < H + 2;
    for (let i = 0; i < p.n; i++) {
      const x = colX(p, i);
      let v = p.catches && x >= 0 && x <= W;
      if (v) for (const o of covers) if (x >= o.l && x <= o.r) { v = false; break; }
      p.vis[i] = v ? 1 : 0;
    }
  }
  for (const [id, p] of piles) {
    if (!seen.has(id)) {
      if (!fullscreen) dropPile(p);
      piles.delete(id);
    }
  }
  pileList = [...piles.values()].sort((a, b) => a.z - b.z);
  syncTrees();
}

function surfaceHit(x, y0, y1) {
  for (const p of pileList) {
    if (x < p.l || x >= p.r) continue;
    const i = colAt(p, x);
    if (i < 0 || i >= p.n || !p.vis[i]) continue;
    const s = p.t - p.h[i];
    if (y0 <= s + 0.5 && y1 >= s) return { p, i, s };
  }
  return null;
}

function deposit(p, i, amt) {
  p.h[i] += amt * 0.5;
  if (i > 0) p.h[i - 1] += amt * 0.25; else p.h[i] += amt * 0.25;
  if (i < p.n - 1) p.h[i + 1] += amt * 0.25; else p.h[i] += amt * 0.25;
  p.dirty = true;
}

function relax(p) {
  if (!p.dirty) return;
  const h = p.h, s = p.s;
  let moved = 0;
  for (let i = 0; i < p.n - 1; i++) {
    const d = h[i] - h[i + 1];
    if (d > s[i]) { const m = (d - s[i]) * 0.3; h[i] -= m; h[i + 1] += m; moved += m; }
    else if (d < -s[i]) { const m = (-d - s[i]) * 0.3; h[i] += m; h[i + 1] -= m; moved += m; }
  }
  for (let i = 0; i < p.n; i++) {
    const c = capAt(p, i);
    if (h[i] > c) {
      if ((i < 3 || i > p.n - 4) && h[i] - c > 1.5 && bits.length < MAX_BITS && Math.random() < 0.3) {
        addBit(colX(p, i) + (i < 3 ? -3 : 3), p.t - c, (i < 3 ? -0.6 : 0.6), -0.2, rand(1.2, 2));
      }
      h[i] = c;
    }
    if (h[i] < 0) h[i] = 0;
  }
  if (moved < 0.02) p.dirty = false;
}

function shed(p, frac, dx, dy) {
  for (let i = 0; i < p.n; i += 2) {
    if (!p.vis[i] || p.h[i] < 1) continue;
    const take = p.h[i] * frac;
    p.h[i] -= take;
    if (i + 1 < p.n) p.h[i + 1] -= p.h[i + 1] * frac;
    if (bits.length < MAX_BITS && take > 0.6) {
      addBit(colX(p, i), p.t - p.h[i] - 1, -dx * 0.25 + rand(-0.6, 0.6), Math.min(0, -dy * 0.25) - rand(0, 1.2), rand(1.2, 2.4));
    }
  }
  p.dirty = true;
}

function dropPile(p) {
  for (let i = 0; i < p.n; i += 2) {
    if (!p.vis[i] || p.h[i] < 1.2) continue;
    if (bits.length >= MAX_BITS) break;
    addBit(colX(p, i), p.t - p.h[i] * 0.5, rand(-0.4, 0.4), rand(-0.5, 0.5), rand(1.4, 2.6));
  }
  for (const b of balls) if (b.host && b.host.id === p.id) fallBall(b, 0, 0);
}

function clearAll() {
  for (const p of pileList) {
    for (let i = 0; i < p.n; i += 2) {
      if (!p.vis[i] || p.h[i] < 1.2) continue;
      if (bits.length < MAX_BITS) addBit(colX(p, i), p.t - p.h[i] * 0.6, rand(-1.5, 1.5), rand(-3, -0.5), rand(1.3, 2.6), true);
    }
    p.h.fill(0);
    p.dirty = false;
  }
  for (const t of trees) for (const sh of t.shelves) sh.h.fill(0);
  for (const b of balls) fallBall(b, rand(-3, 3), rand(-4, -1), true);
  held = null;
}

// ---------- Падащи частици ----------
function newFaller(anywhere) {
  const kind = SEASONS[season].kind;
  const z = rand(0.4, 1.3);
  const wx = settings.wind.x;
  const extra = Math.abs(wx) * H * 0.9;
  const f = {
    kind, z,
    x: rand(0, W + extra) - (wx > 0 ? extra : 0),
    y: anywhere ? rand(-20, H) : rand(-60, -6),
    ph: rand(0, Math.PI * 2), dph: rand(0.008, 0.03),
    rot: rand(0, Math.PI * 2), vr: 0, color: '#fff', r: 1, v: 1,
  };
  if (kind === 'flake') { f.r = 0.7 + z * 1.55; f.v = 0.45 + z * 1.05; }
  else if (kind === 'leaf') { f.r = 3 + z * 2.6; f.v = 0.35 + z * 0.55; f.vr = rand(-0.06, 0.06); f.color = pick(MAT.leaf.colors); f.dph = rand(0.02, 0.045); }
  else if (kind === 'petal') { f.r = 1.8 + z * 1.6; f.v = 0.3 + z * 0.45; f.vr = rand(-0.08, 0.08); f.color = pick(MAT.petal.colors); f.dph = rand(0.02, 0.05); }
  else { f.r = 2 + z * 1.5; f.v = 0.12 + z * 0.2; f.dph = rand(0.01, 0.025); }
  f.r *= sizeMul();
  return f;
}

function updateFallers(k) {
  const S = SEASONS[season];
  const target = Math.round(((S.count[settings.fall] || S.count.steady) * W) / 1000);
  if (fallers.length === 0) while (fallers.length < target) fallers.push(newFaller(true));
  while (fallers.length < target) fallers.push(newFaller(Math.random() < 0.02));
  if (fallers.length > target) fallers.length = target;

  const wx = settings.wind.x, wy = settings.wind.y;
  const fallMul = Math.max(0.3, 1 + wy * 0.7) * (SPEED_MUL[settings.fall] || 1);
  const m = S.mat, cfg = MAT[m];
  for (let n = 0; n < fallers.length; n++) {
    const f = fallers[n];
    f.ph += f.dph * k;
    f.rot += f.vr * k;
    let sway, vy, windK = 2.8;
    if (f.kind === 'flake') { sway = 0.45; vy = f.v * fallMul; }
    else if (f.kind === 'fluff') { sway = 0.7; vy = f.v * fallMul * (0.4 + Math.sin(f.ph * 0.7) * 0.9); windK = 3.4; }
    else { sway = 1.25; vy = f.v * fallMul * (0.6 + 0.6 * Math.abs(Math.cos(f.ph))); windK = 3.2; }
    const nx = f.x + (wx * windK + Math.sin(f.ph) * sway) * f.z * k;
    const ny = f.y + vy * k;
    if (m && f.z > 0.6) {
      const amt = cfg.dep * (f.kind === 'flake' ? f.r : f.r * 0.5);
      const th = treeHit(nx, f.y, ny);
      if (th) { shelfDeposit(th.sh, th.i, amt); fallers[n] = newFaller(false); continue; }
      const hit = surfaceHit(nx, f.y, ny);
      if (hit) { deposit(hit.p, hit.i, amt); fallers[n] = newFaller(false); continue; }
    }
    f.x = nx; f.y = ny;
    const margin = Math.abs(wx) * H + 40;
    if (f.y > H + 10 || f.y < -120 || f.x < -margin - 10 || f.x > W + margin + 10) fallers[n] = newFaller(false);
  }
}

// ---------- Разпилян материал ----------
function addBit(x, y, vx, vy, r, noLand, color) {
  const m = mat();
  bits.push({ x, y, vx, vy, r, noLand: !!noLand, age: 0, rot: rand(0, 6.28), m: m || 'snow',
    color: color || pick((MAT[m] || MAT.snow).colors) });
}

function updateBits(k) {
  for (let n = bits.length - 1; n >= 0; n--) {
    const b = bits[n];
    b.age += k;
    const light = b.m !== 'snow';
    b.vy += (light ? 0.12 : 0.22) * k;
    if (light && b.vy > 1.6) b.vy = 1.6;
    b.vx *= Math.pow(0.985, k);
    b.vx += settings.wind.x * 0.02 * k;
    b.rot += 0.05 * k;
    const ny = b.y + b.vy * k, nx = b.x + b.vx * k;
    if (!b.noLand && b.vy > 0 && b.age > 4 && b.m === mat()) {
      const hit = surfaceHit(nx, b.y, ny);
      if (hit) { deposit(hit.p, hit.i, b.r * 1.1); bits.splice(n, 1); continue; }
    }
    b.x = nx; b.y = ny;
    if (b.y > H + 20 || b.x < -50 || b.x > W + 50) bits.splice(n, 1);
  }
}

// ---------- Trees ----------
// Всяко дръвче стои върху горния ръб на прозорец или лентата на задачите и има „рафтове“,
// върху които се трупа сняг (листа, цветчета): клоните на елхата и на широколистното дърво.
function makeShelf(x0, x1, baseFn, capFn, winterOnly) {
  const n = Math.max(3, Math.round((x1 - x0) / 2));
  const base = new Float32Array(n), cap = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
    base[i] = baseFn(x); cap[i] = capFn(x);
  }
  return { x0, x1, n, base, cap, h: new Float32Array(n), winterOnly: !!winterOnly };
}

function buildTree(type, S, seed) {
  const t = { type, S, seed, shelves: [], tiers: [], branches: [], crown: [] };
  if (type === 'fir') {
    const trunkH = S * 0.14;
    for (let i = 0; i < 3; i++) {
      const baseY = -(trunkH + i * S * 0.24);
      const topY = baseY - S * 0.4;
      const hw = S * (0.34 - i * 0.075);
      t.tiers.push({ baseY, topY, hw });
      t.shelves.push(makeShelf(-hw, hw,
        x => topY + ((baseY - topY) * Math.abs(x)) / hw,
        x => 1.6 + 2.6 * (1 - Math.abs(Math.abs(x) / hw - 0.55) * 1.6)));
    }
  } else {
    const br = [
      [0, -0.42, -0.32, -0.72], [0, -0.46, 0.34, -0.8], [0, -0.5, -0.06, -1.0],
      [-0.16, -0.57, -0.38, -0.6], [0.17, -0.63, 0.4, -0.62], [-0.04, -0.8, 0.18, -0.95],
    ].map(b => b.map(v => v * S));
    t.branches = br;
    for (const [x0, y0, x1, y1] of br) {
      if (Math.abs(y1 - y0) > Math.abs(x1 - x0) * 2.2) continue; // твърде стръмен клон
      const lx = Math.min(x0, x1), rx = Math.max(x0, x1);
      t.shelves.push(makeShelf(lx, rx, x => y0 + ((y1 - y0) * (x - x0)) / (x1 - x0), () => 2.4, true));
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + (hash(seed + i) % 100) / 100;
      const d = i === 0 ? 0 : S * 0.17;
      t.crown.push({ x: Math.cos(a) * d, y: -S * 0.72 + Math.sin(a) * d * 0.8, r: S * (0.17 + (hash(seed * 3 + i) % 60) / 1000) });
    }
  }
  return t;
}

function treeLayout(p) {
  const w = p.r - p.l;
  if (p.tb) {
    return [
      { ox: w * 0.032, type: 'fir', S: 44 },
      { ox: w * 0.072, type: 'oak', S: 40 },
      { ox: w * 0.935, type: 'fir', S: 40 },
      { ox: w * 0.968, type: 'fir', S: 30 },
    ];
  }
  if (w < 360 || !p.catches) return [];
  const h = strHash(p.id);
  return [{ ox: 46 + (h % 40), type: h % 2 ? 'fir' : 'oak', S: 30 + (h % 7) }];
}

function syncTrees() {
  if (!settings.trees) { trees = []; return; }
  const want = new Set();
  for (const p of pileList) {
    const lay = treeLayout(p);
    lay.forEach((L, idx) => {
      const key = p.id + ':' + idx;
      want.add(key);
      let t = trees.find(q => q.key === key);
      if (!t) {
        t = buildTree(L.type, L.S, strHash(key));
        t.key = key;
        trees.push(t);
      }
      t.host = p.id;
      t.ox = L.ox;
    });
  }
  trees = trees.filter(t => want.has(t.key));
}

function treePos(t) {
  const p = piles.get(t.host);
  if (!p) return null;
  const x = p.l + t.ox;
  const i = colAt(p, x);
  if (i < 0 || i >= p.n || !p.vis[i]) return null;
  return { x, y: p.t + 1, p };
}

function shelfActive(sh) { return !sh.winterOnly || season === 'winter'; }

function treeHit(x, y0, y1) {
  for (const t of trees) {
    const pos = treePos(t);
    if (!pos) continue;
    if (x < pos.x - t.S * 0.5 || x > pos.x + t.S * 0.5) continue;
    for (const sh of t.shelves) {
      if (!shelfActive(sh)) continue;
      const lx = x - pos.x;
      if (lx < sh.x0 || lx >= sh.x1) continue;
      const i = Math.floor(((lx - sh.x0) / (sh.x1 - sh.x0)) * sh.n);
      const s = pos.y + sh.base[i] - sh.h[i];
      if (y0 <= s + 0.5 && y1 >= s) return { sh, i };
    }
  }
  return null;
}

function shelfDeposit(sh, i, amt) {
  sh.h[i] = Math.min(sh.cap[i], sh.h[i] + amt * 0.6);
  if (i > 0) sh.h[i - 1] = Math.min(sh.cap[i - 1], sh.h[i - 1] + amt * 0.35);
  if (i < sh.n - 1) sh.h[i + 1] = Math.min(sh.cap[i + 1], sh.h[i + 1] + amt * 0.35);
}

function updateTrees(k) {
  for (const t of trees) {
    // autumnно дърво ръси листа от короната
    if (season === 'autumn' && t.type === 'oak' && Math.random() < 0.004 * k) {
      const pos = treePos(t);
      if (pos) {
        const c = pick(t.crown);
        const f = newFaller(false);
        f.x = pos.x + c.x + rand(-c.r, c.r); f.y = pos.y + c.y + rand(-c.r, c.r) * 0.6;
        fallers.push(f);
      }
    }
  }
}

function sweepTrees(R, sp) {
  for (const t of trees) {
    const pos = treePos(t);
    if (!pos) continue;
    if (Math.abs(cur.x - pos.x) > t.S * 0.5 + R || cur.y < pos.y - t.S * 1.1 - R || cur.y > pos.y + 4) continue;
    for (const sh of t.shelves) {
      for (let i = 0; i < sh.n; i++) {
        if (sh.h[i] < 0.3) continue;
        const x = pos.x + sh.x0 + ((sh.x1 - sh.x0) * (i + 0.5)) / sh.n;
        const y = pos.y + sh.base[i] - sh.h[i];
        if (Math.hypot(x - cur.x, y - cur.y) > R * 0.6) continue;
        if (settings.tool !== 'shovel' && sp < 0.8) continue;
        if (bits.length < MAX_BITS && sh.h[i] > 1) addBit(x, y, cur.vx * 0.4 + rand(-0.5, 0.5), -rand(0.5, 2), rand(1, 1.8));
        sh.h[i] = 0;
      }
    }
  }
}

// ---------- Пеперуди (spring и summer) ----------
function updateButterflies(k) {
  const want = season === 'summer' ? 4 : season === 'spring' ? 2 : 0;
  while (butterflies.length < want) {
    butterflies.push({
      x: rand(0, W), y: rand(H * 0.2, H * 0.8), a: rand(0, 6.28), sp: rand(0.8, 1.4),
      ph: rand(0, 6.28), color: pick(['#f4b400', '#e8710a', '#7baaf7', '#f06292', '#ab47bc']), turn: 0,
    });
  }
  if (butterflies.length > want) butterflies.length = want;
  for (const b of butterflies) {
    b.ph += 0.35 * k;
    b.turn += rand(-0.05, 0.05) * k;
    b.turn *= 0.96;
    b.a += b.turn * k;
    // да не излиза от екрана
    const cx = W / 2 - b.x, cy = H * 0.5 - b.y;
    if (b.x < 40 || b.x > W - 40 || b.y < 40 || b.y > H - 80) {
      const ta = Math.atan2(cy, cx);
      b.a += Math.sin(ta - b.a) * 0.08 * k;
    }
    // бяга от курсора
    const dc = Math.hypot(b.x - cur.x, b.y - cur.y);
    if (dc < 70) { const ta = Math.atan2(b.y - cur.y, b.x - cur.x); b.a += Math.sin(ta - b.a) * 0.25 * k; }
    const speed = b.sp * (dc < 70 ? 2.2 : 1);
    b.x += Math.cos(b.a) * speed * k + settings.wind.x * 0.6 * k;
    b.y += Math.sin(b.a) * speed * k * 0.7 + Math.sin(b.ph * 0.5) * 0.4;
  }
}

function drawButterfly(b) {
  const flap = 0.25 + Math.abs(Math.sin(b.ph)) * 0.75;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.scale(sizeMul(), sizeMul());
  ctx.rotate(Math.cos(b.a) > 0 ? 0.15 : -0.15);
  ctx.fillStyle = b.color;
  ctx.strokeStyle = 'rgba(40,30,20,.55)';
  ctx.lineWidth = 0.6;
  for (const d of [-1, 1]) {
    ctx.save();
    ctx.scale(d * flap, 1);
    ctx.beginPath(); ctx.ellipse(4.2, -2.5, 4.4, 3.4, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(3.2, 2.6, 3, 2.3, 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#3b2a1a';
  ctx.beginPath(); ctx.ellipse(0, 0, 1, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3b2a1a';
  ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(-2, -7); ctx.moveTo(0, -4); ctx.lineTo(2, -7); ctx.stroke();
  ctx.restore();
}

// ---------- Метене ----------
function sweep() {
  const sp = Math.hypot(cur.vx, cur.vy);
  const R = settings.tool === 'shovel' ? SWEEP_R * 1.2 : SWEEP_R;
  sweepTrees(R, sp);
  for (const p of pileList) {
    if (cur.x < p.l - R || cur.x > p.r + R) continue;
    if (cur.y < p.t - 30 - R || cur.y > p.t + R * 0.5) continue;

    if (settings.tool === 'shovel') {
      const i = colAt(p, cur.x);
      if (i < 0 || i >= p.n || !p.vis[i]) continue;
      const s = p.t - p.h[i];
      if (p.h[i] > 1.5 && cur.y >= s - 8 && cur.y <= p.t + 6) {
        shovelPile(p);
        status('The shovel cleared this edge');
      }
      continue;
    }

    if (sp < 0.8) continue;
    const i0 = Math.max(0, colAt(p, cur.x - R)), i1 = Math.min(p.n - 1, colAt(p, cur.x + R));
    let acc = 0;
    for (let i = i0; i <= i1; i++) {
      if (!p.vis[i] || p.h[i] < 0.2) continue;
      const x = colX(p, i), dx = x - cur.x;
      if (Math.abs(dx) > R) continue;
      const s = p.t - p.h[i];
      if (cur.y < s - R * 0.45 || cur.y > p.t + 8) continue;
      const kk = 1 - Math.abs(dx) / R;
      const rem = p.h[i] * Math.min(1, kk * (0.35 + sp * 0.05));
      p.h[i] -= rem;
      acc += rem;
      p.dirty = true;
      while (acc > 2.2 && bits.length < MAX_BITS) {
        acc -= 2.2;
        addBit(x, s + rand(0, 3), cur.vx * rand(0.35, 0.8) + rand(-0.6, 0.6), Math.min(cur.vy * 0.4, 0) - rand(1, 3.2), rand(1.1, 2.3));
      }
    }
  }
  // ръкавицата бута топките
  if (sp > 5 && settings.tool === 'glove') {
    for (const b of balls) {
      if (b.state !== 'rest') continue;
      if (Math.hypot(b.x - cur.x, b.y - cur.y) < b.r + 4) {
        fallBall(b, cur.vx * 0.5, Math.min(-1.5, cur.vy * 0.3));
        status('Boom! The snowball flew off');
      }
    }
  }
}

function shovelPile(p) {
  for (let i = 0; i < p.n; i += 2) {
    if (!p.vis[i] || p.h[i] < 1) continue;
    if (bits.length < MAX_BITS) {
      const dir = Math.sign(colX(p, i) - cur.x) || 1;
      addBit(colX(p, i), p.t - p.h[i] * 0.6, dir * rand(0.5, 2.5) + cur.vx * 0.3, rand(-3.5, -0.8), rand(1.3, 2.6), true);
    }
  }
  p.h.fill(0);
  p.dirty = false;
  for (const b of balls) if (b.host && b.host.id === p.id) fallBall(b, rand(-2, 2), rand(-3, -1), true);
}

// ---------- Топки, купчинки и снежни човеци ----------
function fallBall(b, vx, vy, noLand) {
  b.state = 'fall'; b.vx = vx; b.vy = vy; b.host = null; b.below = null; b.noLand = !!noLand; b.grab = null;
}

function ballAbove(b) {
  for (const o of balls) if (o !== b && o.state === 'rest' && o.below === b) return o;
  return null;
}

// мести топката заедно с всички топки отгоре (целия снежен човек)
function pushStack(b, p, dx) {
  let q = b, guard = 0;
  while (q && guard++ < 10) {
    if (q.host && q.host.id === p.id) q.host.ox += dx;
    q = ballAbove(q);
  }
}

function stackOn(b, o) {
  const p = o.host && piles.get(o.host.id);
  if (!p) return false;
  b.below = o;
  b.x = o.x + (b.x - o.x) * 0.15;
  b.y = o.y - (o.r + b.r) * 0.8;
  b.host = { id: o.host.id, ox: b.x - p.l, oy: b.y - p.t };
  b.state = 'rest'; b.grab = null; b.vx = 0; b.vy = 0;
  let count = 1, q = b, allSnow = b.kind === 'snow';
  while (q.below) { count++; q = q.below; if (q.kind !== 'snow') allSnow = false; }
  if (allSnow) {
    if (count >= 3) status('You built a snowman! ⛄');
    else status('Add another snowball to build a snowman');
  }
  return true;
}

function releaseBall(b, vx, vy) {
  let best = null, bd = 1e9;
  for (const o of balls) {
    if (o === b || o.state !== 'rest' || ballAbove(o)) continue;
    const dx = Math.abs(b.x - o.x);
    if (dx < o.r * 0.95 && b.y < o.y + o.r * 0.3 && b.y > o.y - o.r - b.r * 2.2) {
      if (dx < bd) { bd = dx; best = o; }
    }
  }
  b.grab = null;
  if (best && stackOn(b, best)) return;
  fallBall(b, vx, vy);
}

function snowAt(x, y) {
  for (const p of pileList) {
    if (x < p.l || x >= p.r) continue;
    const i = colAt(p, x);
    if (i < 0 || i >= p.n || !p.vis[i] || p.h[i] < 2) continue;
    const s = p.t - p.h[i];
    if (y >= s - 10 && y <= p.t + 4) return { p, i };
  }
  return null;
}

function newBall(x, y, r, host) {
  return { x, y, r, area: Math.PI * r * r, state: 'rest', vx: 0, vy: 0, host, below: null, kind: mat() || 'snow', grab: null };
}

function updateBalls(k) {
  if (ctrl && !held && cur.has && !drag && mat()) {
    let best = null, bd = 1e9;
    for (const b of balls) {
      if (b.state !== 'rest') continue;
      const d = Math.hypot(b.x - cur.x, b.y - cur.y);
      if (d < b.r + 4 && d < bd && !ballAbove(b)) { best = b; bd = d; }
    }
    if (best) {
      held = best; best.state = 'held'; best.host = null; best.below = null;
    } else {
      const s = snowAt(cur.x, cur.y);
      if (s) {
        const take = Math.min(s.p.h[s.i], 6);
        s.p.h[s.i] -= take; s.p.dirty = true;
        held = newBall(cur.x, cur.y, 5, null);
        held.state = 'held';
        balls.push(held);
        status(season === 'winter' ? 'Roll through the snow to make the snowball bigger' : 'Gathering a pile');
      }
    }
  } else if (!ctrl && held) {
    releaseBall(held, cur.vx * 0.4, cur.vy * 0.4);
    held = null;
  }

  for (let n = balls.length - 1; n >= 0; n--) {
    const b = balls[n];
    if (b.state === 'held' && b.grab === 'mouse') { b.x = mouse.x; b.y = mouse.y; continue; }
    if (b.state === 'held') {
      const sp = Math.hypot(cur.vx, cur.vy);
      b.x = cur.x; b.y = cur.y;
      if (sp > 0.4 && b.r < 46) {
        for (const p of pileList) {
          if (b.x + b.r < p.l || b.x - b.r > p.r) continue;
          if (b.y - b.r > p.t + 4 || b.y + b.r < p.t - 34) continue;
          const i0 = Math.max(0, colAt(p, b.x - b.r * 0.8)), i1 = Math.min(p.n - 1, colAt(p, b.x + b.r * 0.8));
          for (let i = i0; i <= i1; i++) {
            if (!p.vis[i] || p.h[i] < 0.3) continue;
            const s = p.t - p.h[i];
            if (b.y + b.r < s - 3) continue;
            const take = Math.min(p.h[i], 0.45 * k * Math.min(2, sp * 0.3));
            p.h[i] -= take; p.dirty = true;
            b.area += take * CW * 1.4;
          }
        }
        b.r = Math.min(46, Math.sqrt(b.area / Math.PI));
      }
      continue;
    }

    if (b.state === 'rest') {
      const p = b.host && piles.get(b.host.id);
      if (!p) { fallBall(b, 0, 0); continue; }
      if (b.below && (b.below.state !== 'rest' || !balls.includes(b.below))) { fallBall(b, rand(-0.5, 0.5), 0); continue; }
      b.x = p.l + b.host.ox; b.y = p.t + b.host.oy;
      if (b.x < p.l - b.r * 0.5 || b.x > p.r + b.r * 0.5) { fallBall(b, 0, 0); continue; }
      if (!b.below) {
        const i = colAt(p, b.x);
        if (i >= 0 && i < p.n) {
          const s = p.t - p.h[i];
          if (s > b.y + b.r * 0.85 + 2) fallBall(b, 0, 0);
        }
      }
      continue;
    }

    // падане
    const prevBottom = b.y + b.r;
    b.vy += 0.35 * k;
    b.vx *= Math.pow(0.985, k);
    b.x += b.vx * k; b.y += b.vy * k;
    const bottom = b.y + b.r;
    let landed = false;

    if (!b.noLand && b.vy > 0) {
      for (const o of balls) {
        if (o === b || o.state !== 'rest' || ballAbove(o)) continue;
        const top = o.y - o.r * 0.7;
        if (Math.abs(b.x - o.x) < o.r * 0.85 && prevBottom <= top + 2 && bottom >= top) {
          landed = stackOn(b, o);
          if (landed) break;
        }
      }
      if (!landed) {
        const hit = surfaceHit(b.x, prevBottom, bottom);
        if (hit) {
          b.y = hit.s - b.r * 0.82;
          b.host = { id: hit.p.id, ox: b.x - hit.p.l, oy: b.y - hit.p.t };
          b.state = 'rest'; b.below = null; landed = true;
        }
      }
    }
    if (!landed && b.y - b.r > H + 20) balls.splice(n, 1);
  }
}

// ---------- Mini excavator ----------
let digger = null;
let diggerWait = 0;
const DIG_SPEED = 0.55;
const MAX_BALLS_PER_PILE = 7;

function pileSnow(p) {
  let s = 0;
  for (let i = 0; i < p.n; i++) if (p.vis[i]) s += p.h[i];
  return s;
}

function visRatio(p) {
  let v = 0;
  for (let i = 0; i < p.n; i++) v += p.vis[i];
  return v / p.n;
}

function pickDiggerHome() {
  let best = null, bs = -1;
  for (const p of pileList) {
    if (p.r - p.l < 160 || visRatio(p) < 0.7) continue;
    const s = pileSnow(p) + (p.tb ? 50 : 0);
    if (s > bs) { bs = s; best = p; }
  }
  return best;
}

function avgH(p, x0, x1) {
  const i0 = Math.max(0, colAt(p, x0)), i1 = Math.min(p.n - 1, colAt(p, x1));
  let s = 0, c = 0;
  for (let i = i0; i <= i1; i++) { s += p.h[i]; c++; }
  return c ? s / c : 0;
}

function newTarget() { return rand(9, 15); }

function spawnDigger() {
  const p = pickDiggerHome();
  if (!p) return;
  const w = p.r - p.l;
  digger = {
    x: 0, y: 0, d: Math.random() < 0.5 ? 1 : -1, state: 'drive',
    host: { id: p.id, ox: w * rand(0.3, 0.7) }, load: 0, target: newTarget(),
    t: 0, arm: 0, vx: 0, vy: 0, bob: 0, made: false,
  };
}

function diggerFall(vx, vy) {
  digger.state = 'fall'; digger.host = null; digger.vx = vx; digger.vy = vy;
}

function updateDigger(k) {
  if (!settings.digger) { digger = null; return; }
  if (!digger) {
    diggerWait -= k;
    if (diggerWait <= 0) { spawnDigger(); diggerWait = 60; }
    return;
  }
  const g = digger;
  g.bob += k;

  if (g.state === 'drag') {
    g.x = mouse.x; g.y = mouse.y + 14;
    g.arm += (0.6 - g.arm) * 0.2;
    return;
  }

  if (g.state === 'fall') {
    const prev = g.y;
    g.vy += 0.35 * k; g.vx *= Math.pow(0.99, k);
    g.x += g.vx * k; g.y += g.vy * k;
    const hit = g.vy > 0 && surfaceHit(g.x, prev, g.y);
    if (hit) {
      g.host = { id: hit.p.id, ox: Math.max(26, Math.min(hit.p.r - hit.p.l - 26, g.x - hit.p.l)) };
      g.state = 'drive'; g.vx = g.vy = 0;
    } else if (g.y > H + 60 || g.x < -100 || g.x > W + 100) {
      digger = null; diggerWait = 180;
    }
    return;
  }

  const p = g.host && piles.get(g.host.id);
  if (!p || p.r - p.l < 80 || visRatio(p) < 0.3) { diggerFall(g.d * 0.8, -1); return; }
  const w = p.r - p.l;
  g.host.ox = Math.max(20, Math.min(w - 20, g.host.ox));
  g.x = p.l + g.host.ox;
  g.y = p.t - avgH(p, g.x - 16, g.x + 16);

  const myBalls = balls.filter(b => b.state === 'rest' && !b.below && b.host && b.host.id === p.id);

  if (g.state === 'dump') {
    g.t += k;
    g.arm = Math.min(1, g.t / 22);
    if (g.t >= 22 && !g.made) {
      g.made = true;
      const r = Math.max(7, Math.sqrt(g.load / Math.PI));
      let bx = g.x + g.d * (30 + r);
      if (bx - r < p.l || bx + r > p.r) bx = g.x - g.d * (30 + r);
      bx = Math.max(p.l + r, Math.min(p.r - r, bx));
      const i = Math.max(0, Math.min(p.n - 1, colAt(p, bx)));
      const by = p.t - p.h[i] - r * 0.82;
      balls.push(newBall(bx, by, r, { id: p.id, ox: bx - p.l, oy: by - p.t }));
      g.load = 0;
      status(season === 'winter'
        ? 'The excavator made a snowball. Drag it onto another one.'
        : 'The excavator gathered a pile');
    }
    if (g.t >= 48) {
      g.state = 'drive'; g.t = 0; g.made = false; g.d = -g.d; g.target = newTarget();
    }
    return;
  }

  g.arm += (0 - g.arm) * 0.15;
  g.host.ox += g.d * DIG_SPEED * k;
  const full = myBalls.length >= MAX_BALLS_PER_PILE;
  if (!full && mat()) {
    const fx = g.x + g.d * 27;
    const i0 = Math.max(0, colAt(p, fx - 7)), i1 = Math.min(p.n - 1, colAt(p, fx + 7));
    const cw = (p.r - p.l) / p.n;
    for (let i = i0; i <= i1; i++) {
      if (!p.vis[i] || p.h[i] < 0.2) continue;
      const take = Math.min(p.h[i], 0.22 * k);
      p.h[i] -= take; p.dirty = true;
      g.load += take * cw;
    }
    if (g.load >= Math.PI * g.target * g.target) { g.state = 'dump'; g.t = 0; g.made = false; return; }
  }

  // препятствие отпред: топка или дръвче
  g.cool = Math.max(0, (g.cool || 0) - k);
  const blockedAt = dir => {
    let ball = null;
    for (const b of myBalls) {
      const ahead = (b.x - g.x) * dir;
      if (ahead > 0 && ahead < b.r + 30) { ball = b; break; }
    }
    let tree = false;
    for (const t of trees) {
      if (t.host !== p.id) continue;
      const ahead = (p.l + t.ox - g.x) * dir;
      if (ahead > 0 && ahead < t.S * 0.35 + 28) { tree = true; break; }
    }
    return { ball, tree, any: !!ball || tree };
  };
  const front = blockedAt(g.d);
  if (front.any) {
    const back = blockedAt(-g.d);
    if (front.ball && back.any) {
      // заклещено между две препятствия → бута топката пред себе си
      pushStack(front.ball, p, g.d * DIG_SPEED * k);
      g.host.ox -= g.d * DIG_SPEED * k * 0.2;
      if (g.cool <= 0) { status('The excavator is pushing the snowball'); g.cool = 120; }
    } else if (back.any && !front.ball) {
      // дръвче отпред и отзад — слиза от прозореца
      diggerFall(-g.d * 1.2, -2);
    } else if (g.cool <= 0) {
      g.d = -g.d;
      g.cool = 25;
    } else {
      g.host.ox -= g.d * DIG_SPEED * k; // изчаква обръщането, без да навлиза в препятствието
    }
  }

  if ((g.host.ox <= 22 && g.d < 0) || (g.host.ox >= w - 22 && g.d > 0)) {
    if (!p.tb && pileSnow(p) < p.n * 0.6 && Math.random() < 0.5) {
      diggerFall(g.d * 1.3, -1.5);
      status('The excavator went to look for more');
    } else {
      g.d = -g.d;
    }
  }
}

// ---------- Мишка ----------
// Над топка или багерчето слоят приема мишката, иначе кликовете минават през него.
function grabbableBallAt(x, y) {
  let best = null, bd = 1e9;
  for (const b of balls) {
    if (b.state === 'held') continue;
    if (b.state === 'rest' && (ballAbove(b) || !ballVisible(b))) continue;
    const dd = Math.hypot(b.x - x, b.y - y);
    if (dd < b.r + 3 && dd < bd) { bd = dd; best = b; }
  }
  return best;
}

function diggerAt(x, y) {
  const g = digger;
  if (!g) return false;
  return Math.abs(x - g.x) < 30 && y > g.y - 40 && y < g.y + 3;
}

function updateMouseCapture() {
  const want = !!drag || (!settings.paused && !fullscreen && cur.has &&
    (!!grabbableBallAt(cur.x, cur.y) || diggerAt(cur.x, cur.y)));
  if (want !== wantMouse) {
    wantMouse = want;
    window.snow.mouse(want);
  }
  cv.style.cursor = drag ? 'grabbing' : want ? 'grab' : 'default';
}

cv.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.vx = mouse.vy = 0;
  const b = grabbableBallAt(e.clientX, e.clientY);
  if (b) {
    b.state = 'held'; b.grab = 'mouse'; b.host = null; b.below = null;
    drag = { kind: 'ball', obj: b };
  } else if (diggerAt(e.clientX, e.clientY)) {
    digger.state = 'drag'; digger.host = null;
    drag = { kind: 'digger', obj: digger };
    status('Drop the excavator onto another window');
  } else return;
  cv.setPointerCapture(e.pointerId);
});

cv.addEventListener('pointermove', e => {
  mouse.vx = mouse.vx * 0.5 + (e.clientX - mouse.x) * 0.5;
  mouse.vy = mouse.vy * 0.5 + (e.clientY - mouse.y) * 0.5;
  mouse.x = e.clientX; mouse.y = e.clientY;
});

function endDrag() {
  if (!drag) return;
  const vx = Math.max(-12, Math.min(12, mouse.vx * 0.6)), vy = Math.max(-12, Math.min(12, mouse.vy * 0.6));
  if (drag.kind === 'ball') releaseBall(drag.obj, vx, vy);
  else if (digger === drag.obj) diggerFall(vx, vy);
  drag = null;
}
cv.addEventListener('pointerup', endDrag);
cv.addEventListener('pointercancel', endDrag);
cv.addEventListener('lostpointercapture', endDrag);

// ---------- Рисуване ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function leafPath(s) {
  ctx.beginPath();
  ctx.moveTo(-s, 0);
  ctx.quadraticCurveTo(0, -s * 0.62, s, 0);
  ctx.quadraticCurveTo(0, s * 0.62, -s, 0);
}

function pileFill(top, bottom) {
  const m = mat();
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  if (m === 'leaf') { g.addColorStop(0, '#d0782f'); g.addColorStop(1, '#8a4b1f'); }
  else if (m === 'petal') { g.addColorStop(0, '#fbd3e2'); g.addColorStop(1, '#e9a8c0'); }
  else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.75, '#f3f7ff'); g.addColorStop(1, '#c9d7ee'); }
  return g;
}

// листата/цветчетата отгоре на купчината
function decorateSurface(points, seed) {
  const m = mat();
  if (m !== 'leaf' && m !== 'petal') return;
  const colors = MAT[m].colors;
  for (let j = 0; j < points.length; j += 2) {
    const [x, y, h] = points[j];
    if (h < 1.2) continue;
    const r = hash(seed + j * 7919);
    ctx.save();
    ctx.translate(x + ((r % 5) - 2), y + 1 + ((r >>> 3) % 3));
    ctx.rotate(((r >>> 6) % 628) / 100);
    ctx.fillStyle = colors[(r >>> 12) % colors.length];
    if (m === 'leaf') { leafPath(3.4); ctx.fill(); }
    else { ctx.beginPath(); ctx.ellipse(0, 0, 2.2, 1.4, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
}

function drawPiles() {
  const m = mat();
  if (!m) return;
  ctx.save();
  ctx.shadowColor = m === 'snow' ? 'rgba(25, 40, 90, 0.28)' : 'rgba(40, 20, 10, 0.3)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  for (const p of pileList) {
    const cw = (p.r - p.l) / p.n;
    let i = 0;
    while (i < p.n) {
      while (i < p.n && (!p.vis[i] || p.h[i] < 0.3)) i++;
      if (i >= p.n) break;
      const st = i;
      while (i < p.n && p.vis[i] && p.h[i] >= 0.3) i++;
      const en = i;
      ctx.fillStyle = pileFill(p.t - 30, p.t + 2);
      const base = p.t + 1.5;
      const x0 = p.l + cw * st;
      const pts = [];
      ctx.beginPath();
      ctx.moveTo(x0, base);
      let px = x0, py = p.t - p.h[st] * 0.5;
      ctx.lineTo(px, py);
      for (let j = st; j < en; j++) {
        const x = p.l + cw * (j + 0.5), y = p.t - p.h[j];
        ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
        px = x; py = y;
        pts.push([x, y, p.h[j]]);
      }
      const x1 = p.l + cw * en;
      ctx.quadraticCurveTo(px, py, x1, p.t - p.h[en - 1] * 0.5);
      ctx.lineTo(x1, base);
      ctx.closePath();
      ctx.fill();
      ctx.save(); ctx.shadowColor = 'transparent';
      decorateSurface(pts, strHash(p.id) + st);
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawShelf(sh, pos, seed) {
  const m = mat();
  if (!m || !shelfActive(sh)) return;
  let any = false;
  for (let i = 0; i < sh.n; i++) if (sh.h[i] > 0.25) { any = true; break; }
  if (!any) return;
  const step = (sh.x1 - sh.x0) / sh.n;
  ctx.fillStyle = pileFill(pos.y - 60, pos.y);
  ctx.beginPath();
  ctx.moveTo(pos.x + sh.x0, pos.y + sh.base[0] + 0.8);
  const pts = [];
  for (let i = 0; i < sh.n; i++) {
    const x = pos.x + sh.x0 + step * (i + 0.5), y = pos.y + sh.base[i] - sh.h[i];
    ctx.lineTo(x, y);
    pts.push([x, y, sh.h[i] * 2]);
  }
  ctx.lineTo(pos.x + sh.x1, pos.y + sh.base[sh.n - 1] + 0.8);
  for (let i = sh.n - 1; i >= 0; i--) ctx.lineTo(pos.x + sh.x0 + step * (i + 0.5), pos.y + sh.base[i] + 1.2);
  ctx.closePath();
  ctx.fill();
  decorateSurface(pts, seed);
}

function drawTree(t) {
  const pos = treePos(t);
  if (!pos) return;
  const S = t.S;
  ctx.save();
  ctx.shadowColor = 'rgba(10, 20, 40, 0.3)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  if (t.type === 'fir') {
    ctx.fillStyle = '#5b3a24';
    ctx.fillRect(pos.x - S * 0.06, pos.y - S * 0.16, S * 0.12, S * 0.17);
    t.tiers.forEach((tier, i) => {
      const g = ctx.createLinearGradient(pos.x - tier.hw, 0, pos.x + tier.hw, 0);
      g.addColorStop(0, '#2c6e3f'); g.addColorStop(0.5, '#3a8a4f'); g.addColorStop(1, '#245a33');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y + tier.topY);
      ctx.lineTo(pos.x + tier.hw, pos.y + tier.baseY);
      ctx.quadraticCurveTo(pos.x, pos.y + tier.baseY + S * 0.05, pos.x - tier.hw, pos.y + tier.baseY);
      ctx.closePath();
      ctx.fill();
      ctx.save(); ctx.shadowColor = 'transparent';
      drawShelf(t.shelves[i], pos, t.seed + i * 101);
      ctx.restore();
    });
    if (season === 'winter') {
      // звездичка на върха
      ctx.fillStyle = '#ffd54a';
      const top = t.tiers[2].topY;
      ctx.beginPath(); ctx.arc(pos.x, pos.y + top - 1, Math.max(1.4, S * 0.04), 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // ствол и клони
    ctx.strokeStyle = '#5b3a24';
    ctx.lineCap = 'round';
    ctx.lineWidth = S * 0.09;
    ctx.beginPath(); ctx.moveTo(pos.x, pos.y); ctx.lineTo(pos.x, pos.y - S * 0.5); ctx.stroke();
    ctx.lineWidth = Math.max(1.4, S * 0.04);
    ctx.beginPath();
    for (const [x0, y0, x1, y1] of t.branches) { ctx.moveTo(pos.x + x0, pos.y + y0); ctx.lineTo(pos.x + x1, pos.y + y1); }
    ctx.stroke();
    if (season !== 'winter') {
      ctx.shadowColor = 'rgba(10, 30, 10, 0.25)';
      t.crown.forEach((c, i) => {
        const r = hash(t.seed + i * 13);
        let col;
        if (season === 'summer') col = ['#3f8f3a', '#4fa64a', '#357d32'][r % 3];
        else if (season === 'spring') col = ['#7cbf5a', '#8fcf6a', '#f6bfd6'][r % 3];
        else col = ['#e8a33d', '#d9622b', '#f2c14e', '#c23b22'][r % 4];
        ctx.fillStyle = col;
        ctx.globalAlpha = season === 'autumn' ? 0.92 : 1;
        ctx.beginPath(); ctx.arc(pos.x + c.x, pos.y + c.y, c.r, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;
      if (season === 'spring') {
        ctx.shadowColor = 'transparent';
        for (let i = 0; i < 14; i++) {
          const r = hash(t.seed * 7 + i);
          const c = t.crown[r % t.crown.length];
          ctx.fillStyle = (r >>> 4) % 2 ? '#ffffff' : '#f7a8c8';
          ctx.beginPath();
          ctx.arc(pos.x + c.x + ((r >>> 8) % 100 / 100 - 0.5) * c.r * 1.4, pos.y + c.y + ((r >>> 16) % 100 / 100 - 0.5) * c.r * 1.4, Math.max(1, S * 0.035), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      ctx.shadowColor = 'transparent';
      t.shelves.forEach((sh, i) => drawShelf(sh, pos, t.seed + i * 101));
    }
  }
  ctx.restore();
}

function drawBall(b) {
  if (b.kind && b.kind !== 'snow') { drawHeap(b); return; }
  const g = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.1, b.x, b.y, b.r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.6, '#eef3fc');
  g.addColorStop(1, '#bccbe6');
  ctx.save();
  ctx.shadowColor = 'rgba(20, 30, 70, 0.3)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  if (b.state !== 'rest') return;
  const above = ballAbove(b);
  const r = b.r;
  if (b.below && !above) {
    ctx.fillStyle = '#1b2340';
    ctx.beginPath(); ctx.arc(b.x - r * 0.32, b.y - r * 0.18, Math.max(1.2, r * 0.1), 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(b.x + r * 0.32, b.y - r * 0.18, Math.max(1.2, r * 0.1), 0, Math.PI * 2); ctx.fill();
    for (let s = -2; s <= 2; s++) {
      ctx.beginPath(); ctx.arc(b.x + s * r * 0.16, b.y + r * 0.45 - s * s * r * 0.045, Math.max(0.8, r * 0.055), 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#f08a24';
    ctx.beginPath();
    ctx.moveTo(b.x, b.y - r * 0.02);
    ctx.lineTo(b.x + r * 0.8, b.y + r * 0.12);
    ctx.lineTo(b.x, b.y + r * 0.22);
    ctx.closePath(); ctx.fill();
  } else if (b.below && above) {
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = Math.max(1.5, r * 0.08);
    ctx.lineCap = 'round';
    for (const d of [-1, 1]) {
      const sx = b.x + d * r * 0.85, sy = b.y - r * 0.15;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + d * r * 0.9, sy - r * 0.55);
      ctx.moveTo(sx + d * r * 0.55, sy - r * 0.33);
      ctx.lineTo(sx + d * r * 0.7, sy - r * 0.75);
      ctx.stroke();
    }
    ctx.fillStyle = '#1b2340';
    for (const dy of [-0.3, 0.05, 0.4]) {
      ctx.beginPath(); ctx.arc(b.x, b.y + dy * r, Math.max(1.2, r * 0.08), 0, Math.PI * 2); ctx.fill();
    }
  } else if (!b.below && above && above.state === 'rest' && ballAbove(above) === null) {
    ctx.fillStyle = '#1b2340';
    for (const dy of [-0.2, 0.2]) {
      ctx.beginPath(); ctx.arc(b.x, b.y + dy * r, Math.max(1.2, r * 0.07), 0, Math.PI * 2); ctx.fill();
    }
  }
}

// купчинка листа или цветчета
function drawHeap(b) {
  const colors = (MAT[b.kind] || MAT.leaf).colors;
  ctx.save();
  ctx.shadowColor = 'rgba(40, 20, 10, 0.3)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = b.kind === 'petal' ? '#f2b4cb' : '#a85a26';
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = 'transparent';
  const seed = (b.x0seed = b.x0seed || (Math.random() * 1e9) | 0);
  const n = Math.round(b.r * 1.6);
  for (let i = 0; i < n; i++) {
    const r = hash(seed + i * 31);
    const a = ((r % 628) / 100), d = ((r >>> 10) % 100) / 100 * b.r * 0.85;
    ctx.save();
    ctx.translate(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d);
    ctx.rotate(((r >>> 4) % 628) / 100);
    ctx.fillStyle = colors[(r >>> 14) % colors.length];
    if (b.kind === 'petal') { ctx.beginPath(); ctx.ellipse(0, 0, 2.4, 1.5, 0, 0, Math.PI * 2); ctx.fill(); }
    else { leafPath(3.6); ctx.fill(); }
    ctx.restore();
  }
  ctx.restore();
}

function ballVisible(b) {
  if (b.state !== 'rest') return true;
  const p = piles.get(b.host.id);
  if (!p) return true;
  const i = Math.max(0, Math.min(p.n - 1, colAt(p, b.x)));
  return !!p.vis[i];
}

function drawFallers() {
  const kind = SEASONS[season].kind;
  if (kind === 'flake') {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    for (const f of fallers) { if (f.y < -5 || f.kind !== 'flake') continue; ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); }
    ctx.fill();
    ctx.strokeStyle = 'rgba(110, 130, 175, 0.55)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (const f of fallers) { if (f.z < 0.75 || f.y < -5 || f.kind !== 'flake') continue; ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); }
    ctx.stroke();
  }
  for (const f of fallers) {
    if (f.kind === 'flake' || f.y < -10) continue;
    ctx.save();
    ctx.translate(f.x, f.y);
    if (f.kind === 'leaf') {
      ctx.rotate(f.rot);
      ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(f.ph * 1.3)));
      ctx.fillStyle = f.color;
      leafPath(f.r); ctx.fill();
      ctx.strokeStyle = 'rgba(80, 35, 10, 0.55)';
      ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(-f.r * 1.15, 0); ctx.lineTo(f.r * 0.9, 0); ctx.stroke();
    } else if (f.kind === 'petal') {
      ctx.rotate(f.rot);
      ctx.scale(1, 0.3 + 0.7 * Math.abs(Math.cos(f.ph * 1.5)));
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.ellipse(0, 0, f.r, f.r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(190, 90, 130, 0.35)';
      ctx.lineWidth = 0.5; ctx.stroke();
    } else {
      // глухарчев пух
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let a = 0; a < 8; a++) {
        const an = (a / 8) * Math.PI * 2 + f.rot * 0.2;
        ctx.moveTo(0, 0); ctx.lineTo(Math.cos(an) * f.r, Math.sin(an) * f.r - f.r * 0.3);
      }
      ctx.moveTo(0, 0); ctx.lineTo(0, f.r * 1.4);
      ctx.stroke();
      ctx.fillStyle = 'rgba(160, 140, 110, 0.9)';
      ctx.beginPath(); ctx.arc(0, f.r * 1.4, 0.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawBits() {
  for (const b of bits) {
    if (b.m === 'snow') continue;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.fillStyle = b.color;
    if (b.m === 'leaf') { leafPath(b.r * 1.8); ctx.fill(); }
    else { ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.2, b.r * 0.75, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  for (const b of bits) { if (b.m !== 'snow') continue; ctx.moveTo(b.x + b.r, b.y); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); }
  ctx.fill();
  ctx.strokeStyle = 'rgba(110, 130, 175, 0.55)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (const b of bits) { if (b.m !== 'snow') continue; ctx.moveTo(b.x + b.r, b.y); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); }
  ctx.stroke();
}

function drawDigger() {
  const g = digger;
  if (!g) return;
  const d = g.d;
  ctx.save();
  ctx.translate(g.x, g.y + 1);
  ctx.scale(d, 1);
  const shake = g.state === 'drive' ? Math.sin(g.bob * 0.6) * 0.4 : 0;
  ctx.translate(0, shake);

  ctx.fillStyle = '#2f3440';
  roundRect(-22, -9, 40, 9, 4.5); ctx.fill();
  ctx.fillStyle = '#7b8494';
  for (const wx of [-16.5, -8, 0.5, 9.5]) { ctx.beginPath(); ctx.arc(wx, -4.5, 2.8, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#1f232c';
  for (const wx of [-16.5, -8, 0.5, 9.5]) { ctx.beginPath(); ctx.arc(wx, -4.5, 1.1, 0, Math.PI * 2); ctx.fill(); }

  ctx.fillStyle = '#f2b705';
  ctx.strokeStyle = '#a87c00';
  ctx.lineWidth = 1;
  roundRect(-20, -21, 30, 12, 2); ctx.fill(); ctx.stroke();
  roundRect(-18, -35, 16, 15, 2.5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#a9dcff';
  roundRect(-15.5, -32.5, 11, 8.5, 1.5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.7)';
  ctx.fillRect(-14.5, -31.5, 3, 6);
  ctx.fillStyle = '#4b5261';
  ctx.fillRect(-23, -29, 2.6, 9);
  if (season === 'winter') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(-10, -35.5, 8, 2.2, 0, 0, Math.PI * 2); ctx.fill();
  }

  const a = g.arm;
  const boom = 0.45 + a * 0.6;
  const stick = -1.2 + a * 1.1;
  const px = 8, py = -18;
  const bx = px + 17 * Math.cos(boom), by = py - 17 * Math.sin(boom);
  const sx = bx + 14 * Math.cos(stick), sy = by - 14 * Math.sin(stick);
  ctx.strokeStyle = '#e0a400';
  ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(bx, by); ctx.lineTo(sx, sy); ctx.stroke();
  ctx.strokeStyle = '#8a6600';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(px - 2, py + 2); ctx.lineTo(bx - 1, by + 3); ctx.stroke();
  ctx.fillStyle = '#4b5261';
  ctx.beginPath(); ctx.arc(px, py, 2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(bx, by, 1.8, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-a * 1.6);
  ctx.fillStyle = '#d99e00';
  ctx.strokeStyle = '#8a6600';
  ctx.beginPath();
  ctx.moveTo(-3, -3); ctx.lineTo(6, -3); ctx.lineTo(8, 5); ctx.lineTo(-4, 5); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5c636f';
  for (const tx of [-3, 0.5, 4]) { ctx.beginPath(); ctx.moveTo(tx, 5); ctx.lineTo(tx + 1.4, 7.5); ctx.lineTo(tx + 2.8, 5); ctx.fill(); }
  const fill = Math.min(1, g.load / (Math.PI * g.target * g.target));
  if (fill > 0.05 && a < 0.6) {
    const m = mat();
    ctx.fillStyle = m === 'leaf' ? '#d0782f' : m === 'petal' ? '#f6bfd6' : '#ffffff';
    ctx.beginPath(); ctx.ellipse(1.5, -3, 4 + fill * 2, 1.5 + fill * 2.5, 0, Math.PI, 0); ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

// ---------- Storm: дъжд, светкавици, гръмотевици ----------
let drops = [];
let splashes = [];
const RAIN = { light: 70, steady: 160, flurry: 340 };

function newDrop(anywhere) {
  const z = rand(0.5, 1.2);
  return { x: rand(-W * 0.2, W * 1.2), y: anywhere ? rand(-H * 0.2, H) : rand(-120, -10), z, v: 9 + z * 6, len: 9 + z * 10 };
}

function updateRain(k) {
  if (!settings.rain) { drops.length = 0; splashes.length = 0; return; }
  const target = Math.round(((RAIN[settings.fall] || RAIN.steady) * W) / 1000);
  if (drops.length === 0) while (drops.length < target) drops.push(newDrop(true));
  while (drops.length < target) drops.push(newDrop(false));
  if (drops.length > target) drops.length = target;
  const wx = settings.wind.x * 5;
  for (let n = 0; n < drops.length; n++) {
    const d = drops[n];
    d.vx = (wx - 0.6) * d.z;
    const ny = d.y + d.v * d.z * k * (1 + settings.wind.y * 0.3);
    const nx = d.x + d.vx * k;
    if (d.z > 0.7) {
      const hit = treeHit(nx, d.y, ny) || surfaceHit(nx, d.y, ny);
      if (hit) {
        const sy = hit.s !== undefined ? hit.s : ny;
        if (splashes.length < 600) {
          for (let j = 0; j < 3; j++) splashes.push({ x: nx, y: sy - 1, vx: rand(-1.4, 1.4) + d.vx * 0.2, vy: rand(-2.4, -0.8), life: rand(12, 22) });
        }
        drops[n] = newDrop(false);
        continue;
      }
    }
    d.x = nx; d.y = ny;
    if (d.y > H + 20 || d.x < -W * 0.3 || d.x > W * 1.3) drops[n] = newDrop(false);
  }
  for (let n = splashes.length - 1; n >= 0; n--) {
    const s = splashes[n];
    s.vy += 0.25 * k; s.x += s.vx * k; s.y += s.vy * k; s.life -= k;
    if (s.life <= 0) splashes.splice(n, 1);
  }
}

function drawRain() {
  if (!drops.length) return;
  ctx.lineCap = 'round';
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? 'rgba(200, 215, 240, 0.7)' : 'rgba(160, 180, 215, 0.45)';
    ctx.lineWidth = pass ? 1.3 : 0.9;
    ctx.beginPath();
    for (const d of drops) {
      if ((d.z > 0.9) !== !!pass) continue;
      const ratio = d.vx / (d.v * d.z);
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - ratio * d.len, d.y - d.len);
    }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(210, 225, 245, 0.85)';
  ctx.beginPath();
  for (const s of splashes) { ctx.moveTo(s.x + 1, s.y); ctx.arc(s.x, s.y, 1, 0, Math.PI * 2); }
  ctx.fill();
}

let nextStrike = performance.now() + rand(3000, 7000);
let bolt = null;

function stormGap() {
  const m = settings.fall === 'flurry' ? 0.55 : settings.fall === 'light' ? 1.6 : 1;
  return rand(8000, 22000) * m;
}

function makeBolt() {
  const segs = [];
  let x = rand(W * 0.1, W * 0.9), y = -5;
  const endY = rand(H * 0.45, H * 0.85);
  const drift = rand(-0.4, 0.4);
  const main = [[x, y]];
  while (y < endY) {
    y += rand(10, 26);
    x += rand(-16, 16) + drift * 10;
    main.push([x, y]);
    // разклонения
    if (Math.random() < 0.18 && y < endY * 0.85) {
      const br = [[x, y]];
      let bx = x, by = y;
      const dir = Math.random() < 0.5 ? -1 : 1;
      const n = 3 + ((Math.random() * 5) | 0);
      for (let j = 0; j < n; j++) { bx += dir * rand(6, 18); by += rand(8, 18); br.push([bx, by]); }
      segs.push({ pts: br, w: 1.1 });
    }
  }
  segs.unshift({ pts: main, w: 2.6 });
  return { segs, t0: performance.now() };
}

function updateStorm(now) {
  if (!settings.lightning && !settings.thunder) return;
  if (now < nextStrike) return;
  nextStrike = now + stormGap();
  const strong = Math.random();
  if (settings.lightning) bolt = makeBolt();
  if (settings.thunder && PRIMARY) {
    const delay = settings.lightning ? rand(300, 2400) : 0;
    setTimeout(() => thunderSound(strong), delay);
  }
}

function drawStorm(now) {
  if (!bolt) return;
  const age = now - bolt.t0;
  if (age > 420) { bolt = null; return; }
  // трептене: светва, угасва за миг, светва отново, гасне
  const a = age < 70 ? 1 : age < 130 ? 0.25 : age < 220 ? 0.9 : Math.max(0, 1 - (age - 220) / 200);
  ctx.fillStyle = `rgba(205, 218, 255, ${0.16 * a})`;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(170, 200, 255, 0.95)';
  ctx.shadowBlur = 14;
  for (const s of bolt.segs) {
    ctx.strokeStyle = `rgba(235, 242, 255, ${a})`;
    ctx.lineWidth = s.w;
    ctx.beginPath();
    s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
  ctx.restore();
}

// Гръмотевица, синтезирана от шум — без звукови файлове
let audio = null;
function thunderSound(strength) {
  if (settings.paused || fullscreen || !settings.thunder) return;
  try {
    audio = audio || new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    const ac = audio, sr = ac.sampleRate;
    const dur = 2.5 + strength * 2.5;
    const buf = ac.createBuffer(1, Math.floor(sr * dur), sr);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; // кафяв шум — дълбок тътен
      data[i] = last * 3.5;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, ac.currentTime);
    lp.frequency.exponentialRampToValueAtTime(90, ac.currentTime + dur * 0.7);
    const g = ac.createGain();
    const t = ac.currentTime, peak = 0.35 + strength * 0.45;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.04);
    g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.5);
    g.gain.linearRampToValueAtTime(peak * 0.55, t + 0.9);   // втори тътен
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(lp).connect(g).connect(ac.destination);
    src.start(t);
    src.stop(t + dur);
  } catch { /* без звук */ }
}

// ---------- Изненада: нещо полита към екрана и се залепва ----------
// Winter — снежна топка, autumn — листо, spring — цвете, summer — балон с вода.
const THROW_EVERY = { rare: 600, sometimes: 240, often: 60 }; // секунди
let splat = null;
let spray = [];
let nextThrow = performance.now() + 20000;

function throwGap() {
  const s = THROW_EVERY[settings.throwEvery] || THROW_EVERY.sometimes;
  return rand(0.6, 1.4) * s * 1000;
}

function startThrow(now) {
  const fromLeft = Math.random() < 0.5;
  splat = {
    kind: season, t0: now, seed: (Math.random() * 1e9) | 0,
    x: rand(W * 0.22, W * 0.78), y: rand(H * 0.2, H * 0.55),
    sx: fromLeft ? rand(-80, W * 0.2) : rand(W * 0.8, W + 80), sy: H + 60,
    R: rand(85, 125) * Math.min(1.6, Math.max(0.8, sizeMul())),
    spin: rand(-6, 6), hit: false, dy: 0, vy: 0, rot: rand(-0.5, 0.5), alpha: 1,
    petals: null, drips: [],
  };
}

const FLY = 420;                                  // мс полет към екрана
const STICK = { winter: 5500, autumn: 4200, spring: 3800, summer: 3200 };

function impact(s) {
  s.hit = true;
  const colors = s.kind === 'winter' ? ['#ffffff', '#eef3fc']
    : s.kind === 'summer' ? ['rgba(150,200,255,0.75)', 'rgba(190,225,255,0.8)']
    : s.kind === 'spring' ? MAT.petal.colors : MAT.leaf.colors;
  const n = s.kind === 'autumn' ? 10 : 34;
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), v = rand(2, 7);
    spray.push({ x: s.x + Math.cos(a) * s.R * 0.4, y: s.y + Math.sin(a) * s.R * 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2,
      r: rand(1.5, 4.5) * (s.kind === 'autumn' ? 1.6 : 1), color: pick(colors), life: rand(30, 60), rot: rand(0, 6), kind: s.kind });
  }
  if (s.kind === 'summer') {
    for (let i = 0; i < 9; i++) s.drips.push({ ox: rand(-0.75, 0.75) * s.R, oy: rand(-0.2, 0.5) * s.R, len: 0, sp: rand(0.6, 2.2), w: rand(2.5, 5) });
  }
  if (s.kind === 'winter') {
    for (let i = 0; i < 5; i++) s.drips.push({ ox: rand(-0.6, 0.6) * s.R, oy: rand(0.4, 0.75) * s.R, len: 0, sp: rand(0.15, 0.5), w: rand(6, 12) });
  }
}

function updateThrow(now, k) {
  if (settings.throwEvery === 'off') { nextThrow = now + 30000; }
  else if (!splat && PRIMARY && now > nextThrow) { startThrow(now); nextThrow = now + throwGap(); }

  for (let n = spray.length - 1; n >= 0; n--) {
    const p = spray[n];
    p.vy += 0.3 * k; p.x += p.vx * k; p.y += p.vy * k; p.life -= k; p.rot += 0.1 * k;
    if (p.life <= 0 || p.y > H + 20) spray.splice(n, 1);
  }

  const s = splat;
  if (!s) return;
  const age = now - s.t0;
  if (age < FLY) return;
  if (!s.hit) impact(s);
  const stuck = age - FLY;
  const stay = STICK[s.kind] || 4000;

  if (s.kind === 'winter' || s.kind === 'summer') {
    for (const d of s.drips) d.len = Math.min(s.R * (s.kind === 'summer' ? 3 : 1.1), d.len + d.sp * k);
    if (stuck > stay) {
      s.vy = Math.min(s.kind === 'winter' ? 1.2 : 2, s.vy + (s.kind === 'winter' ? 0.01 : 0.02) * k); s.dy += s.vy * k;
      s.alpha = Math.max(0, s.alpha - (s.kind === 'winter' ? 0.0045 : 0.01) * k);
      if (s.kind === 'winter' && Math.random() < 0.2 && bits.length < MAX_BITS) {
        addBit(s.x + rand(-s.R, s.R) * 0.6, s.y + s.dy + s.R * 0.6, rand(-0.5, 0.5), 0, rand(1.5, 3), true, '#ffffff');
      }
    }
  } else if (s.kind === 'autumn') {
    if (stuck > stay) {
      // листото се отлепва и пада, люлеейки се
      s.vy = Math.min(3.2, s.vy + 0.06 * k); s.dy += s.vy * k;
      s.rot += Math.sin(stuck / 260) * 0.03 * k;
      s.x += Math.sin(stuck / 300) * 1.4 * k;
    }
  } else if (s.kind === 'spring') {
    if (!s.petals) s.petals = [0, 1, 2, 3, 4].map(i => ({ i, off: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0 }));
    if (stuck > stay) {
      const idx = Math.floor((stuck - stay) / 280);
      s.petals.forEach(p => {
        if (!p.off && p.i <= idx) { p.off = true; p.vx = rand(-1, 1); p.vy = rand(-0.5, 0.5); }
        if (p.off) { p.vy = Math.min(1.8, p.vy + 0.03 * k); p.x += (p.vx + Math.sin((stuck + p.i * 300) / 250)) * k; p.y += p.vy * k; p.rot += 0.04 * k; }
      });
      if (idx > 5) s.alpha = Math.max(0, s.alpha - 0.02 * k);
    }
  }
  const gone = s.alpha <= 0 || s.y + s.dy - s.R > H || (s.kind === 'spring' && s.petals && s.petals.every(p => p.y > H));
  if (gone || stuck > stay + 15000) splat = null;
}

// заоблено неправилно петно: точки по окръжност, свързани с гладки криви
function blobPath(x, y, R, seed, pts = 22, rough = 0.32) {
  const P = [];
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const r = R * (1 - rough / 2 + ((hash(seed + i * 17) % 1000) / 1000) * rough);
    P.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  ctx.beginPath();
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const m0 = mid(P[pts - 1], P[0]);
  ctx.moveTo(m0[0], m0[1]);
  for (let i = 0; i < pts; i++) {
    const m = mid(P[i], P[(i + 1) % pts]);
    ctx.quadraticCurveTo(P[i][0], P[i][1], m[0], m[1]);
  }
  ctx.closePath();
}

function drawBigLeaf(x, y, R, rot, color) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.shadowColor = 'rgba(30,15,5,0.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -R);
  ctx.bezierCurveTo(R * 0.75, -R * 0.75, R * 0.85, R * 0.2, 0, R * 0.85);
  ctx.bezierCurveTo(-R * 0.85, R * 0.2, -R * 0.75, -R * 0.75, 0, -R);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(90, 40, 10, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(0, -R * 0.9); ctx.lineTo(0, R * 1.15); ctx.stroke();  // средна жилка и дръжка
  ctx.lineWidth = 1.2;
  for (let i = 1; i <= 4; i++) {
    const yy = -R * 0.65 + i * R * 0.3;
    ctx.beginPath();
    ctx.moveTo(0, yy); ctx.quadraticCurveTo(R * 0.25, yy - R * 0.1, R * 0.5 * (1 - i * 0.1), yy - R * 0.28);
    ctx.moveTo(0, yy); ctx.quadraticCurveTo(-R * 0.25, yy - R * 0.1, -R * 0.5 * (1 - i * 0.1), yy - R * 0.28);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPetal(x, y, R, a) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(a);
  const g = ctx.createLinearGradient(0, 0, 0, -R);
  g.addColorStop(0, '#f48fb7'); g.addColorStop(1, '#fde2ec');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(R * 0.45, -R * 0.3, R * 0.4, -R * 0.95, 0, -R);
  ctx.bezierCurveTo(-R * 0.4, -R * 0.95, -R * 0.45, -R * 0.3, 0, 0);
  ctx.fill();
  ctx.restore();
}

function drawThrown(now) {
  for (const p of spray) {
    ctx.fillStyle = p.color;
    if (p.kind === 'autumn') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); leafPath(p.r * 1.6); ctx.fill(); ctx.restore(); }
    else if (p.kind === 'spring') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.3, p.r * 0.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
  }
  const s = splat;
  if (!s) return;
  const age = now - s.t0;

  if (age < FLY) {
    // полет: идва отдолу, расте и се върти
    const t = age / FLY, e = t * t;
    const x = s.sx + (s.x - s.sx) * t, y = s.sy + (s.y - s.sy) * t - Math.sin(t * Math.PI) * H * 0.18;
    const r = s.R * (0.12 + 0.6 * e);
    ctx.save();
    ctx.translate(x, y); ctx.rotate(s.spin * t);
    if (s.kind === 'winter') {
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#bccbe6');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    } else if (s.kind === 'summer') {
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
      g.addColorStop(0, '#9fd2ff'); g.addColorStop(1, '#2f7fd6');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2f7fd6'; ctx.beginPath(); ctx.moveTo(-r * 0.15, r * 0.95); ctx.lineTo(r * 0.15, r * 0.95); ctx.lineTo(0, r * 1.2); ctx.fill();
    } else if (s.kind === 'autumn') {
      drawBigLeaf(0, 0, r * 1.2, 0, MAT.leaf.colors[s.seed % MAT.leaf.colors.length]);
    } else {
      for (let i = 0; i < 5; i++) drawPetal(0, 0, r, (i / 5) * Math.PI * 2);
      ctx.fillStyle = '#f6c945'; ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }

  const x = s.x, y = s.y + s.dy, R = s.R;
  ctx.save();
  ctx.globalAlpha = s.alpha;
  if (s.kind === 'winter') {
    // размазана снежна топка: петно, буци наоколо, свличащи се следи
    ctx.shadowColor = 'rgba(20, 35, 80, 0.35)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#f4f8ff';
    for (const d of s.drips) { roundRect(x + d.ox - d.w / 2, y + d.oy - 4, d.w, d.len + 8, d.w / 2); ctx.fill(); }
    const g = ctx.createRadialGradient(x - R * 0.2, y - R * 0.25, R * 0.1, x, y, R * 1.1);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f1f5fd'); g.addColorStop(1, '#d3deef');
    ctx.fillStyle = g;
    blobPath(x, y, R, s.seed, 18, 0.38);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    for (let i = 0; i < 12; i++) {
      const h = hash(s.seed + i * 977);
      const a = (h % 628) / 100, d = R * (1.05 + ((h >>> 10) % 50) / 100), r = R * (0.05 + ((h >>> 16) % 10) / 100);
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r, 0, Math.PI * 2); ctx.fill();
    }
    // сенчести гънки в снега
    ctx.fillStyle = 'rgba(170, 190, 225, 0.35)';
    for (let i = 0; i < 6; i++) {
      const h = hash(s.seed * 3 + i);
      ctx.beginPath(); ctx.ellipse(x + ((h % 100) / 100 - 0.5) * R, y + (((h >>> 8) % 100) / 100 - 0.5) * R, R * 0.18, R * 0.08, (h % 314) / 100, 0, Math.PI * 2); ctx.fill();
    }
  } else if (s.kind === 'summer') {
    // пръснат балон с вода: прозрачно петно, отблясъци, стичащи се капки
    ctx.fillStyle = 'rgba(140, 195, 255, 0.28)';
    blobPath(x, y, R, s.seed, 26, 0.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 230, 255, 0.6)'; ctx.lineWidth = 2;
    ctx.stroke();
    for (const d of s.drips) {
      ctx.fillStyle = 'rgba(150, 200, 255, 0.35)';
      roundRect(x + d.ox - d.w / 2, y + d.oy, d.w, d.len, d.w / 2); ctx.fill();
      ctx.fillStyle = 'rgba(190, 225, 255, 0.7)';
      ctx.beginPath(); ctx.arc(x + d.ox, y + d.oy + d.len, d.w * 0.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.ellipse(x - R * 0.3, y - R * 0.35, R * 0.18, R * 0.07, -0.6, 0, Math.PI * 2); ctx.fill();
    // скъсаното гумено парче
    ctx.fillStyle = '#2f7fd6';
    ctx.beginPath(); ctx.moveTo(x - 8, y + R * 0.1); ctx.lineTo(x + 10, y + R * 0.05); ctx.lineTo(x + 2, y + R * 0.3); ctx.closePath(); ctx.fill();
  } else if (s.kind === 'autumn') {
    const wob = s.dy === 0 ? Math.sin(Math.min(1, (age - FLY) / 500) * Math.PI * 3) * 0.08 * (1 - Math.min(1, (age - FLY) / 500)) : 0;
    drawBigLeaf(x, y, R, s.rot + wob, MAT.leaf.colors[s.seed % MAT.leaf.colors.length]);
  } else {
    ctx.shadowColor = 'rgba(120, 40, 80, 0.3)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    const petals = s.petals || [];
    for (let i = 0; i < 5; i++) {
      const p = petals[i];
      const a = (i / 5) * Math.PI * 2 + s.rot;
      if (p && p.off) drawPetal(x + p.x, y + p.y, R, a + p.rot);
      else drawPetal(x, y, R, a);
    }
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#f6c945'; ctx.beginPath(); ctx.arc(x, y, R * 0.26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d9a21b';
    for (let i = 0; i < 9; i++) { const h = hash(s.seed + i); ctx.beginPath(); ctx.arc(x + ((h % 100) / 100 - 0.5) * R * 0.32, y + (((h >>> 8) % 100) / 100 - 0.5) * R * 0.32, 2, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

window.snow.on('throw', () => { if (PRIMARY && !splat) startThrow(performance.now()); });

// ---------- Главен цикъл ----------
let last = performance.now();
let wasHidden = false;
checkSeason();
function frame(now) {
  requestAnimationFrame(frame);
  const k = Math.min(3, (now - last) / 16.667);
  last = now;

  if (settings.paused || fullscreen) {
    if (!wasHidden) { ctx.clearRect(0, 0, W, H); wasHidden = true; }
    cur.px = cur.x; cur.py = cur.y;
    endDrag();
    updateMouseCapture();
    splat = null; spray.length = 0;
    nextThrow = Math.max(nextThrow, now + 15000); // да не хвърли веднага след паузата
    return;
  }
  wasHidden = false;

  if (cur.px > -1e3) { cur.vx = (cur.x - cur.px) / k; cur.vy = (cur.y - cur.py) / k; }
  cur.px = cur.x; cur.py = cur.y;

  if (!settings.trees && trees.length) trees = [];
  else if (settings.trees && !trees.length && pileList.length) syncTrees();

  updateFallers(k);
  if (!ctrl && !drag) sweep();
  updateBalls(k);
  updateDigger(k);
  updateTrees(k);
  updateButterflies(k);
  updateRain(k);
  updateStorm(now);
  updateThrow(now, k);
  updateBits(k);
  for (const p of pileList) relax(p);
  updateMouseCapture();

  ctx.clearRect(0, 0, W, H);
  drawStorm(now);
  for (const t of trees) drawTree(t);
  drawPiles();
  for (const b of balls) if (b.state === 'rest' && ballVisible(b)) drawBall(b);
  drawDigger();
  drawFallers();
  drawRain();
  drawBits();
  for (const b of butterflies) drawButterfly(b);
  for (const b of balls) if (b.state !== 'rest') drawBall(b);
  drawThrown(now);
}
requestAnimationFrame(frame);
