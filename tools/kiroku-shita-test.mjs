#!/usr/bin/env node
/* =====================================================================
   家の記録の画面：拒否は「会えた」の長押しの枠に・これまでの記録などは、はじめから見せる　の試験（2026.13.210・2026-12-15）
   使い方（リポジトリのいちばん上で）：node tools/kiroku-shita-test.mjs
   必要なもの：playwright と chromium。試作モード（GAS のURLなし）で、ネットにはつながない
   KS-1  詳しく（390×844）：開いたとき、拒否のボタンはない。これまでの記録・道順・編集は、はじめから出ている（かくすバーはない・2026.13.210）
   KS-5  拒否は「会えた」の長押しの枠の中（いちばん下）。押すと拒否の確認（申し出）の画面へ。「留守」の長押しの枠には出ない
   KS-6  長押し：質問の枠が出る（ほかは暗い）・枠の外でもどる。ふつうに「留守」→ 記録だけ
   KS-8  かんたんモード：拒否のボタンはなく、前回・閉じるは出ている。拒否は「会えた」の長押しの枠から
   KS-9  記録を見る画面（review）はかくさない。集合住宅の続けて入力も、拒否は「会えた」の長押しの枠に（2026-12-23）
   KS-10 最近会えた家：「とばしてかまいません」はボタンの上に出る
   KS-12 スペイン語・大きい文字（375×667）：はみ出さない・画面のエラーなし
   KS-14 仮の家：「仮の家です」の注意が出る
   KS-17 再訪問を使わない設定：「会えた」の長押しで「「会えた」で記録する／拒否」の枠。「留守」の長押しは今までどおり記録だけ
   KS-18 係が開いた「訪問しない家」（外国語など）：「会えた」の長押しで、再訪問なし・拒否ありの枠
   KS-19 大きい文字・375×667：長押しの枠は画面の中まで動く（拒否が画面の外に切れない）。会えたには「長押しで…」の説明（読み上げ）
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

async function open(browser, port, lang, errs, { width = 390, height = 844, simple = false, touch = false, big = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  await ctx.route(/cyberjapandata|gsi\.go\.jp|fonts\.googleapis|fonts\.gstatic|script\.google|open-meteo/, r => r.abort());
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(`${lang}/${width}/${simple ? 'simple' : 'detail'}: ${String(e && e.message || e).slice(0, 200)}`));
  await pg.goto(`http://127.0.0.1:${port}/index.html?lang=${lang}`, { waitUntil: 'load' });
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openTarget === 'function' && typeof bindResultPress === 'function', null, { timeout: 30000 });
  await pg.waitForTimeout(1000);
  await pg.evaluate(([simple, big]) => {
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    try { closeSheet(); } catch (e) { /* なにもしない */ }
    UI.mode = simple ? 'simple' : 'detail'; UI.fFollow = 'on'; UI.hello = 'off';
    if (big) UI.pct = 160;
    applyUi();
    const hl = document.getElementById('hello'); if (hl) hl.remove();
  }, [simple, big]);
  return { ctx, pg };
}

