// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/rusu-chizu-mieru-test.mjs [ポート]
// 2026.13.242：留守宅カードの地図で、これから訪ねる家を見やすくする（2026-12-23 R A さん・案B）
//   RC-1 受け取る前の「地図」は、受け取ったあとと同じ描き方（オレンジの点を重ねない・区域は線だけ）
//   RC-2 これから訪ねる家は白い地に黄色の点線の「留」（.pin.rq）。集合住宅は「集」のまま、数字はカードのまだの部屋の数
//   RC-3 帯の軒数＝地図の「留」の数（建物ごと）。最近訪ねた家などで薄くした家があるときだけ「ほか○軒は…薄くしています」
//   RC-4 受け取ったあとも同じ数。訪ねた家は薄く＋緑のチェック（また留守＝留・会えた＝会）で、「留」が減る
//   RC-5 区域カードの地図（留守宅カードではない）には .pin.rq を出さない。地図で見るのをやめると、ふつうの印にもどる
//   RC-6 地図を縮めても（家の点が小さくなるときも）「留」は大きいまま
// 試作モード（サーバーなし）
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const cfg = lang => `window.KUIKI_CONFIG={apiUrl:'',lang:'${lang}',homeView:[26.18,127.68],homeZoom:16,ageData:true};`;
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0;
const ok = (c, name, got) => { if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function page(w, simple, lang = 'ja') {
  const ctx = await b.newContext({ viewport: { width: w, height: w > 800 ? 1000 : 844 } });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: cfg(lang) }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof takeAwayCard === 'function' && typeof Store !== 'undefined' && Store.data);
  const info = await pg.evaluate(({ simple }) => {
    const s = document.getElementById('splash'); if (s) s.remove();
    UI.mode = simple ? 'simple' : 'detail'; UI.hello = 'off'; applyUi();
    const hl = document.getElementById('hello'); if (hl) hl.remove();
    const DAY = 864e5, now = Date.now(), iso = x => new Date(x).toISOString();
    const single = h => h.type !== 'apt' && !(h.units && h.units.length);
    const t = D().territories.find(x => !x.dummy && !isSpecial(x) && okPoly(x.polygon) && housesOf(x.id).filter(single).length >= 8 && housesOf(x.id).some(h => h.type === 'apt' && h.units.length >= 3));
    const hs = housesOf(t.id).filter(single).slice(0, 8), apt = housesOf(t.id).find(h => h.type === 'apt' && h.units.length >= 3);
    Object.assign(t, { holder: null, lentAt: null, group: null, returnedAt: iso(now - 2 * DAY), awayPoolAt: iso(now - 2 * DAY), lastLentAt: iso(now - 25 * DAY), lastFirstAt: iso(now - 2 * DAY), completedAt: iso(now - 300 * DAY), lend: 'open' });
    delete t.lastRoundFrom; delete t.focus; delete t.extStop;
    D().awayCards = [];
    const hids = new Set(housesOf(t.id).map(h => h.id));
    D().visits = D().visits.filter(v => !hids.has(v.houseId));
    Object.keys(D().dnc).forEach(k => { if (hids.has(k.split('|')[0])) delete D().dnc[k]; });
    const hr = new Date().getHours() < 14 ? 18 : 9; // 今とちがう時間帯（「同じ時間に留守だった家」にしない）
    const wd = (daysAgo, hour) => { const d = new Date(now - daysAgo * DAY); while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1); d.setHours(hour, 0, 0, 0); return d; };
    let n = 0; const v = (h, u, d, result) => D().visits.push({ id: 'vr' + (n++), houseId: h.id, unit: u, result, at: iso(d.getTime()), by: D().users[0].id });
    // h0〜h5：留守（カードの家・これから訪ねる）。h6：きのう留守（最短の間隔3日で薄く）。h7：会えた（カードに入らない）
    for (let i = 0; i < 6; i++) v(hs[i], '', wd(20, hr), 'away');
    v(hs[6], '', wd(20, hr), 'away'); v(hs[6], '', new Date(now - DAY), 'away');
    v(hs[7], '', wd(20, hr), 'met');
    const us3 = targets(apt).slice(0, 3);
    v(apt, us3[0], wd(19, hr), 'away'); v(apt, us3[1], wd(19, hr), 'away'); v(apt, us3[2], wd(19, hr), 'met');
    targets(apt).slice(3).forEach(u => v(apt, u, wd(19, hr), 'met')); // ほかの部屋は会えた（カードに入れない）
    D().settings.awayCap = 3; D().settings.awayMax = 3; D().settings.awayRecentDays = 3; D().settings.awayNoRepeat = 1;
    if (typeof buildIndex === 'function') buildIndex();
    Store.save(); renderAll();
    return { tid: t.id, no: t.no, a: D().users.filter(u => u.active !== false)[0].id, hs: hs.map(h => h.id), apt: apt.id, aptUnits: us3 };
  }, { simple: !!simple });
  await pg.evaluate(uid => { D().currentUser = uid; Store.save(); renderAll(); }, info.a);
  return { pg, ctx, errs, info };
}
const mapState = pg => pg.evaluate(() => {
  const pins = [...document.querySelectorAll('#map .leaflet-marker-pane .pin')];
  const rq = pins.filter(p => p.classList.contains('rq'));
  return { rq: rq.length, rqTxt: rq.map(p => p.firstChild ? p.firstChild.textContent : ''), pk: document.querySelectorAll('#map .pk-pt').length,
    aptBadge: (() => { const a = rq.find(p => p.classList.contains('apt')); const i = a && a.querySelector('i'); return i ? i.textContent : null; })(),
    peekCard: typeof peekCard !== 'undefined' && !!peekCard,
    fills: [...document.querySelectorAll('#map path.leaflet-interactive, #map path')].filter(p => p.getAttribute('stroke') === '#E8590C').map(p => p.getAttribute('fill')) };
});
const peekBar = pg => pg.evaluate(() => { const b = document.querySelector('#peekBar'); return b && !b.hidden ? b.textContent.replace(/\s+/g, ' ').trim() : ''; });

