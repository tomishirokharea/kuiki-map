// 留守宅カードの一覧の「今」の印と並び「今の時間帯」（2026.13.190・独立監査 M-1 と再監査 L-d）
// 目安の時間帯が今でなくても、今の時間帯にまだ訪ねていない家があれば「今」の印と「（今まだ訪ねていない家 N軒）」を出す。
// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/rusu-zenbu-ima-test.mjs [ポート]
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const cfg = lang => `window.KUIKI_CONFIG={apiUrl:'',lang:'${lang}',homeView:[26.18,127.68],homeZoom:16,ageData:true};`;
const b = await chromium.launch({});
let ng = 0;
const ok = (c, name, got) => { if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + `  → ${JSON.stringify(got)}`); };

async function page(w, lang = 'ja') {
  const ctx = await b.newContext({ viewport: { width: w, height: 844 } });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: cfg(lang) }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof takeAwayCard === 'function' && typeof Store !== 'undefined' && Store.data);
  const info = await pg.evaluate(() => {
    const s = document.getElementById('splash'); if (s) s.remove();
    UI.mode = 'detail'; UI.hello = 'off'; applyUi();
    const hl = document.getElementById('hello'); if (hl) hl.remove();
    const DAY = 864e5, now = Date.now(), iso = x => new Date(x).toISOString();
    const t = D().territories.find(x => !x.dummy && !isSpecial(x) && okPoly(x.polygon) && housesOf(x.id).filter(h => h.type !== 'apt' && !(h.units && h.units.length)).length >= 8);
    const hs = housesOf(t.id).filter(h => h.type !== 'apt' && !(h.units && h.units.length)).slice(0, 8);
    Object.assign(t, { holder: null, lentAt: null, group: null, returnedAt: iso(now - 2 * DAY), awayPoolAt: iso(now - 2 * DAY), lastLentAt: iso(now - 25 * DAY), lastFirstAt: iso(now - 2 * DAY), completedAt: iso(now - 300 * DAY), lend: 'open' });
    delete t.lastRoundFrom; delete t.focus; delete t.extStop;
    D().awayCards = [];
    const hids = new Set(housesOf(t.id).map(h => h.id));
    D().visits = D().visits.filter(v => !hids.has(v.houseId));
    const wd = (daysAgo, hour) => { const d = new Date(now - daysAgo * DAY); while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1); d.setHours(hour, 0, 0, 0); return d; };
    const we = (daysAgo, hour) => { const d = new Date(now - daysAgo * DAY); while (d.getDay() !== 0 && d.getDay() !== 6) d.setDate(d.getDate() - 1); d.setHours(hour, 0, 0, 0); return d; };
    let n = 0; const v = (h, d, result) => D().visits.push({ id: 'vz' + (n++), houseId: h.id, unit: '', result, at: iso(d.getTime()), by: D().users[0].id });
    for (let i = 0; i < 4; i++) v(hs[i], wd(20, 13), 'away');
    for (let i = 4; i < 6; i++) v(hs[i], we(18, 9), 'away');
    v(hs[6], wd(20, 13), 'away'); v(hs[6], we(15, 9), 'away'); v(hs[6], wd(10, 18), 'away');
    v(hs[7], wd(20, 13), 'met');
    // 今の時間帯（7日前の同じ時刻＝同じ時間帯）に h0・h1 を留守で試し済みにする
    const cur = slotOf(new Date());
    v(hs[0], new Date(now - 7 * DAY), 'away'); v(hs[1], new Date(now - 7 * DAY), 'away');
    D().settings.awayCardMax = 2; D().settings.awayCap = 3; D().settings.awayMax = 3; D().settings.awayRecentDays = 3; D().settings.awayNoRepeat = 1;
    if (typeof buildIndex === 'function') buildIndex();
    Store.save(); renderAll();
    const us = D().users.filter(u => u.active !== false);
    // ほかの時間帯：試していない時間帯（平日の昼・土日の朝・今の時間帯でないもの）
    const tried = new Set([slotOf(wd(20, 13)), slotOf(we(18, 9)), cur, slotOf(wd(10, 18)), slotOf(we(15, 9))]);
    const other = SLOTS.find(x => !tried.has(x));
    return { tid: t.id, no: t.no, a: us[0].id, keys: hs.map(h => h.id + '|'), cur, other };
  });
  return { pg, ctx, errs, info };
}

