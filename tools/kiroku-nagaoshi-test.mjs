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
   KN-7  再訪問を使わない設定：長押しでも、すぐ記録だけ
   KN-8  自分の再訪問の家：「会えた」はメモの画面へ（今までどおり）
   KN-9  かんたんモード：押すと記録だけ・長押しで質問・枠の外でもどる
   KN-10 集合住宅の続けて入力：押すと記録して次の部屋へ・長押しで質問・「再訪問する」で留守＋再訪問
   KN-11 指が動いたら取り消し（押したまま 12px 以上動かして離す → 記録しない）
   KN-12 キーボード：Enter で記録
   KN-13 スペイン語：質問の文が訳される。1280 幅。画面のエラーなし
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
    const dimmed = await pg.evaluate(() => { const S = document.getElementById('sheet'); const r = getComputedStyle(S.querySelector('.refbtn')); const a = getComputedStyle(S.querySelector('.askbox')); return { ref: r.opacity, refPe: r.pointerEvents, ask: a.opacity }; });
    ok(Number(dimmed.ref) < 0.5 && dimmed.refPe === 'none' && Number(dimmed.ask) === 1, 'KN-3c 拒否のボタンは暗く押せない・枠は明るい', dimmed);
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
    ok(!s.open && s.visits.join() === 'met' && !s.fol, 'KN-7 再訪問を使わない設定：長押しでも すぐ記録だけ', s);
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
    ok(s.open && s.memo && !s.ask, 'KN-8b 自分の再訪問の家：長押しでも質問は出ず、メモの画面', s);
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
    const simpleUi = await pg.evaluate(() => document.body.classList.contains('simple') && !!document.querySelector('#sheet [data-close].btn'));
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
    ok(s.open && s.visits.join() === 'met' && !s.fol && room1 && room1 !== room0, 'KN-10a 集合住宅：「会えた」を押す → 記録して次の部屋へ', { s, room0, room1 });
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