for (const [w, simple] of [[390, false], [1280, false], [390, true]]) {
  const tag = `${w}px・${simple ? 'かんたん' : 'くわしい'}`;
  const { pg, ctx, errs, info } = await page(w, simple);
  const { tid } = info;
  // 一覧の「地図」から入る
  const opened = await pg.evaluate(tid => {
    openAwayPick(false); const m = document.querySelector('#sheet #apMore'); if (m) m.click();
    const btn = [...document.querySelectorAll('#sheet [data-awaytake2]')].find(x => x.dataset.awaytake2 === tid);
    const art = btn && btn.closest('article'), pk = art && art.querySelector('[data-apeek]');
    if (!pk) return false; pk.click(); return true;
  }, tid);
  ok(opened, `${tag}：一覧の「地図」を押せる`, opened);
  await sleep(500);
  const shot = async name => { if (process.env.SHOT && !simple && w === 390) await pg.screenshot({ path: `${process.env.SHOT}/${name}.png` }); }; // SHOT=フォルダ で、画面の写真を残す
  await shot('1-uketoru-mae');
  let st = await mapState(pg), bar = await peekBar(pg);
  ok(st.pk === 0, `${tag}：RC-1 オレンジの点を重ねない`, st);
  ok(st.fills.length >= 1 && st.fills.every(f => f === 'none'), `${tag}：RC-1 区域は線だけ（塗りなし）`, st.fills);
  ok(st.rq === 7 && st.rqTxt.filter(x => x === '留').length === 6, `${tag}：RC-2 「留」は6軒＋集合住宅1棟＝7（会えた家・最近訪ねた家は入れない）`, st);
  ok(st.aptBadge === '2', `${tag}：RC-2 集合住宅の数字はカードのまだの部屋（2）`, st.aptBadge);
  ok(/の家を訪ねてください（7軒）/.test(bar), `${tag}：RC-3 帯の軒数は地図の「留」の数（7軒）`, bar);
  ok(/ほか1軒は、最近や同じ時間に訪ねたので、薄くしています/.test(bar), `${tag}：RC-3 薄くした家があるときは「ほか1軒は…」`, bar);
  // 地図を縮める
  await pg.evaluate(() => { map.setZoom(Math.max(13, map.getZoom() - 3), { animate: false }); });
  await sleep(400);
  const st2 = await mapState(pg);
  ok(st2.rq === 7, `${tag}：RC-6 地図を縮めても「留」は大きいまま（7）`, st2);
  // 一覧にもどる → ふつうの印
  await pg.evaluate(() => document.querySelector('#peekBar [data-pk="back"]').click());
  await sleep(300);
  await pg.evaluate(() => { closeSheet(); showView('map'); });
  await sleep(300);
  st = await mapState(pg);
  ok(!st.peekCard && st.rq === 0, `${tag}：RC-5 一覧にもどると、ふつうの印にもどる`, st);
  // 受け取る
  await pg.evaluate(tid => { takeAwayCardNow(tid, slotOf(new Date()), false); try { closeSheet(); } catch (e) { /* */ } }, tid);
  await sleep(600);
  st = await mapState(pg);
  ok(st.rq === 7 && st.aptBadge === '2', `${tag}：RC-4 受け取ったあとも「留」は7（集合住宅2部屋）`, st);
  await shot('2-uketotta-ato');
  const cb = await pg.evaluate(() => { barHidden = false; renderHouses(); const b = document.querySelector('#cardBar'); return b && !b.hidden ? b.textContent.replace(/\s+/g, ' ') : ''; });
  ok(simple || /これから訪ねる家 7軒/.test(cb), `${tag}：RC-4 「?」の案内も「これから訪ねる家 7軒」`, cb);
  { // RC-13（2026.13.246）：留守宅カードの地図から集合住宅を開く → はじめは部屋がえらばれていない。これから訪ねる部屋を押すと、その部屋の会えた・留守が出る
    const o = await pg.evaluate(async apt => { const wait = ms => new Promise(r => setTimeout(r, ms)); openAptSeq(apt); await wait(300);
    const S = document.getElementById('sheet'), o = { noCur: !S.querySelector('.uchip.cur'), noRes: !S.querySelector('[data-res]') };
    const c = S.querySelector('.uchip.rqc'); o.unit = houseById(apt).units[Number(c.dataset.jump)]; c.click(); await wait(300);
    o.room = (S.querySelector('.seqroom b') || {}).textContent || ''; o.res = !!S.querySelector('[data-res="met"]') && !!S.querySelector('[data-res="away"]'); o.cur = !!S.querySelector('.uchip.rqc.cur');
    closeSheet(); return o; }, info.apt);
    ok(o.noCur && o.noRes && o.room === o.unit && o.res && o.cur, `${tag}：RC-13 留守宅カードの地図：部屋はえらばれていない → 押した部屋の会えた・留守が出る`, o);
  }
  // 2軒訪ねる（h0 また留守・h1 会えた）と集合住宅の1部屋（会えた）
  await pg.evaluate(({ hs, apt, aptUnits }) => {
    const at = new Date().toISOString();
    D().visits.push({ id: 'vn1', houseId: hs[0], unit: '', result: 'away', at, by: me().id }, { id: 'vn2', houseId: hs[1], unit: '', result: 'met', at, by: me().id }, { id: 'vn3', houseId: apt, unit: aptUnits[0], result: 'met', at, by: me().id });
    if (typeof buildIndex === 'function') buildIndex();
    Store.save(); renderAll(); renderHouses();
  }, info);
  await sleep(400);
  st = await mapState(pg);
  const vis = await pg.evaluate(hs => {
    const all = [...document.querySelectorAll('#map .leaflet-marker-pane .pin.done')];
    return all.map(p => ({ t: p.firstChild ? p.firstChild.textContent : '', u: !!p.querySelector('u') }));
  }, info.hs);
  await pg.evaluate(() => { const t = terrById(activeCards()[0].terrId); fitTerr(t.id); }); await sleep(400); await shot('3-tazuneta-ato');
  ok(st.rq === 5 && st.aptBadge === '1', `${tag}：RC-4 2軒と1部屋を訪ねると「留」が減る（5＝4軒＋集合住宅・のこり1部屋）`, st);
  ok(vis.some(x => x.t === '留' && x.u) && vis.some(x => x.t === '会' && x.u), `${tag}：RC-4 訪ねた家は薄く＋緑のチェック（また留守＝留・会えた＝会）`, vis);
  // 表示を戻す（留守宅カードの地図をやめる）→ .pin.rq は出ない
  await pg.evaluate(() => { focusCard = null; roundTerr = null; setMapLock(null); renderHouses(); });
  await sleep(200);
  st = await mapState(pg);
  ok(st.rq === 0, `${tag}：RC-5 留守宅カードの地図でなければ「留」の点線は出ない`, st);
  ok(!errs.length, `${tag}：画面のエラーなし`, errs);
  await ctx.close();
}
// RC-7（監査 C1・H1・H2）：ほかの区域をえらんだまま・区域が「受け取れない」設定・係ではない人でも、受け取る前の地図に「留」が濃く出る
{
  const { pg, ctx, errs, info } = await page(390, false);
  const r = await pg.evaluate(async tid => {
    const t = terrById(tid); t.lend = 'stop';
    const other = D().territories.find(x => x.id !== tid && !x.dummy && okPoly(x.polygon));
    const u = D().users.find(x => x.role !== 'admin' && x.active !== false); D().currentUser = u.id; D().settings.lockOthers = 1;
    Store.save(); renderAll(); showView('map'); curTerr = other.id; renderHouses();
    window.nozoku.peek(tid, { keys: awayKeysOf(tid).length ? awayKeysOf(tid) : D().awayCards.length ? [] : [], title: '留守宅カード', back: () => {} });
    await new Promise(r => setTimeout(r, 700));
    const rq = [...document.querySelectorAll('#map .leaflet-marker-pane .pin.rq')];
    const op = rq.map(p => Number(p.closest('.leaflet-marker-icon').style.opacity || 1));
    const bar = document.querySelector('#peekBar').textContent;
    return { admin: isAdmin(), lock: lockOn(), rq: rq.length, minOp: Math.min(...op), locked: document.querySelectorAll('#map .pin.rq.locked').length, bar: (bar.match(/（(\d+)軒）/) || [])[1] };
  }, info.tid);
  ok(!r.admin && r.lock, 'RC-7 前提：係ではない人・区域を選べる範囲の決まりあり', r);
  ok(r.rq === 7 && String(r.rq) === r.bar, 'RC-7 ほかの区域をえらんでいても、受け取れない区域でも「留」は7・帯と同じ', r);
  ok(r.minOp === 1 && r.locked === 0, 'RC-7 「留」は薄めない（不透明）・鍵の印にしない', r);
  ok(!errs.length, 'RC-7 画面のエラーなし', errs);
  await ctx.close();
}
// RC-8（監査 M1）：二世帯住宅も、これから訪ねる部屋があれば同じ「留」で出て、帯の軒数とそろう
{
  const { pg, ctx, errs, info } = await page(390, false);
  const r = await pg.evaluate(async ({ tid, apt, aptUnits }) => {
    const h = houseById(apt); h.units = aptUnits.slice(0, 2); h.mu = 'ud'; // 上下の二世帯（1部屋目は留守・2部屋目も留守）
    if (typeof buildIndex === 'function') buildIndex();
    Store.save(); renderAll(); showView('map');
    window.nozoku.peek(tid, { keys: awayKeysOf(tid), title: '留守宅カード', back: () => {} });
    await new Promise(r => setTimeout(r, 700));
    const rq = [...document.querySelectorAll('#map .leaflet-marker-pane .pin.rq')];
    const bar = document.querySelector('#peekBar').textContent;
    return { rq: rq.length, duplex: rq.filter(p => /二世帯/.test(p.title || '')).length, bar: (bar.match(/（(\d+)軒）/) || [])[1] };
  }, info);
  ok(r.duplex === 1 && String(r.rq) === r.bar, 'RC-8 二世帯住宅も「留」で出て、帯の軒数と同じ', r);
  ok(!errs.length, 'RC-8 画面のエラーなし', errs);
  await ctx.close();
}
// RC-9（再監査）：おすすめの地図（KF）を開いたままタブを移って、留守宅カードを地図で見ても「留」が出る
// RC-10（再監査）：持っているカードがあるとき、見ている間にほかの区域を押しても、カードの表示は外れない
{
  const { pg, ctx, errs, info } = await page(390, false);
  const r = await pg.evaluate(async tid => {
    const other = D().territories.find(x => x.id !== tid && !x.dummy && okPoly(x.polygon) && housesOf(x.id).length);
    KGReco.openKF({ keys: housesOf(other.id).slice(0, 2).map(h => K(h.id, '')) });
    await new Promise(r => setTimeout(r, 300));
    showView('cards'); await new Promise(r => setTimeout(r, 200));
    window.nozoku.peek(tid, { keys: awayKeysOf(tid), title: '留守宅カード', back: () => {} });
    await new Promise(r => setTimeout(r, 700));
    const rq9 = document.querySelectorAll('#map .leaflet-marker-pane .pin.rq').length, sel9 = selTerrId();
    window.nozoku.end(); showView('cards');
    // RC-10：カードを受け取って持つ → 同じカードの家を見る → ほかの区域を押す → 見るのをやめる
    takeAwayCardNow(tid, slotOf(new Date()), false); try { closeSheet(); } catch (e) { /* */ }
    await new Promise(r => setTimeout(r, 500));
    const fc = focusCard, c = activeCards().find(x => x.id === fc);
    window.nozoku.peek(tid, { keys: c.keys, title: '留守宅カード', back: () => {} });
    await new Promise(r => setTimeout(r, 600));
    onTerrTap(other, { latlng: L.latLng(other.polygon[0][0], other.polygon[0][1]) });
    document.querySelector('#peekBar [data-pk="back"]').click();
    await new Promise(r => setTimeout(r, 300));
    showView('map'); renderHouses(); await new Promise(r => setTimeout(r, 300));
    return { rq9, sel9: sel9 === tid, fcKept: focusCard === fc, sel10: selTerrId() === tid, rq10: document.querySelectorAll('#map .leaflet-marker-pane .pin.rq').length };
  }, info.tid);
  ok(r.rq9 === 7 && r.sel9, 'RC-9 おすすめの地図を開いたままでも、見ている区域の「留」が7', r);
  ok(r.fcKept && r.sel10 && r.rq10 === 7, 'RC-10 見ている間にほかの区域を押しても、持っているカードの表示はそのまま（「留」7）', r);
  ok(!errs.length, 'RC-9・10 画面のエラーなし', errs);
  await ctx.close();
}
// RC-11（2026.13.243）：印はふつうの家と同じくらいの大きさ（36px・集合住宅40px）。おすすめの地図も同じ印で、最後が留守の家は「留」、まだ訪ねていない家は字なし
{
  const { pg, ctx, errs, info } = await page(390, false);
  const r = await pg.evaluate(async ({ tid, hs }) => {
    window.nozoku.peek(tid, { keys: awayKeysOf(tid), title: '留守宅カード', back: () => {} });
    await new Promise(r => setTimeout(r, 700));
    const sz = [...document.querySelectorAll('#map .leaflet-marker-pane .pin.rq')].map(p => [p.classList.contains('apt'), Math.round(p.getBoundingClientRect().width / (Number(getComputedStyle(document.documentElement).getPropertyValue('--pin')) || 1))]);
    window.nozoku.end();
    const fresh = housesOf(tid).find(h => h.type !== 'apt' && !(h.units && h.units.length) && !sum(K(h.id, '')).n);
    KGReco.openKF({ keys: [K(hs[2], ''), K(fresh.id, '')] });
    await new Promise(r => setTimeout(r, 700));
    const kf = [...document.querySelectorAll('#map .leaflet-marker-pane .pin.rq')].map(p => (p.firstChild && p.firstChild.nodeType === 3 ? p.firstChild.textContent : ''));
    document.querySelector('#legendBtn').click(); await new Promise(r => setTimeout(r, 300)); // 下の案内は「?」で出す
    const bar = (document.querySelector('#cardBar') || {}).textContent || '';
    return { sz, kf: kf.sort(), bar };
  }, info);
  ok(r.sz.length === 7 && r.sz.every(([apt, w]) => apt ? w <= 42 : w <= 38), 'RC-11 印はふつうの家より大きくない', r.sz);
  ok(JSON.stringify(r.kf) === JSON.stringify(['', '留']), 'RC-11 おすすめの地図も同じ印：最後が留守の家は「留」、まだ訪ねていない家は字なし', r.kf);
  ok(/留守だった家 1/.test(r.bar) && /まだの家 1/.test(r.bar), 'RC-11 おすすめの帯も地図と同じ2つの印（留守だった家・まだの家）', r.bar);
  ok(!errs.length, 'RC-11 画面のエラーなし', errs);
  await ctx.close();
}
// RC-12（2026.13.244）：印はもう少し小さく（30px・集合住宅34px）。おすすめの地図から開いた集合住宅の部屋は、地図と同じ見え方（これから訪ねる部屋＝点線・ほか＝うすい灰色）。ふつうに開いたときは今までどおり
{
  const { pg, ctx, errs, info } = await page(390, false);
  const r = await pg.evaluate(async ({ tid, apt, aptUnits }) => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    openAptSeq(apt); await wait(300);
    const before = { rq: document.querySelectorAll('.uchip.rqc').length, off: document.querySelectorAll('.uchip.st-off').length };
    closeSheet(); await wait(200);
    KGReco.openKF({ keys: [K(apt, aptUnits[0]), K(apt, aptUnits[1])] }); await wait(700);
    const pins = [...document.querySelectorAll('#map .leaflet-marker-pane .pin.rq')].map(p => [p.classList.contains('apt'), Math.round(p.getBoundingClientRect().width)]);
    openAptSeq(apt); await wait(300);
    const n = houseById(apt).units.length;
    const rq = [...document.querySelectorAll('.uchip.rqc')].map(b => (b.querySelector('.ust') || {}).textContent || '');
    const off = document.querySelectorAll('.uchip.st-off').length;
    const head = (document.querySelector('#sheet') || document.body).textContent;
    const curRq = !document.querySelector('.uchip.cur') && !document.querySelector('#sheet [data-res]') && !!document.querySelector('#sheet .pickroom'); // はじめは、どの部屋もえらばれていない（部屋番号を押してから記録・2026.13.246）
    return { before, pins, rq, off, n, curRq, head: /これから訪ねる部屋 あと 2 室/.test(head) };
  }, info);
  ok(r.pins.length >= 1 && r.pins.every(([apt, w]) => apt ? w <= 36 : w <= 32), 'RC-12 印はもう少し小さく（30px・集合住宅34px）', r.pins);
  ok(r.before.rq === 0 && r.before.off === 0, 'RC-12 ふつうに開いた集合住宅の部屋は今までどおり', r.before);
  ok(JSON.stringify(r.rq) === JSON.stringify(['留', '留']) && r.off === r.n - 2, 'RC-12 おすすめの地図から開くと、訪ねる2部屋は点線の「留」、ほかはうすい灰色', r);
  ok(r.head, 'RC-12 見出しは「これから訪ねる部屋 あと 2 室」');
  ok(r.curRq, 'RC-12 はじめは、どの部屋もえらばれていない（部屋番号を押してください）');
  { // RC-13：おすすめの地図でも同じ。押した部屋で「留守」を押すと、その部屋に記録される
    const o = await pg.evaluate(async apt => { const wait = ms => new Promise(r => setTimeout(r, ms)); openAptSeq(apt); await wait(300);
    const S = document.getElementById('sheet'), o = { noCur: !S.querySelector('.uchip.cur'), noRes: !S.querySelector('[data-res]') };
    const c = S.querySelector('.uchip.rqc'); o.unit = houseById(apt).units[Number(c.dataset.jump)]; c.click(); await wait(300);
    o.room = (S.querySelector('.seqroom b') || {}).textContent || ''; o.res = !!S.querySelector('[data-res="met"]') && !!S.querySelector('[data-res="away"]'); o.cur = !!S.querySelector('.uchip.rqc.cur');
    closeSheet(); return o; }, info.apt);
    const rec = await pg.evaluate(async ({ apt, unit }) => { const wait = ms => new Promise(r => setTimeout(r, ms)); const n0 = D().visits.length; openAptSeq(apt, unit); await wait(300);
      const b = document.querySelector('#sheet [data-res="away"]'); b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); await wait(300);
      const y = document.querySelector('#askBox [data-askyes]'); if (y && !document.getElementById('askBox').hidden) { y.click(); await wait(300); }
      const v = D().visits.filter(x => x.houseId === apt && Date.now() - Date.parse(x.at) < 5000); return { n: D().visits.length - n0, units: v.map(x => x.unit + ':' + x.result).join() }; }, { apt: info.apt, unit: o.unit });
    ok(o.noCur && o.noRes && o.room === o.unit && o.res && o.cur && rec.n === 1 && rec.units === o.unit + ':away', 'RC-13 おすすめの地図：部屋はえらばれていない → 押した部屋に記録される', { o, rec });
  }
  ok(!errs.length, 'RC-12 画面のエラーなし', errs);
  await ctx.close();
}
// スペイン語
{
  const { pg, ctx, errs, info } = await page(390, false, 'es');
  await pg.evaluate(tid => { window.nozoku.peek(tid, { keys: awayKeysOf(tid), title: '留守宅カード', back: () => {} }); }, info.tid);
  await sleep(700);
  const bar = await peekBar(pg);
  ok(/Visite las casas con esta marca \(7\)/.test(bar), 'スペイン語：帯の文が訳される', bar);
  ok(/Otras 1 casas aparecen atenuadas/.test(bar), 'スペイン語：「ほか○軒」が訳される', bar);
  const cl = await pg.evaluate(() => { const h = changelogHtml(); const d = document.createElement('div'); d.innerHTML = h; document.body.appendChild(d); return new Promise(r => setTimeout(() => { const t = d.textContent; d.remove(); r(t); }, 300)); });
  ok(/más fácil de leer/.test(cl), 'スペイン語：変更の一覧の訳がある', cl.slice(0, 200));
  ok(!errs.length, 'スペイン語：画面のエラーなし', errs);
  await ctx.close();
}
await b.close();
console.log(ng ? `NG ${ng}件` : 'すべて OK');
process.exit(ng ? 1 : 0);
