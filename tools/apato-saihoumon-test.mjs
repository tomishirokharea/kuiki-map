#!/usr/bin/env node
/* =====================================================================
   集合住宅の再訪問の行きちがいを防ぐ　の試験（2026.13.246・こまったこと yuog37・2026-12-24）
   使い方（リポジトリのいちばん上で）：node tools/apato-saihoumon-test.mjs
   必要なもの：playwright と chromium。試作モード（GAS のURLなし）で、ネットにはつながない
   AS-1  集合住宅：部屋番号を押して「会えた」を長押し → 質問の枠に、その部屋の番号が出る
   AS-2  「再訪問する」→ メモの画面にも部屋の番号が出る。「記録する」→ その部屋に記録と再訪問が入る
   AS-3  再訪問のリスト：新しく入れた家が、並び順にかかわらずいちばん上（ピン留めの下）に「新しく入れました」と出る。1日たつと出ない
   AS-4  「直す」→「この記録を取り消す」：記録だけ消え、再訪問のリストには残る（外すのは「リストから外す」だけ）
   AS-5  前からの再訪問の家：今日の記録を取り消しても、再訪問は残る。「留守」に直しても残る
   AS-0  集合住宅を開いたとき：どの部屋もえらばれていない・「会えた」「留守」は出ない・「部屋番号を押してください」
   AS-6  部屋番号を押してえらんだあと、閉じて開き直す → えらんだ部屋から。記録した部屋は覚えない（えらばれていない形にもどる）
   AS-7  区域係：前の日の記録だけの部屋に「最後の記録」の［直す］。取り消しだけできる。係以外には出ない
   AS-8  一戸建て：質問の枠・メモの画面に部屋の番号は出ない
   AS-10 二世帯住宅：開いたとき世帯はえらばれていない・枠に世帯の名前・記録しても同じ世帯・二度押しは受けない
   AS-9  タブにいるあいだに入った新しい再訪問も、いちばん上（ピン留めの下）に入る（前の並びはそのまま）
   ===================================================================== */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CFG = `window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};`;
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
let ng = 0, n = 0;
const ok = (c, name, got) => { n++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };
const serve = () => new Promise(res => {
  const srv = http.createServer((req, rsp) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (u.endsWith('/config.js')) { rsp.writeHead(200, { 'content-type': 'application/javascript' }); return rsp.end(CFG); }
    const f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
    rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(rsp);
  }).listen(0, '127.0.0.1', () => res(srv));
});

