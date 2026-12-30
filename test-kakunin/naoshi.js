/* =========================================================
   naoshi.js  まちがえた記録の直し方・二世帯住宅（2026-10-15）

   1. まちがえた記録の直し方
   ・本人：自分の記録を、その日のうち（区域を返す前）に直せる
   ・司会者・グループ監督：自分が持つグループの区域（グループの留守宅カード）の、その日の記録を直せる
   ・区域係：いつでも直せる
   ・直し方：取り消す／会えた⇔留守に変える（記録した時刻は元のまま）。拒否を取り消すと、拒否の印も外れる
   ・入口：家の画面の「あなたの記録：今日 10:12 留守［直す］」（かんたん・くわしい両方）
           区域カード画面の「今日の記録を見る・直す」／グループの区域の「今日の記録を直す」
   ・ほかの人の名前は出さない（時刻と家の場所だけ）
   ・サーバー（Code.gs）でも、同じ決まりで確かめる（画面で隠すだけにしない）

   2. 二世帯住宅
   ・1つの建物に丸印は1つ。中は「部屋が2つ（3つ）の集合住宅」として記録する（部屋＝世帯）
   ・分かれ方：上下（2階・1階／3階・2階・1階）・左右（道から玄関を見て左・右）・前後（奥・表）
   ・地図の印：丸を分かれ方に合わせて分け、世帯ごとの状態で塗る。右上に世帯の数
   ・記録の画面：建物と同じ並びで世帯を出す。世帯を押してから記録し、記録しても同じ世帯のまま（2026.13.246）
   ・くわしい表示の人なら、だれでも「二世帯住宅にする」を使える。1軒にもどすのは区域係
   ・世帯の名前は場所だけ（表札の名前・続柄は使わない）

   index.html：<script src="apt-wizard.js"></script> の次に <script src="naoshi.js"></script>
   ========================================================= */
