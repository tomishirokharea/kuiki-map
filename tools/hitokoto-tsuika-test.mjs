#!/usr/bin/env node
/* =====================================================================
   毎日はじめのひと言に2つの言葉を足す　の試験（2026.13.181・2026-12-02）
   ・聖書レッスンの言葉：ふだんの言葉の17番目（日本語の人だけ）
   ・留守の言葉：人ごとに60日の区切り。区切りが進んだ最初のひと言で1回だけ。天気・個人の言葉の日は見送る
   使い方（リポジトリのいちばん上で）：node tools/hitokoto-tsuika-test.mjs
   必要なもの：playwright と chromium。試作モード（GAS のURLなし）で、ネットにはつながない
   設計：docs/superpowers/specs/2026-12-02-hitokoto-tsuika-design.md
   ===================================================================== */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.33,127.80],homeZoom:10,ageData:true};";
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const LESSON = '興味がありそうな人にストレートに聖書レッスンを勧めてみては？';
const RUSU = '留守であるということは，誰かがいつかは帰ってくる，ということです';
const SRC = 'w21/5 15ページ';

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
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof showHello === 'function', null, { timeout: 30000 });
  await pg.waitForTimeout(1200);
  await pg.evaluate(() => {
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    try { closeSheet(); } catch (e) { /* なにもしない */ }
    WX = null;
  });
  return { ctx, pg };
}

// 区切りの番号が next になる最初の日（d0 からさがす）
const FIRST_OF_NEXT = `(d0) => { const p0 = helloRusuPeriod(d0); for (let i = 1; i <= 70; i++) { const d = new Date(d0.getTime() + i * 86400000); if (helloRusuPeriod(d) > p0) return d; } return null; }`;

