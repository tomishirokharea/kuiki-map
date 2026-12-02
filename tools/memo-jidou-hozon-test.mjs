#!/usr/bin/env node
/* =====================================================================
   再訪問のメモを自動で保存する　の試験（2026.13.182・2026-12-02）
   ・下から出る画面を閉じる前・別の画面に移る前・画面が隠れたときに、書きかけを保存する入れ物（sheetSave）
   ・メモの画面（openMemo）：打つたびに保存（約1秒後）、どの閉じ方でも保存、保存ボタンなし
   使い方（リポジトリのいちばん上で）：node tools/memo-jidou-hozon-test.mjs
   必要なもの：playwright と chromium。試作モード（GAS のURLなし）で、ネットにはつながない
   設計：docs/superpowers/specs/2026-12-02-memo-jidou-hozon-design.md
   計画：docs/superpowers/plans/2026-12-02-memo-jidou-hozon.md
   ===================================================================== */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};";
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

let ng = 0;
const ok = (c, name, got) => { if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (u.endsWith('/config.js')) { rsp.writeHead(200, { 'content-type': 'application/javascript' }); return rsp.end(CFG); }
      const f = path.join(ROOT, u === '/' ? 'index.html' : u);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
      rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rsp);
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

async function open(browser, port, lang, errs, width = 390) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  await ctx.route(/cyberjapandata|fonts\.googleapis|fonts\.gstatic|script\.google|open-meteo/, r => r.abort());
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(`${lang}: ${String(e && e.message || e).slice(0, 200)}`));
  await pg.goto(`http://127.0.0.1:${port}/index.html?lang=${lang}`, { waitUntil: 'load' });
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openMemo === 'function', null, { timeout: 30000 });
  await pg.waitForTimeout(1200);
  await pg.evaluate(() => {
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    try { closeSheet(); } catch (e) { /* なにもしない */ }
  });
  return { ctx, pg };
}

/* 自分の再訪問の家を用意する（一軒家・区域あり・拒否でない）。opts.skip 件とばす。opts.text・opts.next でメモを置く */
async function setupFollow(pg, opts = {}) {
  return pg.evaluate(o => {
    const my = me().id;
    const hs = D().houses.filter(x => x.type !== 'apt' && !(x.units && x.units.length) && x.terrId &&
      !Object.keys(D().dnc).some(k => k.indexOf(x.id + '|') === 0));
    const h = hs[o.skip || 0], k = K(h.id, '');
    const now = new Date().toISOString();
    D().follows[k] = { by: my, since: now, touchedAt: now };
    const m = memoAll();
    if (o.text != null || o.next) { m[k] = { text: o.text || '', at: '2026-11-01T01:00:00.000Z' }; if (o.next) m[k].next = o.next; }
    else delete m[k];
    memoSaveRaw(m);
    return k;
  }, opts);
}

