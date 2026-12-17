(function (root) {
  'use strict';

  // Motor de Soundscapes 100% procedural via Web Audio API (sem arquivos externos).
  let ac = null;
  let masterGain = null;
  let pinkBuf = null;
  let brownBuf = null;

  let rainNode = null;
  let rainFilter = null;
  let rainGain = null;

  let windNode = null;
  let windFilter = null;
  let windGain = null;

  let fireBaseNode = null;
  let fireBaseGain = null;

  let crackleTimer = null;
  let birdTimer = null;
  let suspendTimer = null;

  let state = {
    muted: true,
    rainVol: 0.55,
    windVol: 0.4,
    fireVol: 0.45,
    birdsVol: 0.4,
    rainActive: false,
    fall: 'steady',
    windSpeed: 0,
    season: 'winter',
    solarPhase: 'day',
    birdsCount: 0,
    suspended: false,
  };

  function createNoiseBuffers(ctx) {
    const sr = ctx.sampleRate;
    const len = sr * 4;

    pinkBuf = ctx.createBuffer(1, len, sr);
    const pData = pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }

    brownBuf = ctx.createBuffer(1, len, sr);
    const brData = brownBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      brData[i] = last * 2.8;
    }
  }

  function ensureAudio() {
    if (ac) return ac;
    const AudioCtx = root.AudioContext || root.webkitAudioContext;
    if (!AudioCtx) return null;
    ac = new AudioCtx();
    createNoiseBuffers(ac);

    masterGain = ac.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ac.destination);

    // Canal 1: Chuva suave / tempestade
    rainNode = ac.createBufferSource();
    rainNode.buffer = pinkBuf;
    rainNode.loop = true;
    const rainHp = ac.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 180;
    rainFilter = ac.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 2200;
    rainGain = ac.createGain();
    rainGain.gain.value = 0;
    rainNode.connect(rainHp).connect(rainFilter).connect(rainGain).connect(masterGain);
    rainNode.start();

    // Canal 2: Vento gelado / brisa nas folhas com LFO orgânico
    windNode = ac.createBufferSource();
    windNode.buffer = pinkBuf;
    windNode.loop = true;
    windFilter = ac.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 2.4;

    const windLfo = ac.createOscillator();
    windLfo.frequency.value = 0.11;
    const windLfoGain = ac.createGain();
    windLfoGain.gain.value = 120;
    windLfo.connect(windLfoGain).connect(windFilter.frequency);
    windLfo.start();

    windGain = ac.createGain();
    windGain.gain.value = 0;
    windNode.connect(windFilter).connect(windGain).connect(masterGain);
    windNode.start();

    // Canal 3: Base grave da lareira
    fireBaseNode = ac.createBufferSource();
    fireBaseNode.buffer = brownBuf;
    fireBaseNode.loop = true;
    const fireLp = ac.createBiquadFilter();
    fireLp.type = 'lowpass';
    fireLp.frequency.value = 210;
    fireBaseGain = ac.createGain();
    fireBaseGain.gain.value = 0;
    fireBaseNode.connect(fireLp).connect(fireBaseGain).connect(masterGain);
    fireBaseNode.start();

    startTimers();
    return ac;
  }

  function triggerCrackle() {
    if (!ac || ac.state !== 'running' || state.suspended || state.muted || state.fireVol < 0.02) return;
    if (Math.random() > 0.42) return;
    try {
      const now = ac.currentTime;
      const dur = 0.012 + Math.random() * 0.028;
      const src = ac.createBufferSource();
      src.buffer = pinkBuf;
      const offset = Math.random() * (pinkBuf.duration - 0.1);
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400 + Math.random() * 2800;
      bp.Q.value = 3.2;
      const g = ac.createGain();
      const amp = (0.04 + Math.random() * 0.11) * state.fireVol;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(amp, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(bp).connect(g).connect(masterGain);
      src.start(now, offset, dur + 0.01);
    } catch { }
  }

  function triggerBirdChirp() {
    if (!ac || ac.state !== 'running' || state.suspended || state.muted || state.birdsVol < 0.02) return;
    const activeEnvironment = state.birdsCount > 0 || state.season === 'spring' || state.solarPhase === 'dawn';
    if (!activeEnvironment) return;
    if (Math.random() > (state.solarPhase === 'dawn' ? 0.65 : 0.45)) return;

    try {
      const notes = 2 + ((Math.random() * 3) | 0);
      let cursor = ac.currentTime + 0.02;
      const baseFreq = 2300 + Math.random() * 1100;
      for (let i = 0; i < notes; i++) {
        const dur = 0.06 + Math.random() * 0.06;
        const osc = ac.createOscillator();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        const f0 = baseFreq + (Math.random() - 0.4) * 500;
        const f1 = f0 * (1.12 + Math.random() * 0.25);
        osc.frequency.setValueAtTime(f0, cursor);
        osc.frequency.exponentialRampToValueAtTime(f1, cursor + dur * 0.55);
        osc.frequency.exponentialRampToValueAtTime(f0 * 0.92, cursor + dur);

        const g = ac.createGain();
        const peak = (0.018 + Math.random() * 0.022) * state.birdsVol;
        g.gain.setValueAtTime(0.0001, cursor);
        g.gain.exponentialRampToValueAtTime(peak, cursor + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, cursor + dur);

        osc.connect(g).connect(masterGain);
        osc.start(cursor);
        osc.stop(cursor + dur + 0.01);
        cursor += dur + 0.04 + Math.random() * 0.08;
      }
    } catch { }
  }

  function startTimers() {
    if (!crackleTimer) crackleTimer = setInterval(triggerCrackle, 140);
    if (!birdTimer) birdTimer = setInterval(triggerBirdChirp, 2600);
  }

  function anySoundEnabled() {
    return !state.muted && !state.suspended &&
      (state.rainVol > 0.01 || state.windVol > 0.01 || state.fireVol > 0.01 || state.birdsVol > 0.01);
  }

  function update(patch) {
    if (patch) state = { ...state, ...patch };
    const wantAudio = anySoundEnabled();
    if (!ac && !wantAudio) return;

    if (!ac && wantAudio) ensureAudio();
    if (!ac) return;

    clearTimeout(suspendTimer);
    const now = ac.currentTime;

    if (!wantAudio) {
      masterGain.gain.setTargetAtTime(0.0001, now, 0.12);
      suspendTimer = setTimeout(() => {
        if (ac && !anySoundEnabled() && ac.state === 'running') {
          ac.suspend().catch(() => {});
        }
      }, 450);
      return;
    }

    if (ac.state === 'suspended') {
      ac.resume().catch(() => {});
    }
    masterGain.gain.setTargetAtTime(1.0, now, 0.18);

    // Chuva: mais brilhante e intensa quando a chuva visual está ligada
    const rainMul = state.rainActive
      ? (state.fall === 'flurry' ? 1.0 : state.fall === 'light' ? 0.55 : 0.78)
      : 0.45;
    const rainCutoff = state.rainActive
      ? (state.fall === 'flurry' ? 3600 : state.fall === 'light' ? 1900 : 2700)
      : 1450;
    rainFilter.frequency.setTargetAtTime(rainCutoff, now, 0.25);
    rainGain.gain.setTargetAtTime(state.rainVol * 0.26 * rainMul, now, 0.25);

    // Vento: varia com força real do vento e estação
    const wNorm = Math.min(1.2, Math.max(0.15, 0.2 + state.windSpeed * 0.85));
    const isCold = state.season === 'winter';
    windFilter.Q.setTargetAtTime(isCold ? 3.2 : 1.5, now, 0.3);
    windFilter.frequency.setTargetAtTime((isCold ? 280 : 420) + state.windSpeed * 260, now, 0.3);
    windGain.gain.setTargetAtTime(state.windVol * 0.18 * wNorm, now, 0.25);

    // Lareira: base grave suave (estalidos são disparados no timer)
    fireBaseGain.gain.setTargetAtTime(state.fireVol * 0.14, now, 0.25);
  }

  function playThunder(strength) {
    if (state.suspended) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    try {
      const dur = 2.5 + strength * 2.5;
      const src = ctx.createBufferSource();
      src.buffer = brownBuf;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      const t = ctx.currentTime;
      lp.frequency.setValueAtTime(900, t);
      lp.frequency.exponentialRampToValueAtTime(90, t + dur * 0.7);

      const g = ctx.createGain();
      const peak = 0.35 + strength * 0.45;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.04);
      g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.5);
      g.gain.linearRampToValueAtTime(peak * 0.55, t + 0.9);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(lp).connect(g).connect(masterGain || ctx.destination);
      src.start(t);
      src.stop(t + dur);
    } catch { }
  }

  root.SnejinkaAudio = { update, playThunder };
}(typeof window !== 'undefined' ? window : this));
