#!/usr/bin/env node
/* =====================================================================
   会えた・留守はワンタップで記録だけ・長押しで再訪問　の試験（2026.13.200・2026-12-12）
   設計：docs/superpowers/specs/2026-12-12-kiroku-nagaoshi-design.md
   使い方（リポジトリのいちばん上で）：node tools/kiroku-nagaoshi-test.mjs
   必要なもの：playwright と chromium。試作モード（GAS のURLなし）で、ネットにはつながない
   KN-1  詳しく：「会えた」を押すと、すぐ記録だけ（質問は出ない・再訪問にならない）
   KN-2  詳しく：「留守」を押すと、すぐ記録だけ。お知らせに「再訪問に入れる」は出ない
   KN-3  長押し（0.6秒）：質問の枠が出て、ほかは暗い（#sheet.asking）。まだ記録しない。枠の外を押すと、記録せずに結果の選択へもどる。画面の外（backdrop）も同じ
   KN-4  長押し「会えた」→「再訪問する」→ メモ → 記録する：会えた＋自分の再訪問
   KN-5  長押し「留守」→「再訪問する」：留守の記録＋自分の再訪問（メモの画面が開く）
   KN-6  長押し →「今回は記録だけ」：記録だけ
   KN-7  再訪問を使わない設定：「会えた」の長押しは「「会えた」で記録する／拒否」の枠（2026.13.209）→ 記録する で記録だけ
   KN-8  自分の再訪問の家：「会えた」はメモの画面へ（今までどおり）
   KN-9  かんたんモード：押すと記録だけ・長押しで質問・枠の外でもどる
   KN-10 集合住宅の続けて入力：押すと記録して同じ部屋のまま（2026-12-23）・長押しで質問・「再訪問する」で留守＋再訪問
   KN-11 指が動いたら取り消し（押したまま 12px 以上動かして離す → 記録しない）
   KN-12 キーボード：Enter で記録
   KN-13 スペイン語：質問の文が訳される。1280 幅。画面のエラーなし
   KN-14 （監査の直し）質問のあとに画面を閉じても、次に開く画面が暗くならない・枠の外の受け付けが残らない（C-1）
   KN-15 （監査の直し）タッチ：ふつうに押したあとの click が下の地図に抜けない（C-2）。長押しのあと離したときの click で質問が消えたり「再訪問する」が勝手に押されたりしない（C-3・390／1280）
   KN-16 （監査の直し）二世帯住宅：押すと記録だけ・長押しで質問・「再訪問する」（H-1）
   KN-17 （監査の直し）集合住宅：「留守」長押し →「再訪問する」→ メモを閉じると同じ部屋にもどる（I-1・2026-12-23 から同じ部屋）。暗い部分は inert（I-2）
   KN-18 （再監査の直し）click だけの操作（読み上げなど）でも記録できる（I-A）。タッチで押した直後の「取り消す」が効く（I-B）。メモの × でも同じ部屋にもどる（M-b）。最後の部屋の留守→再訪問のあとも同じ部屋（2026-12-23）
   ===================================================================== */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CFG = lang => `window.KUIKI_CONFIG={apiUrl:'',lang:'${lang}',homeView:[26.18,127.68],homeZoom:16,ageData:true};`;
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

let ng = 0;
const ok = (c, name, got) => { if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

function serve(lang) {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (u.endsWith('/config.js')) { rsp.writeHead(200, { 'content-type': 'application/javascript' }); return rsp.end(CFG(lang)); }
      const f = path.join(ROOT, u === '/' ? 'index.html' : u);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
      rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rsp);
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

async function open(browser, port, lang, errs, width = 390, simple = false) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 800 ? 1180 : 844 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  await ctx.route(/cyberjapandata|gsi\.go\.jp|fonts\.googleapis|fonts\.gstatic|script\.google|open-meteo/, r => r.abort());
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(`${lang}/${width}/${simple ? 'simple' : 'detail'}: ${String(e && e.message || e).slice(0, 200)}`));
  await pg.goto(`http://127.0.0.1:${port}/index.html?lang=${lang}`, { waitUntil: 'load' });
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openTarget === 'function' && typeof bindResultPress === 'function', null, { timeout: 30000 });
  await pg.waitForTimeout(1000);
  await pg.evaluate(simple => {
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    try { closeSheet(); } catch (e) { /* なにもしない */ }
    UI.mode = simple ? 'simple' : 'detail'; UI.fFollow = 'on'; UI.hello = 'off'; applyUi();
    const hl = document.getElementById('hello'); if (hl) hl.remove();
  }, simple);
  return { ctx, pg };
}

