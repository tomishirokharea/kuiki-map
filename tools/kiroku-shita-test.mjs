#!/usr/bin/env node
/* =====================================================================
   家の記録の画面：会えた・留守を画面の下に・拒否などは上にスワイプで出す　の試験（2026.13.208・2026-12-15）
   使い方（リポジトリのいちばん上で）：node tools/kiroku-shita-test.mjs
   必要なもの：playwright と chromium。試作モード（GAS のURLなし）で、ネットにはつながない
   KS-1  詳しく（390×844）：開いたとき、拒否のボタンはなく、これまでの記録・道順も出ていない。会えた・留守は画面の下（下から3分の1の中）
   KS-2  下のバー「これまでの記録など」を押す → 全部出る・バーは消える・出した部分に移る。拒否のボタンはここにも出ない
   KS-3  タッチで上にスワイプ → 全部出る。「会えた」の上から始めても記録しない
   KS-4  パソコン（1280）：ホイールを下に回す → 全部出る
   KS-5  拒否は「会えた」の長押しの枠の中（いちばん下）。押すと拒否の確認（申し出）の画面へ。「留守」の長押しの枠には出ない
   KS-17 再訪問を使わない設定：「会えた」の長押しで「「会えた」で記録する／拒否」の枠。「留守」の長押しは今までどおり記録だけ
   KS-6  かくしたままの長押し：質問の枠が出る（ほかは暗い）・枠の外でもどると、またかくれた形
   KS-7  出したあと描き直しても（くわしく表示）出したまま。閉じて開き直すと、またかくれる
   KS-8  かんたんモード：前回・閉じるはかくれ、バー「前回の記録」で出る。拒否は「会えた」の長押しの枠から
   KS-9  記録を見る画面（review）・集合住宅の続けて入力は、今までどおり（かくさない）
   KS-10 最近会えた家：「とばしてかまいません」は、かくさずボタンの上に出る
   KS-11 下にスワイプで閉じる（かくしたまま）は今までどおり
   KS-12 スペイン語・大きい文字（375×667）：はみ出さない・画面のエラーなし
   KS-18 係が開いた「訪問しない家」（外国語など）：「会えた」の長押しで、再訪問なし・拒否ありの枠（前は画面に拒否があった・監査2 M1）
   KS-19 大きい文字・375×667：長押しの枠は画面の中まで動く（拒否が画面の外に切れない・監査2 M2）。会えたには「長押しで…」の説明（読み上げ）
   KS-13〜16（監査の直し）バーを2回たたいても下のボタンを押さない・仮の家の注意はかくさない・短い上スワイプで記録しない・質問の間は出さない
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
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openTarget === 'function' && typeof bindPeek === 'function', null, { timeout: 30000 });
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
    ok(s.open && s.peek && s.bar && !s.ref && !s.hist && !s.nav, 'KS-1a 開いたとき：拒否のボタンはなく、これまでの記録はかくれていて、下のバーだけ出る', s);
    ok(s.metBottom > s.vh * 2 / 3 && s.metBottom <= s.vh, `KS-1b 会えた・留守は画面の下（ボタンの下の端 ${s.metBottom} / ${s.vh}）`, s);
    ok(s.text.includes('これまでの記録など') && !/拒否/.test(s.text), 'KS-1c バーの文字「これまでの記録など」・画面に「拒否」の文字なし', s.text.slice(0, 200));
    const aria0 = await pg.getAttribute('.recmorebar', 'aria-expanded');
    ok(aria0 === 'false', 'KS-1d バーは aria-expanded=false', aria0);

    /* ---------- KS-2 ---------- */
    await press(pg, '.recmorebar', 60); await pg.waitForTimeout(300); // 出した直後（0.35秒）は押せないため
    s = await state(pg, h.k);
    ok(!s.peek && !s.bar && !s.ref && s.hist && s.visits.length === 2, 'KS-2a バーを押す → これまでの記録が出る（拒否は出ない・記録はしない）', s);
    ok(s.active && !/sheet-open|f-follow/.test(s.active), 'KS-2b 出したあと、出した部分のボタンに移る（キーボード・読み上げ）', s.active);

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
    ok(s.open && s.peek && !s.ask && !s.asking, 'KS-5d 確認の画面の「まちがえた」→ 結果の選択（かくれた形）にもどる', s);

    /* ---------- KS-7 ---------- */
    h = await setupHouse(pg, 1);
    await pg.evaluate(hid => {
      const k = K(hid, ''); const v = D().visits.find(x => K(x.houseId, x.unit) === k); v.result = 'met'; v.age = '若い'; v.interest = 'あり';
      if (typeof buildIndex === 'function') buildIndex();
      openTarget(hid, '');
    }, h.hid);
    await press(pg, '.recmorebar', 60);
    const hasDetail = await pg.locator('#shDetail').count();
    if (hasDetail) {
      await pg.locator('#shDetail').click(); await pg.waitForTimeout(200);
      s = await state(pg, h.k);
      ok(!s.peek && s.hist, 'KS-7a 出したあと描き直しても（くわしく表示）出したまま', s);
    } else ok(true, 'KS-7a （くわしく表示のボタンがない設定なので、とばす）');
    await pg.evaluate(() => closeSheet());
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    s = await state(pg, h.k);
    ok(s.peek && !s.hist, 'KS-7b 閉じて開き直すと、またかくれる', s);

    /* ---------- KS-6 ---------- */
    h = await setupHouse(pg, 2);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await press(pg, '[data-res="met"]', 850);
    s = await state(pg, h.k);
    ok(s.asking && s.ask && s.visits.length === 2, 'KS-6a かくしたまま長押し → 質問の枠が出る・まだ記録しない', s);
    const sb = await pg.locator('#sheet .sheet-head').boundingBox();
    await pg.mouse.click(sb.x + 40, sb.y + 10); await pg.waitForTimeout(300);
    s = await state(pg, h.k);
    ok(!s.asking && !s.ask && s.peek && !s.ref && s.visits.length === 2, 'KS-6b 枠の外を押す → 記録せず、かくれた形にもどる', s);
    await press(pg, '[data-res="away"]', 60);
    s = await state(pg, h.k);
    ok(!s.open && s.visits[0] === 'away' && s.visits.length === 3, 'KS-6c かくしたまま「留守」を押す → 記録だけ（今までどおり）', s);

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
    ok(!s.peek && s.hist && !s.bar, 'KS-9a 記録を見る画面（review）はかくさない', s);
    await pg.evaluate(() => closeSheet());
    const apt = await pg.evaluate(() => {
      const h = D().houses.find(x => x.units && x.units.length >= 3 && x.terrId && terrById(x.terrId) && !x.prov && !x.units.some(u => D().dnc[K(x.id, u)]));
      const t = terrById(h.terrId); t.holder = me().id; t.lentAt = new Date(Date.now() - 864e5).toISOString(); t.group = null; delete t.parts;
      renderAll(); openAptSeq(h.id, h.units[0]); return K(h.id, h.units[0]);
    });
    s = await state(pg, apt);
    ok(!s.peek && s.ref && !s.bar, 'KS-9b 集合住宅の続けて入力は今までどおり（拒否のボタンが出ている）', s);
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
    ok(rm.found && rm.shown && rm.above && !rm.inMore, 'KS-10 最近会えた家：「とばしてかまいません」はボタンの上に出る（かくさない）', rm);
    await pg.evaluate(() => closeSheet());

    /* ---------- KS-13（監査 1）：バーを2回たたいても、バーの場所に来たボタンを押さない ---------- */
    h = await setupHouse(pg, 9);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    const bb13 = await pg.locator('.recmorebar').boundingBox();
    const cx = bb13.x + bb13.width / 2, cy = bb13.y + bb13.height / 2;
    await pg.mouse.click(cx, cy); await pg.waitForTimeout(120); await pg.mouse.click(cx, cy); await pg.waitForTimeout(400);
    const after13 = await pg.evaluate(([hid, x, y]) => { const e = document.elementFromPoint(x, y); return { fol: !!D().follows[K(hid, '')], title: (document.getElementById('sheetTitle') || {}).textContent || '', under: e ? (e.id || e.className || e.tagName) : '' }; }, [h.hid, cx, cy]);
    s = await state(pg, h.k);
    ok(s.open && !s.peek && !after13.fol && s.visits.length === 2 && s.step === '', `KS-13 バーを2回たたく → 出るだけ（2回目でその場所のボタン「${after13.under}」を押さない）`, { s, after13 });
    await pg.evaluate(() => closeSheet());

    /* ---------- KS-14（監査 2）：仮の家の注意は、かくさない ---------- */
    h = await setupHouse(pg, 10, false);
    await pg.evaluate(hid => { houseById(hid).prov = true; openTarget(hid, ''); }, h.hid);
    const prov = await pg.evaluate(() => { const n = [...document.querySelectorAll('#sheet .notice.warn')].find(e => /仮の家/.test(e.textContent)); return n ? { shown: n.getBoundingClientRect().height > 0, inMore: !!n.closest('.recmore') } : null; });
    s = await state(pg, h.k);
    ok(s.peek && prov && prov.shown && !prov.inMore, 'KS-14 仮の家：「仮の家です」の注意は、かくさずに出る', { prov, s });
    await pg.evaluate(hid => { delete houseById(hid).prov; closeSheet(); }, h.hid);

    /* ---------- KS-16（監査 4）：長押しの質問の間は、ホイールで出さない ---------- */
    h = await setupHouse(pg, 11);
    await pg.evaluate(hid => openTarget(hid, ''), h.hid);
    await press(pg, '[data-res="met"]', 850);
    await pg.mouse.wheel(0, 200); await pg.waitForTimeout(300);
    s = await state(pg, h.k);
    ok(s.asking && s.peek, 'KS-16a 質問の間にホイール → 出さない（かくれたまま）', s);
    const sb16 = await pg.locator('#sheet .sheet-head').boundingBox();
    await pg.mouse.click(sb16.x + 40, sb16.y + 10); await pg.waitForTimeout(300);
    s = await state(pg, h.k);
    ok(!s.asking && s.peek, 'KS-16b 枠の外でもどる → かくれた形のまま', s);
    await pg.evaluate(() => closeSheet());
    await ctx.close();

    /* ---------- KS-3・KS-11（タッチ） ---------- */
    {
      const { ctx: tctx, pg: tp } = await open(browser, portJa, 'ja', errs, { touch: true });
      const cdp = await tctx.newCDPSession(tp);
      const swipe = async (x, y0, y1) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
        for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (y1 - y0) * i / 6 }] }); await tp.waitForTimeout(16); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await tp.waitForTimeout(500);
      };
      let th = await setupHouse(tp, 5);
      await tp.evaluate(hid => openTarget(hid, ''), th.hid);
      let bb = await tp.locator('[data-res="met"]').boundingBox();
      await swipe(bb.x + bb.width / 2, bb.y + bb.height / 2, bb.y + bb.height / 2 - 120);
      let ts = await state(tp, th.k);
      ok(ts.open && !ts.peek && ts.hist && ts.visits.length === 2, 'KS-3a タッチ：「会えた」の上から上にスワイプ → 全部出る・記録しない', ts);
      for (const d of [14, 20]) { // 監査 3：「会えた」の上から少しだけ上にスワイプしても記録しない（12px より短い動きは、今までどおり「押した」とみなす・KN-11）
        await tp.evaluate(() => closeSheet());
        await tp.evaluate(hid => openTarget(hid, ''), th.hid);
        bb = await tp.locator('[data-res="met"]').boundingBox();
        await swipe(bb.x + bb.width / 2, bb.y + bb.height / 2, bb.y + bb.height / 2 - d);
        ts = await state(tp, th.k);
        ok(ts.open && ts.visits.length === 2, `KS-15 タッチ：「会えた」の上から ${d}px だけ上にスワイプ → 記録しない`, ts);
      }
      await tp.evaluate(() => closeSheet());
      await tp.evaluate(hid => openTarget(hid, ''), th.hid);
      bb = await tp.locator('#sheet .sheet-head').boundingBox();
      await swipe(bb.x + 60, bb.y + 20, bb.y - 100);
      ts = await state(tp, th.k);
      ok(!ts.peek && ts.hist, 'KS-3b タッチ：見出しから上にスワイプ → 全部出る', ts);
      await tp.evaluate(() => closeSheet());
      await tp.evaluate(hid => openTarget(hid, ''), th.hid);
      bb = await tp.locator('#sheet .sheet-head').boundingBox();
      await swipe(bb.x + 60, bb.y + 20, bb.y + 220);
      ts = await state(tp, th.k);
      ok(!ts.open && ts.visits.length === 2, 'KS-11 下にスワイプ → 閉じる（記録しない）', ts);
      await tctx.close();
    }

    /* ---------- KS-4（パソコン・ホイール） ---------- */
    {
      const { ctx: c2, pg: p2 } = await open(browser, portJa, 'ja', errs, { width: 1280, height: 900 });
      const th = await setupHouse(p2, 6);
      await p2.evaluate(hid => openTarget(hid, ''), th.hid);
      let ps = await state(p2, th.k);
      ok(ps.peek && ps.bar && !ps.hist, 'KS-4a パソコン（1280）：はじめはかくれている', ps);
      const bb = await p2.locator('#sheet').boundingBox();
      await p2.mouse.move(bb.x + bb.width / 2, bb.y + 40);
      await p2.mouse.wheel(0, 200); await p2.waitForTimeout(400);
      ps = await state(p2, th.k);
      ok(!ps.peek && ps.hist, 'KS-4b ホイールを下に回す → 全部出る', ps);
      await c2.close();
    }

    /* ---------- KS-8（かんたんモード） ---------- */
    {
      const { ctx: c3, pg: p3 } = await open(browser, portJa, 'ja', errs, { simple: true });
      const th = await setupHouse(p3, 7);
      await p3.evaluate(hid => openTarget(hid, ''), th.hid);
      let ps = await state(p3, th.k);
      const closeVis = await p3.evaluate(() => { const b = document.querySelector('#sheet .recmore [data-close]'); return !!b && b.getBoundingClientRect().height > 0; });
      ok(ps.peek && ps.bar && !ps.ref && !closeVis && ps.text.includes('前回の記録') && !/拒否/.test(ps.text), 'KS-8a かんたん：前回・閉じるはかくれて、バー「前回の記録」・拒否の文字なし', { ps, closeVis });
      ok(ps.metBottom > ps.vh * 2 / 3, `KS-8b かんたん：会えた・留守は画面の下（${ps.metBottom} / ${ps.vh}）`, ps);
      await press(p3, '.recmorebar', 60); await p3.waitForTimeout(300);
      ps = await state(p3, th.k);
      ok(!ps.peek && !ps.ref && /前回/.test(ps.text), 'KS-8c バーを押す → 前回が出る', ps);
      await press(p3, '[data-res="met"]', 850);
      await press(p3, '#sheet .askbox .refbtn', 60);
      ps = await state(p3, th.k);
      ok(ps.step === 'dnc' && ps.visits.length === 2, 'KS-8d かんたん：「会えた」の長押し →「拒否」→ 確認（申し出）の画面へ', ps);
      await p3.evaluate(() => closeSheet());
      await p3.evaluate(hid => openTarget(hid, ''), th.hid);
      await press(p3, '[data-res="met"]', 60);
      ps = await state(p3, th.k);
      ok(ps.visits.length === 3 && ps.visits.includes('met') && !ps.open, 'KS-8e かんたん：かくしたまま「会えた」→ 記録', ps);
      await c3.close();
    }

    /* ---------- KS-12（スペイン語・大きい文字・375×667） ---------- */
    for (const [lang, port, big] of [['es', portEs, false], ['ja', portJa, true], ['es', portEs, true]]) {
      const { ctx: c4, pg: p4 } = await open(browser, port, lang, errs, { width: 375, height: 667, big });
      const th = await setupHouse(p4, 8);
      await p4.evaluate(hid => openTarget(hid, ''), th.hid);
      let ps = await state(p4, th.k);
      const barTxt = await p4.locator('.recmorebar').innerText();
      ok(ps.peek && ps.bar && !ps.xOverflow && ps.metBottom <= ps.vh && (lang === 'ja' || !/[ぁ-んァ-ン一-龥]/.test(barTxt)),
        `KS-12 ${lang}${big ? '・大きい文字' : ''}（375×667）：はみ出さない・ボタンが画面に入る・バーの文字「${barTxt.replace(/\n/g, ' ')}」`, ps);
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
