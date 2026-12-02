#!/usr/bin/env node
/* =====================================================================
   月の予定の印刷（掲示板用）：月の欄と年　の試験（2026.13.183・2026-12-02）
   利用者の声 wy65zp：12/2 に「12月の予定を印刷」を押すと「12月の予定は、まだ入っていません」と出た。
   月の欄は 2027年12月（はじめは来月＝2027年1月。iPhone の月の欄で月だけを 12 に回すと、年は 2027 のまま）。
   ボタンと確認には「12月」としか出ず、年のちがいに気づけなかった。
   確かめること
   ・P1〜P4 はじめの月：来月に予定があれば来月。来月がなく今月にあれば今月。どちらもなければ来月（今までどおり）
   ・P5    月の欄を変えると、ボタンが「○年○月の予定を印刷」になる。空の欄は「この月の予定を印刷」（今までどおり）
   ・P6    空の月を印刷しようとすると、確認に年が出る。前後の年の同じ月に予定があれば、そのことと直し方を出す
   ・P7    予定のある月は確認なしで印刷し、その月の予定が入る
   ・P8    監督は自分のグループと全体の予定だけで数える（ほかのグループの予定では、はじめの月を変えない）
   ・P9    司会者だけの人には月の欄を出さない（今までどおり）
   ・P10   スペイン語：ボタンと確認に日本語が残らない
   ・P11   画面のエラーが無い
   ・P12   版の番号がそろっている
   ・P13   描き直し（同期）のあとも、自分で変えた月が残る（監査 I-1）
   ・P17・P18 自分で変えていない月は描き直しで計算し直す。自分で変えた月も、月が変わったら計算し直す
   ・P14〜P16 去年の同じ月は知らせない。来年・先月は知らせる（監査 I-2）
   使い方（リポジトリのいちばん上で）：node tools/insatsu-tsuki-test.mjs
   必要なもの：playwright と chromium。試作モード（GAS のURLなし）で、ネットにはつながない
   ===================================================================== */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.33,127.80],homeZoom:10,ageData:true};";
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const JP = /[぀-ヿ㐀-鿿]/;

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

async function open(browser, port, lang, errs) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  await ctx.route(/cyberjapandata|fonts\.googleapis|fonts\.gstatic|script\.google|open-meteo/, r => r.abort());
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(`${lang}: ${String(e && e.message || e).slice(0, 200)}`));
  await pg.clock.setFixedTime(new Date('2026-12-02T17:49:00+09:00'));
  await pg.goto(`http://127.0.0.1:${port}/index.html?lang=${lang}`, { waitUntil: 'load' });
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof renderHome === 'function', null, { timeout: 30000 });
  await pg.waitForTimeout(1200);
  await pg.evaluate(() => {
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    try { closeSheet(); } catch (e) { /* なにもしない */ }
    window.__printed = null;
    window.printDoc = html => { window.__printed = html; }; // 本物の印刷の画面は開かない
  });
  return { ctx, pg };
}

/* 使う人と予定を決めて、ホームを描き直す。kind：admin（区域係）／ov（グループAの監督）／leader（司会者だけ） */
const setup = (pg, kind, scheds, when) => pg.evaluate(async ([kind, scheds, when]) => {
  const d = D();
  const u = d.users[0];
  d.users.forEach(x => { if (x !== u) { x.role = x.role === 'admin' ? 'pub' : x.role; } });
  u.role = kind === 'admin' ? 'admin' : 'pub';
  u.overseer = kind === 'ov';
  u.leader = kind === 'leader';
  u.group = 'グループA';
  d.currentUser = u.id;
  d.schedules = scheds.map((s, i) => Object.assign({ id: 'tsc' + i, time: '11:30', place: '試験の会場' + i, group: '' }, s));
  const ab = document.getElementById('askBox'); if (ab) { ab.hidden = true; ab.innerHTML = ''; }
  window.__printed = null;
  const st = document.getElementById('homeSchedTools'); if (st) st.innerHTML = ''; // 前の場面で変えた月を持ちこさない
  showView('home');
  renderHome();
  await new Promise(r => setTimeout(r, 300));
  const f = document.getElementById('homeScPrintM'), l = document.getElementById('homeScPrintL');
  return { val: f ? f.value : null, label: l ? l.textContent.trim() : null, when };
}, [kind, scheds, when]);

