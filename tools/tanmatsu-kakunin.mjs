// 公開前の端末での確認：iPhone（WebKit）と Android（Chromium）の画面を再現して、主な画面を開き、画像を残す。
// 実機の確認の代わりではない（実機でしか分からないことは、報告に「未確認」と書く）。
// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/tanmatsu-kakunin.mjs [ポート] [画像の置き場所]
// 使うブラウザは環境変数 ENGINES（はじめは webkit,chromium）。試作モード（apiUrl ''）で動かし、本番には何も送らない。
import { chromium, webkit, devices } from 'playwright';
import fs from 'node:fs';
const port = process.argv[2] || '8765';
const out = process.argv[3] || 'tanmatsu-gazou';
fs.mkdirSync(out, { recursive: true });
const ENGINES = (process.env.ENGINES || 'webkit,chromium').split(',');
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};";
const LIST = [
  { id: 'iphone-se', name: 'iPhone（小さい画面 320×568）', engine: 'webkit', base: devices['iPhone SE'], viewport: { width: 320, height: 568 } },
  { id: 'iphone-13', name: 'iPhone 13', engine: 'webkit', base: devices['iPhone 13'] },
  { id: 'android-pixel7', name: 'Android（Pixel 7）', engine: 'chromium', base: devices['Pixel 7'] },
  { id: 'android-small', name: 'Android（小さい画面 360×640）', engine: 'chromium', base: devices['Galaxy S8'], viewport: { width: 360, height: 640 } },
];
const report = [];
let ng = 0;
for (const d of LIST.filter(d => ENGINES.includes(d.engine))) {
  // Playwright の Chromium は動画（H.264）を再生できないので、GitHub では入っている Google Chrome を使う（PW_CHANNEL=chrome）
  const b = d.engine === 'webkit' ? await webkit.launch() : await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  for (const size of ['normal', 'xlarge']) {
    const label = `${d.name}・文字${size === 'normal' ? '標準' : 'とても大きく'}`;
    const tag = `${d.id}-${size}`;
    const bad = [];
    const errs = [];
    const { defaultBrowserType, ...opt } = d.base;
    const ctx = await b.newContext({ ...opt, ...(d.viewport ? { viewport: d.viewport } : {}), timezoneId: 'Asia/Tokyo', locale: 'ja-JP', serviceWorkers: 'block' });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(String(e)));
    await pg.route(/script\.google|open-meteo/, r => r.abort());
    await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
    await pg.route('**/iken.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(new URL('../iken.js', import.meta.url), 'utf8').replace('!LIVE || ', '') })); // 試作モードでも「こまったこと・提案を送る」を出して見る
    const shot = n => pg.screenshot({ path: `${out}/${tag}-${n}.png` });
    // 横にはみ出していないか。WebKit は文字を大きくすると getBoundingClientRect がずれるので、Playwright の実際の位置で調べる
    const over = async sel => {
      const w = pg.viewportSize().width, bad = [];
      for (const e of await pg.locator(sel).all()) {
        const r = await e.boundingBox();
        if (r && (r.x + r.width > w + 1 || r.x < -1)) bad.push(await e.evaluate(n => n.id || String(n.className)));
      }
      return bad;
    };
    try {
      await pg.goto(`http://localhost:${port}/index.html`);
      await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data);
      await pg.waitForTimeout(2500);
      await pg.evaluate(size => {
        document.querySelectorAll('.splash,#splash,#hello').forEach(e => e.remove());
        const n = document.getElementById('news'); if (n) n.hidden = true;
        try { closeSheet(); } catch (e) { /* なし */ }
        D().settings.ikenOn = 1; D().settings.ikenWho = 0;
        Object.assign(UI, { mode: 'simple', size }); uiSave(); applyUi(); updateTabs(); showView('map');
      }, size);
      await pg.waitForTimeout(2500);
      await shot('1-chizu');
      let o = await over('header button, nav button, #legendBtn'); if (o.length) bad.push('上下の帯がはみ出す: ' + o.join(','));
      const hasHelp = await pg.evaluate(() => !!window.DOUGA);
      await pg.click('#legendBtn');
      await pg.waitForTimeout(800);
      await shot('2-help');
      o = await over('#legend, #legend button'); if (o.length) bad.push('ヘルプがはみ出す: ' + o.join(','));
      if (hasHelp && await pg.$('#sheet [data-dg-play]')) {
        for (const m of ['detail', 'simple']) { // どのタブ・どの表示でも同じ6本
          await pg.evaluate(m => { closeSheet(); UI.mode = m; uiSave(); applyUi(); updateTabs(); }, m);
          for (const t of await pg.evaluate(() => [...document.querySelectorAll('#tabs button[data-view]')].filter(b => !b.hidden).map(b => b.dataset.view))) {
            await pg.evaluate(t => { closeSheet(); showView(t); }, t); await pg.click('#legendBtn'); await pg.waitForTimeout(400);
            const n = await pg.locator('#sheet [data-dg-play]').count(); if (n !== 6) bad.push(`${m}・${t} のヘルプの動画が ${n} 本`);
            if (await pg.locator('#sheet [data-dg-play]').first().isVisible()) bad.push(`${m}・${t} の動画の一覧が、はじめから開いている`);
            await shot(`3-ichiran-${m}-${t}`);
            const li = await pg.locator('#sheet .dg-list .dg-row:visible').last().getAttribute('data-iken'); if (li === null) bad.push(`${m}・${t} のヘルプのいちばん下が「こまったこと・提案を送る」でない`);
            await pg.tap('#sheet .dg-fold>summary'); await pg.waitForTimeout(300);
            if (!await pg.locator('#sheet [data-dg-play]').first().isVisible()) bad.push(`${m}・${t} の動画の一覧が、押しても開かない`);
            if (t === 'home' || t === 'map') await shot(`3-ichiran-aita-${m}-${t}`);
          }
        }
        await pg.tap('#sheet [data-iken]'); await pg.waitForSelector('#ikText', { timeout: 5000 }); await pg.waitForTimeout(400); await shot('6-komatta');
        o = await over('#sheet button, #sheet textarea'); if (o.length) bad.push('送る画面がはみ出す: ' + o.join(','));
        await pg.evaluate(() => closeSheet()); await pg.click('#legendBtn'); await pg.waitForTimeout(400);
        const ids = await pg.evaluate(() => [...document.querySelectorAll('#sheet [data-dg-play]')].map(x => x.dataset.dgPlay));
        if (!ids.length) bad.push('動画の一覧が空');
        o = await over('#sheet button'); if (o.length) bad.push('一覧がはみ出す: ' + o.join(','));
        for (const id of ids) {
          await pg.evaluate(id => dougaPlay(id), id);
          const played = await pg.waitForFunction(() => { const v = document.querySelector('#dougaPop video'); if (v && v.paused) v.play().catch(() => {}); return v && v.currentTime > 0.5; }, null, { timeout: 15000 }).then(() => true, () => false);
          if (!played) bad.push('動画が再生されない: ' + id);
          const c = await pg.locator('#dougaPop [data-dg-pop-close]').boundingBox();
          const fit = !!c && c.y + c.height <= pg.viewportSize().height + 1 && c.y >= 0;
          if (!fit) bad.push('「閉じる」が画面の外: ' + id);
          if (id === ids[0]) await shot('4-saisei');
          if (id === ids[0]) { // 動画の上のバー：指でまん中を押すと、そこへ動くか
            const top = await pg.locator('#dougaPop video').boundingBox();
            if (!await pg.evaluate(() => document.querySelector('#dougaPop .dg-ov').classList.contains('on'))) await pg.touchscreen.tap(top.x + top.width / 2, top.y + 20);
            const tr = await pg.locator('#dougaPop .dg-track').boundingBox();
            await pg.evaluate(() => { window.__sk = []; const o = HTMLMediaElement.prototype, d = Object.getOwnPropertyDescriptor(o, 'currentTime'); Object.defineProperty(document.querySelector('#dougaPop video'), 'currentTime', { configurable: true, get() { return d.get.call(this); }, set(v) { window.__sk.push(v); d.set.call(this, v); } }); });
            await pg.touchscreen.tap(tr.x + tr.width / 2, tr.y + tr.height / 2); await pg.waitForTimeout(300);
            const sk = await pg.evaluate(() => window.__sk);
            if (!sk.length || Math.abs(sk[0] - 25.5) > 2) bad.push('バーを押しても動かない: ' + JSON.stringify(sk));
            for (const e of await pg.locator('#dougaPop .dg-ov button, #dougaPop .dg-time').all()) { const r = await e.boundingBox(); if (!r || r.y + r.height > top.y + top.height + 1 || r.x + r.width > top.x + top.width + 1) bad.push('動画の上の操作がはみ出す'); }
            await shot('5-bar');
          }
          await pg.evaluate(() => document.querySelector('#dougaPop [data-dg-pop-close]')?.click());
        }
      }
    } catch (e) { bad.push('確認が止まった: ' + String(e).split('\n')[0]); await shot('x-tomatta').catch(() => {}); }
    if (errs.length) bad.push('画面のエラー: ' + errs.slice(0, 3).join(' / '));
    if (bad.length) ng++;
    report.push(`${bad.length ? 'NG' : 'OK'}  ${label}${bad.length ? '\n      ' + bad.join('\n      ') : ''}`);
    console.log(report[report.length - 1]);
    await ctx.close();
  }
  await b.close();
}
fs.writeFileSync(`${out}/kekka.txt`, report.join('\n') + '\n実機（iPhone・Android の本物）：未確認\n');
process.exit(ng ? 1 : 0);
