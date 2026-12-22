// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/morau-3dan-test.mjs [ポート]
// 2026.13.187：「区域をもらう」のおすすめ順を3段に（急ぎ→今月中→そのほか）。今月中は係の画面の「今月中に出したい区域」と同じ区域（R A さん・2026-12-04）。
// 今日の対応の申し込みに貸し出す区域の候補も、同じ順に並べ、「急ぎ・」「今月中・」を書き添える。
// 2026.13.232：区域をもらうは1区域＝1枚のカード。「区域係のおすすめ」の札も出さない（おすすめ順でいちばん上に並ぶので足りる・R A さん 2026-12-22 午後）。並ぶ順番は同じ。
// 2026.13.229：受け取る人の札は「区域係のおすすめ」1つ（急ぎ・今月中は係の中の言葉・R A さん 2026-12-22）。並ぶ順番は同じ。係の画面の候補の「急ぎ・」「今月中・」はそのまま。
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const cfg = lang => `window.KUIKI_CONFIG={apiUrl:'',lang:'${lang}',homeView:[26.18,127.68],homeZoom:16,ageData:true};`;
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0;
const ok = (c, name, got) => { if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

/* 場面：試作のデータの区域は貸出中止にし、前回回り終えた日を作り分けた区域を足す
   A：期限まで30日（急ぎ）／B1：期限まで90日・若い世代が少ない（今月中）／B2：期限まで100日・若い世代が多い（今月中）
   C：期限まで200日・若い世代がいちばん多い（そのほか）／N：回り終えた記録なし／S：特別区域（記録なし）
   F：完了日が今日より後だけ（入力ミス）／P：期限まで90日だが留守宅カード中 */
async function page(w, simple, lang = 'ja', role = 'pub') {
  const ctx = await b.newContext({ viewport: { width: w, height: w > 800 ? 1180 : 844 } });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: cfg(lang) }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof openRequestSheet === 'function' && typeof Store !== 'undefined' && Store.data && window.KM && KM.monthNeed);
  await pg.evaluate(({ simple, role }) => {
    const s = document.getElementById('splash'); if (s) s.remove();
    UI.mode = simple ? 'simple' : 'detail'; UI.hello = 'off'; applyUi();
    const hl = document.getElementById('hello'); if (hl) hl.remove();
    const nw = document.getElementById('news'); if (nw) nw.hidden = true;
    const d = D(), u = me();
    d.users.forEach(x => { if (x !== u && x.role === 'admin') x.role = 'pub'; });
    u.role = role; u.group = 'グループA'; u.overseer = true;
    Object.assign(d.settings, { lendDays: 120, autoFree: 1, freeAfterDays: 0, holdMaxPersonal: 5, holdMaxGroup: 5, selfTakeMax: 5, wxOn: 1 });
    const base = d.territories.find(t => !t.dummy && !isSpecial(t) && okPoly(t.polygon));
    d.territories.forEach(t => { if (!t.dummy) t.lend = 'stop'; });
    const day = n => new Date(Date.now() - n * 86400000).toISOString();
    const mk = (id, extra) => {
      const c = JSON.parse(JSON.stringify(base));
      ['holder', 'lead', 'lentAt', 'group', 'completedAt', 'returnedAt', 'paperDone', 'awayPoolAt', 'special', 'paperLentAt', 'youngFix'].forEach(k => delete c[k]);
      Object.assign(c, { id, no: id, name: '試験' + id, lend: 'open' }, extra);
      d.territories.push(c);
    };
    mk('A', { completedAt: day(365 - 30), youngFix: 50 });
    mk('B1', { completedAt: day(365 - 90), youngFix: 5 });
    mk('B2', { completedAt: day(365 - 100), youngFix: 80 });
    mk('C', { completedAt: day(365 - 200), youngFix: 95 });
    mk('N', { youngFix: 50 });
    mk('S', { special: { kinds: ['コンビニ'] }, youngFix: 50 });
    mk('F', { completedAt: day(-10), youngFix: 50 });
    mk('P', { completedAt: day(365 - 90), awayPoolAt: day(3), lend: '', youngFix: 50 });
    Store.save();
    KM.memoClear();
    renderAll();
  }, { simple: !!simple, role });
  return { pg, ctx, errs };
}
// 区域をもらうの一覧の行（区域の id と、行の文字）
const rows = pg => pg.evaluate(() => [...document.querySelectorAll('#sheet article.pick')].map(a => {
  const x = a.querySelector('[data-peek],[data-take],[data-ask]');
  return { id: x ? (x.dataset.peek || x.dataset.take || x.dataset.ask) : '', txt: a.textContent.replace(/\s+/g, ' ') };
}));
async function openReq(pg, g) {
  await pg.evaluate(g => { closeSheet(); openRequestSheet(g); }, g);
  await pg.waitForTimeout(200);
  if (await pg.$('#reqMore')) { await pg.click('#reqMore'); await pg.waitForTimeout(200); }
  return rows(pg);
}
const ids = rs => rs.map(r => r.id);
const over = pg => pg.evaluate(() => Math.max(0, ...[...document.querySelectorAll('#sheet *')].map(e => { const r = e.getBoundingClientRect(); return r.width ? Math.round(r.right - innerWidth) : 0; })));

