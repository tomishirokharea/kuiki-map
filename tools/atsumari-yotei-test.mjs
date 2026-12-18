// 使い方：サイトを http://localhost:8765 で開いた状態で
//   node tools/atsumari-yotei-test.mjs [ポート]            … 試験（変更前の控え tools/atsumari-yotei-before.json とくらべる）
//   node tools/atsumari-yotei-test.mjs [ポート] --record   … 変更前の控えを作る（作り直しの前の main で1回だけ）
// 2026-12-18（R A さんの依頼）：「集まりの予定を入れる」画面の見た目を作り直す。保存・直す・消す・くり返し・地図でえらぶの
// 動きと、保存されるデータの形は変えない。
//  AY-1   同じ入力で保存されるデータが、変更前とまったく同じ（区域係・監督・司会者／新規・くり返し・直す・消す・地図・URL・まちがい）
//  AY-2   どのグループの予定か：えらべる値が変更前と同じ（区域係＝全体＋全グループ／監督＝自分のグループ＋全体（入れた本人か新規だけ）／司会者＝なし）
//  AY-3   司会者の欄は「全体」のときだけ出る
//  AY-4   くり返しの件数の文が、変更前と同じ
//  AY-5   iPhone（390・320）・PC・文字の大きさ3段階で、横にはみ出さない・入力欄どうしが重ならない
//  AY-6   日にち・時刻は曜日つきで見える（12月19日（土））・おわりを「×」で消せる
//  AY-7   下の「もどる」「保存する」は、いちばん下までスクロールしなくても見える
//  AY-8   グループが多い会衆（10より多い）では、プルダウンで選ぶ（値は同じ）
//  AY-9   ほかの画面（下から出る画面）に、この画面の見た目が残らない
//  AY-10  画面のエラーがない
//  AY-12  グループのえらぶ板は、矢印キーでえらびが動き、Tab で止まるのはえらんでいる1つだけ
//  AY-13  上下の固定部分は、画面の高さの4割まで（文字を大きくしても・横向きでも、入力する場所が残る）。開き直してもスクロールを聞く処理は1つ
//  AY-11  直すときも、地図でえらんだ場所を「外す」で外せる（前は外れなかった・2026.13.219 で直した）／えらび直すと新しい場所になる
import { chromium } from 'playwright';
import fs from 'node:fs';
const port = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '8765';
const RECORD = process.argv.includes('--record');
const BEFORE = new URL('./atsumari-yotei-before.json', import.meta.url);
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16};";
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0, all = 0;
const ok = (c, name, got) => { all++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

async function newPage(vp = { width: 390, height: 844 }, touch = true) {
  const ctx = await b.newContext({ viewport: vp, timezoneId: 'Asia/Tokyo', hasTouch: touch, isMobile: touch, locale: 'ja-JP' });
  const pg = await ctx.newPage();
  pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openSchedForm === 'function');
  await pg.waitForTimeout(800);
  await pg.evaluate(() => {
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    const hl = document.getElementById('hello'); if (hl) hl.remove();
    window.__orig = JSON.parse(JSON.stringify({ role: me().role, overseer: me().overseer, leader: me().leader, group: me().group }));
  });
  return pg;
}
/* 入れる人を変えて、新しい画面を開く（s：直す予定の id） */
const open = (pg, role, sid) => pg.evaluate(([role, sid]) => {
  closeSheet();
  const m = me(); Object.assign(m, window.__orig);
  const g = groupsAll();
  if (role === 'admin') { m.role = 'admin'; }
  else { m.role = 'user'; m.group = m.group || g[0]; m.overseer = role === 'ov'; m.leader = role === 'lead'; }
  const s = sid ? D().schedules.find(x => x.id === sid) : null;
  openSchedForm(s, null, null);
}, [role, sid || null]);
const setVal = (pg, sel, v) => pg.evaluate(([sel, v]) => { const e = document.querySelector(sel); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);
/* どのグループの予定か：プルダウン（今まで・多いとき）でも、えらぶ板（作り直し）でも同じに使う */
const groupOpts = pg => pg.evaluate(() => {
  const s = document.querySelector('#scGroup');
  if (s && s.tagName === 'SELECT') return [...s.options].map(o => o.value);
  return [...document.querySelectorAll('#sheet [data-g]')].map(x => x.dataset.g);
});
const setGroup = (pg, v) => pg.evaluate(v => {
  const s = document.querySelector('#scGroup');
  if (s && s.tagName === 'SELECT') { s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return; }
  document.querySelector(`#sheet [data-g="${CSS.escape(v)}"]`).click();
}, v);
const click = (pg, sel) => pg.evaluate(sel => document.querySelector(sel).click(), sel);
const snap = pg => pg.evaluate(() => JSON.parse(JSON.stringify(D().schedules)));
/* 保存されたデータ（id・時刻は毎回ちがうので外す） */
const added = (before, after) => { const ids = new Set(before.map(x => x.id)); return after.filter(x => !ids.has(x.id)).map(({ id, at, ...r }) => r); };
const toastText = pg => pg.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent.trim() : ''; });
const sheetOpen = pg => pg.evaluate(() => !document.getElementById('sheet').hidden);
const visible = (pg, sel) => pg.evaluate(sel => { const e = document.querySelector(sel); return !!e && !e.closest('[hidden]') && e.getClientRects().length > 0; }, sel);
const repText = pg => pg.evaluate(() => { const e = document.querySelector('#scRepN'); return e && !e.closest('[hidden]') ? e.textContent.replace(/\s+/g, '') : ''; });

