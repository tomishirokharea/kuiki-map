// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/rusu-zenbu-test.mjs [ポート]
// 2026.13.190：留守宅カードを受け取ると、その区域のまだ会えていない家が全部入る（2026-10-30 の決まり K5・R A さん・2026-12-04）。
//   ・カードの家は時間帯で分けず、1枚の軒数（awayCardMax）でも切らない。1軒あたりの回数の上限（awayCap）に届いた家・会えた家は入れない
//   ・一覧は区域ごとに1行。時間帯は「えらんだ時間帯のうち、まだ訪ねていない家がいちばん多い時間帯」（行く時間の目安）
//   ・カードの見出しは「まだ会えていない家」、地図の帯に「○○に訪ねてください」を出さない。前からの時間帯ごとのカードは今までどおり
//   ・係の設定「1枚のカードに入れる家の数」は出さない
// 試作モード（サーバーなし）
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const cfg = lang => `window.KUIKI_CONFIG={apiUrl:'',lang:'${lang}',homeView:[26.18,127.68],homeZoom:16,ageData:true};`;
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0;
const ok = (c, name, got) => { if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

async function page(w, simple, lang = 'ja') {
  const ctx = await b.newContext({ viewport: { width: w, height: w > 800 ? 1180 : 844 } });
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
    const t = D().territories.find(x => !x.dummy && !isSpecial(x) && okPoly(x.polygon) && housesOf(x.id).filter(h => h.type !== 'apt' && !(h.units && h.units.length)).length >= 8);
    const hs = housesOf(t.id).filter(h => h.type !== 'apt' && !(h.units && h.units.length)).slice(0, 8);
    Object.assign(t, { holder: null, lentAt: null, group: null, returnedAt: iso(now - 2 * DAY), awayPoolAt: iso(now - 2 * DAY), lastLentAt: iso(now - 25 * DAY), lastFirstAt: iso(now - 2 * DAY), completedAt: iso(now - 300 * DAY), lend: 'open' });
    delete t.lastRoundFrom; delete t.focus; delete t.extStop;
    D().awayCards = [];
    const hids = new Set(housesOf(t.id).map(h => h.id)); // この区域の家の記録は全部消して、下の記録だけにする
    D().visits = D().visits.filter(v => !hids.has(v.houseId));
    const wd = (daysAgo, hour) => { const d = new Date(now - daysAgo * DAY); while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1); d.setHours(hour, 0, 0, 0); return d; };
    const we = (daysAgo, hour) => { const d = new Date(now - daysAgo * DAY); while (d.getDay() !== 0 && d.getDay() !== 6) d.setDate(d.getDate() - 1); d.setHours(hour, 0, 0, 0); return d; };
    let n = 0; const v = (h, d, result) => D().visits.push({ id: 'vz' + (n++), houseId: h.id, unit: '', result, at: iso(d.getTime()), by: D().users[0].id });
    // h0〜h3：平日の昼（13時）に留守。h4・h5：土日の朝（9時）に留守。h6：3日留守（上限3回に届いた）。h7：会えた
    for (let i = 0; i < 4; i++) v(hs[i], wd(20, 13), 'away');
    for (let i = 4; i < 6; i++) v(hs[i], we(18, 9), 'away');
    v(hs[6], wd(20, 13), 'away'); v(hs[6], we(15, 9), 'away'); v(hs[6], wd(10, 18), 'away');
    v(hs[7], wd(20, 13), 'met');
    D().settings.awayCardMax = 2; D().settings.awayCap = 3; D().settings.awayMax = 3; D().settings.awayRecentDays = 3; D().settings.awayNoRepeat = 1;
    if (typeof buildIndex === 'function') buildIndex();
    Store.save(); renderAll();
    const us = D().users.filter(u => u.active !== false);
    return { tid: t.id, no: t.no, a: us[0].id, b: us[1].id, keys: hs.map(h => h.id + '|'), sWdNoon: slotOf(wd(20, 13)), sWeMorn: slotOf(we(18, 9)) };
  }, { simple: !!simple });
  return { pg, ctx, errs, info };
}
const asUser = (pg, uid) => pg.evaluate(uid => { D().currentUser = uid; Store.save(); renderAll(); }, uid);
const sugg = (pg, tid, slots) => pg.evaluate(([tid, slots]) => awaySuggestions(me().id, slots || SLOTS).filter(x => x.t.id === tid).map(x => ({ slot: x.slot, keys: x.keys.slice().sort(), fresh: x.fresh })), [tid, slots]);
const toastTxt = pg => pg.evaluate(() => { const e = document.querySelector('#toast'); return e ? e.textContent.trim() : ''; });