async function main() {
  const srv = await serve();
  const port = srv.address().port;
  const browser = await chromium.launch();
  const errs = [];
  try {
    // ---------- 日本語 ----------
    const ja = await open(browser, port, 'ja', errs);
    const pg = ja.pg;

    const t1 = await pg.evaluate(() => ({ base: HELLO_WORDS.length, list: helloWordsList().length, last: helloWordsList()[helloWordsList().length - 1], first16: helloWordsList().slice(0, 16).join('|') === HELLO_WORDS.join('|') }));
    ok(t1.base === 16 && t1.list === 17 && t1.first16, 'T1 日本語：ふだんの言葉は16文のまま、選ぶのは17文', t1);
    ok(t1.last === LESSON, 'T1 17番目が聖書レッスンの言葉', t1.last);

    const t2 = await pg.evaluate(L => {
      WX = null; let n = 0;
      for (let i = 0; i < 120; i++) { const d = new Date(2026, 11, 2 + i, 9); if (helloWord(myData(), null, d) === L) n++; }
      return n;
    }, LESSON);
    ok(t2 >= 1, 'T2 日本語：120日のあいだに聖書レッスンの言葉の日がある', t2);

    const t3 = await pg.evaluate(() => {
      WX = null; lsDel(helloRusuKey());
      const d0 = new Date(2026, 11, 2, 9);
      const due = helloRusuDue(myData(), d0);
      return { due, rec: lsGet(helloRusuKey()), p: String(helloRusuPeriod(d0)) };
    });
    ok(t3.due === false && t3.rec === t3.p, 'T3 記録がない日は出さず、今の区切りを記録する', t3);

    const t3b = await pg.evaluate(() => {
      WX = null; lsSet(helloRusuKey(), 'abc');
      const d0 = new Date(2026, 11, 2, 9);
      let due = null, err = '';
      try { due = helloRusuDue(myData(), d0); } catch (e) { err = String(e); }
      return { due, err, rec: lsGet(helloRusuKey()), p: String(helloRusuPeriod(d0)) };
    });
    ok(t3b.due === false && !t3b.err && t3b.rec === t3b.p, 'T3b 記録が壊れていても、エラーにならず記録しなおす', t3b);

    const t3c = await pg.evaluate(() => {
      // 時計が先に進んでいた日に開いて、未来の区切りが残った人：今の区切りに直して出さない（次の区切りでまた出る）
      WX = null; const d0 = new Date(2026, 11, 2, 9), p = helloRusuPeriod(d0);
      lsSet(helloRusuKey(), String(p + 20));
      const due = helloRusuDue(myData(), d0), rec = lsGet(helloRusuKey());
      let later = false;
      for (let i = 1; i <= 70 && !later; i++) later = helloRusuDue(myData(), new Date(2026, 11, 2 + i, 9));
      return { due, rec, p: String(p), later };
    });
    ok(t3c.due === false && t3c.rec === t3c.p && t3c.later === true, 'T3c 未来の区切りが残っていても、今の区切りに直し、次の区切りで出る', t3c);

    const t4 = await pg.evaluate(fn => {
      const firstOfNext = eval(fn);
      WX = null; const d0 = new Date(2026, 11, 2, 9);
      lsSet(helloRusuKey(), String(helloRusuPeriod(d0)));
      const same = helloRusuDue(myData(), d0);
      const nx = firstOfNext(d0);
      const late = new Date(nx.getTime() + 3 * 86400000);
      const lateSame = helloRusuPeriod(late) === helloRusuPeriod(nx);
      return { same, at: helloRusuDue(myData(), nx), late: helloRusuDue(myData(), late), lateSame };
    }, FIRST_OF_NEXT);
    ok(t4.same === false && t4.at === true && t4.late === true && t4.lateSame, 'T4 同じ区切りは出さず、次の区切りは当日も3日後も出る', t4);

    const t4b = await pg.evaluate(() => {
      WX = null; const d0 = new Date(2026, 11, 2, 9);
      lsDel(helloRusuKey()); helloRusuDue(myData(), d0);
      const days = [];
      for (let i = 1; i <= 365; i++) {
        const d = new Date(2026, 11, 2 + i, 9);
        if (helloRusuDue(myData(), d)) { days.push(i); lsSet(helloRusuKey(), String(helloRusuPeriod(d))); }
      }
      let minGap = 999; for (let k = 1; k < days.length; k++) minGap = Math.min(minGap, days[k] - days[k - 1]);
      return { n: days.length, minGap, first: days[0] };
    });
    ok(t4b.n >= 5 && t4b.n <= 7 && t4b.minGap >= 50 && t4b.first <= 60, 'T4b 1年で5〜7回、50日以上あけ、最初は60日以内', t4b);

    const t4c = await pg.evaluate(() => {
      // 人ごとに区切りの日がずれる（hsh が違う2人で、最初の区切りの日が同じでない）
      const ids = Store.data.users.map(u => u.id).slice(0, 6), keep = Store.data.currentUser, firsts = new Set();
      ids.forEach(id => {
        Store.data.currentUser = id; const d0 = new Date(2026, 11, 2, 9), p0 = helloRusuPeriod(d0);
        for (let i = 1; i <= 70; i++) { const d = new Date(2026, 11, 2 + i, 9); if (helloRusuPeriod(d) > p0) { firsts.add(i); break; } }
      });
      Store.data.currentUser = keep;
      return { users: ids.length, distinct: firsts.size };
    });
    ok(t4c.users < 2 || t4c.distinct >= 2, 'T4c 人ごとに区切りの日がずれる', t4c);

    const t5 = await pg.evaluate(fn => {
      const firstOfNext = eval(fn);
      const d0 = new Date(2026, 11, 2, 9);
      WX = null; lsSet(helloRusuKey(), String(helloRusuPeriod(d0)));
      const nx = firstOfNext(d0);
      WX = { at: new Date().toISOString(), r: 1, t: 20, tx: 24, tn: 18, p: 80 };
      const wet = helloRusuDue(myData(), nx), recWet = lsGet(helloRusuKey());
      WX = null;
      const dry = helloRusuDue(myData(), nx);
      return { wet, dry, kept: recWet === String(helloRusuPeriod(d0)) };
    }, FIRST_OF_NEXT);
    ok(t5.wet === false && t5.kept && t5.dry === true, 'T5 雨の日は見送り、記録は進めない。天気がなければ出る', t5);

    const t6 = await pg.evaluate(fn => {
      const firstOfNext = eval(fn);
      const d0 = new Date(2026, 11, 2, 9);
      WX = null; lsSet(helloRusuKey(), String(helloRusuPeriod(d0)));
      const nx = firstOfNext(d0), orig = helloPersonal;
      helloPersonal = () => 'あと少し。今日も、いっしょにがんばりましょう。';
      let due; try { due = helloRusuDue(myData(), nx); } finally { helloPersonal = orig; }
      return { due };
    }, FIRST_OF_NEXT);
    ok(t6.due === false, 'T6 個人の言葉の日は出さない', t6);

    const t7 = await pg.evaluate(() => {
      WX = null; UI.mode = 'detail'; UI.hello = 'on';
      const now = new Date(), p = helloRusuPeriod(now);
      lsSet(helloRusuKey(), String(p - 1));
      localStorage.setItem('kuiki_obi_last', 'S3');
      lsDel(helloKey());
      // みんなの奉仕が選べる日のふりをする（呼ばれたら種類を記録して文を返す）。留守の言葉の日は呼ばれないこと
      const origObi = ObiR.helloText; let obiCalled = 0;
      ObiR.helloText = () => { obiCalled++; localStorage.setItem('kuiki_obi_last', 'S1'); return { text: 'みんなの奉仕の文', k: 'S1' }; };
      try { showHello(); } finally { ObiR.helloText = origObi; }
      const el = document.getElementById('hello');
      const r = {
        shown: !el.hidden,
        title: (document.getElementById('helloTitle') || {}).textContent || '',
        src: ((document.querySelector('#hello .hwx') || {}).textContent || '').trim(),
        obiMark: !!document.querySelector('#hello .hobi'),
        obiLast: localStorage.getItem('kuiki_obi_last'), obiCalled,
        rec: lsGet(helloRusuKey()), p: String(p)
      };
      return r;
    });
    ok(t7.shown && t7.title === RUSU, 'T7 区切りが来た日のひと言は留守の言葉', t7);
    ok(t7.src.includes(SRC) && !t7.obiMark, 'T7 出典が出て、みんなの奉仕の印は出ない', t7);
    ok(t7.obiLast === 'S3' && t7.obiCalled === 0 && t7.rec === t7.p, 'T7 みんなの奉仕の記録は変わらず、区切りを記録する', t7);

    // T10（390）：留守の言葉のひと言で横のはみ出しがない
    const ov390 = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(ov390 <= 0, 'T10 幅390：横のはみ出しがない', ov390);

    const t7b = await pg.evaluate(() => {
      closeHello(true); lsDel(helloKey()); showHello();
      return (document.getElementById('helloTitle') || {}).textContent || '';
    }, RUSU);
    ok(t7b !== RUSU && t7b !== '', 'T7 同じ区切りでもう一度開いても、留守の言葉は出ない', t7b);

    const t8 = await pg.evaluate(() => {
      closeHello(true); UI.mode = 'simple'; lsDel(helloKey());
      lsSet(helloRusuKey(), String(helloRusuPeriod(new Date()) - 1));
      showHello();
      const r = { hidden: document.getElementById('hello').hidden };
      UI.mode = 'detail';
      return r;
    });
    ok(t8.hidden === true, 'T8 かんたんモードでは出ない', t8);
    await ja.ctx.close();

    // T10（1280）
    const wide = await open(browser, port, 'ja', errs, 1280);
    const ov1280 = await wide.pg.evaluate(() => {
      WX = null; UI.mode = 'detail'; UI.hello = 'on';
      lsSet(helloRusuKey(), String(helloRusuPeriod(new Date()) - 1)); lsDel(helloKey()); showHello();
      return { t: (document.getElementById('helloTitle') || {}).textContent, ov: document.documentElement.scrollWidth - window.innerWidth };
    });
    ok(ov1280.t === RUSU && ov1280.ov <= 0, 'T10 幅1280：留守の言葉が出て、横のはみ出しがない', ov1280);
    await wide.ctx.close();

    // ---------- スペイン語 ----------
    const es = await open(browser, port, 'es', errs);
    const t9 = await es.pg.evaluate(([L, fn]) => {
      const firstOfNext = eval(fn);
      WX = null; const d0 = new Date(2026, 11, 2, 9);
      lsSet(helloRusuKey(), String(helloRusuPeriod(d0)));
      const due = helloRusuDue(myData(), firstOfNext(d0));
      let n = 0; for (let i = 0; i < 400; i++) { if (helloWord(myData(), null, new Date(2026, 11, 2 + i, 9)) === L) n++; }
      return { due, lesson: n, list: helloWordsList().length };
    }, [LESSON, FIRST_OF_NEXT]);
    ok(t9.due === false && t9.lesson === 0 && t9.list === 16, 'T9 スペイン語：2つとも出さず、ふだんの言葉は16文', t9);
    await es.ctx.close();
  } finally { await browser.close(); srv.close(); }

  ok(errs.length === 0, 'T10 画面のエラーが無い', errs.slice(0, 5));
  console.log(ng ? `結果：不合格（NG ${ng}）` : '結果：合格');
  process.exit(ng ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
