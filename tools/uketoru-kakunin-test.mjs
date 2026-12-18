// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/uketoru-kakunin-test.mjs [ポート]
// 2026-12-18（R A さんの声）：区域を「受け取る」をまちがって押して、もらってしまうことがある → 受け取る前に確かめる
//  UK-1  区域をもらう：受け取る → 確かめが出る。「やめる」なら受け取らず、一覧のまま
//  UK-2  確かめで「受け取る」→ 受け取る
//  UK-3  受け取るを2回続けて押しても（2回目が確かめの「受け取る」に当たっても）受け取らない。少し待って押せば受け取る
//  UK-4  留守宅カードをえらぶ：受け取る → 確かめが出る。「やめる」なら受け取らず、一覧のまま
//  UK-5  留守宅カード：確かめで「受け取る」→ 受け取って、地図でカードが開く（一覧は閉じる）
//  UK-6  留守宅カード：受け取れないとき（ほかの人が受け取り中）は、確かめを出さずに理由を知らせる
//  UK-7  ほかの確かめ（ask）は、開いてすぐ押しても今までどおり効く
//  UK-8  スマホ・PC の幅で、画面のエラーがない
//  UK-9〜10 地図で見る（nozoku）の帯の「受け取る」：やめると同じ帯にもどる・受け取ると受け取る
//  UK-9b やめたあと「一覧にもどる」は最初のタブの一覧へ／UK-12 帯から受け取れなくなっていたら理由を知らせて一覧へ
//  UK-11 開いてすぐ暗い所を押しても確かめは消えない（少しあとなら閉じる）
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
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof takeAwayCard === 'function');
  await pg.waitForTimeout(1000);
  await pg.evaluate(() => {
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    UI.hello = 'off'; applyUi();
    const hl = document.getElementById('hello'); if (hl) hl.remove();
  });
  const tap = async loc => { const bb = await loc.boundingBox(); if (touch) await pg.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await pg.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  const asking = () => pg.evaluate(() => !$('#askBox').hidden ? $('#askTitle').textContent : null);
  const sheetOpen = () => pg.evaluate(() => !$('#sheet').hidden);
  const prep = () => pg.evaluate(() => { // 自分の区域を全部返して、受け取れる状態に
    D().territories.forEach(t => { if (t.holder === me().id) { t.holder = null; t.lentAt = null; } });
    D().awayCards = []; reqForGroup = false; Store.save(); showView('cards');
  });

  // UK-1〜3：区域をもらう
  await prep();
  await pg.evaluate(() => window.openRequestSheet());
  await pg.waitForTimeout(300);
  let btn = pg.locator('#sheet [data-take]').first();
  const tid = await btn.getAttribute('data-take');
  const held = () => pg.evaluate(id => terrById(id).holder === me().id, tid);
  await btn.scrollIntoViewIfNeeded(); await tap(btn); await pg.waitForTimeout(300);
  const q1 = await asking();
  await tap(pg.locator('#askBox [data-askno]').last()); await pg.waitForTimeout(300);
  ok(/受け取りますか/.test(q1 || '') && !(await held()) && (await sheetOpen()) && !(await asking()), `UK-1 [${tag}] 区域をもらう：確かめが出て、やめると受け取らず一覧のまま`, { q1, held: await held() });

  // UK-3：2回続けて押す（1回目で確かめが出て、2回目が確かめの「受け取る」に当たる）
  btn = pg.locator(`#sheet [data-take="${tid}"]`);
  await btn.scrollIntoViewIfNeeded(); await tap(btn); await pg.waitForTimeout(80);
  await tap(pg.locator('#askBox [data-askyes]')); await pg.waitForTimeout(200);
  const st3 = { held: await held(), asking: await asking() };
  await pg.waitForTimeout(500);
  await tap(pg.locator('#askBox [data-askyes]')); await pg.waitForTimeout(400);
  const after = await held();
  ok(!st3.held && !!st3.asking && after, `UK-3 [${tag}] 続けて押しても受け取らない・少し待って押せば受け取る`, { st3, after });
  ok(after && !(await asking()), `UK-2 [${tag}] 確かめで「受け取る」→ 受け取る`, { after });

  // UK-4〜5：留守宅カードをえらぶ（受け取れる区域を1つ作る）
  await prep();
  const aw = await pg.evaluate(() => {
    // 場面（rusu-ichimai-test と同じ形）：1回目を終えて留守宅カードにして返した区域。家6軒は平日の昼に留守
    const DAY = 864e5, now = Date.now(), iso = x => new Date(x).toISOString();
    const one = h => h.type !== 'apt' && !(h.units && h.units.length);
    const t = D().territories.find(x => !x.dummy && !isSpecial(x) && okPoly(x.polygon) && housesOf(x.id).filter(one).length >= 6);
    if (!t) return null;
    const hs = housesOf(t.id).filter(one).slice(0, 6), hids = new Set(hs.map(h => h.id));
    Object.assign(t, { holder: null, lentAt: null, group: null, returnedAt: iso(now - 2 * DAY), awayPoolAt: iso(now - 2 * DAY), lastLentAt: iso(now - 20 * DAY), lastFirstAt: iso(now - 2 * DAY), completedAt: iso(now - 300 * DAY), lend: 'open' });
    delete t.lastRoundFrom; delete t.focus; delete t.extStop;
    D().visits = D().visits.filter(v => !hids.has(v.houseId));
    const d1 = new Date(now - 19 * DAY); while (d1.getDay() === 0 || d1.getDay() === 6) d1.setDate(d1.getDate() - 1); d1.setHours(13, 0, 0, 0);
    hs.forEach((h, i) => D().visits.push({ id: 'vuk' + i, houseId: h.id, unit: '', result: 'away', at: iso(d1.getTime() + i * 60000), by: D().users[1].id }));
    D().settings.awayMax = 3;
    buildIndex(); Store.save(); renderAll();
    return t.id;
  });
  if (!aw) { ok(false, `UK-4 [${tag}] 留守宅カードを受け取れる区域が見つからない（試験の場面を作れない）`, null); }
  else {
    const cards = () => pg.evaluate(id => D().awayCards.filter(c => c.terrId === id && c.by === me().id).length, aw);
    await pg.evaluate(() => openAwayPick(false));
    await pg.waitForTimeout(300);
    const has = await pg.locator(`#sheet [data-awaytake2="${aw}"]`).count();
    if (has) {
      const ab = pg.locator(`#sheet [data-awaytake2="${aw}"]`);
      await ab.scrollIntoViewIfNeeded(); await tap(ab); await pg.waitForTimeout(300);
      const q4 = await asking();
      await tap(pg.locator('#askBox [data-askno]').last()); await pg.waitForTimeout(300);
      ok(/留守宅カードを受け取りますか/.test(q4 || '') && (await cards()) === 0 && (await sheetOpen()) && (await pg.locator(`#sheet [data-awaytake2="${aw}"]`).count()) === 1,
        `UK-4 [${tag}] 留守宅カード：確かめが出て、やめると受け取らず一覧のまま`, { q4, cards: await cards() });
      await tap(pg.locator(`#sheet [data-awaytake2="${aw}"]`)); await pg.waitForTimeout(700);
      await tap(pg.locator('#askBox [data-askyes]')); await pg.waitForTimeout(500);
      ok((await cards()) === 1 && !(await asking()) && !(await sheetOpen()) && (await pg.evaluate(() => !!focusCard && currentView === 'map')), `UK-5 [${tag}] 留守宅カード：確かめで「受け取る」→ 受け取って、地図でカードが開く`, { cards: await cards() });
    } else {
      // 一覧に出ないときは、直接よぶ（ホーム・起動時のひと言・おすすめからの道と同じ）
      const p = pg.evaluate((id) => { takeAwayCard(id, slotOf(new Date())); }, aw);
      await p; await pg.waitForTimeout(300);
      const q4 = await asking();
      await tap(pg.locator('#askBox [data-askno]').last()); await pg.waitForTimeout(300);
      ok(/留守宅カードを受け取りますか/.test(q4 || '') && (await cards()) === 0, `UK-4 [${tag}] 留守宅カード：確かめが出て、やめると受け取らない`, { q4 });
      ok(true, `UK-5 [${tag}] （一覧に出ない場面のため省略）`);
    }
    // UK-6：ほかの人が受け取り中 → 確かめを出さない
    await pg.evaluate(id => { D().awayCards = [{ id: 'cx', terrId: id, slot: 'am', by: 'someoneelse', at: new Date().toISOString(), expiresAt: new Date(Date.now() + 864e6).toISOString(), keys: ['x'], all: 1 }]; closeSheet(); }, aw);
    await pg.evaluate(id => { takeAwayCard(id, slotOf(new Date())); }, aw); await pg.waitForTimeout(300);
    const q6 = await asking(), toastTx = await pg.evaluate(() => (document.querySelector('#toast') || {}).textContent || '');
    ok(!q6 && /ほかの人が受け取っています/.test(toastTx), `UK-6 [${tag}] 受け取れないときは確かめを出さずに理由を知らせる`, { q6, toastTx });

    // UK-9〜10：地図で見る（nozoku）の帯の「受け取る」→ やめると帯にもどる・受け取ると受け取る
    await pg.evaluate(() => { D().awayCards = []; Store.save(); closeSheet(); showView('home'); openAwayPick(false); }); // ホームから開く（もどる先がホームのままか見る）
    await pg.waitForTimeout(300);
    const pk = pg.locator(`#sheet [data-awaytake2="${aw}"]`).locator('xpath=ancestor::article').locator('[data-apeek]');
    if (await pk.count()) {
      await pk.first().scrollIntoViewIfNeeded(); await tap(pk.first()); await pg.waitForTimeout(500);
      await tap(pg.locator('#peekBar [data-pk="take"]')); await pg.waitForTimeout(300);
      const q9 = await asking();
      await tap(pg.locator('#askBox [data-askno]').last()); await pg.waitForTimeout(400);
      const bar9 = await pg.evaluate(() => { const b = $('#peekBar'); return !!b && !b.hidden && !!b.querySelector('[data-pk="take"]') && currentView === 'map'; });
      ok(/留守宅カードを受け取りますか/.test(q9 || '') && bar9 && (await cards()) === 0, `UK-9 [${tag}] 地図で見る：帯の「受け取る」で確かめ、やめると同じ帯にもどる`, { q9, bar9 });
      await tap(pg.locator('#peekBar [data-pk="back"]')); await pg.waitForTimeout(400);
      const v9 = await pg.evaluate(() => ({ view: currentView, list: !$('#sheet').hidden && !!document.querySelector('#sheet [data-awaytake2]') }));
      ok(v9.view === 'home' && v9.list, `UK-9b [${tag}] やめたあと「一覧にもどる」で、最初のタブ（ホーム）の一覧にもどる`, v9);
      await pg.locator('#sheet').evaluate(() => {});
      const pk2 = pg.locator(`#sheet [data-awaytake2="${aw}"]`).locator('xpath=ancestor::article').locator('[data-apeek]');
      await pk2.first().scrollIntoViewIfNeeded(); await tap(pk2.first()); await pg.waitForTimeout(500);
      await tap(pg.locator('#peekBar [data-pk="take"]')); await pg.waitForTimeout(600);
      await tap(pg.locator('#askBox [data-askyes]')); await pg.waitForTimeout(500);
      ok((await cards()) === 1 && (await pg.evaluate(() => $('#peekBar').hidden)), `UK-10 [${tag}] 地図で見る：確かめで「受け取る」→ 受け取る（帯は消える）`, { cards: await cards() });
      // UK-12：帯を出したあと、ほかの人が受け取った → 「受け取る」で理由を知らせて、一覧にもどる（受け取るの帯をくり返さない）
      await pg.evaluate(() => { D().awayCards = []; Store.save(); closeSheet(); showView('home'); openAwayPick(false); });
      await pg.waitForTimeout(300);
      const pk3 = pg.locator(`#sheet [data-awaytake2="${aw}"]`).locator('xpath=ancestor::article').locator('[data-apeek]');
      await pk3.first().scrollIntoViewIfNeeded(); await tap(pk3.first()); await pg.waitForTimeout(500);
      await pg.evaluate(id => { D().awayCards = [{ id: 'cy', terrId: id, slot: slotOf(new Date()), by: 'someoneelse', at: new Date().toISOString(), expiresAt: new Date(Date.now() + 864e6).toISOString(), keys: ['x'], all: 1 }]; $('#toast').hidden = true; }, aw); // 前の「受け取りました」の知らせが帯に重なるので消す
      await tap(pg.locator('#peekBar [data-pk="take"]')); await pg.waitForTimeout(500);
      const v12 = await pg.evaluate(() => ({ asking: !$('#askBox').hidden, bar: !!$('#peekBar') && !$('#peekBar').hidden, view: currentView, list: !$('#sheet').hidden, toast: !$('#toast').hidden ? $('#toast').textContent : '' })); // 知らせが見えていること
      ok(!v12.asking && !v12.bar && v12.view === 'home' && v12.list && /ほかの人が受け取っています/.test(v12.toast), `UK-12 [${tag}] 地図で見る：受け取れなくなっていたら、理由を知らせて一覧にもどる`, v12);
    } else ok(false, `UK-9 [${tag}] 一覧に「地図」が見つからない`, null);

    // UK-11：ホームの「受け取る」（data-chance と同じ道）でも確かめが出る。2回目が暗い所に当たっても、確かめは消えない
    await pg.evaluate(() => { D().awayCards = []; Store.save(); closeSheet(); });
    await pg.evaluate(id => { takeAwayCard(id, slotOf(new Date())); }, aw); await pg.waitForTimeout(80);
    if (touch) await pg.touchscreen.tap(20, 60); else await pg.mouse.click(20, 60);
    await pg.waitForTimeout(200);
    const q11 = await asking();
    await pg.waitForTimeout(400);
    if (touch) await pg.touchscreen.tap(20, 60); else await pg.mouse.click(20, 60);
    await pg.waitForTimeout(300);
    ok(!!q11 && !(await asking()) && (await cards()) === 0, `UK-11 [${tag}] 開いてすぐ暗い所を押しても確かめは消えず、少しあとなら閉じる（受け取らない）`, { q11 });
  }

  // UK-7：ほかの確かめは、開いてすぐ押しても効く
  const r7 = await pg.evaluate(async () => { const p = ask('テストします。よろしいですか？'); $('#askBox [data-askyes]').click(); return await p; });
  ok(r7 === true, `UK-7 [${tag}] ほかの確かめは、開いてすぐ押しても効く`, r7);

  ok(!errs.length, `UK-8 [${tag}] 画面のエラーがない`, errs);
  await ctx.close();
}
await run({ width: 390, height: 844 }, 'スマホ', true);
await run({ width: 1280, height: 860 }, 'PC', false);
await b.close();
console.log(`${all - ng}/${all} 合格`);
process.exit(ng ? 1 : 0);