for (const [w, simple] of [[390, false], [1280, false], [390, true]]) {
  const tag = `${w}px・${simple ? 'かんたん' : 'くわしい'}`;
  const { pg, ctx, errs, info } = await page(w, simple);
  const { tid, no, a, keys, sWdNoon, sWeMorn } = info;
  const want = keys.slice(0, 6).slice().sort();
  await asUser(pg, a);
  const all = await sugg(pg, tid);
  ok(all.length === 1, `${tag}：一覧は区域ごとに1行（時間帯ごとに分けない）`, all);
  ok(all[0] && JSON.stringify(all[0].keys) === JSON.stringify(want), `${tag}：カードの家は、まだ会えていない家6軒すべて（1枚の軒数2では切らない・上限回数に届いた家と会えた家は入れない）`, all[0] && all[0].keys);
  const noon = await sugg(pg, tid, [sWdNoon]);
  // 2026.13.197 から時間帯は曜日ごと：平日の昼に1日だけ留守の家（h0〜h3）も、ほかの曜日の昼がまだあるので「まだ」に数える
  ok(noon.length === 1 && noon[0].fresh === 6 && noon[0].keys.length === 6, `${tag}：平日の昼をえらぶと、その時間帯にまだ訪ねていない家は6軒（1つの曜日だけ留守の家も、ほかの曜日がまだ）、カードの家は6軒`, noon);
  const morn = await sugg(pg, tid, [sWeMorn, sWdNoon]);
  // 2026.13.197 から曜日ごと：どちらも6軒。同じ軒数なら、まだ試していない曜日の割合が大きい時間帯（平日の昼：5日のうち1日だけ試した家が4軒）が目安（監査 M-2）
  ok(morn.length === 1 && morn[0].slot === sWdNoon && morn[0].fresh === 6, `${tag}：2つの時間帯をえらぶと、同じ軒数なら、まだ試していない曜日の多い時間帯（平日の昼）が目安になる`, morn);
  // 一覧の画面
  const row = await pg.evaluate(tid => { openAwayPick(false); const m = document.querySelector('#sheet #apMore'); if (m) m.click();
    const b = [...document.querySelectorAll('#sheet [data-awaytake2]')].filter(x => x.dataset.awaytake2 === tid); const art = b[0] && b[0].closest('article'); return { n: b.length, txt: art ? art.textContent.replace(/\s+/g, ' ') : '' }; }, tid);
  ok(row.n === 1, `${tag}：「留守宅カードをえらぶ」に区域${no}は1行`, row);
  ok(simple ? /にまだ訪ねていない家 \d+軒/.test(row.txt) && /6軒/.test(row.txt) : /6 軒/.test(row.txt) && /にまだ訪ねていない家 \d+軒/.test(row.txt), `${tag}：行の文（カードに入る家6軒・その時間帯にまだ訪ねていない家）`, row.txt);
  await pg.evaluate(() => closeSheet());
  // 受け取る
  const slot0 = all[0].slot;
  await pg.evaluate(([tid, slot]) => { takeAwayCardNow(tid, slot, false); try { closeSheet(); } catch (e) { /* */ } }, [tid, slot0]);
  const card = await pg.evaluate(tid => { const c = activeCards().find(x => x.terrId === tid); return c ? { all: c.all, n: c.keys.length, slot: c.slot, keys: c.keys.slice().sort() } : null; }, tid);
  ok(card && card.all === 1 && card.n === 6 && card.slot === slot0 && JSON.stringify(card.keys) === JSON.stringify(want), `${tag}：受け取ったカードは all:1・6軒・受け取ったときの時間帯を残す`, card);
  ok(/^留守宅カード（区域.+）を受け取りました/.test(await toastTxt(pg)) && !/・/.test((await toastTxt(pg)).split('）')[0]), `${tag}：「留守宅カード（区域${no}）を受け取りました」（時間帯なし）`, await toastTxt(pg));
  // 区域カードの画面のカード
  const head = await pg.evaluate(() => { const c = activeCards()[0], d = document.createElement('div'); d.innerHTML = awayCardHtml(c, 'own'); const el = d.querySelector('.topen'); return el ? el.textContent.replace(/\s+/g, ' ') : ''; });
  ok(/まだ会えていない家/.test(head) && !/平日|土日/.test(head), `${tag}：カードの見出しは「まだ会えていない家」（時間帯を出さない）`, head);
  // 地図の帯
  const bar = await pg.evaluate(() => { const c = activeCards()[0]; openAwayCard(c.id); barHidden = false; renderCardBar(); /* 案内は「?」で出す（2026.13.212） */ const el = document.querySelector('#cardBar'); return el && !el.hidden ? el.textContent.replace(/\s+/g, ' ') : '(帯なし)'; });
  ok(simple || (!/に訪ねてください/.test(bar) && /これから訪ねる家 \d+軒/.test(bar)), `${tag}：地図の帯に「○○に訪ねてください」を出さない（これから訪ねる家・訪ねた家は出す。2026.13.242 から「今まだの家」は「これから訪ねる家 ○軒」）`, bar);
  // 地図の表示：今の時間帯で決まる（カードの時間帯ではない）
  const st = await pg.evaluate(() => { const c = activeCards()[0]; const r = cardStates(c); return { hl: r.hl, tried: r.tried, total: c.keys.length, cur: r.cur }; });
  ok(st.hl + st.tried <= st.total && st.hl >= 0, `${tag}：地図の家は今の時間帯（${st.cur}）でまだの家 ${st.hl}・試し済み ${st.tried}`, st);
  // 前からの時間帯ごとのカード（all なし）は今までどおり
  const old = await pg.evaluate(([tid, a]) => {
    const c0 = activeCards()[0]; c0.endedAt = new Date().toISOString();
    D().awayCards.push({ id: 'cOldSlot', terrId: tid, slot: SLOTS[0], by: a, at: new Date().toISOString(), expiresAt: new Date(Date.now() + 5 * 864e5).toISOString(), keys: [] });
    Store.save(); renderAll();
    const d = document.createElement('div'); d.innerHTML = awayCardHtml(D().awayCards.find(c => c.id === 'cOldSlot'), 'own'); const el = d.querySelector('.topen');
    openAwayCard('cOldSlot'); barHidden = false; renderCardBar(); const bar = document.querySelector('#cardBar');
    return { head: el ? el.textContent.replace(/\s+/g, ' ') : '', bar: bar && !bar.hidden ? bar.textContent.replace(/\s+/g, ' ') : '(帯なし)', slot: slotText(SLOTS[0]) };
  }, [tid, a]);
  ok(old.head.includes(old.slot), `${tag}：前からの時間帯ごとのカードの見出しは今までどおり時間帯`, old);
  ok(simple || old.bar.includes('に訪ねてください'), `${tag}：前からの時間帯ごとのカードの帯は今までどおり「○○に訪ねてください」`, old.bar);
  ok(errs.length === 0, `${tag}：画面のエラーなし`, errs);
  await ctx.close();
}

