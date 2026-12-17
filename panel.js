'use strict';
const $ = id => document.getElementById(id);
const I18N = window.SnejinkaI18n;

let s = {
  lang: 'pt-BR',
  hemisphere: 'south',
  paused: false,
  fall: 'steady',
  tool: 'glove',
  wind: { x: 0, y: 0 },
  gusts: false,
  inertia: 1.0,
  diggerMode: 'edge',
  opacity: 1,
  solar: { mode: 'auto', intensity: 0.45 },
  audio: { muted: true, rain: 0.55, wind: 0.4, fire: 0.45, birds: 0.4 },
  birds: { enabled: true, maxCount: 4 },
  pauseOnFullscreen: true,
  pauseOnBatterySaver: true,
  batterySaver: false,
  events: { santa: true, train: true, yeti: true },
  decor: { enabled: false, x: 0.86, y: 0.72, style: 0, lights: true },
  autostart: false,
};
let lastStatusKey = 'defaultStatus';

function lang() {
  return I18N.resolveLang(s.lang);
}

function tr(key, vars) {
  return I18N.t(lang(), key, vars);
}

function seasonByDate(d = new Date(), hemi = s.hemisphere) {
  const m = d.getMonth();
  const north = m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
  if (hemi !== 'south') return north;
  return { winter: 'summer', spring: 'autumn', summer: 'winter', autumn: 'spring' }[north];
}

function solarPhaseByClock(d = new Date()) {
  const hr = d.getHours() + d.getMinutes() / 60;
  if (hr >= 5.5 && hr < 7.5) return 'dawn';
  if (hr >= 7.5 && hr < 17.0) return 'day';
  if (hr >= 17.0 && hr < 18.75) return 'sunset';
  return 'night';
}

function applyLocale() {
  const L = lang();
  document.documentElement.lang = L;
  document.title = tr('panelTitle');

  for (const el of document.querySelectorAll('[data-i18n]')) {
    el.textContent = tr(el.dataset.i18n);
  }
  for (const b of $('langSwitch').children) {
    b.setAttribute('aria-pressed', String(b.dataset.lang === L));
  }
  $('langSwitch').title = tr('langSwitchTitle');
  $('grip').title = tr('dragPanelTitle');
  $('lblSeason').textContent = tr('seasonLabel');
  $('lblSolar').textContent = tr('solarLabel');
  $('solarInt').setAttribute('aria-label', tr('solarIntensityAria'));
  $('lblPrecipitation').textContent = tr('precipitationLabel');
  $('lblSize').textContent = tr('sizeLabel');
  $('size').setAttribute('aria-label', tr('sizeAria'));
  $('lblOpacity').textContent = tr('opacityLabel');
  $('opacity').setAttribute('aria-label', tr('opacityAria'));
  $('lblStorm').textContent = tr('stormLabel');
  $('lblSurprise').textContent = tr('surpriseLabel');
  $('throwNow').textContent = tr('throwNow');
  $('throwNow').title = tr('throwNowTitle');
  $('lblTool').textContent = tr('toolLabel');
  $('lblInertia').textContent = tr('inertiaLabel');
  $('inertia').setAttribute('aria-label', tr('inertiaAria'));
  $('lblWind').textContent = tr('windLabel');
  $('gustsBtn').textContent = '〰️ ' + tr('windGusts');
  $('gustsBtn').title = tr('windGustsTitle');
  $('windReset').title = tr('windResetTitle');
  $('pad').setAttribute('aria-label', tr('windAria'));
  $('dirN').textContent = tr('compassN');
  $('dirS').textContent = tr('compassS');
  $('dirE').textContent = tr('compassE');
  $('dirW').textContent = tr('compassW');
  $('lblEvents').textContent = tr('eventsAutoLabel');
  $('lblDiggerMode').textContent = tr('diggerModeLabel');
  $('birdsCount').setAttribute('aria-label', tr('birdsCountAria'));
  $('lblDecor').textContent = tr('decorSectionLabel');
  $('lblAudio').textContent = tr('audioSectionLabel');
  $('lblSmartPause').textContent = tr('smartPauseLabel');
  $('hint').innerHTML = tr('hintHtml');
  if (lastStatusKey) $('status').textContent = tr(lastStatusKey);
}

