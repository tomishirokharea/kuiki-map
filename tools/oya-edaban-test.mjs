// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/oya-edaban-test.mjs [ポート]
// 2026-12-29（R A さん）：地図の区域の番号は、縮めたときは親の番号（14）、拡大したら枝番（14-3）。
//  OE-1 縮めると親の番号だけ／OE-2 拡大すると枝番だけ／OE-3 枝番でない区域はいつも自分の番号
//  OE-4 縮めていても、えらんだ枝番は「14-2」で出て、その親の「14」は出ない
//  OE-5 「期限：入」：縮めると記号つきの親の番号・押すと拡大して枝番が出る／OE-6 画面のエラーがない
// ENGINE=webkit で iPhone（WebKit）の画面、ENGINE=android で Android（Pixel 7）の画面を再現する。MOJI=xlarge で文字とても大きく
import { chromium, webkit, devices } from 'playwright';
const ENGINE = process.env.ENGINE || '';
const PHONE = ENGINE === 'webkit' ? devices['iPhone 13'] : ENGINE === 'android' ? devices['Pixel 7'] : null;
const port = process.argv[2] || '8765';
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};";
const b = ENGINE === 'webkit' ? await webkit.launch() : await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0, all = 0;
const ok = (c, name, got) => { all++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };
for (const [vp, tag] of PHONE ? [[PHONE.viewport, ENGINE === 'webkit' ? 'iPhone' : 'Android']] : [[{ width: 390, height: 800 }, 'スマホ'], [{ width: 1280, height: 800 }, 'パソコン']]) {
  const ctx = await b.newContext({ ...(PHONE ? { userAgent: PHONE.userAgent, isMobile: PHONE.isMobile, hasTouch: PHONE.hasTouch } : {}), viewport: vp, timezoneId: 'Asia/Tokyo', locale: 'ja-JP', deviceScaleFactor: process.env.SHOT ? 2 : 1 });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openTerr === 'function');
  await pg.waitForTimeout(1000);
  if (process.env.MOJI) await pg.evaluate(size => { UI.size = size; uiSave(); applyUi(); }, process.env.MOJI);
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
  const shot = async n => { if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/oya-${tag}${process.env.MOJI ? '-' + process.env.MOJI : ''}-${n}.png` }); };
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
  // OE-7（2027-01-01）：縮めた地図の番号の札は、目印（会館・学校など）の印と名前に重ねない。よける場所がなければ親の番号は出さない
  const over = () => pg.evaluate(() => {
    const box = s => [...document.querySelectorAll(s)].map(e => e.getBoundingClientRect()).filter(r => r.width);
    const lm = box('#map .lm-mark > span'), lab = box('#map .duelab > span');
    return { lm: lm.length, lab: lab.length, hit: lab.filter(a => lm.some(b => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)).length };
  });
  await pg.evaluate(async () => {
    const sq = (la, ln, h, w) => [[la, ln], [la, ln + w], [la - h, ln + w], [la - h, ln]];
    const list = [];
    [['14', 127.6760], ['33', 127.6820]].forEach(([p, ln]) => { for (let i = 0; i < 3; i++) list.push({ id: `c${p}-${i + 1}`, no: `${p}-${i + 1}`, pno: p, name: '', polygon: sq(26.1820, ln + 0.0011 * i, 0.0009, 0.0011), ...(i ? {} : { pp: sq(26.1820, ln, 0.0009, 0.0033) }), helpers: [], parts: [] }); });
    D().territories.length = 0; D().territories.push(...list);
    // 親14の番号が出る場所に会館、親33の全体をおおうように目印をならべる
    const items = [{ id: 'k1', name: '王国会館', kind: 'kaikan', lat: 26.18155, lng: 127.67765, src: '', rev: 1 }];
    for (let i = 0; i < 7; i++) items.push({ id: 'p' + i, name: '公園' + i, kind: 'kaikan', lat: 26.18155, lng: 127.6820 + 0.00055 * i, src: '', rev: 1 });
    await IDB.set('lm_v1', { rev: 9, items });
  });
  await pg.reload();
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && window.KZ);
  await pg.waitForTimeout(1200);
  const terrs = await pg.evaluate(() => {
    document.querySelectorAll('.splash,#splash,#hello').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    const sq = (la, ln, h, w) => [[la, ln], [la, ln + w], [la - h, ln + w], [la - h, ln]];
    const list = [];
    [['14', 127.6760], ['33', 127.6820]].forEach(([p, ln]) => { for (let i = 0; i < 3; i++) list.push({ id: `c${p}-${i + 1}`, no: `${p}-${i + 1}`, pno: p, name: '', polygon: sq(26.1820, ln + 0.0011 * i, 0.0009, 0.0011), ...(i ? {} : { pp: sq(26.1820, ln, 0.0009, 0.0033) }), helpers: [], parts: [] }); });
    D().territories.length = 0; D().territories.push(...list); D().houses.length = 0; showView('map'); return list.length;
  });
  await pg.waitForTimeout(900); // 地図を開いた直後の位置合わせが終わってから動かす
  // 地図を動かした直後（目印の描き直しがあと）でも重ならないように、動かしてから待つ
  for (const [i, z] of [15, 14, 15].entries()) {
    await view(z); await pg.waitForTimeout(600);
    const o = await over(); await shot('5-mejirushi-' + i);
    ok(o.lm > 0 && o.hit === 0, `OE-7 [${tag}] 拡大${z}：番号の札が目印の印に重ならない`, o);
  }
  // OE-8：目印を出さない設定にすると（「?」の「目印を出す」を切る）、親の番号はすぐ全部出る
  await pg.evaluate(() => { lsSet('kuiki_lm_on', '0'); window.lmRepaint(); }); await pg.waitForTimeout(500);
  const back = await labels(); ok(back.includes('14') && back.includes('33'), `OE-8 [${tag}] 目印を出さないときは親の番号が全部出る`, back);
  await pg.evaluate(() => { lsSet('kuiki_lm_on', '1'); window.lmRepaint(); }); await pg.waitForTimeout(500);
  ok((await over()).hit === 0, `OE-8b [${tag}] 目印を出し直すと、また重ならない`, await over());
  // OE-9：印が離れていて名前だけが区域にかかるときは、親の番号を消さない（監査 2027-01-01 High）
  await pg.evaluate(() => { window.KZ.landmarks(); D().territories.forEach(t => { t.name = ''; }); });
  await pg.evaluate(async () => {
    const items = [{ id: 'far1', name: 'とても長い名前の目印です', kind: 'kaikan', lat: 26.18175, lng: 127.67765, src: '', rev: 20, del: 0 }];
    await IDB.set('lm_v1', { rev: 20, items });
  });
  await pg.reload(); await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && window.KZ); await pg.waitForTimeout(1200);
  await pg.evaluate(() => {
    document.querySelectorAll('.splash,#splash,#hello').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    const sq = (la, ln, h, w) => [[la, ln], [la, ln + w], [la - h, ln + w], [la - h, ln]];
    D().territories.length = 0;
    for (let i = 0; i < 3; i++) D().territories.push({ id: 'd' + i, no: `14-${i + 1}`, pno: '14', name: '', polygon: sq(26.1820, 127.6760 + 0.0011 * i, 0.0009, 0.0011), ...(i ? {} : { pp: sq(26.1820, 127.6760, 0.0009, 0.0033) }), helpers: [], parts: [] });
    D().houses.length = 0; showView('map');
  });
  await pg.waitForTimeout(900);
  await view(15); await pg.waitForTimeout(600);
  const far = await labels(); await shot('6-namae');
  ok(far.includes('14') && (await over()).hit === 0, `OE-9 [${tag}] 名前だけがかかるときは親の番号が出る`, far);
  ok(!errs.length, `OE-6 [${tag}] 画面のエラーがない`, errs);
  await ctx.close();
}
await b.close();
console.log(`${all - ng}/${all}`); process.exit(ng ? 1 : 0);