// 独立監査の直しの確かめ（M-1・M-2・その日限り・グループ）
{
  const { pg, ctx, errs, info } = await page(390, false);
  const { tid, a, keys, sWdNoon } = info;
  await asUser(pg, a);
  // M-1：今の時間帯をえらんでいるときは freshNow を数え、行に「今」の印
  const fn = await pg.evaluate(tid => { const cur = slotOf(new Date()); const x = awaySuggestions(me().id, [cur]).find(y => y.t.id === tid); return x ? { slot: x.slot, cur, fresh: x.fresh, freshNow: x.freshNow } : null; }, tid);
  ok(fn && fn.freshNow === fn.fresh && fn.slot === fn.cur, 'M-1：今の時間帯だけをえらぶと、freshNow は今まだ訪ねていない家の数', fn);
  const fn2 = await pg.evaluate(([tid, s]) => { const cur = slotOf(new Date()), other = SLOTS.find(x => x !== cur && x !== s) || s; const x = awaySuggestions(me().id, [other]).find(y => y.t.id === tid); return { v: x ? x.freshNow : 'なし', same: other === cur }; }, [tid, sWdNoon]);
  ok(fn2.v === null || fn2.v === 'なし', 'M-1：今の時間帯をえらんでいないときは freshNow を数えない（null）', fn2);
  const tagRow = await pg.evaluate(tid => { const cur = slotOf(new Date()); me().slots = [cur]; Store.save(); openAwayPick(false); const m = document.querySelector('#sheet #apMore'); if (m) m.click();
    const bt = [...document.querySelectorAll('#sheet [data-awaytake2]')].find(x => x.dataset.awaytake2 === tid); const art = bt && bt.closest('article'); const r = art ? !!art.querySelector('.nowtag') : null; closeSheet(); delete me().slots; Store.save(); return r; }, tid);
  ok(tagRow === true, 'M-1：今まだ訪ねていない家がある区域の行に「今」の印', tagRow);
  // M-2：最近（最短の間隔の中で）訪ねた家もカードに入り、地図では薄く出す
  const gap = await pg.evaluate(([tid, k0]) => {
    const [hid] = parseKey(k0);
    D().visits.push({ id: 'vzgap', houseId: hid, unit: '', result: 'away', at: new Date(Date.now() - 3600000).toISOString(), by: D().users[0].id });
    if (typeof buildIndex === 'function') buildIndex(); Store.save(); renderAll();
    const x = awaySuggestions(me().id, SLOTS).find(y => y.t.id === tid);
    takeAwayCardNow(tid, x.slot, false); try { closeSheet(); } catch (e) { /* */ }
    const c = activeCards().find(y => y.terrId === tid); const r = cardStates(c);
    const label = [...document.querySelectorAll('body *')].length && (typeof renderAwayRules === 'function');
    return { inCard: c.keys.includes(k0), st: r.map.get(k0), n: c.keys.length };
  }, [tid, keys[0]]);
  ok(gap.inCard && gap.st === 'dim', 'M-2：最短の間隔の中の家もカードに入り、地図では薄く出す（日数がたつと「今（時間帯）まだの家」として目立つ）', gap);
  // その日限り：カードの家（区域全体）が awayDayOnly 以下なら今日だけ
  const day = await pg.evaluate(tid => { const c = activeCards().find(y => y.terrId === tid); c.endedAt = new Date().toISOString(); D().settings.awayDayOnly = 10; Store.save(); renderAll();
    const x = awaySuggestions(me().id, SLOTS).find(y => y.t.id === tid); takeAwayCardNow(tid, x.slot, false); try { closeSheet(); } catch (e) { /* */ }
    const c2 = activeCards().find(y => y.terrId === tid); const eod = new Date(); eod.setHours(23, 59, 59, 0);
    return { day: c2.day, n: c2.keys.length, exp: Math.abs(Date.parse(c2.expiresAt) - eod.getTime()) < 2000 }; }, tid);
  ok(day.day === 1 && day.exp && day.n <= 10, 'その日限り：区域のまだ会えていない家が awayDayOnly（10）以下なら、今日の終わりまでのカード', day);
  // グループのカード（監督・司会者がいれば）
  const grp = await pg.evaluate(tid => {
    const c = activeCards().find(y => y.terrId === tid); if (c) c.endedAt = new Date().toISOString(); D().settings.awayDayOnly = 3;
    const ov = D().users.find(u => u.group && (u.overseer || u.leader) && u.active !== false); if (!ov) return { skip: true };
    D().currentUser = ov.id; Store.save(); renderAll();
    const x = awaySuggestions(me().id, SLOTS).find(y => y.t.id === tid); if (!x) return { none: true };
    takeAwayCardNow(tid, x.slot, true); try { closeSheet(); } catch (e) { /* */ }
    const g = activeCards().find(y => y.terrId === tid);
    return g ? { all: g.all, group: !!g.group, mode: g.mode, n: g.keys.length } : { none2: true };
  }, tid);
  if (grp.skip) console.log('（試作のデータに監督・司会者がいないので、グループのカードの確かめはしていない）');
  ok(grp.skip || (grp.all === 1 && grp.group && grp.n >= 1), 'グループのカードも区域の留守宅が全部入る（all:1・分ける／シェアは今までどおり）', grp);
  // 係の設定の文
  const lbl = await pg.evaluate(() => { const adm = D().users.find(u => u.role === 'admin'); if (adm) { D().currentUser = adm.id; Store.save(); } renderAll(); try { showView('admin'); } catch (e) { /* */ } try { if (typeof renderAwayRules === 'function') renderAwayRules(); } catch (e) { /* */ }
    const h = document.body.innerHTML; return { newL: h.includes('この日数以内に訪ねた家は、地図で目立たせない'), oldL: h.includes('この日数以内に訪ねた家は、カードに入れない') }; });
  ok(lbl.newL && !lbl.oldL, 'M-2：係の設定の文を今の動きに合わせた（地図で目立たせない）', lbl);
  ok(errs.length === 0, '監査の直し：画面のエラーなし', errs);
  await ctx.close();
}

