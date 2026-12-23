/* =========================================================
   chui.js  注意（！）の印（2026-10-18）

   ・「犬がいる」「午前中は訪問を控える」「夜勤」など、拒否ではない注意の情報
   ・データ：D().caution（キーは拒否と同じ「家id|部屋」か「pin:…」）
       値 { n: 注意の文, s: 登録元（kml・adm・pub）, at, lat, lng, p: 1（場所だけ）, t: 区域id,
            room: アパートの部屋（例：1-905）, h: その建物の家id }
     アパートは部屋を階ごとの枠で登録しているので、部屋ごとの注意は「場所だけの注意」に room・h を付けて持つ（拒否と同じ）
     アパートの建物ぜんたいの注意は「家id|」（部屋なし）のキー
   ・地図：家の印の右上に黄色い「！」。拒否の家は「拒」のまま（！は出さない）
   ・家をタップした記録の画面：上に注意の文を出す（訪問の結果ではない）
   ・家の編集（「この家を編集」・部屋の編集）：「この家の印」で なし／！注意／拒否 をえらぶ。！なら注意の文を書ける
     奉仕者は拒否を外せない（区域係だけ）。拒否にすることはできる
   ・係の画面 ＞ 区域 ＞ 家の印 の「！注意」：区域ごとの一覧から、文を直す・拒否にする・外す・地図で見る
   ・個人情報：注意の文は、その家を訪ねる人みんなが見る。名前・病気・家庭の事情などは書かない（入力欄に書いてある）

   index.html：<script src="kyohi.js"></script> の次に <script src="chui.js"></script>
   ========================================================= */