/* ===== AY-1〜4：動きとデータ（変更前とくらべる） ===== */
const R = {};
{
  const pg = await newPage();
  const groups = await pg.evaluate(() => groupsAll());
  const G1 = groups[1] || groups[0];
  // S1 区域係・新規・グループ・時間・場所・ひとこと
  await open(pg, 'admin');
  R.optsAdmin = await groupOpts(pg);
  R.hostAdminGroup = await visible(pg, '#scHost');
  let b0 = await snap(pg);
  await setVal(pg, '#scDate', '2027-01-09'); await setVal(pg, '#scTime', '10:00'); await setVal(pg, '#scEnd', '11:30');
  await setVal(pg, '#scPlace', '  会館  '); await setVal(pg, '#scNote', ' 区域12を回ります '); await setGroup(pg, G1);
  await click(pg, '#scSave');
  R.s1 = { added: added(b0, await snap(pg)), toast: await toastText(pg), open: await sheetOpen(pg) };
  // S2 区域係・全体・司会者を変える・毎週・いつまで
  await open(pg, 'admin'); b0 = await snap(pg);
  await setVal(pg, '#scDate', '2027-01-09'); await setGroup(pg, '');
  R.hostAdminAll = await visible(pg, '#scHost');
  await setVal(pg, '#scHost', 'テスト司会者'); await click(pg, '[data-rep="7"]'); await setVal(pg, '#scUntil', '2027-02-10');
  R.rep2 = await repText(pg);
  await click(pg, '#scSave');
  R.s2 = { added: added(b0, await snap(pg)), toast: await toastText(pg) };
  // S3 2週ごと・いつまでは触らない（日にちを変えると、その月の終わりに付いていく）
  await open(pg, 'admin'); b0 = await snap(pg);
  await click(pg, '[data-rep="14"]'); await setVal(pg, '#scDate', '2027-03-03');
  R.until3 = await pg.evaluate(() => document.querySelector('#scUntil').value);
  R.rep3 = await repText(pg);
  await setVal(pg, '#scTime', ''); await click(pg, '#scSave');
  R.s3 = { added: added(b0, await snap(pg)) };
  // S4 毎週・1年先まで → 半年・26件まで
  await open(pg, 'admin'); b0 = await snap(pg);
  await setVal(pg, '#scDate', '2027-01-05'); await click(pg, '[data-rep="7"]'); await setVal(pg, '#scUntil', '2028-01-05');
  R.rep4 = await repText(pg);
  await click(pg, '#scSave');
  R.s4 = { n: added(b0, await snap(pg)).length };
  // S5 いつまでが日にちより前 → 入らない
  await open(pg, 'admin'); b0 = await snap(pg);
  await setVal(pg, '#scDate', '2027-01-20'); await click(pg, '[data-rep="7"]'); await setVal(pg, '#scUntil', '2027-01-10');
  R.rep5 = await repText(pg);
  await click(pg, '#scSave');
  R.s5 = { n: added(b0, await snap(pg)).length, toast: await toastText(pg), open: await sheetOpen(pg) };
  // S6 くり返しを「しない」にもどす
  await open(pg, 'admin'); await click(pg, '[data-rep="7"]'); await click(pg, '[data-rep="0"]');
  R.s6 = { untilVisible: await visible(pg, '#scUntil'), rep: await repText(pg) };
  // S7 日にちが空 → 入らない
  await open(pg, 'admin'); b0 = await snap(pg);
  await setVal(pg, '#scDate', ''); await click(pg, '#scSave');
  R.s7 = { n: added(b0, await snap(pg)).length, toast: await toastText(pg) };
  // S8 まちがった URL → 入らない
  await open(pg, 'admin'); b0 = await snap(pg);
  await setVal(pg, '#scMap', 'https://example.com/x'); await click(pg, '#scSave');
  R.s8 = { n: added(b0, await snap(pg)).length, toast: await toastText(pg), open: await sheetOpen(pg) };
  // S9 Googleマップの URL（緯度・経度入り）→ loc になる
  await open(pg, 'admin'); b0 = await snap(pg);
  await setVal(pg, '#scDate', '2027-01-09'); await setVal(pg, '#scMap', ' https://www.google.com/maps/place/x/@26.1801,127.6802,17z ');
  await click(pg, '#scSave');
  R.s9 = { added: added(b0, await snap(pg)) };
  // S10 区域マップの地図でえらぶ → 書いていた内容が残ったまま、場所が入る
  await open(pg, 'admin'); b0 = await snap(pg);
  await setVal(pg, '#scDate', '2027-01-16'); await setVal(pg, '#scTime', '13:30'); await setVal(pg, '#scEnd', '15:00');
  await setVal(pg, '#scPlace', '〇〇さん宅'); await setVal(pg, '#scNote', 'メモ'); await setGroup(pg, G1);
  await click(pg, '[data-rep="14"]'); await setVal(pg, '#scUntil', '2027-02-28');
  await click(pg, '#scPick');
  R.s10pick = { open: await sheetOpen(pg), toast: await toastText(pg), hasPick: await pg.evaluate(() => typeof pickPlace === 'function') };
  await pg.evaluate(() => { const f = pickPlace; pickPlace = null; f({ lat: 26.1812345678, lng: 127.6798765432 }); });
  R.s10back = await pg.evaluate(() => ({ date: $('#scDate').value, time: $('#scTime').value, end: $('#scEnd').value, place: $('#scPlace').value, note: $('#scNote').value, until: $('#scUntil').value }));
  R.s10backRep = await repText(pg);
  R.s10groupKept = await pg.evaluate(() => { const s = document.querySelector('#scGroup'); if (s && s.tagName === 'SELECT') return s.value; const c = document.querySelector('#sheet [data-g][aria-checked="true"]'); return c ? c.dataset.g : null; });
  R.s10clearShown = await visible(pg, '#scLocClear');
  await click(pg, '#scSave');
  R.s10 = { added: added(b0, await snap(pg)) };
  // S11 地図でえらんだ場所を外す
  await open(pg, 'admin'); b0 = await snap(pg);
  await setVal(pg, '#scDate', '2027-01-23'); await click(pg, '#scPick');
  await pg.evaluate(() => { const f = pickPlace; pickPlace = null; f({ lat: 26.18, lng: 127.68 }); });
  await click(pg, '#scLocClear');
  R.s11clearShown = await visible(pg, '#scLocClear');
  await click(pg, '#scSave');
  R.s11 = { added: added(b0, await snap(pg)) };
  // S12 直す（くり返しは出ない・場所を変える）
  const sid = await pg.evaluate(() => D().schedules.find(x => x.date === '2027-01-09' && x.group).id);
  await open(pg, 'admin', sid);
  R.s12ui = { rep: await visible(pg, '[data-rep="7"]'), del: await visible(pg, '#scDel'), title: await pg.evaluate(() => document.querySelector('#sheet h2').textContent) };
  await setVal(pg, '#scPlace', '公民館'); await setVal(pg, '#scDate', '2027-01-10'); await setVal(pg, '#scEnd', '');
  await click(pg, '#scSave');
  R.s12 = await pg.evaluate(sid => { const { at, id, ...r } = D().schedules.find(x => x.id === sid); return r; }, sid);
  // S13 消す（確かめて消す）
  const n13 = (await snap(pg)).length;
  await open(pg, 'admin', sid); await click(pg, '#scDel');
  await pg.waitForTimeout(500); await pg.evaluate(() => document.querySelector('#askBox [data-askyes]').click()); await pg.waitForTimeout(300);
  R.s13 = { removed: n13 - (await snap(pg)).length, toast: await toastText(pg), open: await sheetOpen(pg) };
  // S14 もどる
  await open(pg, 'admin'); b0 = await snap(pg); await click(pg, '#scBack');
  R.s14 = { n: added(b0, await snap(pg)).length, open: await sheetOpen(pg) };
  // S15 監督：自分のグループ＋全体。全体にすると司会者が出る
  await open(pg, 'ov'); b0 = await snap(pg);
  R.optsOv = await groupOpts(pg);
  R.hostOvGroup = await visible(pg, '#scHost');
  await setVal(pg, '#scDate', '2027-01-30'); await setGroup(pg, '');
  R.hostOvAll = await visible(pg, '#scHost');
  await click(pg, '#scSave');
  R.s15 = { added: added(b0, await snap(pg)) };
  // S16 監督：ほかの人が入れた全体の予定を直すとき、全体はえらべない
  const other = await pg.evaluate(() => { const s = { id: 'sOther', date: '2027-02-01', time: '09:30', end: '', place: 'P', note: '', group: me().group, host: '', mapUrl: '', loc: null, by: 'someoneElse', at: '' }; D().schedules.push(s); return s.id; });
  await open(pg, 'ov', other);
  R.optsOvOther = await groupOpts(pg);
  // S17 司会者：グループはえらべない（全体だけ）・司会者の欄が出る
  await open(pg, 'lead'); b0 = await snap(pg);
  R.optsLead = await groupOpts(pg);
  R.hostLead = await visible(pg, '#scHost');
  R.leadNote = await pg.evaluate(() => /全体の集まりの予定として入れます/.test(document.getElementById('sheet').textContent));
  await setVal(pg, '#scDate', '2027-02-06'); await click(pg, '#scSave');
  R.s17 = { added: added(b0, await snap(pg)) };
  R.errs = pg.errs;
  await pg.context().close();
}

