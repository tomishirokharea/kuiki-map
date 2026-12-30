/* =========================================================
   使い方の動画（douga.js）
   ・動画を足すときは、douga フォルダに mp4 と表紙の jpg を入れ、下の list の ready を true にします。
   ・mode：'simple'（簡単モードの人だけ）／'detail'（くわしいモードの人だけ）／'all'（両方）
   ・入口は、上の帯の「ヘルプ」と、はじめの数日のホームの枠の2つ（2026-12-30）。
     画面を開いたときのお知らせの帯は、記録の直後の「取り消す」を上書きするので出さない。
   ・audio：音が入っている動画だけ true にします（「音を出す」のボタンが出ます）。
   ・need：その機能を使う人だけに出す（'reco'＝おすすめ）
   ・file に es が無い動画は、スペイン語の画面では出ません。
   ・動画が1本も ready でないときは、カードも「ヘルプ」の中の入口も、何も出ません。
   ・見た記録は、本人の端末の中だけに残ります（サーバー・係の画面には送りません）。
   ========================================================= */
var DOUGA = {
  base: 'douga/',
  first: { simple: 'record-simple', detail: 'start-detail' }, // ホームのカードで最初に流す動画
  practice: false, // ホームの「練習してみる」のボタンは出さない（2026-12-30 R A さん：指示していない）。練習モードそのものは、リンク（index.html?renshu=1）で今までどおり開ける
  list: [
    { id: 'record-simple', tab: 'map', mode: 'simple', sec: 42, t: { ja: '家を記録する（会えた・留守・拒否）' }, file: { ja: 'record-simple-ja.mp4' }, poster: 'record-simple.jpg', ready: true },
    { id: 'fix-simple', tab: 'cards',    mode: 'simple', sec: 62, t: { ja: 'まちがえた記録を直す' }, file: { ja: 'fix-simple-ja.mp4' }, poster: 'fix-simple.jpg', ready: true },
    { id: 'take-simple', tab: 'cards',   mode: 'simple', sec: 41, t: { ja: '区域カードを受け取る・返す' }, file: { ja: 'take-simple-ja.mp4' }, poster: 'take-simple.jpg', ready: true },
    { id: 'map-simple', tab: 'map',    mode: 'simple', sec: 43, t: { ja: '地図の見かた' }, file: { ja: 'map-simple-ja.mp4' }, poster: 'map-simple.jpg', ready: true },
    { id: 'apt-simple', tab: 'map',    mode: 'simple', sec: 29, t: { ja: 'アパートを記録する' }, file: { ja: 'apt-simple-ja.mp4' }, poster: 'apt-simple.jpg', ready: true },
    { id: 'start-detail',  mode: 'detail', sec: 60,  t: { ja: 'くわしい表示のはじめかた' },  file: { ja: 'start-detail-ja.mp4' },  poster: 'start-detail.jpg',  ready: false },
    { id: 'record-detail', mode: 'detail', sec: 60,   t: { ja: '家を記録する（年代・再訪問まで）' }, file: { ja: 'record-detail-ja.mp4' }, poster: 'record-detail.jpg', ready: false },
    { id: 'add-detail',    mode: 'detail', sec: 45,    t: { ja: '家・アパートを足す・直す' },  file: { ja: 'add-detail-ja.mp4' },    poster: 'add-detail.jpg',    ready: false },
    { id: 'away-detail',   mode: 'detail', sec: 45,    t: { ja: '留守宅カードを受け取る' },    file: { ja: 'away-detail-ja.mp4' },   poster: 'away-detail.jpg',   ready: false },
    { id: 'together',      mode: 'all',    sec: 40,    t: { ja: '一緒に回る' },                file: { ja: 'together-ja.mp4' },      poster: 'together.jpg',      ready: false },
    { id: 'follow', tab: 'follow',        mode: 'all',    sec: 48, t: { ja: '再訪問を使う' }, file: { ja: 'follow-ja.mp4' }, poster: 'follow.jpg',     ready: true },
    { id: 'reco',          mode: 'detail', sec: 45,  need: 'reco', t: { ja: 'おすすめタブの見かた' }, file: { ja: 'reco-ja.mp4' },  poster: 'reco.jpg',          ready: false }
  ],
  ui: {
    ja: { title: '使い方の動画', hello: 'はじめての方へ', watch: '使い方を見る', more: 'ほかの使い方も見る', practice: '練習してみる', practiceNote: '本番の記録には入りません',
      later: '上の「ヘルプ」から、いつでも見られます',
      pause: '止める', play: '再生', slow: 'ゆっくり', normal: 'ふつうの速さ', sound: '音を出す', mute: '音を消す', close: '閉じる',
      again: 'もう一度', next: '次', offline: '電波のある所で、もう一度押してください', seen: '見ました', sec: '秒', min: '分',
      listNote: '音なしでも分かるように、字幕が入っています。電波のある所で見られます。', legend: '動画で使い方を見る', count: '短い動画 {n}本', credit: '地図：地理院タイル（国土地理院）',
      tryTitle: 'やってみること', tryDone: '練習はおしまいです。本番に戻りましょう', exit: '練習をやめる',
      steps: ['区域カードを開く', '家の丸を押して「会えた」', '別の家で「留守」', 'アパートの部屋を記録', '区域を返す'],
      /* 開拓者の練習（?renshu=1&c=kaitaku）の「やってみること」 */
      stepsK: ['文字の大きさを変える（右上の歯車）', '「再訪問」と「おすすめのタブ」を使う設定にする', '個人の区域をもらう', '家を記録する（会えた・留守）', '会えた方を再訪問に入れる', '家を足す、または仮の家を消す（くわしい表示）', 'アパートの部屋を足す・直す', '留守宅カードを受け取る、またはおすすめを見る', '区域を返す'] },
    es: { title: 'Videos de ayuda', hello: 'Para quienes empiezan', watch: 'Ver cómo se usa', more: 'Ver más videos', practice: 'Practicar', practiceNote: 'No se guarda en los registros reales',
      later: 'Puede verlos cuando quiera en «Ayuda», arriba',
      pause: 'Pausar', play: 'Reproducir', slow: 'Más lento', normal: 'Velocidad normal', sound: 'Activar sonido', mute: 'Silenciar', close: 'Cerrar',
      again: 'Otra vez', next: 'Siguiente', offline: 'Vuelva a intentarlo donde haya señal', seen: 'Visto', sec: ' s', min: ' min',
      listNote: 'Los videos tienen subtítulos, para entenderlos sin sonido. Se necesita señal.', legend: 'Aprender con videos', count: 'Videos cortos: {n}', credit: 'Mapa: teselas GSI (Instituto Geoespacial de Japón)',
      tryTitle: 'Qué probar', tryDone: 'La práctica terminó. Volvamos al uso real', exit: 'Salir de la práctica',
      steps: ['Abrir una tarjeta de territorio', 'Tocar el círculo de una casa y elegir «Encontré»', 'En otra casa, elegir «Ausente»', 'Registrar un apartamento', 'Devolver el territorio'],
      stepsK: ['Cambiar el tamaño de la letra (engranaje arriba a la derecha)', 'Activar «Revisitas» y la pestaña de sugerencias', 'Recibir un territorio personal', 'Registrar casas (Encontré / Ausente)', 'Agregar a revisitas a alguien que encontró', 'Agregar una casa o borrar una casa provisional (vista detallada)', 'Agregar o corregir habitaciones de un apartamento', 'Recibir una tarjeta de ausentes o ver las sugerencias', 'Devolver el territorio'] }
  }
};
window.DOUGA = DOUGA;

