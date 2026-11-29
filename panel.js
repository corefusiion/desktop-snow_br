'use strict';
const $ = id => document.getElementById(id);
let s = { paused: false, fall: 'steady', tool: 'glove', wind: { x: 0, y: 0 }, autostart: false };

function render() {
  $('pause').setAttribute('aria-pressed', String(!!s.paused));
  $('pause').title = s.paused ? 'Resume snow' : 'Pause';
  for (const b of $('fall').children) b.setAttribute('aria-pressed', String(b.dataset.v === s.fall));
  for (const b of $('tools').children) b.setAttribute('aria-pressed', String(b.dataset.v === s.tool));
  $('autostart').checked = !!s.autostart;
  $('digger').checked = s.digger !== false;
  $('trees').checked = s.trees !== false;
  const se = s.season || 'winter';
  for (const b of $('season').children) b.setAttribute('aria-pressed', String(b.dataset.v === se));
  const names = { winter: 'winter', spring: 'spring', summer: 'summer', autumn: 'autumn' };
  const m = new Date().getMonth();
  const byDate = m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
  $('seasonNow').textContent = se === 'auto' ? 'now: ' + names[byDate] : '';
  const eff = se === 'auto' ? byDate : se;
  const sz = (s.sizes && s.sizes[eff]) || 1;
  $('sizeSeason').textContent = names[eff];
  if (document.activeElement !== $('size')) $('size').value = sz;
  $('sizeText').textContent = '×' + Number(sz).toFixed(1);
  for (const b of $('storm').children) b.setAttribute('aria-pressed', String(!!s[b.dataset.k]));
  const te = s.throwEvery || 'sometimes';
  for (const b of $('throwEvery').children) b.setAttribute('aria-pressed', String(b.dataset.v === te));
  drawWind();
}

function drawWind() {
  const x = 100 + s.wind.x * 52, y = 60 + s.wind.y * 52;
  $('knob').setAttribute('cx', x.toFixed(1)); $('knob').setAttribute('cy', y.toFixed(1));
  $('arrow').setAttribute('x2', x.toFixed(1)); $('arrow').setAttribute('y2', y.toFixed(1));
  const len = Math.hypot(s.wind.x, s.wind.y);
  let text = 'Calm';
  if (len >= 0.08) {
    const names = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
    const a = Math.atan2(s.wind.y, s.wind.x);
    const dir = names[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
    const force = len < 0.4 ? 'Light' : len < 0.75 ? 'Moderate' : 'Heavy';
    text = `${force} · toward ${dir}`;
  }
  $('windText').textContent = text;
}

function set(patch) { s = { ...s, ...patch }; render(); window.snow.set(patch); }

$('pause').addEventListener('click', () => set({ paused: !s.paused }));
$('fall').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set({ fall: b.dataset.v }); });
$('tools').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set({ tool: b.dataset.v }); });
$('clear').addEventListener('click', () => { window.snow.clear(); $('status').textContent = 'Snow cleared'; });
$('autostart').addEventListener('change', e => set({ autostart: e.target.checked }));
$('digger').addEventListener('change', e => set({ digger: e.target.checked }));
$('trees').addEventListener('change', e => set({ trees: e.target.checked }));
$('throwEvery').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set({ throwEvery: b.dataset.v }); });
$('throwNow').addEventListener('click', () => window.snow.throwNow());
$('storm').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) set({ [b.dataset.k]: !s[b.dataset.k] });
});
$('size').addEventListener('input', e => {
  const m = new Date().getMonth();
  const byDate = m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
  const eff = !s.season || s.season === 'auto' ? byDate : s.season;
  set({ sizes: { winter: 1, spring: 1, summer: 1, autumn: 1, ...(s.sizes || {}), [eff]: Number(e.target.value) } });
});
$('season').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set({ season: b.dataset.v }); });
$('quit').addEventListener('click', () => window.snow.quit());
$('windReset').addEventListener('click', () => set({ wind: { x: 0, y: 0 } }));

// Подложка за вятъра
const pad = $('pad');
function padTo(ev) {
  const svg = pad.querySelector('svg');
  const pt = svg.createSVGPoint();
  pt.x = ev.clientX; pt.y = ev.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse());
  let x = (p.x - 100) / 52, y = (p.y - 60) / 52;
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  if (len < 0.08) { x = 0; y = 0; }
  s.wind = { x: +x.toFixed(3), y: +y.toFixed(3) };
  drawWind();
}
let dragging = false;
pad.addEventListener('pointerdown', e => { dragging = true; pad.setPointerCapture(e.pointerId); padTo(e); window.snow.set({ wind: s.wind }); });
pad.addEventListener('pointermove', e => { if (dragging) { padTo(e); window.snow.set({ wind: s.wind }); } });
pad.addEventListener('pointerup', () => { dragging = false; });
pad.addEventListener('keydown', e => {
  const step = 0.1;
  const w = { ...s.wind };
  if (e.key === 'ArrowLeft') w.x -= step;
  else if (e.key === 'ArrowRight') w.x += step;
  else if (e.key === 'ArrowUp') w.y -= step;
  else if (e.key === 'ArrowDown') w.y += step;
  else if (e.key === ' ') { w.x = 0; w.y = 0; }
  else return;
  e.preventDefault();
  const len = Math.hypot(w.x, w.y);
  if (len > 1) { w.x /= len; w.y /= len; }
  set({ wind: { x: +w.x.toFixed(3), y: +w.y.toFixed(3) } });
});

document.addEventListener('keydown', e => { if (e.key === 'Escape') window.snow.hidePanel(); });

window.snow.on('settings', ns => { s = { ...s, ...ns }; render(); });
window.snow.on('status', text => { $('status').textContent = text; });
render();

// съобщава височината на съдържанието, за да е прозорецът точно колкото панела
const panelEl = document.querySelector('.panel');
const reportHeight = () => window.snow.panelHeight(panelEl.scrollHeight + 2);
new ResizeObserver(reportHeight).observe(panelEl);
reportHeight();
