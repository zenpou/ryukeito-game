// 効果音と環境音。音声ファイルは使わず、すべて Web Audio で合成する。
// index.html からは SND.play / at / modal / frame / panel を呼ぶだけ。音の失敗でゲームを止めない。
const SND = (() => {
  'use strict';
  const KEY = 'ryukeito-sound';
  const conf = {on: true, master: 70, sfx: 80, amb: 60};
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (typeof saved.on === 'boolean') conf.on = saved.on;
    for (const k of ['master', 'sfx', 'amb']) if (Number.isFinite(saved[k])) conf[k] = Math.max(0, Math.min(100, saved[k]));
  } catch (e) {}
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);

  // ===== 音の部品 =====
  // ctx を渡して作るので、テストでは OfflineAudioContext で1音ずつ書き出せる
  function makeKit(ctx) {
    const white = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = white.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    function envelope(param, t, attack, dur, peak) {
      param.setValueAtTime(0.0001, t);
      param.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
      param.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    }
    // f から f2 へ動く1音
    function tone(out, t, {f, f2, type = 'sine', a = 0.004, d = 0.2, g = 0.2}) {
      const osc = ctx.createOscillator(), amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, t);
      if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t + a + d);
      envelope(amp.gain, t, a, d, g);
      osc.connect(amp).connect(out);
      osc.start(t);
      osc.stop(t + a + d + 0.02);
    }
    // 雑音をフィルタで削った音
    function hiss(out, t, {f, f2, type = 'bandpass', q = 1, a = 0.002, d = 0.1, g = 0.3}) {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain();
      src.buffer = white;
      src.loop = true;
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(f, t);
      if (f2) filter.frequency.exponentialRampToValueAtTime(f2, t + a + d);
      envelope(amp.gain, t, a, d, g);
      src.connect(filter).connect(amp).connect(out);
      src.start(t, Math.random() * 2.5);
      src.stop(t + a + d + 0.02);
    }
    // 鐘: 倍音をわずかに外して重ねる
    function bell(out, t, f, g, d) {
      [[1, 1, 1], [2.01, 0.55, 0.7], [2.76, 0.4, 0.5], [5.4, 0.18, 0.25]].forEach(([m, k, len]) =>
        tone(out, t, {f: f * m, a: 0.003, d: d * len, g: g * k}));
      hiss(out, t, {f: f * 5, d: 0.03, g: g * 0.5});
    }
    function pluck(out, t, f, g = 0.12, d = 0.5) {
      tone(out, t, {f, type: 'triangle', d, g});
      tone(out, t, {f: f * 2, d: d * 0.5, g: g * 0.35});
    }
    function chord(out, t, notes, g, d) {
      for (const f of notes) tone(out, t, {f, type: 'triangle', a: 0.25, d, g});
    }
    function drum(out, t, g = 0.5, f = 150) {
      tone(out, t, {f, f2: f * 0.45, d: 0.35, g});
      hiss(out, t, {f: 650, q: 0.8, d: 0.08, g: g * 0.7}); // スマホの小さなスピーカーでも聞こえる高さを足す
    }
    function knock(out, t, f = 420, g = 0.25) {
      tone(out, t, {f, f2: f * 0.7, d: 0.06, g});
      hiss(out, t, {f: f * 4, d: 0.025, g: g * 0.7});
    }
    return {white, tone, hiss, bell, pluck, chord, drum, knock};
  }

  // ===== 効果音 =====
  // gap: 同じ音を続けて鳴らさない間隔(秒)、len: おおよその長さ
  const SOUNDS = {
    tap: {gap: 0.04, len: 0.08, go(k, o, t) { k.tone(o, t, {f: 760, f2: 520, d: 0.035, g: 0.09}); k.hiss(o, t, {f: 2200, d: 0.015, g: 0.09}); }},
    place: {gap: 0.08, len: 0.25, go(k, o, t) { k.knock(o, t, 380, 0.2); k.knock(o, t + 0.09, 520, 0.2); }},
    deny: {gap: 0.15, len: 0.3, go(k, o, t) { for (const q of [0, 0.11]) k.tone(o, t + q, {f: 175, f2: 130, type: 'triangle', d: 0.09, g: 0.26}); }},
    good: {gap: 0.5, len: 0.6, go(k, o, t) { k.pluck(o, t, 659, 0.07, 0.35); k.pluck(o, t + 0.09, 880, 0.07, 0.45); }},
    bad: {gap: 0.6, len: 0.7, go(k, o, t) { k.pluck(o, t, 392, 0.13, 0.35); k.pluck(o, t + 0.13, 311, 0.13, 0.5); }},
    page: {gap: 0.3, len: 0.35, go(k, o, t) { k.hiss(o, t, {f: 1800, f2: 4200, a: 0.08, d: 0.12, g: 0.13}); k.hiss(o, t + 0.14, {f: 3600, f2: 1500, a: 0.03, d: 0.12, g: 0.1}); }},
    chop: {gap: 0.09, len: 0.15, go(k, o, t) { const p = rand(0.88, 1.12); k.tone(o, t, {f: 210 * p, f2: 95 * p, d: 0.09, g: 0.32}); k.hiss(o, t, {f: 1500 * p, q: 0.8, d: 0.05, g: 0.3}); }},
    fell: {gap: 0.35, len: 1.3, go(k, o, t) {
      for (let i = 0; i < 7; i++) k.hiss(o, t + i * 0.055 + rand(0, 0.03), {f: rand(500, 1300), q: 5, d: 0.03, g: 0.3});
      k.hiss(o, t + 0.35, {f: 2600, f2: 900, a: 0.25, d: 0.45, g: 0.14});
      k.tone(o, t + 0.62, {f: 90, f2: 42, d: 0.35, g: 0.45}); k.hiss(o, t + 0.62, {f: 480, type: 'lowpass', d: 0.35, g: 0.4}); }},
    mine: {gap: 0.09, len: 0.25, go(k, o, t) { const p = rand(0.92, 1.08); k.tone(o, t, {f: 2150 * p, d: 0.12, g: 0.06}); k.tone(o, t, {f: 3420 * p, d: 0.07, g: 0.04}); k.hiss(o, t, {f: 2600, d: 0.03, g: 0.26}); k.tone(o, t, {f: 260, f2: 140, d: 0.05, g: 0.16}); }},
    crumble: {gap: 0.3, len: 0.8, go(k, o, t) { for (let i = 0; i < 9; i++) k.hiss(o, t + rand(0, 0.45), {f: rand(250, 900), q: 1.5, d: rand(0.04, 0.12), g: 0.28}); k.tone(o, t, {f: 160, f2: 60, d: 0.25, g: 0.3}); }},
    hammer: {gap: 0.09, len: 0.12, go(k, o, t) { k.knock(o, t, rand(400, 520), 0.22); }},
    built: {gap: 0.25, len: 0.8, go(k, o, t) { k.knock(o, t, 420, 0.2); k.knock(o, t + 0.11, 560, 0.2); k.pluck(o, t + 0.24, 587, 0.08, 0.45); }},
    dig: {gap: 0.12, len: 0.2, go(k, o, t) { k.hiss(o, t, {f: rand(500, 800), a: 0.02, d: 0.1, g: 0.45}); }},
    reap: {gap: 0.2, len: 0.35, go(k, o, t) { for (const q of [0, 0.13]) k.hiss(o, t + q, {f: 2600, f2: 5200, a: 0.04, d: 0.08, g: 0.26}); }},
    cook: {gap: 0.3, len: 0.6, go(k, o, t) { k.hiss(o, t, {f: 5200, type: 'highpass', a: 0.12, d: 0.4, g: 0.05}); for (let i = 0; i < 3; i++) k.tone(o, t + rand(0, 0.4), {f: rand(260, 380), f2: 520, d: 0.05, g: 0.06}); }},
    craft: {gap: 0.15, len: 0.35, go(k, o, t) { k.hiss(o, t, {f: 1700, f2: 2500, q: 2, a: 0.07, d: 0.07, g: 0.36}); k.hiss(o, t + 0.17, {f: 2400, f2: 1600, q: 2, a: 0.06, d: 0.07, g: 0.3}); }},
    splash: {gap: 0.4, len: 0.6, go(k, o, t) { k.hiss(o, t, {f: 1700, f2: 600, a: 0.02, d: 0.32, g: 0.42}); for (let i = 0; i < 3; i++) k.tone(o, t + 0.1 + i * 0.07, {f: rand(500, 800), f2: 1100, d: 0.04, g: 0.07}); }},
    drop: {gap: 0.2, len: 0.15, go(k, o, t) { k.tone(o, t, {f: 150, f2: 85, d: 0.07, g: 0.2}); k.hiss(o, t, {f: 700, d: 0.04, g: 0.13}); }},
    bark: {gap: 0.4, len: 0.5, go(k, o, t) { for (const q of [0, 0.2]) { k.tone(o, t + q, {f: 420, f2: 210, type: 'sawtooth', a: 0.01, d: 0.09, g: 0.16}); k.hiss(o, t + q, {f: 900, q: 0.9, d: 0.07, g: 0.2}); } }},
    bleat: {gap: 2, len: 0.7, go(k, o, t) { for (let i = 0; i < 7; i++) k.tone(o, t + i * 0.07, {f: 560 - i * 12, f2: 500 - i * 12, type: 'sawtooth', a: 0.015, d: 0.05, g: 0.06}); }},
    cluck: {gap: 2, len: 0.6, go(k, o, t) { for (const [q, f] of [[0, 620], [0.14, 640], [0.3, 900]]) k.tone(o, t + q, {f, f2: f * 0.7, type: 'triangle', a: 0.008, d: 0.07, g: 0.12}); }},
    musket: {gap: 0.07, len: 0.9, go(k, o, t) { k.hiss(o, t, {f: 6500, f2: 350, type: 'lowpass', d: 0.4, g: 0.6}); k.tone(o, t, {f: 150, f2: 42, d: 0.22, g: 0.5}); k.hiss(o, t + 0.12, {f: 500, type: 'lowpass', a: 0.05, d: 0.6, g: 0.12}); }},
    bow: {gap: 0.07, len: 0.25, go(k, o, t) { k.tone(o, t, {f: 240, f2: 170, type: 'triangle', d: 0.12, g: 0.25}); k.hiss(o, t + 0.02, {f: 3800, f2: 1600, a: 0.02, d: 0.13, g: 0.14}); }},
    club: {gap: 0.08, len: 0.2, go(k, o, t) { const p = rand(0.9, 1.15); k.tone(o, t, {f: 170 * p, f2: 70, d: 0.1, g: 0.35}); k.hiss(o, t, {f: 800 * p, d: 0.045, g: 0.28}); }},
    smash: {gap: 0.3, len: 0.8, go(k, o, t) { for (let i = 0; i < 6; i++) k.knock(o, t + rand(0, 0.3), rand(250, 600), 0.2); k.hiss(o, t, {f: 900, type: 'lowpass', d: 0.4, g: 0.35}); }},
    hurt: {gap: 0.3, len: 0.6, go(k, o, t) { k.tone(o, t, {f: 190, f2: 60, d: 0.3, g: 0.4}); k.hiss(o, t, {f: 500, d: 0.08, g: 0.3}); k.tone(o, t + 0.06, {f: 233, f2: 196, type: 'triangle', d: 0.4, g: 0.14}); }},
    death: {gap: 1, len: 3, go(k, o, t) { k.bell(o, t, 196, 0.2, 2.6); }},
    // 船の鐘: 2打ずつ
    ship: {gap: 1, len: 3, go(k, o, t) { for (const q of [0, 0.28, 1, 1.28]) k.bell(o, t + q, 880, 0.12, 1.3); k.hiss(o, t, {f: 500, a: 0.9, d: 1.6, g: 0.16}); }},
    raid: {gap: 2, len: 2.6, go(k, o, t) { for (const q of [0, 0.3, 0.6, 1.2, 1.5, 1.8]) k.drum(o, t + q, 0.45); for (const [f, g] of [[147, 0.09], [220, 0.06]]) k.tone(o, t + 0.1, {f, f2: f * 1.02, type: 'sawtooth', a: 0.35, d: 1.7, g: g * 0.6}); }},
    raidSea: {gap: 2, len: 2.4, go(k, o, t) { for (let i = 0; i < 8; i++) k.bell(o, t + i * 0.2, 660, 0.09, 0.5); for (const q of [0, 0.8, 1.6]) k.drum(o, t + q, 0.4); }},
    march: {gap: 2, len: 2.6, go(k, o, t) { for (let i = 0; i < 26; i++) k.hiss(o, t + i * 0.055, {f: 1900, d: 0.05, g: 0.06 + i * 0.006}); for (const q of [1.5, 1.8, 2.1]) { k.drum(o, t + q, 0.45); k.hiss(o, t + q, {f: 1900, d: 0.1, g: 0.25}); } }},
    repel: {gap: 2, len: 1.8, go(k, o, t) { [392, 523, 659, 784].forEach((f, i) => k.pluck(o, t + i * 0.14, f, 0.13, i === 3 ? 1.1 : 0.4)); }},
    research: {gap: 1, len: 1.4, go(k, o, t) { [587, 740, 880, 1175].forEach((f, i) => k.pluck(o, t + i * 0.09, f, 0.09, 0.8)); }},
    choice: {gap: 1, len: 3.4, go(k, o, t) { k.chord(o, t, [147, 220, 294], 0.08, 2.6); k.bell(o, t, 294, 0.08, 2.4); }},
    endGood: {gap: 3, len: 7, go(k, o, t) {
      k.chord(o, t, [131, 196, 262, 330], 0.06, 2.4); k.chord(o, t + 1.8, [175, 220, 349], 0.06, 2.2); k.chord(o, t + 3.6, [131, 196, 330, 392], 0.07, 3.2);
      [523, 659, 784, 698, 880, 784, 1047].forEach((f, i) => k.pluck(o, t + 0.3 + i * 0.55, f, 0.1, 1.1)); }},
    endSad: {gap: 3, len: 7, go(k, o, t) {
      k.chord(o, t, [110, 165, 262], 0.07, 2.6); k.chord(o, t + 2.1, [87, 175, 262], 0.07, 2.6); k.chord(o, t + 4.2, [110, 165, 220], 0.07, 2.6);
      [659, 587, 523, 494, 440].forEach((f, i) => k.pluck(o, t + 0.3 + i * 0.85, f, 0.09, 1.3)); }}
  };
  // 弱い知らせは、ほかの知らせの直後には重ねない(置けないときの音と通知の音など)
  const WEAK = new Set(['good', 'bad', 'page']);
  const NOTICE = new Set(['deny', 'place', 'good', 'bad', 'page', 'ship', 'raid', 'raidSea', 'march', 'repel', 'research', 'choice', 'endGood', 'endSad', 'hurt', 'death']);

  // ===== 出力 =====
  let ctx = null, kit, master, sfxBus, ambBus, duck, layers = null, wokeAt = -1e9, view = null;
  const lastAt = Object.create(null);
  let noticeAt = -1e9, voices = [];
  const level = v => Math.pow(v / 100, 1.6);

  function applyLevels() {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(conf.on ? level(conf.master) : 0, t, 0.03);
    sfxBus.gain.setTargetAtTime(level(conf.sfx) * 2.4, t, 0.03);
    ambBus.gain.setTargetAtTime(level(conf.amb) * 4.5, t, 0.05);
  }
  function open() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    // 着信スイッチに従い、ほかのアプリの音楽を止めない(iOS)
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
    ctx = new AC();
    kit = makeKit(ctx);
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -10; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.15;
    master = ctx.createGain(); sfxBus = ctx.createGain(); ambBus = ctx.createGain(); duck = ctx.createGain();
    master.gain.value = 0;
    sfxBus.connect(master); ambBus.connect(duck).connect(master); master.connect(limit).connect(ctx.destination);
    layers = makeLayers(ctx, kit, ambBus);
    applyLevels();
    return true;
  }
  // iOS の Safari は指を離したときなど、決まった操作の中でしか音を始められない。
  // 電話などで止められた後も、次の操作で鳴り直すように聞き続ける。
  function wake() {
    try {
      if (!conf.on || document.hidden) return;
      if (!ctx && !open()) return;
      if (ctx.state === 'running') return;
      wokeAt = performance.now();
      const p = ctx.resume();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }
  function sleep() { try { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); } catch (e) {} }
  for (const type of ['pointerup', 'touchend', 'mousedown', 'click', 'keydown']) window.addEventListener(type, wake, {capture: true, passive: true});
  document.addEventListener('visibilitychange', () => { if (document.hidden) sleep(); else if (ctx) wake(); });
  // 操作のすぐ後は、まだ動き始めていなくても予約しておく(動き始めたときに鳴る)
  const ready = () => ctx && conf.on && !document.hidden && (ctx.state === 'running' || performance.now() - wokeAt < 400);

  function start(name, gain, pan) {
    const s = SOUNDS[name];
    if (!s || !ready() || conf.sfx <= 0 || gain < 0.02) return;
    const now = performance.now() / 1000;
    if (now - (lastAt[name] ?? -1e9) < s.gap) return;
    if (WEAK.has(name) && now - noticeAt < 0.3) return;
    voices = voices.filter(end => end > now);
    if (voices.length >= 18 && !NOTICE.has(name)) return;
    lastAt[name] = now;
    if (NOTICE.has(name)) noticeAt = now;
    voices.push(now + s.len);
    const out = ctx.createGain();
    out.gain.value = gain;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      out.connect(p).connect(sfxBus);
    } else out.connect(sfxBus);
    s.go(kit, out, ctx.currentTime + 0.005);
    setTimeout(() => out.disconnect(), (s.len + 1.5) * 1000);
  }
  function play(name, gain = 1) { try { start(name, gain, 0); } catch (e) {} }
  // 地図の上の音: 画面の真ん中ほど大きく、外れるほど小さい。戦いの音は画面の外でもかすかに届く
  const FAR = {musket: 0.3, club: 0.12, bow: 0.12, smash: 0.3, hurt: 0.5, death: 1};
  function at(name, x, y) {
    try {
      if (!view) return;
      const dx = (x + 0.5 - view.x) / view.w * 2, dy = (y + 0.5 - view.y) / view.h * 2;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      const near = (d <= 1 ? 1 - 0.35 * d : 0.65 - (d - 1) * 1.6) * clamp(30 / Math.max(view.w, view.h * 0.6), 0.35, 1);
      start(name, Math.max(near, FAR[name] || 0), clamp(dx, -1, 1) * 0.6);
    } catch (e) {}
  }

  // ===== 環境音 =====
  function makeLayers(ctx, kit, out) {
    // 流し続ける音: 雑音 → フィルタ → 揺れ → 音量
    function bed({type, f, q = 0.7, rate = 0.1, depth = 0.4, g}) {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), sway = ctx.createGain(), vol = ctx.createGain();
      src.buffer = kit.white; src.loop = true; src.playbackRate.value = rand(0.9, 1.1);
      filter.type = type; filter.frequency.value = f; filter.Q.value = q;
      sway.gain.value = 1 - depth;
      const lfo = ctx.createOscillator(), amt = ctx.createGain();
      lfo.frequency.value = rate; amt.gain.value = depth;
      lfo.connect(amt).connect(sway.gain);
      vol.gain.value = 0;
      src.connect(filter).connect(sway).connect(vol).connect(out);
      src.start(0, Math.random() * 2.5); lfo.start();
      return {filter, set(v) { vol.gain.setTargetAtTime(v * g, ctx.currentTime, 0.9); }};
    }
    return {
      sea: bed({type: 'lowpass', f: 420, rate: 0.09, depth: 0.45, g: 0.32}),
      surf: bed({type: 'bandpass', f: 1900, q: 0.5, rate: 0.13, depth: 0.5, g: 0.1}),
      wind: bed({type: 'bandpass', f: 380, q: 1.4, rate: 0.07, depth: 0.5, g: 0.4}),
      howl: bed({type: 'bandpass', f: 720, q: 9, rate: 0.11, depth: 0.5, g: 0.6}),
      leaves: bed({type: 'bandpass', f: 3200, q: 0.6, rate: 0.16, depth: 0.5, g: 0.05}),
      stream: bed({type: 'bandpass', f: 1250, q: 1.1, rate: 0.9, depth: 0.15, g: 0.17}),
      fire: bed({type: 'lowpass', f: 230, rate: 0.7, depth: 0.3, g: 0.3}),
      cicada: bed({type: 'bandpass', f: 4300, q: 14, rate: 11, depth: 0.45, g: 0.16})
    };
  }
  // ときどき鳴る生き物と火の粉。w は1秒あたりの起こりやすさ
  const CALLS = {
    bird(k, o, t) { const f = rand(2300, 3600), n = 2 + Math.floor(Math.random() * 4), up = Math.random() < 0.5; for (let i = 0; i < n; i++) k.tone(o, t + i * 0.12, {f, f2: f * (up ? 1.25 : 0.8), a: 0.012, d: 0.06, g: 0.05}); },
    gull(k, o, t) { for (let i = 0; i < 3; i++) k.tone(o, t + i * 0.32, {f: 1250, f2: 820, type: 'triangle', a: 0.05, d: 0.2, g: 0.035}); },
    cricket(k, o, t) { const f = rand(3900, 4500); for (let i = 0; i < 6; i++) k.tone(o, t + i * 0.055, {f, a: 0.01, d: 0.03, g: 0.03}); },
    frog(k, o, t) { for (let i = 0; i < 4; i++) k.tone(o, t + i * 0.09, {f: 330, f2: 250, type: 'square', a: 0.01, d: 0.05, g: 0.018}); },
    owl(k, o, t) { for (const [q, d] of [[0, 0.25], [0.5, 0.12], [0.72, 0.4]]) k.tone(o, t + q, {f: 390, f2: 345, a: 0.05, d, g: 0.07}); },
    spark(k, o, t) { for (let i = 0; i < 2; i++) k.hiss(o, t + rand(0, 0.15), {f: rand(1500, 4200), q: 2, d: rand(0.008, 0.03), g: 0.2}); }
  };
  function call(name, gain) {
    if (gain < 0.03 || conf.amb <= 0) return;
    const o = ctx.createGain();
    o.gain.value = gain;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = rand(-0.7, 0.7); o.connect(p).connect(ambBus); } else o.connect(ambBus);
    CALLS[name](kit, o, ctx.currentTime + 0.01);
    setTimeout(() => o.disconnect(), 3000);
  }
  // 画面に映っている土地・時刻・季節から、それぞれの強さを決める
  function mixFor(S, v) {
    const m = {sea: 0, surf: 0, wind: 0.2, howl: 0, leaves: 0, stream: 0, fire: 0, cicada: 0, bird: 0, gull: 0, cricket: 0, frog: 0, owl: 0, spark: 0};
    if (!S) return Object.assign(m, {sea: 0.8, surf: 0.8, wind: 0.25, gull: 0.05}); // 題名
    let n = 0, sea = 0, stream = 0, tree = 0, rock = 0, marsh = 0;
    for (let a = 0; a < 12; a++) for (let b = 0; b < 16; b++) {
      const x = Math.floor(v.x + ((a + 0.5) / 12 - 0.5) * v.w), y = Math.floor(v.y + ((b + 0.5) / 16 - 0.5) * v.h);
      if (x < 0 || y < 0 || x >= v.W || y >= v.H) continue;
      const i = y * v.W + x, g = S.terr[i];
      n++;
      if (g === 0) sea++; else if (g === 5) stream++; else if (g === 3) marsh++; else if (g === 4) rock++;
      if (S.feat[i] === 1) tree++;
    }
    n = n || 1; sea /= n; stream /= n; tree /= n; rock /= n; marsh /= n;
    const summer = v.season === 1, autumn = v.season === 2, winter = v.season === 3, day = !v.night, calm = S.raidActive ? 0.15 : 1;
    m.sea = clamp(0.08 + sea * 2.4, 0, 1); m.surf = clamp(sea * 2.6, 0, 1);
    m.stream = clamp(stream * 14, 0, 1);
    m.wind = clamp((winter ? 0.6 : autumn ? 0.35 : 0.2) + rock * 0.6, 0, 1);
    m.howl = winter ? 0.35 + rock * 0.5 : rock * 0.25;
    m.leaves = winter ? 0 : clamp(tree * 3, 0, 1);
    let fires = 0;
    for (const b of S.blds) if (b.type === 'fire' && b.built && b.lit !== false && Math.abs(b.x + 0.5 - v.x) < v.w / 2 && Math.abs(b.y + 0.5 - v.y) < v.h / 2) fires++;
    const close = clamp(30 / Math.max(v.w, v.h * 0.6), 0.35, 1);
    m.fire = fires ? clamp(0.4 + fires * 0.15, 0, 1) * close : 0;
    m.spark = m.fire * 4;
    m.cicada = summer && day ? clamp(0.25 + tree * 2, 0, 1) * calm : 0;
    m.bird = day && !winter ? [0.5, 0.3, 0.2][v.season] * clamp(0.4 + tree * 3, 0, 1.4) * calm : 0;
    m.gull = day ? clamp(sea * 0.5, 0, 0.14) * calm : 0;
    m.cricket = v.night ? (autumn ? 1.6 : summer ? 0.8 : 0) * calm : 0;
    m.frog = v.night && (v.season === 0 || summer) ? clamp((marsh + stream) * 5, 0, 0.7) * calm : 0;
    m.owl = v.night && !summer ? (winter ? 0.025 : 0.05) * calm : 0;
    return m;
  }

  // ===== 仕事の音 =====
  // 着いて手を動かしている人を見て、種類ごとの間で鳴らす
  const WORK = {chop: ['chop', 0.8], mine: ['mine', 0.85], build: ['hammer', 0.55, 2], farm: ['dig', 0.8], cook: ['cook', 1.7, 1], craft: ['craft', 0.75, 1]};
  let beat = new Map(), mixAt = 0, mix = null, lastT = 0;
  function frame(S, v) {
    try {
      view = v;
      if (!ctx || ctx.state !== 'running' || !conf.on) return;
      const now = ctx.currentTime, dt = clamp(now - lastT, 0, 0.25);
      lastT = now;
      if (!mix || now >= mixAt || now < mixAt - 2) {
        mixAt = now + 0.4;
        mix = mixFor(S, v);
        for (const k in layers) layers[k].set(mix[k]);
        // 画面を開いている間と一時停止の間は少し引く
        duck.gain.setTargetAtTime(S && v.speed === 0 ? 0.55 : 1, now, 0.4);
      }
      for (const k in CALLS) if (mix[k] && Math.random() < mix[k] * dt) call(k, k === 'spark' ? mix.fire : rand(0.4, 1));
      if (!S || S.over || v.speed === 0) return;
      const pace = [1, 1, 1.35, 1.6][v.speed] || 1;
      for (const c of S.cols) {
        const j = c.job, w = j && WORK[j.k];
        if (!w || c.away || c.downed || (c.path && c.pi < c.path.length) || (w[2] && j.st !== w[2])) { beat.delete(c.id); continue; }
        const next = beat.get(c.id);
        if (next === undefined || next > now + 3) { beat.set(c.id, now + rand(0.05, 0.4)); continue; }
        if (now >= next) { beat.set(c.id, now + w[1] / pace * rand(0.92, 1.08)); at(w[0], c.x - 0.5, c.y - 0.5); }
      }
    } catch (e) {}
  }

  // ===== 画面が開いたとき =====
  const SCENES = {spring_ship: 'ship', autumn_ship: 'ship', punishment: 'march', route_choice: 'choice'};
  let scene = null;
  function modal(o, wasOpen) {
    if (!wasOpen) scene = null;
    const s = o.snd || SCENES[o.scene];
    // 同じ画面の書き直し(納める資源を選び直すなど)では鳴らさない
    if (s && s !== scene) play(s); else if (!wasOpen) play('page');
    scene = s || null;
  }

  // ===== 設定 =====
  function store() { try { localStorage.setItem(KEY, JSON.stringify(conf)); } catch (e) {} }
  const ICON = on => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>${on ? '<path d="M15.5 9a4.2 4.2 0 010 6M18 6.5a7.8 7.8 0 010 11"/>' : '<path d="M16 9.5l5 5M21 9.5l-5 5"/>'}</svg>`;
  function icons() {
    const on = conf.on && conf.master > 0;
    document.querySelectorAll('[data-snd]').forEach(el => {
      el.innerHTML = ICON(on) + (el.dataset.snd === 'title' ? `<span>音 ${on ? '入' : '切'}</span>` : '');
      el.setAttribute('aria-label', el.dataset.snd === 'title' ? `音 ${on ? '入。押すと消す' : '切。押すと鳴らす'}` : `音の設定(今は${on ? '入' : '切'})`);
    });
  }
  function setOn(on) {
    conf.on = on;
    if (on && conf.master === 0) conf.master = 70;
    store();
    if (on) wake();
    applyLevels();
    if (!on) setTimeout(() => { if (!conf.on) sleep(); }, 200);
    icons();
    if (panelBody && panelBody.isConnected && panelBody.querySelector('#sndOn')) panel(panelBody);
  }
  const toggle = () => setOn(!(conf.on && conf.master > 0));
  let panelBody = null;
  function panel(body) {
    panelBody = body;
    const row = (k, name, note) => `<label class="sndRow"><span>${name}<output id="sndv_${k}">${conf[k]}</output></span><input type="range" min="0" max="100" step="5" value="${conf[k]}" data-sndv="${k}" aria-label="${name}の音量">${note ? `<small class="muted">${note}</small>` : ''}</label>`;
    body.innerHTML = `<div class="card"><button id="sndOn" class="${conf.on ? 'on' : ''}" aria-pressed="${conf.on}">${conf.on ? '音を鳴らしている(押すと消す)' : '音を消している(押すと鳴らす)'}</button>
      ${row('master', '全体')}${row('sfx', '効果音', '操作、仕事、戦い、船の鐘')}${row('amb', '環境音', '波、風、川、火、鳥や虫。場所・昼夜・季節で変わる')}</div>
      <p class="muted" style="font-size:12px;margin:0">設定はこの端末に残る。iPhoneでは、消音(マナー)モードの間は鳴らない。PCでは M キーでも消せる。</p>`;
    body.querySelector('#sndOn').onclick = () => setOn(!conf.on);
    body.querySelectorAll('[data-sndv]').forEach(el => {
      el.oninput = () => { conf[el.dataset.sndv] = +el.value; body.querySelector('#sndv_' + el.dataset.sndv).textContent = el.value; applyLevels(); icons(); };
      el.onchange = () => { store(); if (el.dataset.sndv !== 'amb') play('place'); };
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button');
    // 「置く」「戻す」は結果の音が鳴るので、押した音は重ねない
    if (b && !b.disabled && b.id !== 'hintOk' && b.id !== 'undoBtn') play('tap');
  }, true);
  document.addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.key.toLowerCase() !== 'm') return;
    const tg = e.target;
    if (tg && (/^(SELECT|TEXTAREA)$/.test(tg.tagName) || (tg.tagName === 'INPUT' && !/^(range|checkbox)$/.test(tg.type)))) return;
    toggle();
  });

  return {play, at, frame, modal, panel, toggle, icons,
    test: {SOUNDS, CALLS, makeKit, makeLayers, mixFor, conf, state: () => ({ctx: ctx && ctx.state, mix, last: Object.assign({}, lastAt)})}};
})();