(function () {
  'use strict';
  if (typeof Store === 'undefined' || typeof D !== 'function') return;

  if (typeof CHANGELOG !== 'undefined' && !CHANGELOG.some(c => c.v === '2026.13.19')) {
    CHANGELOG.unshift({ v: '2026.13.19', items: [
      ['！', '「犬がいる」「午前中は控える」など、拒否ではない注意の情報を「！」の印で出すようになりました。家をタップすると、記録の画面の上に注意が出ます'],
      ['！', '「この家を編集」の「この家の印」で、なし・！注意・拒否 を切りかえられます。！では注意の文を書けます'],
      ['！', '区域係の画面の「家の印」で、注意の一覧を見て直せます']
    ] });
  }

  const css = document.createElement('style');
  css.textContent = `
  /* 注意（！）の色（2026.13.28）：黄色は地図の上で見えにくいので、拒否の濃い赤とは別の「朱色」にする */
  .pin b.cau{position:absolute;right:-9px;top:-9px;width:20px;height:20px;border-radius:99px;background:#E8590C;color:#fff;font-size:13px;font-weight:900;display:grid;place-items:center;border:2px solid #fff;box-shadow:0 1px 3px #0006;line-height:1}
  /* 集合住宅：右上は残りの部屋の数・右は拒の印なので、！は左に出す */
  .pin.apt b.cau{right:auto;left:-14px;top:50%;transform:translateY(-50%);width:19px;height:19px;font-size:12px}
  .pin.st-cau{background:#E8590C;color:#fff;font-weight:900;box-shadow:0 0 0 2px #fff,0 0 0 4px #E8590C}
  .pin.st-cau.chpin{border-style:dashed;border-color:#fff}
  .notice.chui{background:#FFF1E6;border:2px solid #E8590C;color:#5A1E00}
  .notice.chui .ci{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:99px;background:#E8590C;color:#fff;font-weight:900;margin-right:6px;vertical-align:-5px;border:2px solid #fff;box-shadow:0 0 0 1px #E8590C}
  .notice.chui ul{margin:4px 0 0;padding-left:20px}
  .notice.chui li{margin:2px 0;font-size:17px;word-break:break-all}
  .mk-box{border:1px solid var(--line);border-radius:12px;background:#fff;padding:4px 12px 10px;margin:10px 0}
  .mk-box legend{font-weight:700;padding:0 4px}
  .mk-chips{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:6px 0}
  .mk-chips.two,.mk-chips.four{grid-template-columns:repeat(2,1fr)}
  .mk-chips button{min-height:58px;border-radius:12px;border:2px solid var(--line);background:#fff;font:inherit;font-weight:700;color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;line-height:1.1}
  .mk-chips button .pin{width:26px;height:26px;font-size:14px;border-width:2px}
  .mk-chips button .mk-sub{font-size:14px;font-weight:600;color:var(--ink2,#4A5F73);line-height:1.2}
  .mk-chips button[aria-pressed="true"]{border-color:var(--brand-ink);background:var(--terr-soft);box-shadow:inset 0 0 0 1px var(--brand-ink)}
  .mk-chips button:disabled{opacity:.45}
  .mk-box textarea{width:100%;min-height:72px;font-size:17px;border:2px solid var(--line);border-radius:12px;padding:8px 10px;font-family:inherit;background:#fff;color:var(--ink)}
  .ch-seg{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:4px 0 10px}
  .ch-seg.three{grid-template-columns:repeat(3,1fr)}
  .ch-seg.three button{flex-direction:column;gap:2px;font-size:15px;line-height:1.15;min-height:58px}
  .ch-seg button{min-height:52px;border-radius:12px;border:2px solid var(--line);background:#fff;font:inherit;font-weight:700;color:var(--ink);display:flex;align-items:center;justify-content:center;gap:8px}
  .ch-seg button .pin{width:26px;height:26px;font-size:14px;border-width:2px}
  .ch-seg button[aria-pressed="true"]{border-color:var(--brand-ink);background:var(--terr-soft);box-shadow:inset 0 0 0 1px var(--brand-ink)}
  .chrow .tx b{white-space:normal}
  /* 集合住宅の部屋の一覧：注意のある部屋に「！」（右下。左上は種別・右上は緑のチェック・2026-12-22） */
  .uchip .ucau{position:absolute;right:-7px;bottom:-9px;width:20px;height:20px;border-radius:99px;background:#E8590C;color:#fff;font-size:12px;font-weight:900;display:grid;place-items:center;border:2px solid #fff;box-shadow:0 1px 3px #0005;line-height:1}
  /* 記録の画面の注意：行を押すと直す・外す画面（2026-12-22） */
  .notice.chui.edit ul{list-style:none;padding-left:0}
  .notice.chui.edit li{margin:6px 0 0}
  .notice.chui li.cur b{text-decoration:underline;text-underline-offset:3px}
  .chedit{width:100%;min-height:48px;display:flex;align-items:center;gap:8px;text-align:left;background:#fff;border:1.5px solid #F1B48A;border-radius:10px;padding:6px 10px;font:inherit;font-size:17px;color:inherit}
  .chedit .cht{flex:1;min-width:0;word-break:break-all}
  .notice.chui li.cur .chedit{border-width:2.5px;border-color:#E8590C}
  .notice.chui li.chmore{list-style:none}
  .notice.chui .chmore summary{min-height:44px;display:list-item;padding-top:10px;font-weight:700;cursor:pointer;color:#B4470A}
  .notice.chui .chmore ul{list-style:none;padding-left:0;margin:0}
  .chgitem .chgwhat{margin:4px 0;word-break:break-all}
  .chgitem .chgwhat .pin{width:22px;height:22px;font-size:12px;display:inline-grid;vertical-align:-5px;margin-right:6px;border-width:2px}
  .chcur{display:inline-block;font-size:13px;font-weight:700;background:#E8590C;color:#fff;border-radius:99px;padding:0 7px;margin-left:4px;vertical-align:1px}
  .chrow .note{display:block;color:#3F2D00;background:#FEF9C3;border-radius:6px;padding:1px 6px;margin:2px 0;font-size:14px;word-break:break-all}
  `;
  document.head.appendChild(css);

  const C = () => D().caution || (D().caution = {});
  const now = () => new Date().toISOString();
  const r6 = x => Math.round(Number(x) * 1e6) / 1e6;
  const isPinK = k => String(k).indexOf('|') < 0;
  const roomLab = r => (/\d$/.test(r) ? r + '号室' : r);
  const NOTE_HINT = '例：犬がいます／午前中は訪問を控える／夜勤（昼は寝ている）';
  const NOTE_RULE = 'その家を訪ねる人みんなが見ます。名前・病気・家庭の事情など、個人のことは書かないでください。';

  /* ---------- 読む ---------- */
  /* この家（部屋）の注意。アパートの部屋なら、建物ぜんたいの注意と、その部屋の注意（場所だけの印の room）も入れる */
  function notesFor(h, unit) {
    if (!h) return [];
    const m = C(), out = [];
    const add = (k, v, lab) => { if (v && typeof v === 'object') out.push({ k, v, lab }); };
    add(K(h.id, unit || ''), m[K(h.id, unit || '')], '');
    if (h.type === 'apt' && unit) add(K(h.id, ''), m[K(h.id, '')], '建物');
    if (h.type === 'apt') {
      for (const k in m) {
        const v = m[k];
        if (!v || !v.room || !((v.h && v.h === h.id) || (v.cid && h.cid && v.cid === h.cid))) continue;
        if (unit && !roomInUnit(v.room, String(uName(h, unit)))) continue; // 部屋の画面では、その部屋（階の枠ならその階）の注意だけ
        if (!out.some(x => x.k === k)) add(k, v, roomLab(v.room));
      }
    }
    return out;
  }
  /* 「1-905」「302」などの部屋が、画面の部屋（「302」や階の枠「3階」）に入るか */
  function roomInUnit(room, nm) {
    const r = String(room).replace(/^\d+-/, ''), n = String(nm).normalize('NFKC');
    if (r === n || String(room) === n || n.replace(/号室?$/, '') === r) return true;
    const fl = n.match(/^(\d+)\s*(階|F|f)$/);
    return !!fl && /^\d{3,4}$/.test(r) && Number(r.slice(0, -2)) === Number(fl[1]);
  }
  /* 地図の家の印に「！」を付けるか */
  function hasMark(h) {
    if (!h) return false;
    const m = C();
    if (h.type !== 'apt') return !!m[K(h.id, '')] && !D().dnc[K(h.id, '')];
    if (m[K(h.id, '')]) return true;
    if (h.units.some(u => m[K(h.id, u)])) return true;
    for (const k in m) { const v = m[k]; if (v && v.room && v.h === h.id) return true; }
    return false;
  }
  /* 集合住宅の部屋ごとの注意（2026-12-22）：部屋の一覧で、どの部屋に注意があるかをひと目で出すため。
     部屋（h.units の名前）ごとに、その部屋の注意（「家id|部屋」のキーと、場所だけの印の room）をまとめる。
     返すもの：{ bld: 建物ぜんたいの注意の配列, rooms: Map(部屋 → 注意の配列) } */
  function aptNotes(h) {
    const m = C(), rooms = new Map(), bld = [];
    if (!h || h.type !== 'apt') return { bld, rooms };
    const put = (u, k, v) => { if (!v || typeof v !== 'object') return; const a = rooms.get(u) || rooms.set(u, []).get(u); if (!a.some(x => x.k === k)) a.push({ k, v, lab: roomLabU(h, u, v) }); };
    const kb = K(h.id, '');
    if (m[kb] && typeof m[kb] === 'object') bld.push({ k: kb, v: m[kb], lab: '建物' });
    h.units.forEach(u => put(u, K(h.id, u), m[K(h.id, u)]));
    for (const k in m) {
      const v = m[k];
      if (!v || !v.room || !((v.h && v.h === h.id) || (v.cid && h.cid && v.cid === h.cid))) continue;
      const u = h.units.find(x => roomInUnit(v.room, String(uName(h, x))));
      if (u != null) put(u, k, v); else bld.push({ k, v, lab: roomLab(v.room) }); // 今の部屋の名前に合わない部屋の注意も、消さずに出す
    }
    return { bld, rooms };
  }
  function roomLabU(h, u, v) { return v && v.room ? roomLab(v.room) : roomLab(String(uName(h, u))); }
  /* 見出し（建物・○○号室）：部屋の名前だけを訳さない（スペイン語で「号室」「建物」は訳す・2026-12-22） */
  const labHtml = l => (l === '建物' ? '建物' : /号室$/.test(l) ? `<span data-notr>${esc(l.slice(0, -2))}</span>号室` : `<span data-notr>${esc(l)}</span>`);
  /* 注意の行を押したときにもどる画面（記録の画面が notice を描くたびに入れかわる） */
  let editBack = null;
  /* 記録の画面に出す注意（見出しは「注意」だけ。行の「直す」の字も出さない＝枠の行を押せば直せる・R A さん 2026-12-22）
     opt.all：集合住宅の続けて入力の画面。建物と、すべての部屋の注意を部屋の順に出す（opt.cur の部屋は「いまの部屋」）
     opt.back：あれば、注意の行を押すと、その注意を直す・外す画面を開く。閉じると opt.back() でもとの画面にもどる */
  function notice(h, unit, opt) {
    const o = opt || {};
    let ns;
    if (o.all && h && h.type === 'apt') {
      const an = aptNotes(h);
      // いまの部屋の注意をいちばん上に（ほかの部屋の注意が多くても、いまの部屋の注意が埋もれないように・監査 1）。そのあと建物、ほかの部屋を部屋の順に
      const cur = (o.cur && an.rooms.get(o.cur)) || [];
      ns = cur.map(x => Object.assign({ cur: true }, x)).concat(an.bld.map(x => Object.assign({ top: true }, x))); // top：たたまない（いまの部屋・建物）
      h.units.forEach(u => { if (u !== o.cur) (an.rooms.get(u) || []).forEach(x => ns.push(x)); });
    } else ns = notesFor(h, unit);
    editBack = ns.length && typeof o.back === 'function' ? o.back : null;
    if (!ns.length) return '';
    const body = x => `${x.lab ? `<b>${labHtml(x.lab)}</b>：` : ''}<span data-notr>${esc(x.v.n || '注意してください')}</span>${x.cur ? ' <small class="chcur">いまの部屋</small>' : ''}`;
    const row = x => (editBack && canEditK(x.k)
      ? `<li${x.cur ? ' class="cur"' : ''}><button type="button" class="chedit" data-chedit="${esc(x.k)}"><span class="cht">${body(x)}</span></button></li>`
      : `<li${x.cur ? ' class="cur"' : ''}>${body(x)}</li>`);
    // ほかの部屋の注意がとても多い建物（7件から）は、たたんでおく（会えた・留守のボタンが下に押し出されないように・監査 1）。部屋の！はそのまま出る
    const top = ns.filter(x => x.cur || x.top), rest = ns.filter(x => !x.cur && !x.top);
    const li = o.all && rest.length > 6
      ? top.map(row).join('') + `<li class="chmore"><details><summary>ほかの部屋の注意（${rest.length}件）</summary><ul>${rest.map(row).join('')}</ul></details></li>`
      : ns.map(row).join('');
    return `<div class="notice chui${editBack ? ' edit' : ''}"><b><span class="ci">！</span>注意</b><ul>${li}</ul></div>`;
  }
  window.chuiNotice = notice;
  window.chuiAptNotes = aptNotes;
  window.chuiHas = hasMark;
  window.chuiNotes = notesFor;

  /* ---------- 家の編集の「この家の印」 ---------- */
  const isSkipVal = v => !!(v && typeof v === 'object' && v.q && !v.p); // 訪問しない（app.js の isSkipV と同じ）
  const markOf = k => (D().dnc[k] ? (isSkipVal(D().dnc[k]) ? 'skip' : 'dnc') : C()[k] ? 'warn' : 'none');
  /* 訪問しないをえらべるのは区域係だけ（新しいサーバーのときだけ。app.js の capSkip） */
  const canSkip = () => isAdmin() && typeof capSkip === 'function' && capSkip();
  function markHtml(k, st, opt) {
    const o = opt || {}, cur = markOf(k), lockDnc = (cur === 'skip' && !isAdmin()) || (cur === 'dnc' && !(typeof isMgr === 'function' ? isMgr() : isAdmin())); // 拒否を外す・変えるのは、区域係と家と拒否の管理の人。訪問しないは区域係だけ
    const kind = st.kind || cur;
    const showSkip = !o.noDnc && (canSkip() || cur === 'skip');
    // sub：ボタンの下の一言（押さなくても、どんなときに使うかが分かるように。2026.13.134）
    const lockCau = cur === 'warn' && !canDelK(k); // 書いた人・区域係でないと、注意は外せない（サーバーと同じ・2026-12-23）。文は直せる
    const chip = (v, icon, lab, sub) => ((v === 'dnc' || v === 'skip') && o.noDnc ? '' : v === 'skip' && !showSkip ? '' : `<button type="button" data-mk="${v}" aria-pressed="${kind === v}"${(lockDnc && v !== cur) || (lockCau && v === 'none') ? ' disabled' : ''}>${icon}<span>${lab}</span>${sub ? ` <small class="mk-sub">${sub}</small>` : ''}</button>`);
    const n = st.n != null ? st.n : ((C()[k] && C()[k].n) || '');
    const what = o.noDnc ? '建物ぜんたい' : k.split('|')[1] ? '部屋' : '家';
    // 見出しの「？」（help.js の houseMark）。伝道者も押せる
    return `<fieldset class="mk-box"><legend>この${what}の印${typeof window.helpBtn === 'function' ? window.helpBtn(o.noDnc ? 'bldgMark' : 'houseMark') : ''}</legend>
      <div class="mk-chips${o.noDnc ? ' two' : showSkip ? ' four' : ''}" role="group" aria-label="印の種類">
        ${chip('none', '<i class="pin st-new"></i>', 'なし')}
        ${chip('warn', '<i class="pin st-cau">！</i>', '注意', '夜勤・犬など')}
        ${chip('dnc', '<i class="pin st-dnc">拒</i>', '拒否', '断られた')}
        ${chip('skip', '<i class="pin st-skip">ー</i>', '訪問しない', '理由は書かない')}
      </div>
      ${kind === 'skip' && cur !== 'skip' ? `<p class="hint">「訪問しない」は、理由を書かない印です。地図に灰色の「ー」が出て、この${what}はだれも訪問しません（数にも入りません）。外せるのは区域係だけです。</p>` : ''}
      ${kind === 'warn' ? `<label class="field"><span>注意の内容（なくてもよい）</span>
        <textarea id="mkNote" maxlength="80" placeholder="${NOTE_HINT}">${esc(n)}</textarea>
        <small class="hint">${NOTE_RULE}</small></label>` : ''}
      ${kind === 'dnc' && cur !== 'dnc' ? (typeof dncAskOn === 'function' && dncAskOn()
        ? `<p class="hint">保存すると、区域係に拒否の申し出として知らせます（区域係の画面に、あなたの名前とこの${what}が出ます）。区域係が確かめてから、地図に「拒」が出ます。</p>`
        : '<p class="hint">拒否にすると、訪問しない家として地図に「拒」が出ます。外せるのは区域係だけです。</p>') : ''}
      ${cur !== 'dnc' && typeof dncAskMine === 'function' && dncAskMine(k) ? '<p class="hint">この' + what + 'は、拒否の申し出を区域係に知らせています（区域係が確かめています）。</p>' : ''}
      ${lockCau && kind === 'warn' ? '<p class="hint">注意を外せるのは、区域係と、この注意を書いた人です。文は直せます。</p>' : ''}
      ${lockDnc ? `<p class="hint">${cur === 'skip' ? '訪問しないの印' : '拒否'}を外すのは区域係だけです。まちがいのときは区域係に相談してください。</p>` : ''}
      <p class="hint">「！注意」は訪問の結果ではありません。訪ねる前に気をつけることを、みんなに知らせる印です。</p>
    </fieldset>`;
  }
  /* 画面の入力を st に写す（描き直す前に呼ぶ） */
  function markKeep(st) { const t = document.getElementById('mkNote'); if (t) st.n = t.value; }
  function markBind(root, st, repaint) {
    $$('[data-mk]', root).forEach(b => b.onclick = () => { markKeep(st); st.kind = b.dataset.mk; repaint(); });
  }
  const markChanged = (k, st) => {
    if (!st.kind) return false;
    const cur = markOf(k);
    if (st.kind !== cur) return true;
    return cur === 'warn' && st.n != null && st.n.trim() !== ((C()[k] && C()[k].n) || '');
  };
  /* commit の中で呼ぶ */
  function markApply(h, unit, st) {
    const k = K(h.id, unit || ''), cur = markOf(k), kind = st.kind || cur;
    if (kind === cur && !(cur === 'warn' && st.n != null)) return;
    if (cur === 'skip' && kind !== cur && !isAdmin()) return;
    if (cur === 'dnc' && kind !== cur && !(typeof isMgr === 'function' ? isMgr() : isAdmin())) return;
    if (kind === 'skip' && !canSkip()) return;
    // 拒否の申し出（2026-12-15）：すぐ拒否にできない人が「拒否」をえらんだときは、印を変えずに区域係に知らせる（注意の印などはそのまま）
    if (kind === 'dnc' && cur !== 'dnc' && typeof dncAskOn === 'function' && dncAskOn()) { if (typeof dncAskPush === 'function') dncAskPush(h.id, unit || ''); return; }
    // 拒否→訪問しない・訪問しない→拒否は、印を書きかえるだけ（拒否のメモを場所だけの印に残さない）
    if (kind !== 'dnc' && kind !== 'skip' && D().dnc[k] !== undefined) { if (typeof dncDrop === 'function') dncDrop(k, h); else delete D().dnc[k]; }
    if (kind !== 'warn' && canDelK(k)) delete C()[k]; // 外せない注意は残す（拒否にしたときも。地図は拒が先に出る）
    if (kind === 'dnc') {
      if (!D().dnc[k] || cur === 'skip') D().dnc[k] = isAdmin() ? { s: 'adm', at: now(), lat: r6(h.lat), lng: r6(h.lng) } : true;
      delete D().follows[k]; delete D().released[k];
    }
    if (kind === 'skip') { // 訪問しない：理由は持たない（q と場所だけ）
      D().dnc[k] = { q: 1, s: 'adm', at: now(), lat: r6(h.lat), lng: r6(h.lng) };
      delete D().follows[k]; delete D().released[k];
    }
    if (kind === 'warn') {
      const n = String(st.n != null ? st.n : ((C()[k] && C()[k].n) || '')).replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
      const old = C()[k] && typeof C()[k] === 'object' ? C()[k] : null;
      const o = Object.assign({}, old || (isAdmin() ? { s: 'adm' } : { s: 'pub', mine: 1 }), { at: now() }); // mine：自分で付けた注意（外せる。サーバーも書いた本人に mine を配る）
      if (n) o.n = n; else delete o.n;
      C()[k] = o;
    }
  }
  const markMsg = (st, k) => (st.kind === 'warn' ? '注意（！）の印を保存しました' : st.kind === 'dnc' ? (typeof dncAskOn === 'function' && dncAskOn() ? (k && typeof dncAskMine === 'function' && dncAskMine(k) ? '拒否の申し出は、もう区域係に届いています' : '拒否の申し出を区域係に知らせました') : '拒否の印にしました') : st.kind === 'skip' ? '訪問しない印にしました' : '印を外しました');
  window.chuiMark = { html: markHtml, keep: markKeep, bind: markBind, changed: markChanged, apply: markApply, msg: markMsg };

  /* ---------- 記録の画面の注意を押したとき：直す・外す（2026-12-22） ----------
     だれでも直せる・外せる（家の編集の「この家の印」と同じ）。外すときは確かめてから（お知らせの「取り消す」でももどせる） */
  function placeShort(k, v) {
    if (isPinK(k)) return v.room ? roomLab(v.room) : '場所だけの注意';
    const [hid, unit] = parseKey(k), h = houseById(hid);
    if (!h) return '';
    if (h.type === 'apt') return unit ? roomLab(String(uName(h, unit))) : '建物ぜんたい';
    return h.label || 'この家';
  }
  function openEdit(k, back) {
    const v = C()[k];
    if (!canEditK(k)) { toast('この注意を直せるのは、区域係です'); return; }
    const ret = () => { if (typeof back === 'function') back(); else closeSheet(); };
    // 「取り消す」を押したとき：もとにもどしたあと（同じ流れの中で）、もとの画面をもう一度開く（監査 3）
    const reopen = () => { if (typeof back === 'function') setTimeout(back, 0); };
    if (!v || typeof v !== 'object') { toast('この注意は、もうありません'); ret(); return; }
    const hid = isPinK(k) ? v.h : parseKey(k)[0], h = hid ? houseById(hid) : null;
    const t = h && h.terrId ? terrById(h.terrId) : v.t ? terrById(v.t) : null;
    const where = placeShort(k, v);
    setSheet(headHtml(t, '注意を直す', `${h && h.type === 'apt' && h.label ? `<span data-notr>${esc(h.label)}</span>　` : ''}${where === '建物ぜんたい' || where === '場所だけの注意' ? where : labHtml(where)}`) + `
      <label class="field"><span>注意の内容</span><textarea id="ceN" maxlength="80" placeholder="${NOTE_HINT}" style="width:100%;min-height:80px;font-size:17px;border:2px solid var(--line);border-radius:12px;padding:8px 10px;font-family:inherit">${esc(v.n || '')}</textarea>
        <small class="hint">${NOTE_RULE}</small></label>
      <button type="button" class="btn primary block" id="ceSave">保存する</button>
      ${canDelK(k) ? '<button type="button" class="btn block danger" id="ceDel">注意を外す</button>' : '<p class="hint">注意を外せるのは、区域係と、この注意を書いた人です。いらなくなったときは、文を直すか、区域係に知らせてください。</p>'}
      <button type="button" class="btn block" id="ceBack">もどる</button>`);
    $('#ceBack').onclick = ret;
    $('#ceSave').onclick = () => {
      const n = $('#ceN').value.replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
      if (n === (v.n || '')) { toast('変更はありません'); ret(); return; } // 変えていない
      (typeof commitIn === 'function' ? commitIn.bind(null, []) : commit)('注意を保存しました', () => { const cur = C()[k]; if (!cur) return; const o = Object.assign({}, cur, { at: now() }); if (n) o.n = n; else delete o.n; C()[k] = o; }, reopen);
      ret();
    };
    if ($('#ceDel')) $('#ceDel').onclick = async () => {
      if (!await ask('この注意を外しますか？', { title: '注意を外しますか？', body: `${where}の注意「${v.n || '注意してください'}」を外します。地図の！の印も、ほかに注意がなければ消えます。まちがえたときは、お知らせの「取り消す」でもどせます。`, ok: '外す' })) return;
      (typeof commitIn === 'function' ? commitIn.bind(null, []) : commit)('注意を外しました', () => { delete C()[k]; }, reopen);
      ret();
    };
  }
  window.openChuiEdit = openEdit;
  /* 直せる・外せるか（サーバー auto の決まりと同じ・2026-12-23）
     直す：区域係はなんでも。ほかの人は家につながった注意（「家id|部屋」）だけ（場所だけの注意 pin: は区域係だけ）
     外す：区域係と、その注意を書いた本人（サーバーが本人にだけ mine:1 を付けて配る）。練習モードはだれでも */
  function canEditK(k) { return isAdmin() || !isPinK(k); }
  function canDelK(k) { const v = C()[k]; return isAdmin() || (typeof LIVE !== 'undefined' && !LIVE) || !!(v && v.mine); }
  window.chuiCanEdit = canEditK;
  document.addEventListener('click', e => {
    const b = e.target && e.target.closest && e.target.closest('#sheet [data-chedit]');
    if (!b) return;
    e.preventDefault();
    openEdit(b.dataset.chedit, editBack);
  });

  /* ---------- 地図：場所だけの注意（家とつながっていない） ---------- */
  let layer = null;
  function renderPins() {
    if (typeof map === 'undefined' || !map) return;
    if (!layer) layer = L.layerGroup().addTo(map);
    layer.clearLayers();
    if (map.getZoom() < 16) return;
    if (typeof mode !== 'undefined' && (mode === 'draw' || mode === 'sen' || mode === 'tok')) return;
    const b = map.getBounds().pad(0.2), m = C();
    for (const k in m) {
      const v = m[k];
      if (!isPinK(k) || !v || v.lat == null || !isFinite(v.lat) || !b.contains([v.lat, v.lng])) continue;
      if (v.h && houseById(v.h)) continue; // 建物につながった部屋の注意は、建物の印の！で出す
      L.marker([v.lat, v.lng], {
        icon: L.divIcon({ className: '', html: '<div class="pin st-cau chpin">！</div>', iconSize: [30, 30], iconAnchor: [15, 15] }),
        title: '注意', zIndexOffset: 400, keyboard: false
      }).on('click', e => { if (typeof moveTap === 'function' && moveTap(e)) return; pinTap(k); }).addTo(layer);
    }
  }
  function pinTap(k) {
    if (isAdmin()) { openDetail(k); return; }
    const v = C()[k] || {}, t = v.t ? terrById(v.t) : null;
    setSheet(headHtml(t, '注意', '') + `<div class="notice chui"><b><span class="ci">！</span>このあたりの家の注意</b><ul><li data-notr>${esc(v.room ? roomLab(v.room) + '：' : '')}${esc(v.n || '注意してください')}</li></ul></div>
      <button type="button" class="btn primary block" data-close>わかりました</button>`);
  }
  window.renderChuiPins = renderPins;

  /* =========================================================
     係の画面 ＞ 区域 ＞ 家の印 の「！注意」
     ========================================================= */
  const ui = { open: new Set(), q: '' };
  function entryOf(k) {
    const v = C()[k];
    if (!v || typeof v !== 'object') return null;
    if (isPinK(k)) {
      const hb = v.h ? houseById(v.h) : null;
      return { k, v, h: hb, unit: '', tid: v.t || (hb && hb.terrId) || (v.lat != null && typeof terrOf === 'function' ? terrOf(v.lat, v.lng) : null), lat: v.lat, lng: v.lng };
    }
    const [hid, unit] = parseKey(k), h = houseById(hid);
    if (!h) return null;
    return { k, v, h, unit, tid: h.terrId || null, lat: h.lat, lng: h.lng };
  }
  function placeOf(e) {
    if (e.h) {
      if (e.h.type === 'apt') return `${e.h.label || '集合住宅'} ${e.v.room ? roomLab(e.v.room) : e.unit ? unitTitle(e.h, e.unit) : '（建物）'}`;
      return e.h.label || '一戸建て';
    }
    return (e.v.a || '場所だけの注意') + (e.v.room ? ' ' + roomLab(e.v.room) : '');
  }
  const SRC = { kml: 'マイマップ', adm: '係', pub: '奉仕者' };
  function groups() {
    const g = new Map(), q = ui.q.trim().normalize('NFKC').toLowerCase();
    for (const k in C()) {
      const e = entryOf(k); if (!e) continue;
      if (q && !((e.v.n || '') + ' ' + placeOf(e)).normalize('NFKC').toLowerCase().includes(q)) {
        const t = e.tid ? terrById(e.tid) : null;
        if (!(t && String(t.no).toLowerCase() === q)) continue;
      }
      const key = e.tid || 'x';
      (g.get(key) || g.set(key, []).get(key)).push(e);
    }
    return [...g.entries()].map(([key, es]) => {
      const t = key !== 'x' ? terrById(key) : null;
      return { key, t, no: t ? t.no : '', es: es.sort((a, b) => placeOf(a).localeCompare(placeOf(b), 'ja', { numeric: true })) };
    }).sort((a, b) => (a.no ? 0 : 1) - (b.no ? 0 : 1) || cmpNo(a.no, b.no));
  }
  const rowHtml = e => `<button type="button" class="dncrow chrow" data-ck="${esc(e.k)}"><i class="pin st-cau${isPinK(e.k) && !e.h ? ' chpin' : ''}">！</i>
      <span class="tx"><b data-notr>${esc(placeOf(e))}</b><span class="note" data-notr>${esc(e.v.n || '（注意の文なし）')}</span><small>${esc(SRC[e.v.s] || '')}${e.v.at ? '・' + fmtDay(e.v.at) : ''}</small></span><span class="chev" aria-hidden="true">›</span></button>`;
  function renderAdminList(box) {
    const gs = groups(), total = Object.keys(C()).length;
    box.insertAdjacentHTML('beforeend', `
      <h2 class="sec">注意（！）の家</h2>
      <p class="hint">拒否ではない注意（犬・時間帯・夜勤など）です。家を訪ねる人の記録の画面に出ます。<br>家の画面の「この家を編集」の「この家の印」でも、だれでも付けられます。</p>
      ${total ? `<input type="search" class="dnc-q" id="chQ" placeholder="注意の文・建物・区域番号でさがす" value="${esc(ui.q)}">` : ''}
      <div id="chGroups">${!total ? '<p class="dnc-none">注意の家はまだありません。</p>' : !gs.length ? '<p class="dnc-none">見つかりませんでした</p>'
        : gs.map(g => `<details class="dncg" data-cg="${esc(g.key)}"${ui.q || gs.length === 1 || ui.open.has(g.key) ? ' open' : ''}><summary>${g.no ? `<span class="stamp sm${noCls(g.no)}">${esc(g.no)}</span>` : '<span class="stamp sm">？</span>'}
            <span class="nm" data-notr>${g.t ? esc(g.t.name) : '区域が分からない注意'}</span><span class="cnt">${g.es.length}件</span></summary>${g.es.map(rowHtml).join('')}</details>`).join('')}</div>`);
    const qi = $('#chQ');
    if (qi) { let tm = null; qi.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { ui.q = qi.value; rerender(); setTimeout(() => { const i = $('#chQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 0); }, 250); }; }
    $$('[data-cg]', box).forEach(d => d.addEventListener('toggle', () => { if (d.open) ui.open.add(d.dataset.cg); else ui.open.delete(d.dataset.cg); }));
    $$('[data-ck]', box).forEach(b => b.onclick = () => openDetail(b.dataset.ck));
  }
  const rerender = () => { if (window.renderDncAdmin) window.renderDncAdmin(); };
  window.renderChuiAdmin = renderAdminList;
  window.chuiCount = () => Object.keys(C()).length;

  function openDetail(k) {
    const e = entryOf(k);
    if (!e) { toast('この注意は、もうありません'); rerender(); return; }
    const t = e.tid ? terrById(e.tid) : null;
    setSheet(headHtml(t, '注意（！）', t ? esc(t.name) : '') + `
      <div class="dnchead"><i class="pin st-cau">！</i><div><b data-notr>${esc(placeOf(e))}</b><small>${esc(SRC[e.v.s] || '')}${e.v.at ? '・' + fmtDay(e.v.at) : ''}</small></div></div>
      <label class="field"><span>注意の内容</span><textarea id="cdN" maxlength="80" placeholder="${NOTE_HINT}" style="width:100%;min-height:80px;font-size:17px;border:2px solid var(--line);border-radius:12px;padding:8px 10px;font-family:inherit">${esc(e.v.n || '')}</textarea>
        <small class="hint">${NOTE_RULE}</small></label>
      <button type="button" class="btn primary block" id="cdSave">保存する</button>
      ${e.lat != null ? '<button type="button" class="btn block" id="cdMap">地図で見る</button>' : ''}
      <button type="button" class="btn block" id="cdDnc"><i class="pin st-dnc" style="width:24px;height:24px;font-size:12px;display:inline-grid;vertical-align:-6px;margin-right:6px">拒</i>拒否に変える</button>
      <button type="button" class="btn block danger" id="cdDel">注意を外す</button>
      <button type="button" class="btn block" data-close>閉じる</button>`);
    const on = (id, f) => { const el = document.getElementById(id); if (el) el.onclick = f; };
    on('cdSave', () => {
      const n = $('#cdN').value.replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
      closeSheet();
      (typeof commitIn === 'function' ? commitIn.bind(null, []) : commit)('注意を保存しました', () => { const cur = C()[k]; if (!cur) return; const o = Object.assign({}, cur, { at: now() }); if (n) o.n = n; else delete o.n; C()[k] = o; });
      rerender();
    });
    on('cdMap', () => {
      closeSheet(); showView('map');
      setTimeout(() => { map.setView([e.lat, e.lng], 19); }, 120);
    });
    on('cdDnc', async () => {
      if (!await ask('この注意を、拒否に変えますか？', { title: '拒否に変えますか？', body: '訪問しない家として地図に「拒」が出ます。注意の文は消えます。', ok: '拒否に変える' })) return;
      closeSheet();
      (typeof commitIn === 'function' ? commitIn.bind(null, []) : commit)('拒否に変えました', () => {
        const v = C()[k]; if (!v) return;
        delete C()[k];
        if (isPinK(k)) {
          const o = { s: v.s === 'kml' ? 'kml' : 'adm', at: now(), p: 1 };
          ['lat', 'lng', 't', 'room', 'h', 'a'].forEach(f => { if (v[f] != null && v[f] !== '') o[f] = v[f]; });
          D().dnc['pin:' + uid()] = o;
        } else {
          const h = e.h;
          D().dnc[k] = { s: 'adm', at: now(), lat: r6(h.lat), lng: r6(h.lng) };
          delete D().follows[k]; delete D().released[k];
        }
      });
      rerender();
    });
    on('cdDel', async () => {
      if (!await ask('この注意を外しますか？', { title: '注意を外しますか？', body: '地図の！の印も消えます。まちがえたときは、お知らせの「取り消す」でもどせます。', ok: '外す' })) return;
      closeSheet();
      (typeof commitIn === 'function' ? commitIn.bind(null, []) : commit)('注意を外しました', () => { delete C()[k]; });
      rerender();
    });
  }
  window.openChuiDetail = openDetail;

  /* 地図の「印の見かた」に！を足す */
  const lg = document.querySelector('#legend .legendgrid');
  if (lg && !lg.querySelector('.st-cau')) {
    const sp = document.createElement('span');
    sp.innerHTML = '<i class="pin st-cau">！</i>注意（犬・時間帯など。訪問はできる）';
    const ref = [...lg.children].find(x => x.querySelector('.st-dnc'));
    if (ref) ref.after(sp); else lg.appendChild(sp);
  }
  if (typeof currentView !== 'undefined' && currentView === 'map' && typeof map !== 'undefined' && map) renderPins();
})();
