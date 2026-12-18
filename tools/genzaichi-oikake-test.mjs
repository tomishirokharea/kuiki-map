// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/genzaichi-oikake-test.mjs [ポート]
// 2026.13.214：設定「現在地を追いかける：地図を開いたら」。地図を開いたら向きモード（位置と向き）を自動で始める。
// 現在地のボタンを1回押すと止まり、もう1回押すとまた追いかける。設定していない人は今までどおり（2回押すと向きモード）。
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};";
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36',
  pc: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36',
};
const b = await chromium.launch();
let ng = 0;
const ok = (c, name, got) => { if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };
const W = ms => new Promise(r => setTimeout(r, ms));

async function page(ua, opt = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA[ua], hasTouch: ua !== 'pc',
    geolocation: opt.geo || { latitude: 26.18, longitude: 127.68, accuracy: 10 }, permissions: ['geolocation'] });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  if (opt.ios) await pg.addInitScript(mode => {
    // iPhone の向きの許可：押していないときは断られる（NotAllowedError）。押したとき（クリックの中）は granted
    window.__ask = 0; window.__inClick = false;
    document.addEventListener('click', () => { window.__inClick = true; setTimeout(() => { window.__inClick = false; }, 0); }, true);
    window.DeviceOrientationEvent.requestPermission = () => { window.__ask++; return window.__inClick || mode === 'granted' ? Promise.resolve('granted') : Promise.reject(new Error('NotAllowedError')); };
  }, opt.ios);
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof startHeading === 'function' && typeof Store !== 'undefined' && Store.data && typeof map !== 'undefined' && map);
  await pg.evaluate(f => { const s = document.getElementById('splash'); if (s) s.remove(); if (f) { UI.follow = f; uiSave(); } showView('home'); }, opt.follow || null);
  return { pg, ctx, errs };
}
const st = pg => pg.evaluate(() => {
  const c = map.getCenter(), bt = document.getElementById('btnLocate');
  return { on: HEAD.on, auto: HEAD.auto, ask: !!HEAD.ask, cls: bt.className, lat: c.lat, lng: c.lng, z: map.getZoom(), label: bt.getAttribute('aria-label') };
});
const near = (s, lat, lng) => Math.abs(s.lat - lat) < 0.0005 && Math.abs(s.lng - lng) < 0.0005;
const orient = (pg, a) => pg.evaluate(a => { const e = new Event('deviceorientationabsolute'); e.alpha = a; e.absolute = true; window.dispatchEvent(e); }, a);

// --- 1. 設定に出るか（スマホは出る・パソコンは出ない） ---
for (const [ua, want] of [['android', true], ['iphone', true], ['pc', false]]) {
  const { pg, ctx, errs } = await page(ua);
  for (const det of ['simple', 'detail']) {
    const has = await pg.evaluate(async det => {
      UI.mode = det; uiSave(); applyUi(); openUiSheet();
      await new Promise(r => setTimeout(r, 100));
      if (det === 'detail') { const m = [...document.querySelectorAll('#sheet [data-page="map"], #sheet [data-cat="map"]')][0]; if (m) m.click(); await new Promise(r => setTimeout(r, 100)); }
      const r = !!document.querySelector('#sheet [data-ui="follow"]'); closeSheet(); return r;
    }, det);
    ok(has === want, `1 設定に出る（${ua}・${det}）：${want ? '出る' : '出ない'}`, has);
  }
  ok(!errs.length, `1 エラーなし（${ua}）`, errs); await ctx.close();
}