(function () {
  'use strict';

  /* ---------- 小さな道具 ---------- */
  var lang = function () { return window.KI && KI.lang === 'es' ? 'es' : 'ja'; };
  var T = function (k) { var u = DOUGA.ui[lang()] || {}; return u[k] != null && u[k] !== '' ? u[k] : DOUGA.ui.ja[k]; };
  var escH = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var q = function (s, r) { return (r || document).querySelector(s); };
  var ready = function () { return typeof Store !== 'undefined' && Store.data && typeof UI !== 'undefined'; };
  var simple = function () { return typeof isSimple === 'function' ? isSimple() : true; };
  var isPractice = function () { return /[?&]renshu=1(&|$)/.test(location.search); };
  var isKaitaku = function () { return isPractice() && /[?&]c=kaitaku(&|$)/.test(location.search); }; // 開拓者の練習（2026-11-18）
  var today = function () { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  var secText = function (s) { return s >= 60 ? Math.round(s / 60) + T('min') : s + T('sec'); };
  var KEY = 'kuiki_douga', USE_KEY = 'kuiki_use_days';
  /* 練習モード：練習を始めた時刻（開くたびに保存場所が空になるので、そのつど入れ直す） */
  if (isPractice() && typeof lsGet === 'function' && !lsGet('renshu_t0')) lsSet('renshu_t0', String(Date.now()));

  /* ---------- 見た記録（この端末の中だけ） ---------- */
  var st = null;
  function load() {
    if (st) return st;
    var o = {};
    try { o = JSON.parse((typeof lsGet === 'function' && lsGet(KEY)) || '{}') || {}; } catch (e) { o = {}; }
    st = { seen: o.seen || {}, card: o.card || null, sound: o.sound ? 1 : 0 };
    return st;
  }
  function save() { try { if (typeof lsSet === 'function') lsSet(KEY, JSON.stringify(st)); } catch (e) { /* 何もしない */ } }

  /* ---------- 使った日の数（アプリを開いた日） ---------- */
  var counted = false;
  function useDays() {
    var o = {};
    try { o = JSON.parse((typeof lsGet === 'function' && lsGet(USE_KEY)) || '{}') || {}; } catch (e) { o = {}; }
    return { n: Number(o.n) || 0, last: o.last || '' };
  }
  function count() {
    if (counted || !ready() || isPractice()) return;
    counted = true;
    var o = useDays(), t = today();
    if (o.last !== t) { o.n += 1; o.last = t; try { lsSet(USE_KEY, JSON.stringify(o)); } catch (e) { /* 何もしない */ } }
  }
  /* 使い始めの期間：設定「はじめの案内」に合わせる（auto＝使った日が3日目まで） */
  function period() {
    var g = typeof UI !== 'undefined' ? UI.guide : 'auto';
    if (g === 'off') return false;
    if (g === 'on') return true;
    count();
    return useDays().n <= 3;
  }

  /* ---------- 表示に使う動画の一覧 ---------- */
  function usable(v) {
    if (!v.ready) return false;
    if (!(v.file && v.file[lang()])) return false;
    var m = simple() ? 'simple' : 'detail';
    if (v.mode !== 'all' && v.mode !== m) return false;
    if (v.need === 'reco') { var tb = q('#tabReco'); return typeof recoOn === 'function' && recoOn() && !!tb && !tb.hidden; }
    return true;
  }
  function list() {
    if (!ready()) return [];
    return DOUGA.list.filter(usable);
  }
  function byId(id) { return list().filter(function (v) { return v.id === id; })[0] || null; }
  function titleOf(v) { return (v.t && (v.t[lang()] || v.t.ja)) || ''; }
  function firstVideo() {
    var id = DOUGA.first[simple() ? 'simple' : 'detail'];
    return byId(id); // はじめの動画がない表示では、ホームの枠を出さない（ほかの動画で代用しない）
  }

  /* ---------- 見た目 ---------- */
  var css = document.createElement('style');
  css.textContent =
    '#homeDouga:empty{display:none}' +
    '.dg-card{margin:10px 0 14px;padding:14px;background:var(--terr-soft,#E5F2EE);border:2px solid var(--line,#C8D2CD);border-radius:16px}' +
    '.dg-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}' +
    '.dg-head b{font-size:19px;color:var(--ink,#17324D)}' +
    '.dg-x{position:relative;width:24px;height:24px;min-height:0;padding:0;border:0;border-radius:50%;background:#0000001a;color:var(--ink,#17324D);font:700 18px/24px system-ui,sans-serif;cursor:pointer;flex:none}' +
    '.dg-x::before{content:"";position:absolute;inset:-10px}' +
    '.dg-card .btn{margin-top:8px}' +
    '.dg-big{min-height:60px;font-size:20px}' +
    '.dg-note{margin:6px 0 0;font-size:14px;color:var(--ink2,#4A5F73);text-align:center}' +
    '.dg-go{display:flex;align-items:center;gap:12px;width:100%;min-height:64px;margin:0 0 8px;padding:8px 12px;border:2px solid var(--brand,#17324D);border-radius:14px;background:var(--terr-soft,#E5F2EE);color:var(--ink,#17324D);font:inherit;text-align:left;cursor:pointer}' +
    '.dg-go:active{filter:brightness(.94)}' +
    '.dg-play{flex:none;width:42px;height:42px;border-radius:50%;background:var(--brand,#17324D);display:grid;place-items:center}' +
    '.dg-play::before{content:"";margin-left:4px;border-style:solid;border-width:9px 0 9px 15px;border-color:transparent transparent transparent var(--on-brand,#fff)}' +
    '.dg-gotext{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;line-height:1.35}' +
    '.dg-gotext b{font-size:18px}' +
    '.dg-gotext small{font-size:14px;color:var(--ink2,#4A5F73)}' +
    '.dg-chev{flex:none;font-size:28px;line-height:1;color:var(--ink2,#4A5F73)}' +
    '.dg-credit{margin:6px 0 0;font-size:13px;color:var(--ink2,#4A5F73);text-align:center}' +
    '.dg-list{display:flex;flex-direction:column;gap:8px;margin:10px 0}' +
    '.dg-row{display:flex;align-items:center;gap:12px;width:100%;min-height:72px;padding:8px;border:2px solid var(--line,#C8D2CD);border-radius:12px;background:var(--paper,#fff);color:var(--ink,#17324D);text-align:left;font:inherit;cursor:pointer}' +
    '.dg-row:active{background:var(--terr-soft,#E5F2EE)}' +
    '.dg-row img,.dg-row .dg-noimg{width:96px;height:54px;border-radius:8px;object-fit:cover;background:#17324D22;flex:none}' +
    '.dg-row span{display:flex;flex-direction:column;gap:2px;font-size:18px;line-height:1.35}' +
    '.dg-row .dg-thumb{position:relative;flex:none;width:96px;height:54px}' +
    '.dg-thumb img,.dg-thumb .dg-noimg{display:block}' +
    '.dg-row .dg-mark{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:#000000b3;border:2px solid #fff;box-sizing:border-box}' +
    '.dg-mark::after{content:"";position:absolute;left:11px;top:8px;border-style:solid;border-width:7px 0 7px 12px;border-color:transparent transparent transparent #fff}' +
    '.dg-row small{font-size:14px;color:var(--ink2,#4A5F73)}' +
    '.dg-steps{margin:0 0 4px;padding:0;list-style:none;font-size:18px;line-height:1.5}' +
    '.dg-steps li{display:flex;gap:10px;align-items:flex-start;padding:5px 0;color:var(--ink,#17324D)}' +
    '.dg-steps li i{flex:none;width:26px;height:26px;border:2px solid var(--ink2,#4A5F73);border-radius:50%;background:#fff;font:700 16px/22px system-ui,sans-serif;text-align:center;font-style:normal;color:#fff}' +
    '.dg-steps li.done i{background:#1B7F3B;border-color:#1B7F3B}' +
    '.dg-steps li.done span{color:var(--ink2,#4A5F73)}' +
    '#dougaBack{position:fixed;inset:0;background:#00000099;z-index:2599}' +
    '#dougaPop{position:fixed;left:0;right:0;bottom:0;z-index:2600;background:var(--paper,#fff);border-radius:20px 20px 0 0;max-height:94vh;max-height:94dvh;overflow:auto;' +
      'padding:12px 16px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -6px 20px #0003;color:var(--ink,#17324D);overscroll-behavior:contain}' +
    '#dougaPop.snap{transition:transform .2s ease}' +
    '@media (min-width:760px){#dougaPop{left:calc(50% - 320px);right:auto;width:640px;bottom:16px;border-radius:20px}}' +
    '#dougaPop h2{font-size:21px;line-height:1.4;margin:2px 0 10px}' +
    '#dougaPop .dg-stage{position:relative;background:#000;border-radius:12px;overflow:hidden;display:flex;justify-content:center}' +
    '#dougaPop video{display:block;width:100%;max-height:60vh;max-height:max(160px,min(60dvh,100dvh - 330px));background:#000;object-fit:contain}' +
    '#dougaPop .dg-ctl{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:8px;margin:12px 0 4px}' +
    '#dougaPop .dg-ctl button{min-height:56px;font-size:17px;padding:6px 2px}' +
    '#dougaPop .dg-end{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:10px;padding:16px;background:#000000b3}' +
    '#dougaPop .dg-end[hidden]{display:none}' +
    '#dougaPop .dg-msg{padding:28px 16px;color:#fff;font-size:20px;line-height:1.6;text-align:center}' +
    '#dougaPop .btn{margin-top:8px}';
  document.head.appendChild(css);

  /* ---------- 練習モード：「やってみること」（練習の中のデータを見て ✓ を付ける） ---------- */
  function practiceDone() {
    if (isKaitaku()) return practiceDoneK();
    var me0 = typeof me === 'function' ? me() : null, d = typeof D === 'function' ? D() : null;
    if (!me0 || !d) return [false, false, false, false, false];
    /* 練習を始めたあとに、自分がやったことだけを数える（試作データに入っている記録は数えない） */
    var t0 = Number(typeof lsGet === 'function' && lsGet('renshu_t0')) || 0;
    var since = function (x) { var t = typeof x === 'number' ? x : new Date(x).getTime(); return isFinite(t) && t >= t0; };
    var mine = (d.visits || []).filter(function (v) { return v.by === me0.id && since(v.at); });
    return [
      !!(typeof lsGet === 'function' && lsGet('renshu_cards')),
      mine.some(function (v) { return v.result === 'met' && !v.unit; }),
      mine.some(function (v) { return v.result === 'away' && !v.unit; }),
      mine.some(function (v) { return !!v.unit; }),
      (d.returns || []).some(function (r) { return r.by === me0.id && since(r.at); })
    ];
  }
  /* 開拓者の練習：9つの「やってみること」。練習を始めたあとに、自分がやったことだけを数える
     （はじめの状態は app.js の renshuKaitaku・renshuUi が練習の保存場所に覚えている） */
  function practiceDoneK() {
    var me0 = typeof me === 'function' ? me() : null, d = typeof D === 'function' ? D() : null;
    if (!me0 || !d) return [false, false, false, false, false, false, false, false, false];
    var get = function (k) { try { return JSON.parse((typeof lsGet === 'function' && lsGet(k)) || 'null'); } catch (e) { return null; } };
    var t0 = Number(typeof lsGet === 'function' && lsGet('renshu_t0')) || 0;
    var since = function (x) { var t = typeof x === 'number' ? x : new Date(x).getTime(); return isFinite(t) && t >= t0; };
    var ui0 = get('renshu_ui0') || {}, k0 = get('renshu_k0') || { prov: [], apts: {} }, u = typeof UI !== 'undefined' ? UI : {};
    var mine = (d.visits || []).filter(function (v) { return v.by === me0.id && since(v.at); });
    /* 受け取った区域を覚えておく（返したあとも「返した」と分かるように） */
    var took = get('renshu_took') || [];
    (d.territories || []).forEach(function (t) { if (t.holder === me0.id && since(t.lentAt) && took.indexOf(t.id) < 0) took.push(t.id); });
    if (took.length && typeof lsSet === 'function') lsSet('renshu_took', JSON.stringify(took));
    /* 自分で受け取った区域（受け取ると selfTakenAt が付き、返しても残る）。ホームを開かずに「受け取る → 返す」をしても数える（監査 I-1） */
    var selfTook = (d.territories || []).filter(function (t) { return t.selfTakenAt && since(t.selfTakenAt); });
    var ids = {}; (d.houses || []).forEach(function (h) { ids[h.id] = h; });
    var recoBtn = q('#tabs button[data-view="reco"]');
    var aptChanged = (d.houses || []).some(function (h) {
      if (h.type !== 'apt') return false;
      if (!(h.id in (k0.apts || {}))) return h.createdBy === me0.id;
      return (h.units || []).join(',') !== k0.apts[h.id];
    });
    return [
      (u.size !== ui0.size) || (Number(u.pct) || 0) !== (Number(ui0.pct) || 0),
      u.fFollow === 'on' && !!recoBtn && !recoBtn.hidden,
      took.length > 0 || selfTook.length > 0 || (d.returns || []).some(function (r) { return r.by === me0.id && since(r.at); }) ||
        (d.requests || []).some(function (r) { return r.by === me0.id && since(r.at) && !r.type; }),
      mine.some(function (v) { return v.result === 'met'; }) && mine.some(function (v) { return v.result === 'away'; }),
      Object.keys(d.follows || {}).some(function (k) { var f = d.follows[k]; return f && f.by === me0.id && since(f.since); }),
      (d.houses || []).some(function (h) { return h.createdBy === me0.id && h.type === 'house' && since(h.createdAt); }) ||
        (k0.prov || []).some(function (id) { return !ids[id]; }),
      aptChanged,
      (d.awayCards || []).some(function (c) { return c.by === me0.id && since(c.at); }) || !!(typeof lsGet === 'function' && lsGet('renshu_reco')),
      (d.returns || []).some(function (r) { return r.by === me0.id && since(r.at); }) ||
        took.some(function (id) { var t = (d.territories || []).find(function (x) { return x.id === id; }); return t && t.holder !== me0.id; }) ||
        selfTook.some(function (t) { return t.holder !== me0.id; })
    ];
  }
  function practiceCard() {
    var ui0 = DOUGA.ui[lang()] || DOUGA.ui.ja;
    var done = practiceDone(), all = done.every(Boolean), steps = isKaitaku() ? (ui0.stepsK || DOUGA.ui.ja.stepsK) : (ui0.steps || DOUGA.ui.ja.steps);
    var li = steps.map(function (t, i) { return '<li class="' + (done[i] ? 'done' : '') + '"><i aria-hidden="true">' + (done[i] ? '✓' : '') + '</i><span>' + (i + 1) + '. ' + escH(t) + '</span></li>'; }).join('');
    return '<div class="dg-card" role="region" aria-label="' + escH(T('tryTitle')) + '" data-notr>' +
      '<div class="dg-head"><b>' + escH(all ? T('tryDone') : T('tryTitle')) + '</b></div>' +
      (all ? '' : '<ol class="dg-steps">' + li + '</ol>') +
      (all ? '<button type="button" class="btn primary block dg-big" data-dg-exit>' + escH(T('exit')) + '</button>' : '') + '</div>';
  }
  /* 練習に入る：いまのモードと文字の大きさを、URLで練習モードに引きつぐ */
  window.dougaGoPractice = function () {
    var u = typeof UI !== 'undefined' ? UI : {}, url = location.pathname + '?renshu=1&m=' + (simple() ? 'simple' : 'detail');
    if (u.size) url += '&z=' + encodeURIComponent(u.size);
    if (u.pct) url += '&p=' + (Number(u.pct) | 0);
    location.href = url;
  };

  /* ---------- ホームの「はじめての方へ」カード ---------- */
  window.dougaHomeCard = function () {
    var box = q('#homeDouga'); if (!box) return;
    if (!ready()) { box.innerHTML = ''; return; }
    if (isPractice()) { box.innerHTML = practiceCard(); return; }
    load(); count();
    var L = list();
    var fv = L.length ? firstVideo() : null;
    if (!fv || !period() || st.card === 'closed') { box.innerHTML = ''; return; }
    var watchedFirst = st.seen[fv.id];
    var big = watchedFirst
      ? '<button type="button" class="btn primary block dg-big" data-dg-more>' + escH(T('more')) + '</button>'
      : '<button type="button" class="btn primary block dg-big" data-dg-first>▶ ' + escH(T('watch')) + '（' + escH(secText(fv.sec)) + '）</button>';
    var pr = DOUGA.practice
      ? '<button type="button" class="btn block" data-dg-practice>' + escH(T('practice')) + '</button><p class="dg-note">' + escH(T('practiceNote')) + '</p>' : '';
    box.innerHTML = '<div class="dg-card" role="region" aria-label="' + escH(T('hello')) + '" data-notr>' +
      '<div class="dg-head"><b>' + escH(T('hello')) + '</b><button type="button" class="dg-x" data-dg-close aria-label="' + escH(T('close')) + '">×</button></div>' + big + pr + '</div>';
  };

  /* ---------- 設定（歯車）の「使い方の動画」と一覧 ---------- */
  // 動画の入口の形：再生の丸い印・見出し・本数
  function goCard() {
    if (!ready() || isPractice() || !list().length) return '';
    return '<button type="button" class="dg-go" data-dg-list data-notr><span class="dg-play" aria-hidden="true"></span>' +
      '<span class="dg-gotext"><b>' + escH(T('legend')) + '</b><small>' + escH(T('count').replace('{n}', list().length)) + '</small></span>' +
      '<span class="dg-chev" aria-hidden="true">›</span></button>';
  }
  // 設定（歯車）には入口を置かない（2026-12-30 R A さん「いりません」）。入口は「ヘルプ」とホームの枠
  window.dougaLegendRow = goCard; // app.js renderLegend が呼ぶ
  window.dougaHasVideos = function () { return ready() && !isPractice() && list().length > 0; };
  function openList(tab) {
    var L = list(); if (!L.length || typeof setSheet !== 'function') return;
    var here = function (v) { return tab && v.tab === tab ? 0 : 1; };
    L = L.slice().sort(function (a, b) { return here(a) - here(b); }); // いま開いている画面の動画を先に
    load();
    var rows = L.map(function (v) {
      var img = '<span class="dg-thumb">' + (v.poster ? '<img src="' + escH(DOUGA.base + v.poster) + '" alt="" loading="lazy" width="96" height="54">' : '<span class="dg-noimg"></span>') +
        '<span class="dg-mark" aria-hidden="true"></span></span>';
      return '<button type="button" class="dg-row" data-dg-play="' + escH(v.id) + '">' + img +
        '<span><b>' + escH(titleOf(v)) + '</b><small>' + escH(secText(v.sec)) + (st.seen[v.id] ? '　✓' + escH(T('seen')) : '') + '</small></span></button>';
    }).join('');
    var pr = DOUGA.practice
      ? '<button type="button" class="btn block" data-dg-practice>' + escH(T('practice')) + '</button><p class="dg-note">' + escH(T('practiceNote')) + '</p>' : '';
    setSheet('<h2 id="sheetTitle">' + escH(T('title')) + '</h2><p class="muted">' + escH(T('listNote')) + '</p>' +
      '<div class="dg-list" data-notr>' + rows + '</div>' + pr +
      '<button type="button" class="btn block" data-close>' + escH(T('close')) + '</button>' +
      '<p class="dg-credit" data-notr>' + escH(T('credit')) + '</p>');
  }

  /* ---------- 再生の画面（#dougaPop） ---------- */
  var pop = null, back = null, cur = null, vid = null, rate = 1, lastFocus = null;
  function stopVideo() {
    if (vid) { try { vid.pause(); vid.removeAttribute('src'); vid.load(); } catch (e) { /* 何もしない */ } }
    vid = null;
  }
  function closePop() {
    if (!pop || pop.hidden) return;
    stopVideo();
    pop.hidden = true; back.hidden = true; pop.style.transform = ''; pop.innerHTML = ''; cur = null;
    if (lastFocus && document.contains(lastFocus)) { try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* 何もしない */ } }
  }
  function build() {
    back = document.createElement('div'); back.id = 'dougaBack'; back.hidden = true; back.setAttribute('data-notr', '');
    pop = document.createElement('div'); pop.id = 'dougaPop'; pop.hidden = true;
    pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true'); pop.setAttribute('aria-labelledby', 'dougaTitle'); pop.setAttribute('data-notr', '');
    document.body.appendChild(back); document.body.appendChild(pop);
    back.addEventListener('click', closePop);
    /* 下にスワイプで閉じる（90px） */
    var y0 = null, dy = 0;
    pop.addEventListener('touchstart', function (e) {
      if (pop.scrollTop > 0 || e.touches.length !== 1) { y0 = null; return; }
      y0 = e.touches[0].clientY; dy = 0; pop.classList.remove('snap');
    }, { passive: true });
    pop.addEventListener('touchmove', function (e) {
      if (y0 == null) return;
      dy = e.touches[0].clientY - y0;
      if (dy > 0) pop.style.transform = 'translateY(' + dy + 'px)';
    }, { passive: true });
    pop.addEventListener('touchend', function () {
      if (y0 == null) return; y0 = null;
      if (dy > 90) { closePop(); return; }
      pop.classList.add('snap'); pop.style.transform = '';
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pop && !pop.hidden) { e.stopPropagation(); closePop(); } }, true);
    document.addEventListener('visibilitychange', function () { if (document.hidden && vid) { try { vid.pause(); } catch (e) { /* 何もしない */ } } });
    pop.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) { if (e.target.closest('video')) togglePlay(); return; }
      if (b.hasAttribute('data-dg-pop-close')) closePop();
      else if (b.hasAttribute('data-dg-pp')) togglePlay();
      else if (b.hasAttribute('data-dg-slow')) { rate = rate === 1 ? 0.75 : 1; if (vid) vid.playbackRate = rate; refreshCtl(); }
      else if (b.hasAttribute('data-dg-snd')) { if (vid) { vid.muted = !vid.muted; st.sound = vid.muted ? 0 : 1; save(); } refreshCtl(); }
      else if (b.hasAttribute('data-dg-again')) { var id = cur && cur.id; if (id) play(id); }
      else if (b.hasAttribute('data-dg-next')) { play(b.getAttribute('data-dg-next')); }
    });
  }
  function togglePlay() {
    if (!vid) return;
    if (vid.paused) { var p = vid.play(); if (p && p.catch) p.catch(function () { /* 何もしない */ }); } else vid.pause();
  }
  function refreshCtl() {
    if (!pop || !vid) return;
    var pp = q('[data-dg-pp]', pop), sl = q('[data-dg-slow]', pop), sn = q('[data-dg-snd]', pop);
    if (pp) pp.textContent = vid.paused ? '▶ ' + T('play') : '❚❚ ' + T('pause');
    if (sl) sl.textContent = rate === 1 ? T('slow') : T('normal');
    if (sn) sn.textContent = vid.muted ? '🔊 ' + T('sound') : '🔇 ' + T('mute');
  }
  function showError() {
    var stage = q('.dg-stage', pop); if (!stage) return;
    stopVideo();
    stage.innerHTML = '<div class="dg-msg">' + escH(T('offline')) + '</div>';
    var ctl = q('.dg-ctl', pop); if (ctl) ctl.hidden = true;
  }
  function play(id) {
    load();
    var v = byId(id); if (!v) return;
    if (!pop) build();
    stopVideo();
    if (pop.hidden) lastFocus = document.activeElement;
    cur = v; rate = 1;
    var L = list(), i = L.indexOf(v), nx = L[i + 1] || null;
    pop.innerHTML = '<span class="grab" aria-hidden="true"></span>' +
      '<h2 id="dougaTitle" tabindex="-1">' + escH(titleOf(v)) + '　' + escH(secText(v.sec)) + '</h2>' +
      '<div class="dg-stage"><video playsinline muted preload="metadata"' + (v.poster ? ' poster="' + escH(DOUGA.base + v.poster) + '"' : '') + '></video>' +
        '<div class="dg-end" hidden><button type="button" class="btn block" data-dg-again>' + escH(T('again')) + '</button>' +
        (nx ? '<button type="button" class="btn primary block" data-dg-next="' + escH(nx.id) + '">' + escH(T('next')) + '：' + escH(titleOf(nx)) + ' ▶</button>' : '') + '</div></div>' +
      '<div class="dg-ctl"><button type="button" class="btn" data-dg-pp>❚❚ ' + escH(T('pause')) + '</button>' +
        '<button type="button" class="btn" data-dg-slow>' + escH(T('slow')) + '</button>' +
        (v.audio ? '<button type="button" class="btn" data-dg-snd>🔊 ' + escH(T('sound')) + '</button>' : '') + '</div>' +
      '<button type="button" class="btn block" data-dg-pop-close>' + escH(T('close')) + '</button>' +
      '<p class="dg-credit">' + escH(T('credit')) + '</p>';
    pop.style.transform = '';
    pop.hidden = false; back.hidden = false; pop.scrollTop = 0;
    var h = q('h2', pop); if (h) h.focus({ preventScroll: true });
    if (navigator.onLine === false) { showError(); return; }
    vid = q('video', pop);
    vid.muted = !(v.audio && st.sound); // 音なしで始める（前に「音を出す」にした人は、音ありで始める）
    vid.addEventListener('play', refreshCtl); vid.addEventListener('pause', refreshCtl); vid.addEventListener('volumechange', refreshCtl);
    vid.addEventListener('error', showError);
    vid.addEventListener('ended', function () {
      st.seen[v.id] = today(); save();
      var en = q('.dg-end', pop); if (en) en.hidden = false;
      if (q('#homeDouga') && typeof dougaHomeCard === 'function') dougaHomeCard();
    });
    vid.src = DOUGA.base + v.file[lang()];
    var p = vid.play();
    if (p && p.catch) p.catch(function (err) {
      if (err && err.name === 'NotAllowedError') { vid.muted = true; var p2 = vid.play(); if (p2 && p2.catch) p2.catch(function () { /* 何もしない */ }); return; }
      if (err && err.name === 'AbortError') return;
      showError();
    });
    refreshCtl();
  }
  window.dougaPlay = play;
  window.dougaOpenList = openList;

  /* ---------- ボタンの受け口（画面が描き直されても効くように、まとめて受ける） ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-dg-first],[data-dg-more],[data-dg-close],[data-dg-list],[data-dg-play],[data-dg-practice],[data-dg-exit]');
    if (!b) return;
    e.preventDefault();
    load();
    if (b.closest('#legend') && typeof toggleLegend === 'function') toggleLegend(false); // 「？」から開いたら閉じる
    if (b.hasAttribute('data-dg-first')) { var fv = firstVideo(); if (fv) play(fv.id); }
    else if (b.hasAttribute('data-dg-more') || b.hasAttribute('data-dg-list')) openList(typeof currentView === 'string' && currentView !== 'map' ? currentView : null);
    else if (b.hasAttribute('data-dg-play')) play(b.getAttribute('data-dg-play'));
    else if (b.hasAttribute('data-dg-exit')) { if (typeof renshuExit === 'function') renshuExit(); }
    else if (b.hasAttribute('data-dg-practice')) { if (typeof window.dougaGoPractice === 'function') window.dougaGoPractice(); }
    else if (b.hasAttribute('data-dg-close')) {
      st.card = 'closed'; save();
      var box = q('#homeDouga'); if (box) box.innerHTML = '';
      if (typeof toast === 'function') toast(T('later'));
    }
  });

  /* ---------- 練習モード：開いた画面のしるし（既存の関数を包む） ---------- */
  if (isPractice() && typeof window.showView === 'function' && !window.showView.__dg) {
    var sv = window.showView;
    window.showView = function () {
      var r = sv.apply(this, arguments);
      try {
        var n = typeof currentView === 'string' ? currentView : arguments[0];
        if (n === 'cards' && typeof lsSet === 'function') lsSet('renshu_cards', '1'); // 練習：「区域カードを開く」のしるし
        if (n === 'reco' && typeof lsSet === 'function') lsSet('renshu_reco', '1'); // 開拓者の練習：「おすすめを見る」のしるし
      } catch (e) { /* 何もしない */ }
      return r;
    };
    window.showView.__dg = 1;
  }
  /* アプリが使える状態になったら、使った日を数える（最長60秒待つ） */
  var tries = 0, wait = setInterval(function () {
    if (ready()) { clearInterval(wait); load(); count(); if (typeof updateHelpBtn === 'function') updateHelpBtn(); if (typeof dougaHomeCard === 'function' && typeof currentView === 'string' && currentView === 'home') dougaHomeCard(); }
    else if (++tries > 60) clearInterval(wait);
  }, 1000);
})();