// 係の設定：「1枚のカードに入れる家の数」は出さない。ほかの留守宅カードの設定は今までどおり
{
  const { pg, ctx, errs } = await page(1280, false);
  const r = await pg.evaluate(() => {
    const adm = D().users.find(u => u.role === 'admin'); if (adm) { D().currentUser = adm.id; Store.save(); }
    renderAll(); try { showView('admin'); } catch (e) { /* */ }
    try { if (typeof renderAwayRules === 'function') renderAwayRules(); } catch (e) { /* */ }
    const html = document.body.innerHTML;
    return { admin: !!adm, cardMax: /data-aset="awayCardMax"/.test(html), awayMax: /awayMax/.test(html), dayOnly: /awayDayOnly/.test(html) };
  });
  ok(r.admin && !r.cardMax, '係の設定：「1枚のカードに入れる家の数」は出さない', r);
  ok(r.awayMax && r.dayOnly, '係の設定：1人が持てる枚数・その日限りの軒数は今までどおり出る', r);
  ok(errs.length === 0, '係の設定：画面のエラーなし', errs);
  await ctx.close();
}

// スペイン語
{
  const { pg, ctx, errs, info } = await page(390, false, 'es');
  const { tid, a } = info;
  await asUser(pg, a);
  const row = await pg.evaluate(tid => { openAwayPick(false); const m = document.querySelector('#sheet #apMore'); if (m) m.click(); return new Promise(r => setTimeout(() => {
    const bt = [...document.querySelectorAll('#sheet [data-awaytake2]')].find(x => x.dataset.awaytake2 === tid); const art = bt && bt.closest('article'); r(art ? art.textContent.replace(/\s+/g, ' ') : ''); }, 300)); }, tid);
  ok(row && !/[぀-ヿ]/.test(row), 'スペイン語：一覧の行に日本語が残らない', row);
  await pg.evaluate(() => closeSheet());
  const s0 = await sugg(pg, tid);
  await pg.evaluate(([tid, slot]) => { takeAwayCardNow(tid, slot, false); try { closeSheet(); } catch (e) { /* */ } }, [tid, s0[0].slot]);
  await pg.waitForTimeout(250);
  const tt = await toastTxt(pg);
  ok(/Recibió la tarjeta de ausentes/.test(tt) && !/[぀-ヿ]/.test(tt.replace('Anular', '')), 'スペイン語：受け取ったときの文が訳される', tt);
  const head = await pg.evaluate(() => { const c = activeCards()[0], d = document.createElement('div'); d.id = 'zcheck'; d.innerHTML = awayCardHtml(c, 'own'); document.body.appendChild(d);
    return new Promise(r => setTimeout(() => { const el = d.querySelector('.topen'); r(el ? el.textContent.replace(/\s+/g, ' ') : ''); d.remove(); }, 400)); });
  ok(/Casas aún sin encontrar/.test(head), 'スペイン語：カードの見出しが訳される', head);
  const miss = await pg.evaluate(() => { const es = (window.KUIKI_I18N || {}).es || {}; return CHANGELOG.filter(c => c.v === APP_VERSION).flatMap(c => c.items.map(i => i[1])).filter(k => !es[k]); });
  ok(!miss.length, 'スペイン語：変更の一覧の訳がある', miss);
  ok(errs.length === 0, 'スペイン語：画面のエラーなし', errs);
  await ctx.close();
}

await b.close();
console.log(ng ? `NG ${ng}件` : 'すべて OK');
process.exit(ng ? 1 : 0);