// --- 2. 設定していない人（2026.13.217 から）：地図を開いても何もしない。現在地のボタン1回で追いかけ＋向き、もう1回で止める ---
{
  const { pg, ctx, errs } = await page('android');
  await pg.evaluate(() => document.querySelector('#tabs button[data-view="map"]').click()); await W(2500);
  const s = await st(pg);
  ok(!s.on && !/\bon\b/.test(s.cls), '2 設定なし：地図を開いても追いかけない', s);
  await pg.evaluate(() => map.setView([26.30, 127.80], 14));
  await pg.click('#btnLocate'); await W(1200); await orient(pg, 0); await W(200);
  let s2 = await st(pg); ok(s2.on && near(s2, 26.18, 127.68) && s2.z >= 18 && /head/.test(s2.cls), '2 設定なし：1回押すと現在地へ行き、追いかけ＋向き', s2);
  await ctx.setGeolocation({ latitude: 26.1810, longitude: 127.6810, accuracy: 10 }); await W(1500);
  s2 = await st(pg); ok(near(s2, 26.1810, 127.6810), '2 設定なし：歩くとついてくる', s2);
  await pg.click('#btnLocate'); await W(300);
  s2 = await st(pg); ok(!s2.on && /\bon\b/.test(s2.cls), '2 設定なし：もう1回押すと止まる', s2);
  await pg.click('#btnLocate'); await W(1200);
  s2 = await st(pg); ok(s2.on, '2 設定なし：また押すと、また追いかける', s2);
  const hide = h => pg.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  await hide(true); s2 = await st(pg); ok(!s2.on, '2 設定なし：アプリを閉じると止まる', s2);
  await hide(false); await W(1500); s2 = await st(pg); ok(s2.on, '2 設定なし：ボタンで追いかけていたら、もどっても続ける', s2);
  await pg.click('#btnLocate'); await W(300); await hide(true); await hide(false); await W(1500);
  s2 = await st(pg); ok(!s2.on, '2 設定なし：止めてから閉じた・もどったときは追いかけない', s2);
  ok(!errs.length, '2 エラーなし', errs); await ctx.close();
}
// パソコン：今までどおり現在地へ行くだけ
{
  const { pg, ctx, errs } = await page('pc');
  await pg.evaluate(() => showView('map')); await W(300);
  await pg.click('#btnLocate'); await W(1200);
  const s = await st(pg); ok(!s.on && /\bon\b/.test(s.cls) && near(s, 26.18, 127.68), '2 パソコン：ボタンは現在地へ行くだけ', s);
  ok(!errs.length, '2 エラーなし（パソコン）', errs); await ctx.close();
}

// --- 3. 設定した人（Android）：地図を開くと追いかける。歩くとついてくる。1回押すと止まる・もう1回でまた ---
{
  const { pg, ctx, errs } = await page('android', { follow: 'on' });
  await pg.evaluate(() => { map.setView([26.30, 127.80], 14); document.querySelector('#tabs button[data-view="map"]').click(); }); await W(400);
  await orient(pg, 0);
  await W(2600); await orient(pg, 10); await W(300);
  let s = await st(pg);
  ok(s.on && s.auto && /head/.test(s.cls), '3 地図を開くと追いかける（向きモード・設定から）', s);
  ok(near(s, 26.18, 127.68) && s.z >= 18, '3 現在地が真ん中・大きく', s);
  ok(/押すと止まります/.test(s.label), '3 ボタンの読み上げ：押すと止まる', s.label);
  const cone = await pg.evaluate(() => !!HEAD.cone); ok(cone, '3 向きの扇形が出る', cone);
  await ctx.setGeolocation({ latitude: 26.1810, longitude: 127.6810, accuracy: 10 }); await W(1500);
  s = await st(pg); ok(near(s, 26.1810, 127.6810), '3 歩くと地図がついてくる', s);
  await pg.click('#btnLocate'); await W(300);
  s = await st(pg); ok(!s.on && /\bon\b/.test(s.cls), '3 1回押すと止まる（現在地の青のまま）', s);
  const t = await pg.evaluate(() => document.getElementById('toast') ? document.getElementById('toast').textContent : ''); ok(/止めました/.test(t), '3 止めたと知らせる', t);
  await ctx.setGeolocation({ latitude: 26.1820, longitude: 127.6820, accuracy: 10 }); await W(1200);
  s = await st(pg); ok(!near(s, 26.1820, 127.6820), '3 止めたあとは地図がついてこない', s);
  await pg.click('#btnLocate'); await W(1500); await orient(pg, 0); await W(200);
  s = await st(pg); ok(s.on && s.auto && near(s, 26.1820, 127.6820), '3 もう1回押すと、また追いかける', s);
  // 地図を指で動かすと止まる
  const box = await pg.locator('#map').boundingBox();
  await pg.mouse.move(box.x + 200, box.y + 400); await pg.mouse.down(); await pg.mouse.move(box.x + 120, box.y + 300, { steps: 8 }); await pg.mouse.up(); await W(300);
  s = await st(pg); ok(!s.on, '3 地図を指で動かすと止まる', s);
  // ほかの画面に行ってもどると、また追いかける
  await pg.evaluate(() => showView('home')); await W(200);
  s = await st(pg); ok(!s.on, '3 ほかの画面では止まる', s);
  await pg.evaluate(() => document.querySelector('#tabs button[data-view="map"]').click()); await W(2600); await orient(pg, 0);
  s = await st(pg); ok(s.on && s.auto, '3 地図にもどると、また追いかける', s);
  // アプリを閉じる→もどる
  await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  s = await st(pg); ok(!s.on, '3 アプリを閉じると止まる（電池）', s);
  await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await W(2600); s = await st(pg); ok(s.on && s.auto, '3 アプリにもどると、また追いかける', s);
  // 設定を「ボタンを押したときだけ」にもどすと止まる
  await pg.evaluate(async () => { UI.mode = 'simple'; applyUi(); openUiSheet(); await new Promise(r => setTimeout(r, 100)); document.querySelector('#sheet [data-ui="follow"][data-v="off"]').click(); await new Promise(r => setTimeout(r, 100)); closeSheet(); });
  s = await st(pg); ok(!s.on && (await pg.evaluate(() => UI.follow)) === 'off', '3 設定を「ボタンを押したときだけ」にすると止まる', s);
  ok(!errs.length, '3 エラーなし', errs); await ctx.close();
}

