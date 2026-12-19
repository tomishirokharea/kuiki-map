// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/heya-mae-kiroku-test.mjs [ポート]
// 2026-12-19 こまったこと ag8jam：集合住宅の部屋の画面は「前回」の1件だけで、前の留守の日時が消えたように見えた。
// 「前回」の下に、その前の記録も2回分まで出す（R A さんの決め）
//  HM-1  記録なし：「はじめて訪ねる部屋」だけ
//  HM-2  記録1件：前回だけ（「その前」は出さない）
//  HM-3  記録2件：前回＋その前（新しい順）
//  HM-4  記録4件：前回＋その前＋さらに前の3行まで（4件めは出さない）
//  HM-5  スペイン語でも訳される（日本語が残らない・時間帯で入れた自分の記録「12/5（夕方）」も）
//  HM-7  区域を受け取った人：前回の行の「受け取る前」の札と「その前」がいっしょに出る
//  HM-8  スマホの幅（375×667）で、記録4件・部屋の多い建物でも、会えた・留守のボタンが見える
//  HM-6  スマホ・PC の幅で、画面のエラーがない
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const cfg = lang => `window.KUIKI_CONFIG={apiUrl:'',lang:'${lang}',homeView:[26.18,127.68],homeZoom:16,ageData:true};`;
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0, all = 0;
const ok = (c, name, got) => { all++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

async function run(vp, tag, lang) {
  const ctx = await b.newContext({ viewport: vp, timezoneId: 'Asia/Tokyo', locale: 'ja-JP' });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.addInitScript(l => { try { localStorage.setItem('kuiki_lang', l); } catch (e) {} }, lang);
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: cfg(lang) }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openAptSeq === 'function');
  await pg.waitForTimeout(800);
  await pg.evaluate(() => document.querySelectorAll('.splash,#splash').forEach(e => e.remove()));
  // 記録の数 n（新しい順に 1・10・20・30 日前。結果は 留・留・会・留）
  const scene = (n, o = {}) => pg.evaluate(async ([n, o]) => {
    const DAY = 864e5, now = Date.now(), iso = d => new Date(now - d * DAY).toISOString();
    const h = D().houses.find(x => x.type === 'apt' && x.units.length >= (o.big ? 12 : 2) && x.terrId && !hasSkip(x));
    D().settings.skipDays = 30;
    const u = h.units[0];
    h.units.forEach(x => { delete D().dnc[K(h.id, x)]; });
    D().visits = D().visits.filter(v => v.houseId !== h.id);
    const days = [1, 10, 20, 30], res = ['away', 'away', 'met', 'away'];
    for (let i = 0; i < n; i++) D().visits.push({ id: 'hm' + i, houseId: h.id, unit: u, result: res[i], at: iso(days[i]), by: o.band && i === 1 ? me().id : 'other' });
    if (o.band) hjNote('hm1', { b: '夕方' }); // 2件め（その前）は時間帯で入れた自分の記録
    buildIndex();
    const t = terrById(h.terrId); t.helpers = []; delete t.roundFrom; focusCard = null; D().awayCards = [];
    if (o.hold) { t.holder = me().id; t.lentAt = iso(0.5); } else { t.holder = null; t.lentAt = null; t.returnedAt = iso(40); }
    openAptSeq(h.id, u);
    await new Promise(r => setTimeout(r, 300)); // 訳が当たるのを待つ
    const p = document.querySelector('#sheet .prevrec');
    const want = [1, 10, 20].slice(0, n).map(d => fmtWhenV({ at: iso(d) }));
    const S = document.querySelector('#sheet'), sr = S.getBoundingClientRect(), btn = S.querySelector('[data-res="away"], .resbtn, .seqsteps button');
    const bb = btn ? btn.getBoundingClientRect() : null;
    return { lines: p ? p.innerText.split('\n').map(s => s.trim()) : null, want, tag: !!(p && p.querySelector('.pvtag')),
      btnIn: bb ? bb.top >= sr.top && bb.bottom <= sr.bottom : null, units: h.units.length };
  }, [n, o]);

  let r = await scene(0);
  if (lang === 'ja') {
    ok(r.lines && r.lines.length === 1 && r.lines[0] === 'はじめて訪ねる部屋', `HM-1 [${tag}] 記録なし：はじめて訪ねる部屋`, r);
    r = await scene(1);
    ok(r.lines.length === 1 && r.lines[0] === `前回：${r.want[0]}　留守`, `HM-2 [${tag}] 記録1件：前回だけ`, r);
    r = await scene(2);
    ok(r.lines.length === 2 && r.lines[1] === `その前：${r.want[1]}　留守`, `HM-3 [${tag}] 記録2件：前回＋その前`, r);
    r = await scene(4);
    ok(r.lines.length === 3 && r.lines[0] === `前回：${r.want[0]}　留守` && r.lines[1] === `その前：${r.want[1]}　留守` && r.lines[2] === `さらに前：${r.want[2]}　会えた`,
      `HM-4 [${tag}] 記録4件：3行まで`, r);
    r = await scene(3, { hold: true });
    ok(r.tag && r.lines.length === 3 && /^前回：.*留守\s*受け取る前$/.test(r.lines[0]) && r.lines[1] === `その前：${r.want[1]}　留守`, `HM-7 [${tag}] 受け取る前の札とその前がいっしょに出る`, r);
    if (vp.width < 400) { r = await scene(4, { big: true }); ok(r.btnIn === true && r.units >= 12, `HM-8 [${tag}] 記録4件でも会えた・留守のボタンが見える`, r); }
  } else {
    r = await scene(4, { band: true });
    ok(r.lines && r.lines.length === 3 && /\(atardecer\)/.test(r.lines[1]) && r.lines.every(s => !/[\u3040-\u30ff\u4e00-\u9fff]/.test(s)) && /^Anterior:/.test(r.lines[1]) && /^Antes:/.test(r.lines[2]),
      `HM-5 [${tag}] スペイン語でも訳される`, r);
  }
  ok(errs.length === 0, `HM-6 [${tag}] 画面のエラーなし`, errs);
  await ctx.close();
}
await run({ width: 375, height: 667 }, 'スマホ', 'ja');
await run({ width: 1280, height: 900 }, 'PC', 'ja');
await run({ width: 390, height: 844 }, 'スマホ・es', 'es');
await b.close();
console.log(`heya-mae-kiroku: ${all - ng}/${all} 合格`);
process.exit(ng ? 1 : 0);