function render() {
  applyLocale();
  $('pause').setAttribute('aria-pressed', String(!!s.paused));
  $('pause').title = tr(s.paused ? 'resumeTitle' : 'pauseTitle');
  for (const b of $('fall').children) b.setAttribute('aria-pressed', String(b.dataset.v === s.fall));
  for (const b of $('tools').children) b.setAttribute('aria-pressed', String(b.dataset.v === s.tool));
  $('autostart').checked = !!s.autostart;
  $('digger').checked = s.digger !== false;
  $('trees').checked = s.trees !== false;

  const hemi = s.hemisphere === 'north' ? 'north' : 'south';
  $('hemisphereBtn').textContent = '🌎 ' + tr(hemi === 'south' ? 'hemisphereSouth' : 'hemisphereNorth');
  $('hemisphereBtn').title = tr(hemi === 'south' ? 'hemisphereSouthTitle' : 'hemisphereNorthTitle');

  const se = s.season || 'winter';
  for (const b of $('season').children) b.setAttribute('aria-pressed', String(b.dataset.v === se));
  const names = {
    winter: tr('seasonWinter'),
    spring: tr('seasonSpring'),
    summer: tr('seasonSummer'),
    autumn: tr('seasonAutumn'),
  };
  const byDate = seasonByDate(new Date(), hemi);
  $('seasonNow').textContent = se === 'auto' ? tr('seasonNowPrefix') + names[byDate] : '';

  const sol = s.solar || { mode: 'auto', intensity: 0.45 };
  const sMode = sol.mode || 'auto';
  for (const b of $('solarMode').children) b.setAttribute('aria-pressed', String(b.dataset.v === sMode));
  const solarNames = {
    dawn: tr('solarDawn'),
    day: tr('solarDay'),
    sunset: tr('solarSunset'),
    night: tr('solarNight'),
  };
  $('solarNow').textContent = sMode === 'auto' ? tr('solarNowPrefix') + solarNames[solarPhaseByClock()] : '';
  const sInt = sol.intensity !== undefined ? Math.min(1, Math.max(0, sol.intensity)) : 0.45;
  if (document.activeElement !== $('solarInt')) $('solarInt').value = sInt;
  $('solarIntText').textContent = Math.round(sInt * 100) + '%';

  const dMode = s.diggerMode || 'edge';
  for (const b of $('diggerMode').children) b.setAttribute('aria-pressed', String(b.dataset.v === dMode));

  const bc = s.birds || { enabled: true, maxCount: 4 };
  $('birdsEnabled').checked = bc.enabled !== false;
  const maxBirds = Math.max(1, Math.min(8, bc.maxCount || 4));
  if (document.activeElement !== $('birdsCount')) $('birdsCount').value = maxBirds;
  $('birdsCount').disabled = bc.enabled === false;
  $('birdsCountText').textContent = String(maxBirds);

  const au = s.audio || { muted: true, rain: 0.55, wind: 0.4, fire: 0.45, birds: 0.4 };
  const isMuted = !!au.muted;
  $('audioMuteBtn').setAttribute('aria-pressed', String(isMuted));
  $('audioMuteBtn').textContent = (isMuted ? '🔇 ' : '🔊 ') + tr(isMuted ? 'audioMuteBtn' : 'audioActiveBtn');
  const setAu = (id, txtId, val) => {
    const v = val !== undefined ? Math.min(1, Math.max(0, val)) : 0.4;
    if (document.activeElement !== $(id)) $(id).value = v;
    $(txtId).textContent = Math.round(v * 100) + '%';
  };
  setAu('audioRain', 'audioRainText', au.rain);
  setAu('audioWind', 'audioWindText', au.wind);
  setAu('audioFire', 'audioFireText', au.fire);
  setAu('audioBirds', 'audioBirdsText', au.birds);
  const eff = se === 'auto' ? byDate : se;
  const sz = (s.sizes && s.sizes[eff]) || 1;
  $('sizeSeason').textContent = names[eff];
  if (document.activeElement !== $('size')) $('size').value = sz;
  $('sizeText').textContent = '×' + Number(sz).toFixed(1);

  const op = s.opacity > 0 ? Math.min(1, Math.max(0.3, s.opacity)) : 1;
  if (document.activeElement !== $('opacity')) $('opacity').value = op;
  $('opacityText').textContent = Math.round(op * 100) + '%';

  const inVal = s.inertia !== undefined ? Math.min(2, Math.max(0, s.inertia)) : 1;
  if (document.activeElement !== $('inertia')) $('inertia').value = inVal;
  $('inertiaText').textContent = inVal <= 0.05 ? tr('inertiaOff') : inVal < 1.35 ? tr('inertiaNormal') : tr('inertiaStrong');

  for (const b of $('storm').children) b.setAttribute('aria-pressed', String(!!s[b.dataset.k]));
  const te = s.throwEvery || 'sometimes';
  for (const b of $('throwEvery').children) b.setAttribute('aria-pressed', String(b.dataset.v === te));
  $('gustsBtn').setAttribute('aria-pressed', String(!!s.gusts));

  const ev = s.events || {};
  $('evSanta').checked = ev.santa !== false;
  $('evTrain').checked = ev.train !== false;
  $('evYeti').checked = ev.yeti !== false;

  const dc = s.decor || {};
  $('decorEnabled').checked = !!dc.enabled;
  $('decorLightsBtn').setAttribute('aria-pressed', String(dc.lights !== false));
  $('decorStyleBtn').disabled = !dc.enabled;
  $('decorLightsBtn').disabled = !dc.enabled;
  $('decorResetBtn').disabled = !dc.enabled;

  $('pauseFullscreen').checked = s.pauseOnFullscreen !== false;
  $('pauseBattery').checked = s.pauseOnBatterySaver !== false;
  $('batteryBadge').classList.toggle('show', !!s.batterySaver);

  drawWind();
}