async function main() {
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const errs = [], srv = await serve(), port = srv.address().port;
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
    await ctx.route(/cyberjapandata|gsi\.go\.jp|fonts\.googleapis|fonts\.gstatic|script\.google|open-meteo/, r => r.abort());
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 200)));
    await pg.goto(`http://127.0.0.1:${port}/index.html?lang=ja`, { waitUntil: 'load' });
    await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openAptSeq === 'function' && typeof openFixVisit === 'function', null, { timeout: 30000 });
    await pg.waitForTimeout(1000);
    const w = ms => pg.waitForTimeout(ms || 300);
    const press = async (sel, ms) => {
      const l = pg.locator(sel).first(); await l.scrollIntoViewIfNeeded();
      const bb = await l.boundingBox();
      await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await pg.mouse.down();
      if (ms) await pg.waitForTimeout(ms);
      await pg.mouse.up(); await w(350);
    };
    const click = async sel => { const l = pg.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await l.click(); await w(350); };
    const yes = async () => { const r = await pg.evaluate(() => { const b = document.querySelector('#askBox [data-askyes]'), a = document.getElementById('askBox'); if (b && a && !a.hidden) { b.click(); return 1; } return 0; }); await w(350); return r; };
    // 準備：集合住宅を1つ（部屋4つ）と一戸建てを1つえらび、自分の区域にする。前からの再訪問を3件
    const A = await pg.evaluate(() => {
      document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
      const nw = document.getElementById('news'); if (nw) nw.hidden = true;
      try { closeHello(true); } catch (e) { /* なにもしない */ }
      try { closeSheet(); } catch (e) { /* なにもしない */ }
      UI.mode = 'detail'; UI.fFollow = 'on'; UI.hello = 'off'; applyUi();
      const hl = document.getElementById('hello'); if (hl) hl.remove();
      const my = me().id, free = x => x.terrId && terrById(x.terrId) && !x.prov && !Object.keys(D().dnc).some(k => k.indexOf(x.id + '|') === 0);
      const apt = D().houses.find(x => x.type === 'apt' && x.units && x.units.length >= 4 && free(x) && !(x.uk && Object.keys(x.uk).length));
      const hs = D().houses.filter(x => x.type !== 'apt' && !(x.units && x.units.length) && free(x) && x.terrId !== apt.terrId).slice(0, 4);
      apt.units = apt.units.slice(0, 4); delete apt.ul;
      [apt].concat(hs).forEach(h => { const t = terrById(h.terrId); t.holder = my; t.lentAt = new Date(Date.now() - 864e5).toISOString(); t.group = null; });
      const ids = new Set([apt.id].concat(hs.map(h => h.id)));
      D().visits = D().visits.filter(v => !ids.has(v.houseId));
      Object.keys(D().follows).forEach(k => { if (D().follows[k].by === my) delete D().follows[k]; });
      hs.slice(0, 3).forEach((h, i) => {
        const at = new Date(Date.now() - (i + 2) * 864e5).toISOString();
        D().follows[K(h.id, '')] = { by: my, since: new Date(Date.now() - 30 * 864e5).toISOString(), touchedAt: at };
        D().visits.push({ id: 'as' + i, houseId: h.id, unit: '', result: 'met', at, by: my });
      });
      D().visits.sort((a, b) => (a.at < b.at ? 1 : -1));
      buildIndex(); renderAll();
      return { hid: apt.id, units: apt.units, hs: hs.map(h => h.id), my };
    });
    const u3 = A.units[3], k3 = `${A.hid}|${u3}`;
    const loc = k => pg.evaluate(k => ({ fol: !!(D().follows[k] && D().follows[k].by === me().id), vis: D().visits.filter(v => K(v.houseId, v.unit) === k).map(v => v.result), room: (document.querySelector('#sheet .seqroom b') || {}).textContent || '', toast: (() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; })() }), k);
    const tab = () => pg.evaluate(() => [...document.querySelectorAll('#myFollows .fcard')].map(c => ({ k: c.dataset.fk, nw: !!c.querySelector('.fnew') })));

    // AS-1・AS-2
    await pg.evaluate(hid => openAptSeq(hid), A.hid); await w();
    const r0 = await pg.evaluate(() => { const S = document.getElementById('sheet'); return { room: (S.querySelector('.seqroom b') || {}).textContent || '', cur: !!S.querySelector('.uchip.cur'), res: !!S.querySelector('[data-res]'), msg: (S.querySelector('.pickroom') || {}).textContent || '', box: !!S.querySelector('.notice.pickroom'), chips: S.querySelectorAll('.uchip').length }; });
    ok(A.units.includes(r0.room) && r0.cur && r0.res && !r0.box && !r0.msg && r0.chips === 4, 'AS-0 開いたとき：今までどおり、まだの最初の部屋がえらばれている・案内の字は出ない（2026.13.248）', r0);
    await click(`#sheet .uchip[data-jump="3"]`);
    await press('#sheet [data-res="met"]', 850);
    const a1 = await pg.evaluate(() => { const a = document.querySelector('#sheet .askbox .askroom'); return a ? a.textContent : null; });
    ok(a1 && a1.indexOf(u3) === 0, 'AS-1 集合住宅：長押しの質問の枠に、えらんだ部屋の番号が出る', { r0, a1, u3 });
    await click('#sheet [data-fol="1"]');
    const a2 = await pg.evaluate(() => { const a = document.querySelector('#sheet .q .askroom'); return a && document.getElementById('stepMemo') ? a.textContent : null; });
    await pg.locator('#stepMemo').fill('てすと');
    await click('#sheet [data-memosave]'); await yes();
    let s = await loc(k3);
    ok(a2 && a2.indexOf(u3) === 0 && s.fol && s.vis.join() === 'met' && s.room === u3, 'AS-2 メモの画面にも部屋の番号・記録する → その部屋に記録と再訪問', { a2, s });

    // AS-3
    await pg.evaluate(() => { closeSheet(); showView('follow'); }); await w(500);
    let t = await tab();
    ok(t.length === 4 && t[0].k === k3 && t[0].nw && !t.slice(1).some(x => x.nw), 'AS-3a 再訪問のリスト：新しく入れた家がいちばん上に「新しく入れました」', t);
    for (const so of ['recent', 'metold', 'terr']) {
      await pg.evaluate(so => { lsSet('kuiki_fsort_' + me().id, so); followHold = null; renderFollowList(); }, so); await w(200);
      t = await tab();
      ok(t[0].k === k3, `AS-3b 並び順「${so}」でも、いちばん上`, t);
    }
    await pg.evaluate(k => { lsSet('kuiki_fsort_' + me().id, 'idle'); const p = pinsAll(); p.add(k); pinsSave ? pinsSave(p) : 0; followHold = null; renderFollowList(); }, `${A.hs[1]}|`).catch(() => {}); await w(200);
    t = await tab();
    ok(t[0].k === `${A.hs[1]}|` ? t[1].k === k3 : t[0].k === k3, 'AS-3c ピン留めの家があれば、その下', t);
    await pg.evaluate(k => { D().follows[k].since = new Date(Date.now() - 25 * 3600e3).toISOString(); followHold = null; renderFollowList(); }, k3); await w(200);
    t = await tab();
    ok(!t.some(x => x.nw), 'AS-3d 1日たつと「新しく入れました」は出ない', t);
    await pg.evaluate(k => { const v = D().visits.find(v => K(v.houseId, v.unit) === k); D().follows[k].since = new Date(Date.parse(v.at) + 1).toISOString(); showView('map'); }, k3); await w();

    // AS-4
    await pg.evaluate(([hid, u]) => openAptSeq(hid, u), [A.hid, u3]); await w();
    await click('#sheet [data-fxline]');
    await click('#sheet [data-fx="cancel"]'); await yes();
    s = await loc(k3);
    ok(s.fol && !s.vis.length && !/再訪問のリスト/.test(s.toast), 'AS-4a 直す → この記録を取り消す：記録だけ消え、再訪問のリストには残る（R A さんの決め）', s);
    await click('#toast button');
    s = await loc(k3);
    ok(s.fol && s.vis.join() === 'met', 'AS-4b お知らせの「取り消す」で、記録がもどる（再訪問はそのまま）', s);

    // AS-5：前からの再訪問（30日前から）の家で、今日の記録を取り消す・留守に直す
    const kh = `${A.hs[0]}|`;
    await pg.evaluate(hid => { D().visits.push({ id: 'asT', houseId: hid, unit: '', result: 'met', at: new Date().toISOString(), by: me().id }); D().follows[K(hid, '')].touchedAt = new Date().toISOString(); D().visits.sort((a, b) => (a.at < b.at ? 1 : -1)); buildIndex(); renderAll(); const v = D().visits.find(x => x.id === 'asT'); openFixVisit(v, closeSheet); }, A.hs[0]); await w();
    await click('#sheet [data-fx="away"]');
    s = await loc(kh);
    ok(s.fol && s.vis.slice().sort().join() === 'away,met', 'AS-5a 前からの再訪問の家：「留守」に直しても、再訪問は残る', s);
    await pg.evaluate(k => { const v = visitsOf(k)[0]; openFixVisit(v, closeSheet); }, kh); await w();
    await click('#sheet [data-fx="cancel"]'); await yes();
    s = await loc(kh);
    ok(s.fol && s.vis.join() === 'met' && !/再訪問のリスト/.test(s.toast), 'AS-5b 今日の記録を取り消しても、前からの再訪問は残る', s);
    // この記録で入れた再訪問でも、「留守」に直すときは外さない
    await pg.evaluate(([hid, u]) => openAptSeq(hid, u), [A.hid, u3]); await w();
    await click('#sheet [data-fxline]'); await click('#sheet [data-fx="away"]');
    s = await loc(k3);
    ok(s.fol && s.vis.join() === 'away', 'AS-5c この記録で入れた再訪問も、「留守」に直すだけなら残る', s);

    // AS-6
    await pg.evaluate(() => closeSheet()); await w();
    await pg.evaluate(hid => openAptSeq(hid), A.hid); await w();
    const r1 = (await loc(k3)).room;
    await click(`#sheet .uchip[data-jump="2"]`);
    await pg.evaluate(() => closeSheet()); await w();
    await pg.evaluate(hid => onHouseTap ? openAptSeq(hid) : 0, A.hid); await w();
    const r2 = (await loc(k3)).room;
    ok(r2 === A.units[2], 'AS-6a 部屋番号を押して閉じ、開き直す → えらんだ部屋から', { r1, r2 });
    await press('#sheet [data-res="away"]', 60); await yes();
    await pg.evaluate(() => closeSheet()); await w();
    await pg.evaluate(hid => openAptSeq(hid), A.hid); await w();
    const r3 = (await loc(k3)).room;
    ok(r3 === A.units[2], 'AS-6b 記録したあとに開き直しても、記録した部屋のまま（最初の部屋にだまってもどらない・2026.13.248）', { r3 });
    // AS-6e：アプリの読み直しのあと（開いている間の覚えが消えても、端末に置いた覚えから）
    await click(`#sheet .uchip[data-jump="1"]`);
    await pg.evaluate(() => { closeSheet(); seqPicked = null; }); await w();
    await pg.evaluate(hid => openAptSeq(hid), A.hid); await w();
    ok((await loc(k3)).room === A.units[1], 'AS-6e 読み直しのあとも、えらんだ部屋から（端末に置いた覚え）', await loc(k3));
    // AS-6f：建物の編集からもどっても、えらんだ部屋のまま
    await pg.evaluate(hid => { openBuilding(hid); }, A.hid); await w();
    await pg.evaluate(hid => openAptSeq(hid), A.hid); await w();
    ok((await loc(k3)).room === A.units[1], 'AS-6f 建物の編集を開いてもどっても、えらんだ部屋のまま', await loc(k3));
    await click(`#sheet .uchip[data-jump="1"]`);
    await pg.evaluate(() => { closeSheet(); seqPicked.at = Date.now() - 31 * 60000; lsSet(SEQ_PICK_KEY, JSON.stringify(seqPicked)); }); await w();
    await pg.evaluate(hid => openAptSeq(hid), A.hid); await w();
    { const r = (await loc(k3)).room, first = await pg.evaluate(hid => { const h = houseById(hid), s0 = unitDoneSince(h); return h.units.find(u => !dncAt(K(hid, u)) && !visitedSince(K(hid, u), s0)) || ''; }, A.hid);
      ok(r !== '' && r === first, 'AS-6c 30分たったら、今までどおり、まだの最初の部屋', { r, first }); }
    const other = await pg.evaluate(hid => { const o = D().houses.find(x => x.type === 'apt' && x.id !== hid && x.units && x.units.length >= 2 && x.terrId && !Object.keys(D().dnc).some(k => k.indexOf(x.id + '|') === 0)); if (!o) return null; seqPicked = { hid, unit: 'x', at: Date.now() }; closeSheet(); openAptSeq(o.id); return o.id; }, A.hid); await w();
    ok(!other || await pg.evaluate(oid => { const b = document.querySelector('#sheet .seqroom b'); return !document.getElementById('sheet').hidden && !!b && b.textContent !== 'x' && houseById(oid).units.some(u => uName(houseById(oid), u) === b.textContent); }, other), 'AS-6d ほかの建物・もうない部屋の覚えは使わない（ふつうに開く）', other);

    // AS-7：前の日の記録だけの部屋（ほかの人の記録）
    const u1 = A.units[1], k1 = `${A.hid}|${u1}`;
    await pg.evaluate(([hid, u]) => { const o = D().users.find(x => x.id !== me().id); D().visits = D().visits.filter(v => !(v.houseId === hid && v.unit === u)); D().visits.push({ id: 'asY', houseId: hid, unit: u, result: 'met', at: new Date(Date.now() - 30 * 3600e3).toISOString(), by: o.id }); D().visits.sort((a, b) => (a.at < b.at ? 1 : -1)); buildIndex(); renderAll(); window.__role = me().role; me().role = 'pub'; closeSheet(); openAptSeq(hid, u); }, [A.hid, u1]); await w();
    const noLine = await pg.evaluate(() => !document.querySelector('#sheet [data-fxline]'));
    await pg.evaluate(([hid, u]) => { me().role = 'admin'; closeSheet(); openAptSeq(hid, u); }, [A.hid, u1]); await w();
    const line = await pg.evaluate(() => { const l = document.querySelector('#sheet .fixline'); return l ? l.textContent : ''; });
    ok(noLine && /最後の記録/.test(line) && /会えた/.test(line), 'AS-7a 区域係だけ：前の日の記録の部屋に「最後の記録」の［直す］', { noLine, line });
    await click('#sheet [data-fxline]');
    const btns = await pg.evaluate(() => [...document.querySelectorAll('#sheet [data-fx]')].map(b => b.dataset.fx).join());
    const hint = await pg.evaluate(() => document.getElementById('sheet').textContent);
    ok(btns === 'cancel' && /前の日の記録です/.test(hint), 'AS-7b 前の日の記録は、取り消しだけ', { btns });
    await click('#sheet [data-fx="cancel"]'); await yes();
    s = await loc(k1);
    ok(!s.vis.length && s.room === u1, 'AS-7c 取り消すと記録が消え、同じ部屋の画面にもどる', s);
    await pg.evaluate(() => { me().role = window.__role; closeSheet(); });

    // AS-8：一戸建て
    await pg.evaluate(hid => openTarget(hid, '', false), A.hs[3]); await w();
    if (await pg.locator('#sheet [data-res="met"]').count() === 0) { await click('#sheet #shRec, #sheet [data-rec]'); }
    await press('#sheet [data-res="met"]', 850);
    const h8 = await pg.evaluate(() => ({ ask: !!document.querySelector('#sheet .askbox'), room: !!document.querySelector('#sheet .askroom') }));
    await click('#sheet [data-fol="1"]');
    const h8b = await pg.evaluate(() => ({ memo: !!document.getElementById('stepMemo'), room: !!document.querySelector('#sheet .askroom') }));
    ok(h8.ask && !h8.room && h8b.memo && !h8b.room, 'AS-8 一戸建て：質問の枠・メモの画面に部屋の番号は出ない', { h8, h8b });
    await click('#sheet [data-memosave]'); await yes();

    // AS-9：タブにいるあいだに入った新しい再訪問
    await pg.evaluate(() => { closeSheet(); showView('home'); showView('follow'); }); await w(400);
    const before = (await tab()).map(x => x.k);
    await pg.evaluate(([hid, u]) => { commit('x', () => startFollow(K(hid, u), me().id), null, NO_UNDO); }, [A.hid, A.units[0]]); await w(400);
    t = await tab();
    { const nk = `${A.hid}|${A.units[0]}`, i9 = t.findIndex(x => x.k === nk); // ピン留めの家（AS-3c）が1つあるので、その下
      ok(i9 === 1 && t[i9].nw && t.filter(x => x.k !== nk).map(x => x.k).join() === before.join(), 'AS-9 タブにいるあいだに入った新しい再訪問も、いちばん上（ピン留めの下・前の並びはそのまま）', { t, before }); }

    // AS-10：二世帯住宅
    const du = await pg.evaluate(hid => {
      const my = me().id;
      const h = D().houses.find(x => x.id !== hid && x.units && x.units.length >= 3 && x.terrId && terrById(x.terrId) && !x.prov && !x.units.some(u => D().dnc[K(x.id, u)]));
      h.type = 'apt'; h.mu = 'ud'; h.units = ['上', '下']; delete h.ul; delete h.uk;
      const t = terrById(h.terrId); t.holder = my; t.lentAt = new Date(Date.now() - 864e5).toISOString(); t.group = null; delete t.parts;
      D().visits = D().visits.filter(v => v.houseId !== h.id);
      h.units.forEach(u => delete D().follows[K(h.id, u)]);
      buildIndex(); renderAll(); showView('map'); closeSheet(); openAptSeq(h.id);
      const S = document.getElementById('sheet');
      return { hid: h.id, sel: !!S.querySelector('.du.sel'), res: !!S.querySelector('[data-res]'), msg: (S.querySelector('.okmsg') || {}).textContent || '' };
    }, A.hid); await w();
    ok(du.sel && du.res && du.msg === '', 'AS-10a 二世帯：開いたとき、今までどおり、まだの最初の世帯がえらばれている（2026.13.248）', du);
    await click('#sheet .du[data-du="下"]');
    await press('#sheet [data-res="met"]', 850);
    const d1 = await pg.evaluate(() => (document.querySelector('#sheet .askbox .askroom') || {}).textContent || '');
    ok(/^下/.test(d1), 'AS-10b 二世帯：長押しの枠に世帯の名前', d1);
    await pg.evaluate(() => document.querySelector('#sheet .sheet-head, #sheetTitle').click()); await w();
    await press('#sheet [data-res="away"]', 60); await yes();
    await press('#sheet [data-res="away"]', 60); await yes();
    const d2 = await pg.evaluate(hid => ({ n: D().visits.filter(v => v.houseId === hid).map(v => v.unit + v.result).join(), sel: (document.querySelector('#sheet .du.sel b') || {}).textContent || '' }), du.hid);
    ok(d2.n === '下away' && /^下/.test(d2.sel), 'AS-10c 二世帯：記録しても同じ世帯のまま・すぐの二度押しは受けない', d2);

    ok(!errs.length, 'AS-E 画面のエラーなし', errs);
    await ctx.close();
  } finally { await browser.close(); srv.close(); }
  console.log(`\n集合住宅の再訪問: ${n - ng}/${n} 合格`);
  process.exit(ng ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