if (RECORD) {
  fs.writeFileSync(BEFORE, JSON.stringify(R, null, 1) + '\n');
  console.log('控えを作りました：', BEFORE.pathname);
  await b.close(); process.exit(0);
}

const B = JSON.parse(fs.readFileSync(BEFORE, 'utf8'));
// 作り直しで見た目の文が変わる所は、ここで変更前の形にそろえてからくらべる（くり返しの件数の文は同じ文で出す）
for (const k of Object.keys(B)) {
  if (k === 'errs') continue;
  ok(JSON.stringify(R[k]) === JSON.stringify(B[k]), `AY-1〜4 ${k} が変更前と同じ`, { now: R[k], before: B[k] });
}
ok(!R.errs.length, 'AY-10 動きの試験で画面のエラーがない', R.errs);

/* ===== AY-5〜9：見た目 ===== */
const layout = async (vp, touch, z, label) => {
  const pg = await newPage(vp, touch);
  for (const [role, mode] of [['admin', 'new'], ['admin', 'rep'], ['ov', 'edit'], ['lead', 'new']]) {
    await pg.evaluate(z => { document.documentElement.style.setProperty('--z', z); }, String(z)); // 文字の大きさは、開く前に決まっている
    if (mode === 'edit') {
      const sid = await pg.evaluate(() => { const s = { id: 'sL', date: '2027-02-01', time: '09:30', end: '11:00', place: 'P', note: 'n', group: '', host: 'h', mapUrl: '', loc: [26.18, 127.68], by: me().id, at: '' }; D().schedules.push(s); return s.id; });
      await open(pg, role, sid);
    } else await open(pg, role);
    if (mode === 'rep') await click(pg, '[data-rep="7"]');
    await pg.waitForTimeout(200);
    const r = await pg.evaluate(() => {
      const s = document.getElementById('sheet');
      const out = { over: [], hit: [] };
      const sr = s.getBoundingClientRect();
      if (s.scrollWidth > s.clientWidth + 1) out.over.push(['#sheet', s.scrollWidth, s.clientWidth]);
      const els = [...s.querySelectorAll('input:not([type=hidden]),select,button,label,.sf-tile')].filter(e => e.getClientRects().length && !e.closest('[hidden]') && !e.closest('.sf-steps')); // 上の「いつ・どこで…」は、横に動かして見る列なので除く
      for (const e of els) { const r = e.getBoundingClientRect(); if (r.right > sr.right + 1 || r.left < sr.left - 1) out.over.push([e.id || e.className || e.tagName, Math.round(r.left), Math.round(r.right), Math.round(sr.right)]); }
      // 入力欄・板どうしの重なり（中の入力欄は板と同じ所にあるので、板の外どうしだけ見る）
      const boxes = [...s.querySelectorAll('.sf-tile,.sf-in,.sf-choice,.sf-seg,.sf-map,.sf-picked,#scGroup')].filter(e => e.getClientRects().length && !e.closest('[hidden]'));
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        if (boxes[i].contains(boxes[j]) || boxes[j].contains(boxes[i])) continue;
        const a = boxes[i].getBoundingClientRect(), c = boxes[j].getBoundingClientRect();
        if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.hit.push([boxes[i].id || boxes[i].className, boxes[j].id || boxes[j].className]);
      }
      const save = document.getElementById('scSave').getBoundingClientRect();
      out.saveSeen = s.classList.contains('sf-compact2') || (save.bottom <= innerHeight + 1 && save.top >= 0); // 固定をやめた（とても小さい画面）ときは、いちばん下にある
      const fx = e => (getComputedStyle(e).position === 'sticky' ? e.offsetHeight : 0);
      out.fixed = (fx(s.querySelector('.sf-top')) + fx(s.querySelector('.sf-foot'))) / s.clientHeight;
      return out;
    });
    ok(!r.over.length, `AY-5 ${label} ${role}/${mode} 横にはみ出さない`, r.over);
    ok(!r.hit.length, `AY-5 ${label} ${role}/${mode} 入力欄が重ならない`, r.hit);
    ok(r.saveSeen, `AY-7 ${label} ${role}/${mode} 保存するがスクロールしなくても見える`, r);
    ok(r.fixed <= 0.4, `AY-13 ${label} ${role}/${mode} 上下の固定部分は4割まで`, r.fixed);
  }
  ok(!pg.errs.length, `AY-10 ${label} 画面のエラーがない`, pg.errs);
  await pg.context().close();
};
await layout({ width: 390, height: 844 }, true, 1, 'iPhone390');
await layout({ width: 390, height: 844 }, true, 1.3, 'iPhone390・もっと大きい');
await layout({ width: 320, height: 568 }, true, 1, 'iPhone320');
await layout({ width: 320, height: 640 }, true, 1.15, 'iPhone320・大きい');
await layout({ width: 1280, height: 800 }, false, 1, 'PC');
await layout({ width: 320, height: 568 }, true, 1.6, 'iPhone320・いちばん大きい');
await layout({ width: 844, height: 390 }, true, 1.3, '横向き・もっと大きい');