function drawWind() {
  const wx = (s.wind && s.wind.x) || 0;
  const wy = (s.wind && s.wind.y) || 0;
  const x = 100 + wx * 52, y = 60 + wy * 52;
  $('knob').setAttribute('cx', x.toFixed(1)); $('knob').setAttribute('cy', y.toFixed(1));
  $('arrow').setAttribute('x2', x.toFixed(1)); $('arrow').setAttribute('y2', y.toFixed(1));
  const len = Math.hypot(wx, wy);
  let text = tr('windCalm');
  if (len >= 0.08) {
    const names = tr('windDirs');
    const a = Math.atan2(wy, wx);
    const dir = names[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
    const force = tr(len < 0.4 ? 'windForceLight' : len < 0.75 ? 'windForceModerate' : 'windForceHeavy');
    text = tr('windToward', { force, dir });
  }
  $('windText').textContent = text;
}

function set(patch) {
  s = {
    ...s,
    ...patch,
    solar: patch.solar ? { ...(s.solar || {}), ...patch.solar } : s.solar,
    audio: patch.audio ? { ...(s.audio || {}), ...patch.audio } : s.audio,
    birds: patch.birds ? { ...(s.birds || {}), ...patch.birds } : s.birds,
    events: patch.events ? { ...(s.events || {}), ...patch.events } : s.events,
    decor: patch.decor ? { ...(s.decor || {}), ...patch.decor } : s.decor,
  };
  render();
  window.snow.set(patch);
}

// Alternância de abas
const panelEl = document.querySelector('.panel');
const reportHeight = () => window.snow.panelHeight(panelEl.scrollHeight + 2);

$('tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  const target = b.dataset.tab;
  for (const tBtn of $('tabs').children) {
    tBtn.setAttribute('aria-selected', String(tBtn.dataset.tab === target));
  }
  for (const pane of document.querySelectorAll('.tab-pane')) {
    pane.classList.toggle('active', pane.dataset.pane === target);
  }
  reportHeight();
});

