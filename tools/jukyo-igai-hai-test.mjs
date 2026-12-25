// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/jukyo-igai-hai-test.mjs [ポート]
// 2026-12-25（R A さん）：訪ねなくてよい住居以外をうすい灰色にし、「?」にこの地図に出ている印を出す
//  JH-1  係の設定「住居以外を割合に入れない」（bizOut=1）：まだの店の印はうすい灰色（.pin.out）。住居・外国語の家は灰色にしない
//  JH-2  「あと○軒」（roundInfo の c.todo）・次に回る候補（items）に店を入れない。訪ねた店は今までどおり色＋緑のチェック
//  JH-3  bizOut=0 なら今までどおり（灰色にしない・あと○軒に入れる）
//  JH-4  留守宅カード・おすすめ（unmetIndex・leftOf）に店を入れない。bizOut=0 なら入れる
//  JH-5  集合住宅：店の部屋はボタンがうすい灰色（st-off）・まだの部屋の数に入れない・全部店の建物はうすい灰色
//  JH-6  縮めたときの小さな点も灰色（dotStyle）
//  JH-7  「?」の「この地図に出ている印」：灰色・仮の家・建物の種類の行が出る（かんたん・くわしいとも）。くわしいの「すべての印の見かた」はたたんだまま
//  JH-8  特別区域で回る店は「特」のまま（灰色にしない）
//  JH-9  スマホ・PC の幅で、画面のエラーがない
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};";
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0, all = 0;
const ok = (c, name, got) => { all++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function run(vp, simple) {
  const tag = `${vp.width}px・${simple ? 'かんたん' : 'くわしい'}`;
  const ctx = await b.newContext({ viewport: vp, timezoneId: 'Asia/Tokyo', locale: 'ja-JP' });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof roundInfo === 'function');
  await pg.waitForTimeout(800);
  const info = await pg.evaluate(simple => {
    document.querySelectorAll('.splash,#splash,#hello').forEach(e => e.remove());
    UI.mode = simple ? 'simple' : 'detail'; UI.hello = 'off'; applyUi();
    const my = me().id, DAY = 864e5, now = Date.now(), iso = d => new Date(now - d * DAY).toISOString();
    const single = h => h.type !== 'apt' && !(h.units && h.units.length);
    const t = D().territories.find(x => !x.dummy && !isSpecial(x) && okPoly(x.polygon) && housesOf(x.id).filter(single).length >= 6 && housesOf(x.id).some(h => h.type === 'apt' && h.units.length >= 3));
    // 特別区域は使わない（この試験の家を特別区域で回らないように）
    D().territories.forEach(x => { if (isSpecial(x)) { x.special = null; } });
    const hs = housesOf(t.id).filter(single).slice(0, 6), apt = housesOf(t.id).find(h => h.type === 'apt' && h.units.length >= 3);
    const hids = new Set(housesOf(t.id).map(h => h.id));
    D().visits = D().visits.filter(v => !hids.has(v.houseId));
    Object.keys(D().dnc).forEach(k => { if (hids.has(k.split('|')[0])) delete D().dnc[k]; });
    housesOf(t.id).forEach(h => { delete h.kind; delete h.uk; delete h.prov; delete h.ban; Object.keys(D().langs || {}).forEach(k => { if (k.split('|')[0] === h.id) delete D().langs[k]; }); });
    // hs0：店（まだ）・hs1：店（訪ねて会えた）・hs2：外国語の家（住居）・hs3：仮の家の介護施設・hs4,hs5：ふつうの家
    hs[0].kind = 'shop'; hs[1].kind = 'shop'; hs[3].kind = 'care'; hs[3].prov = true;
    D().langs = D().langs || {}; D().langs[K(hs[2].id, '')] = { l: 'en' };
    const us = apt.units; apt.uk = { [us[0]]: 'office' }; // 1部屋だけ会社
    Object.assign(t, { holder: my, lentAt: iso(10), helpers: [], group: null, lend: 'open' }); delete t.roundFrom;
    D().visits.push({ id: 'jh1', houseId: hs[1].id, unit: '', result: 'met', at: iso(2), by: my });
    D().settings.bizOut = 1; D().settings.skipDays = 30;
    D().awayCards = [];
    buildIndex(); Store.save(); renderAll();
    return { tid: t.id, hs: hs.map(h => h.id), apt: apt.id, us };
  }, !!simple);
  await pg.evaluate(tid => { showView('map'); selectTerr(tid); }, info.tid);
  await sleep(500);
  const r1 = await pg.evaluate(({ tid, hs, apt }) => {
    const r = roundInfo(tid), cls = id => { const d = document.createElement('div'); d.innerHTML = houseIcon(houseById(id), focusFn(), false).options.html; return d.firstChild.className; };
    return { todo: r.c.todo, out: r.c.out, itemsShop: r.items.some(x => x.h.id === hs[0]), st0: r.map.get(K(hs[0], '')), cls: hs.map(cls), apt: cls(apt),
      aptLeft: aptTodo(houseById(apt), periodStart(houseById(apt))), aptAll: targets(houseById(apt)).length,
      dot0: dotStyle(houseById(hs[0]), focusFn(), false).s.fillColor, dot4: dotStyle(houseById(hs[4]), focusFn(), false).s.fillColor };
  }, info);
  ok(/\bout\b/.test(r1.cls[0]) && /\bbiz\b/.test(r1.cls[0]), `${tag} JH-1 まだの店はうすい灰色（形の biz も残す）`, r1.cls[0]);
  ok(!/\bout\b/.test(r1.cls[2]) && !/\bout\b/.test(r1.cls[4]), `${tag} JH-1 外国語の家・ふつうの家は灰色にしない`, [r1.cls[2], r1.cls[4]]);
  ok(/\bout\b/.test(r1.cls[3]) && /\bprov\b/.test(r1.cls[3]), `${tag} JH-1 仮の家の介護施設も灰色＋点線`, r1.cls[3]);
  ok(/\bdone\b/.test(r1.cls[1]) && !/\bout\b/.test(r1.cls[1]), `${tag} JH-2 訪ねた店は色＋緑のチェック（灰色にしない）`, r1.cls[1]);
  ok(r1.st0 === 'out' && !r1.itemsShop, `${tag} JH-2 店は次に回る候補に入れない`, r1);
  ok(r1.aptLeft === r1.aptAll - 1, `${tag} JH-5 集合住宅のまだの部屋の数に会社の部屋を入れない`, r1);
  ok(!/\bout\b/.test(r1.apt), `${tag} JH-5 住居の部屋がある建物は灰色にしない`, r1.apt);
  ok(r1.dot0 === '#E6E9EB' && r1.dot4 === '#fff', `${tag} JH-6 小さな点も灰色`, r1);
  // あと○軒：bizOut=0 との差
  const r0 = await pg.evaluate(({ tid, hs }) => {
    D().settings.bizOut = 0; const r = roundInfo(tid);
    const d = document.createElement('div'); d.innerHTML = houseIcon(houseById(hs[0]), focusFn(), false).options.html;
    const res = { todo: r.c.todo, cls: d.firstChild.className, itemsShop: r.items.some(x => x.h.id === hs[0]) };
    D().settings.bizOut = 1; return res;
  }, info);
  ok(r0.todo === r1.todo + 3 && !/\bout\b/.test(r0.cls) && r0.itemsShop, `${tag} JH-3 bizOut=0 なら今までどおり（あと○軒に店・介護施設・会社の部屋も入る）`, { r0, r1 });
  // 留守宅カード・おすすめ：店・ふつうの家に留守の記録をつけ、返したあとの区域にする
  const r4 = await pg.evaluate(({ tid, hs }) => {
    const t = terrById(tid), DAY = 864e5, now = Date.now(), iso = d => new Date(now - d * DAY).toISOString(), my = me().id;
    D().visits.push({ id: 'jh2', houseId: hs[0], unit: '', result: 'away', at: iso(5), by: my });
    D().visits.push({ id: 'jh3', houseId: hs[4], unit: '', result: 'away', at: iso(5), by: my });
    buildIndex();
    const um = k => (unmetIndex(tid).get(tid) || []).some(x => x.k === k);
    const res = { shop: um(K(hs[0], '')), home: um(K(hs[4], '')) };
    D().settings.bizOut = 0; res.shop0 = um(K(hs[0], '')); D().settings.bizOut = 1;
    // 回り残し（leftOf）：留守宅カードにして返した区域
    Object.assign(t, { holder: null, returnedAt: iso(1), awayPoolAt: iso(1), lastLentAt: iso(10) });
    const lf = leftOf(t).map(x => x.k);
    res.leftShop = lf.includes(K(hs[3], '')); res.leftHome = lf.includes(K(hs[5], ''));
    D().visits = D().visits.filter(v => v.id !== 'jh2' && v.id !== 'jh3');
    Object.assign(t, { holder: my, returnedAt: null, awayPoolAt: null }); buildIndex();
    return res;
  }, info);
  ok(!r4.shop && r4.home && r4.shop0, `${tag} JH-4 留守宅カード・おすすめのまだ会えていない家に店を入れない（bizOut=0 なら入れる）`, r4);
  ok(!r4.leftShop && r4.leftHome, `${tag} JH-4 おすすめの回り残しに住居以外を入れない`, r4);
  // 集合住宅の部屋のボタン
  await pg.evaluate(({ apt, us }) => { openAptSeq(apt, us[1]); }, info);
  await sleep(300);
  const chip = await pg.evaluate(u => { const c = [...document.querySelectorAll('#sheet .uchip')]; return c.map(x => x.className + '|' + x.getAttribute('aria-label')); }, info.us[0]);
  ok(/st-off/.test(chip[0]) && /訪ねなくてよい/.test(chip[0]) && !/st-off/.test(chip[1]), `${tag} JH-5 会社の部屋のボタンはうすい灰色`, chip.slice(0, 2));
  await pg.evaluate(() => closeSheet());
  // 全部会社の建物
  const allOut = await pg.evaluate(({ apt, us }) => {
    const h = houseById(apt), m = {}; h.units.forEach(u => { m[u] = 'office'; }); h.uk = m; buildIndex();
    const d = document.createElement('div'); d.innerHTML = houseIcon(h, focusFn(), false).options.html; const c = d.firstChild.className;
    h.uk = { [us[0]]: 'office' }; buildIndex(); return c;
  }, info);
  ok(/\bout\b/.test(allOut), `${tag} JH-5 全部が会社の部屋の建物はうすい灰色`, allOut);
  // 「?」
  // まだ家の印が出ていない大きさ：よく出る印だけ（空にしない）
  const lg0 = await pg.evaluate(() => { map.setZoom(12, { animate: false }); renderAll(); toggleLegend(true); const t = document.getElementById('legendNow').textContent; toggleLegend(false); return t; });
  ok(/地図を拡大すると、家の印が出ます/.test(lg0) && /まだ訪ねていない家/.test(lg0), `${tag} JH-7 家の印が出ていないときも、よく出る印を出す`, lg0);
  await pg.evaluate(ids => { const hs = ids.map(houseById); map.fitBounds(L.latLngBounds(hs.map(h => [h.lat, h.lng])).pad(0.3), { animate: false, maxZoom: 19 }); if (map.getZoom() < 18) map.setZoom(18, { animate: false }); renderAll(); toggleLegend(true); }, [info.hs[0], info.hs[2], info.hs[3], info.apt]);
  await sleep(200);
  const lg = await pg.evaluate(() => { const n = document.getElementById('legendNow'), k = document.getElementById('legendKeys');
    return { shown: !!n && !n.hidden && n.offsetParent !== null, txt: n ? n.textContent : '', keysOpen: k.open, keysShown: k.offsetParent !== null, last: [...document.querySelectorAll('#legend > *')].map(x => x.id || x.className) }; });
  ok(lg.shown && /この地図に出ている印/.test(lg.txt) && /うすい灰色の印/.test(lg.txt) && /仮の家/.test(lg.txt) && /介護施設/.test(lg.txt) && /外国語の家/.test(lg.txt) && /集合住宅/.test(lg.txt), `${tag} JH-7 「?」にこの地図に出ている印（灰色・仮の家・種類）`, lg);
  ok(!lg.keysOpen, `${tag} JH-7 すべての印の見かたはたたんだまま（かんたんでは出さない）`, lg);
  if (simple) ok(!lg.keysShown, `${tag} JH-7 かんたんではすべての印の見かたを出さない（今までどおり）`, lg);
  await pg.evaluate(() => toggleLegend(false));
  // 監査の直し：全部会社の建物で1部屋だけ訪ねた（区域をえらんでいない）→ 印と小さな点がそろう／前からある留守宅カードの数／カードの地図の「?」
  const fx = await pg.evaluate(({ tid, hs, apt }) => {
    const h = houseById(apt), my = me().id, DAY = 864e5, now = Date.now(), iso = d => new Date(now - d * DAY).toISOString();
    const m = {}; h.units.forEach(u => { m[u] = 'office'; }); h.uk = m;
    D().visits.push({ id: 'jhA', houseId: apt, unit: h.units[0], result: 'met', at: iso(1), by: my }); buildIndex();
    const d = document.createElement('div'); d.innerHTML = houseIcon(h, null, false).options.html;
    const res = { pin: d.firstChild.className, dot: dotStyle(h, null, false).s.fillColor };
    D().visits = D().visits.filter(v => v.id !== 'jhA'); h.uk = { [h.units[0]]: 'office' }; buildIndex();
    // 前からある留守宅カード（店と、ふつうの家）
    const c = { id: 'cjh', terrId: tid, slot: 'wd-am', by: my, at: iso(1), expiresAt: iso(-5), keys: [K(hs[0], ''), K(hs[4], '')], all: 1, rl: awayRule() };
    res.prog = cardProgress(c);
    return res;
  }, info);
  ok(/\bdone\b/.test(fx.pin) && fx.dot === '#2E9E7E', `${tag} 監査4 全部会社の建物で1部屋訪ねた：印と小さな点がどちらも「訪ねた」`, fx);
  ok(fx.prog.total === 1, `${tag} 監査8 前からある留守宅カードの「訪ねた x / y」に、訪ねていない店を数えない`, fx.prog);
  // 留守宅カードの地図の「?」：カードの印（留）が出て、「まだ訪ねていない家」は出ない
  const cardLg = await pg.evaluate(({ tid, hs }) => {
    const DAY = 864e5, now = Date.now(), iso = d => new Date(now - d * DAY).toISOString(), my = me().id;
    D().visits.push({ id: 'jhB', houseId: hs[4], unit: '', result: 'away', at: iso(6), by: my }); buildIndex();
    D().awayCards.push({ id: 'cjh2', terrId: tid, slot: 'wd-am', by: my, at: iso(0.01), expiresAt: iso(-5), keys: [K(hs[4], '')], all: 1, rl: awayRule() });
    focusCard = 'cjh2'; const h = houseById(hs[4]); map.setView([h.lat, h.lng], 19, { animate: false }); renderAll(); toggleLegend(true);
    const t = [...document.querySelectorAll('#legendNow .lgrow > span')].map(x => x.textContent).join('｜'); toggleLegend(false);
    focusCard = null; D().awayCards = []; D().visits = D().visits.filter(v => v.id !== 'jhB'); buildIndex(); renderAll();
    return t;
  }, info);
  ok(/白い地に黄色の点線/.test(cardLg) && !cardLg.split('｜').includes('まだ訪ねていない家'), `${tag} 監査2 留守宅カードの地図の「?」は、描いた印（留・薄い家）だけ`, cardLg.slice(0, 200));
  // 特別区域で回る店
  const sp = await pg.evaluate(({ tid, hs }) => {
    const t2 = D().territories.find(x => x.id !== tid && !x.dummy);
    const prev = JSON.stringify(t2.special || null);
    t2.special = { kinds: ['shop'], ids: [hs[0]] }; buildIndex();
    const r = roundInfo(tid), st = r.map.get(K(hs[0], ''));
    const d = document.createElement('div'); d.innerHTML = houseIcon(houseById(hs[0]), focusFn(), false).options.html;
    const out = { st, cls: d.firstChild.className, outAt: outAt(houseById(hs[0]), '') };
    t2.special = JSON.parse(prev); buildIndex(); return out;
  }, info);
  ok(sp.st === 'sp' && !/\bout\b/.test(sp.cls) && !sp.outAt, `${tag} JH-8 特別区域で回る店は「特」のまま`, sp);
  if (vp.width === 390 && !simple) {
    await pg.evaluate(() => { toggleLegend(true); });
    await sleep(300);
    await pg.screenshot({ path: '/tmp/jh-legend.png' });
    await pg.evaluate(() => toggleLegend(false));
  }
  ok(!errs.length, `${tag} JH-9 画面のエラーがない`, errs);
  await ctx.close();
}
await run({ width: 390, height: 844 }, false);
await run({ width: 390, height: 844 }, true);
await run({ width: 1280, height: 900 }, false);
await b.close();
console.log(`${all - ng} / ${all}`);
process.exit(ng ? 1 : 0);
