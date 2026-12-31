/* =========================================================
   区域マップ：現在地をなかまに知らせる（ichi.js・2026-12-05・版 2026.13.194）

   ・待ち合わせ用。地図の右下の現在地ボタンを長押しすると、知らせる画面が開く（app.js が呼ぶ）
   ・その時点の場所を1回だけ、えらんだ人に知らせる（2026.13.193 から何人でも・1回に20人まで）。歩いても更新されない
   ・相手の地図に名前の印が出て、押すとGoogleマップの道順（徒歩）も開ける
   ・知らせてから30分で自動で消える（2026.13.192 で1時間→30分）。送った人は取り消せる
   ・受け取る側（2026.13.194 で「紫の帯だけ」にしぼった・R A さん「二つとも重複してない？もっとシンプルに」）：
     - 見ていない知らせがある間、下のタブの上に紫の帯（#ichiBand）。開いたときの画面（13.192）はなくした
     - 地図タブの赤い数字は、帯が出せないとき（ほかのお知らせ・「?」などの間）だけの代わり
     - 地図の印は、見るまでほのかに光る（オレンジ）
     - 「地図で見る」：自分と相手が両方入るまで地図を近づけ、相手の印を点滅させる（2026.13.194）
     - 「見た」＝帯のボタン・地図の印のどれかを押したとき（kuiki_ichi_ack に覚える）
   ・サーバーは一時保存だけ（ichi.gs）。届くのは、ふだんの取りに行き（load）の返事の ls
   ・app.js のあとに読む。練習モード（サーバーなし）では使えない
   ========================================================= */