/* 一戸建て（区域あり・拒否でない）を1つえらび、その区域を自分が受け取っている状態にして、その家の記録・再訪問・メモを消す。skip 件とばす */
async function setupHouse(pg, skip = 0) {
  return pg.evaluate(skip => {
    const my = me().id;
    const hs = D().houses.filter(x => x.type !== 'apt' && !(x.units && x.units.length) && x.terrId && terrById(x.terrId) && !x.prov &&
      !Object.keys(D().dnc).some(k => k.indexOf(x.id + '|') === 0));
    const h = hs[skip], k = K(h.id, ''), t = terrById(h.terrId);
    t.holder = my; t.lentAt = new Date(Date.now() - 864e5).toISOString(); t.group = null;
    D().visits = D().visits.filter(v => v.houseId !== h.id);
    delete D().follows[k];
    const m = memoAll(); delete m[k]; memoSaveRaw(m);
    if (typeof buildIndex === 'function') buildIndex();
    renderAll();
    return { hid: h.id, k, my };
  }, skip);
}
/* 集合住宅（部屋が3つ以上・拒否の部屋なし）を1つえらぶ */
async function setupApt(pg) {
  return pg.evaluate(() => {
    const my = me().id;
    const h = D().houses.find(x => x.units && x.units.length >= 3 && x.terrId && terrById(x.terrId) && !x.prov &&
      !x.units.some(u => D().dnc[K(x.id, u)]));
    const t = terrById(h.terrId);
    t.holder = my; t.lentAt = new Date(Date.now() - 864e5).toISOString(); t.group = null; delete t.parts;
    D().visits = D().visits.filter(v => v.houseId !== h.id);
    h.units.forEach(u => delete D().follows[K(h.id, u)]);
    if (typeof buildIndex === 'function') buildIndex();
    renderAll();
    return { hid: h.id, units: h.units.slice(), my };
  });
}
const state = (pg, k) => pg.evaluate(k => {
  const S = document.getElementById('sheet'), vs = D().visits.filter(v => K(v.houseId, v.unit) === k).map(v => v.result + (v.by === me().id ? '' : '!'));
  const toast = document.getElementById('toast');
  return {
    open: !S.hidden, asking: S.classList.contains('asking'), ask: !!S.querySelector('.askbox'), askCls: (S.querySelector('.askbox') || {}).className || '',
    memo: !!S.querySelector('#stepMemo'), fol: D().follows[k] ? (D().follows[k].by === me().id ? 'me' : 'other') : '',
    visits: vs, toastBtns: toast && !toast.hidden ? [...toast.querySelectorAll('button')].map(b => b.textContent.trim()) : [],
    askText: (S.querySelector('.askbox .q') || {}).textContent || '', down: [...S.querySelectorAll('.choice.down')].map(x => x.dataset.res),
    title: (S.querySelector('#sheetTitle') || {}).textContent || ''
  };
}, k);
async function press(pg, sel, ms) { // ms：押している時間（0 なら ふつうの押し方）
  const bb = await pg.locator(sel).first().boundingBox();
  await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await pg.mouse.down();
  if (ms) await pg.waitForTimeout(ms);
  await pg.mouse.up();
  await pg.waitForTimeout(250);
}
const tap = (pg, sel) => press(pg, sel, 60);
const long = (pg, sel) => press(pg, sel, 850);