{
  const { pg, ctx, errs, info } = await page(390);
  const { tid, a, cur, other, keys } = info;
  await pg.evaluate(uid => { D().currentUser = uid; Store.save(); renderAll(); }, a);
  // A：今の時間帯とほかの時間帯をえらぶ。ほかの時間帯のほうが多い → best はほかの時間帯、freshNow は今の4軒
  const A = await pg.evaluate(([tid, cur, other]) => { const x = awaySuggestions(me().id, [cur, other]).find(y => y.t.id === tid); return x ? { slot: x.slot, fresh: x.fresh, freshNow: x.freshNow, n: x.keys.length } : null; }, [tid, cur, other]);
  // 2026.13.197 から：目安の時間帯の数は曜日を決めない数え方（1つの曜日だけ留守の家も「まだ」）、今まだの数は今の曜日・時刻で数える
  ok(A && A.fresh === 6 && A.freshNow === 4, `A：えらんだ時間帯[${cur}, ${other}]：目安の時間帯の数は6軒、今まだ4軒（今と同じ曜日・時刻に留守だった2軒を除く）`, A);
  // 画面の行：「今」の印と（今まだ訪ねていない家 4軒）
  const rowA = await pg.evaluate(([tid, cur, other]) => { me().slots = [cur, other]; Store.save(); lsSet('kuiki_awaysort_' + me().id, 'long'); openAwayPick(false); const m = document.querySelector('#sheet #apMore'); if (m) m.click();
    const bt = [...document.querySelectorAll('#sheet [data-awaytake2]')].find(x => x.dataset.awaytake2 === tid); const art = bt && bt.closest('article');
    const r = art ? { now: !!art.querySelector('.nowtag'), txt: art.textContent.replace(/\s+/g, ' ').trim() } : null; closeSheet(); return r; }, [tid, cur, other]);
  ok(rowA && rowA.now && rowA.txt.includes('（今まだ訪ねていない家 4軒）'), 'A：行に「今」の印と「（今まだ訪ねていない家 4軒）」', rowA);
  // 並び now：freshNow の多い順（区域係のおすすめを先にした後）
  const ord = await pg.evaluate(([cur, other]) => { lsSet('kuiki_awaysort_' + me().id, 'now'); openAwayPick(false); const m = document.querySelector('#sheet #apMore'); if (m) m.click();
    const tids = [...document.querySelectorAll('#sheet [data-awaytake2]')].map(x => x.dataset.awaytake2);
    const fx = new Map(awaySuggestions(me().id, me().slots.slice().sort(bySlot)).map(x => [x.t.id, { fn: x.freshNow, f: !!x.focus, n: x.keys.length }]));
    closeSheet(); lsSet('kuiki_awaysort_' + me().id, 'long'); return tids.map(t => fx.get(t)); }, [cur, other]);
  let mono = true; for (let i = 1; i < ord.length; i++) { const p = ord[i - 1], q = ord[i]; if (p.f === q.f && (p.fn < q.fn || (p.fn === q.fn && p.n < q.n))) mono = false; if (!p.f && q.f) mono = false; }
  ok(mono, `並び now：区域係のおすすめのあと、freshNow の多い順・同じなら家の多い順（${ord.length}行）`, ord.slice(0, 8));
  // B：今の時間帯の家を全部試し済みにする → freshNow は 0・印なし・括弧なし
  const B = await pg.evaluate(([tid, cur, other, ks]) => {
    const now = Date.now(); ks.slice(2, 6).forEach((k, i) => D().visits.push({ id: 'vzB' + i, houseId: parseKey(k)[0], unit: '', result: 'away', at: new Date(now - 7 * 864e5).toISOString(), by: D().users[0].id }));
    if (typeof buildIndex === 'function') buildIndex(); Store.save(); renderAll();
    const x = awaySuggestions(me().id, [cur, other]).find(y => y.t.id === tid);
    openAwayPick(false); const m = document.querySelector('#sheet #apMore'); if (m) m.click();
    const bt = [...document.querySelectorAll('#sheet [data-awaytake2]')].find(y => y.dataset.awaytake2 === tid); const art = bt && bt.closest('article');
    const r = { slot: x && x.slot, freshNow: x && x.freshNow, now: art ? !!art.querySelector('.nowtag') : null, txt: art ? art.textContent.replace(/\s+/g, ' ').trim() : '' }; closeSheet(); return r; }, [tid, cur, other, keys]);
  ok(B.freshNow === 0 && B.now === false && !B.txt.includes('今まだ'), 'B：今の時間帯にまだの家が0なら、freshNow 0・印なし・括弧なし', B);
  // C：重点の時間帯だけで出している区域（base でない）
  const C = await pg.evaluate(([tid, cur, other]) => {
    const t = terrById(tid); const sv = { awayPoolAt: t.awayPoolAt, completedAt: t.completedAt };
    t.awayPoolAt = null; t.completedAt = null; t.focus = [{ s: other, until: '2099-12-31' }]; Store.save(); renderAll();
    const base = awayEligibleBase(t, me().id);
    const x1 = awaySuggestions(me().id, [cur, other]).find(y => y.t.id === tid);
    t.focus = [{ s: cur, until: '2099-12-31' }]; Store.save(); renderAll();
    const x2 = awaySuggestions(me().id, [cur, other]).find(y => y.t.id === tid);
    Object.assign(t, sv); delete t.focus; Store.save(); renderAll();
    return { base, x1: x1 ? { slot: x1.slot, focus: x1.focus, freshNow: x1.freshNow } : null, x2: x2 ? { slot: x2.slot, focus: x2.focus, freshNow: x2.freshNow, fresh: x2.fresh } : null };
  }, [tid, cur, other]);
  ok(C.base === true || (C.x1 === null || C.x1.freshNow === 0), 'C：重点の時間帯だけで出している区域は、今が重点でなければ freshNow 0', C);
  // D：今の時間帯をえらんでいない → null、並び now は家の多い順のまま
  const D0 = await pg.evaluate(([tid, other]) => { const x = awaySuggestions(me().id, [other]).find(y => y.t.id === tid); return x ? x.freshNow : 'なし'; }, [tid, other]);
  ok(D0 === null, 'D：今の時間帯をえらんでいないときは null', D0);
  ok(errs.length === 0, 'ja：画面のエラーなし', errs);
  await ctx.close();
}
// スペイン語
{
  const { pg, ctx, errs, info } = await page(390, 'es');
  const { tid, a, cur, other } = info;
  await pg.evaluate(uid => { D().currentUser = uid; Store.save(); renderAll(); }, a);
  const row = await pg.evaluate(async ([tid, cur, other]) => { me().slots = [cur, other]; Store.save(); lsSet('kuiki_awaysort_' + me().id, 'long'); openAwayPick(false); const m = document.querySelector('#sheet #apMore'); if (m) m.click();
    await new Promise(r => setTimeout(r, 300));
    const bt = [...document.querySelectorAll('#sheet [data-awaytake2]')].find(x => x.dataset.awaytake2 === tid); const art = bt && bt.closest('article');
    const S = document.querySelector('#sheet'); window.__ov = S ? [S.scrollWidth, S.clientWidth, art ? art.scrollWidth : 0, art ? art.clientWidth : 0] : null;
    return art ? art.textContent.replace(/\s+/g, ' ').trim() : null; }, [tid, cur, other]);
  const ov = await pg.evaluate(() => window.__ov); ok(ov && ov[0] <= ov[1] + 1 && ov[2] <= ov[3] + 1, 'es：390px で行が横にはみ出さない', ov);
    ok(row && /aún no visitadas ahora/.test(row) && !/[぀-ヿ㐀-鿿]/.test(row.replace(/[一-鿿]+(?=\s)/g, '')), 'es：行の「（今まだ訪ねていない家 N軒）」が訳される', row);
  // 係の設定の文
  const adm = await pg.evaluate(async () => { const ad = D().users.find(u => u.role === 'admin'); if (ad) { D().currentUser = ad.id; Store.save(); } renderAll(); try { showView('admin'); } catch (e) { /* */ } try { renderAwayRules(); } catch (e) { /* */ }
    await new Promise(r => setTimeout(r, 300));
    const h = document.body.textContent; return { label: h.includes('No resaltar en el mapa las casas visitadas dentro de estos días'), hint: h.includes('se resalta en el mapa como «Pendientes ahora»'), jaLeft: h.includes('地図で目立たせない') }; });
  ok(adm.label && adm.hint && !adm.jaLeft, 'es：係の設定の文（最短の間隔）が訳される', adm);
  ok(errs.length === 0, 'es：画面のエラーなし', errs);
  await ctx.close();
}
await b.close();
console.log(ng ? `NG ${ng}件` : 'すべて OK');
process.exit(ng ? 1 : 0);