async function setMonth(pg, v) {
  await pg.evaluate(v => {
    const f = document.getElementById('homeScPrintM');
    f.value = v;
    f.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
  await pg.waitForTimeout(250);
  return pg.evaluate(() => document.getElementById('homeScPrintL').textContent.trim());
}

async function pressPrint(pg) {
  await pg.evaluate(() => document.getElementById('homeScPrint').click());
  await pg.waitForTimeout(500);
  return pg.evaluate(() => {
    const b = document.getElementById('askBox');
    const shown = !!b && !b.hidden && !!b.querySelector('.asksheet');
    return {
      shown,
      title: shown ? (b.querySelector('#askTitle') || {}).textContent : '',
      body: shown ? ((b.querySelector('.askbody') || {}).textContent || '') : '',
      yes: shown ? b.querySelector('[data-askyes]').textContent : '',
      danger: shown ? b.querySelector('[data-askyes]').classList.contains('danger') : null,
      printed: window.__printed
    };
  });
}

async function main() {
  const srv = await serve();
  const port = srv.address().port;
  const browser = await chromium.launch();
  const errs = [];
  try {
    const { pg } = await open(browser, port, 'ja', errs);
    const DEC = { date: '2026-12-13' };

    // ---------- はじめの月（今日は 2026-12-02） ----------
    let r = await setup(pg, 'admin', [DEC], '12/02');
    ok(r.val === '2026-12' && r.label === '2026年12月の予定を印刷', 'P1 来月（1月）が空で今月（12月）に予定 → はじめは 2026年12月', r);

    r = await setup(pg, 'admin', [DEC, { date: '2027-01-10' }], '12/02');
    ok(r.val === '2027-01' && r.label === '2027年1月の予定を印刷', 'P2 来月（1月）に予定がある → はじめは来月（今までどおり）', r);

    r = await setup(pg, 'admin', [], '12/02');
    ok(r.val === '2027-01' && r.label === '2027年1月の予定を印刷', 'P3 どちらも空 → はじめは来月（今までどおり）', r);

    await pg.clock.setFixedTime(new Date('2026-11-25T10:00:00+09:00'));
    r = await setup(pg, 'admin', [DEC, { date: '2026-11-28' }], '11/25');
    ok(r.val === '2026-12' && r.label === '2026年12月の予定を印刷', 'P4 11/25：来月（12月）に予定 → はじめは来月', r);
    await pg.clock.setFixedTime(new Date('2026-12-02T17:49:00+09:00'));

    // ---------- ボタンの文字 ----------
    await setup(pg, 'admin', [DEC], '12/02');
    let lb = await setMonth(pg, '2027-12');
    ok(lb === '2027年12月の予定を印刷', 'P5 月の欄を 2027-12 に → ボタンに年も出る', lb);
    lb = await setMonth(pg, '');
    ok(lb === 'この月の予定を印刷', 'P5 月の欄が空 → 「この月の予定を印刷」（今までどおり）', lb);

    // ---------- 空の月の確認（今回の声の形） ----------
    await setMonth(pg, '2027-12');
    let p = await pressPrint(pg);
    ok(p.shown && p.title === 'このまま印刷しますか？', 'P6 空の月 → 確認が出る', p);
    ok(/^2027年12月の予定は、まだ入っていません。/.test(p.body), 'P6 確認に年（2027年）が出る', p.body);
    ok(/2026年12月には予定が1件あります。/.test(p.body) && /月の欄/.test(p.body), 'P6 2026年12月に予定があることと、直し方が出る', p.body);
    ok(p.yes === '印刷する' && p.danger === false, 'P6 ボタンは「印刷する」で、消すときの赤い形ではない', p);
    await pg.evaluate(() => document.querySelector('#askBox [data-askno]').click());
    await pg.waitForTimeout(250);
    let pr = await pg.evaluate(() => window.__printed);
    ok(pr === null, 'P6 「やめる」→ 印刷しない', !!pr);

    // 前後の年にも予定がない空の月：今までどおりの確認（年つき）
    await setMonth(pg, '2027-03');
    p = await pressPrint(pg);
    ok(p.shown && p.body === '2027年3月の予定は、まだ入っていません。', 'P6 前後の年にも予定がない → 年つきの短い確認', p.body);
    await pg.evaluate(() => document.querySelector('#askBox [data-askyes]').click());
    await pg.waitForTimeout(400);
    pr = await pg.evaluate(() => window.__printed);
    ok(!!pr && pr.includes('2027年3月　奉仕の予定'), 'P6 「印刷する」→ 空の月も今までどおり印刷できる', !!pr);

    // ---------- 予定のある月 ----------
    await pg.evaluate(() => { window.__printed = null; });
    await setMonth(pg, '2026-12');
    p = await pressPrint(pg);
    ok(!p.shown && !!p.printed && p.printed.includes('2026年12月　奉仕の予定') && p.printed.includes('試験の会場0'), 'P7 予定のある月 → 確認なしで、その月の予定を印刷', { shown: p.shown, has: !!p.printed });

    // ---------- 描き直し（同期）のあとも、自分で変えた月が残る（監査 I-1） ----------
    await setup(pg, 'admin', [DEC], '12/02');
    await setMonth(pg, '2027-03');
    const rr = await pg.evaluate(async () => { renderAll(true); await new Promise(r => setTimeout(r, 400)); renderHome(); await new Promise(r => setTimeout(r, 200));
      return { val: document.getElementById('homeScPrintM').value, label: document.getElementById('homeScPrintL').textContent.trim() }; });
    ok(rr.val === '2027-03' && rr.label === '2027年3月の予定を印刷', 'P13 描き直しのあとも、自分で変えた月（2027年3月）のまま', rr);
    // 自分で変えていない「はじめの月」は、描き直すたびに計算し直す（再監査 I-1）
    await setup(pg, 'admin', [DEC], '12/02');
    const r17 = await pg.evaluate(async () => {
      const a = document.getElementById('homeScPrintM').value;
      D().schedules.push({ id: 'tscJan', date: '2027-01-10', time: '10:00', place: 'x', group: '' });
      renderHome(); await new Promise(r => setTimeout(r, 200));
      return { a, b: document.getElementById('homeScPrintM').value, label: document.getElementById('homeScPrintL').textContent.trim(), picked: document.getElementById('homeScPrintM').dataset.picked || '' };
    });
    ok(r17.a === '2026-12' && r17.b === '2027-01' && r17.label === '2027年1月の予定を印刷' && !r17.picked, 'P17 変えていなければ、1月の予定が届いた描き直しで来月（2027年1月）にもどる', r17);
    // 自分で変えた月も、月が変わったら計算し直す
    await setup(pg, 'admin', [DEC], '12/02');
    await setMonth(pg, '2027-03');
    await pg.clock.setFixedTime(new Date('2027-01-05T10:00:00+09:00'));
    const r18 = await pg.evaluate(async () => { renderHome(); await new Promise(r => setTimeout(r, 200)); return document.getElementById('homeScPrintM').value; });
    ok(r18 === '2027-02', 'P18 12月に変えた月は、1月になったら残さず、はじめの月（来月＝2027年2月）にする', r18);
    await pg.clock.setFixedTime(new Date('2026-12-02T17:49:00+09:00'));

    // ---------- 去年の同じ月は知らせない（監査 I-2） ----------
    await pg.clock.setFixedTime(new Date('2027-12-01T10:00:00+09:00'));
    await setup(pg, 'admin', [DEC], '2027-12-01');
    await setMonth(pg, '2027-12');
    p = await pressPrint(pg);
    ok(p.shown && p.body === '2027年12月の予定は、まだ入っていません。', 'P14 2027/12/1：空の2027年12月 → 去年（2026年12月）の予定は知らせない', p.body);
    await pg.evaluate(() => document.querySelector('#askBox [data-askno]').click());
    await pg.waitForTimeout(250);
    // 1月の逆向き：12月に「来年の1月」のつもりで、年を回さずに今年の1月をえらんだとき
    await pg.clock.setFixedTime(new Date('2026-12-20T10:00:00+09:00'));
    await setup(pg, 'admin', [DEC, { date: '2027-01-10' }], '12/20');
    await setMonth(pg, '2026-01');
    p = await pressPrint(pg);
    ok(/^2026年1月の予定は、まだ入っていません。2027年1月には予定が1件あります。/.test(p.body), 'P15 12/20：空の2026年1月 → 2027年1月の予定を知らせる', p.body);
    await pg.evaluate(() => document.querySelector('#askBox [data-askno]').click());
    await pg.waitForTimeout(250);
    // 先月は知らせる（12/2 に、まだ印刷していない11月の分を見たいとき）
    await pg.clock.setFixedTime(new Date('2026-12-02T17:49:00+09:00'));
    await setup(pg, 'admin', [{ date: '2026-11-28' }], '12/02');
    await setMonth(pg, '2027-11');
    p = await pressPrint(pg);
    ok(/2026年11月には予定が1件あります。/.test(p.body), 'P16 先月（2026年11月）の予定は知らせる', p.body);
    await pg.evaluate(() => document.querySelector('#askBox [data-askno]').click());
    await pg.waitForTimeout(250);

    // ---------- 監督：ほかのグループの予定では、はじめの月を変えない ----------
    r = await setup(pg, 'ov', [{ date: '2026-12-13', group: 'グループB' }], '12/02');
    ok(r.val === '2027-01', 'P8 監督：12月にほかのグループの予定だけ → はじめは来月', r);
    r = await setup(pg, 'ov', [{ date: '2026-12-13', group: 'グループA' }], '12/02');
    ok(r.val === '2026-12', 'P8 監督：12月に自分のグループの予定 → はじめは今月', r);
    await setMonth(pg, '2027-12');
    p = await pressPrint(pg);
    ok(/2026年12月には予定が1件あります。/.test(p.body), 'P8 監督：自分のグループの予定を数えて知らせる', p.body);
    await pg.evaluate(() => document.querySelector('#askBox [data-askno]').click());
    await pg.waitForTimeout(250);
    await setup(pg, 'ov', [{ date: '2026-12-13', group: 'グループB' }], '12/02');
    await setMonth(pg, '2027-12');
    p = await pressPrint(pg);
    ok(p.shown && p.body === '2027年12月の予定は、まだ入っていません。', 'P8 監督：ほかのグループの予定は知らせない', p.body);
    await pg.evaluate(() => document.querySelector('#askBox [data-askno]').click());
    await pg.waitForTimeout(250);

    // ---------- 司会者だけ ----------
    r = await setup(pg, 'leader', [DEC], '12/02');
    ok(r.val === null, 'P9 司会者だけの人には月の欄を出さない（今までどおり）', r);

    // ---------- スペイン語 ----------
    const es = await open(browser, port, 'es', errs);
    await setup(es.pg, 'admin', [DEC], '12/02');
    await es.pg.waitForTimeout(500);
    let esl = await es.pg.evaluate(() => document.getElementById('homeScPrint').textContent.trim());
    ok(!JP.test(esl) && /2026/.test(esl) && /12/.test(esl), 'P10 スペイン語：ボタンに日本語が残らず、年と月が出る', esl);
    await setMonth(es.pg, '2027-12');
    await es.pg.waitForTimeout(400);
    esl = await es.pg.evaluate(() => document.getElementById('homeScPrint').textContent.trim());
    ok(!JP.test(esl) && /2027/.test(esl), 'P10 スペイン語：月の欄を変えたあとも日本語が残らない', esl);
    p = await pressPrint(es.pg);
    await es.pg.waitForTimeout(400);
    const esa = await es.pg.evaluate(() => { const b = document.getElementById('askBox'); return b ? b.innerText : ''; });
    ok(p.shown && !JP.test(esa) && /2027/.test(esa) && /2026/.test(esa), 'P10 スペイン語：確認に日本語が残らない', esa);
    await es.pg.evaluate(() => document.querySelector('#askBox [data-askno]').click());
    await es.pg.waitForTimeout(250);
    await setMonth(es.pg, '2027-03');
    p = await pressPrint(es.pg);
    await es.pg.waitForTimeout(400);
    const esb = await es.pg.evaluate(() => { const b = document.getElementById('askBox'); return b ? b.innerText : ''; });
    ok(p.shown && !JP.test(esb), 'P10 スペイン語：短い確認にも日本語が残らない', esb);

    ok(errs.length === 0, 'P11 画面のエラーが無い', errs);

    // ---------- 版の番号がそろっている（index.html・app.js・sw.js） ----------
    const html = (/name="app-version" content="([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')) || [])[1];
    const js = (/var APP_JS_VER = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8')) || [])[1];
    const sw = (/const APP_CACHE = 'kuiki-app-v(\d+)'/.exec(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8')) || [])[1];
    const last = Number(String(html || '').split('.').pop());
    ok(/^\d{4}\.\d+\.\d+$/.test(html || '') && last >= 183 && js === html && sw === String(last), 'P12 版の番号が3か所でそろっていて、2026.13.183 以上', { html, js, sw });
  } finally {
    await browser.close();
    srv.close();
  }
  console.log(ng ? `結果：不合格 ${ng} 件` : '結果：合格');
  process.exit(ng ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