// --- 4. 向きのセンサーがない Android：やめずに位置だけ追いかける ---
{
  const { pg, ctx, errs } = await page('android', { follow: 'on' });
  await pg.evaluate(() => document.querySelector('#tabs button[data-view="map"]').click()); await W(5000);
  let s = await st(pg);
  ok(s.on && s.auto, '4 センサーなし：3秒たっても位置は追いかけつづける', s);
  ok(!/head/.test(s.cls) && !s.cls.includes('busy'), '4 センサーなし：向きの矢印は出さない', s.cls);
  await ctx.setGeolocation({ latitude: 26.1815, longitude: 127.6815, accuracy: 10 }); await W(1500);
  s = await st(pg); ok(near(s, 26.1815, 127.6815), '4 センサーなし：歩くとついてくる', s);
  const t = await pg.evaluate(() => document.getElementById('toast') ? document.getElementById('toast').textContent : '');
  ok(!/ふつうの現在地の表示にもどしました/.test(t), '4 「ふつうの表示にもどしました」は出さない', t);
  ok(!errs.length, '4 エラーなし', errs); await ctx.close();
}

// --- 5. iPhone：地図のタブを押した瞬間に向きの許可を聞く → はじめから向きが出る（2026.13.215） ---
{
  const { pg, ctx, errs } = await page('iphone', { follow: 'on', ios: 'gesture' });
  await pg.evaluate(() => document.querySelector('#tabs button[data-view="map"]').click()); await W(2800);
  let s = await st(pg); let r = await pg.evaluate(() => ({ ask: window.__ask, perm: oriPerm, dirOn: HEAD.dirOn }));
  ok(s.on && s.auto && r.perm === 'granted' && r.dirOn, '5 iPhone：地図のタブで許可を聞き、はじめから向きを使う', { s, r });
  await pg.evaluate(() => { const e = new Event(HEAD.ev); e.webkitCompassHeading = 90; window.dispatchEvent(e); }); await W(200);
  s = await st(pg); const cone = await pg.evaluate(() => !!HEAD.cone);
  ok(cone && /head/.test(s.cls), '5 iPhone：向きが出る（矢印も）', { cone, s });
  const tb = await pg.evaluate(() => { const b = document.querySelector('#toast:not([hidden]) button.tact'); return b ? b.textContent : ''; });
  ok(tb !== '向きも出す', '5 iPhone：「向きも出す」のお知らせは出さない', tb);
  // アプリにもどったとき（押していない）も、許可ずみなので向きが出る
  const hide = h => pg.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  await hide(true); await hide(false); await W(2800);
  r = await pg.evaluate(() => ({ on: HEAD.on, dirOn: HEAD.dirOn, ask: window.__ask })); ok(r.on && r.dirOn, '5 iPhone：アプリにもどっても向きが出る（聞き直さない）', r);
  ok(!errs.length, '5 エラーなし', errs); await ctx.close();
}
// 起動の画面が地図（押していない）：位置だけ追いかけ、お知らせの「向きも出す」で聞く
{
  const { pg, ctx, errs } = await page('iphone', { follow: 'on', ios: 'gesture' });
  await pg.evaluate(() => { showView('map'); autoFollowMaybe(true); }); await W(2800);
  let s = await st(pg);
  ok(s.on && s.auto && !/head/.test(s.cls), '5 iPhone 起動：位置だけ追いかける（向きの矢印は出さない）', s);
  const tb = await pg.evaluate(() => { const b = document.querySelector('#toast:not([hidden]) button.tact'); return b ? b.textContent : ''; });
  ok(tb === '向きも出す', '5 iPhone 起動：お知らせに「向きも出す」', tb);
  await pg.click('#toast button.tact'); await W(300);
  await pg.evaluate(() => { const e = new Event(HEAD.ev); e.webkitCompassHeading = 90; window.dispatchEvent(e); }); await W(200);
  s = await st(pg); ok(/head/.test(s.cls) && await pg.evaluate(() => !!HEAD.cone), '5 iPhone 起動：「向きも出す」を押すと向きが出る', s);
  ok(!errs.length, '5 エラーなし（起動）', errs); await ctx.close();
}
// 起動の画面が地図（本当に開き直す）：最初にどこかを押したときに許可を聞き、向きを出す
{
  const { pg, ctx, errs } = await page('iphone', { follow: 'on', ios: 'gesture' });
  await pg.evaluate(() => { UI.mode = 'detail'; UI.start = 'map'; UI.splash = 'off'; uiSave(); });
  await pg.reload(); await pg.waitForFunction(() => typeof startHeading === 'function' && Store.data && typeof map !== 'undefined' && map); await W(500);
  await W(3000);
  let r = await pg.evaluate(() => ({ on: HEAD.on, dirOn: HEAD.dirOn, perm: oriPerm }));
  ok(r.on && !r.dirOn, '5 iPhone 開き直し：はじめは位置だけ', r);
  await pg.evaluate(() => document.getElementById('legendBtn').click()); await W(300); // どこかを押す
  r = await pg.evaluate(() => ({ on: HEAD.on, dirOn: HEAD.dirOn, perm: oriPerm, ask: window.__ask }));
  ok(r.perm === 'granted' && r.dirOn, '5 iPhone 開き直し：最初に押したときに許可を聞き、向きを使う', r);
  ok(!errs.length, '5 エラーなし（開き直し）', errs); await ctx.close();
}
// iPhone で断ったら、次からは「向きも出す」を出さない
{
  const { pg, ctx, errs } = await page('iphone', { follow: 'on', ios: 'deny' });
  await pg.evaluate(() => { window.DeviceOrientationEvent.requestPermission = () => { window.__ask++; return window.__inClick ? Promise.resolve('denied') : Promise.reject(new Error('NotAllowedError')); }; document.querySelector('#tabs button[data-view="map"]').click(); });
  await W(2800);
  let s = await st(pg); const r = await pg.evaluate(() => ({ na: HEAD.na, ls: localStorage.getItem('kuiki_follow_nodir') }));
  ok(s.on && r.na && r.ls === '1', '5 iPhone：断っても位置は追いかけ、断ったことを覚える', { s, r });
  await pg.evaluate(() => { showView('home'); HEAD.na = false; document.querySelector('#tabs button[data-view="map"]').click(); }); await W(2800);
  const tb = await pg.evaluate(() => { const b = document.querySelector('#toast:not([hidden]) button.tact'); return b ? b.textContent : ''; });
  s = await st(pg); ok(s.on && tb !== '向きも出す', '5 iPhone：断ったあとは「向きも出す」を出さない', { s, tb });
  ok(!errs.length, '5 エラーなし（断る）', errs); await ctx.close();
}