/* 一戸建て（区域あり・拒否でない）を1つえらび、自分が受け取っている区域にして、記録を消す。withHist：留守の記録を2つ入れる */
async function setupHouse(pg, skip = 0, withHist = true) {
  return pg.evaluate(([skip, withHist]) => {
    const my = me().id;
    const hs = D().houses.filter(x => x.type !== 'apt' && !(x.units && x.units.length) && x.terrId && terrById(x.terrId) && !x.prov &&
      !Object.keys(D().dnc).some(k => k.indexOf(x.id + '|') === 0));
    const h = hs[skip], k = K(h.id, ''), t = terrById(h.terrId);
    t.holder = my; t.lentAt = new Date(Date.now() - 864e5).toISOString(); t.group = null;
    D().visits = D().visits.filter(v => v.houseId !== h.id);
    delete D().follows[k];
    if (withHist) [20, 40].forEach((d, i) => D().visits.push({ id: 'ks' + skip + i, houseId: h.id, unit: '', result: 'away', at: new Date(Date.now() - d * 864e5).toISOString(), by: my }));
    D().visits.sort((a, b) => (a.at < b.at ? 1 : -1));
    if (typeof buildIndex === 'function') buildIndex();
    renderAll();
    return { hid: h.id, k };
  }, [skip, withHist]);
}
const state = (pg, k) => pg.evaluate(k => {
  const S = document.getElementById('sheet');
  const vis = sel => { const e = S.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const m = S.querySelector('[data-res="met"]'), r = m ? m.getBoundingClientRect() : null;
  return {
    open: !S.hidden, peek: S.classList.contains('peek'), asking: S.classList.contains('asking'),
    bar: vis('.recmorebar'), ref: vis('.refbtn'), hist: vis('ul.history') || vis('h3.sub'), nav: !!S.querySelector('.recmore') && vis('.recmore'),
    metBottom: r ? Math.round(r.bottom) : null, vh: innerHeight, ask: vis('.askbox'),
    visits: D().visits.filter(v => K(v.houseId, v.unit) === k).map(v => v.result),
    active: document.activeElement && (document.activeElement.className || document.activeElement.tagName),
    step: (S.querySelector('.refhead, .refask, [data-refok]') ? 'dnc' : ''),
    xOverflow: S.scrollWidth > S.clientWidth + 1, text: [...S.querySelectorAll('#sheetBody *')].length ? (() => { const c = S.cloneNode(true); c.querySelectorAll('.vh').forEach(e => e.remove()); return c.textContent; })() : S.textContent
  };
}, k);
async function press(pg, sel, ms) {
  const bb = await pg.locator(sel).first().boundingBox();
  await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await pg.mouse.down();
  if (ms) await pg.waitForTimeout(ms);
  await pg.mouse.up();
  await pg.waitForTimeout(300);
}

async function main() {
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const errs = [];
  const srvJa = await serve('ja'), portJa = srvJa.address().port;
  const srvEs = await serve('es'), portEs = srvEs.address().port;
  try {
    const { ctx, pg } = await open(browser, portJa, 'ja', errs);

    /* ---------- KS-1 ---------- */
    let h = await setupHouse(pg, 0);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    let s = await state(pg, h.k);
    ok(s.open && !s.peek && !s.bar && !s.ref && s.hist, 'KS-1a 開いたとき：拒否のボタンはなく、これまでの記録ははじめから出ている（かくすバーなし）', s);
    ok(!/拒否/.test(s.text) && /Googleマップで道順を見る/.test(s.text) && /この家を編集/.test(s.text), 'KS-1b 道順・この家を編集も出ている・「拒否」の文字なし', s.text.slice(0, 300));

    /* ---------- KS-5 ---------- */
    await pg.evaluate(() => closeSheet());
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await press(pg, '[data-res="away"]', 850);
    s = await state(pg, h.k);
    const awayRef = await pg.evaluate(() => !!document.querySelector('#sheet .askbox .refbtn'));
    ok(s.ask && !awayRef && s.visits.length === 2, 'KS-5a 「留守」の長押しの枠には、拒否は出ない', { s, awayRef });
    await pg.evaluate(() => { const S = document.getElementById('sheet'); S.querySelector('.sheet-head').click(); });
    await pg.waitForTimeout(300);
    await press(pg, '[data-res="met"]', 850);
    const metBox = await pg.evaluate(() => { const a = document.querySelector('#sheet .askbox'); return a ? { btns: [...a.querySelectorAll('button')].map(b => b.dataset.fol || b.dataset.int), refVis: !!a.querySelector('.refbtn') && a.querySelector('.refbtn').getBoundingClientRect().bottom <= innerHeight } : null; });
    ok(metBox && metBox.btns.join() === '1,0,拒否' && metBox.refVis, 'KS-5b 「会えた」の長押し：再訪問する・今回は記録だけ・拒否（いちばん下・画面の中）', metBox);
    await press(pg, '#sheet .askbox .refbtn', 60);
    s = await state(pg, h.k);
    ok(s.open && s.step === 'dnc' && !s.asking && s.visits.length === 2, 'KS-5c 枠の「拒否」→ 拒否の確認（申し出）の画面へ（まだ記録しない）', s);
    await pg.locator('#sheet [data-back]').first().click(); await pg.waitForTimeout(250);
    s = await state(pg, h.k);
    ok(s.open && !s.ask && !s.asking, 'KS-5d 確認の画面の「まちがえた」→ 結果の選択にもどる', s);

    /* ---------- KS-6 ---------- */
    h = await setupHouse(pg, 2);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await press(pg, '[data-res="met"]', 850);
    s = await state(pg, h.k);
    ok(s.asking && s.ask && s.visits.length === 2, 'KS-6a 長押し → 質問の枠が出る・まだ記録しない', s);
    const sb = await pg.locator('#sheet .sheet-head').boundingBox();
    await pg.mouse.click(sb.x + 40, sb.y + 10); await pg.waitForTimeout(300);
    s = await state(pg, h.k);
    ok(!s.asking && !s.ask && !s.ref && s.visits.length === 2, 'KS-6b 枠の外を押す → 記録せず、結果の選択にもどる', s);
    await press(pg, '[data-res="away"]', 60);
    s = await state(pg, h.k);
    ok(!s.open && s.visits[0] === 'away' && s.visits.length === 3, 'KS-6c 「留守」を押す → 記録だけ（今までどおり）', s);

    /* ---------- KS-17 ---------- */
    h = await setupHouse(pg, 12);
    await pg.evaluate(hid => { UI.fFollow = 'off'; applyUi(); openTarget(hid, ''); }, h.hid);
    await press(pg, '[data-res="met"]', 850);
    const nf = await pg.evaluate(() => { const a = document.querySelector('#sheet .askbox'); return a ? { q: a.querySelector('.q').textContent, btns: [...a.querySelectorAll('button')].map(b => b.dataset.fol || b.dataset.int) } : null; });
    s = await state(pg, h.k);
    ok(nf && /「会えた」で記録しますか/.test(nf.q) && nf.btns.join() === 'm,拒否' && s.visits.length === 2, 'KS-17a 再訪問を使わない設定：「会えた」の長押し →「「会えた」で記録する／拒否」の枠（まだ記録しない）', { nf, s });
    await press(pg, '#sheet .askbox [data-fol="m"]', 60);
    s = await state(pg, h.k);
    ok(!s.open && s.visits.includes('met') && s.visits.length === 3, 'KS-17b 「「会えた」で記録する」→ 会えたを記録', s);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await press(pg, '[data-res="away"]', 850);
    s = await state(pg, h.k);
    ok(!s.open && s.visits.filter(v => v === 'away').length === 3, 'KS-17c 再訪問を使わない設定：「留守」の長押しは、今までどおりすぐ記録だけ', s);
    await pg.evaluate(() => { UI.fFollow = 'on'; applyUi(); });

    /* ---------- KS-18 ---------- */
    h = await setupHouse(pg, 13);
    const adm = await pg.evaluate(hid => { window.__role = me().role; me().role = 'admin'; const k = K(hid, ''); D().dnc[k] = { q: 1, lg: 'en' }; if (typeof buildIndex === 'function') buildIndex(); openTarget(hid, ''); return { admin: isAdmin(), skip: isSkipV(D().dnc[k]) }; }, h.hid);
    if (adm.admin) {
      await press(pg, '[data-res="met"]', 850);
      const sk = await pg.evaluate(() => { const a = document.querySelector('#sheet .askbox'); return a ? [...a.querySelectorAll('button')].map(b => b.dataset.fol || b.dataset.int) : null; });
      s = await state(pg, h.k);
      ok(sk && sk.join() === 'm,拒否' && s.visits.length === 2, 'KS-18 係：訪問しない家でも「会えた」の長押しで「会えた」で記録する／拒否（再訪問は出さない）', { adm, sk, s });
      await pg.evaluate(() => closeSheet());
    } else ok(true, 'KS-18 （試作の人が係でないので、とばす）', adm);
    await pg.evaluate(hid => { me().role = window.__role; delete D().dnc[K(hid, '')]; if (typeof buildIndex === 'function') buildIndex(); }, h.hid);

    /* ---------- KS-9 ---------- */
    h = await setupHouse(pg, 3);
    await pg.evaluate(hid => openTarget(hid, '', false, true), h.hid);
    s = await state(pg, h.k);
    ok(s.hist && !s.bar, 'KS-9a 記録を見る画面（review）はかくさない', s);
    await pg.evaluate(() => closeSheet());
    const apt = await pg.evaluate(() => {
      const h = D().houses.find(x => x.units && x.units.length >= 3 && x.terrId && terrById(x.terrId) && !x.prov && !x.units.some(u => D().dnc[K(x.id, u)]));
      const t = terrById(h.terrId); t.holder = me().id; t.lentAt = new Date(Date.now() - 864e5).toISOString(); t.group = null; delete t.parts;
      renderAll(); openAptSeq(h.id, h.units[0]); return K(h.id, h.units[0]);
    });
    const room = () => pg.evaluate(() => { const b = document.querySelector('#sheet .seqroom b'); return b ? b.textContent : ''; });
    await pg.evaluate(() => { UI.fFollow = 'on'; applyUi(); });
    await pg.evaluate(k => { const [hid, u] = k.split('|'); openAptSeq(hid, u); }, apt);
    s = await state(pg, apt);
    const r0 = await room();
    ok(!s.ref && !/押すと次の部屋へ/.test(s.text) && !s.xOverflow, 'KS-9b 集合住宅の続けて入力：拒否のボタンも「押すと次の部屋へ」の字もない（2026-12-23）', s);
    await press(pg, '[data-res="met"]', 850);
    const aptBox = await pg.evaluate(() => { const a = document.querySelector('#sheet .askbox'); return a ? { btns: [...a.querySelectorAll('button')].map(b => b.dataset.fol || b.dataset.int) } : null; });
    s = await state(pg, apt);
    ok(aptBox && aptBox.btns.join() === '1,0,拒否' && s.asking && s.visits.length === 3, 'KS-9c 集合住宅：「会えた」の長押し → 再訪問する・今回は記録だけ・拒否（まだ記録しない）', { aptBox, s });
    await press(pg, '#sheet .askbox .refbtn', 60);
    s = await state(pg, apt);
    ok(s.open && s.step === 'dnc' && !s.asking && s.visits.length === 3 && await room() === r0, 'KS-9d 集合住宅：枠の「拒否」→ 同じ部屋の拒否の確認の画面へ（まだ記録しない）', s);
    await pg.locator('#sheet [data-back]').first().click(); await pg.waitForTimeout(250);
    s = await state(pg, apt);
    ok(s.open && !s.ask && !s.ref && await room() === r0, 'KS-9e 確認の画面の「まちがえた」→ 同じ部屋の結果の選択にもどる', s);
    await press(pg, '[data-res="away"]', 850);
    const awayRef2 = await pg.evaluate(() => !!document.querySelector('#sheet .askbox .refbtn'));
    ok(!awayRef2, 'KS-9f 集合住宅：「留守」の長押しの枠には、拒否は出ない', { awayRef2 });
    await pg.evaluate(() => { const S = document.getElementById('sheet'); S.querySelector('.sheet-head').click(); });
    await pg.waitForTimeout(300);
    await pg.evaluate(() => { UI.fFollow = 'off'; applyUi(); });
    await pg.evaluate(k => { const [hid, u] = k.split('|'); openAptSeq(hid, u); }, apt);
    await press(pg, '[data-res="met"]', 850);
    const nf2 = await pg.evaluate(() => { const a = document.querySelector('#sheet .askbox'); return a ? [...a.querySelectorAll('button')].map(b => b.dataset.fol || b.dataset.int).join() : ''; });
    ok(nf2 === 'm,拒否', 'KS-9g 集合住宅・再訪問を使わない設定：「会えた」の長押し →「「会えた」で記録する／拒否」', nf2);
    await press(pg, '#sheet .askbox [data-fol="m"]', 60);
    s = await state(pg, apt);
    ok(s.open && s.visits.filter(x => x === 'met').length === 2 && s.visits.length === 4 && await room() === r0, 'KS-9h 「「会えた」で記録する」→ 会えたを記録（ふつうに押したのと同じ。同じ部屋のまま）', { s, r: await room() });
    await pg.evaluate(() => { UI.fFollow = 'on'; applyUi(); closeSheet(); });

    /* ---------- KS-9i〜l 監査の直し（同じ部屋に残るようになったため） ---------- */
    await pg.waitForTimeout(1600);
    await pg.evaluate(k => { const [hid, u] = k.split('|'); D().visits = D().visits.filter(v => K(v.houseId, v.unit) !== k); if (typeof buildIndex === 'function') buildIndex(); openAptSeq(hid, u); }, apt);
    await press(pg, '[data-res="away"]', 60);
    await press(pg, '[data-res="away"]', 60);
    s = await state(pg, apt);
    ok(s.open && s.visits.length === 1 && await room() === r0, 'KS-9i 記録した直後の二度押しは受けない（1件だけ）', s);
    const tst = await pg.evaluate(() => { const t = document.getElementById('toast'); return { hidden: t.hidden, html: t.innerHTML.slice(0, 200) }; });
    if (tst.hidden || !/tact/.test(tst.html)) console.log('toast', tst);
    await pg.evaluate(() => document.querySelector('#toast button.tact').click()); await pg.waitForTimeout(400);
    s = await state(pg, apt);
    ok(s.open && s.visits.length === 0 && await room() === r0, 'KS-9j 「取り消す」→ 記録は消え、同じ部屋の画面にもどる', s);
    await pg.evaluate(() => closeSheet());
    // 背の高い建物（40部屋・10階）：記録したあと、今の階の部屋のボタンと「会えた」が両方見える
    const tall = await pg.evaluate(() => {
      const h = D().houses.find(x => x.units && x.units.length >= 3 && x.terrId && terrById(x.terrId) && !x.prov);
      const us = []; for (let f = 1; f <= 10; f++) for (let r = 1; r <= 4; r++) us.push(String(f * 100 + r));
      h.units = us; delete h.ul; delete h.uk; D().visits = D().visits.filter(v => v.houseId !== h.id); if (typeof buildIndex === 'function') buildIndex();
      openAptSeq(h.id, '502'); return K(h.id, '502');
    });
    for (let i = 0; i < 2; i++) { await press(pg, '[data-res="met"]', 60); await pg.waitForTimeout(1600); }
    const vis = await pg.evaluate(() => {
      const S = document.getElementById('sheet'), sr = S.getBoundingClientRect(), inV = e => { if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= sr.top - 1 && r.bottom <= sr.bottom + 1; };
      return { cur: inV(S.querySelector('.uchip.cur')), next: inV(S.querySelector('[data-jump]:not(.cur)') && [...S.querySelectorAll('.uchip')].find(b => b.textContent.includes('503'))), met: inV(S.querySelector('[data-res="met"]')) };
    });
    ok(vis.cur && vis.next && vis.met, 'KS-9k 40部屋の建物：記録したあとも、今の階の部屋のボタン（503）と「会えた」が画面に入っている', vis);
    // 全部の部屋に記録 → 「すべての部屋に緑のチェック」
    const done = await pg.evaluate(k => {
      const [hid] = k.split('|'), h = houseById(hid);
      h.units.forEach((u, i) => D().visits.push({ id: 'ksall' + i, houseId: hid, unit: u, result: 'away', at: new Date().toISOString(), by: me().id }));
      if (typeof buildIndex === 'function') buildIndex(); openAptSeq(hid, '502');
      const m = document.querySelector('#sheet .okmsg'); return m ? m.textContent : '';
    }, tall);
    ok(/すべての部屋に緑のチェック/.test(done) && await pg.$('#sheet [data-res="met"]'), 'KS-9l 全部の部屋を記録 →「すべての部屋に緑のチェックがつきました」（部屋の入力もできる）', done);
    await pg.evaluate(() => closeSheet());

    /* ---------- KS-10 ---------- */
    h = await setupHouse(pg, 4, false);
    await pg.evaluate(hid => {
      D().visits.unshift({ id: 'ksm', houseId: hid, unit: '', result: 'met', at: new Date(Date.now() - 3 * 864e5).toISOString(), by: 'someone-else' });
      if (typeof buildIndex === 'function') buildIndex();
      openTarget(hid, '');
    }, h.hid);
    const rm = await pg.evaluate(() => {
      const S = document.getElementById('sheet'), n = [...S.querySelectorAll('.notice')].find(e => /とばしてかまいません/.test(e.textContent));
      if (!n) return { found: false };
      const r = n.getBoundingClientRect(), b = S.querySelector('[data-res="met"]').getBoundingClientRect();
      return { found: true, shown: r.height > 0, above: r.bottom <= b.top, inMore: !!n.closest('.recmore') };
    });
    ok(rm.found && rm.shown && rm.above, 'KS-10 最近会えた家：「とばしてかまいません」はボタンの上に出る', rm);
    await pg.evaluate(() => closeSheet());

    /* ---------- KS-14（監査 2）：仮の家の注意は、かくさない ---------- */
    h = await setupHouse(pg, 10, false);
    await pg.evaluate(hid => { houseById(hid).prov = true; openTarget(hid, ''); }, h.hid);
    const prov = await pg.evaluate(() => { const n = [...document.querySelectorAll('#sheet .notice.warn')].find(e => /仮の家/.test(e.textContent)); return n ? { shown: n.getBoundingClientRect().height > 0, inMore: !!n.closest('.recmore') } : null; });
    s = await state(pg, h.k);
    ok(prov && prov.shown, 'KS-14 仮の家：「仮の家です」の注意が出る', { prov, s });
    await pg.evaluate(hid => { delete houseById(hid).prov; closeSheet(); }, h.hid);

    await ctx.close();

    /* ---------- KS-8（かんたんモード） ---------- */
    {
      const { ctx: c3, pg: p3 } = await open(browser, portJa, 'ja', errs, { simple: true });
      const th = await setupHouse(p3, 7);
      await p3.evaluate(hid => openTarget(hid, ''), th.hid);
      let ps = await state(p3, th.k);
      const closeVis = await p3.evaluate(() => { const b = document.querySelector('#sheet [data-close].btn'); return !!b && b.getBoundingClientRect().height > 0; });
      ok(!ps.peek && !ps.bar && !ps.ref && closeVis && /前回/.test(ps.text) && !/拒否/.test(ps.text), 'KS-8a かんたん：拒否のボタンはなく、前回・閉じるは出ている', { ps, closeVis });
      await press(p3, '[data-res="met"]', 850);
      await press(p3, '#sheet .askbox .refbtn', 60);
      ps = await state(p3, th.k);
      ok(ps.step === 'dnc' && ps.visits.length === 2, 'KS-8d かんたん：「会えた」の長押し →「拒否」→ 確認（申し出）の画面へ', ps);
      await p3.evaluate(() => closeSheet());
      await p3.evaluate(hid => openTarget(hid, ''), th.hid);
      await press(p3, '[data-res="met"]', 60);
      ps = await state(p3, th.k);
      ok(ps.visits.length === 3 && ps.visits.includes('met') && !ps.open, 'KS-8e かんたん：「会えた」→ 記録', ps);
      await c3.close();
    }

    /* ---------- KS-12（スペイン語・大きい文字・375×667） ---------- */
    for (const [lang, port, big] of [['es', portEs, false], ['ja', portJa, true], ['es', portEs, true]]) {
      const { ctx: c4, pg: p4 } = await open(browser, port, lang, errs, { width: 375, height: 667, big });
      const th = await setupHouse(p4, 8);
      await p4.evaluate(hid => openTarget(hid, ''), th.hid);
      let ps = await state(p4, th.k);
      ok(!ps.xOverflow && !ps.ref && ps.metBottom <= ps.vh, `KS-12 ${lang}${big ? '・大きい文字' : ''}（375×667）：はみ出さない・会えた・留守が画面に入る`, ps);
      if (process.env.SHOT) await p4.screenshot({ path: `/tmp/ks-${lang}${big ? '-big' : ''}.png` });
      const desc = await p4.evaluate(() => { const b = document.querySelector('#sheet [data-res="met"]'), id = b.getAttribute('aria-describedby'); return id && document.getElementById(id) ? document.getElementById(id).textContent : ''; });
      ok(desc && (lang === 'ja' ? /長押し/.test(desc) : !/[ぁ-んァ-ン一-龥]/.test(desc)), `KS-19a ${lang}${big ? '・大きい文字' : ''}：会えたの読み上げの説明「${desc}」`, desc);
      await press(p4, '[data-res="met"]', 850);
      const fit = await p4.evaluate(() => { const r = document.querySelector('#sheet .askbox .refbtn').getBoundingClientRect(), q = document.querySelector('#sheet .askbox .q').getBoundingClientRect(); return { refBottom: Math.round(r.bottom), qTop: Math.round(q.top), vh: innerHeight }; });
      ok(fit.refBottom <= fit.vh || fit.qTop >= 0 && fit.qTop < fit.vh / 2, `KS-19b ${lang}${big ? '・大きい文字' : ''}（375×667）：長押しの枠が画面の中に動く`, fit);
      if (process.env.SHOT) await p4.screenshot({ path: `/tmp/ks-ask-${lang}${big ? '-big' : ''}.png` });
      await c4.close();
    }
  } finally {
    srvJa.close(); srvEs.close();
    await browser.close();
  }
  ok(errs.length === 0, '画面のエラーなし', errs);
  console.log(ng ? `\nNG ${ng}件` : '\nすべてOK');
  process.exit(ng ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