for (const [w, simple] of [[390, false], [1280, false], [390, true], [1280, true]]) {
  const tag = `${w}px・${simple ? 'かんたん' : 'くわしい'}`;
  const { pg, ctx, errs } = await page(w, simple);
  const rs = await openReq(pg, false), o = ids(rs);
  ok(o[0] === 'A' && o[1] === 'B2' && o[2] === 'B1', `${tag}：おすすめ順は 急ぎA → 今月中B2 → 今月中B1`, o);
  ok(['N', 'S', 'F', 'C'].every(k => o.indexOf(k) > o.indexOf('B1')), `${tag}：記録なし・特別区域・入力ミスの日付・期限に余裕のある区域は、今月中より下`, o);
  const tagOf = id => { const r = rs.find(x => x.id === id); return r ? r.txt : ''; };
  // 札は出さない（2026.13.232）。急ぎ・今月中・そろそろ（期限の札）も出さない。期限の残り日数は「くわしく」の中にだけ
  ok(['A', 'B1', 'B2', 'C', 'N', 'S', 'F', 'P'].every(k => !/区域係のおすすめ|今月中|急ぎ|そろそろ|余裕あり|要注意/.test(tagOf(k))), `${tag}：どの区域にも区域係のおすすめ・期限の札を出さない`, ['A', 'B1', 'B2'].map(tagOf));
  const cards = await pg.evaluate(() => [...document.querySelectorAll('#sheet article.pick')].map(a => {
    const m = a.querySelector('details.kp-more'), out = [...a.children].filter(e => e !== a.querySelector('.rqf')).map(e => e.textContent).join(' ');
    return { rqc: a.classList.contains('rqc'), stamp: !!a.querySelector('.rqh .stamp'), n: !!a.querySelector('.rqh .rqn'), btns: !!a.querySelector('.rqf .pickbtns [data-take],.rqf .pickbtns [data-ask]'), more: !!m, leftOut: /期限まであと|期限を/.test(out), list: !!a.closest('.rqlist') }; }));
  ok(cards.length >= 8 && cards.every(c => c.rqc && c.stamp && c.n && c.btns && c.more && c.list), `${tag}：どの区域も1区域＝1枚のカード（番号の枠・軒数・区切りの下にボタン・くわしく）`, cards);
  ok(cards.every(c => !c.leftOut), `${tag}：期限の残り日数はカードの表に出さない（くわしくの中だけ）`, cards);
  const leftIn = await pg.evaluate(() => { const a = [...document.querySelectorAll('#sheet article.pick')].find(x => x.querySelector('[data-peek="A"]')); const m = a && a.querySelector('details.kp-more'); // 2026.13.234：いちばん上の「選ぶときのめやす」の表に「期限　あと○日」
    const pk = m && m.querySelector('.kmpick'); return !!pk && /期限\s*あと\d+日/.test(pk.textContent) && /前回の返却/.test(pk.textContent) && (/会いやすい/.test(pk.textContent) || /まだ記録が少なく/.test(m.textContent) || /会える見込み（高い順）/.test(m.textContent)); });
  ok(leftIn, `${tag}：A の「くわしく」のいちばん上（選ぶときのめやす）に期限までの日数・前回の返却。会いやすい時間は、めやすか下の見込み（データがなければ「まだ記録が少なく」）`, leftIn);
  // 並べ方：「返却から長い順」はない・「EV付集合住宅」（2026.13.229）
  const chips = await pg.evaluate(() => [...document.querySelectorAll('#sheet [data-rsort]')].map(b => b.dataset.rsort + ':' + b.childNodes[0].textContent.trim()));
  ok(!chips.some(c => c.startsWith('long:')) && chips.includes('ev:EV付集合住宅') && chips.length === 5, `${tag}：並べ方は5つ（返却から長い順なし・EV付集合住宅）`, chips);
  // 係の画面の「今月中に出したい区域」と、今月中の札の区域が同じ
  // （期限まで60日以内の区域も係の一覧には入るが、区域をもらうでは「急ぎ」の札になる。急ぎと今月中の両方に当たる区域は急ぎ）
  const need = await pg.evaluate(() => { const f = new Set(freeTerrs().map(t => t.id)); return KM.monthStats().need.map(d => d.t.id).filter(id => f.has(id)).sort(); });
  ok(need.join() === 'A,B1,B2' && JSON.stringify(o.slice(0, 3).sort()) === JSON.stringify(need), `${tag}：係の画面の今月中に出したい区域が、おすすめ順のいちばん上に並ぶ`, { need, top: o.slice(0, 3) });
  // 以前の「今月中に出したい区域」の式（2026.13.186）と同じ区域・同じ順か
  const same = await pg.evaluate(() => {
    const n = new Date(), endM = ymd(new Date(n.getFullYear(), n.getMonth() + 1, 0));
    const old = KM.eligible().map(KM.dueInfo).filter(d => !isLent(d.t) && !d.t.awayPoolAt && d.last && d.startBy <= endM).sort((a, b) => a.left - b.left).map(d => d.t.id);
    return { old, now: KM.monthStats().need.map(d => d.t.id) };
  });
  ok(JSON.stringify(same.old) === JSON.stringify(same.now), `${tag}：係の画面の今月中に出したい区域は、以前の式と同じ区域・同じ順`, same);
  // 雨の日：C を集合住宅の特別区域…にはせず、aptCardRank を差しかえて C だけ集合住宅のカードにする。段は保つ
  const rain = await pg.evaluate(() => {
    const _apt = window.aptCardRank; window.__aptBak = _apt;
    window.aptCardRank = t => (t && t.id === 'C' ? 0 : _apt(t));
    WX = { r: 1, at: new Date().toISOString() };
    return isRainy();
  });
  const rrRows = await openReq(pg, false), rr = ids(rrRows);
  // 雨の日は 集合住宅 → 急ぎ → 今月中 → そのほか（2026.13.220・R A さんの声：雨の日は急ぎより集合住宅を上に。前は急ぎがいちばん上）
  ok(rain && rr[0] === 'C' && rr[1] === 'A' && rr[2] === 'B2' && rr[3] === 'B1', `${tag}：雨の日は 集合住宅（C）→急ぎ→今月中`, { rain, rr });
  const rn = await pg.evaluate(() => document.getElementById('sheet').textContent);
  ok(/雨のため、集合住宅/.test(rn), `${tag}：雨の案内が出る（集合住宅が実際に上にある）`, rn.match(/雨.{0,30}/));
  ok(!/期限が近い区域は、雨の日も/.test(rn), `${tag}：雨の案内に「期限が近い区域はいちばん上」が出ない`, rn.match(/期限が近い.{0,20}/));
  const rowA = rrRows.find(r => r.id === 'A');
  ok(!!rowA && !/区域係のおすすめ/.test(rowA.txt), `${tag}：雨の日も A の行に札は付かない`, rowA);
  // 急ぎの区域も集合住宅なら、集合住宅どうしの中では急ぎが先
  await pg.evaluate(() => { const _apt = window.__aptBak; window.aptCardRank = t => (t && (t.id === 'C' || t.id === 'A') ? 0 : _apt(t)); });
  const rr2 = ids(await openReq(pg, false));
  ok(rr2[0] === 'A' && rr2[1] === 'C', `${tag}：雨の日、急ぎも集合住宅なら 急ぎ→集合住宅`, rr2);
  await pg.evaluate(() => { window.aptCardRank = window.__aptBak; WX = null; });
  // グループ奉仕（中心あり）でも段の順
  await pg.evaluate(() => { const c = labelPoint(terrById('C').polygon); D().settings.groupPts = { 'グループA': [[c[0], c[1]]] }; KM.memoClear(); });
  const gr = ids(await openReq(pg, true));
  ok(gr[0] === 'A' && ['B1', 'B2'].includes(gr[1]) && ['B1', 'B2'].includes(gr[2]), `${tag}：グループ奉仕でも 急ぎ→今月中`, gr);
  const ov = await over(pg);
  ok(ov <= 1, `${tag}：横のはみ出しなし`, ov);
  // 並べ方の説明（くわしい表示のチップの中）
  if (!simple) {
    const tip = await pg.evaluate(() => { const e = document.querySelector('#sheet [data-rsort="reco"] .ctip'); return e ? e.textContent : ''; });
    ok(/区域係のおすすめ/.test(tip) && !/急ぎ|今月中/.test(tip), `${tag}：おすすめ順の説明は区域係のおすすめ（急ぎ・今月中の言葉なし）`, tip);
  }
  // 入力ミスの日付だけの区域は今月中にしない
  const f = await pg.evaluate(() => KM.monthNeed(KM.dueInfo(terrById('F'))));
  ok(f === false, `${tag}：完了日が今日より後だけの区域は今月中にしない`, f);
  ok(!errs.length, `${tag}：エラーなし`, errs);
  await ctx.close();
}