// --- 6. 区域カード・「地図で見る」などで場所を見に行ったときは追いかけない。追いかけ中に、ほかの部品が場所を見せに来たら止める ---
{
  const { pg, ctx, errs } = await page('android', { follow: 'on' });
  const h = await pg.evaluate(() => [D().houses[0].lat, D().houses[0].lng]);
  await ctx.setGeolocation({ latitude: h[0] + 0.0002, longitude: h[1], accuracy: 10 });
  await pg.evaluate(() => goTo(D().houses[0].id)); await W(3000);
  let s = await st(pg); ok(!s.on && near(s, h[0], h[1]), '6 「地図で見る」：近くにいても、家を見せたまま（追いかけない）', s);
  // 地図のタブで開き直す→追いかける
  await pg.evaluate(() => { showView('home'); clearTarget(); }); await pg.evaluate(() => document.querySelector('#tabs button[data-view="map"]').click()); await W(2800);
  s = await st(pg); ok(s.on && s.auto, '6 地図のタブで開くと追いかける', s);
  // 追いかけ中に区域へ飛ぶと止まる（引きもどされない）
  await pg.evaluate(() => fitAll()); await W(300);
  s = await st(pg); ok(!s.on, '6 追いかけ中に地図を区域へ飛ばすと止まる', s);
  // 追いかけ中に、ほかの部品が showView('map') で場所を見せに来たら止まる
  await pg.click('#btnLocate'); await W(1500); s = await st(pg); ok(s.on, '6 （ボタン1回でまた追いかける）', s);
  await pg.evaluate(() => { showView('map'); map.setView([26.25, 127.75], 16); }); await ctx.setGeolocation({ latitude: h[0] + 0.0004, longitude: h[1], accuracy: 10 }); await W(2200);
  s = await st(pg); ok(!s.on && Math.abs(s.lat - 26.25) < 0.001, '6 ほかの部品が場所を見せに来たら止まり、引きもどさない', s);
  // 待っている間に地図をさわった（拡大など）・記録の画面を開いたら始めない
  await pg.evaluate(() => showView('home')); await pg.evaluate(() => document.querySelector('#tabs button[data-view="map"]').click()); await W(500);
  const box = await pg.locator('#map').boundingBox(); await pg.mouse.click(box.x + 30, box.y + 200); await W(2600);
  s = await st(pg); ok(!s.on, '6 待っている間に地図をさわったら始めない', s);
  ok(!errs.length, '6 エラーなし', errs); await ctx.close();
}

