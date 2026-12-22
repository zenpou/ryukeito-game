// アプリとして遊ぶための部品: オフライン・更新・保存データの保護と書き出し。
// ゲーム本体(index.html)からは window.RyuApp だけを使う。
// tools/build.mjs で作った公開版だけが <meta name="ryukeito-build"> を持ち、そのときだけ Service Worker を使う
// (開発中の web/index.html では古い版が残らないよう、何も控えない)。
window.RyuApp = (() => {
  'use strict';
  const meta = document.querySelector('meta[name="ryukeito-build"]');
  const build = meta ? meta.content : '';
  const cap = window.Capacitor;
  const native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = native || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const KEY = /^ryukeito-/, SAVES = /^ryukeito-(save|slot|season)-/; // 後ろは遊んだ記録だけ(音量などの設定は含まない)
  let hooks = { playing: () => false, save() {}, toast() {}, modal() {}, closeModal() {}, title() {} };
  let waiting = null, offline = false, swError = false;
  const ls = fn => { try { return fn(localStorage); } catch (e) { return null; } };
  const keys = () => ls(s => Object.keys(s).filter(k => KEY.test(k))) || [];

  // ===== 画面 =====
  if (ios) {
    // 小さい入力欄に触れたときの自動拡大と、地図の外でつまんだときの画面全体の拡大を止める(地図の拡大は別に効く)
    const v = document.querySelector('meta[name="viewport"]');
    if (v) v.content += ',maximum-scale=1';
    document.addEventListener('gesturestart', e => e.preventDefault());
  }

  // ===== 更新 =====
  let lastCheck = 0, reg = null;
  function reload() {
    // 同じ版で読み込み直しを繰り返さない
    try { if (sessionStorage.getItem('ryukeito-reloaded') === build) return; sessionStorage.setItem('ryukeito-reloaded', build); } catch (e) {}
    location.reload();
  }
  function applyUpdate() {
    if (!waiting) return;
    if (hooks.playing()) hooks.save();
    navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
    waiting.postMessage({ type: 'skip' });
  }
  function found(worker) {
    waiting = worker;
    if (!hooks.playing()) applyUpdate(); // 題名の画面なら、そのまま新しい版にする
    else { hooks.toast('新しい版が届いた。「保存」画面から更新できる(題名に戻ったときにも切り替わる)', 'good'); refresh(); }
  }
  function check() {
    if (!reg || Date.now() - lastCheck < 10 * 60e3) return;
    lastCheck = Date.now();
    reg.update().catch(() => {});
  }
  async function start() {
    if (native || !build || !('serviceWorker' in navigator)) return;
    try {
      const sw = navigator.serviceWorker;
      reg = await sw.register('sw.js', { updateViaCache: 'none' });
      lastCheck = Date.now();
      if (reg.waiting && sw.controller) found(reg.waiting);
      const watch = w => w && w.addEventListener('statechange', () => {
        if (w.state === 'installed' && sw.controller) found(w);
        if (w.state === 'redundant' && !offline) { swError = true; refresh(); }
      });
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      const ready = await sw.ready;
      offline = true; swError = false; refresh();
      const sendFonts = () => ready.active && ready.active.postMessage({ type: 'fonts',
        urls: performance.getEntriesByType('resource').map(r => r.name).filter(u => /^https:\/\/fonts\./.test(u) && !/\/$/.test(u)) });
      setTimeout(sendFonts, 3000);
    } catch (e) { swError = true; refresh(); }
  }

  // ===== 保存データ =====
  // 端末の空きが減っても消されにくくする。iPhone ではホーム画面から開いたときに認められる
  let persisted = null;
  async function protect() {
    const st = navigator.storage;
    if (native || !st || !st.persist || /Firefox/.test(navigator.userAgent)) return;
    try { persisted = await st.persisted() || await st.persist(); } catch (e) {}
    refresh();
  }
  addEventListener('pointerup', protect, { once: true });

  // iOSアプリ版: WebView の保存は空きが減ると消されることがあるので、アプリ側(Preferences)にも控えを置く
  const pref = (method, opt) => cap.nativePromise('Preferences', method, opt || {});
  const mirrored = new Map();
  let mirrorReady = false, mirrorBusy = false;
  async function restoreNative() {
    if (!native) return;
    try {
      const all = (await pref('keys')).keys.filter(k => KEY.test(k));
      if (!ls(s => s.getItem('ryukeito-native'))) {
        for (const k of all) { const { value } = await pref('get', { key: k }); if (value != null && ls(s => s.getItem(k)) == null) ls(s => s.setItem(k, value)); }
        ls(s => s.setItem('ryukeito-native', '1'));
        if (all.length && !hooks.playing()) hooks.title();
      }
      for (const k of all) mirrored.set(k, null);
      mirrorReady = true; mirror();
      setInterval(mirror, 10e3);
    } catch (e) { console.warn('控えを使えない', e); }
  }
  async function mirror() {
    if (!mirrorReady || mirrorBusy || !ls(s => s.getItem('ryukeito-native'))) return;
    mirrorBusy = true;
    try {
      const now = keys();
      for (const k of now) { const v = ls(s => s.getItem(k)); if (v != null && mirrored.get(k) !== v) { await pref('set', { key: k, value: v }); mirrored.set(k, v); } }
      for (const k of [...mirrored.keys()]) if (!now.includes(k)) { await pref('remove', { key: k }); mirrored.delete(k); }
    } catch (e) { console.warn('控えを書けない', e); }
    mirrorBusy = false;
  }

  // 書き出しと読み込み。Safari とホーム画面のアプリ、iOSアプリ版は保存場所が別なので、引っ越しにも使う
  async function exportSaves() {
    if (hooks.playing()) hooks.save();
    const items = {};
    for (const k of keys()) if (k !== 'ryukeito-native') items[k] = ls(s => s.getItem(k));
    if (!Object.keys(items).some(k => SAVES.test(k))) { hooks.toast('書き出す保存がない', 'bad'); return; }
    const d = new Date(), p = n => String(n).padStart(2, '0');
    const name = `ryukeito-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
    const file = new File([JSON.stringify({ app: 'ryukeito', v: 1, at: Date.now(), items })], name, { type: 'application/json' });
    if (ios && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
    hooks.toast('保存を書き出した', 'good');
  }
  // 人からもらったファイルでも、画面に HTML を差し込めないようにする
  const clean = v => typeof v === 'string' ? v.replace(/</g, '＜').replace(/>/g, '＞')
    : Array.isArray(v) ? v.map(clean)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [clean(k), k === 'pendInfo' ? null : clean(x)])) : v;
  function parseSaves(text) {
    const o = JSON.parse(text);
    if (!o || o.app !== 'ryukeito' || !o.items || typeof o.items !== 'object') throw new Error('形が違う');
    const out = {};
    for (const [k, v] of Object.entries(o.items)) if (/^ryukeito-[\w-]+$/.test(k) && k !== 'ryukeito-native' && typeof v === 'string') {
      let j; try { j = JSON.parse(v); } catch (e) { if (v.length < 100) out[k] = clean(v); continue; }
      out[k] = JSON.stringify(clean(j));
    }
    if (!Object.keys(out).length) throw new Error('空');
    return out;
  }
  function importSaves() {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json'; input.hidden = true;
    document.body.appendChild(input); // iOS は文書に入っていない入力欄の change を落とすことがある
    input.onchange = async () => {
      const f = input.files[0]; input.remove(); if (!f) return;
      let items; try { items = parseSaves(await f.text()); } catch (e) { hooks.modal({ title: '読み込めなかった', body: '<p>「流刑島」から書き出した保存のファイルではないようです。</p>' }); return; }
      hooks.modal({ title: '保存を読み込みますか', body: '<p>この端末にある自動保存・保存枠・季節の始めの保存は、ファイルの中身に置き換わる。</p>', buttons: [
        { label: '置き換える', primary: true, fn: () => {
          const back = {}; for (const k of keys()) back[k] = ls(s => s.getItem(k));
          try {
            for (const k of Object.keys(back)) if (SAVES.test(k)) localStorage.removeItem(k);
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
          } catch (e) {
            for (const k of Object.keys(items)) ls(s => s.removeItem(k));
            for (const [k, v] of Object.entries(back)) ls(s => s.setItem(k, v));
            hooks.closeModal(); hooks.toast('容量が足りず読み込めなかった。元の保存に戻した', 'bad'); return;
          }
          mirror(); hooks.closeModal(); hooks.title(); } },
        { label: 'やめる' }] });
    };
    input.click();
  }

  // ===== 画面に出す札 =====
  const status = () => native ? 'iOSアプリ版' : !build ? '開発版(控えなし)' : offline ? 'オフラインでも遊べる' : swError ? 'オフライン用の控えを取れなかった(次に開いたときにやり直す)' : 'serviceWorker' in navigator ? 'オフライン用に取り込み中…' : 'このブラウザはオフラインに対応していない';
  function card() {
    return `<div class="card" id="appCard"><h4><span>アプリ</span><small>${status()}</small></h4>
      ${waiting ? '<div class="row"><button id="appUpdate" class="on">新しい版に更新する(今のところを保存して開き直す)</button></div>' : ''}
      <div class="row" style="gap:6px"><button id="appExport">保存を書き出す</button><button id="appImport">書き出した保存を読み込む</button></div>
      <div class="muted" style="font-size:12px">${ios && !native && !standalone ? 'Safari の「共有」→「ホーム画面に追加」で、全画面のアプリとして遊べる。ホーム画面のアプリは保存が別になるので、先に書き出し、アプリの方で読み込む。' : '機種を替えるときや、ブラウザのデータを消す前に書き出しておくと戻せる。'}${persisted ? '保存は消されにくい設定になっている。' : ''}${build ? `<br>版 ${build}` : ''}</div></div>`;
  }
  function bind(root) {
    const on = (id, fn) => { const b = root.querySelector('#' + id); if (b) b.onclick = fn; };
    on('appUpdate', applyUpdate); on('appExport', exportSaves); on('appImport', importSaves);
  }
  function refresh() {
    const c = document.getElementById('appCard');
    if (c) { const t = document.createElement('div'); t.innerHTML = card(); const n = t.firstElementChild; c.replaceWith(n); bind(n); }
    const n = document.getElementById('appNote');
    if (n) {
      n.innerHTML = `${ios && !standalone ? '<p>Safari の「共有」→「ホーム画面に追加」で、全画面のアプリとして遊べる。</p>' : ''}<p>${status()}${build ? ` ・ 版 ${build}` : ''} ・ <button id="noteImport">書き出した保存を読み込む</button></p>`;
      n.querySelector('#noteImport').onclick = importSaves;
    }
  }

  addEventListener('online', check);

  return {
    init(h) {
      Object.assign(hooks, h);
      // ゲームの「離れるときの保存」より後に登録する(控えに最新の保存が入るように)
      document.addEventListener('visibilitychange', () => { if (document.hidden) mirror(); else check(); });
      refresh(); start(); restoreNative();
    },
    onTitle() { refresh(); if (waiting) applyUpdate(); },
    card, bind, native, standalone, build, exportSaves, parseSaves, check,
  };
})();