(function () {
  'use strict';
  if (typeof LIVE === 'undefined') return;
  const TTL = 30 * 60000; // 知らせてから30分で消える（サーバーの LOC_TTL_SEC と同じ）
  const ACK_KEY = 'kuiki_ichi_ack';   // 「見た」知らせの id → 消える時刻
  const HIDE_KEY = 'kuiki_ichi_hide'; // 「この印を消す」をした id → 消える時刻
  const SENT_KEY = 'kuiki_ichi_sent'; // 自分が知らせた相手の id → 知らせた時刻
  const PIN_SVG = '<svg class="ip" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5a7.3 7.3 0 0 0-7.3 7.3C4.7 14 12 22.5 12 22.5s7.3-8.5 7.3-13.7A7.3 7.3 0 0 0 12 1.5z" fill="#6A1B9A" stroke="#fff" stroke-width="1.6"/><circle cx="12" cy="8.8" r="2.9" fill="#fff"/></svg>';

  let shares = []; // 今の有効な知らせ [{id, from, lat, lng, at}]
  let layer = null; // 地図の印（L.layerGroup）
  const BLINK_MS = 15000;   // 「地図で見る」のあと、相手の印を点滅させる時間
  let blinkId = '', blinkUntil = 0, blinkTimer = 0;
  let bandSig = '';        // 帯に今出している中身（id と何分前）。変わったときだけ書きかえる（監査 L-3）
  /* 13.191 の「知らせを出した」記録（kuiki_ichi_seen）は「見た」に写して消す（更新直後に同じ知らせを出し直さない・監査 L-4） */
  (() => {
    const old = lsGet('kuiki_ichi_seen'); if (!old) return;
    try { const o = JSON.parse(old) || {}, a = JSON.parse(lsGet('kuiki_ichi_ack') || '{}') || {}; Object.keys(o).forEach(id => { if (!a[id]) a[id] = o[id]; }); lsSet('kuiki_ichi_ack', JSON.stringify(a)); } catch (e) { /* 写せなくても動く */ }
    lsDel('kuiki_ichi_seen');
  })();

  /* 保存は app.js の lsGet/lsSet（名札 NS つき）で：本番とテスト版・練習の保存場所をまぜない（監査 M-1） */
  const store = k => { try { return JSON.parse(lsGet(k) || '{}') || {}; } catch (e) { return {}; } };
  const keep = (k, o) => { lsSet(k, JSON.stringify(o)); };
  /* 消える時刻（または知らせた時刻＋30分）をすぎたものを捨てる */
  const prune = (o, isAt) => { const now = Date.now(); Object.keys(o).forEach(id => { const lim = isAt ? o[id] + TTL : o[id]; if (!(lim > now)) delete o[id]; }); return o; };
  const agoTxt = at => { const m = Math.floor((Date.now() - at) / 60000); return m < 1 ? 'たった今' : `約${m}分前に`; };
  const agoShort = at => { const m = Math.floor((Date.now() - at) / 60000); return m < 1 ? 'たった今' : `約${m}分前`; };

  /* ---------- 「見た」（ack） ---------- */
  const unacked = () => { const a = prune(store(ACK_KEY)), h = prune(store(HIDE_KEY)); return shares.filter(s => !a[s.id] && !h[s.id]); };
  function ack(s) { const a = prune(store(ACK_KEY)); a[s.id] = s.at + TTL; keep(ACK_KEY, a); paint(); }

  /* ---------- 地図の印 ---------- */
  function draw() {
    if (typeof map === 'undefined' || !map) return;
    if (layer) { map.removeLayer(layer); layer = null; }
    const hid = prune(store(HIDE_KEY)), a = prune(store(ACK_KEY));
    const act = shares.filter(s => !hid[s.id]);
    if (!act.length) return;
    layer = L.layerGroup(act.map(s => {
      const blink = s.id === blinkId && Date.now() < blinkUntil; // 「地図で見る」のあとは点滅（2026.13.194）
      const glow = blink ? ' blink' : !a[s.id] ? ' glow' : ''; // 見るまでほのかに光る（2026.13.192）
      const mk = L.marker([s.lat, s.lng], {
        icon: L.divIcon({ className: '', html: `<div class="ichipin${glow}">${PIN_SVG}<b>${esc(uname(s.from))}さん</b></div>`, iconSize: [34, 34], iconAnchor: [17, 32] }),
        keyboard: false, zIndexOffset: blink ? 1400 : 1200
      });
      mk.on('click', () => { if (blinkId === s.id) blinkUntil = 0; ack(s); openPin(s); });
      return mk;
    })).addTo(map);
  }
  /* 期限切れを消す・帯の「何分前」を更新。地図があとからできたときも、ここで印を描く */
  setInterval(() => {
    const now = Date.now(), n = shares.length;
    shares = shares.filter(s => s.at + TTL > now);
    if (shares.length !== n || (!shares.length && layer) || (shares.length && !layer)) paint();
    else updateBand(); // 何分前の表示だけ新しく
  }, 10000);

  /* 「地図で見る」（2026.13.194）：地図に移り、まず相手の場所を出す。自分の場所を新しく調べ、分かったら自分と相手が両方入るまで近づける。
     相手の印はしばらく点滅させる。自分の場所が分からないとき・遠すぎる（30km より遠い）とき・入れる場所が狭すぎるときは、相手の場所だけ
     ・向きモード（地図が向きに合わせて回っている）なら、北を上にもどし終えてから入れる（回っている途中に計算するとずれる・監査 M-1）
     ・余白は、そのとき地図の上に出ている部品（「区域をえらぶ」・切りかえ・留守宅カードの案内・帯・右のボタン）から決める（監査 M-2）
     ・位置を待っている間に、利用者が地図を動かした・ほかの画面に移ったときは、あとから引きもどさない（監査 L-1・N-2）
     ・相手だけを出すときも、上下の部品の間の空いているところに置く（留守宅カードの案内の裏にかくさない・監査 N-1） */
  let fitSeq = 0, unwatch = () => {}, own = false; // own：この画面が自分で動かしている間（利用者の操作と区別する）
  function showOn(s) {
    blinkId = s.id; blinkUntil = Date.now() + BLINK_MS;
    clearTimeout(blinkTimer); blinkTimer = setTimeout(() => { blinkUntil = 0; draw(); }, BLINK_MS + 100);
    if (typeof firstMapShow !== 'undefined') firstMapShow = false; // はじめて地図を出すときの「全区域を見る」の拡大で上書きしない（ほかの「地図で開く」と同じ・再監査 L-a）
    if (typeof showView === 'function') showView('map');
    if (typeof window.holdAutoFollow === 'function') window.holdAutoFollow(); // 設定「現在地を追いかける」で、あとから自分の場所へ引きもどさない（2026.13.214）
    const there = [s.lat, s.lng], seq = ++fitSeq;
    let north = false, userMoved = false;
    // 地図が拡大・縮小の動きの途中だと、Leaflet は次の移動を黙って無視する（_tryAnimatedZoom）。動きが終わってから動かす
    const whenStill = fn => { if (map._animatingZoom) { map.once('zoomend', () => setTimeout(() => whenStill(fn), 0)); return; } fn(); };
    const vis = id => { const e = document.getElementById(id); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).display !== 'none' ? r : null; };
    const pads = () => {
      const mc = map.getContainer().getBoundingClientRect(), z = parseFloat(getComputedStyle(document.body).getPropertyValue('--z')) || 1;
      let top = Math.round(72 * z) + 12, bottom = 40;
      const tools = vis('mapTools'), cv = vis('cardView'), cbar = vis('cardBar'), band = vis('ichiBand');
      if (tools) top = Math.max(top, tools.bottom - mc.top + 12);
      if (cv) top = Math.max(top, cv.bottom - mc.top + 12);
      if (cbar) bottom = Math.max(bottom, mc.bottom - cbar.top + 12);
      if (band) { if (band.top + band.height / 2 < mc.top + mc.height / 2) top = Math.max(top, band.bottom - mc.top + 12); else bottom = Math.max(bottom, mc.bottom - band.top + 12); }
      const room = mc.height - top - bottom; // 上下の部品の間に空いている高さ
      return { tl: [24, Math.round(top)], br: [90, Math.round(bottom)], ok: room >= 80, one: room >= 40 }; // 右は現在地・「?」のボタンの列。2人は80px、相手だけなら40px あれば入れる
    };
    const fit = mine => {
      if (seq !== fitSeq) return; // あとから押した「地図で見る」が先（前の押しの分は動かさない・再監査 L-b）
      draw();
      const p = pads(), z = Math.min(Math.max(map.getZoom() || 0, 17), map.getMaxZoom());
      own = true;
      try {
        if (mine && typeof distM === 'function' && distM(mine, there) < 30000 && distM(mine, there) > 5 && p.ok) {
          map.fitBounds(L.latLngBounds([mine, there]), { paddingTopLeft: p.tl, paddingBottomRight: p.br, maxZoom: 18, animate: false });
        } else if (p.one) {
          map.fitBounds(L.latLngBounds([there, there]), { paddingTopLeft: p.tl, paddingBottomRight: p.br, maxZoom: z, animate: false }); // 相手だけ：空いているところの真ん中に
        } else map.setView(there, z, { animate: false });
      } finally { own = false; }
      const lb = document.getElementById('btnLocate'); if (lb) lb.classList.remove('on'); // 自分を追いかける表示ではなくなった（監査 L-2）
    };
    const both = mine => whenStill(() => {
      if (typeof HEAD !== 'undefined' && HEAD.on && typeof stopHeading === 'function') { stopHeading(false); north = true; }
      if (north && typeof mapDeg !== 'undefined' && mapDeg && typeof animateMapDeg === 'function') { animateMapDeg(0, () => fit(mine)); return; }
      fit(mine);
    });
    let tries = 0;
    const go = () => {
      if (typeof map === 'undefined' || !map) { if (tries++ < 20) setTimeout(go, 150); return; }
      both(null); // まず相手の場所だけ（すぐ動くように。前に調べた自分の場所は古いことがあるので使わない）
      // 利用者が地図をさわった・動かした（地図の外のボタンで動かしたときも）ら、あとから引きもどさない。見張りは位置の返事か点滅の終わりまで
      unwatch();
      const mc = map.getContainer(), stop = () => { userMoved = true; }, moved = () => { if (!own) userMoved = true; };
      const off = () => { clearTimeout(t); mc.removeEventListener('pointerdown', stop); mc.removeEventListener('wheel', stop); map.off('movestart', moved); if (unwatch === off) unwatch = () => {}; };
      const t = setTimeout(off, BLINK_MS + 200);
      mc.addEventListener('pointerdown', stop); mc.addEventListener('wheel', stop, { passive: true }); map.on('movestart', moved);
      unwatch = off;
      if (!navigator.geolocation) { off(); return; }
      navigator.geolocation.getCurrentPosition(p => {
        if (typeof drawPos === 'function') drawPos(p); // 自分の青い点も出す
        const still = seq === fitSeq && !userMoved && blinkId === s.id && Date.now() < blinkUntil && (typeof currentView === 'undefined' || currentView === 'map');
        off();
        if (still) both([p.coords.latitude, p.coords.longitude]);
      }, () => { off(); /* 自分の場所が分からなくても、相手の場所は出ている */ }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
    };
    setTimeout(go, 60); // 地図の画面に切りかわってから
  }

  /* 印を押したとき（2026.13.194）：その印の上に小さな吹き出しを出し、「Googleマップで行く」か「印を消す」をえらぶだけにする
     （地図を長押ししたときの道順の吹き出し .dirpop と同じ見た目・作法。R A さん「Googleマップでそこまで行く案内と、印を消すかのいずれかを選べるように」） */
  function openPin(s) {
    if (typeof map === 'undefined' || !map) return;
    const d = typeof myPos !== 'undefined' && myPos ? distM(myPos, [s.lat, s.lng]) : null;
    const dTxt = d == null ? '' : d < 1000 ? `あなたから約${Math.max(10, Math.round(d / 10) * 10)}m` : `あなたから約${(d / 1000).toFixed(1)}km`;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}&travelmode=walking`;
    const icon = typeof MAP_ICON === 'string' ? MAP_ICON : '';
    const pop = L.popup({ className: 'dirpop ichipop', closeButton: true, closeOnClick: false, autoPan: typeof mapDeg === 'undefined' || !mapDeg, // 道順の吹き出しと同じ（回した地図では動かさない・監査 L-3）
      autoPanPadding: [20, 90], maxWidth: 300, offset: [0, -28] })
      .setLatLng([s.lat, s.lng])
      .setContent(`<p class="dirtitle">${esc(uname(s.from))}さんが知らせた場所</p>
        <p class="ipsub"><span>${esc(agoShort(s.at))}の場所（動いても変わりません）</span>${dTxt ? `<span>${esc(dTxt)}</span>` : ''}</p>
        <div class="dirbtns"><a class="btn primary" id="ipGo" href="${url}" target="_blank" rel="noopener">${icon}Googleマップで行く</a>
          <button type="button" class="btn" id="ipHide">印を消す</button></div>`)
      .openOn(map);
    const hideBtn = pop.getElement() && pop.getElement().querySelector('#ipHide');
    if (hideBtn) hideBtn.onclick = () => {
      map.closePopup(pop);
      const h = prune(store(HIDE_KEY)); h[s.id] = s.at + TTL; keep(HIDE_KEY, h);
      paint();
      toast('印を消しました', () => { const h2 = prune(store(HIDE_KEY)); delete h2[s.id]; keep(HIDE_KEY, h2); paint(); }); // まちがえて押したときは［取り消す］
    };
    setTimeout(() => { if (map) map.once('click', () => map.closePopup(pop)); }, 450); // 地図のほかの所を押すと閉じる（道順の吹き出しと同じ）
  }

  /* ---------- 消えない帯・タブの数字（2026.13.192） ---------- */
  function bandEl() {
    let el = document.getElementById('ichiBand');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ichiBand'; el.hidden = true; el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    return el;
  }
  function badgeEl() {
    let b = document.getElementById('ichiBadge');
    if (!b) {
      const tab = document.querySelector('#tabs button[data-view="map"]');
      if (!tab) return null;
      b = document.createElement('b');
      b.id = 'ichiBadge'; b.className = 'tabbadge'; b.hidden = true;
      b.title = '現在地の知らせ';
      tab.appendChild(b);
    }
    return b;
  }
  function updateBand() {
    const el = bandEl(), u = unacked();
    if (!u.length) { el.hidden = true; bandSig = ''; return; }
    const s = u[u.length - 1]; // いちばん新しい1件（閉じると次が出る）
    const ago = agoShort(s.at), sig = s.id + '|' + ago;
    if (sig === bandSig && !el.hidden) return; // 中身が同じなら書きかえない（読み上げ・押す瞬間の差しかえを防ぐ）
    bandSig = sig;
    el.innerHTML = `<div class="ibt">${PIN_SVG}<span>${esc(uname(s.from))}さんが現在地を知らせました<span class="ibmuted">（${esc(ago)}）</span></span></div>
      <div class="ibrow"><button type="button" class="btn small primary" id="ibGo">地図で見る</button><button type="button" class="btn small" id="ibClose">閉じる</button></div>`;
    el.hidden = false;
    $('#ibGo').onclick = () => { ack(s); showOn(s); };
    $('#ibClose').onclick = () => { ack(s); };
    place();
  }
  /* 帯・タブの数字・印（光も）をまとめて描き直す */
  function paint() {
    updateBand();
    const b = badgeEl(), n = unacked().length;
    if (b) { b.textContent = String(n); if (!n) b.hidden = true; } // 出すかどうかは place() が決める（帯が出せないときだけ）
    if (n) place();
    draw(); // 見たら光が止まるよう、印も作り直す
  }

  /* ---------- 帯の置き場所（2026.13.193・下の知らせを二重にしない。13.194 で iPhone のホーム画面アプリの位置を直した） ----------
     ・ほかのお知らせ（#toast：「記録しました［取り消す］」など）が画面の下に出ている間は、帯を引っこめる（下に出る知らせはいつも1つ）。消えたら戻す
     ・位置は、文字の大きさの zoom がかかっていない <main> の枠から決める（古い iPhone の Safari では、zoom のかかった
       部品の位置が正しく取れないことがあるため・監査 M-2）
       - スマホ（下のタブがある）：main の下はし（＝下のタブの上はし）から、帯の高さぶん上に top で置く。
         画面の高さ（clientHeight）は使わない。ホーム画面に追加した iPhone では、画面に固定する部品の基準の高さと
         clientHeight がちがい、帯が下のタブにかかっていたため（2026.13.194・R A さんの写真）
       - パソコン・横向きタブレット（タブが左の縦並び）・タブが隠れる画面：画面の下（安全域こみ）
     ・地図では右の列（現在地・「?」のボタン）と左のタブを空ける。
       留守宅カードの案内（#cardBar）が下に出ている間は、帯を地図の上側（「区域をえらぶ」と切りかえの下）に出す（再監査 N-1）
     ・「?」・記録のあとのパネル・S-13・家の追加や線を引くバーが出ている間は CSS で隠す
     ・入りきらない（横向きのスマホで文字がとても大きい、など）ときは引っこめる（監査 M-1）
     ・帯が出せないときだけ、代わりに地図タブの赤い数字を出す（下に出る知らせは紫の帯ひとつ・2026.13.194） */
  let placeRaf = 0;
  const rectOf = e => (e && !e.hidden ? e.getBoundingClientRect() : null);
  const SIDE_TABS = window.matchMedia ? window.matchMedia('(min-width:1024px) and (min-height:541px)') : null; // index.html の「パソコン・横向きタブレット」と同じ条件
  function place() {
    if (placeRaf) return;
    placeRaf = requestAnimationFrame(() => {
      placeRaf = 0;
      const el = document.getElementById('ichiBand'), badge = document.getElementById('ichiBadge');
      if (!el || el.hidden) { if (badge) badge.hidden = true; return; }
      const vh = document.documentElement.clientHeight || window.innerHeight;
      const z = parseFloat(getComputedStyle(document.body).getPropertyValue('--z')) || 1; // 文字の大きさ（「区域をえらぶ」の段の高さに使う・再監査 N-2）
      const mn = document.querySelector('main'), mr = mn ? mn.getBoundingClientRect() : null;
      const vm = document.getElementById('view-map'), onMap = !!vm && !vm.hidden;
      const fb = onMap ? rectOf(document.getElementById('fixBar')) : null; // 直す記録の案内（naoshi.js）も、留守宅カードの案内と同じに扱う
      const cb = fb && fb.height ? fb : onMap ? rectOf(document.getElementById('cardBar')) : null, cardOn = !!(cb && cb.height);
      const tabs = document.getElementById('tabs');
      const bottomTabs = !(SIDE_TABS && SIDE_TABS.matches) && !!tabs && tabs.offsetParent !== null && !!(mr && mr.height);
      el.classList.remove('ib-yield');
      el.classList.toggle('ib-map', onMap);
      el.classList.toggle('ib-top', cardOn);
      el.style.left = onMap && mr ? Math.round(mr.left + 10) + 'px' : ''; // パソコンでは main の左に縦のタブがある
      const topLimit = (mr ? mr.top : 0) + (onMap ? Math.round(72 * z) : 8); // 地図では「区域をえらぶ」の段を空ける
      if (cardOn) {
        // 留守宅カードの案内が下にあるとき：上側に出す（切りかえ「まだの時間帯だけ／すべて」が出ていれば、その下）
        let top = topLimit;
        const cv = rectOf(document.getElementById('cardView'));
        if (cv && cv.height) top = Math.max(top, cv.bottom + 8);
        el.style.top = Math.round(top) + 'px'; el.style.bottom = 'auto';
      } else if (bottomTabs) {
        el.style.bottom = 'auto'; el.style.top = '0px';
        const h = el.offsetHeight; // 幅を決めたあとの高さ
        el.style.top = Math.round(mr.bottom - 10 - h) + 'px';
      } else {
        el.style.top = ''; el.style.bottom = 'calc(16px + env(safe-area-inset-bottom))';
      }
      // 当てはめたあとの実際の位置で、入りきるかを決める（安全域もふくめて・再監査 N-3）
      const app = document.querySelector('.app'), appB = Math.max(vh, app ? app.getBoundingClientRect().bottom : 0);
      const br = el.getBoundingClientRect();
      let off = br.top < topLimit - 1 || br.bottom > appB + 1;
      if (cardOn && br.bottom > cb.top - 4) off = true; // 上に出しても案内とぶつかるほど狭い
      const t = document.getElementById('toast');
      if (t && !t.hidden) { const r = t.getBoundingClientRect(); if (!r.height || r.top + r.height / 2 > vh / 2) off = true; } // 下に出ているお知らせにだけ譲る（上に出たものとは重ならない・監査 L-7）
      el.classList.toggle('ib-yield', off);
      // 赤い数字は、帯が見えていないときだけ（「?」・作業のバー・画面が開いている間など。CSS で隠れている場合もふくむ）
      if (badge) badge.hidden = !(Number(badge.textContent) > 0) || getComputedStyle(el).display !== 'none';
    });
  }
  (() => {
    const mo = new MutationObserver(place);
    const watch = (id, filt) => { const e = document.getElementById(id); if (e) mo.observe(e, { attributes: true, attributeFilter: filt }); };
    watch('toast', ['hidden', 'style']);
    // 帯を隠したり位置を変えたりする部品が出入りしたら置き直す（閉じたときも・再監査 N-5）
    ['view-map', 'cardBar', 'fixBar', 'cardView', 'legend', 'nextPanel', 's13View', 'addBar', 'partBar', 'drawBar'].forEach(id => watch(id, ['hidden']));
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] }); // 文字の大きさ（--z）を変えたとき
    window.addEventListener('resize', place);
    if (typeof ResizeObserver === 'function') { const mn = document.querySelector('main'), ro = new ResizeObserver(place); if (mn) ro.observe(mn); const cb = document.getElementById('cardBar'); if (cb) ro.observe(cb); ro.observe(bandEl()); } // 帯そのものの高さが変わったとき（文字の読み込みで折り返しが変わる、など・監査 L-4）
    if (window.visualViewport) { window.visualViewport.addEventListener('resize', place); window.visualViewport.addEventListener('scroll', place); }
  })();

  /* ---------- 受け取り（app.js の api が、load の返事の ls をわたす） ---------- */
  window.ichiRecv = function (list) {
    if (!LIVE || !Store.data) return;
    const now = Date.now();
    shares = (Array.isArray(list) ? list : []).filter(s =>
      s && typeof s.id === 'string' && typeof s.from === 'string' &&
      isFinite(s.lat) && isFinite(s.lng) && Math.abs(s.lat) <= 90 && Math.abs(s.lng) <= 180 &&
      typeof s.at === 'number' && s.at + TTL > now && s.from !== me().id && userById(s.from));
    paint();
  };

  /* ---------- 知らせる（現在地ボタンの長押しで app.js が呼ぶ） ----------
     2026.13.193 から、何人でもえらべる（1回に TO_MAX 人まで。サーバーの LOC_TO_MAX と同じ） */
  const TO_MAX = 20;
  window.ichiOpen = function () {
    if (!LIVE || !Store.data) return;
    let pos = null; // { lat, lng }
    const cand = D().users.filter(u => !u.inactive && u.id !== me().id).sort(byKana);
    const g = me().group || '';
    const mine = g ? cand.filter(u => u.group === g) : [];
    const others = g ? cand.filter(u => u.group !== g) : cand;
    const row = u => `<label class="check" data-name="${esc(u.name)}"${yomiAttr(u)}><input type="checkbox" value="${esc(u.id)}"${g && u.group === g ? ' data-ing="1"' : ''}>${esc(u.name)}</label>`;
    const sent = prune(store(SENT_KEY), true);
    const sentIds = Object.keys(sent).filter(id => userById(id));
    const oneRow = id => `<div class="setrow"><span>${esc(uname(id))}さんに知らせています<span class="muted">（${esc(agoTxt(sent[id]))}）</span></span><button type="button" class="btn small danger" data-icdel="${esc(id)}">取り消す</button></div>`;
    // 2人以上なら「まとめて取り消す」を上に。3人以上は1行にまとめ、1人ずつはたたんだ中に（多くの人に送っても、人をえらぶ欄が遠くならない・監査 M-3）
    const sentRows = !sentIds.length ? '' : sentIds.length === 1 ? oneRow(sentIds[0])
      : `<div class="setrow" id="icSentSum"><span>${sentIds.length}人に知らせています</span><button type="button" class="btn small danger" id="icDelAll">まとめて取り消す</button></div>` +
        (sentIds.length >= 3 ? `<details class="more" id="icSentMore"><summary>1人ずつ見る・取り消す</summary>${sentIds.map(oneRow).join('')}</details>` : sentIds.map(oneRow).join(''));
    setSheet(headHtml(null, '現在地を知らせる', '待ち合わせのときに') + `
      <p>えらんだ人の地図に、今のあなたの場所と名前が出ます。場所はこの1回だけで、歩いても更新されません。30分たつと自動で消えます。</p>
      <div class="notice" id="icPos">現在地を調べています…</div>
      ${sentRows}
      <p class="q">知らせる人をえらぶ（何人でもえらべます）</p>
      <label class="field"><span>名前でさがす</span><input type="text" id="icQ" placeholder="${yomiOn() ? '名前の一部（ひらがなでも）' : '名前の一部を入れる'}" autocomplete="off"></label>
      <div id="icList">
        ${mine.length ? `<div class="hgrp"><b>${esc(g)}グループ（${mine.length}人）</b><button type="button" class="btn small" id="icAllG">全員えらぶ</button></div>${mine.map(row).join('')}` : ''}
        ${others.length ? (mine.length ? `<div class="hgrp"><b>ほかの人（${others.length}人）</b></div>` : '') + others.map(row).join('') : ''}
        ${!cand.length ? '<p class="muted">知らせられる人がいません。</p>' : ''}
      </div>
      <div class="hsavebar"><button type="button" class="btn primary block" id="icSend" disabled>知らせる人をえらんでください</button></div>
      <button type="button" class="btn block" data-close>閉じる</button>`);
    const S = $('#sheet');
    const posEl = () => $('#icPos', S);
    const picked = () => $$('#icList input:checked', S).map(x => x.value);
    // グループの「全員えらぶ」が、これ以上えらべないところまで来ているか（全員えらんだ・または上限に届いた）。そのときは「えらぶのをやめる」（監査 L-1）
    const gFull = () => { const bx = $$('#icList input[data-ing]', S); return !!bx.length && (bx.every(x => x.checked) || (picked().length >= TO_MAX && bx.some(x => x.checked))); };
    let posFail = false; // 現在地が取れなかった（「もう一度調べる」を出す・監査 L-2）
    const upd = () => {
      const b = $('#icSend', S); if (!b) return;
      const ids = picked();
      b.disabled = !(ids.length && pos);
      b.textContent = !ids.length ? '知らせる人をえらんでください' : ids.length === 1 ? `${uname(ids[0])}さんに知らせる` : `えらんだ${ids.length}人に知らせる`;
      if (ids.length && !pos) b.textContent += posFail ? '（現在地が分かりません）' : '（現在地を調べています…）';
      const ag = $('#icAllG', S);
      if (ag) ag.textContent = gFull() ? 'えらぶのをやめる' : '全員えらぶ';
    };
    /* 現在地：開くたびに1回だけ取る（この画面の分だけ。閉じたあとに届いた分は使わない）。失敗したら、もう一度調べられる */
    const getPos = () => {
      if (!navigator.geolocation) { if (posEl()) posEl().textContent = 'この端末では現在地を使えません'; return; }
      posFail = false;
      if (posEl()) posEl().textContent = '現在地を調べています…';
      upd();
      navigator.geolocation.getCurrentPosition(p => {
        if (!posEl()) return; // もうこの画面ではない
        pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        const acc = Math.round(p.coords.accuracy || 0);
        posEl().innerHTML = `現在地が分かりました${acc ? `<span class="muted">（誤差 約${acc}m）</span>` : ''}`;
        upd();
      }, () => {
        const el = posEl(); if (!el) return;
        posFail = true;
        el.innerHTML = `現在地を取得できませんでした。端末の位置情報の設定を確認してください<div class="row"><button type="button" class="btn small" id="icRetry">もう一度調べる</button></div>`;
        const r = $('#icRetry', S); if (r) r.onclick = getPos;
        upd();
      }, { enableHighAccuracy: true, timeout: 10000 });
    };
    getPos();
    $('#icList').onchange = e => {
      if (e.target.checked && picked().length > TO_MAX) { e.target.checked = false; toast(`1回に知らせられるのは${TO_MAX}人までです`); }
      upd();
    };
    if ($('#icAllG', S)) $('#icAllG', S).onclick = () => {
      const bx = $$('#icList input[data-ing]', S), full = gFull();
      let n = picked().length;
      bx.forEach(x => { if (full) { x.checked = false; return; } if (!x.checked && n < TO_MAX) { x.checked = true; n++; } });
      if (!full && bx.some(x => !x.checked)) toast(`1回に知らせられるのは${TO_MAX}人までです`);
      upd();
    };
    $('#icQ').oninput = e => {
      const q = e.target.value.trim();
      filterNames($$('#icList [data-name]', S), q);
      $$('#icList .hgrp', S).forEach(h => { h.hidden = !!q; }); // さがしている間は見出しを隠す
    };
    // 取り消したあとの「知らせています」の行：残りの人数に合わせて、まとめの行を直す・なくす
    const tidySent = () => {
      const left = $$('[data-icdel]', S).length, sum = $('#icSentSum', S), more = $('#icSentMore', S);
      if (left >= 2 && sum) { sum.querySelector('span').textContent = `${left}人に知らせています`; return; }
      if (sum) sum.remove();
      if (more && left === 1) { const r = more.querySelector('.setrow'); if (r) more.before(r); }
      if (more && left < 2) more.remove();
    };
    $$('[data-icdel]', S).forEach(x => x.onclick = async () => {
      x.disabled = true;
      if (await cancelTo([x.dataset.icdel])) { const r = x.closest('.setrow'); if (r) r.remove(); tidySent(); } // 行だけ消す（画面は開いたまま）
      else x.disabled = false;
    });
    if ($('#icDelAll', S)) $('#icDelAll', S).onclick = async () => {
      const ids = $$('[data-icdel]', S).map(x => x.dataset.icdel);
      const da = $('#icDelAll', S); da.disabled = true;
      if (await cancelTo(ids)) { $$('[data-icdel]', S).forEach(x => { const r = x.closest('.setrow'); if (r) r.remove(); }); tidySent(); }
      else da.disabled = false;
    };
    // 「えらんだまま閉じる」ときは確かめる（今日回る人と同じ作法）
    sheetGuard = async () => {
      if (picked().length && !await ask('えらんだ人に知らせずに閉じますか？', { ok: '閉じる', danger: false })) return;
      closeSheet();
    };
    $$('[data-close]', S).forEach(b => { b.onclick = sheetGuard; });
    $('#icSend').onclick = async () => {
      const ids = picked();
      if (!ids.length || !pos) return;
      // 3人以上に送るときは、名前を見せて確かめる（「全員えらぶ」からの送りすぎを防ぐ・監査 L-6）
      if (ids.length >= 3 && !await ask(`次の${ids.length}人に、今の場所を知らせますか？`, { title: `次の${ids.length}人に、今の場所を知らせますか？`, body: ids.map(id => uname(id) + 'さん').join('、'), ok: '知らせる', danger: false })) return; // ask が文字をエスケープする
      const b = $('#icSend', S); b.disabled = true; b.textContent = '知らせています…';
      // 1人のときは文字で送る（古いサーバーとも合う）。2人以上は配列
      try { await api('loc_share', { to: ids.length === 1 ? ids[0] : ids, lat: pos.lat, lng: pos.lng }); }
      catch (e) {
        b.disabled = false; upd();
        if (e.code === 'bad_request' && typeof refresh === 'function') refresh(true).catch(() => {}); // 名簿を取り直しておく（開き直したときに、やめた人が消えているように・再監査 N-6）
        if (e.code !== 'auth') toast(e.code === 'unknown_action' ? 'この機能は、サーバーが新しくなってから使えるようになります'
          : e.code === 'bad_request' ? '知らせられない人が入っていました。この画面を閉じて、開き直してください' // 名簿が古い（やめた人）など（監査 L-3）
          : '知らせられませんでした。電波のよい所で、もう一度ためしてください');
        return;
      }
      const s2 = prune(store(SENT_KEY), true), now = Date.now(); ids.forEach(id => { s2[id] = now; }); keep(SENT_KEY, s2);
      closeSheet();
      toast(ids.length === 1 ? `${uname(ids[0])}さんに現在地を知らせました（30分で自動で消えます）` : `${ids.length}人に現在地を知らせました（30分で自動で消えます）`, () => cancelTo(ids));
    };
  };
  /* 取り消し：ids は id の配列（1人でも配列）。サーバーへは1人なら文字、2人以上なら配列で送る */
  async function cancelTo(ids) {
    try { await api('loc_share', { to: ids.length === 1 ? ids[0] : ids, del: 1 }); }
    catch (e) { toast('取り消せませんでした。電波のよい所で、もう一度ためしてください'); return false; }
    const s = prune(store(SENT_KEY), true); ids.forEach(id => { delete s[id]; }); keep(SENT_KEY, s);
    toast(ids.length === 1 ? `${uname(ids[0])}さんへの知らせを取り消しました` : `${ids.length}人への知らせを取り消しました`);
    return true;
  }

  /* 「?」（印の見かた）の1行とボタンは、サーバーにつながる本番だけに出す（練習モードでは使えないため）。
     ボタンは、長押しを知らない人・長押しがしづらい人のための、同じ画面へのもう1つの入口 */
  const hint = document.getElementById('ichiHint'), row = document.getElementById('ichiRow'), btn = document.getElementById('ichiBtn');
  if (hint) hint.hidden = !LIVE;
  if (row) row.hidden = !LIVE;
  if (btn) btn.onclick = () => { if (typeof toggleLegend === 'function') toggleLegend(false); window.ichiOpen(); };
})();
