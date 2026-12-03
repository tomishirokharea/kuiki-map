#!/usr/bin/env node
/* =====================================================================
   「この奉仕年度は、全区域の○%を回ることができました」（みんなの奉仕 S5）を年に4回に　の試験（2026.13.184・2026-12-04）
   ・S5 は 11月・2月・5月・8月（奉仕年度の3か月ごとの最後の月）に、端末ごと1回だけ。その月のみんなの奉仕の日に先に出す
   ・ObiR.pick（4引数）・ObiR.eligible の動きは今までどおり（auto の試験が使う）
   使い方（リポジトリのいちばん上で）：node tools/obi-s5-hindo-test.mjs
   必要なもの：playwright と chromium。試作モード（GAS のURLなし）で、ネットにはつながない
   設計：docs/superpowers/specs/2026-12-04-kanryou-ritsu-hindo-design.md
   ===================================================================== */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.33,127.80],homeZoom:10,ageData:true};";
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

// ページの中で使う道具（文字列で渡して eval する）
const KIT = `({
  sy: t => t.getFullYear() + (t.getMonth() >= 8 ? 1 : 0),
  // その日のみんなの奉仕のまとめ（きのうの S3 と、cv＝全区域の進み具合）
  mk(t, cv) {
    const o = { at: new Date(t.getTime() - 3600000).toISOString(), d: ObiR.dates(t).d, w: ObiR.dates(t).w, it: [{ k: 'S3', n: 20, m: 5 }] };
    if (cv) o.cv = { y: this.sy(t), all: 100, done: 40 };
    return o;
  },
  obiDay: t => { const s = helloSeed(t); return (s.day + s.hsh) % 2 === 0; },
  day: (y, m, d) => new Date(y, m, d, 9),
  reset() { localStorage.removeItem('kuiki_obi_s5'); localStorage.removeItem('kuiki_obi_last'); }
})`;