async function main() {
  const srv = await serve();
  const port = srv.address().port;
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const errs = [];
  try {
    const ja = await open(browser, port, 'ja', errs);
    const pg = ja.pg;

    /* ---------- Task 1：書きかけを保存する入れ物 ---------- */
    const k1 = await pg.evaluate(() => {
      const c = []; sheetSave = l => c.push(l);
      setSheet('<h2>a</h2>'); setSheet('<h2>b</h2>');
      const r = { c: c.slice(), left: sheetSave }; closeSheet(); return r;
    });
    ok(JSON.stringify(k1.c) === '[true]' && k1.left === null, 'K1 setSheet は前の画面の処理を leave=true で1回だけ呼び、入れ物を空にする', k1);

    const k2 = await pg.evaluate(() => {
      const c = []; setSheet('<h2>a</h2>'); sheetSave = l => c.push(l);
      closeSheet(); closeSheet();
      return { c, left: sheetSave };
    });
    ok(JSON.stringify(k2.c) === '[true]' && k2.left === null, 'K2 closeSheet も leave=true で1回だけ呼び、入れ物を空にする', k2);

    const k3 = await pg.evaluate(() => {
      const c = []; setSheet('<h2>a</h2>'); const f = l => c.push(l); sheetSave = f;
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pagehide'));
      delete document.hidden;
      const r = { c: c.slice(), kept: sheetSave === f, open: !document.getElementById('sheet').hidden };
      closeSheet(); return r;
    });
    ok(JSON.stringify(k3.c) === '[false,false]' && k3.kept && k3.open, 'K3 画面が隠れた・pagehide：leave=false で呼び、入れ物は残し、画面も閉じない', k3);

    const k4 = await pg.evaluate(() => {
      const ce = console.error; console.error = () => {};
      try {
        setSheet('<h2>a</h2>'); sheetSave = () => { throw new Error('boom'); };
        setSheet('<h2 id="k4h">b</h2>');
        return { h: !!document.getElementById('k4h'), left: sheetSave };
      } finally { console.error = ce; closeSheet(); }
    });
    ok(k4.h && k4.left === null, 'K4 保存の処理で例外が起きても、次の画面は出る', k4);

    /* ---------- Task 2：メモの画面を自動で保存する ---------- */
    // お知らせを数える（toast をつつむ）。各試験の前に reset() で空にする
    await pg.evaluate(() => {
      const orig = toast; window.__toasts = [];
      toast = function (...a) { window.__toasts.push(String(a[0])); return orig.apply(this, a); };
      lsSet('kuiki_share_ok_' + me().id, '1'); // 外に残す：はじめの注意の画面は、この試験では出さない
    });
    const reset = () => pg.evaluate(() => { try { closeSheet(); } catch (e) { /* なにもしない */ } window.__toasts = []; document.getElementById('toast').hidden = true; });
    const memo = k => pg.evaluate(k => memoOf(k), k);
    const openM = (k, withBack) => pg.evaluate(([k, wb]) => { window.__b = 0; openMemo(k, wb ? () => { window.__b = 1; closeSheet(); } : undefined); }, [k, !!withBack]);
    const typeNow = text => pg.evaluate(t => { const el = document.getElementById('memoText'); el.value = t; el.dispatchEvent(new Event('input', { bubbles: true })); }, text);
    const toasts = () => pg.evaluate(() => window.__toasts.slice());
    const undoBtn = () => pg.evaluate(() => { const t = document.getElementById('toast'), b = t.querySelector('button.tact'); return !t.hidden && b ? b.textContent : ''; });
    const clickUndo = () => pg.evaluate(() => document.querySelector('#toast button.tact').click());

    // T-U1 画面
    await reset();
    let k = await setupFollow(pg);
    await openM(k);
    const u1 = await pg.evaluate(() => {
      const st = document.getElementById('memoSt');
      return { save: !!document.getElementById('memoSave'), back: !!document.getElementById('memoBack'), role: st && st.getAttribute('role'),
        txt: st && st.textContent, mk: document.getElementById('memoText').dataset.mk,
        order: !!(st && document.getElementById('memoText').closest('label').nextElementSibling === st) };
    });
    ok(!u1.save && u1.back && u1.role === 'status' && u1.txt === '書いた内容は自動で保存されます' && u1.mk === k && u1.order,
      'T-U1 保存ボタンがなく、もどるがあり、メモ欄のすぐ下に状態の行', u1);

    // T-W1 幅390で横のはみ出しがない
    const w1 = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(w1 <= 0, 'T-W1 幅390：メモの画面に横のはみ出しがない', w1);

    // T-A1 約1秒で保存
    await pg.fill('#memoText', '土曜の午前');
    await pg.waitForTimeout(400);
    const a1a = await memo(k);
    await pg.waitForTimeout(900);
    const a1b = await memo(k), a1st = await pg.evaluate(() => (document.getElementById('memoSt') || {}).textContent);
    ok(!a1a && a1b && a1b.text === '土曜の午前' && /^✓ 自動で保存しました（\d{1,2}:\d{2}）$/.test(a1st), 'T-A1 打つ手が止まって約1秒で保存し、状態の行に出す', { a1a, a1b, a1st });

    // T-A2 約束の日はすぐ保存
    await pg.fill('#memoNextD', '2026-12-20');
    const a2 = await memo(k);
    ok(a2 && a2.next && a2.next.date === '2026-12-20' && a2.text === '土曜の午前', 'T-A2 約束の日は、変えたらすぐ保存', a2);
    await reset();

    // T-A3 約束の日だけを空にする
    k = await setupFollow(pg, { text: 'abc', next: { date: '2026-12-20', time: '10:00' } });
    await openM(k);
    await pg.fill('#memoNextD', '');
    const a3 = await memo(k);
    ok(a3 && !a3.next && a3.text === 'abc', 'T-A3 約束の日を空にすると約束が消え、文は残る', a3);
    await reset();

    // T-A4 1000字を貼り付けてすぐもどる
    k = await setupFollow(pg);
    await openM(k);
    const long = 'あ'.repeat(999) + 'ん';
    await typeNow(long);
    await pg.evaluate(() => document.getElementById('memoBack').click());
    const a4 = await memo(k);
    ok(a4 && a4.text.length === 1000 && a4.text.endsWith('ん'), 'T-A4 1000字を貼ってすぐ閉じても、1000字のまま残る', a4 && a4.text.length);
    await reset();

    // T-B1〜B8 閉じ方ごと（打ってすぐ閉じる）
    const closers = [
      ['T-B1 もどる', () => pg.evaluate(() => document.getElementById('memoBack').click())],
      ['T-B2 ×', () => pg.evaluate(() => document.querySelector('#sheet [data-close]').click())],
      ['T-B3 外側のタップ', () => pg.evaluate(() => document.getElementById('backdrop').click())],
      ['T-B4 Esc', () => pg.keyboard.press('Escape')],
      ['T-B5 下スワイプ（closeSheet）', () => pg.evaluate(() => closeSheet())],
      ['T-B6 くわしく記録する', () => pg.evaluate(() => document.getElementById('memoRec').click())],
      ['T-B7 外に残す（コピー）', () => pg.evaluate(() => document.querySelector('#sheet [data-share="copy"]').click())]
    ];
    for (const [name, close] of closers) {
      k = await setupFollow(pg, name.startsWith('T-B7') ? { text: 'まえ' } : {});
      await openM(k);
      const txt = name + 'のメモ';
      await typeNow(txt);
      await close();
      await pg.waitForTimeout(50);
      const m = await memo(k);
      ok(m && m.text === txt, name + '：閉じる・移ると、書いた文が残る', m);
      await reset();
    }
    k = await setupFollow(pg);
    await openM(k, true);
    await typeNow('もどり先つき');
    await pg.evaluate(() => document.getElementById('memoBack').click());
    const b8 = { m: await memo(k), back: await pg.evaluate(() => window.__b) };
    ok(b8.m && b8.m.text === 'もどり先つき' && b8.back === 1, 'T-B8 もどり先のある画面でも、もどるで残り、もどり先に行く', b8);
    await reset();

    // T-B9 もどるを2回続けて押す
    k = await setupFollow(pg);
    await openM(k);
    await typeNow('2回押し');
    const errsBefore = errs.length;
    await pg.evaluate(() => { const b = document.getElementById('memoBack'); b.click(); b.click(); });
    await pg.waitForTimeout(100);
    const b9 = { t: (await toasts()).filter(x => x.startsWith('メモを保存しました')).length, m: await memo(k), e: errs.length - errsBefore };
    ok(b9.t === 1 && b9.m && b9.m.text === '2回押し' && b9.e === 0, 'T-B9 もどるを2回押しても、エラーなし・お知らせ1回', b9);
    await reset();

    // T-B10 再訪問のタブのカードに、閉じたあとすぐ出る
    k = await setupFollow(pg);
    await pg.evaluate(() => { UI.fFollow = 'on'; showView('follow'); });
    await openM(k);
    await typeNow('カードに出る文');
    await pg.evaluate(() => document.querySelector('#sheet [data-close]').click());
    await pg.waitForTimeout(150);
    const b10 = await pg.evaluate(() => [...document.querySelectorAll('.fcard .fmemo')].some(x => x.textContent.includes('カードに出る文')));
    ok(b10, 'T-B10 閉じたら、再訪問のカードに書いた文が出る', b10);
    await pg.evaluate(() => showView('map'));
    await reset();

    // T-V1 アプリを離れた（画面が隠れた）
    k = await setupFollow(pg);
    await openM(k);
    await typeNow('離れる前');
    const v1 = await pg.evaluate(k => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      return { m: memoOf(k), open: !document.getElementById('sheet').hidden };
    }, k);
    ok(v1.m && v1.m.text === '離れる前' && v1.open, 'T-V1 アプリを離れたら保存し、画面は開いたまま', v1);
    await reset();

    // T-C1・C2 途中の空は保存しない。空で閉じたら消して、取り消せる
    k = await setupFollow(pg, { text: 'abc' });
    await openM(k);
    await typeNow('');
    await pg.waitForTimeout(1300);
    const c1 = await memo(k);
    ok(c1 && c1.text === 'abc', 'T-C1 打っている途中で空になっても、前の文を残す', c1);
    await pg.evaluate(() => document.getElementById('memoBack').click());
    const c2a = { m: await memo(k), undo: await undoBtn(), t: await toasts() };
    ok(c2a.m === null && c2a.undo === '取り消す' && c2a.t.includes('メモを消しました'), 'T-C2 空のまま閉じると消え、［取り消す］が出る', c2a);
    if (c2a.undo) await clickUndo();
    const c2b = await memo(k);
    ok(c2b && c2b.text === 'abc', 'T-C2 ［取り消す］で元のメモに戻る', c2b);
    await reset();

    // T-C3 空白・改行だけ
    k = await setupFollow(pg, { text: 'abc' });
    await openM(k);
    await typeNow('  \n  ');
    await pg.evaluate(() => document.getElementById('memoBack').click());
    const c3a = { m: await memo(k), undo: await undoBtn() };
    if (c3a.undo) await clickUndo();
    const c3b = await memo(k);
    ok(c3a.m === null && c3a.undo === '取り消す' && c3b && c3b.text === 'abc', 'T-C3 空白・改行だけは空と同じ（消えて、取り消せる）', { c3a, c3b });
    await reset();

    // T-C4 約束ありで文だけ空にする
    k = await setupFollow(pg, { text: 'abc', next: { date: '2026-12-20', time: '' } });
    await openM(k);
    await typeNow('');
    await pg.evaluate(() => document.getElementById('memoBack').click());
    const c4a = { m: await memo(k), undo: await undoBtn(), t: await toasts() };
    if (c4a.undo) await clickUndo();
    const c4b = await memo(k);
    ok(c4a.m && c4a.m.text === '' && c4a.m.next && c4a.m.next.date === '2026-12-20' && c4a.t.includes('メモの文を消しました') && c4a.undo === '取り消す' && c4b && c4b.text === 'abc',
      'T-C4 文だけ空にすると約束は残り、［取り消す］で文が戻る', { c4a, c4b });
    await reset();

    // T-D1 メモを消す（打ちかけのタイマーが残っていても、作り直さない）
    k = await setupFollow(pg, { text: 'abc' });
    await openM(k);
    await typeNow('abcd');
    await pg.evaluate(() => document.getElementById('memoDel').click());
    await pg.waitForSelector('#askBox [data-askyes]');
    await pg.evaluate(() => document.querySelector('#askBox [data-askyes]').click());
    await pg.waitForTimeout(1500);
    const d1 = await memo(k);
    ok(d1 === null, 'T-D1 メモを消したあと、自動保存でメモが戻らない', d1);
    await reset();

    // T-E1 何もせず閉じたら書かない
    k = await setupFollow(pg, { text: 'abc' });
    await openM(k);
    await pg.evaluate(() => document.getElementById('memoBack').click());
    const e1 = { m: await memo(k), t: await toasts() };
    ok(e1.m && e1.m.at === '2026-11-01T01:00:00.000Z' && !e1.t.some(x => x.startsWith('メモを保存しました')), 'T-E1 何も変えずに閉じたら書かない（日時もそのまま）', e1);
    await reset();

    // T-F1 このスマホに保存できない
    k = await setupFollow(pg);
    await openM(k);
    await pg.evaluate(() => { window.__setItem = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); }; });
    await typeNow('入らない');
    await pg.waitForTimeout(1300);
    const f1st = await pg.evaluate(() => (document.getElementById('memoSt') || {}).textContent);
    await pg.evaluate(() => document.getElementById('memoBack').click());
    const f1t = await toasts();
    await pg.evaluate(() => { Storage.prototype.setItem = window.__setItem; });
    ok(f1st === 'このスマホに保存できませんでした' && f1t.includes('このスマホに保存できませんでした') && !f1t.some(x => x.startsWith('メモを保存しました')),
      'T-F1 保存できないときは、状態の行とお知らせで伝え、「保存しました」とは出さない', { f1st, f1t });
    await reset();

    // T-S1・S2 会えた・留守のスタンプ
    k = await setupFollow(pg);
    await openM(k);
    await typeNow('xyz');
    await pg.evaluate(() => document.querySelector('#sheet [data-stamp="met"]').click());
    await pg.waitForTimeout(150);
    const s1 = { m: await memo(k), undo: await undoBtn() };
    ok(s1.m && /^\d{1,2}月\d{1,2}日 \d{1,2}:\d{2}　会えた$/.test(s1.m.text.split('\n')[0]) && s1.m.text.includes('xyz') && s1.undo === '取り消す',
      'T-S1 打ってすぐ「会えた」：1行目に日時と結果、書いた文も残り、記録の［取り消す］が見えている', s1);
    await pg.evaluate(() => document.querySelector('#sheet [data-stamp="met"]').click());
    await pg.waitForSelector('#askBox .askbtn[data-askno]');
    await pg.evaluate(() => document.querySelector('#askBox .askbtn[data-askno]').click());
    await typeNow('xyz2');
    await pg.waitForTimeout(1300);
    const s2 = await memo(k);
    ok(s2 && s2.text.includes('xyz2'), 'T-S2 「もう一度記録しますか？」でやめても、自動保存が続く', s2);
    await reset();

    // T-G1 別の家のメモを続けて開いても混ざらない
    const g1k = await setupFollow(pg), g2k = await setupFollow(pg, { skip: 1 });
    await openM(g1k);
    await typeNow('one');
    await openM(g2k);
    const g1a = { a: await memo(g1k), b: await memo(g2k) };
    await typeNow('two');
    await pg.evaluate(() => document.getElementById('memoBack').click());
    const g1b = { a: await memo(g1k), b: await memo(g2k) };
    ok(g1k !== g2k && g1a.a && g1a.a.text === 'one' && g1a.b === null && g1b.a.text === 'one' && g1b.b && g1b.b.text === 'two',
      'T-G1 別の家のメモを続けて開いても、文が混ざらない', { g1a, g1b });
    await reset();

    // T-H1 開いている間にほかの端末の内容が届いた（自分は打っていない）
    k = await setupFollow(pg, { text: 'base' });
    await openM(k);
    await pg.evaluate(k => { const o = memoAll(); o[k] = { text: 'base\nipad', at: '2026-11-02T01:00:00.000Z' }; memoSaveRaw(o); }, k);
    await pg.evaluate(() => document.getElementById('memoBack').click());
    const h1 = await memo(k);
    ok(h1 && h1.text === 'base\nipad' && h1.at === '2026-11-02T01:00:00.000Z', 'T-H1 打っていなければ、届いた内容をそのまま残す（書きかえない）', h1);
    await reset();

    // T-H2 打っている間にほかの端末の内容が届いた
    k = await setupFollow(pg, { text: 'base' });
    await openM(k);
    await typeNow('base mine');
    await pg.evaluate(k => { const o = memoAll(); o[k] = { text: 'base\nipad', at: '2026-11-02T01:00:00.000Z' }; memoSaveRaw(o); }, k);
    await pg.waitForTimeout(1300);
    const h2a = { m: await memo(k), v: await pg.evaluate(() => document.getElementById('memoText').value) };
    await pg.evaluate(() => { const el = document.getElementById('memoText'); el.value += '!'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await pg.waitForTimeout(1300);
    const h2b = await memo(k);
    ok(h2a.m && h2a.m.text.includes('mine') && h2a.m.text.includes('ipad') && h2a.v.includes('mine') && h2a.v.includes('ipad') && h2b.text.includes('ipad') && h2b.text.includes('!'),
      'T-H2 打っている間に届いた内容も、自分の文も残る（次の保存で消えない）', { h2a, h2b });
    await reset();

    // T-Y1 ほかの端末へ送る予約：打っている間は15秒、閉じたら今までどおり1回
    k = await setupFollow(pg);
    await openM(k);
    await pg.evaluate(() => { window.__soon = []; window.__soonOrig = MemoSync.soon; MemoSync.soon = function (ms) { window.__soon.push(ms === undefined ? 'none' : ms); return window.__soonOrig.call(this, ms); }; });
    await typeNow('一');
    await pg.waitForTimeout(1300);
    await typeNow('一二');
    await pg.waitForTimeout(1300);
    const y1a = await pg.evaluate(() => window.__soon.slice());
    await pg.evaluate(() => document.getElementById('memoBack').click());
    const y1b = await pg.evaluate(() => { const r = window.__soon.slice(); MemoSync.soon = window.__soonOrig; return r; });
    const after = y1b.slice(y1a.length);
    ok(y1a.length >= 1 && y1a.every(x => x === 15000) && after.length === 1 && (after[0] === 'none' || after[0] <= 2000),
      'T-Y1 打っている間は15秒の予約だけ、閉じたら1回だけ今までどおり', { y1a, after });
    await reset();

    /* ---------- 監査 I-2：ほかの端末で変えた約束・消したメモを、開いていただけの端末が戻さない ---------- */
    const extNext = (k, nx) => pg.evaluate(([k, nx]) => { const o = memoAll(); o[k] = { text: 'abc', at: '2026-11-03T01:00:00.000Z', next: nx }; memoSaveRaw(o); }, [k, nx]);
    k = await setupFollow(pg, { text: 'abc', next: { date: '2026-12-20', time: '10:00' } });
    await openM(k);
    await extNext(k, { date: '2026-12-25', time: '14:00' });
    await pg.evaluate(() => document.querySelector('#sheet [data-close]').click());
    const q2 = { m: await memo(k), t: await toasts() };
    ok(q2.m && q2.m.next && q2.m.next.date === '2026-12-25' && q2.m.next.time === '14:00' && q2.m.at === '2026-11-03T01:00:00.000Z' && !q2.t.some(x => x.startsWith('メモを保存しました')),
      'T-Q2 ほかの端末で変えた約束を、開いていただけの端末が閉じても戻さない', q2);
    await reset();

    k = await setupFollow(pg, { text: 'abc', next: { date: '2026-12-20', time: '10:00' } });
    await openM(k);
    await extNext(k, { date: '2026-12-25', time: '14:00' });
    const q3 = await pg.evaluate(k => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      return { m: memoOf(k), d: document.getElementById('memoNextD').value, t: document.getElementById('memoNextT').value };
    }, k);
    ok(q3.m && q3.m.next.date === '2026-12-25' && q3.m.at === '2026-11-03T01:00:00.000Z' && q3.d === '2026-12-25' && q3.t === '14:00',
      'T-Q3 アプリを離れても戻さず、届いた約束を欄にも入れる', q3);
    await reset();

    k = await setupFollow(pg, { text: 'abc', next: { date: '2026-12-20', time: '10:00' } });
    await openM(k);
    await pg.evaluate(k => { const o = memoAll(); delete o[k]; memoSaveRaw(o); }, k);
    await pg.evaluate(() => document.querySelector('#sheet [data-close]').click());
    const p3 = await memo(k);
    ok(p3 === null, 'T-P3 ほかの端末で消したメモを、開いていただけの端末が作り直さない', p3);
    await reset();

    /* ---------- Task 3：お知らせ・変更の一覧 ---------- */
    const NEWS = '再訪問のメモは、書くと自動で保存されるようになりました。「メモを保存する」ボタンはなくなりました。';
    const news = fFollow => pg.evaluate(([ff, txt]) => {
      UI.fFollow = ff; lsSet(SEEN_VER, '2026.13.181');
      const el = document.getElementById('news'); el.hidden = true; el.innerHTML = '';
      let then = 0; showNewsIfAny(() => { then++; });
      const r = { shown: !el.hidden, has: el.textContent.includes(txt), then };
      el.hidden = true; return r;
    }, [fFollow, NEWS]);
    const n1 = await news('on');
    ok(n1.shown && n1.has && n1.then === 0, 'T-N1 再訪問を使う人には、起動時のお知らせに出す', n1);
    const n2 = await news('off');
    ok(!n2.shown && n2.then === 1, 'T-N2 再訪問を使わない人には、起動時のお知らせに出さない', n2);
    const n3 = await pg.evaluate(t => { UI.fFollow = 'off'; return changelogHtml().includes(t); }, NEWS);
    ok(n3, 'T-N3 変更の一覧には、再訪問を使わない人にも出る', n3);

    /* ---------- 監査 I-1：端末の登録を外された（authLost）あとに、メモを書き戻さない（この試験はページの最後に） ---------- */
    k = await setupFollow(pg, { text: 'abc', next: { date: '2026-12-20', time: '10:00' } });
    await openM(k);
    await typeNow('abc secret');
    await pg.evaluate(() => authLost());
    await pg.waitForTimeout(1300);
    const p1 = await pg.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      try { closeSheet(); } catch (e) { /* なにもしない */ }
      return Object.keys(localStorage).filter(x => /kuiki_memo_/.test(x)).map(x => [x, localStorage.getItem(x)]);
    });
    ok(p1.length === 0, 'T-P1 登録を外されたあとは、打ちかけ・離れる・閉じるのどれでもメモを書き戻さない', p1);

    await ja.ctx.close();

    /* ---------- Task 3：スペイン語 ---------- */
    const es = await open(browser, port, 'es', errs);
    const keys = ['書いた内容は自動で保存されます', '書いた内容は自動で保存されます（最後に保存：{0}）', '✓ 自動で保存しました（{0}）',
      'このスマホに保存できませんでした', 'ほかの端末で書いた内容を合わせました', 'メモの文を消しました', '先にメモを書いてください', NEWS];
    const l2 = await es.pg.evaluate(ks => ks.filter(x => !(window.KUIKI_I18N.es || {})[x]), keys);
    ok(l2.length === 0, 'T-L2 スペイン語の辞書に、足した文がすべてある', l2);
    const ek = await setupFollow(es.pg);
    await es.pg.evaluate(k => openMemo(k), ek);
    await es.pg.waitForTimeout(300);
    const l1a = await es.pg.evaluate(() => (document.getElementById('memoSt') || {}).textContent || '');
    await es.pg.evaluate(() => { const el = document.getElementById('memoText'); el.value = 'hola'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await es.pg.waitForTimeout(1500);
    const l1b = await es.pg.evaluate(() => (document.getElementById('memoSt') || {}).textContent || '');
    const JP = /[぀-ヿ㐀-鿿]/;
    ok(l1a && l1b && !JP.test(l1a) && !JP.test(l1b), 'T-L1 スペイン語：状態の行に日本語が残らない', { l1a, l1b });
    await es.ctx.close();
  } finally { await browser.close(); srv.close(); }

  // T-R1 版の番号がそろっている
  const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const r1 = {
    html: (rd('index.html').match(/name="app-version" content="([^"]+)"/) || [])[1],
    js: (rd('app.js').match(/APP_JS_VER = '([^']+)'/) || [])[1],
    sw: (rd('sw.js').match(/const APP_CACHE = '([^']+)'/) || [])[1]
  };
  // 2026.13.183 から：番号の決め打ちをやめ、3か所がそろっていて 2026.13.182 以上かを見る（次の版でも、この試験が版の上げだけで落ちないように）
  const last = Number(String(r1.html || '').split('.').pop());
  ok(/^\d{4}\.\d+\.\d+$/.test(r1.html || '') && last >= 182 && r1.js === r1.html && r1.sw === 'kuiki-app-v' + last, 'T-R1 版の番号（index.html・app.js・sw.js）', r1);

  ok(errs.length === 0, 'T-Z1 画面のエラーが無い（日本語・スペイン語）', errs.slice(0, 5));
  console.log(ng ? `結果：不合格（NG ${ng}）` : '結果：合格');
  process.exit(ng ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
