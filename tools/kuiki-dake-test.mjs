// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/kuiki-dake-test.mjs [ポート]
// 2026-12-18（R A さんの声）：区域カード・留守宅カード・おすすめから地図に入ったときは、入った区域だけがえらばれる。
// ほかの区域を押しても、そこはえらばれない（くわしい情報の画面も出さない）。
//  KD-1〜3  区域カード（自分の区域）から：ほかの人の区域・だれも持っていない区域・自由にもらえる区域を押しても、えらばれない
//  KD-4     入った区域を押しても、外れない
//  KD-5     留守宅カードから：ほかの区域を押しても、カードの表示のまま
//  KD-6     おすすめ（地図で見る）から：ほかの区域を押しても、おすすめの表示のまま
//  KD-7     上の区域のえらび方で、ほかの区域（一般の人に出るのは自分の区域ともらえる区域）にしたら決まりが外れ、そのあとは今までどおり押してえらべる
//  KD-8     「表示を戻す」（おすすめ・留守宅カード）で決まりが外れる
//  KD-9     家を地図で見る（goTo）では決まりをかけない／区域カードの地図に入り直すと、またかかる
//  KD-10    ふつうに地図を開いたときは、今までどおり押した区域がえらばれる（もらえる区域は、くわしい情報の画面が出る）
//  KD-11    自分の区域でない区域を見るだけで開いたとき（区域係・もらう前の区域）はかけない。自分の区域なら係でもかける
//  KD-12    画面のエラーがない
//  KD-13    係の設定「ほかの区域を押せない」がオフ（ほかの人の区域も押せる）でも、区域カードから入ったら、ほかの人の区域はえらばれない
//  KD-14    家の点に当たらなかったタップ（terrTapAt）でも、ほかの区域はえらばれない
//  KD-15    おすすめが2つの区域をまたぐとき：どちらを押してもおすすめの表示のまま・ほかの区域はえらばれない
//  KD-16    留守宅カードが終わったら、決まりは外れ、押してえらべる（押しても何も起きなくならない）
//  KD-17    区域を返したら（自分の区域でなくなったら）、決まりは外れる
//  KD-18    もらう前の区域を見るだけで開いたときは、今までどおり、となりの区域を押してえらべる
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
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openTerr === 'function' && !!window.KGReco);
  await pg.waitForTimeout(1000);
  // 見本の区域：t1 自分・t2 ほかの人・t3 自由にもらえる（だれも持っていない）・t4 だれも持っていない
  const ids = await pg.evaluate(() => {
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    const hl = document.getElementById('hello'); if (hl) hl.remove();
    const ts = polyTerrs().filter(t => !t.dummy);
    const mine = ts.find(t => t.holder === me().id), other = ts.find(t => t.holder && t.holder !== me().id);
    const free = ts.find(t => !t.holder && t.free), none = ts.find(t => !t.holder && !t.free);
    return { mine: mine.id, other: other.id, free: free.id, none: none && none.id };
  });
  // 区域の中で、家の印からいちばん離れた場所（画面の上下の帯はさける）
  const pt = tid => pg.evaluate(tid => {
    const t = terrById(tid), bb = L.latLngBounds(t.polygon); let best = null, bd = -1;
    const hs = D().houses.map(h => map.latLngToContainerPoint([h.lat, h.lng]));
    const r = map.getContainer().getBoundingClientRect();
    for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) {
      const la = bb.getSouth() + (bb.getNorth() - bb.getSouth()) * i / 16, ln = bb.getWest() + (bb.getEast() - bb.getWest()) * j / 16;
      if (!inPoly(la, ln, t.polygon)) continue;
      const p = map.latLngToContainerPoint([la, ln]);
      if (p.x < 20 || p.y < 170 || p.x > r.width - 20 || p.y > r.height - 200) continue;
      const el = document.elementFromPoint(p.x + r.left, p.y + r.top);
      if (!el || !el.closest('#map') || el.closest('.leaflet-control,.leaflet-marker-icon')) continue;
      if (el.tagName === 'path' && ![terrLineColor(), '#9AA5A0'].includes(el.getAttribute('stroke'))) continue; // 家の輪など、区域の線でないもの
      const d = Math.min(...hs.map(q => q.distanceTo(p)));
      if (d > bd) { bd = d; best = { x: p.x + r.left, y: p.y + r.top }; }
    }
    return best;
  }, tid);
  const tap = async tid => {
    await pg.evaluate(() => map.fitBounds(L.latLngBounds(polyTerrs().flatMap(t => t.polygon)), { paddingTopLeft: [20, 180], paddingBottomRight: [20, 220], animate: false })); await pg.waitForTimeout(300);
    const p = await pt(tid); if (!p) return false;
    if (touch) await pg.touchscreen.tap(p.x, p.y); else await pg.mouse.click(p.x, p.y);
    await pg.waitForTimeout(500); return true;
  };
  const st = () => pg.evaluate(() => ({ sel: selTerrId(), card: focusCard, lock: typeof mapLock !== 'undefined' && mapLock ? [...mapLock] : null, kf: ($('#terrJump') || {}).value }));
  const reset = () => pg.evaluate(() => { try { closeSheet(); } catch (e) { /* なにもしない */ } });
  const sheetShown = () => pg.evaluate(() => document.body.classList.contains('sheet-open'));

  // KD-1〜4：区域カード（自分の区域）から
  let n = 1;
  for (const [k, label] of [['other', 'ほかの人の区域'], ['free', '自由にもらえる区域'], ['none', 'だれも持っていない区域']]) {
    if (!ids[k]) continue;
    await reset(); await pg.evaluate(id => openTerr(id), ids.mine); await pg.waitForTimeout(700);
    const tapped = await tap(ids[k]);
    const s = await st(), sh = await sheetShown();
    ok(tapped && s.sel === ids.mine && !sh && s.lock && s.lock.join() === ids.mine, `KD-${n++} [${tag}] 区域カードから入って${label}を押す：えらばれない・画面も出ない`, { tapped, s, sh });
  }
  {
    await reset(); await pg.evaluate(id => openTerr(id), ids.mine); await pg.waitForTimeout(700);
    const tapped = await tap(ids.mine); const s = await st();
    ok(tapped && s.sel === ids.mine, `KD-4 [${tag}] 入った区域を押しても外れない`, { tapped, s });
  }
  // KD-5：留守宅カード（区域 free に自分のカード）
  {
    await reset();
    await pg.evaluate(tid => {
      const keys = D().houses.filter(h => h.terrId === tid).slice(0, 4).map(h => K(h.id, ''));
      D().awayCards = D().awayCards.filter(c => c.id !== 'kdcard');
      D().awayCards.push({ id: 'kdcard', terrId: tid, slot: 'am', by: me().id, at: new Date().toISOString(), expiresAt: new Date(Date.now() + 7 * 864e5).toISOString(), keys, rl: awayRule(), all: 1 });
      openAwayCard('kdcard');
    }, ids.none || ids.free); await pg.waitForTimeout(900);
    const r = [];
    for (const k of ['mine', 'other']) { await tap(ids[k]); r.push(await st()); }
    const base = ids.none || ids.free;
    ok(r.every(s => s.sel === base && s.card === 'kdcard'), `KD-5 [${tag}] 留守宅カードから入ってほかの区域を押す：カードの表示のまま`, r);
    await pg.click('#legendBtn'); await pg.waitForTimeout(300); await pg.evaluate(() => closeSheet()); await pg.waitForTimeout(400); // 下の案内は「ヘルプ」で出る（2026.13.212。258 からは一覧も開くので閉じる）
    await pg.click('#cardBarClose'); await pg.waitForTimeout(300);
    const s2 = await st();
    ok(s2.lock === null && s2.card === null, `KD-8a [${tag}] 留守宅カードの「表示を戻す」で決まりが外れる`, s2);
    await pg.evaluate(() => { D().awayCards = D().awayCards.filter(c => c.id !== 'kdcard'); });
  }
  // KD-6：おすすめ（地図で見る）。kangaeru.js の openKF は外から呼べないので、おすすめの家の「地図で見る」と同じ形で開く
  {
    await reset();
    const opened = await pg.evaluate(tid => {
      const keys = D().houses.filter(h => h.terrId === tid).slice(0, 3).map(h => K(h.id, ''));
      if (!window.KGReco || !KGReco.openKF) return false;
      KGReco.openKF({ keys }); return true;
    }, ids.other);
    if (!opened) {
      ok(false, `KD-6 [${tag}] おすすめを開けない`, null);
    } else {
      await pg.waitForTimeout(900);
      const r = [];
      for (const k of ['mine', 'free']) { await tap(ids[k]); r.push(await st()); }
      ok(r.every(s => s.sel === ids.other && s.kf === '__kf' && s.lock && s.lock.join() === ids.other), `KD-6 [${tag}] おすすめから入ってほかの区域を押す：おすすめの表示のまま`, r);
      await pg.click('#legendBtn'); await pg.waitForTimeout(300); await pg.evaluate(() => closeSheet()); await pg.waitForTimeout(400);
      await pg.click('#kfClose'); await pg.waitForTimeout(300);
      const s2 = await st();
      ok(s2.lock === null && s2.kf !== '__kf', `KD-8b [${tag}] おすすめの「表示を戻す」で決まりが外れる`, s2);
    }
  }
  // KD-7：上の区域のえらび方でほかの区域にすると外れ、そのあとは押してえらべる
  {
    await reset(); await pg.evaluate(id => openTerr(id), ids.mine); await pg.waitForTimeout(700);
    await pg.selectOption('#terrJump', ids.free); // 一般の人の上のえらび方に出るのは、自分の区域と、自由にもらえる区域
    await pg.waitForTimeout(600);
    const s1 = await st();
    await reset(); await tap(ids.mine); const s2 = await st();
    ok(s1.sel === ids.free && s1.lock === null && s2.sel === ids.mine, `KD-7 [${tag}] 上でほかの区域をえらぶと外れ、そのあとは押してえらべる`, { s1, s2 });
  }
  // KD-9：家を地図で見る（goTo）では、決まりをかけない／区域カードから入り直すと、またかかる
  {
    await reset(); await pg.evaluate(id => openTerr(id), ids.mine); await pg.waitForTimeout(500);
    await pg.evaluate(tid => { const h = D().houses.find(h => h.terrId === tid); goTo(h.id, ''); }, ids.other); await pg.waitForTimeout(900);
    const s1 = await st();
    await pg.evaluate(id => openTerr(id), ids.mine); await pg.waitForTimeout(700);
    const s2 = await st();
    ok(s1.lock === null && s2.lock && s2.lock.join() === ids.mine, `KD-9 [${tag}] 家を地図で見るときは外れ、区域カードから入り直すとかかる`, { s1, s2 });
  }
  // KD-10：ふつうに地図を開いたとき（区域をえらんでいない）は、今までどおり
  {
    await reset();
    await pg.evaluate(() => { selectTerr(null); showView('home'); showView('map'); }); await pg.waitForTimeout(600);
    await tap(ids.mine); const s1 = await st();
    await tap(ids.free); const s2 = await st(), sh = await sheetShown();
    ok(s1.sel === ids.mine && s1.lock === null && s2.sel === ids.free && sh, `KD-10 [${tag}] ふつうに地図を開いたときは、押した区域がえらばれる・もらえる区域は画面が出る（今までどおり）`, { s1, s2, sh });
    await pg.evaluate(() => selectTerr(null));
  }
  // KD-11：区域係が、自分の区域でない区域を開いたとき
  {
    await reset();
    const s = await pg.evaluate(id => { const r0 = me().role; me().role = 'admin'; openTerr(id); const l = mapLock; openTerr(D().territories.find(t => t.holder === me().id).id); const l2 = mapLock ? [...mapLock] : null; me().role = r0; return { l, l2 }; }, ids.other);
    const s3 = await pg.evaluate(id => { openTerr(id); return mapLock; }, ids.free);
    ok(s.l === null && s.l2 && s.l2.length === 1 && s3 === null, `KD-11 [${tag}] 見るだけで開いたときはかけない（係・もらう前の区域）。自分の区域なら係でもかける`, { s, s3 });
    await pg.evaluate(() => selectTerr(null));
  }
  // KD-13：係の設定で、ほかの人の区域も押せるようにしているとき
  {
    await reset(); await pg.evaluate(() => { D().settings.lockOthers = 0; selectTerr(null); renderTerrs(); }); await pg.waitForTimeout(600); // 線を描き直すのを待つ
    await tap(ids.other); const s0 = await st(); // 決まりがないときは、ほかの人の区域もえらべる（前提）
    await pg.evaluate(() => selectTerr(null));
    await pg.evaluate(id => openTerr(id), ids.mine); await pg.waitForTimeout(700);
    const tapped = await tap(ids.other); const s1 = await st();
    ok(s0.sel === ids.other && tapped && s1.sel === ids.mine, `KD-13 [${tag}] ほかの人の区域も押せる設定でも、区域カードから入ったら、ほかの人の区域はえらばれない`, { s0, s1 });
    // KD-14：家の点に当たらなかったタップ（terrTapAt）を、直接呼ぶ
    const s2 = await pg.evaluate(id => { const t = terrById(id), c = L.latLngBounds(t.polygon).getCenter(); let p = c; if (!inPoly(c.lat, c.lng, t.polygon)) { const v = t.polygon[0]; p = L.latLng(v[0], v[1]); } const r = terrTapAt({ latlng: p }); return { r, sel: selTerrId() }; }, ids.other);
    ok(s2.r === true && s2.sel === ids.mine, `KD-14 [${tag}] 家の点に当たらなかったタップでも、ほかの区域はえらばれない`, s2);
    // KD-15：おすすめが2つの区域（自分の区域と、ほかの人の区域）をまたぐ
    await reset();
    await pg.evaluate(([a, b]) => { const ka = D().houses.filter(h => h.terrId === a).slice(0, 2), kb = D().houses.filter(h => h.terrId === b).slice(0, 2); KGReco.openKF({ keys: [...ka, ...kb].map(h => K(h.id, '')) }); }, [ids.mine, ids.other]);
    await pg.waitForTimeout(900);
    const r15 = [];
    for (const k of ['mine', 'other', 'free']) { await tap(ids[k]); r15.push(await st()); }
    ok(r15.every(x => x.kf === '__kf' && x.lock && x.lock.length === 2), `KD-15 [${tag}] おすすめが2つの区域をまたぐとき：どちらを押しても、ほかを押しても、おすすめの表示のまま`, r15);
    await pg.evaluate(() => { const b = $('#kfClose'); if (b) b.click(); selectTerr(null); D().settings.lockOthers = 1; renderTerrs(); });
  }
  // KD-16：留守宅カードが終わったら、決まりは外れる
  {
    await reset();
    await pg.evaluate(tid => {
      const keys = D().houses.filter(h => h.terrId === tid).slice(0, 4).map(h => K(h.id, ''));
      D().awayCards.push({ id: 'kdcard2', terrId: tid, slot: 'am', by: me().id, at: new Date().toISOString(), expiresAt: new Date(Date.now() + 7 * 864e5).toISOString(), keys, rl: awayRule(), all: 1 });
      openAwayCard('kdcard2');
    }, ids.free); await pg.waitForTimeout(800);
    await pg.evaluate(() => { const c = D().awayCards.find(x => x.id === 'kdcard2'); c.endedAt = new Date().toISOString(); renderTerrs(); renderHouses(); renderCardBar(); });
    await tap(ids.mine); const s1 = await st();
    ok(s1.sel === ids.mine, `KD-16 [${tag}] 留守宅カードが終わったら、押した区域がえらばれる（何も起きなくならない）`, s1);
    await pg.evaluate(() => { D().awayCards = D().awayCards.filter(c => c.id !== 'kdcard2'); selectTerr(null); });
  }
  // KD-17：区域を返したら（自分の区域でなくなったら）、決まりは外れる
  {
    await reset(); await pg.evaluate(id => openTerr(id), ids.mine); await pg.waitForTimeout(600);
    await pg.evaluate(id => { const t = terrById(id); window.__kdH = t.holder; t.holder = null; t.lentAt = null; t.free = true; renderTerrs(); }, ids.mine);
    await tap(ids.free); const s1 = await st();
    ok(s1.sel === ids.free && s1.lock === null, `KD-17 [${tag}] 区域を返したら、となりの区域を押してえらべる`, s1);
    await pg.evaluate(id => { const t = terrById(id); t.holder = window.__kdH; t.free = false; t.lentAt = new Date().toISOString(); selectTerr(null); renderTerrs(); }, ids.mine);
  }
  // KD-18：もらう前の区域を見るだけで開いたとき
  {
    await reset(); await pg.evaluate(id => openTerr(id), ids.free); await pg.waitForTimeout(700); await reset();
    await tap(ids.mine); const s1 = await st();
    ok(s1.sel === ids.mine, `KD-18 [${tag}] もらう前の区域を見るだけで開いたときは、となりの区域を押してえらべる（今までどおり）`, s1);
    await pg.evaluate(() => selectTerr(null));
  }
  ok(!errs.length, `KD-12 [${tag}] 画面のエラーがない`, errs);
  await ctx.close();
}
await run({ width: 390, height: 844 }, 'スマホ', true);
await run({ width: 1280, height: 900 }, 'PC', false);
await b.close();
console.log(`\n${all - ng}/${all} 合格`);
process.exit(ng ? 1 : 0);