// 今日の対応：申し込みに貸し出す区域の候補
{
  const { pg, ctx, errs } = await page(390, false, 'ja', 'admin');
  const r = await pg.evaluate(() => {
    const d = D(), other = d.users.find(x => x !== me());
    d.requests.push({ id: 'rq1', by: other.id, status: 'pending', at: new Date().toISOString() });
    d.requests.push({ id: 'rq2', by: other.id, status: 'pending', at: new Date(Date.now() + 1000).toISOString(), terrId: 'C' });
    showView('admin'); renderAdmin(); paintToday();
    const sel = id => { const s = document.querySelector(`[data-treq="${id}"]`); return s ? { v: s.value, opts: [...s.options].map(o => [o.value, o.textContent]) } : null; };
    return { a: sel('rq1'), b: sel('rq2') };
  });
  const o = r.a ? r.a.opts : [];
  ok(r.a && r.a.v === 'A' && o[0][0] === 'A', '今日の対応：どこでもよい申し込みのはじめの候補は急ぎの A', r.a && r.a.v);
  ok(o.length > 2 && o[1][0] === 'B2' && o[2][0] === 'B1', '今日の対応：候補の順は 急ぎ→今月中（区域をもらうと同じ）', o.slice(0, 4));
  ok(/急ぎ・/.test(o[0][1]) && /今月中・/.test(o[1][1]) && /今月中・/.test(o[2][1]) && !o.slice(3).some(x => /急ぎ・|今月中・/.test(x[1])), '今日の対応：候補の文に「急ぎ・」「今月中・」', o.slice(0, 5).map(x => x[1]));
  ok(r.b && r.b.v === 'C', '今日の対応：希望の区域が空いていれば、それがはじめの候補（今まで通り）', r.b && r.b.v);
  // 係の画面の数字（今月中に出したい区域）は今まで通り出る
  const td = await pg.evaluate(() => document.getElementById('adToday') ? document.getElementById('adToday').textContent : '');
  ok(/今月中に出したい区域/.test(td) && /B1/.test(td) && /B2/.test(td), '今日の対応：今月中に出したい区域の行に B1・B2', td.slice(0, 200));
  // 2026.13.229：急ぎの A も今月中の1行にまとめ、期限の近い順に残りの日数。「期限まで60日以内」の行はない
  ok(/今月中に出したい区域　3区域/.test(td) && /区域A（あと30日）、区域B1（あと90日）、区域B2（あと100日）/.test(td) && !/日以内の区域/.test(td), '今日の対応：今月中の1行に急ぎもまとめ、期限の近い順にあと○日・60日以内の行なし', td.slice(0, 300));
  // 返却の目安が短い（10日）と、急ぎの A（あと30日）は monthNeed に入らないことがあるが、今月中の行には必ず出す（監査 M-2）
  const td30 = await pg.evaluate(async () => { D().settings.lendDays = 10; Store.save(); KM.memoClear(); renderAdmin(); paintToday(); await new Promise(r => setTimeout(r, 300)); const e = document.getElementById('adToday'); const t = e ? e.textContent : ''; D().settings.lendDays = 120; Store.save(); KM.memoClear(); return t; });
  ok(/区域A（あと30日）/.test(td30), '今日の対応：返却の目安が短くても、急ぎの区域は今月中の行に出る', td30.slice(0, 300));
  ok(!errs.length, '今日の対応：エラーなし', errs);
  await ctx.close();
}