async function main() {
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const errs = [];
  const srvJa = await serve('ja'), portJa = srvJa.address().port;
  const srvEs = await serve('es'), portEs = srvEs.address().port;
  try {
    const { pg } = await open(browser, portJa, 'ja', errs);

    /* ---------- KN-1 ---------- */
    let h = await setupHouse(pg, 0);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    let s0 = await state(pg, h.k);
    ok(s0.open && !s0.ask && !s0.asking, 'KN-1a 家の画面：はじめは質問なし', s0);
    await tap(pg, '[data-res="met"]');
    let s = await state(pg, h.k);
    ok(!s.open && s.visits.join() === 'met' && !s.fol, 'KN-1 「会えた」を押す → すぐ記録だけ（画面は閉じる・再訪問にならない）', s);

    /* ---------- KN-2 ---------- */
    h = await setupHouse(pg, 1);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await tap(pg, '[data-res="away"]');
    s = await state(pg, h.k);
    ok(!s.open && s.visits.join() === 'away' && !s.fol, 'KN-2 「留守」を押す → すぐ記録だけ', s);
    ok(!s.toastBtns.includes('再訪問に入れる'), 'KN-2b お知らせに「再訪問に入れる」は出ない', s.toastBtns);

    /* ---------- KN-3 ---------- */
    h = await setupHouse(pg, 2);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await pg.mouse.move(10, 10);
    const bb = await pg.locator('[data-res="met"]').boundingBox();
    await pg.mouse.move(bb.x + 30, bb.y + 30); await pg.mouse.down();
    await pg.waitForTimeout(250);
    const holding = await pg.evaluate(() => { const b = document.querySelector('[data-res="met"]'); return b.classList.contains('down') && b.classList.contains('holding'); });
    ok(holding, 'KN-3a 押している間：沈む（down）・色がたまる（holding）');
    await pg.waitForTimeout(650); await pg.mouse.up(); await pg.waitForTimeout(250);
    s = await state(pg, h.k);
    ok(s.open && s.asking && s.ask && s.askCls.includes('ask-met') && s.visits.length === 0 && s.down.join() === 'met', 'KN-3b 長押し → 質問の枠（青）・ほかは暗い・まだ記録しない・押したボタンは沈んだまま', s);
    const dimmed = await pg.evaluate(() => { const S = document.getElementById('sheet'); const r = getComputedStyle((S.querySelector('h3.sub') || S.querySelector('.choice.c-away'))); const a = getComputedStyle(S.querySelector('.askbox')); return { ref: r.opacity, refPe: r.pointerEvents, ask: a.opacity }; });
    ok(Number(dimmed.ref) < 0.5 && dimmed.refPe === 'none' && Number(dimmed.ask) === 1, 'KN-3c 枠の外（これまでの記録の見出し）は暗く押せない・枠は明るい', dimmed);
    // 枠の外（家の名前のあたり）を押す
    const tb = await pg.locator('#sheetTitle').boundingBox();
    await pg.mouse.click(tb.x + 10, tb.y + 10); await pg.waitForTimeout(250);
    s = await state(pg, h.k);
    ok(s.open && !s.asking && !s.ask && s.visits.length === 0 && s.down.length === 0, 'KN-3d 枠の外を押す → 記録せずに結果の選択へもどる', s);
    // 画面の外（backdrop）
    await long(pg, '[data-res="away"]');
    s = await state(pg, h.k);
    ok(s.asking && s.askCls.includes('ask-away'), 'KN-3e 「留守」の長押し → 黄色の枠', s);
    await pg.evaluate(() => document.getElementById('backdrop').click()); await pg.waitForTimeout(250);
    s = await state(pg, h.k);
    ok(s.open && !s.asking && !s.ask && s.visits.length === 0, 'KN-3f 画面の外を押す → 記録せずにもどる（閉じない）', s);
    await pg.evaluate(() => closeSheet());

    /* ---------- KN-4 ---------- */
    h = await setupHouse(pg, 3);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await long(pg, '[data-res="met"]');
    await pg.click('[data-fol="1"]'); await pg.waitForTimeout(250);
    s = await state(pg, h.k);
    ok(s.open && s.memo && !s.asking && s.visits.length === 0, 'KN-4a 「再訪問する」→ メモの画面（まだ記録しない）', s);
    await pg.fill('#stepMemo', '次は土曜の午前に');
    await pg.click('[data-memosave]'); await pg.waitForTimeout(400);
    s = await state(pg, h.k);
    const memo = await pg.evaluate(k => (memoOf(k) || {}).text || '', h.k);
    ok(s.visits.join() === 'met' && s.fol === 'me' && /会えた/.test(memo) && /土曜/.test(memo), 'KN-4 記録する → 会えた＋自分の再訪問＋メモ', { s, memo });
    await pg.evaluate(() => closeSheet());

    /* ---------- KN-5 ---------- */
    h = await setupHouse(pg, 4);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await long(pg, '[data-res="away"]');
    await pg.click('[data-fol="1"]'); await pg.waitForTimeout(500);
    s = await state(pg, h.k);
    const memoOpen = await pg.evaluate(() => { const S = document.getElementById('sheet'); return !S.hidden && !!S.querySelector('textarea'); });
    ok(s.visits.join() === 'away' && s.fol === 'me' && memoOpen, 'KN-5 「留守」の長押し →「再訪問する」→ 留守の記録＋自分の再訪問＋メモの画面', { s, memoOpen });
    await pg.evaluate(() => closeSheet());

    /* ---------- KN-6 ---------- */
    h = await setupHouse(pg, 5);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await long(pg, '[data-res="met"]');
    await pg.click('[data-fol="0"]'); await pg.waitForTimeout(300);
    s = await state(pg, h.k);
    ok(!s.open && s.visits.join() === 'met' && !s.fol, 'KN-6a 「会えた」の長押し →「今回は記録だけ」→ 記録だけ', s);
    h = await setupHouse(pg, 6);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await long(pg, '[data-res="away"]');
    await pg.click('[data-fol="0"]'); await pg.waitForTimeout(300);
    s = await state(pg, h.k);
    ok(!s.open && s.visits.join() === 'away' && !s.fol, 'KN-6b 「留守」の長押し →「今回は記録だけ」→ 記録だけ', s);

    /* ---------- KN-7 ---------- */
    await pg.evaluate(() => { UI.fFollow = 'off'; applyUi(); });
    h = await setupHouse(pg, 7);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await long(pg, '[data-res="met"]');
    s = await state(pg, h.k);
    ok(s.open && s.ask && s.visits.length === 0, 'KN-7a 再訪問を使わない設定：「会えた」の長押し →「「会えた」で記録する／拒否」の枠（2026.13.209）', s);
    await tap(pg, '#sheet .askbox [data-fol="m"]');
    s = await state(pg, h.k);
    ok(!s.open && s.visits.join() === 'met' && !s.fol, 'KN-7b 「「会えた」で記録する」→ 記録だけ', s);
    await pg.evaluate(() => { UI.fFollow = 'on'; applyUi(); });

    /* ---------- KN-8 ---------- */
    h = await setupHouse(pg, 8);
    await pg.evaluate(k => { const now = new Date().toISOString(); D().follows[k] = { by: me().id, since: now, touchedAt: now }; }, h.k);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await tap(pg, '[data-res="met"]');
    s = await state(pg, h.k);
    ok(s.open && s.memo && s.visits.length === 0, 'KN-8a 自分の再訪問の家：「会えた」を押す → メモの画面（今までどおり）', s);
    await pg.evaluate(() => closeSheet());
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await long(pg, '[data-res="met"]');
    s = await state(pg, h.k);
    ok(s.open && s.ask && /「会えた」で記録しますか/.test(s.askText) && s.visits.length === 0, 'KN-8b 自分の再訪問の家：長押し →「「会えた」で記録する／拒否」の枠（再訪問の質問は出ない・2026.13.209）', s);
    await tap(pg, '#sheet .askbox [data-fol="m"]');
    s = await state(pg, h.k);
    ok(s.open && s.memo && !s.ask, 'KN-8c 「「会えた」で記録する」→ ふつうに押したときと同じメモの画面', s);
    await pg.evaluate(() => closeSheet());

    /* ---------- KN-11 指が動いたら取り消し ---------- */
    h = await setupHouse(pg, 9);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    {
      const b2 = await pg.locator('[data-res="met"]').boundingBox();
      await pg.mouse.move(b2.x + 20, b2.y + 20); await pg.mouse.down();
      await pg.mouse.move(b2.x + 20, b2.y + 50, { steps: 4 });
      await pg.waitForTimeout(900); await pg.mouse.up(); await pg.waitForTimeout(250);
      s = await state(pg, h.k);
      ok(s.open && !s.ask && s.visits.length === 0 && s.down.length === 0, 'KN-11 押したまま指が動いたら取り消し（記録も質問もなし・沈みももどる）', s);
    }
    /* ---------- KN-12 キーボード ---------- */
    await pg.focus('[data-res="away"]'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(300);
    s = await state(pg, h.k);
    ok(!s.open && s.visits.join() === 'away', 'KN-12 Enter で記録', s);

    /* ---------- KN-9 かんたんモード ---------- */
    await pg.evaluate(() => { UI.mode = 'simple'; applyUi(); });
    h = await setupHouse(pg, 10);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    const simpleUi = await pg.evaluate(() => document.body.classList.contains('simple') && !!document.querySelector('#sheet [data-res="met"]') && !document.querySelector('#sheet .refbtn'));
    ok(simpleUi, 'KN-9a かんたんモードの家の画面', simpleUi);
    await tap(pg, '[data-res="met"]');
    s = await state(pg, h.k);
    ok(!s.open && s.visits.join() === 'met' && !s.fol, 'KN-9b かんたん：「会えた」を押す → 記録だけ', s);
    h = await setupHouse(pg, 11);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await long(pg, '[data-res="away"]');
    s = await state(pg, h.k);
    ok(s.open && s.asking && s.askCls.includes('ask-away') && s.visits.length === 0, 'KN-9c かんたん：長押し → 質問の枠', s);
    {
      const tb2 = await pg.locator('#sheetTitle').boundingBox();
      await pg.mouse.click(tb2.x + 10, tb2.y + 10); await pg.waitForTimeout(250);
      s = await state(pg, h.k);
      ok(s.open && !s.asking && s.visits.length === 0, 'KN-9d かんたん：枠の外 → もどる', s);
    }
    await long(pg, '[data-res="away"]');
    await pg.click('[data-fol="1"]'); await pg.waitForTimeout(500);
    s = await state(pg, h.k);
    ok(s.visits.join() === 'away' && s.fol === 'me', 'KN-9e かんたん：「留守」長押し →「再訪問する」→ 留守＋再訪問', s);
    await pg.evaluate(() => closeSheet());
    await pg.evaluate(() => { UI.mode = 'detail'; applyUi(); });

    /* ---------- KN-10 集合住宅 ---------- */
    const a = await setupApt(pg);
    const k0 = `${a.hid}|${a.units[0]}`, k1 = `${a.hid}|${a.units[1]}`;
    await pg.evaluate(({ hid, u }) => openAptSeq(hid, u), { hid: a.hid, u: a.units[0] });
    const room0 = await pg.evaluate(() => (document.querySelector('#sheet .seqroom') || {}).textContent || '');
    await tap(pg, '#sheet [data-res="met"]');
    s = await state(pg, k0);
    const room1 = await pg.evaluate(() => (document.querySelector('#sheet .seqroom') || {}).textContent || '');
    ok(s.open && s.visits.join() === 'met' && !s.fol && room1 && room1 === room0 && !(await pg.$('#seqNext, #seqPrev')), 'KN-10a 集合住宅：「会えた」を押す → 記録して同じ部屋のまま（自動で次へ進まない・前の部屋／とばして次へのボタンはない・2026-12-23）', { s, room0, room1 });
    await pg.click('#sheet [data-jump="1"]'); await pg.waitForTimeout(250); // 部屋番号を押して次の部屋へ
    await long(pg, '#sheet [data-res="away"]');
    s = await state(pg, k1);
    ok(s.open && s.asking && s.askCls.includes('ask-away') && s.visits.length === 0, 'KN-10b 集合住宅：長押し → 質問の枠（部屋の一覧も暗い）', s);
    {
      const chipPe = await pg.evaluate(() => getComputedStyle(document.querySelector('#sheet .unitstrip')).pointerEvents);
      ok(chipPe === 'none', 'KN-10c 質問の間は部屋のボタンを押せない', chipPe);
      const tb3 = await pg.locator('#sheetTitle').boundingBox();
      await pg.mouse.click(tb3.x + 10, tb3.y + 10); await pg.waitForTimeout(250);
      s = await state(pg, k1);
      ok(s.open && !s.asking && s.visits.length === 0, 'KN-10d 集合住宅：枠の外 → もどる（同じ部屋のまま）', s);
    }
    await long(pg, '#sheet [data-res="away"]');
    await pg.click('[data-fol="1"]'); await pg.waitForTimeout(500);
    s = await state(pg, k1);
    ok(s.visits.join() === 'away' && s.fol === 'me', 'KN-10e 集合住宅：「留守」長押し →「再訪問する」→ 留守＋再訪問', s);
    await pg.evaluate(() => closeSheet());

    /* ---------- KN-14 閉じたあとに暗さが残らない（C-1） ---------- */
    h = await setupHouse(pg, 12);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await long(pg, '[data-res="met"]');
    await pg.click('[data-fol="0"]'); await pg.waitForTimeout(300);
    const h2 = await setupHouse(pg, 13);
    await pg.evaluate(hid => openTarget(hid, ''), h2.hid);
    const st14 = await pg.evaluate(() => { const S = document.getElementById('sheet'); return { asking: S.classList.contains('asking'), onclick: !!S.onclick, inert: !!S.querySelector('#sheetBody [inert]'), op: getComputedStyle(S.querySelector('.choice.c-away')).opacity }; });
    ok(!st14.asking && !st14.onclick && !st14.inert && st14.op === '1', 'KN-14a 「今回は記録だけ」のあとに別の家を開く → 暗くない・枠の外の受け付けなし', st14);
    await pg.evaluate(() => closeSheet());
    h = await setupHouse(pg, 14);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await long(pg, '[data-res="away"]');
    await pg.click('[data-fol="1"]'); await pg.waitForTimeout(500);
    const st14b = await pg.evaluate(() => { const S = document.getElementById('sheet'); const ta = S.querySelector('textarea'); return { open: !S.hidden, asking: S.classList.contains('asking'), ta: !!ta, pe: ta ? getComputedStyle(ta.closest('#sheetBody > *')).pointerEvents : '' }; });
    ok(st14b.open && !st14b.asking && st14b.ta && st14b.pe !== 'none', 'KN-14b 「留守」→「再訪問する」のメモの画面が暗くない・書ける', st14b);
    await pg.evaluate(() => closeSheet());

    /* ---------- KN-15 タッチ（CDP の touch）---------- */
    for (const w of [390, 1280]) {
      const tctx = await browser.newContext({ viewport: { width: w, height: w > 800 ? 1180 : 844 }, hasTouch: true, isMobile: w < 800, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
      await tctx.route(/cyberjapandata|gsi\.go\.jp|fonts\.googleapis|fonts\.gstatic|script\.google|open-meteo/, r => r.abort());
      const tp = await tctx.newPage();
      tp.on('pageerror', e => errs.push(`touch/${w}: ${String(e && e.message || e).slice(0, 200)}`));
      await tp.goto(`http://127.0.0.1:${portJa}/index.html`, { waitUntil: 'load' });
      await tp.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof bindResultPress === 'function', null, { timeout: 30000 });
      await tp.waitForTimeout(1000);
      await tp.evaluate(() => { document.querySelectorAll('.splash,#splash').forEach(e => e.remove()); const n = document.getElementById('news'); if (n) n.hidden = true; try { closeHello(true); } catch (e) {} try { closeSheet(); } catch (e) {} UI.mode = 'detail'; UI.fFollow = 'on'; UI.hello = 'off'; applyUi(); const hl = document.getElementById('hello'); if (hl) hl.remove(); });
      const cdp = await tctx.newCDPSession(tp);
      const touch = async (sel, ms) => {
        const bb = await tp.locator(sel).first().boundingBox();
        const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await tp.waitForTimeout(ms);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await tp.waitForTimeout(400);
      };
      // 地図を出して、家の画面を開く。下に地図がある状態でふつうに押す
      const th = await setupHouse(tp, 0);
      await tp.evaluate(hid => { try { showView('map'); } catch (e) {} openTarget(hid, ''); }, th.hid);
      await tp.waitForTimeout(300);
      await touch('[data-res="met"]', 80);
      let ts = await state(tp, th.k);
      const title15 = ts.title;
      ok(!ts.open && ts.visits.join() === 'met', `KN-15a タッチ（${w}）：ふつうに押す → 記録だけ・画面が閉じる。下の地図に click が抜けて別の画面が開かない`, { ts, title15 });
      if (w === 390) { // I-B：押した直後（約200ms）に「取り消す」をタッチしても効く
        const thb = await setupHouse(tp, 2);
        await tp.evaluate(hid => openTarget(hid, ''), thb.hid);
        const bbA = await tp.locator('[data-res="away"]').boundingBox();
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bbA.x + 30, y: bbA.y + 30 }] });
        await tp.waitForTimeout(60);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await tp.waitForTimeout(200);
        const ub = await tp.locator('#toast button.tact, #nextPanel #npUndo').first().boundingBox();
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: ub.x + ub.width / 2, y: ub.y + ub.height / 2 }] });
        await tp.waitForTimeout(60);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await tp.waitForTimeout(400);
        ts = await state(tp, thb.k);
        ok(ts.visits.length === 0, 'KN-18b タッチ：押した直後の「取り消す」が効く（空振りしない）', ts);
      }
      // 長押し：離したあとの click で質問が消えたり「再訪問する」が押されたりしない
      const th2 = await setupHouse(tp, 1);
      await tp.evaluate(hid => openTarget(hid, ''), th2.hid);
      await touch('[data-res="met"]', 900);
      ts = await state(tp, th2.k);
      ok(ts.open && ts.asking && ts.ask && !ts.memo && ts.visits.length === 0, `KN-15b タッチ（${w}）：長押しして離す → 質問が残る・勝手に進まない・記録しない`, ts);
      // そのあと枠の中の「今回は記録だけ」はふつうに押せる
      await touch('[data-fol="0"]', 80);
      ts = await state(tp, th2.k);
      ok(!ts.open && ts.visits.join() === 'met', `KN-15c タッチ（${w}）：質問のあと「今回は記録だけ」を押せる`, ts);
      // 集合住宅でも長押しの質問が残る（C-3 で消えていた）
      const ta = await setupApt(tp);
      await tp.evaluate(({ hid, u }) => openAptSeq(hid, u), { hid: ta.hid, u: ta.units[0] });
      await touch('#sheet [data-res="away"]', 900);
      ts = await state(tp, `${ta.hid}|${ta.units[0]}`);
      ok(ts.open && ts.asking && ts.ask && ts.visits.length === 0, `KN-15d タッチ（${w}）：集合住宅でも長押しの質問が残る`, ts);
      await tctx.close();
    }

    /* ---------- KN-16 二世帯住宅（naoshi.js openDuplex） ---------- */
    const du = await pg.evaluate(() => {
      const my = me().id;
      const h = D().houses.find(x => x.units && x.units.length >= 3 && x.terrId && terrById(x.terrId) && !x.prov && !x.units.some(u => D().dnc[K(x.id, u)]));
      h.type = 'apt'; h.mu = 'ud'; h.units = ['上', '下']; delete h.ul; delete h.uk;
      const t = terrById(h.terrId); t.holder = my; t.lentAt = new Date(Date.now() - 864e5).toISOString(); t.group = null; delete t.parts;
      D().visits = D().visits.filter(v => v.houseId !== h.id);
      h.units.forEach(u => delete D().follows[K(h.id, u)]);
      if (typeof buildIndex === 'function') buildIndex(); renderAll();
      return { hid: h.id, dup: isDuplex(h) };
    });
    ok(du.dup, 'KN-16a 二世帯住宅を用意', du);
    await pg.evaluate(hid => openAptSeq(hid, '上'), du.hid);
    const dupUi = await pg.evaluate(() => !!document.querySelector('#sheet .dupx') && !!document.querySelector('#sheet [data-res="met"]'));
    ok(dupUi, 'KN-16b 二世帯住宅の画面に会えた・留守のボタン', dupUi);
    await tap(pg, '#sheet [data-res="met"]');
    s = await state(pg, `${du.hid}|上`);
    const sel = await pg.evaluate(() => (document.querySelector('#sheet .du.sel b') || {}).textContent || '');
    ok(s.open && s.visits.join() === 'met' && !s.fol && sel.startsWith('上'), 'KN-16c 二世帯：「会えた」を押す → 記録して同じ世帯のまま（2026.13.246）', { s, sel });
    await pg.click('#sheet .du:not(.sel)'); await pg.waitForTimeout(250);
    await long(pg, '#sheet [data-res="away"]');
    s = await state(pg, `${du.hid}|下`);
    ok(s.open && s.asking && s.askCls.includes('ask-away') && s.visits.length === 0, 'KN-16d 二世帯：長押し → 質問の枠', s);
    {
      const tb4 = await pg.locator('#sheetTitle').boundingBox();
      await pg.mouse.click(tb4.x + 10, tb4.y + 10); await pg.waitForTimeout(250);
      s = await state(pg, `${du.hid}|下`);
      ok(s.open && !s.asking && s.visits.length === 0, 'KN-16e 二世帯：枠の外 → もどる', s);
    }
    await long(pg, '#sheet [data-res="met"]');
    await pg.click('[data-fol="1"]'); await pg.waitForTimeout(250);
    s = await state(pg, `${du.hid}|下`);
    ok(s.memo && !s.asking, 'KN-16f 二世帯：「会えた」長押し →「再訪問する」→ メモの段', s);
    await pg.click('[data-memosave]'); await pg.waitForTimeout(400);
    s = await state(pg, `${du.hid}|下`);
    ok(s.visits.join() === 'met' && s.fol === 'me', 'KN-16g 二世帯：記録する → 会えた＋再訪問', s);
    await pg.evaluate(() => closeSheet());

    /* ---------- KN-17 集合住宅：留守の再訪問のあと次の部屋へ（I-1）・inert（I-2） ---------- */
    const a2 = await setupApt(pg);
    await pg.evaluate(({ hid, u }) => openAptSeq(hid, u), { hid: a2.hid, u: a2.units[0] });
    await long(pg, '#sheet [data-res="away"]');
    const inert = await pg.evaluate(() => { const b = document.getElementById('sheetBody'); const ch = [...b.children]; return { dimmedInert: ch.filter(x => !x.classList.contains('askbox')).every(x => x.inert === true), askInert: ch.find(x => x.classList.contains('askbox')).inert === true }; });
    ok(inert.dimmedInert && !inert.askInert, 'KN-17a 質問の間、暗い部分は inert（Tab で行けない）・枠は inert でない', inert);
    await pg.click('[data-fol="1"]'); await pg.waitForTimeout(500);
    s = await state(pg, `${a2.hid}|${a2.units[0]}`);
    const memo17 = await pg.evaluate(() => !!document.querySelector('#sheet textarea#memoText'));
    ok(s.visits.join() === 'away' && s.fol === 'me' && memo17, 'KN-17b 集合住宅：「留守」→「再訪問する」→ 留守＋再訪問＋メモの画面', { s, memo17 });
    await pg.click('#memoBack'); await pg.waitForTimeout(400);
    const after17 = await pg.evaluate(() => { const S = document.getElementById('sheet'); return { open: !S.hidden, room: (S.querySelector('.seqroom') || {}).textContent || '', asking: S.classList.contains('asking') }; });
    ok(after17.open && after17.room && !after17.asking, 'KN-17c メモを閉じると、集合住宅の続けての入力（次の部屋）にもどる', after17);
    await pg.evaluate(() => closeSheet());

    /* ---------- KN-18 再監査の直し ---------- */
    h = await setupHouse(pg, 15);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await pg.evaluate(() => document.querySelector('[data-res="met"]').click()); await pg.waitForTimeout(300);
    s = await state(pg, h.k);
    ok(!s.open && s.visits.join() === 'met', 'KN-18a click だけの操作（読み上げのダブルタップなど）でも記録できる', s);
    {
      const a3 = await setupApt(pg);
      await pg.evaluate(({ hid, u }) => openAptSeq(hid, u), { hid: a3.hid, u: a3.units[0] });
      await long(pg, '#sheet [data-res="away"]');
      await pg.click('[data-fol="1"]'); await pg.waitForTimeout(500);
      await pg.click('#sheet [data-close]'); await pg.waitForTimeout(400);
      const r18 = await pg.evaluate(() => { const S = document.getElementById('sheet'); return { open: !S.hidden, room: (S.querySelector('.seqroom') || {}).textContent || '' }; });
      ok(r18.open && r18.room.includes(a3.units[0]), 'KN-18c メモの × で閉じても、続けての入力（同じ部屋）にもどる', r18);
      // 最後の部屋
      const lastU = a3.units[a3.units.length - 1];
      await pg.evaluate(({ hid, u }) => openAptSeq(hid, u), { hid: a3.hid, u: lastU });
      await long(pg, '#sheet [data-res="away"]');
      await pg.click('[data-fol="1"]'); await pg.waitForTimeout(500);
      await pg.click('#memoBack'); await pg.waitForTimeout(400);
      const r18b = await pg.evaluate(() => { const S = document.getElementById('sheet'); return { open: !S.hidden, okmsg: (S.querySelector('.okmsg') || {}).textContent || '', room: !!S.querySelector('.seqroom') }; });
      ok(r18b.open && !r18b.okmsg && r18b.room, 'KN-18d 最後の部屋の留守→再訪問のあとも、同じ部屋の画面にもどる（2026-12-23）', r18b);
      await pg.evaluate(() => closeSheet());
    }

    /* ---------- KN-13 スペイン語・1280 ---------- */
    const es = await open(browser, portEs, 'es', errs, 1280);
    h = await setupHouse(es.pg, 0);
    await es.pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await long(es.pg, '[data-res="met"]');
    s = await state(es.pg, h.k);
    ok(s.asking && /volver/i.test(s.askText) && !/また訪ね/.test(s.askText), 'KN-13a スペイン語：質問の文が訳される', s.askText);
    const esBtns = await es.pg.evaluate(() => [...document.querySelectorAll('.askbox .btn')].map(b => b.textContent.trim()));
    ok(esBtns.length === 2 && esBtns.every(t => !/[ぁ-ん]/.test(t)), 'KN-13b スペイン語：2つのボタンが訳される', esBtns);
    await es.pg.click('[data-fol="0"]'); await es.pg.waitForTimeout(300);
    s = await state(es.pg, h.k);
    ok(!s.open && s.visits.join() === 'met', 'KN-13c 1280 幅：記録だけ', s);
    await es.ctx.close();

    ok(errs.length === 0, 'KN-13d 画面のエラーなし', errs);
  } finally {
    await browser.close(); srvJa.close(); srvEs.close();
  }
  console.log(ng ? `\nNG ${ng} 件` : '\nすべて OK');
  process.exit(ng ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
