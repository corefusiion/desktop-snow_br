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
  windowBend: true,
  gravity: 1.0,
  diggerMode: 'edge',
  opacity: 1,
  solar: { mode: 'auto', intensity: 0.45 },
  audio: { muted: true, rain: 0.55, wind: 0.4, fire: 0.45, birds: 0.4 },
  birds: { enabled: true, maxCount: 4 },
  outdoor: { enabled: true, x: null, y: null, mode: 'auto', text: '' },
  characters: { enabled: true, maxCount: 4, list: [] },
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
  $('lblTool').textContent = tr('toolLabel');
  $('lblInertia').textContent = tr('inertiaLabel');
  $('inertia').setAttribute('aria-label', tr('inertiaAria'));
  $('lblGravity').textContent = tr('gravityLabel');
  $('gravity').setAttribute('aria-label', tr('gravityAria'));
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
  $('outdoorText').placeholder = tr('outdoorTextPlaceholder');
  $('outdoorText').setAttribute('aria-label', tr('outdoorTextAria'));
  $('charName').placeholder = tr('characterNamePlaceholder');
  $('charName').setAttribute('aria-label', tr('characterNameAria'));
  $('charColor').setAttribute('aria-label', tr('characterOutfitAria'));
  $('charactersMax').setAttribute('aria-label', tr('charactersMaxAria'));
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

  const grav = s.gravity !== undefined ? Math.min(2, Math.max(0.4, Number(s.gravity) || 1)) : 1;
  if (document.activeElement !== $('gravity')) $('gravity').value = grav;
  $('gravityText').textContent = grav < 0.85 ? tr('gravityLight') : grav <= 1.25 ? tr('gravityBalanced') : tr('gravityHeavy');

  const od = s.outdoor || { enabled: true, x: null, y: null, mode: 'auto', text: '' };
  $('outdoorEnabled').checked = od.enabled !== false;
  const odMode = od.mode || 'auto';
  for (const b of $('outdoorMode').children) b.setAttribute('aria-pressed', String(b.dataset.v === odMode));
  if (document.activeElement !== $('outdoorText')) $('outdoorText').value = od.text || '';
  $('outdoorText').disabled = odMode !== 'custom' || od.enabled === false;
  $('outdoorMode').style.opacity = od.enabled === false ? '.6' : '';
  $('outdoorResetBtn').disabled = od.enabled === false;

  const ch = s.characters || { enabled: true, maxCount: 4, list: [] };
  const chList = Array.isArray(ch.list) ? ch.list : [];
  $('charactersEnabled').checked = ch.enabled !== false;
  const chMax = Math.max(1, Math.min(8, Number(ch.maxCount) || 4));
  if (document.activeElement !== $('charactersMax')) $('charactersMax').value = chMax;
  $('charactersMaxText').textContent = String(chMax);
  const chActive = ch.enabled === false ? 0 : Math.min(chMax, chList.length);
  $('charactersCountText').textContent = tr('charactersCount', { n: chActive, max: chMax });
  renderCharList();
  updateCharEditorState();

  for (const b of $('storm').children) b.setAttribute('aria-pressed', String(!!s[b.dataset.k]));
  $('windowBend').checked = s.windowBend !== false;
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
    outdoor: patch.outdoor ? { ...(s.outdoor || {}), ...patch.outdoor } : s.outdoor,
    characters: patch.characters ? { ...(s.characters || {}), ...patch.characters } : s.characters,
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
$('diggerSpawnBtn').addEventListener('click', () => window.snow.spawnDigger());
$('windowBend').addEventListener('change', e => set({ windowBend: e.target.checked }));
$('trees').addEventListener('change', e => set({ trees: e.target.checked }));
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

// ---------- Gravidade, Mini Outdoor e Personagens 2D ----------
function flashStatus(key) {
  lastStatusKey = key;
  $('status').textContent = tr(key);
}

$('gravity').addEventListener('input', e => set({ gravity: Number(e.target.value) }));
$('outdoorEnabled').addEventListener('change', e => set({ outdoor: { ...(s.outdoor || {}), enabled: e.target.checked } }));
$('outdoorMode').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  set({ outdoor: { ...(s.outdoor || {}), mode: b.dataset.v } });
});
$('outdoorText').addEventListener('input', e => {
  set({ outdoor: { ...(s.outdoor || {}), text: e.target.value.slice(0, 48) } });
});
$('outdoorResetBtn').addEventListener('click', () => {
  set({ outdoor: { ...(s.outdoor || {}), x: null, y: null } });
  flashStatus('statusOutdoorMoved');
});