async function main() {
  const srv = await serve();
  const port = srv.address().port;
  const browser = await chromium.launch();
  const errs = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
    await ctx.route(/cyberjapandata|fonts\.googleapis|fonts\.gstatic|script\.google|open-meteo/, r => r.abort());
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 200)));
    await pg.goto(`http://127.0.0.1:${port}/index.html?lang=ja`, { waitUntil: 'load' });
    await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && window.ObiR && typeof helloSeed === 'function', null, { timeout: 30000 });
    await pg.waitForTimeout(800);

    const q1 = await pg.evaluate(() => {
      const r = {};
      for (let i = 0; i < 12; i++) { const t = new Date(2026, 8 + i, 15, 9); r[`${t.getFullYear()}-${t.getMonth() + 1}`] = ObiR.s5Quarter(t); }
      return r;
    });
    const want = { '2026-9': null, '2026-10': null, '2026-11': '2027-0', '2026-12': null, '2027-1': null, '2027-2': '2027-1', '2027-3': null, '2027-4': null, '2027-5': '2027-2', '2027-6': null, '2027-7': null, '2027-8': '2027-3' };
    ok(JSON.stringify(q1) === JSON.stringify(want), 'Q1 S5 を出す月は 11・2・5・8 月だけ、印は奉仕年度と3か月の番号', q1);

    const q2 = await pg.evaluate(kit => {
      const K = eval(kit); K.reset(); let s5 = 0, other = 0;
      for (const [y, m] of [[2026, 8], [2026, 9], [2026, 11], [2027, 0], [2027, 2], [2027, 3], [2027, 5], [2027, 6]]) {
        for (let d = 1; d <= 28; d++) {
          const t = K.day(y, m, d); if (!K.obiDay(t)) continue;
          OBI = K.mk(t, true); const r = ObiR.helloText(t);
          if (r && r.k === 'S5') s5++; else if (r) other++;
        }
      }
      return { s5, other, rec: localStorage.getItem('kuiki_obi_s5') };
    }, KIT);
    ok(q2.s5 === 0 && q2.other > 0 && q2.rec === null, 'Q2 11・2・5・8 月以外は、みんなの奉仕の日でも S5 を出さない', q2);

    const q3 = await pg.evaluate(kit => {
      const K = eval(kit); K.reset(); const hits = []; let first = null;
      for (let d = 1; d <= 30; d++) {
        const t = K.day(2026, 10, d); if (!K.obiDay(t)) continue;
        if (first === null) first = d;
        OBI = K.mk(t, true); const r = ObiR.helloText(t);
        if (r && r.k === 'S5') hits.push(d);
      }
      return { hits, first, rec: localStorage.getItem('kuiki_obi_s5') };
    }, KIT);
    ok(q3.hits.length === 1 && q3.hits[0] === q3.first && q3.rec === '2027-0', 'Q3 11月：はじめのみんなの奉仕の日に S5、その月はもう出ない', q3);

    const q4 = await pg.evaluate(kit => {
      const K = eval(kit); K.reset(); const months = [];
      for (let t = K.day(2026, 8, 1); t <= K.day(2027, 7, 31); t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 9)) {
        if (!K.obiDay(t)) continue;
        OBI = K.mk(t, true); const r = ObiR.helloText(t);
        if (r && r.k === 'S5') months.push(t.getMonth() + 1);
      }
      return months;
    }, KIT);
    ok(JSON.stringify(q4) === '[11,2,5,8]', 'Q4 1奉仕年度を毎日開いて、S5 はちょうど4回（11・2・5・8 月）', q4);

    const q5 = await pg.evaluate(kit => {
      const K = eval(kit); K.reset(); const log = [];
      let withCv = false;
      for (let d = 1; d <= 28; d++) {
        const t = K.day(2027, 1, d); if (!K.obiDay(t)) continue;
        OBI = K.mk(t, withCv); const r = ObiR.helloText(t);
        log.push({ d, cv: withCv, k: r && r.k, rec: localStorage.getItem('kuiki_obi_s5') });
        withCv = true; // 2回目のみんなの奉仕の日から数が届く
      }
      return log.slice(0, 3);
    }, KIT);
    ok(q5[0].k !== 'S5' && q5[0].rec === null && q5[1].k === 'S5' && q5[1].rec === '2027-1', 'Q5 数がない日は S5 なし・印なし。数が届いた次の日に S5', q5);

    const q6 = await pg.evaluate(kit => {
      const K = eval(kit); const t = K.day(2026, 11, 10), o = K.mk(t, true);
      const el = ObiR.eligible(o, t).map(x => x.k);
      let s5 = 0; for (let i = 0; i < 20; i++) { const r = ObiR.pick(o, t, null, () => (i + 0.5) / 20); if (r && r.k === 'S5') s5++; }
      let s5no = 0; for (let i = 0; i < 20; i++) { const r = ObiR.pick(o, t, null, () => (i + 0.5) / 20, true); if (r && r.k === 'S5') s5no++; }
      return { el, s5, s5no };
    }, KIT);
    ok(q6.el.includes('S5') && q6.s5 > 0 && q6.s5no === 0, 'Q6 eligible と4引数の pick は今までどおり S5 を含む（5つ目が真なら外す）', q6);

    const q7 = await pg.evaluate(kit => {
      const K = eval(kit); K.reset();
      let t = K.day(2027, 4, 1); while (!K.obiDay(t)) t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 9);
      OBI = K.mk(t, true);
      const st = D().settings, keep = st.obiOn; st.obiOn = 0;
      const off = ObiR.helloText(t); st.obiOn = keep;
      localStorage.setItem('kuiki_obi_s5', '{壊れた');
      const r = ObiR.helloText(t);
      return { off, k: r && r.k, rec: localStorage.getItem('kuiki_obi_s5') };
    }, KIT);
    ok(q7.off === null, 'Q7 区域係が「使わない」なら null のまま', q7);
    ok(q7.k === 'S5' && q7.rec === '2027-2', 'Q7 壊れた印は「まだ出していない」として扱う', q7);

    await ctx.close();
  } finally { await browser.close(); srv.close(); }

  ok(errs.length === 0, 'Q8 画面のエラーが無い', errs.slice(0, 5));
  console.log(ng ? `結果：不合格（NG ${ng}）` : '結果：合格');
  process.exit(ng ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