$('langSwitch').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b && b.dataset.lang) set({ lang: b.dataset.lang });
});
$('pause').addEventListener('click', () => set({ paused: !s.paused }));
$('hemisphereBtn').addEventListener('click', () => set({ hemisphere: s.hemisphere === 'north' ? 'south' : 'north' }));
$('fall').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set({ fall: b.dataset.v }); });
$('tools').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set({ tool: b.dataset.v }); });
$('clear').addEventListener('click', () => {
  window.snow.clear();
  lastStatusKey = 'clearStatus';
  $('status').textContent = tr('clearStatus');
});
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
  const eff = !s.season || s.season === 'auto' ? seasonByDate(new Date(), s.hemisphere) : s.season;
  set({ sizes: { winter: 1, spring: 1, summer: 1, autumn: 1, ...(s.sizes || {}), [eff]: Number(e.target.value) } });
});
$('opacity').addEventListener('input', e => set({ opacity: Number(e.target.value) }));
$('inertia').addEventListener('input', e => set({ inertia: Number(e.target.value) }));
$('season').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set({ season: b.dataset.v }); });
$('solarMode').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) set({ solar: { ...(s.solar || {}), mode: b.dataset.v } });
});
$('solarInt').addEventListener('input', e => set({ solar: { ...(s.solar || {}), intensity: Number(e.target.value) } }));
$('diggerMode').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) set({ diggerMode: b.dataset.v });
});
$('birdsEnabled').addEventListener('change', e => set({ birds: { ...(s.birds || {}), enabled: e.target.checked } }));
$('birdsCount').addEventListener('input', e => set({ birds: { ...(s.birds || {}), maxCount: Number(e.target.value) } }));

$('audioMuteBtn').addEventListener('click', () => set({ audio: { ...(s.audio || {}), muted: !(s.audio && s.audio.muted) } }));
const bindAudioSlider = (id, key) => {
  $(id).addEventListener('input', e => {
    set({ audio: { ...(s.audio || {}), muted: false, [key]: Number(e.target.value) } });
  });
};
bindAudioSlider('audioRain', 'rain');
bindAudioSlider('audioWind', 'wind');
bindAudioSlider('audioFire', 'fire');
bindAudioSlider('audioBirds', 'birds');

$('gustsBtn').addEventListener('click', () => set({ gusts: !s.gusts }));

$('evSanta').addEventListener('change', e => set({ events: { ...(s.events || {}), santa: e.target.checked } }));
$('evTrain').addEventListener('change', e => set({ events: { ...(s.events || {}), train: e.target.checked } }));
$('evYeti').addEventListener('change', e => set({ events: { ...(s.events || {}), yeti: e.target.checked } }));
for (const btn of document.querySelectorAll('[data-trigger]')) {
  btn.addEventListener('click', () => window.snow.triggerEvent(btn.dataset.trigger));
}

$('decorEnabled').addEventListener('change', e => set({ decor: { ...(s.decor || {}), enabled: e.target.checked } }));
$('decorStyleBtn').addEventListener('click', () => {
  const cur = s.decor || {};
  set({ decor: { ...cur, style: ((cur.style || 0) + 1) % 3 } });
});
$('decorLightsBtn').addEventListener('click', () => {
  const cur = s.decor || {};
  set({ decor: { ...cur, lights: cur.lights === false } });
});
$('decorResetBtn').addEventListener('click', () => {
  const cur = s.decor || {};
  set({ decor: { ...cur, x: 0.86, y: 0.72 } });
});

$('pauseFullscreen').addEventListener('change', e => set({ pauseOnFullscreen: e.target.checked }));
$('pauseBattery').addEventListener('change', e => set({ pauseOnBatterySaver: e.target.checked }));

$('quit').addEventListener('click', () => window.snow.quit());
$('windReset').addEventListener('click', () => set({ wind: { x: 0, y: 0 } }));

// Controle radial do vento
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

window.snow.on('settings', ns => {
  s = {
    ...s,
    ...ns,
    solar: ns.solar ? { ...(s.solar || {}), ...ns.solar } : s.solar,
    audio: ns.audio ? { ...(s.audio || {}), ...ns.audio } : s.audio,
    birds: ns.birds ? { ...(s.birds || {}), ...ns.birds } : s.birds,
    events: ns.events ? { ...(s.events || {}), ...ns.events } : s.events,
    decor: ns.decor ? { ...(s.decor || {}), ...ns.decor } : s.decor,
  };
  render();
});
window.snow.on('status', payload => {
  if (payload && typeof payload === 'object' && payload.key) {
    lastStatusKey = payload.key;
    $('status').textContent = tr(payload.key);
  } else {
    lastStatusKey = null;
    $('status').textContent = String(payload || '');
  }
});
render();

new ResizeObserver(reportHeight).observe(panelEl);
reportHeight();