$('charactersEnabled').addEventListener('change', e => set({ characters: { ...(s.characters || {}), enabled: e.target.checked } }));
$('charactersMax').addEventListener('input', e => set({ characters: { ...(s.characters || {}), maxCount: Number(e.target.value) } }));

const CHAR_SIZE = 96;
const CHAR_TMP = 128;
let charPhoto = null;
let lastCharListSig = '';
const charTmp = document.createElement('canvas');
charTmp.width = charTmp.height = CHAR_TMP;
const charTmpCtx = charTmp.getContext('2d', { willReadFrequently: true });
const charOut = document.createElement('canvas');
charOut.width = charOut.height = CHAR_SIZE;
const charOutCtx = charOut.getContext('2d');

const clampNum = (v, a, b) => Math.max(a, Math.min(b, v));

function stylizePixels(d) {
  const levels = 10, q = 255 / levels;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const nr = (lum + (r - lum) * 1.24 - 128) * 1.09 + 128;
    const ng = (lum + (g - lum) * 1.24 - 128) * 1.09 + 128;
    const nb = (lum + (b - lum) * 1.24 - 128) * 1.09 + 128;
    const qr = Math.round(clampNum(nr, 0, 255) / q) * q;
    const qg = Math.round(clampNum(ng, 0, 255) / q) * q;
    const qb = Math.round(clampNum(nb, 0, 255) / q) * q;
    d[i] = clampNum(nr + (qr - nr) * 0.6, 0, 255);
    d[i + 1] = clampNum(ng + (qg - ng) * 0.6, 0, 255);
    d[i + 2] = clampNum(nb + (qb - nb) * 0.6, 0, 255);
  }
}

// Desenha a caricatura em um canvas qualquer. O resultado final (forExport) tem fundo transparente
// fora do círculo, pronto para virar sprite em cache no overlay.
function renderCharArt(ctx, S, img, zoom, ox, oy, forExport) {
  ctx.clearRect(0, 0, S, S);
  if (!forExport) {
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, '#2a3a5c'); g.addColorStop(1, '#131c30');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.49, 0, Math.PI * 2); ctx.fill();
    if (!img) {
      ctx.fillStyle = 'rgba(200,215,240,.35)';
      ctx.beginPath(); ctx.arc(S / 2, S * 0.4, S * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(S / 2, S * 0.86, S * 0.3, S * 0.25, 0, Math.PI, 0); ctx.fill();
      ctx.restore();
      return;
    }
    ctx.restore();
  }
  if (!img) return;

  const iw = img.naturalWidth || img.width || 1, ih = img.naturalHeight || img.height || 1;
  const T = CHAR_TMP;
  const z = clampNum(Number(zoom) || 1, 1, 2.6);
  const px = clampNum(Number(ox) || 0, -1, 1), py = clampNum(Number(oy) || 0, -1, 1);
  const sc = Math.max(T / iw, T / ih) * z;
  const dw = iw * sc, dh = ih * sc;
  const dx = (T - dw) / 2 + px * (dw - T) / 2;
  const dy = (T - dh) / 2 + py * (dh - T) / 2;

  charTmpCtx.save();
  charTmpCtx.clearRect(0, 0, T, T);
  charTmpCtx.fillStyle = '#1a2238';
  charTmpCtx.fillRect(0, 0, T, T);
  charTmpCtx.imageSmoothingEnabled = true;
  charTmpCtx.imageSmoothingQuality = 'high';
  charTmpCtx.drawImage(img, dx, dy, dw, dh);
  charTmpCtx.restore();
  try {
    const frame = charTmpCtx.getImageData(0, 0, T, T);
    stylizePixels(frame.data);
    charTmpCtx.putImageData(frame, 0, 0);
  } catch { }

  ctx.save();
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.475, 0, Math.PI * 2); ctx.clip();
  ctx.drawImage(charTmp, 0, 0, T, T, 0, 0, S, S);
  const hl = ctx.createLinearGradient(0, 0, S, S);
  hl.addColorStop(0, 'rgba(255,255,255,.22)');
  hl.addColorStop(0.45, 'rgba(255,255,255,0)');
  hl.addColorStop(1, 'rgba(0,0,0,.16)');
  ctx.fillStyle = hl;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();
  ctx.lineWidth = Math.max(2.4, S * 0.045);
  ctx.strokeStyle = '#162036';
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.475, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = Math.max(1, S * 0.018);
  ctx.strokeStyle = 'rgba(255,255,255,.45)';
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.43, -2.5, -1.25); ctx.stroke();
}