// --- 7. パソコン：設定が残っていても何もしない ---
{
  const { pg, ctx, errs } = await page('pc', { follow: 'on' });
  await pg.evaluate(() => document.querySelector('#tabs button[data-view="map"]').click()); await W(2500);
  const s = await st(pg); ok(!s.on, '7 パソコン：追いかけない', s);
  ok(!errs.length, '7 エラーなし', errs); await ctx.close();
}
// --- 8. まだ始まっていない追いかけの取りやめ・アプリにもどったとき・位置が取れないとき ---
{
  const { pg, ctx, errs } = await page('android', { follow: 'on' });
  // ほかの部品（ichi.js の「地図で見る」）が地図を動かすと取りやめる
  await pg.evaluate(() => showView('map')); await W(2600);
  let s = await st(pg); ok(!s.on, '8 ほかの画面から場所を見せに地図を出したとき（現在地の知らせ・目印など）は追いかけない', s);
  await pg.evaluate(() => showView('home'));
  // 地図を開いて待っている間に、区域へ飛んだら取りやめる
  await pg.evaluate(() => showView('home')); await pg.evaluate(() => document.querySelector('#tabs button[data-view="map"]').click()); await W(900);
  await pg.evaluate(() => fitAll()); await W(2000);
  s = await st(pg); ok(!s.on, '8 待っている間に区域へ飛んだら追いかけない', s);
  // 待っている間に設定を切ったら始めない
  await pg.evaluate(() => showView('home')); await pg.evaluate(() => { document.querySelector('#tabs button[data-view="map"]').click(); UI.follow = 'off'; }); await W(2600);
  s = await st(pg); ok(!s.on, '8 待っている間に設定を切ったら始めない', s);
  await pg.evaluate(() => { UI.follow = 'on'; });
  // 集まりの場所を地図でえらんでいる間は追いかけない
  await pg.evaluate(() => showView('home')); await pg.evaluate(() => { document.querySelector('#tabs button[data-view="map"]').click(); pickPlace = () => {}; }); await W(2600);
  s = await st(pg); ok(!s.on, '8 地図で場所をえらんでいる間は追いかけない', s);
  await pg.evaluate(() => { pickPlace = null; showView('home'); document.querySelector('#tabs button[data-view="map"]').click(); }); await W(2600);
  s = await st(pg); ok(s.on, '8 （くらべ）ふつうに開けば追いかける', s);
  // ボタンで止めたあと、アプリを閉じてもどっても、引きもどさない
  await pg.click('#btnLocate'); await W(200);
  const hide = h => pg.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  await hide(true); await hide(false); await W(2600);
  s = await st(pg); ok(!s.on, '8 ボタンで止めたあとは、アプリにもどっても追いかけない', s);
  // 追いかけ中に閉じてもどる・記録の画面を開いているときは動かさない
  await pg.click('#btnLocate'); await W(1500); s = await st(pg); ok(s.on, '8 （もう一度押して追いかける）', s);
  await hide(true); await pg.evaluate(() => { document.getElementById('sheet').hidden = false; }); await hide(false); await W(2600);
  s = await st(pg); ok(!s.on, '8 記録の画面などが開いているときは、もどっても動かさない', s);
  await pg.evaluate(() => closeSheet());
  // 見え方を最初にもどしても、この設定は残る
  await pg.evaluate(async () => { openUiSheet(); await new Promise(r => setTimeout(r, 100)); document.getElementById('uiReset').click(); await new Promise(r => setTimeout(r, 200)); const y = [...document.querySelectorAll('#askBox button')].find(b => !/やめ/.test(b.textContent)); if (y) y.click(); await new Promise(r => setTimeout(r, 200)); closeSheet(); });
  ok(await pg.evaluate(() => UI.follow) === 'on', '8 「見え方を最初にもどす」でも設定は残る', null);
  ok(!errs.length, '8 エラーなし', errs); await ctx.close();
}
// 位置情報を許可していない：地図を開いたときは1回だけ知らせる・ボタンでは「取得できません」と止める
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA.android, hasTouch: true });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof startHeading === 'function' && Store.data && map);
  await pg.evaluate(() => { document.getElementById('splash')?.remove(); UI.follow = 'on'; document.querySelector('#tabs button[data-view="map"]').click(); }); await W(2500);
  let t = await pg.evaluate(() => document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent);
  ok(/取得できませんでした/.test(t), '9 位置が取れない：地図を開くと知らせる', t);
  await pg.evaluate(() => { document.getElementById('toast').hidden = true; showView('home'); document.querySelector('#tabs button[data-view="map"]').click(); }); await W(2500);
  t = await pg.evaluate(() => document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent);
  ok(!/取得できませんでした/.test(t), '9 位置が取れない：2回目からは知らせない', t);
  await pg.click('#btnLocate'); await W(1500);
  const s = await st(pg); t = await pg.evaluate(() => document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent);
  ok(!s.on && !/\bon\b|busy/.test(s.cls) && /取得できませんでした/.test(t), '9 位置が取れない：ボタンを押すと知らせて止める（青のままにしない）', { s, t });
  ok(!errs.length, '9 エラーなし', errs); await ctx.close();
}
// --- 10. 待っている間に地図を離れて、ほかの画面から家を見に来た・地図の上で設定を入れて閉じた ---
{
  const { pg, ctx, errs } = await page('android', { follow: 'on' });
  const h = await pg.evaluate(() => [D().houses[0].lat, D().houses[0].lng]);
  await ctx.setGeolocation({ latitude: h[0] + 0.0001, longitude: h[1], accuracy: 10 });
  await pg.evaluate(() => document.querySelector('#tabs button[data-view="map"]').click()); await W(300);
  await pg.evaluate(() => { showView('home'); goTo(D().houses[0].id); }); await W(3000);
  let s = await st(pg); ok(!s.on, '10 待っている間に地図を離れ、家を見に来たら追いかけない', s);
  await pg.evaluate(() => { showView('home'); clearTarget(); UI.follow = 'off'; uiSave(); }); await pg.evaluate(() => document.querySelector('#tabs button[data-view="map"]').click()); await W(1500);
  await pg.evaluate(async () => { UI.mode = 'simple'; applyUi(); openUiSheet(); await new Promise(r => setTimeout(r, 100)); document.querySelector('#sheet [data-ui="follow"][data-v="on"]').click(); await new Promise(r => setTimeout(r, 100)); closeSheet(); });
  await W(2600); s = await st(pg); ok(s.on && s.auto, '10 地図の上で設定を入れて閉じると追いかける', s);
  ok(!errs.length, '10 エラーなし', errs); await ctx.close();
}
await b.close();
console.log(ng ? `NG ${ng}件` : 'ぜんぶOK');
process.exit(ng ? 1 : 0);
