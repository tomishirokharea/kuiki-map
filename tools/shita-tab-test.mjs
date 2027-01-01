// 下のタブの名前が欠けないことの確認（2027-01-01・係は6つになり「区域カード」が切れていた）
// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/shita-tab-test.mjs [画像の置き場所]
// 表示（かんたん・くわしい）× 文字3つ × 役割（伝道者・監督・区域係）× 日本語・スペイン語 × 幅 320〜430。試作モードで、本番には何も送らない。
import { chromium, webkit } from 'playwright';
import fs from 'node:fs';
const port = process.env.PORT || '8765', out = process.argv[2] || '';
if (out) fs.mkdirSync(out, { recursive: true });
let n = 0, ng = 0;
for (const name of (process.env.ENGINES || 'webkit,chromium').split(',')) {
  const b = await { webkit, chromium }[name].launch();
  for (const lang of ['ja', 'es']) for (const w of [320, 360, 375, 390, 430]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 640 }, hasTouch: true, serviceWorkers: 'block' });
    const pg = await ctx.newPage(), errs = [];
    pg.on('pageerror', e => errs.push(String(e)));
    await pg.route(/script\.google|open-meteo/, r => r.abort());
    await pg.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: `window.KUIKI_CONFIG={apiUrl:'',lang:'${lang}',homeView:[26.18,127.68],homeZoom:16,ageData:true};` }));
    await pg.goto(`http://localhost:${port}/index.html`);
    await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data);
    await pg.waitForTimeout(1500);
    await pg.evaluate(() => document.querySelectorAll('#splash,#hello').forEach(e => e.remove()));
    for (const role of ['user', 'overseer', 'admin']) for (const mode of ['simple', 'detail']) for (const size of ['normal', 'large', 'xlarge', 'pct160']) {
      const ok = await pg.evaluate(([role, mode, size]) => {
        const u = D().users.find(u => role === 'admin' ? u.role === 'admin' : role === 'overseer' ? u.role !== 'admin' && u.overseer : u.role !== 'admin' && !u.overseer && !u.leader);
        if (!u) return false;
        D().currentUser = u.id; Object.assign(UI, { mode, size, pct: undefined }); if (size.startsWith('pct')) Object.assign(UI, { size: 'normal', pct: +size.slice(3) }); uiSave(); applyUi(); updateTabs(); showView('cards');
        const bd = document.getElementById('tabBadge'); if (role === 'admin') { bd.textContent = '17'; bd.hidden = false; }
        return true;
      }, [role, mode, size]);
      if (!ok) continue;
      await pg.waitForTimeout(100);
      const look = () => pg.evaluate(() => {
        const nav = document.getElementById('tabs'), bs = [...nav.children].filter(b => !b.hidden);
        const clip = [];
        if (nav.scrollWidth > nav.clientWidth + 1) clip.push('帯ごと' + (nav.scrollWidth - nav.clientWidth));
        for (const b of bs) {
          const box = b.getBoundingClientRect();
          for (const c of b.childNodes) {
            if (c.nodeName === 'svg' || (c.nodeType === 1 && c.hidden)) continue;
            const rg = document.createRange(); rg.selectNodeContents(c);
            for (const q of rg.getClientRects()) if (q.width && (q.left < box.left - 1 || q.right > box.right + 1)) clip.push(b.innerText.replace(/\s+/g, ' '));
          }
        }
        const right = Math.max(...bs.map(b => b.getBoundingClientRect().right));
        if (right > innerWidth + 1) clip.push('画面の外' + Math.round(right - innerWidth));
        return { clip, n: bs.length, fs: getComputedStyle(bs[0]).fontSize, shape: bs.map(b => b.offsetWidth).join(',') + '/' + getComputedStyle(bs[0]).fontSize };
      });
      const r = await look();
      // どのタブを開いていても、欠けず・同じ形（係の画面は、かんたん表示の区域係だけ全体の字が小さくなるので比べない）
      for (const v of ['home', 'map', 'reco', 'follow']) {
        await pg.evaluate(v => showView(v), v);
        await pg.waitForTimeout(80);
        const r2 = await look();
        r.clip.push(...r2.clip);
        if (r2.shape !== r.shape) r.clip.push(`${v}で形がちがう ${r.shape} → ${r2.shape}`);
      }
      n++;
      const tag = `${name}-${lang}-${w}-${role}-${mode}-${size}`;
      if (out) await pg.locator('#tabs').screenshot({ path: `${out}/${tag}.png` });
      if (r.clip.length || errs.length) { ng++; console.log('NG', tag, r.clip.join(','), errs[0] || ''); }
      else if (process.env.V) console.log('ok', tag, r.n, r.fs);
    }
    await ctx.close();
  }
  await b.close();
}
console.log(`${n} 通り・不合格 ${ng}`);
process.exit(ng ? 1 : 0);