{
  const pg = await newPage();
  await open(pg, 'admin');
  await setVal(pg, '#scDate', '2026-12-19'); await setVal(pg, '#scTime', '09:05'); await setVal(pg, '#scEnd', '11:00');
  const t = await pg.evaluate(() => document.getElementById('sheet').textContent.replace(/\s+/g, ''));
  ok(t.includes('12月19日（土）'), 'AY-6 日にちが曜日つきで見える', t.slice(0, 200));
  ok(t.includes('9:05') && t.includes('11:00'), 'AY-6 時刻が見える', t.slice(0, 200));
  await click(pg, '#scEndClear');
  ok(await pg.evaluate(() => document.getElementById('scEnd').value === ''), 'AY-6 おわりを「×」で消せる');
  ok(!(await visible(pg, '#scEndClear')), 'AY-6 消したあとは「×」が消える');
  await setVal(pg, '#scDate', '');
  ok(await pg.evaluate(() => /日にちをえらぶ|えらぶ/.test(document.getElementById('scDateV').textContent)), 'AY-6 日にちが空のときは「えらぶ」と出る');
  // AY-6 日にちを空にしても、ほかの値はそのまま
  ok(await pg.evaluate(() => document.getElementById('scTime').value === '09:05'), 'AY-6 ほかの値はそのまま');
  // AY-8 グループが多いとき
  await pg.evaluate(() => { for (let i = 0; i < 12; i++) D().users.push({ id: 'gx' + i, name: 'G' + i, group: 'G' + String(i).padStart(2, '0') }); });
  await open(pg, 'admin');
  const isSel = await pg.evaluate(() => { const s = document.querySelector('#scGroup'); return !!s && s.tagName === 'SELECT' && s.getClientRects().length > 0; });
  ok(isSel, 'AY-8 グループが多いときはプルダウンで選ぶ');
  const opts = await groupOpts(pg);
  ok(opts[0] === '' && opts.length === (await pg.evaluate(() => groupsAll().length)) + 1, 'AY-8 プルダウンの値は全体＋全グループ', opts);
  await setGroup(pg, '');
  ok(await visible(pg, '#scHost'), 'AY-8 プルダウンで全体にしても司会者が出る');
  // AY-9 ほかの画面に見た目が残らない
  await pg.evaluate(() => { closeSheet(); infoSheet('見出し', '本文'); });
  await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => !document.getElementById('sheet').classList.contains('sf-sheet') && !document.querySelector('#sheet .sf-foot')), 'AY-9 ほかの画面に、この画面の形が残らない');
  ok(!pg.errs.length, 'AY-10 見た目の試験で画面のエラーがない', pg.errs);
  await pg.context().close();
}

