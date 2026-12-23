// 使い方：リポジトリの上で python3 -m http.server 8766 を動かしてから  node tools/heya-henshu-sugu-test.mjs http://localhost:8766
// 2026-12-23 R A さん：建物の編集で部屋を押して「種別・記録」を押すと、ふだんの記録の画面が出て、
// 「この部屋の編集」をもう一度押さないと種別などを直せない。すぐ直せるように。訪問の記録の項目はいらない（建物の編集から来たときだけ。ふだんの記録の画面はそのまま）。
//  HS-1  建物の編集の部屋のボタンは「種別・印」（「種別・記録」は出ない）
//  HS-2  押すと、この部屋の編集（印・種別・部屋の名前）がはじめから出る（たたんだ枠ではない）
//  HS-3  会えた・留守、これまでの記録、道順、建物のメモ（エレベーター）、再訪問に入れるは出ない
//  HS-4  種別を変えると保存され、同じ画面（編集だけ）のまま
//  HS-5  印（注意）を保存できる・同じ画面のまま
//  HS-6  「← 建物の編集にもどる」（上）と「建物の編集にもどる」（下）で建物の編集にもどる
//  HS-7  ふだんの記録の画面（地図から）は今までどおり：会えた・留守・これまでの記録・たたんだ「この部屋の編集」
//  HS-8  拒否の部屋でも、建物から来たら編集だけ（拒否のお知らせ・記録のボタンは出ない）
//  HS-9  PC でも同じ・エラーなし
import { chromium } from 'playwright';
const ROOT = process.argv[2] || 'http://localhost:8766';
const SHOT = process.env.SHOT || '';
const b = await chromium.launch();
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK  ' : 'NG  ') + m); if (!c) fails++; };
async function page(vp) {
  const ctx = await b.newContext(Object.assign({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }, vp));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => { const u = r.request().url(); if (/gsi\.go\.jp|fonts\.g|open-meteo|script\.google/.test(u)) return r.abort(); return r.continue(); });
  await pg.goto(ROOT + '/index.html?renshu=1');
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openBuilding === 'function');
  await pg.waitForTimeout(1000);
  await pg.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); window.__toasts = []; const o = window.toast;
    window.toast = function (m, u) { window.__toasts.push(String(m)); window.__undo = u; return o.apply(this, arguments); };
    window.__asks = []; window.__askAns = true; window.ask = async (m, o) => { window.__asks.push(o || { m }); return window.__askAns; };
    UI.mode = 'detail'; uiSave(); applyUi(); });
  return { ctx, pg, errs };
}
const mk = (pg, units, extra) => pg.evaluate(([units, extra]) => {
  const t = D().territories[0], h0 = D().houses.find(h => h.terrId === t.id);
  const h = Object.assign({ id: 'hHS' + Math.random().toString(36).slice(2, 7), terrId: t.id, lat: h0.lat, lng: h0.lng, label: '試験マンション', kind: 'apt', units, elev: 'y', bn: '建物のメモの文' }, extra || {});
  D().houses.push(h); return h.id;
}, [units, extra]);
const txt = pg => pg.$eval('#sheet', s => s.innerText);
async function check(pg, errs, tag) {
  const hid = await mk(pg, ['101', '102', '201', '202']);
  await pg.evaluate(h => openBuilding(h), hid); await pg.waitForTimeout(400);
  await pg.click('[data-bt="101"]'); await pg.waitForTimeout(300);
  const bt = await pg.$eval('#bMore', x => x.textContent);
  ok(bt === '種別・印' && !/種別・記録/.test(await txt(pg)), `${tag} HS-1 ボタンの名前：${bt}`);
  await pg.click('#bMore'); await pg.waitForTimeout(400);
  const t1 = await txt(pg);
  const det = await pg.$('#sheet details.more');
  ok(!det && /この部屋の編集/.test(t1) && await pg.$('[data-mk]') && await pg.$('#sheet [data-kind]') && await pg.$('#fRename'), `${tag} HS-2 編集がはじめから出る（たたんだ枠なし）`);
  if (SHOT) await pg.screenshot({ path: `${SHOT}-${tag}.png`, fullPage: false });
  const none = ['訪問の結果を選んでください', 'これまでの記録', 'Googleマップで道順', '建物のメモの文', '再訪問のリストに入れる'].filter(w => t1.includes(w));
  ok(!none.length && !(await pg.$('#sheet [data-res]')) && !(await pg.$('#sheet .elevtag, #sheet .bldmemo')), `${tag} HS-3 記録などは出ない ${JSON.stringify(none)}`);
  // HS-4 種別
  const kinds = await pg.$$eval('#sheet [data-kind]', xs => xs.map(x => x.dataset.kind));
  const nk = kinds.find(x => x !== 'home' && x !== 'lang');
  await pg.click(`#sheet [data-kind="${nk}"]`); await pg.waitForTimeout(400);
  const kd = await pg.evaluate(h => dispUnitKind(houseById(h), '101'), hid);
  ok(kd === nk && !(await pg.$('#sheet details.more')) && !(await txt(pg)).includes('訪問の結果を選んでください'), `${tag} HS-4 種別を${nk}に保存・編集だけの画面のまま（${kd}）`);
  // HS-5 印（注意）
  await pg.click('#sheet [data-mk="warn"]'); await pg.waitForTimeout(200);
  await pg.fill('#mkNote', '犬がいます'); await pg.click('#mkSave'); await pg.waitForTimeout(400);
  const note = await pg.evaluate(h => ((D().caution || {})[K(h, '101')] || {}).n, hid);
  ok(note === '犬がいます' && !(await txt(pg)).includes('訪問の結果を選んでください') && /この部屋の編集/.test(await txt(pg)), `${tag} HS-5 注意を保存・同じ画面（${note}）`);
  // HS-6b 下にも「建物の編集にもどる」（監査 Minor）
  ok(await pg.$eval('#backBld2', x => x.textContent) === '建物の編集にもどる', `${tag} HS-6b 下にもどるボタン`);
  await pg.click('#backBld2'); await pg.waitForTimeout(400);
  ok(!!(await pg.$('[data-bt="101"]')), `${tag} HS-6c 下のボタンで建物の編集にもどる`);
  await pg.evaluate(h => openTarget(h, '101', true), hid); await pg.waitForTimeout(400);
  // HS-6 もどる
  await pg.click('#backBld'); await pg.waitForTimeout(400);
  ok(!!(await pg.$('[data-bt="101"]')), `${tag} HS-6 建物の編集にもどる`);
  // HS-7 ふだんの記録の画面
  await pg.evaluate(h => openTarget(h, '102', false), hid); await pg.waitForTimeout(400);
  const t2 = await txt(pg);
  ok(/訪問の結果を選んでください/.test(t2) && /これまでの記録/.test(t2) && !!(await pg.$('#sheet details.more')) && !(await pg.$('#backBld')) && !(await pg.$('#backBld2')), `${tag} HS-7 ふだんの記録の画面は今までどおり`);
  // HS-8 拒否の部屋
  await pg.evaluate(h => { D().dnc[K(h, '202')] = { at: new Date().toISOString(), by: me().id }; }, hid);
  await pg.evaluate(h => openTarget(h, '202', true), hid); await pg.waitForTimeout(400);
  const t3 = await txt(pg);
  ok(!/拒否の部屋です/.test(t3) && !/訪問の結果を選んでください/.test(t3) && /この部屋の編集/.test(t3) && await pg.$('[data-mk="dnc"][aria-pressed="true"]'), `${tag} HS-8 拒否の部屋も編集だけ（印は拒否）`);
  ok(!errs.length, `${tag} HS-9 エラーなし ${errs.join(' / ')}`);
}
{ const { ctx, pg, errs } = await page({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOT ? 2 : 1, isMobile: true, hasTouch: true });
  await check(pg, errs, 'SP'); await ctx.close(); }
{ const { ctx, pg, errs } = await page({ viewport: { width: 1280, height: 800 } });
  await check(pg, errs, 'PC'); await ctx.close(); }
await b.close();
console.log(fails ? `NG ${fails}件` : 'ALL OK');
process.exit(fails ? 1 : 0);
