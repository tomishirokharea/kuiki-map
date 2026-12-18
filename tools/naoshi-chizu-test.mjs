// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/naoshi-chizu-test.mjs [ポート]
// 2026-12-18（R A さんの声）：区域カードの「今日の記録を見る・直す」で、記録が多いとどの家か分からない。
// 押したら地図に目印（四すみの枠）で出し、そこから一覧にもどったり、直したりできるようにする。
//  NC-1   一覧の行に「地図で見る」がある（直せない記録の行にもある）
//  NC-2   行を押すと地図に移り、その家に枠の目印と「時刻　結果」の札が出る・下の案内に記録と場所・［直す］［一覧にもどる］［閉じる］
//  NC-3   家が画面の中で、下の案内に隠れていない
//  NC-4   目印は15秒たっても消えない
//  NC-5   ［一覧にもどる］：区域カードの画面にもどり、一覧が開き、見ていた行に色が付く
//  NC-6   案内の［直す］→［もどる］：地図のまま（目印・案内も残る）
//  NC-7   案内の［直す］→「留守」に変える：記録が変わり、一覧にもどる（目印・案内は消える）
//  NC-8   札（目印）を押しても、直す画面が開く
//  NC-9   ［閉じる］：目印と案内が消え、地図のまま
//  NC-10  地図の状態（えらんだ区域・留守宅カード・決まり）を変えない／目印の間は留守宅カードの案内をかくし、閉じたら出す
//  NC-11  下のタブで地図を離れると、目印と案内が消える
//  NC-12  グループの区域の「今日の記録を直す」の一覧からも同じ（ほかの人の記録も地図で見られる）
//  NC-13  直せない記録：案内に［直す］を出さず「区域係が直します」
//  NC-14  画面のエラーがない
//  NC-15  地図のまま、ほかの部品が家を見せに来た（goTo）：直す記録の目印と案内は消え、目印は1つだけ
//  NC-16  家を足す（setMode）にしたら消える
//  NC-17  区域をえらび直しても、案内は残り、目印の家はまた押せる（target が残る）
//  NC-18  目印の家を押して記録の画面を開いても、目印の家はまた押せる
//  NC-19  区域カードの画面のボタンで一覧を開き直したら、前に見ていた行に色を付けない／直したあとは、直した記録の行に色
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
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openFixList === 'function' && typeof showFixOnMap === 'function');
  await pg.waitForTimeout(1000);
  // 自分の区域の家 3軒に、今日の自分の記録。ほかの人の区域の家に、ほかの人の今日の記録（直せない）
  const ids = await pg.evaluate(() => {
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    const hl = document.getElementById('hello'); if (hl) hl.remove();
    const my = me().id, ts = polyTerrs().filter(t => !t.dummy);
    const mine = ts.find(t => t.holder === my), other = ts.find(t => t.holder && t.holder !== my);
    const hs = D().houses.filter(h => h.terrId === mine.id && h.type !== 'apt').slice(0, 3);
    const ho = D().houses.find(h => h.terrId === other.id && h.type !== 'apt');
    const now = Date.now();
    D().visits = D().visits.filter(v => !hs.some(h => h.id === v.houseId) && v.houseId !== ho.id);
    hs.forEach((h, i) => D().visits.push({ id: 'nc' + i, houseId: h.id, unit: '', result: i === 1 ? 'met' : 'away', at: new Date(now - (i + 1) * 6e5).toISOString(), by: my }));
    D().visits.push({ id: 'ncx', houseId: ho.id, unit: '', result: 'away', at: new Date(now - 3e5).toISOString(), by: other.holder });
    buildIndex(); Store.save(false);
    showView('cards');
    return { mine: mine.id, other: other.id, hs: hs.map(h => h.id), ho: ho.id };
  });
  const click = async sel => { const l = pg.locator(sel).first(); if (touch) await l.tap(); else await l.click(); await pg.waitForTimeout(400); };
  const st = () => pg.evaluate(() => {
    const bar = document.getElementById('fixBar'), mk = document.querySelector('#map .tgt b');
    return { view: currentView, bar: !!bar && !bar.hidden, barText: bar ? bar.textContent.replace(/\s+/g, ' ') : '', mk: mk ? mk.textContent : null,
      sheet: document.body.classList.contains('sheet-open'), sheetText: ($('#sheet') || {}).textContent || '',
      sel: selTerrId(), card: focusCard, lock: typeof mapLock !== 'undefined' && mapLock ? [...mapLock].join() : null,
      cardBar: !!$('#cardBar') && getComputedStyle($('#cardBar')).display !== 'none' && !$('#cardBar').hidden };
  });

  // NC-1
  await pg.evaluate(() => renderToday()); await pg.waitForTimeout(200);
  await click('#todayBox [data-fixmine]');
  const rows = await pg.evaluate(() => [...document.querySelectorAll('#sheet [data-fxmap]')].map(b => b.dataset.fxmap));
  ok(rows.length === 3 && rows.includes('nc0'), `${tag} NC-1 一覧の行に「地図で見る」`, rows);

  // NC-2・3
  await click('#sheet [data-fxmap="nc2"]'); await pg.waitForTimeout(1600);
  let s = await st();
  ok(s.view === 'map' && !s.sheet && s.bar && /留守/.test(s.barText) && /直す/.test(s.barText) && /一覧にもどる/.test(s.barText) && /閉じる/.test(s.barText), `${tag} NC-2 地図と下の案内`, s);
  ok(s.mk && /留守/.test(s.mk) && /\d+:\d\d/.test(s.mk), `${tag} NC-2 枠の目印と札`, s.mk);
  const vis = await pg.evaluate(hid => {
    const h = houseById(hid), p = map.latLngToContainerPoint([h.lat, h.lng]), r = map.getContainer().getBoundingClientRect();
    const bar = document.getElementById('fixBar').getBoundingClientRect();
    return { x: p.x, y: p.y + r.top, w: r.width, barTop: bar.top, top: r.top };
  }, ids.hs[2]);
  ok(vis.x > 30 && vis.x < vis.w - 30 && vis.y > vis.top + 60 && vis.y < vis.barTop - 20, `${tag} NC-3 家が案内に隠れない`, vis);

  // NC-4
  await pg.waitForTimeout(15500);
  s = await st();
  ok(!!s.mk && s.bar, `${tag} NC-4 15秒たっても目印が残る`, s);

  // NC-5
  await click('#fxbList'); await pg.waitForTimeout(300);
  s = await st();
  const selRow = await pg.evaluate(() => { const r = document.querySelector('#sheet .fixrow.fxsel [data-fxmap]'); return r ? r.dataset.fxmap : null; });
  ok(s.view === 'cards' && s.sheet && /今日の記録/.test(s.sheetText) && !s.bar && !s.mk, `${tag} NC-5 一覧にもどる`, s);
  ok(selRow === 'nc2', `${tag} NC-5 見ていた行に色`, selRow);

  // NC-6
  await click('#sheet [data-fxmap="nc0"]'); await pg.waitForTimeout(1600);
  await click('#fxbFix');
  s = await st();
  ok(s.sheet && /記録を直す/.test(s.sheetText), `${tag} NC-6 案内の［直す］で直す画面`, s.sheetText.slice(0, 60));
  await click('#fxBack');
  s = await st();
  ok(s.view === 'map' && !s.sheet && s.bar && !!s.mk, `${tag} NC-6 もどる→地図のまま`, s);

  // NC-8
  const bb = await pg.locator('#map .tgt b').boundingBox();
  if (touch) await pg.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await pg.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await pg.waitForTimeout(400);
  s = await st();
  ok(s.sheet && /記録を直す/.test(s.sheetText), `${tag} NC-8 札を押しても直す画面`, s.sheetText.slice(0, 60));

  // NC-7（nc0 は留守 → 会えたに変える）
  await click('#sheet [data-fx="met"]'); await pg.waitForTimeout(500);
  s = await st();
  const ch = await pg.evaluate(hid => D().visits.filter(v => v.houseId === hid && v.by === me().id).map(v => v.result), ids.hs[0]);
  ok(ch.length === 1 && ch[0] === 'met', `${tag} NC-7 記録が変わる`, ch);
  ok(s.view === 'cards' && s.sheet && /今日の記録/.test(s.sheetText) && !s.bar && !s.mk, `${tag} NC-7 直したら一覧にもどる`, s);
  const sel7 = await pg.evaluate(hid => { const r = document.querySelector('#sheet .fixrow.fxsel [data-fxmap]'); const v = D().visits.find(x => x.houseId === hid && x.by === me().id); return { r: r ? r.dataset.fxmap : null, cur: v && v.id, aria: r ? r.getAttribute('aria-current') : null }; }, ids.hs[0]);
  ok(sel7.r && sel7.r === sel7.cur && sel7.aria === 'true', `${tag} NC-19 直した記録の行に色`, sel7);
  await pg.evaluate(() => { closeSheet(); renderToday(); }); await click('#todayBox [data-fixmine]');
  const sel19 = await pg.evaluate(() => document.querySelectorAll('#sheet .fixrow.fxsel').length);
  ok(sel19 === 0, `${tag} NC-19 開き直したら色なし`, sel19);

  // NC-9・10：留守宅カードや決まりがあっても変えない
  await pg.evaluate(tid => { closeSheet(); openTerr(tid); }, ids.mine); await pg.waitForTimeout(900);
  const before = await st();
  await pg.evaluate(() => { showView('cards'); openFixList({ mine: true }); }); await pg.waitForTimeout(300);
  await click('#sheet [data-fxmap="nc1"]'); await pg.waitForTimeout(1600);
  s = await st();
  ok(s.sel === before.sel && s.lock === before.lock && s.card === before.card, `${tag} NC-10 えらんだ区域・決まりを変えない`, { before, s });
  await click('#fxbClose');
  s = await st();
  ok(s.view === 'map' && !s.bar && !s.mk && !s.sheet, `${tag} NC-9 閉じる`, s);
  ok(s.sel === before.sel && s.lock === before.lock, `${tag} NC-10 閉じたあとも区域はそのまま`, s);
  // 留守宅カードの案内：目印の間はかくし、閉じたら出す
  const hasCard = await pg.evaluate(tid => { if (!activeCards().length) D().awayCards.push({ id: 'ncc', terrId: tid, keys: housesOf(tid).filter(h => h.type !== 'apt').slice(0, 4).map(h => K(h.id, '')), holder: me().id, by: me().id, slot: SLOTS[0], all: 1, at: new Date(Date.now() - 864e5).toISOString(), expiresAt: new Date(Date.now() + 5 * 864e5).toISOString() }); showView('map'); const c = activeCards()[0]; if (!c) return false; focusCard = c.id; barHidden = false; renderCardBar(); return !$('#cardBar').hidden; }, ids.mine);
  if (!hasCard) console.log(`--  ${tag} NC-10 留守宅カードの案内：見本に留守宅カードがないので試していません`);
  if (hasCard) {
    await pg.evaluate(() => { showView('cards'); openFixList({ mine: true }); }); await pg.waitForTimeout(300);
    await click('#sheet [data-fxmap="nc1"]'); await pg.waitForTimeout(1600);
    const a = await st(); await click('#fxbClose'); const z = await st();
    ok(!a.cardBar && a.bar && z.cardBar, `${tag} NC-10 留守宅カードの案内をかくして、閉じたら出す`, { a: a.cardBar, z: z.cardBar });
  }

  const enter = async id => { await pg.evaluate(() => { showView('cards'); openFixList({ mine: true }); }); await pg.waitForTimeout(300); await click(`#sheet [data-fxmap="${id}"]`); await pg.waitForTimeout(1600); };
  // NC-15
  await enter('nc1');
  await pg.evaluate(hid => goTo(hid), ids.hs[2]); await pg.waitForTimeout(1800);
  s = await st();
  const nMk = await pg.evaluate(() => document.querySelectorAll('#map .tgt').length);
  ok(!s.bar && nMk === 1 && !(await pg.evaluate(() => $('#view-map').classList.contains('fixing'))), `${tag} NC-15 goTo で消える・目印は1つ`, { s, nMk });
  // NC-16
  await enter('nc1');
  await pg.evaluate(() => setMode('add')); await pg.waitForTimeout(300);
  s = await st();
  ok(!s.bar && !s.mk, `${tag} NC-16 家を足すにしたら消える`, s);
  await pg.evaluate(() => setMode('normal'));
  // NC-17
  await enter('nc1');
  await pg.evaluate(tid => selectTerr(tid, {}), ids.other); await pg.waitForTimeout(400);
  s = await st();
  const tg17 = await pg.evaluate(() => target && target.fix ? target.hid : null);
  ok(s.bar && !!s.mk && tg17 === ids.hs[1], `${tag} NC-17 区域をえらび直しても案内と目印が残る`, { s, tg17 });
  // NC-18
  await pg.evaluate(hid => onHouseTap(hid), ids.hs[1]); await pg.waitForTimeout(400);
  const tg18 = await pg.evaluate(() => ({ t: target && target.fix ? target.hid : null, sheet: document.body.classList.contains('sheet-open') }));
  ok(tg18.sheet && tg18.t === ids.hs[1], `${tag} NC-18 目印の家を押しても、また押せる`, tg18);
  await pg.evaluate(() => closeSheet()); await click('#fxbClose');

  // NC-11
  await pg.evaluate(() => { showView('cards'); openFixList({ mine: true }); }); await pg.waitForTimeout(300);
  await click('#sheet [data-fxmap="nc1"]'); await pg.waitForTimeout(1600);
  await click('#tabs button[data-view="cards"]');
  s = await st();
  ok(s.view === 'cards' && !s.bar && !s.mk, `${tag} NC-11 タブで離れると消える`, s);

  // NC-12・13：グループの区域の一覧（ほかの人の記録）
  await pg.evaluate(() => { closeSheet(); });
  await pg.evaluate(tid => openFixList({ tid }), ids.other); await pg.waitForTimeout(300);
  const has = await pg.evaluate(() => !!document.querySelector('#sheet [data-fxmap="ncx"]'));
  ok(has, `${tag} NC-12 区域の一覧にも「地図で見る」`, has);
  if (has) {
    await click('#sheet [data-fxmap="ncx"]'); await pg.waitForTimeout(1600);
    s = await st();
    const fixBtn = await pg.evaluate(() => !!document.getElementById('fxbFix'));
    ok(s.view === 'map' && s.bar && !!s.mk && !fixBtn && /区域係が直します/.test(s.barText), `${tag} NC-13 直せない記録は［直す］なし`, { s, fixBtn });
    await click('#fxbList');
    s = await st();
    ok(s.view === 'cards' && s.sheet && /区域/.test(s.sheetText), `${tag} NC-12 区域の一覧にもどる`, s.sheetText.slice(0, 40));
  }
  ok(!errs.length, `${tag} NC-14 画面のエラーなし`, errs);
  await ctx.close();
}
await run({ width: 390, height: 780 }, 'スマホ', true);
await run({ width: 1280, height: 860 }, 'PC', false);
await b.close();
console.log(`\n${all - ng}/${all} OK`);
process.exit(ng ? 1 : 0);