{
  const pg = await newPage();
  await pg.evaluate(() => { D().schedules.push({ id: 'sLoc', date: '2027-03-01', time: '09:30', end: '', place: 'P', note: '', group: '', host: 'h', mapUrl: '', loc: [26.18, 127.68], by: me().id, at: '' }); });
  await open(pg, 'admin', 'sLoc');
  await setVal(pg, '#scPlace', '書きかけ'); await click(pg, '#scLocClear');
  ok(!(await visible(pg, '#scLocClear')) && await visible(pg, '#scPick'), 'AY-11 直す画面で「外す」を押すと、地図の場所が外れて見える');
  ok(await pg.evaluate(() => document.getElementById('scPlace').value === '書きかけ'), 'AY-11 外しても、書いていた場所の名前は残る');
  await click(pg, '#scSave');
  ok(await pg.evaluate(() => D().schedules.find(x => x.id === 'sLoc').loc === null), 'AY-11 保存すると場所が外れている');
  await open(pg, 'admin', 'sLoc'); await click(pg, '#scPick');
  await pg.evaluate(() => { const f = pickPlace; pickPlace = null; f({ lat: 26.2, lng: 127.7 }); });
  await click(pg, '#scSave');
  ok(await pg.evaluate(() => JSON.stringify(D().schedules.find(x => x.id === 'sLoc').loc) === '[26.2,127.7]'), 'AY-11 直す画面で地図でえらぶと、その場所で保存される');
  // AY-12 矢印キー
  await open(pg, 'admin');
  const k0 = await pg.evaluate(() => [...document.querySelectorAll('#sheet [data-g]')].map(b => [b.dataset.g, b.tabIndex, b.getAttribute('aria-checked')]));
  ok(k0.filter(x => x[1] === 0).length === 1 && k0.find(x => x[1] === 0)[2] === 'true', 'AY-12 Tab で止まるのは、えらんでいる1つだけ', k0);
  await pg.focus('#sheet [data-g][aria-checked="true"]'); await pg.keyboard.press('ArrowRight');
  const k1 = await pg.evaluate(() => { const c = document.querySelector('#sheet [data-g][aria-checked="true"]'); return [c.dataset.g, document.activeElement === c, c.tabIndex]; });
  ok(k1[1] && k1[2] === 0 && k1[0] !== k0.find(x => x[1] === 0)[0], 'AY-12 →キーで次をえらび、フォーカスも動く', k1);
  await pg.keyboard.press('Home');
  ok(await pg.evaluate(() => document.querySelector('#sheet [data-g][aria-checked="true"]').dataset.g === '' && !document.getElementById('scHostRow').hidden), 'AY-12 Home で「全体」になり、司会者の欄が出る');
  // AY-13 開き直してもスクロールを聞く処理は1つ（onscroll）・ほかの画面では外れる
  await open(pg, 'admin'); await open(pg, 'admin');
  ok(await pg.evaluate(() => typeof document.getElementById('sheet').onscroll === 'function'), 'AY-13 開いている間はスクロールを聞く');
  await pg.evaluate(() => { closeSheet(); });
  ok(await pg.evaluate(() => { const s = document.getElementById('sheet'); return s.onscroll === null && !s.classList.contains('sf-sheet'); }), 'AY-13 閉じたら外れる');
  // AY-13 入力中（スマホで下が static）に画面の大きさが変わっても、固定をやめた形が外れない（再監査 I-A）
  {
    const p2 = await newPage({ width: 390, height: 844 }, true);
    await p2.evaluate(() => document.documentElement.style.setProperty('--z', '1.3'));
    await open(p2, 'admin'); await p2.focus('#scPlace');
    await p2.setViewportSize({ width: 390, height: 500 }); await p2.waitForTimeout(200);
    await p2.setViewportSize({ width: 390, height: 844 }); await p2.waitForTimeout(200);
    await p2.evaluate(() => document.activeElement.blur()); await p2.waitForTimeout(100);
    const fr = await p2.evaluate(() => { const s = document.getElementById('sheet'), fx = e => (getComputedStyle(e).position === 'sticky' ? e.offsetHeight : 0); return (fx(s.querySelector('.sf-top')) + fx(s.querySelector('.sf-foot'))) / s.clientHeight; });
    ok(fr <= 0.4, 'AY-13 入力中に大きさが変わったあとも、上下の固定部分は4割まで', fr);
    await p2.context().close();
  }
  ok(!pg.errs.length, 'AY-10 AY-11〜13 で画面のエラーがない', pg.errs);
  await pg.context().close();
}

console.log(`\n${all - ng}/${all} 合格`);
await b.close();
process.exit(ng ? 1 : 0);