(function () {
  'use strict';
  if (typeof Store === 'undefined' || typeof D !== 'function' || typeof openTarget !== 'function') return;

  if (typeof CHANGELOG !== 'undefined' && !CHANGELOG.some(c => c.v === '2026.12.6')) {
    CHANGELOG.unshift({ v: '2026.12.6', items: [['直', '電波が悪いときに送り直しても、記録が二重にならないようにしました']] });
  }
  if (typeof CHANGELOG !== 'undefined' && !CHANGELOG.some(c => c.v === '2026.12.5')) {
    CHANGELOG.unshift({ v: '2026.12.5', items: [
      ['直', 'まちがえた記録を、その日のうちなら自分で直せるようになりました'],
      ['直', '司会者・グループ監督は、グループの区域のその日の記録を直せるようになりました'],
      ['家', '二世帯住宅を、1つの印のまま世帯ごとに記録できるようになりました']
    ] });
  }

  /* ---------- 見た目 ---------- */
  const css = document.createElement('style');
  css.textContent = `
  .fixline{display:flex;align-items:center;gap:10px;background:#F2F6FB;border:1px solid #C9D7E8;border-radius:12px;padding:10px 12px;margin:8px 0}
  .fixline span{flex:1;line-height:1.4}
  .fixline .fxlater{display:block;color:#5E6E77;margin-top:4px}
  .fixline .fxmet{display:block;margin-top:8px;min-height:44px}
  body.simple .fixline .fxlater{font-size:16px}
  body.simple .fixline .fxmet{min-height:52px;font-size:17px}
  .fixline .btn{flex:none;min-height:44px}
  body.simple .fixline .btn{min-height:52px;font-size:18px}
  .fixrow{display:flex;align-items:center;gap:10px;border-bottom:1px solid #E1E5EA;padding:10px 2px}
  .fixrow .ft{flex:1;line-height:1.4}
  .fixrow .ft small{display:block;color:#5E6E77}
  .fixrow button.ft{border:0;background:none;font:inherit;color:inherit;text-align:left;padding:4px 0;min-height:52px;cursor:pointer}
  .fixrow .ft .fxgo{display:inline-flex;align-items:center;gap:3px;color:var(--brand,#17324D);font-weight:700;margin-top:2px}
  .fixrow .ft .fxgo svg{width:16px;height:16px}
  .fixrow.fxsel{background:#FFF4E0;box-shadow:inset 6px 0 0 var(--draw,#E8590C);padding-left:12px}
  body.simple .fixrow .ft .fxgo{font-size:17px}
  #fixBar .fxwhat{font-size:17px}
  #fixBar .legendhead{margin-bottom:2px}
  #fixBar .row{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
  #fixBar .row .btn{flex:1}
  #fixBar .btn.small{min-height:48px}
  #fixBar .foldbtn{min-height:44px}
  body.simple #fixBar .btn.small,body.simple #fixBar .foldbtn{min-height:52px;font-size:18px}
  #view-map.fixing #cardBar,#view-map.fixing #nextPanel{display:none!important}
  .fixacts .btn{margin-top:10px}
  .dupx{display:grid;gap:8px;margin:10px 0}
  .dupx.ud{grid-template-columns:1fr}
  .dupx.lr{grid-template-columns:1fr 1fr}
  .dupx button.du{border:2px solid #C9D2D8;background:#fff;border-radius:14px;padding:12px;text-align:left;font:inherit;color:inherit;min-height:64px;display:flex;flex-direction:column;justify-content:center}
  .dupx button.du b{font-size:19px}
  .dupx button.du small{color:#5E6E77;font-size:15px;margin-top:2px}
  .dupx button.du.done{background:#E5F2EE;border-color:#9FD0C3}
  .dupx button.du.rqc{border:3px dashed var(--away,#E8AE00);box-shadow:0 0 0 1px #8A6D00} /* 留守宅カード・おすすめの地図から開いたとき：これから訪ねる世帯（地図と同じ・2026-12-23） */
  .dupx button.du.off{background:#EEF1F0;border-color:#EEF1F0;color:#6B7A82}
  .dupx button.du.ref{background:#FBE9E7;border-color:#E3A3A3}
  .dupx button.du.sel{border-color:var(--brand,#17324D);box-shadow:0 0 0 3px rgba(23,50,77,.18)}
  .dupx button.du.rqc.sel{border-color:var(--away,#E8AE00);box-shadow:0 0 0 1px #8A6D00,0 0 0 4px rgba(23,50,77,.18)} /* えらんでいても黄色の点線のまま（監査 M2） */
  body.simple .dupx button.du b{font-size:22px}
  .pin.dupx-pin{background:none!important;border:0!important;box-shadow:none!important;width:36px;height:36px;border-radius:50%}
  .pin.dupx-pin svg{width:36px;height:36px;display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}
  .pin.dupx-pin.dim{opacity:.3}
  .pin.dupx-pin.locked{filter:grayscale(1);opacity:.35}
  .pin.dupx-pin s{position:absolute;left:-10px;top:-10px}
  .dulay .choice small{display:block}
  `;
  document.head.appendChild(css);

  /* =========================================================
     1. まちがえた記録の直し方
     ========================================================= */
  const dayNo = t => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  const isToday = iso => { const t = Date.parse(iso); return isFinite(t) && dayNo(t) === dayNo(Date.now()); };
  const hhmm = iso => { const d = new Date(iso); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const terrOfVisit = v => { const h = houseById(v.houseId); return h && h.terrId ? terrById(h.terrId) : null; };
  const returnedSince = (t, at) => !!t && (D().returns || []).some(r => r && r.terrId === t.id && r.at > at);
  function groupHolds(v) {
    if (typeof canGroupTerr !== 'function' || !canGroupTerr()) return false;
    const t = terrOfVisit(v);
    if (t && t.group && (t.holder === me().id || (typeof isLead === 'function' && isLead(t)))) return true; // 今日の司会も（2026-10-24）
    const k = K(v.houseId, v.unit);
    return activeCards().some(c => c.group && c.by === me().id && Array.isArray(c.keys) && c.keys.includes(k));
  }
  /* 直せる記録か（サーバーの visitCanDelete_ と同じ決まり） */
  function canFixVisit(v) {
    if (!v) return false;
    if (isAdmin()) return true;
    // 再訪問で、きのう〜7日前の日時を選んで今日入れた自分の記録は、その日のうちは取り消せる（入力のあと区域が返されていないとき・サーバーと同じ・2026.13.198）
    if (!isToday(v.at)) { const e = typeof hjFixable === 'function' ? hjFixable(v) : 0; return !!e && !returnedSince(terrOfVisit(v), new Date(e).toISOString()); }
    if (v.by === me().id) return !returnedSince(terrOfVisit(v), v.at);
    return groupHolds(v);
  }
  function denyMsg(v) {
    if (!isToday(v.at)) return '前の日の記録は、区域係が直します。区域係に頼んでください';
    if (v.by === me().id) return '区域を返したあとの記録は、区域係が直します';
    return 'ほかの人の記録は、区域係に頼んでください';
  }
  window.canFixVisit = canFixVisit;

  /* 直す：action = 'cancel'｜'met'｜'away' */
  function doFix(v, action, after) {
    const cur = D().visits.find(x => x.id === v.id);
    if (!cur) { toast('この記録は、もう取り消されています'); if (after) after(); return; }
    if (!canFixVisit(cur)) { toast(denyMsg(cur)); return; }
    const k = K(cur.houseId, cur.unit);
    const dv = D().dnc[k], dropDnc = cur.result === 'refused' && !!dv && !(typeof dv === 'object' && (dv.a || dv.s)) && !visitsOf(k).some(x => x.id !== cur.id && x.result === 'refused'); // 係が取り込んだ・追加した拒否は残す
    const hx = cur.by === me().id && typeof hjOf === 'function' ? hjOf(cur.id) : null; // 再訪問の記録の控え（2026.13.198）
    const nv = action === 'met' || action === 'away'
      ? { id: hx && hx.b ? uidAt(Date.parse(cur.at)) : uid(), houseId: cur.houseId, unit: cur.unit || '', result: action, at: cur.at, by: me().id } : null; // 時間帯で入れた記録は、id も日時から（入力した時刻を id に出さない）
    // 拒否の申し出をした「会えた」の記録を取り消す・留守に直すときは、まだ決まっていない自分の申し出も取り消す（その申し出のころの、自分のほかの「会えた」が残るときは残す・再監査 M-a）
    const ask0 = cur.by === me().id && cur.result === 'met' && action !== 'met' && typeof dncAskMine === 'function' ? dncAskMine(k) : null;
    const askT = ask0 ? Date.parse(ask0.at) : 0;
    const askNow = !!ask0 && Math.abs(Date.parse(cur.at) - askT) < 30 * 60000 && !D().visits.some(x => x.id !== cur.id && x.houseId === cur.houseId && (x.unit || '') === (cur.unit || '') && x.result === 'met' && x.by === me().id && Math.abs(Date.parse(x.at) - askT) < 30 * 60000);
    // 記録を取り消しても、再訪問のリストはそのまま残す（外すのは、再訪問のタブの「リストから外す」だけ・R A さんの決め・2026-12-24）
    const msg = (nv ? `「${RESULT_LABEL[action]}」に直しました` : (dropDnc ? '記録を取り消し、拒否の印も外しました' : '記録を取り消しました')) + (askNow ? '（拒否の申し出も取り消しました）' : '');
    const fn = () => {
      D().visits = D().visits.filter(x => x.id !== cur.id);
      if (nv) D().visits.push(nv);
      if (nv && hx) hjNote(nv.id, hx); // 控えを引き継ぐ（ふり返りから外す・分を出さない・取り消し）
      if (dropDnc) delete D().dnc[k];
      if (askNow) D().requests = D().requests.filter(x => x.id !== ask0.id);
    };
    if (cur.by === me().id) commit(msg, fn); // 自分の記録：「取り消す」でもとにもどせる
    else { fn(); Store.save(false); renderAll(); toast(msg); } // ほかの人の記録：もどすときは、区域係が記録し直す
    if (after) after();
  }

  /* 記録を消す（家の画面の「これまでの記録」を左にスワイプしたとき）：決まりを広げて置きかえる */
  window.deleteVisit = function (v, after) {
    if (!canFixVisit(v)) { toast(denyMsg(v)); return; }
    doFix(v, 'cancel', after);
  };

  function placeOf(v) {
    const h = houseById(v.houseId);
    if (!h) return '（消された家）';
    const t = h.terrId ? terrById(h.terrId) : null;
    return `${t ? `区域${esc(t.no)}　` : ''}${targetName(h, v.unit)}`;
  }

  /* 直す画面 */
  function openFixVisit(v, back, done) { // done：直したあと（なければ back）
    if (!canFixVisit(v)) { toast(denyMsg(v)); return; }
    const mine = v.by === me().id;
    const today = isToday(v.at) || !!hjBand(v) || !isAdmin(); // 前の日の記録を区域係が開いたときだけ、取り消しだけにする（結果を変えると、記録した人が区域係に変わるため）
    setSheet(headHtml(null, '記録を直す', `${isToday(v.at) ? '今日 ' + hhmmV(v) : hjBand(v) ? fmtWhenV(v) : fmtDate(v.at) + ' ' + hhmm(v.at)}　${RESULT_LABEL[v.result]}`) + `
      <p>${placeOf(v)}</p>
      ${mine ? '' : '<p class="hint-must">グループの記録です（だれの記録かは出ません）</p>'}
      <div class="fixacts">
        ${v.result === 'away' && today ? '<button class="btn primary block" data-fx="met">「会えた」に変える</button>' : ''}
        ${v.result === 'met' && today ? '<button class="btn primary block" data-fx="away">「留守」に変える</button>' : ''}
        <button class="btn danger block" data-fx="cancel">${v.result === 'refused' ? '拒否の記録を取り消す' : 'この記録を取り消す'}</button>
        <button class="btn block" id="fxBack">もどる</button>
      </div>
      <p class="hint-must">${today ? '記録した時刻は、元のまま残ります。直せるのは、その日のうちです。' : '前の日の記録です。取り消しだけできます。'}</p>`);
    $$('[data-fx]', $('#sheet')).forEach(b => b.onclick = async () => {
      const a = b.dataset.fx;
      if (a === 'cancel' && !await ask(`${isToday(v.at) ? hhmmV(v) : fmtWhenV(v)}の「${RESULT_LABEL[v.result]}」の記録を取り消します。よろしいですか？`)) return;
      doFix(v, a, done || back || closeSheet);
    });
    $('#fxBack').onclick = () => (back ? back() : closeSheet());
  }
  window.openFixVisit = openFixVisit;

  /* 今日の記録の一覧（自分の記録／グループの区域の記録） */
  function openFixList(scope) {
    const since = todayIso();
    const t = scope.tid ? terrById(scope.tid) : null;
    const list = D().visits.filter(v => v.at >= since && isToday(v.at) && (scope.tid
      ? (() => { const h = houseById(v.houseId); return h && h.terrId === scope.tid; })()
      : v.by === me().id)).sort((a, b) => (a.at < b.at ? 1 : -1));
    // 行を押すと、その家を地図に目印（四すみの枠）で出す。記録が多くても、どの家か分かるように（2026-12-18 R A さんの声）
    const rows = list.map(v => `<div class="fixrow${fixSel === v.id ? ' fxsel' : ''}"><button type="button" class="ft" data-fxmap="${esc(v.id)}"${fixSel === v.id ? ' aria-current="true"' : ''}><b>${hhmmV(v)}　${RESULT_LABEL[v.result]}</b><small>${placeOf(v)}</small><small class="fxgo">${typeof MAP_ICON === 'string' ? MAP_ICON : ''}地図で見る</small></button>
      ${canFixVisit(v) ? `<button class="btn small" data-fxv="${esc(v.id)}">直す</button>` : '<small class="muted">係が直します</small>'}</div>`).join('');
    setSheet(headHtml(t, scope.tid ? '今日の記録を直す' : '今日の記録', scope.tid ? `区域${t ? esc(t.no) : ''}　${list.length}件（名前は出ません）` : `${list.length}件`) +
      (rows || '<p class="muted">今日の記録はまだありません。</p>') +
      '<p class="hint-must">直せるのは、その日のうちです。次の日からは、区域係が直します。</p><button class="btn block" data-close>閉じる</button>');
    $$('[data-fxv]', $('#sheet')).forEach(b => b.onclick = () => {
      const v = D().visits.find(x => x.id === b.dataset.fxv);
      if (v) openFixVisit(v, () => openFixList(scope));
    });
    $$('[data-fxmap]', $('#sheet')).forEach(b => b.onclick = () => {
      const v = D().visits.find(x => x.id === b.dataset.fxmap);
      if (v) showFixOnMap(v, scope); else { toast('この記録は、もう取り消されています'); openFixList(scope); }
    });
    if (fixSel) { const r = $('#sheet .fixrow.fxsel'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'center' }); }
  }
  window.openFixList = openFixList;

  /* 一覧の記録を地図で見る（2026-12-18 R A さんの声：記録が多いと、どれがどの家か分からない）
     ・その家まで地図が飛び、四すみの枠（「地図で見る」と同じ目印）と「10:12　留守」の札を出す。目印は、この表示のあいだ消えない
     ・下の案内（#fixBar）：記録・場所と［直す］［一覧にもどる］［閉じる］。札を押しても直す画面が開く
     ・一覧にもどる：一覧を開いた画面にもどり、見ていた行に色を付ける。直したあとも一覧にもどる
     ・えらんでいる区域・留守宅カードなど、地図の状態は変えない（地図を離れる・閉じるで目印と案内を消す） */
  let fixMap = null, fixMarker = null, fixSel = null;
  function fixBarEl() {
    let bar = document.getElementById('fixBar');
    if (!bar) {
      const vm = document.getElementById('view-map'); if (!vm) return null;
      bar = document.createElement('div');
      bar.className = 'cardbar'; bar.id = 'fixBar'; bar.hidden = true;
      bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', '直す記録'); bar.setAttribute('aria-live', 'polite');
      vm.appendChild(bar);
    }
    return bar;
  }
  function endFixMap() {
    if (fixMarker && typeof map !== 'undefined' && map) map.removeLayer(fixMarker);
    fixMarker = null;
    const was = fixMap; fixMap = null;
    if (was && target && target.fix) clearTarget();
    const bar = document.getElementById('fixBar'); if (bar) { bar.hidden = true; bar.innerHTML = ''; }
    const vm = document.getElementById('view-map'); if (vm) vm.classList.remove('fixing');
    if (was && currentView === 'map' && typeof renderHouses === 'function') renderHouses(); // 目印の家の大きな印をもどす
  }
  function backToList() {
    const f = fixMap; if (!f) return;
    endFixMap();
    if (f.from && f.from !== 'map' && currentView !== f.from) showView(f.from);
    openFixList(f.scope);
  }
  const curFix = () => (fixMap ? D().visits.find(x => x.id === fixMap.id) : null);
  function fixFromMap() {
    const v = curFix();
    if (!v) { toast('この記録は、もう取り消されています'); backToList(); return; }
    if (!canFixVisit(v)) { toast(denyMsg(v)); return; }
    openFixVisit(v, closeSheet, () => { // もどる：地図（目印のまま）／直したら：一覧へ（会えた⇔留守に直すと記録の id が変わるので、新しい記録の行に色を付ける）
      const nv = D().visits.find(x => x.id !== v.id && x.houseId === v.houseId && (x.unit || '') === (v.unit || '') && x.at === v.at && x.by === me().id);
      fixSel = nv ? nv.id : null;
      backToList();
    });
  }
  function drawFixMarker(v, h) {
    if (fixMarker) map.removeLayer(fixMarker);
    fixMarker = L.marker([h.lat, h.lng], {
      icon: L.divIcon({ className: '', iconSize: [0, 0],
        html: `<div class="tgt"><div class="rt"><span></span><span></span><span></span><span></span></div><div class="ring"></div><b>${hhmmV(v)}　${RESULT_LABEL[v.result]}</b></div>` }),
      interactive: true, keyboard: false, zIndexOffset: 3000
    }).addTo(map);
    fixMarker.on('click', fixFromMap);
  }
  function renderFixBar(v) {
    const bar = fixBarEl(); if (!bar) return;
    const fx = canFixVisit(v);
    bar.innerHTML = `<div class="legendhead"><b class="fxwhat">${isToday(v.at) ? '今日 ' + hhmmV(v) : fmtWhenV(v)}　${RESULT_LABEL[v.result]}</b><button type="button" class="foldbtn" id="fxbClose">閉じる</button></div>
      <p>${placeOf(v)}</p>
      ${fx ? '' : '<p class="muted">この記録は、区域係が直します</p>'}
      <div class="row">${fx ? '<button type="button" class="btn small primary" id="fxbFix">直す</button>' : ''}<button type="button" class="btn small" id="fxbList">一覧にもどる</button></div>`;
    bar.hidden = false;
    const fb = $('#fxbFix'); if (fb) fb.onclick = fixFromMap;
    $('#fxbList').onclick = backToList;
    $('#fxbClose').onclick = () => { fixSel = null; endFixMap(); };
  }
  function showFixOnMap(v, scope) {
    const h = houseById(v.houseId);
    if (!h || !isFinite(h.lat) || !isFinite(h.lng)) { toast('この家は、地図に場所がありません'); return; }
    const from = currentView === 'map' && fixMap ? fixMap.from : currentView;
    endFixMap();
    closeSheet();
    fixSel = v.id;
    if (currentView !== 'map') showView('map');
    fixMap = { id: v.id, scope, from };
    // その家は、ほかの区域でもタップして記録を見られるようにする（goTo と同じ。区域のえらび方・決まりは変えない）
    clearTarget(); target = { hid: h.id, unit: v.unit || '', fix: true };
    const vm = document.getElementById('view-map'); if (vm) vm.classList.add('fixing');
    renderFixBar(v);
    setTimeout(() => {
      if (!fixMap || fixMap.id !== v.id) return;
      map.invalidateSize();
      if (typeof stopFollowJump === 'function') stopFollowJump();
      const bar = document.getElementById('fixBar');
      const bottom = bar && !bar.hidden ? bar.offsetHeight + 30 : 0;
      // 下の案内に隠れないよう、家を少し上に出す
      const z = Math.max(map.getZoom(), 19);
      const c = map.unproject(map.project([h.lat, h.lng], z).add([0, bottom / 2]), z);
      let shown = false;
      const show = () => { if (shown || !fixMap || fixMap.id !== v.id) return; shown = true; renderHouses(); drawFixMarker(v, h); };
      map.once('moveend', show);
      map.flyTo(c, z, { duration: 0.8 });
      setTimeout(show, 1300); // 同じ場所のときなど、動かなかった場合
    }, 80);
  }
  window.showFixOnMap = showFixOnMap;
  // 地図を離れたら、目印と案内を消す。地図のまま、ほかの部品が場所を見せに来たとき（goTo・再訪問の地図など）も消す
  // （showFixOnMap は地図にいないときだけ showView を呼ぶので、自分では消さない）
  const _showView = window.showView;
  if (typeof _showView === 'function') window.showView = function (name) {
    if (fixMap && (name !== 'map' || currentView === 'map')) endFixMap();
    return _showView.apply(this, arguments);
  };
  // 家を足す・線を引くなどにしたら消す
  const _setMode = window.setMode;
  if (typeof _setMode === 'function') window.setMode = function (m) {
    const r = _setMode.apply(this, arguments);
    if (m !== 'normal' && fixMap) endFixMap();
    return r;
  };
  // 目印の家を押した・区域をえらび直したなどで目印（target）が外れても、この表示のあいだは、その家をまた押せるようにしておく
  const _clearTarget = window.clearTarget;
  if (typeof _clearTarget === 'function') window.clearTarget = function () {
    const r = _clearTarget.apply(this, arguments);
    if (fixMap) { const v = curFix(); if (v) target = { hid: v.houseId, unit: v.unit || '', fix: true }; }
    return r;
  };
  // 下の案内は、はじめから置いておく（場所の共有の帯 ichi.js が、出入りを見て位置を変えるため）
  fixBarEl();

  document.addEventListener('click', e => {
    const x = e.target.closest && e.target.closest('[data-fixday],[data-fixmine]');
    if (!x) return;
    e.preventDefault(); e.stopPropagation();
    fixSel = null; // 開き直したときは、前に見ていた行に色を付けない
    if (x.dataset.fixday) openFixList({ tid: x.dataset.fixday }); else openFixList({ mine: true });
  }, true);

  /* 区域カード画面：今日の記録の行に「見る・直す」 */
  const _renderToday = window.renderToday;
  window.renderToday = function () {
    const r = _renderToday.apply(this, arguments);
    const box = document.getElementById('todayBox');
    if (box && !box.querySelector('[data-fixmine]')) {
      const since = todayIso(), my = me().id;
      if (D().visits.some(v => v.by === my && v.at >= since)) {
        const d = box.querySelector('.today') || box;
        d.insertAdjacentHTML('beforeend', ' <button type="button" class="btn small" data-fixmine="1">今日の記録を見る・直す</button>');
      }
    }
    return r;
  };
  /* グループの区域カード：「今日の記録を直す」 */
  const _cardHtml = window.cardHtml;
  window.cardHtml = function (t, own) {
    const html = _cardHtml.apply(this, arguments);
    const lead = !own && t && typeof isLead === 'function' && isLead(t); // 今日の司会（2026-10-24）
    if (!(own || lead) || !t || !t.group || typeof canGroupTerr !== 'function' || !canGroupTerr()) return html;
    const i = html.lastIndexOf('</article>');
    if (i < 0) return html;
    return html.slice(0, i) + `<div class="actions"><button type="button" class="btn small" data-fixday="${esc(t.id)}">今日の記録を直す</button></div>` + html.slice(i);
  };

  /* 家の画面：「あなたの記録：今日 10:12 留守［直す］」の1行 */
  let curTgt = null;
  const _openTarget = window.openTarget;
  window.openTarget = function (hid, unit) {
    curTgt = { hid, unit: unit || '' };
    return _openTarget.apply(this, arguments);
  };
  const _closeSheet = window.closeSheet;
  window.closeSheet = function () { curTgt = null; return _closeSheet.apply(this, arguments); };

  function fixLineHtml(k) {
    const v = visitsOf(k).find(x => isToday(x.at) && canFixVisit(x));
    if (!v) { // 区域係：前の日の記録（いちばん新しいもの）も、ここから取り消せる。集合住宅の部屋には、前の日の記録を消す入口がなかった（こまったこと yuog37・2026-12-24）。名前は出さない
      const o = isAdmin() ? visitsOf(k)[0] : null;
      return o ? `<div class="fixline"><span><b>最後の記録</b>：${fmtWhenV(o)}　${RESULT_LABEL[o.result] || ''}<small class="fxlater">区域係は、前の日の記録も取り消せます。</small></span><button type="button" class="btn small" data-fxline="${esc(o.id)}">直す</button></div>` : '';
    }
    // 地図の印（pinState）と、ここに出す記録が食い違うときは、わけを書く（こまったこと yakq2v・9e0blc・2026.13.150）。名前は出さない
    const last = visitsOf(k)[0];
    let note = '';
    if (last && last !== v && v.by === me().id && last.by !== me().id && isToday(last.at) && last.result !== v.result) {
      // あとから、ほかの人（自分では直せない人）がちがう結果を記録した。記録し直すと時刻が今になるので、その必要がないことも書く
      note = `<small class="fxlater">このあと ${hhmmV(last)} に、ほかの人が「${RESULT_LABEL[last.result]}」と記録しています。あなたの記録はそのまま残ります。記録し直す必要はありません。</small>`;
    } else if (v.result === 'away') {
      // 今回の巡回で会えているので、留守の記録でも地図は「会」（監査 I-2）。会えたの記録を直せるなら、その入口も出す
      const h = houseById(v.houseId), m = sum(k).met;
      if (h && m && m !== v && pinState(k, periodStart(h)) === 'met') {
        const fx = isToday(m.at) && canFixVisit(m);
        note = `<small class="fxlater">この家は、${isToday(m.at) ? '今日 ' + hhmmV(m) : '今回 ' + fmtWhenV(m)} に会えています。そのため地図には「会」と出ます。${fx ? '会えたがまちがいのときは、その記録を直してください。' : ''}</small>` +
          (fx ? `<button type="button" class="btn small fxmet" data-fxline="${esc(m.id)}">会えたの記録を直す</button>` : '');
      }
    }
    return `<div class="fixline"><span><b>${v.by === me().id ? 'あなたの記録' : '今日の記録'}</b>：今日 ${hhmmV(v)}　${RESULT_LABEL[v.result]}${note}</span><button type="button" class="btn small" data-fxline="${esc(v.id)}">直す</button></div>`;
  }
  function bindFixLine(S, back) {
    $$('[data-fxline]', S).forEach(b => b.onclick = () => {
      const v = D().visits.find(x => x.id === b.dataset.fxline);
      if (v) openFixVisit(v, back);
    });
  }
  // アパートの「続けて入力」画面（openAptSeq・app.js）からも使えるように外へ出す（不具合C：2026-11-04）
  window.fixLineHtml = fixLineHtml;
  window.bindFixLine = bindFixLine;

  const _setSheet = window.setSheet;
  window.setSheet = function () {
    const r = _setSheet.apply(this, arguments);
    try { afterSheet(); } catch (e) { console.warn(e); }
    return r;
  };
  function afterSheet() {
    const S = document.getElementById('sheet');
    if (!S || !curTgt || S.querySelector('.dupx, .unitstrip, .fixline')) return;
    const h = houseById(curTgt.hid); if (!h) return;
    const title = S.querySelector('#sheetTitle');
    // 二世帯住宅にする（くわしい表示・一戸建て）：めったに使わない操作なので、家の画面ではなく
    // 「この家を編集」の画面の下（場所を直す・削除と同じ所）に置く（改善案A9・2026-10-25）
    if (title && title.textContent === 'この家を編集') {
      const sep = S.querySelector('.aw-sep'), asHouse = S.querySelector('[data-type="house"][aria-pressed="true"]');
      if (sep && asHouse && !curTgt.unit && h.type === 'house' && !isSimple() && !S.querySelector('#fDuplex') && (isAdmin() || (!hasSkip(h) && !hasLang(h)))) { // 訪問しないの家は区域係だけ（監査 HS-A8）
        const hid0 = curTgt.hid;
        sep.insertAdjacentHTML('afterbegin', '<button class="btn block" id="fDuplex">二世帯住宅にする</button>');
        S.querySelector('#fDuplex').onclick = () => openDuplexConvert(hid0);
      }
      return;
    }
    if (!title || title.innerHTML !== targetName(h, curTgt.unit)) return; // 家の記録の画面のときだけ
    const { hid, unit } = curTgt;
    const k = K(hid, unit);
    // 1) 直す の1行（結果をえらぶ画面のとき）
    const res = S.querySelector('[data-res]');
    if (res) {
      const html = fixLineHtml(k);
      if (html) {
        const box = res.closest('.choices') || res;
        box.insertAdjacentHTML('beforebegin', html);
        bindFixLine(S, () => openTarget(hid, unit));
      }
    }
    // 2) 二世帯住宅にする：「この家を編集」の中へ移した（上の分岐）
  }

  /* =========================================================
     2. 二世帯住宅
     ========================================================= */
  const LAYS = {
    ud: { name: '上下', sub: '2階・1階', units: ['2階', '1階'] },
    ud3: { name: '上下（3世帯）', sub: '3階・2階・1階', units: ['3階', '2階', '1階'], mu: 'ud' },
    lr: { name: '左右', sub: '道から玄関を見て左・右', units: ['左', '右'] },
    fb: { name: '前後', sub: '表と奥（奥にも玄関がある）', units: ['奥', '表'] }
  };
  const LAY_NAME = { ud: '上下', lr: '左右', fb: '前後' };
  const isDuplex = h => !!h && h.type === 'apt' && !!LAY_NAME[h.mu] && Array.isArray(h.units) && h.units.length >= 2;
  window.isDuplex = isDuplex;
  const sideName = u => `${u}の世帯`;

  /* ---------- 地図の印 ---------- */
  const FILL = { todo: '#FFFFFF', done: '#E5F2EE', met: '#E3ECF6', away: '#FFF4CC', ref: '#C62828', skip: '#6B7280', faint: '#E6EAEE', lock: '#C9CFCC' };
  const MARK = { done: '#0E7C66', met: '#2F5D8A' };
  function bandIcon(x, y, st, s) {
    if (st === 'done' || st === 'met') return `<path d="M${x - 3.6 * s},${y + 0.2 * s} l${2.6 * s},${2.7 * s} l${4.8 * s},${-5.4 * s}" fill="none" stroke="${MARK[st]}" stroke-width="${2.3 * s}" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (st === 'ref') return `<path d="M${x - 2.8 * s},${y - 2.8 * s} l${5.6 * s},${5.6 * s} M${x + 2.8 * s},${y - 2.8 * s} l${-5.6 * s},${5.6 * s}" stroke="#fff" stroke-width="${2 * s}" stroke-linecap="round"/>`;
    if (st === 'skip') return `<path d="M${x - 3 * s},${y} h${6 * s}" stroke="#fff" stroke-width="${2.2 * s}" stroke-linecap="round"/>`; // 訪問しない
    if (st === 'away') return `<text x="${x}" y="${y + 3.2 * s}" font-size="${8.5 * s}" text-anchor="middle" fill="#7A5C00" font-weight="700">留</text>`;
    return '';
  }
  function splitSvg(lay, sts) {
    const c = 18, r = 15, n = sts.length, out = [];
    const bands = [];
    if (lay === 'lr') {
      bands.push({ d: `M${c},${c - r} A${r},${r} 0 0 0 ${c},${c + r} Z`, cx: c - r * 0.47, cy: c });
      bands.push({ d: `M${c},${c - r} A${r},${r} 0 0 1 ${c},${c + r} Z`, cx: c + r * 0.47, cy: c });
    } else if (n === 2) {
      bands.push({ d: `M${c - r},${c} A${r},${r} 0 0 1 ${c + r},${c} Z`, cx: c, cy: c - r * 0.47 });
      bands.push({ d: `M${c - r},${c} A${r},${r} 0 0 0 ${c + r},${c} Z`, cx: c, cy: c + r * 0.5 });
    } else {
      const y1 = c - r / 3, y2 = c + r / 3, x1 = Math.sqrt(r * r - (r / 3) * (r / 3));
      bands.push({ d: `M${c - x1},${y1} A${r},${r} 0 0 1 ${c + x1},${y1} Z`, cx: c, cy: c - r * 0.62 });
      bands.push({ d: `M${c - x1},${y1} L${c + x1},${y1} A${r},${r} 0 0 1 ${c + x1},${y2} L${c - x1},${y2} A${r},${r} 0 0 1 ${c - x1},${y1} Z`, cx: c, cy: c });
      bands.push({ d: `M${c - x1},${y2} A${r},${r} 0 0 0 ${c + x1},${y2} Z`, cx: c, cy: c + r * 0.66 });
    }
    bands.forEach((b, i) => out.push(`<path d="${b.d}" fill="${FILL[sts[i]] || FILL.todo}"/>`));
    out.push(`<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#17324D" stroke-width="2.2"/>`);
    if (lay === 'lr') out.push(`<line x1="${c}" y1="${c - r}" x2="${c}" y2="${c + r}" stroke="#17324D" stroke-width="2"/>`);
    else if (n === 2) out.push(`<line x1="${c - r}" y1="${c}" x2="${c + r}" y2="${c}" stroke="#17324D" stroke-width="2"/>`);
    else { const x1 = Math.sqrt(r * r - (r / 3) * (r / 3)); out.push(`<line x1="${c - x1}" y1="${c - r / 3}" x2="${c + x1}" y2="${c - r / 3}" stroke="#17324D" stroke-width="1.8"/><line x1="${c - x1}" y1="${c + r / 3}" x2="${c + x1}" y2="${c + r / 3}" stroke="#17324D" stroke-width="1.8"/>`); }
    const s = n === 3 ? 0.62 : 0.78;
    bands.forEach((b, i) => out.push(bandIcon(b.cx, b.cy, sts[i], s)));
    out.push(`<circle cx="30" cy="6" r="5.6" fill="#17324D" stroke="#fff" stroke-width="1.2"/><text x="30" y="8.7" font-size="8" text-anchor="middle" fill="#fff" font-weight="700">${n}</text>`);
    return `<svg viewBox="0 0 36 36" aria-hidden="true">${out.join('')}</svg>`;
  }
  function unitState(h, u, ff, since, locked) {
    if (locked) return 'lock';
    const k = K(h.id, u);
    if (dncAt(k)) return skipAt(k) ? 'skip' : 'ref';
    if (ff) {
      const f = ff(k);
      if (f === 'dim' || f === 'out') return 'faint'; // out：訪ねなくてよい住居以外（2026-12-25）
      if (f === 'hl') return 'away';
      if (f === 'done') return 'done';
      if (f === 'prev') return 'met';
      return 'todo';
    }
    const p = pinState(k, since);
    if (p === 'met' || p === 'away') return otherDone(h, k, since) ? 'met' : 'done';
    return p === 'plain' && recentMet(k) ? 'met' : p === 'plain' && typeof outAt === 'function' && outAt(h, u) ? 'faint' : 'todo';
  }
  const _houseIcon = window.houseIcon;
  window.houseIcon = function (h, ff, locked) {
    if (!isDuplex(h)) return _houseIcon.apply(this, arguments);
    // 留守宅カードの地図で、これから訪ねる部屋がある二世帯住宅は、ほかの家と同じ白い地に黄色の点線の「留」（帯の軒数と数をそろえる・2026.13.242）
    if (!locked && ff && typeof ffCard !== 'undefined' && ffCard && h.units.some(u => ff(K(h.id, u)) === 'hl'))
      return L.divIcon({ className: '', html: `<div class="pin rq" title="二世帯住宅（${LAY_NAME[h.mu]}）">${h.units.some(u => ff(K(h.id, u)) === 'hl' && rqChar(K(h.id, u))) ? '留' : ''}${typeof roundNums !== 'undefined' && roundNums && roundNums.has(h.id) ? `<s>${roundNums.get(h.id)}</s>` : ''}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
    const since = periodStart(h);
    const sts = h.units.map(u => unitState(h, u, ff, since, locked));
    const allDim = !locked && ff && sts.every(x => x === 'faint');
    const nb = !locked && typeof roundNums !== 'undefined' && roundNums && roundNums.has(h.id) ? `<s>${roundNums.get(h.id)}</s>` : '';
    return L.divIcon({ className: '', html: `<div class="pin dupx-pin${locked ? ' locked' : ''}${allDim ? ' dim' : ''}" title="二世帯住宅（${LAY_NAME[h.mu]}）">${splitSvg(h.mu, sts)}${nb}</div>`, iconSize: [36, 36], iconAnchor: [18, 18] });
  };

  /* ---------- 記録の画面 ---------- */
  function openDuplex(hid, selUnit) {
    const h0 = houseById(hid); if (!isDuplex(h0)) return;
    const t = terrById(h0.terrId);
    const since = unitDoneSince(h0);
    const isRef = u => !!dncAt(K(hid, u));
    const doneNow = u => !isRef(u) && visitedSince(K(hid, u), since);
    // はじめは、前に自分でえらんだ世帯（30分以内・app.js seqPickGet）。なければ、まだ訪ねていない最初の世帯（留守宅カード・おすすめの地図からは、これから訪ねる世帯を先に）。
    // 画面が開き直されても、えらんだ世帯からだまって別の世帯にもどらない（こまったこと yuog37・R A さん 2026-12-24）
    const firstTodo = () => { const h = houseById(hid); if (!h) return null; const cf = typeof cardRoomFn === 'function' ? cardRoomFn(h) : null;
      return (cf && h.units.find(u => cf(K(hid, u)) === 'hl')) || h.units.find(u => !doneNow(u) && !isRef(u) && !(typeof outAt === 'function' && outAt(h, u))) || h.units.find(u => !doneNow(u) && !isRef(u)) || null; };
    const st = { unit: selUnit || (typeof seqPickGet === 'function' && seqPickGet(hid, h0.units)) || firstTodo(), step: 'result', age: null, interest: null, override: false };
    let lastRec = null; // 記録した直後（1.5秒）の同じ世帯の同じボタンは、二度押しとして受けない（同じ世帯に残るようになったため。集合住宅と同じ）
    const pick = u => { if (u && typeof seqPickSet === 'function') seqPickSet(hid, u); Object.assign(st, { unit: u, step: 'result', age: null, interest: null, override: false }); paint(); };
    const save = (result, extra) => { const u = st.unit; recGuard(hid, u, () => { saveVisit(hid, u, result, extra, true); lastRec = { u, r: result, at: Date.now() }; pick(u); }); }; // 記録したあとも同じ世帯のまま（集合住宅と同じ・次の世帯へ自動で進まない・2026-12-24） // ほかの人の区域の確認は記録のときだけ（app.js・2026.13.196）

    const paint = () => {
      const h = houseById(hid); if (!isDuplex(h)) { closeSheet(); return; }
      const lay = h.mu, cols = lay === 'lr' && !isSimple() ? 'lr' : 'ud';
      const cf = typeof cardRoomFn === 'function' ? cardRoomFn(h) : null; // 留守宅カード・おすすめの地図から開いたときは、地図と同じ見え方（集合住宅の部屋と同じ・2026-12-23）
      const cell = u => {
        const k = K(hid, u), last = visitsOf(k)[0];
        const cs0 = cf && !isRef(u) ? cf(k) : null, cs = cs0 === 'hl' || cs0 === 'done' ? cs0 : cs0 ? 'off' : null;
        const cls = isRef(u) ? ' ref' : cs === 'done' || (!cs && doneNow(u)) ? ' done' : cs === 'hl' ? ' rqc' : cs ? ' off' : '';
        const sub = isRef(u) ? '拒否の世帯' : cs === 'hl' ? `これから訪ねる世帯${last ? `（前回：${RESULT_LABEL[last.result]}）` : ''}` : cs === 'off' ? '今回は訪ねなくてよい世帯' : (cs === 'done' || doneNow(u)) && last ? `済：${RESULT_LABEL[last.result]}　${isToday(last.at) ? hhmmV(last) : fmtWhenV(last)}` : 'まだ';
        return `<button type="button" class="du${cls}${u === st.unit ? ' sel' : ''}" data-du="${esc(u)}"><b>${esc(sideName(u))}</b><small>${sub}</small></button>`;
      };
      let b = headHtml(t, `二世帯住宅（${LAY_NAME[lay]}）`, lay === 'lr' ? '左・右は、道から玄関を見たときの向きです' : (t ? `区域${esc(t.no)}　${esc(t.name || '')}` : ''));
      b += banNotice(h);
      b += `<div class="dupx ${cols}">${h.units.map(cell).join('')}</div>`;
      if (!st.unit) {
        const all = h.units.every(u => doneNow(u) || isRef(u));
        if (window.chuiNotice) b += window.chuiNotice(h, '', { all: true }); // 注意（！）は、世帯をえらぶ前から見せる（建物と両方の世帯）
        // 案内の字は出さない（R A さん・2026-12-24・集合住宅と同じ）
        b += `${all ? '<div class="okmsg"><b>すべての世帯を訪ねました。</b></div>' : '<p class="vh" role="status">世帯を押すと、その世帯を記録できます。</p>'}
          <button class="btn primary block" data-close>閉じる</button>`;
      } else {
        const u = st.unit, k = K(hid, u), last = visitsOf(k)[0]; // ほかの人の再訪問では止めない（再訪問は本人だけのリスト・2026-11-17）
        if (!cf && h.units.some(x => !isRef(x)) && h.units.every(x => doneNow(x) || isRef(x))) b += '<div class="okmsg"><b>すべての世帯を訪ねました。</b></div>'; // 同じ世帯に残るので、ここで知らせる
        b += `<p class="seqroom"><b>${esc(sideName(u))}</b></p>`;
        b += `<p class="muted">${last ? `前回：${fmtWhenV(last)}　${RESULT_LABEL[last.result]}` : 'はじめて訪ねる世帯'}</p>`;
        b += fixLineHtml(k);
        b += recentOtherHtml(k);
        if (window.chuiNotice) b += window.chuiNotice(h, u); // 注意（！）
        if (dncSkip(k)) b += skipNoteHtml('世帯', false);
        else if (!D().dnc[k] && langNo(k)) b += langNoteHtml('世帯', k);
        else if (D().dnc[k]) b += `<div class="notice refnote"><b>拒否の世帯です。</b>訪問しないでください。${h.units.length > 1 ? 'ほかの世帯は訪ねられます。' : ''}</div>`;
        else b += (typeof dncAskNote === 'function' ? dncAskNote(k) : '') + (st.step === 'result' ? resultChoicesHtml('', '', !recIntOn()) : st.step === 'follow' ? resultChoicesHtml('', st.ask, !recIntOn()) + followAskHtml(st.ask, !recIntOn(), k) : seqStepsHtml(st, k)); // follow：長押しの質問（監査 H-1・2026.13.200）。前に拒否の申し出のお知らせ（2026-12-15）
        b += '<button class="btn block" data-close>閉じる</button>';
      }
      b += navLink(h);
      if (!isSimple()) {
        b += `<details class="more"><summary>この建物の編集</summary>
          <p class="hint">分かれ方：${LAY_NAME[lay]}（${h.units.map(esc).join('・')}）</p>
          ${isAdmin() ? '<button class="btn block" id="duUndo">1軒の家にもどす（区域係）</button>' : '<p class="hint">1軒の家にもどすときは、区域係に頼んでください。</p>'}
          ${delReqOf(h.id) ? '<p class="tag-warn">この建物は削除を申請中です（区域係の確認待ち）</p>' : `<button class="btn small danger" id="duDel">${(typeof mgrCanDel === 'function' ? mgrCanDel(h) : isAdmin()) ? 'この建物を削除する' : 'この建物の削除を申請する'}</button>`}
        </details>`;
      }
      setSheet(b);

      const S = $('#sheet'), k = st.unit ? K(hid, st.unit) : null;
      $$('[data-du]', S).forEach(x => x.onclick = () => pick(x.dataset.du));
      bindAskOutside(S, st, paint); // 長押しの質問：ほかは暗く・枠の外でもどる（2026.13.200）
      bindResultPress(S, (r, long) => { // ふつうに押す＝記録だけ・長押し＝また訪ねるか
        if (!long && lastRec && lastRec.u === st.unit && lastRec.r === r && Date.now() - lastRec.at < 1500) return; // 同じボタンの二度押し
        if (r === 'refused') { st.step = 'dnc'; paint(); }
        else if (resultPress(st, k, r, long, save, !recIntOn())) paint(); // 拒否は「会えた」の長押しの枠に（一戸建て・集合住宅と同じ・2026-12-23）
      });
      $$('[data-age]', S).forEach(x => x.onclick = () => { st.age = x.dataset.age; if (metNext(st, k, save)) paint(); });
      $$('[data-int]', S).forEach(x => x.onclick = () => {
        const it = x.dataset.int;
        if (it === '拒否') { st.step = 'dnc'; paint(); }
        else if (INTERESTED.has(it) && (typeof canFollow === 'function' ? canFollow(k) : !fol(k))) { st.interest = it; st.step = 'follow'; paint(); }
        else save('met', { age: st.age, interest: it });
      });
      $$('[data-fol]', S).forEach(x => x.onclick = () => {
        const r = st.ask || 'met';
        if (x.dataset.fol === 'm') { st.step = 'result'; st.ask = null; paint(); if (metNext(st, k, save)) paint(); return; } // 「会えた」で記録する：ふつうに押したのと同じ
        if (x.dataset.fol !== '1') save(r, {});
        else if (r === 'away') { const u = st.unit; if (typeof seqPickSet === 'function') seqPickSet(hid, u); awayFollow(hid, u, true, () => openDuplex(hid, u)); } // 留守を記録して再訪問に。メモを閉じると同じ世帯にもどる（2026-12-24）
        else { st.step = 'memo'; paint(); }
      });
      $$('[data-memosave]', S).forEach(x => x.onclick = () => {
        const u = st.unit, text = $('#stepMemo').value, nx = readNext('stepNext');
        recGuard(hid, u, () => { saveFollowVisit(hid, u, text, true, nx); pick(u); }); // ほかの人の区域の確認（2026.13.196）
      });
      $$('[data-refok]', S).forEach(x => x.onclick = () => save('refused', { age: st.age, dnc: true }));
      $$('[data-back]', S).forEach(x => x.onclick = () => { st.step = x.dataset.back; paint(); });
      bindFixLine(S, () => openDuplex(hid, st.unit));
      const on = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
      on('duOverride', () => { st.override = true; paint(); });
      on('duUndo', () => undoDuplex(hid));
      on('duDel', async () => {
        if (!(typeof mgrCanDel === 'function' ? mgrCanDel(houseById(hid)) : isAdmin())) { closeSheet(); openDelRequest(h); return; } // 家と拒否の管理の人は、区域係と同じように消せる
        if (!await ask(`この二世帯住宅と、すべての世帯の記録を削除します。${(typeof houseRecText === 'function' && houseRecText(houseById(hid))) || ''}よろしいですか？`)) return; // 件数つき（H8）
        closeSheet(); deleteHouse(hid);
      });
    };
    paint();
  }
  window.openDuplex = openDuplex;
  const _openAptSeq = window.openAptSeq;
  window.openAptSeq = function (hid, startUnit) { return isDuplex(houseById(hid)) ? openDuplex(hid, startUnit) : _openAptSeq.apply(this, arguments); };
  const _openBuilding = window.openBuilding;
  window.openBuilding = function (hid) { return isDuplex(houseById(hid)) ? openDuplex(hid) : _openBuilding.apply(this, arguments); };

  /* ---------- 二世帯住宅にする（くわしい表示の人なら、だれでも） ---------- */
  function openDuplexConvert(hid) {
    if (typeof simpleBlock === 'function' && simpleBlock('二世帯住宅に変えることは')) return;
    const h = houseById(hid); if (!h || h.type !== 'house') return;
    if (!isAdmin() && (hasSkip(h) || hasLang(h))) { toast(`${hasSkip(h) ? '訪問しない' : '外国語'}の家の種類は、区域係だけが変えられます`); return; } // 再監査 HS-A8
    const t = terrById(h.terrId), k0 = K(hid, '');
    // 世帯に分ける記録：今日の自分の記録（直せる記録は移す）と、受け取ってから（今の巡回）の自分の記録（写す）。
    // 以前は今日の記録だけで、回っている途中で変えると、前の日の記録が残らず両方の世帯が「まだ」になった（総点検 L14・2026.13.105）
    const s0 = t && t.holder ? (t.roundFrom || t.lentAt || '') : '', d39 = new Date(Date.now() - 39 * 864e5).toISOString();
    const since = s0 && !isAdmin() && s0 < d39 ? d39 : s0; // サーバーは40日より前の日付の記録を受け付けないので、係以外は39日まで
    const fixable = visitsOf(k0).filter(v => v.by === me().id && ((isToday(v.at) && canFixVisit(v)) || (since && v.at >= since)));
    const st = { lay: null, assign: {} };
    const paint = () => {
      let b = headHtml(t, '二世帯住宅にする', esc(h.label || '一戸建て'));
      if (!st.lay) {
        b += `<p>玄関・インターホン・ポストが2つあるときに使います。迷ったときは、1軒のままにしてください。</p>
          <p class="q">分かれ方をえらんでください</p>
          <div class="choices dulay">${Object.keys(LAYS).map(id => `<button class="choice" data-lay="${esc(id)}">${LAYS[id].name}<small>${LAYS[id].sub}</small></button>`).join('')}</div>
          <p class="hint-must">世帯の名前は場所（2階・左など）だけです。表札の名前は使いません。</p>
          <button class="btn block" id="dcBack">もどる</button>`;
      } else {
        const L0 = LAYS[st.lay];
        b += `<p class="q">${fixable.some(v => !isToday(v.at)) ? 'これまでの記録は' : '今日の記録は'}、どの世帯の記録ですか？</p>`;
        fixable.forEach(v => {
          const cur = st.assign[v.id] || '';
          b += `<p><b>${isToday(v.at) ? '今日 ' + hhmmV(v) : fmtWhenV(v)}　${RESULT_LABEL[v.result]}</b></p>
            <div class="choices two">${L0.units.map(u => `<button class="choice${cur === u ? ' on' : ''}" data-as="${esc(v.id)}" data-u="${esc(u)}" aria-pressed="${cur === u}">${esc(sideName(u))}</button>`).join('')}
            <button class="choice${cur === '?' ? ' on' : ''}" data-as="${esc(v.id)}" data-u="?" aria-pressed="${cur === '?'}">分からない</button></div>`;
        });
        b += `<p class="hint">「分からない」を選んだ記録は、建物の記録として残り、どの世帯も「まだ」になります。</p>
          <button class="btn primary block" id="dcSave"${fixable.every(v => st.assign[v.id]) ? '' : ' disabled'}>二世帯住宅（${L0.name}）にする</button>
          <button class="btn block" id="dcBack2">分かれ方をえらび直す</button>`;
      }
      setSheet(b);
      const S = $('#sheet');
      $$('[data-lay]', S).forEach(x => x.onclick = () => { st.lay = x.dataset.lay; if (!fixable.length) save(); else paint(); });
      $$('[data-as]', S).forEach(x => x.onclick = () => { st.assign[x.dataset.as] = x.dataset.u; sheetKeep = true; paint(); });
      const on = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
      on('dcBack', () => openTarget(hid, '', false));
      on('dcBack2', () => { st.lay = null; paint(); });
      on('dcSave', save);
    };
    const save = () => {
      const L0 = LAYS[st.lay];
      const units = L0.units.slice(), mu = L0.mu || st.lay;
      const fn = () => {
        const h2 = houseById(hid); if (!h2) return;
        h2.type = 'apt'; h2.units = units; h2.mu = mu;
        skipToUnits(h2); // 訪問しないの家なら、世帯ぜんぶを訪問しないに（監査 HS-A8）
        if (!h2.label) h2.label = '二世帯住宅';
        delete h2.prov; delete h2.uk; delete h2.ul; delete h2.lock;
        fixable.forEach(v => {
          const u = st.assign[v.id];
          if (!u || u === '?') return;
          if (isToday(v.at) && canFixVisit(v)) D().visits = D().visits.filter(x => x.id !== v.id); // 直せる記録（今日の自分の記録）は移す。前の日の記録は消せないので、建物の記録として残し、世帯に写す
          D().visits.push({ id: uid(), houseId: hid, unit: u, result: v.result, at: v.at, by: me().id });
        });
      };
      const msg = `二世帯住宅（${L0.name}）にしました`;
      closeSheet();
      if (isAdmin()) commit(msg, fn);
      else { fn(); Store.save(false); renderAll(); toast(msg + '。もどすときは区域係に頼んでください'); } // 1軒にもどすのは区域係だけなので、「取り消す」は出さない
      setTimeout(() => openDuplex(hid), 300);
    };
    paint();
  }
  window.openDuplexConvert = openDuplexConvert;

  /* ---------- 1軒の家にもどす（区域係） ---------- */
  async function undoDuplex(hid) {
    if (!isAdmin()) { toast('1軒の家にもどすときは、区域係に頼んでください'); return; }
    const h = houseById(hid); if (!isDuplex(h)) return;
    const n = h.units.reduce((a, u) => a + visitsOf(K(hid, u)).length, 0);
    if (!await ask(`1軒の家にもどします。${n ? `世帯ごとの記録 ${n}件は、地図の印からは見えなくなります。` : ''}よろしいですか？`)) return;
    closeSheet();
    commit('1軒の家にもどしました', () => {
      const h2 = houseById(hid); if (!h2) return;
      skipToHouse(h2); // 訪問しないの世帯があれば、1軒の家を訪問しないに（監査 HS-A8）
      h2.units.forEach(u => { const k = K(hid, u); if (typeof dncDrop === 'function') dncDrop(k, h2); else delete D().dnc[k]; delete D().follows[k]; delete D().released[k]; if (D().langs) delete D().langs[k]; });
      h2.type = 'house'; h2.units = []; delete h2.mu;
      if (h2.label === '二世帯住宅') h2.label = '';
    });
  }
})();
