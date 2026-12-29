// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/oya-edaban-test.mjs [ポート]
// 2026-12-29（R A さん）：地図の区域の番号は、縮めたときは親の番号（14）、拡大したら枝番（14-3）。
//  OE-1 縮めると親の番号だけ／OE-2 拡大すると枝番だけ／OE-3 枝番でない区域はいつも自分の番号
//  OE-4 縮めていても、えらんだ枝番は「14-2」で出て、その親の「14」は出ない
//  OE-5 「期限：入」：縮めると記号つきの親の番号・押すと拡大して枝番が出る／OE-6 画面のエラーがない
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};";
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0, all = 0;
const ok = (c, name, got) => { all++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };
for (const [vp, tag] of [[{ width: 390, height: 800 }, 'スマホ'], [{ width: 1280, height: 800 }, 'パソコン']]) {
  const ctx = await b.newContext({ viewport: vp, timezoneId: 'Asia/Tokyo', locale: 'ja-JP', deviceScaleFactor: process.env.SHOT ? 2 : 1 });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openTerr === 'function');
  await pg.waitForTimeout(1000);
  await pg.evaluate(() => {
    document.querySelectorAll('.splash,#splash,#hello').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    // 架空の区域：親14（枝番3つ・各 約110m×100m）・親33（枝番3つ）・枝番でない区域 7
    const sq = (la, ln, h, w) => [[la, ln], [la, ln + w], [la - h, ln + w], [la - h, ln]];
    const list = [];
    [['14', 26.1820, 127.6760], ['33', 26.1820, 127.6820]].forEach(([p, la, ln]) => {
      for (let i = 0; i < 3; i++) list.push({ id: `b${p}-${i + 1}`, no: `${p}-${i + 1}`, pno: p, pnm: 'D' + p, name: '', polygon: sq(la, ln + 0.0011 * i, 0.0009, 0.0011), ...(i ? {} : { pp: sq(la, ln, 0.0009, 0.0033) }), helpers: [], parts: [] });
    });
    list.push({ id: 'b7', no: '7', name: '', polygon: sq(26.1800, 127.6790, 0.0018, 0.0022), helpers: [], parts: [] });
    D().territories.length = 0; D().territories.push(...list);
    D().houses.length = 0;
    D().currentUser = D().users.find(u => u.role === 'admin').id; // 「期限」のボタンは係だけ
    showView('map'); // 地図を開く
  });
  await pg.waitForTimeout(800);
  const labels = () => pg.evaluate(() => [...document.querySelectorAll('.duelab')].map(e => e.textContent.trim()).sort());
  const view = async z => { await pg.evaluate(z => { map.invalidateSize(); map.setView([26.1810, 127.6802], z, { animate: false }); repaintTerrLabels(); }, z); await pg.waitForTimeout(500); };
  const shot = async n => { if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/oya-${tag}-${n}.png` }); };
  await view(15); let l = await labels(); await shot('1-chijime');
  ok(l.includes('14') && l.includes('33') && !l.some(t => t.includes('-')), `OE-1 [${tag}] 縮めると親の番号`, l);
  ok(l.includes('7'), `OE-3a [${tag}] 縮めても枝番でない区域の番号`, l);
  await view(17); l = await labels(); await shot('2-kakudai');
  ok(l.some(t => /^14-/.test(t)) && !l.includes('14') && !l.includes('33'), `OE-2 [${tag}] 拡大すると枝番`, l);
  await pg.evaluate(() => map.setView([26.1791, 127.6801], 17, { animate: false })); await pg.waitForTimeout(500);
  l = await labels(); ok(l.includes('7'), `OE-3b [${tag}] 拡大しても枝番でない区域の番号`, l);
  await pg.evaluate(() => selectTerr('b14-2', { toast: false })); await view(15); l = await labels(); await shot('3-erabu');
  ok(l.includes('14-2') && l.includes('33'), `OE-4 [${tag}] 縮めてもえらんだ枝番は出る`, l);
  await pg.evaluate(() => { selectTerr(null, { toast: false }); });
  const dm = await pg.evaluate(() => { const x = document.querySelector('[data-dmtog]'); if (!x || x.closest('[hidden]')) return false; x.click(); return true; });
  if (dm) {
    await view(15); l = await labels(); await shot('4-kigen');
    ok(l.some(t => /^\D+\s?14$/.test(t)) && !l.some(t => t.includes('-')), `OE-5a [${tag}] 期限：入・縮めると親の番号`, l);
    await pg.locator('.duelab', { hasText: /14$/ }).first().locator('span').click(); await pg.waitForTimeout(900);
    l = await labels(); ok(l.some(t => /14-/.test(t)), `OE-5b [${tag}] 親の札を押すと拡大して枝番`, l);
    // OE-5c：細長い親（全体が入る大きさでは枝番に切りかわらない）でも、親の札を押すと枝番が出る
    await pg.evaluate(() => {
      const list = [];
      for (let i = 0; i < 6; i++) { const la = 26.1850 - 0.0014 * i, ln = 127.6800, sq = [[la, ln], [la, ln + 0.0005], [la - 0.0014, ln + 0.0005], [la - 0.0014, ln]]; list.push({ id: 'n' + i, no: `41-${i + 1}`, pno: '41', name: '', polygon: sq, ...(i ? {} : { pp: [[26.1850, ln], [26.1850, ln + 0.0005], [26.1766, ln + 0.0005], [26.1766, ln]] }), helpers: [], parts: [] }); }
      D().territories.length = 0; D().territories.push(...list);
      map.setView([26.1808, 127.68025], 15, { animate: false }); renderTerrs();
    });
    await pg.waitForTimeout(500);
    await pg.locator('.duelab', { hasText: /41$/ }).first().locator('span').click(); await pg.waitForTimeout(900);
    l = await labels(); ok(l.some(t => /41-/.test(t)), `OE-5c [${tag}] 細長い親も押すと枝番`, l);
    await pg.evaluate(() => document.querySelector('[data-dmtog]').click());
  } else console.log(`--  OE-5 [${tag}] 「期限」のボタンが出ない見本`);
  ok(!errs.length, `OE-6 [${tag}] 画面のエラーがない`, errs);
  await ctx.close();
}
await b.close();
console.log(`${all - ng}/${all}`); process.exit(ng ? 1 : 0);
