// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/saihoumon-kiroku-nokosu-test.mjs [ポート]
// 2026-12-18（R A さんの声）：再訪問のタブで会えた・留守を記録しても、記録した家が画面から消えない（下へ動かない）
//  SK-1〜4  カードの［会えた］［留守］：どの並び順でも、並びも画面の高さも変わらない
//  SK-5     メモ・記録の画面で記録して閉じても、同じ
//  SK-6     上のカードの高さが変わっても、記録したカードは画面の同じ高さ
//  SK-7〜9  並び順を変えた・さがす文字を変えた・タブを開き直したときは、並べ直す
//  SK-10    ピン留めしたら、いちばん上へ
//  SK-11    外して取り消したら、元の場所にもどる／新しく入った家は下に足す
//  SK-12    スマホ・PC の幅で、画面のエラーがない
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};";
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0, all = 0;
const ok = (c, name, got) => { all++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

async function run(vp, tag, touch) {
  const ctx = await b.newContext({ viewport: vp, timezoneId: 'Asia/Tokyo', hasTouch: !!touch, isMobile: !!touch, locale: 'ja-JP' });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof renderFollowList === 'function');
  await pg.waitForTimeout(1000);
  await pg.evaluate(() => { // 起動時のひと言・お知らせ・はじめての案内を閉じる
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    UI.fFollow = 'on'; UI.hello = 'off'; applyUi();
    const hl = document.getElementById('hello'); if (hl) hl.remove();
  });
  // 場面：自分の再訪問を12軒（最後の記録の日・会えた日・区域がばらばら）
  const scene = sort => pg.evaluate(sort => {
    const my = me().id, DAY = 864e5, sod = new Date(); sod.setHours(0, 0, 0, 0);
    const hs = D().houses.filter(x => x.type !== 'apt' && x.terrId && !hasSkip(x)).slice(0, 12);
    D().follows = {};
    lsDel('kuiki_pins_' + my);
    hs.forEach((h, i) => {
      const k = K(h.id, '');
      D().visits = D().visits.filter(v => v.houseId !== h.id);
      D().visits.push({ id: 'sk' + i, houseId: h.id, unit: '', result: i % 3 ? 'away' : 'met', at: new Date(sod.getTime() - ((i * 7) % 12 + 2) * DAY + 10 * 36e5).toISOString(), by: my });
      D().follows[k] = { by: my, since: new Date(sod.getTime() - 40 * DAY).toISOString(), touchedAt: new Date(sod.getTime() - ((i * 5) % 12 + 2) * DAY).toISOString() };
    });
    hs.forEach(h => { const t = terrById(h.terrId); t.holder = my; t.lentAt = new Date(sod.getTime() - 60 * DAY).toISOString(); }); // 自分の区域（ほかの人の区域の確認を出さない）
    lsSet('kuiki_fsort_' + my, sort);
    buildIndex(); // 記録を書きかえたので、索引を作り直す（数が同じだと作り直さないため）
    Store.save(); showView('cards'); showView('follow');
  }, sort);
  const keys = () => pg.evaluate(() => [...document.querySelectorAll('#myFollows .fcard')].map(c => c.dataset.fk));
  const topOf = k => pg.evaluate(k => { const c = [...document.querySelectorAll('#myFollows .fcard')].find(c => c.dataset.fk === k); return c ? Math.round(c.getBoundingClientRect().top) : null; }, k);
  const inView = k => pg.evaluate(k => { const c = [...document.querySelectorAll('#myFollows .fcard')].find(c => c.dataset.fk === k); if (!c) return false; const r = c.getBoundingClientRect(); const s = c.querySelector('.stamps').getBoundingClientRect(); return s.top >= 0 && s.bottom <= innerHeight; }, k);
  const stamp = async (k, res) => {
    const bt = pg.locator(`#myFollows .fcard[data-fk="${k}"] [data-fstamp="${res}"]`);
    await pg.evaluate(k => { const c = [...document.querySelectorAll('#myFollows .fcard')].find(c => c.dataset.fk === k); const v = $('#view-follow'); v.scrollTop += c.getBoundingClientRect().top - 200; }, k);
    await pg.waitForTimeout(100);
    const y = await topOf(k);
    const bb = await bt.boundingBox();
    if (touch) await pg.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await pg.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await pg.waitForTimeout(400);
    return y;
  };

  let n = 1;
  for (const [sort, res] of [['idle', 'away'], ['recent', 'met'], ['metold', 'met'], ['terr', 'away']]) {
    await scene(sort);
    const k0 = await keys(), k = k0[6];
    const y = await stamp(k, res);
    const k1 = await keys(), y1 = await topOf(k);
    const recorded = await pg.evaluate(k => visitsOf(k).filter(v => v.by === me().id).length, k);
    ok(JSON.stringify(k0) === JSON.stringify(k1) && Math.abs(y1 - y) <= 1 && (await inView(k)) && recorded === 2,
      `SK-${n++} [${tag}] 並び順「${sort}」でカードの「${res === 'met' ? '会えた' : '留守'}」：並びも高さも変わらない・記録はされる`, { k0, k1, y, y1, recorded });
  }

  // SK-5：メモ・記録の画面から記録して閉じる
  await scene('idle');
  {
    const k0 = await keys(), k = k0[7];
    await pg.locator(`#myFollows .fcard[data-fk="${k}"]`).scrollIntoViewIfNeeded();
    const y = await topOf(k);
    await pg.locator(`#myFollows .fcard[data-fk="${k}"] [data-fact="memo"]`).click();
    await pg.waitForTimeout(300);
    await pg.locator('#sheet [data-stamp="away"]').click(); await pg.waitForTimeout(400);
    await pg.evaluate(() => closeSheet()); await pg.waitForTimeout(300);
    const k1 = await keys(), y1 = await topOf(k);
    ok(JSON.stringify(k0) === JSON.stringify(k1) && Math.abs(y1 - y) <= 1, `SK-5 [${tag}] メモ・記録の画面で記録して閉じても、並びも高さも変わらない`, { k0, k1, y, y1 });
  }

  // SK-6：記録したあと、上のカードの高さが変わる（メモが入る）→ 記録したカードは同じ高さ
  await scene('idle');
  {
    const k0 = await keys(), k = k0[6];
    await stamp(k, 'away');
    const y = await topOf(k);
    await pg.evaluate(k => { const o = memoAll(); o[k] = { text: '一\n二\n三', at: new Date().toISOString() }; memoSaveAll(o); renderAll(); }, k0[1]);
    await pg.waitForTimeout(200);
    const y1 = await topOf(k);
    ok(Math.abs(y1 - y) <= 1, `SK-6 [${tag}] 上のカードの高さが変わっても、記録したカードは画面の同じ高さ`, { y, y1 });
  }

  // SK-7：並び順を変えたら並べ直す（記録した家は「最後に訪問した順」でいちばん上）
  await scene('idle');
  {
    const k = (await keys())[6];
    await stamp(k, 'away');
    await pg.selectOption('#fSort', 'recent'); await pg.waitForTimeout(200);
    ok((await keys())[0] === k, `SK-7 [${tag}] 並び順を変えたら並べ直す`, await keys());
    // SK-8：さがす文字を変えたら並べ直す（空にもどしたら、並び順のとおり）
    await pg.selectOption('#fSort', 'idle'); await pg.waitForTimeout(200);
    const k2 = (await keys())[3];
    await stamp(k2, 'away');
    await pg.fill('#fQ', 'zzzz'); await pg.fill('#fQ', ''); await pg.waitForTimeout(200);
    const kk = await keys();
    ok(kk.indexOf(k2) > 3, `SK-8 [${tag}] さがす文字を変えたら並べ直す`, kk);
    // SK-9：タブを開き直したら並べ直す
    const k3 = kk[2];
    await stamp(k3, 'away');
    ok((await keys())[2] === k3, `SK-9a [${tag}] 記録した直後は同じ場所`, await keys());
    await pg.evaluate(() => { showView('home'); showView('follow'); }); await pg.waitForTimeout(200);
    ok((await keys()).indexOf(k3) > 2, `SK-9 [${tag}] タブを開き直したら並べ直す`, await keys());
  }

  // SK-10：ピン留めはいちばん上へ
  await scene('idle');
  {
    const k = (await keys())[8];
    await pg.locator(`#myFollows .fcard[data-fk="${k}"] [data-pin]`).click(); await pg.waitForTimeout(200);
    ok((await keys())[0] === k, `SK-10 [${tag}] ピン留めしたら、いちばん上へ`, await keys());
  }

  // SK-11：外して取り消し → 元の場所／新しく入った家 → 下に足す
  await scene('idle');
  {
    const k0 = await keys(), k = k0[4];
    await stamp(k0[9], 'away'); // 並びを保つ状態にする
    const f = await pg.evaluate(k => { const f = D().follows[k]; delete D().follows[k]; Store.save(); renderAll(); return f; }, k);
    ok(!(await keys()).includes(k), `SK-11a [${tag}] 外した家は消える`, await keys());
    await pg.evaluate(([k, f]) => { D().follows[k] = f; Store.save(); renderAll(); }, [k, f]);
    ok(JSON.stringify(await keys()) === JSON.stringify(k0), `SK-11b [${tag}] 取り消したら元の場所にもどる`, await keys());
    const nk = await pg.evaluate(() => { const h = D().houses.filter(x => x.type !== 'apt' && x.terrId && !hasSkip(x))[20]; const k = K(h.id, ''); D().follows[k] = { by: me().id, since: new Date().toISOString(), touchedAt: new Date(Date.now() - 99 * 864e5).toISOString() }; Store.save(); renderAll(); return k; });
    const kk = await keys();
    ok(kk[0] === nk && JSON.stringify(kk.slice(1)) === JSON.stringify(k0), `SK-11c [${tag}] 新しく入った家（24時間以内）はいちばん上に足す（前の並びはそのまま・2026.13.246）`, kk);
  }

  // SK-13：カードの［地図で見る］→ 地図で記録 → 再訪問のタブにもどる：並びも高さも変わらない（監査 I1）
  await scene('idle');
  {
    const k0 = await keys(), k = k0[1];
    await pg.evaluate(k => { const c = [...document.querySelectorAll('#myFollows .fcard')].find(c => c.dataset.fk === k); $('#view-follow').scrollTop += c.getBoundingClientRect().top - 200; }, k);
    await pg.waitForTimeout(100);
    const y = await topOf(k);
    await pg.locator(`#myFollows .fcard[data-fk="${k}"] [data-go]`).click(); await pg.waitForTimeout(600);
    await pg.evaluate(k => { const [h, u] = parseKey(k); saveVisit(h, u, 'met', {}, false); }, k); await pg.waitForTimeout(300);
    await pg.evaluate(() => showView('follow')); await pg.waitForTimeout(300);
    const k1 = await keys(), y1 = await topOf(k);
    ok(JSON.stringify(k0) === JSON.stringify(k1) && Math.abs(y1 - y) <= 1, `SK-13 [${tag}] ［地図で見る］から記録してもどっても、並びも高さも変わらない`, { k0, k1, y, y1 });
    // SK-13b：ほかのタブを通ってもどったら並べ直す
    await pg.evaluate(() => { showView('home'); showView('follow'); }); await pg.waitForTimeout(200);
    ok((await keys()).indexOf(k) > 1, `SK-13b [${tag}] ほかのタブからもどったら並べ直す`, await keys());
  }

  // SK-14：前に記録したカードが画面の外なら、いま見ているカードをずらさない（監査 M2）
  await scene('idle');
  {
    const k0 = await keys();
    await stamp(k0[8], 'away');
    const kb = k0[2];
    await pg.evaluate(k => { const c = [...document.querySelectorAll('#myFollows .fcard')].find(c => c.dataset.fk === k); $('#view-follow').scrollTop += c.getBoundingClientRect().top - 200; }, kb);
    await pg.waitForTimeout(100);
    const y = await topOf(kb);
    await pg.evaluate(k => { const o = memoAll(); o[k] = { text: '一\n二\n三', at: new Date().toISOString() }; memoSaveAll(o); renderAll(); }, kb);
    await pg.waitForTimeout(200);
    const y1 = await topOf(kb);
    ok(Math.abs(y1 - y) <= 1, `SK-14 [${tag}] 記録したカードが画面の外なら、見ているカードはずれない`, { y, y1 });
  }

  ok(!errs.length, `SK-12 [${tag}] 画面のエラーがない`, errs);
  await ctx.close();
}
await run({ width: 390, height: 800 }, 'スマホ', true);
await run({ width: 1280, height: 900 }, 'PC');
await b.close();
console.log(`再訪問で記録した家を残す：${all - ng}/${all} 合格`);
process.exit(ng ? 1 : 0);