function drawCharPreview() {
  const cv = $('charPreview');
  renderCharArt(cv.getContext('2d'), cv.width, charPhoto, +$('charZoom').value, +$('charOffX').value, +$('charOffY').value, false);
}

function updateCharEditorState() {
  $('charCropControls').hidden = !charPhoto;
  const name = $('charName').value.trim();
  const list = s.characters && Array.isArray(s.characters.list) ? s.characters.list : [];
  $('charAddBtn').disabled = !charPhoto || !name || list.length >= 8;
}

function renderCharList() {
  const cur = s.characters || { enabled: true, maxCount: 4, list: [] };
  const list = Array.isArray(cur.list) ? cur.list : [];
  const sig = lang() + '|' + list.map(c => c.id + ':' + c.name + ':' + (c.outfit || '') + ':' + String(c.img || '').length).join('|');
  if (sig === lastCharListSig) return;
  lastCharListSig = sig;
  const box = $('charList');
  box.textContent = '';
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'char-list__empty';
    p.textContent = tr('characterEmpty');
    box.appendChild(p);
    return;
  }
  for (const c of list) {
    const row = document.createElement('div');
    row.className = 'char-item';
    const img = document.createElement('img');
    img.alt = '';
    if (typeof c.img === 'string' && c.img.indexOf('data:image/') === 0) img.src = c.img;
    const dot = document.createElement('span');
    dot.className = 'char-item__dot';
    dot.style.background = c.outfit || '#3b82f6';
    const name = document.createElement('span');
    name.className = 'char-item__name';
    name.textContent = c.name || '';
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'char-item__del';
    del.dataset.remove = c.id || '';
    del.textContent = tr('characterRemove');
    const aria = tr('characterRemoveAria', { name: c.name || '' });
    del.title = aria;
    del.setAttribute('aria-label', aria);
    row.append(img, dot, name, del);
    box.appendChild(row);
  }
}

function addCharacter() {
  const name = $('charName').value.trim().slice(0, 18);
  if (!charPhoto || !name) return;
  const cur = s.characters || { enabled: true, maxCount: 4, list: [] };
  const list = Array.isArray(cur.list) ? cur.list.slice() : [];
  if (list.length >= 8) { flashStatus('statusCharacterLimit'); return; }
  charOutCtx.clearRect(0, 0, CHAR_SIZE, CHAR_SIZE);
  renderCharArt(charOutCtx, CHAR_SIZE, charPhoto, +$('charZoom').value, +$('charOffX').value, +$('charOffY').value, true);
  const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  list.push({ id, name, outfit: $('charColor').value || '#3b82f6', img: charOut.toDataURL('image/png') });
  charPhoto = null;
  $('charName').value = '';
  $('charPhoto').value = '';
  $('charZoom').value = '1'; $('charOffX').value = '0'; $('charOffY').value = '0';
  drawCharPreview();
  updateCharEditorState();
  set({ characters: { ...cur, list } });
  flashStatus('statusCharacterAdded');
}

$('charPhoto').addEventListener('change', e => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  if (!/^image\//i.test(file.type) || file.size > 15 * 1024 * 1024) {
    flashStatus('statusCharacterPhotoError');
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      charPhoto = img;
      $('charZoom').value = '1'; $('charOffX').value = '0'; $('charOffY').value = '0';
      const nm = $('charName');
      if (!nm.value.trim()) nm.value = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 18);
      drawCharPreview();
      updateCharEditorState();
      flashStatus('statusCharacterPhotoLoaded');
    };
    img.onerror = () => flashStatus('statusCharacterPhotoError');
    img.src = String(reader.result || '');
  };
  reader.onerror = () => flashStatus('statusCharacterPhotoError');
  reader.readAsDataURL(file);
  e.target.value = '';
});
for (const id of ['charZoom', 'charOffX', 'charOffY']) $(id).addEventListener('input', drawCharPreview);
$('charName').addEventListener('input', updateCharEditorState);
$('charAddBtn').addEventListener('click', addCharacter);
$('charList').addEventListener('click', e => {
  const btn = e.target.closest('button[data-remove]');
  if (!btn) return;
  const cur = s.characters || { enabled: true, maxCount: 4, list: [] };
  const list = (Array.isArray(cur.list) ? cur.list : []).filter(c => c.id !== btn.dataset.remove);
  set({ characters: { ...cur, list } });
  flashStatus('statusCharacterRemoved');
});
drawCharPreview();
updateCharEditorState();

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
    outdoor: ns.outdoor ? { ...(s.outdoor || {}), ...ns.outdoor } : s.outdoor,
    characters: ns.characters ? { ...(s.characters || {}), ...ns.characters } : s.characters,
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
