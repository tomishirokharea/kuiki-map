// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/annai-kakusu-test.mjs [ポート]
// 2026.13.212（2026-12-18 R A さんの声）：留守宅カード・おすすめの家を地図で見るとき、下の案内（#cardBar）をはじめは出さない。
//   文字を大きくした画面では、案内で地図がほとんど隠れてしまうため。
//  AK-1  留守宅カードを開くと、下の案内は出ない。「ヘルプ」を押すと出る（色は付けない：どの画面でも同じ形・2026.13.258）
//  AK-2  「ヘルプ」を押すと、ほかのタブと同じ一覧が1回で開き、下の案内も出る（2026.13.258）。案内を押すと隠れる
//  AK-3  案内を出したあと、ほかの留守宅カードを開き直すと、また隠れている
//  AK-4  おすすめの家の地図も同じ（はじめは出ない・「ヘルプ」で出る・開き直すと隠れる）
//  AK-5  文字を大きくした画面（いちばん大きい文字）でも、地図の下が案内で隠れない
//  AK-6  ふつうの区域の地図では、「ヘルプ」の一覧のいちばん上の行から、印の見かたが開く
//  AK-7  スマホ・PC の幅で、画面のエラーがない
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const OUT = process.env.OUT || '/tmp';
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};";
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0;
const ok = (c, name, got) => { if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

async function run(vp, tag, touch, big) {
  const ctx = await b.newContext({ viewport: vp, timezoneId: 'Asia/Tokyo', hasTouch: !!touch, isMobile: !!touch, locale: 'ja-JP' });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openAwayCard === 'function' && !!window.KGReco);
  await pg.waitForTimeout(800);
  const zs = await pg.evaluate(big => {
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    UI.mode = 'detail'; UI.hello = 'off';
    applyUi();
    const hl = document.getElementById('hello'); if (hl) hl.remove();
    // 留守宅カード2枚（区域ちがい）を、この端末の練習データで作る
    const DAY = 864e5, now = Date.now(), iso = x => new Date(x).toISOString();
    const ts = D().territories.filter(x => !x.dummy && !isSpecial(x) && okPoly(x.polygon) && housesOf(x.id).filter(h => h.type !== 'apt').length >= 4).slice(0, 2);
    D().awayCards = ts.map((t, i) => ({ id: 'akc' + i, terrId: t.id, keys: housesOf(t.id).filter(h => h.type !== 'apt').slice(0, 4).map(h => K(h.id, '')),
      holder: me().id, slot: SLOTS[0], all: 1, at: iso(now - DAY), expiresAt: iso(now + 5 * DAY) }));
    Store.save(); renderAll();
    return { n: D().awayCards.length, tids: ts.map(t => t.id) };
  }, !!big);
  if (big) { // 文字の大きさ：設定でえらべるいちばん大きいもの
    await pg.evaluate(() => { UI.pct = 160; applyUi(); }); // くわしい表示の「文字の大きさ」のいちばん大きい値（160%）
  }
  const z = await pg.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1);
  ok(zs.n === 2, `${tag}：留守宅カード2枚を用意（文字の大きさ --z=${z}）`, zs);

  const state = () => pg.evaluate(() => { const bar = document.getElementById('cardBar'), lb = document.getElementById('legendBtn'), lg = document.getElementById('legend');
    const r = bar.getBoundingClientRect(), m = document.getElementById('map').getBoundingClientRect();
    return { barShown: !bar.hidden && r.height > 0, barH: Math.round(r.height), mapH: Math.round(m.height), hasbar: lb.classList.contains('hasbar'), legend: !lg.hidden, list: !document.getElementById('sheet').hidden && !!document.querySelector('#sheet [data-dg-marks]') && document.querySelectorAll('#sheet [data-dg-play]').length === 6, txt: bar.hidden ? '' : bar.textContent.replace(/\s+/g, ' ') }; });

  const tojiru = async () => { await pg.evaluate(() => closeSheet()); await pg.waitForTimeout(400); };
  // AK-6a 留守宅カードを開く前：ふつうの区域・再訪問の地図で、1回目の「?」で印の見かたが開く（2026.13.212 監査）
  for (const how of ['terr', 'follow']) {
    await pg.evaluate(([how, tid]) => { showView('map'); if (how === 'terr') selectTerr(tid); else openFollowMap(); }, [how, zs.tids[0]]);
    await pg.waitForTimeout(250);
    await pg.evaluate(() => { if (!document.getElementById('legend').hidden) toggleLegend(false); });
    await pg.click('#legendBtn'); await pg.waitForTimeout(200);
    const l0 = await state(); await pg.click('#sheet [data-dg-marks]'); await pg.waitForTimeout(400);
    const s0 = await state();
    ok(l0.list && !l0.legend && s0.legend && !s0.barShown, `${tag}：AK-6a ${how === 'terr' ? '区域の地図' : '再訪問の地図'}では、「ヘルプ」の一覧の行から印の見かたが開く`, [l0, s0]);
    await pg.evaluate(() => { if (!document.getElementById('legend').hidden) toggleLegend(false); });
  }
  // AK-1
  await pg.evaluate(() => { showView('map'); openAwayCard('akc0'); });
  await pg.waitForTimeout(300);
  let s = await state();
  ok(!s.barShown && s.hasbar && !s.legend, `${tag}：AK-1 留守宅カードを開くと、下の案内は出ない`, s);
  if (big) await pg.screenshot({ path: `${OUT}/ak_away_hidden_${vp.width}.png` });
  // AK-2
  await pg.click('#legendBtn');
  await pg.waitForTimeout(200);
  s = await state();
  ok(s.barShown && /留守宅カード/.test(s.txt) && s.list && !s.legend && !s.hasbar, `${tag}：AK-2 「ヘルプ」を1回押すと、一覧が開き、下の案内も出る`, s);
  await tojiru();
  if (big) { await pg.screenshot({ path: `${OUT}/ak_away_shown_${vp.width}.png` }); ok(true, `${tag}：AK-5 参考：案内を出したときの高さ ${s.barH}px／地図 ${s.mapH}px`); }
  await pg.click('#cardBar p', { position: { x: 5, y: 5 } });
  await pg.waitForTimeout(200);
  s = await state();
  ok(!s.barShown && s.hasbar, `${tag}：AK-2 案内を押すと、また隠れる`, s);
  // AK-3
  await pg.click('#legendBtn'); await pg.waitForTimeout(150); await tojiru();
  await pg.evaluate(() => { openAwayCard('akc1'); }); await pg.waitForTimeout(300);
  s = await state();
  ok(!s.barShown && s.hasbar, `${tag}：AK-3 案内を出したあと、ほかのカードを開くと、また隠れている`, s);
  // AK-4 おすすめ
  await pg.evaluate(tids => { const hs = housesOf(tids[0]).filter(h => h.type !== 'apt').slice(0, 3); KGReco.openKF({ keys: hs.map(h => K(h.id, '')) }); }, zs.tids);
  await pg.waitForTimeout(400);
  s = await state();
  ok(!s.barShown && s.hasbar, `${tag}：AK-4 おすすめの家の地図も、はじめは案内を出さない`, s);
  await pg.click('#legendBtn'); await pg.waitForTimeout(200);
  s = await state();
  ok(s.barShown && /おすすめの家/.test(s.txt) && s.list && !s.legend, `${tag}：AK-4 「ヘルプ」で一覧が開き、おすすめの案内も出る`, s);
  await tojiru();
  if (big) await pg.screenshot({ path: `${OUT}/ak_kf_shown_${vp.width}.png` });
  await pg.evaluate(tids => { const hs = housesOf(tids[1]).filter(h => h.type !== 'apt').slice(0, 2); KGReco.openKF({ keys: hs.map(h => K(h.id, '')) }); }, zs.tids);
  await pg.waitForTimeout(300);
  s = await state();
  ok(!s.barShown, `${tag}：AK-4 おすすめを開き直すと、また隠れている`, s);
  // AK-6 ふつうの区域
  await pg.evaluate(() => { const k = document.getElementById('kfClose'); if (k) k.click(); }); // おすすめの案内の「表示を戻す」
  await pg.waitForTimeout(300);
  await pg.evaluate(() => { if (!document.getElementById('legend').hidden) toggleLegend(false); });
  await pg.click('#legendBtn'); await pg.waitForTimeout(200); await pg.click('#sheet [data-dg-marks]'); await pg.waitForTimeout(400);
  s = await state();
  ok(s.legend && !s.barShown && !s.hasbar, `${tag}：AK-6 ふつうの区域の地図では「ヘルプ」の行から印の見かたが開く`, s);
  ok(!errs.length, `${tag}：AK-7 画面のエラーがない`, errs);
  await ctx.close();
}

await run({ width: 390, height: 844 }, '390px スマホ', true, false);
await run({ width: 390, height: 844 }, '390px スマホ・大きい文字', true, true);
await run({ width: 1280, height: 900 }, '1280px PC', false, false);
await b.close();
console.log(ng ? `NG ${ng}件` : 'すべて OK');
process.exit(ng ? 1 : 0);
