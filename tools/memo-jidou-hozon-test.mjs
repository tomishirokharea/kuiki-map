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

    await ja.ctx.close();
  } finally { await browser.close(); srv.close(); }

  ok(errs.length === 0, 'Z 画面のエラーが無い', errs.slice(0, 5));
  console.log(ng ? `結果：不合格（NG ${ng}）` : '結果：合格');
  process.exit(ng ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