// スペイン語：今日の対応の選ぶ欄（急ぎ・今月中の行も訳される・監査 M-1）
{
  const { pg, ctx, errs } = await page(390, false, 'es', 'admin');
  const o = await pg.evaluate(async () => {
    const d = D(), other = d.users.find(x => x !== me());
    d.requests.push({ id: 'rq1', by: other.id, status: 'pending', at: new Date().toISOString() });
    showView('admin'); renderAdmin(); paintToday();
    await new Promise(r => setTimeout(r, 500));
    const s = document.querySelector('[data-treq="rq1"]');
    return s ? [...s.options].slice(0, 5).map(x => x.textContent) : [];
  });
  ok(o.length >= 3 && o.every(t => !/[ぁ-んァ-ヶ一-龠]/.test(t)) && /Urgente/.test(o[0]) && /Este mes/.test(o[1]), 'スペイン語：今日の対応の選ぶ欄（急ぎ・今月中の行）が訳される', o);
  ok(!errs.length, 'スペイン語：今日の対応 エラーなし', errs);
  await ctx.close();
}

// スペイン語
for (const simple of [false, true]) {
  const { pg, ctx, errs } = await page(390, simple, 'es');
  await openReq(pg, false);
  await pg.waitForTimeout(400);
  const t = await pg.evaluate(() => document.getElementById('sheet').textContent);
  const cards = await pg.evaluate(() => [...document.querySelectorAll('#sheet .rqlist')].map(e => { const c = e.cloneNode(true); c.querySelectorAll('.rqnm[data-notr]').forEach(x => x.remove()); return c.textContent; }).join(' ')); // 区域の名前（データ）は訳さない
  ok(!!cards && !/[ぁ-んァ-ヶ一-龠]/.test(cards), `スペイン語・${simple ? 'かんたん' : 'くわしい'}：区域のカードの文字が訳される`, (cards.match(/.{0,20}[ぁ-んァ-ヶ一-龠].{0,20}/) || [cards.slice(0, 200)])[0]);
  if (!simple) {
    const tip = await pg.evaluate(() => { const e = document.querySelector('#sheet [data-rsort="reco"] .ctip'); return e ? e.textContent : ''; });
    ok(!/[ぁ-んァ-ヶ]/.test(tip), 'スペイン語・くわしい：おすすめ順の説明が訳される', tip);
  }
  ok(!errs.length, `スペイン語・${simple ? 'かんたん' : 'くわしい'}：エラーなし`, errs);
  await ctx.close();
}

await b.close();
console.log(ng ? `NG ${ng}件` : 'すべて OK');
process.exit(ng ? 1 : 0);
