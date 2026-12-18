// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/rusu-youbi-test.mjs [ポート]
// 2026.13.197：留守宅の「同じ時間」を曜日ごとに・「すべて」で時計の印・「すべて」はその日だけ（R A さん・2026-12-06。区域33-1 の調査から）
//   RY-1 同じ時間＝同じ曜日で、同じ時間帯か1時間以内（境目をまたいでも）。曜日がちがえば同じ時間帯でも「まだ」
//   RY-2 曜日を決めない時間帯（一覧の「平日・夕方」など）：その時間帯のどの曜日でも留守だった家だけを「試し済み」にする
//   RY-3 地図：今と同じ曜日・時間に留守だった家は「まだの時間帯だけ」で薄く（dim）、「すべて」で点線の白い丸＋時計の印（tried）
//   RY-4 帯の文：「今（金曜の夕方）まだの家」・「すべて」で時計の印の説明・「まだの時間帯だけ」で薄くしている数
//   RY-5 「すべて」はその日だけ：個人は開き直すと戻る。グループは司会者が切りかえた日（viewDay）だけ
//   RY-6 訪ね直したと数える条件（別の日で、別の時間帯）：同じ曜日・同じ時間なら数えない、曜日がちがえば数える
//   RY-7 スペイン語：帯の曜日と時間帯が訳される
//   RY-8 画面のエラーなし（390・1280・かんたん）
// 試作モード（サーバーなし）。期待値は、このファイルの中の同じ決まり（sameT）で別に計算して比べる
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const cfg = lang => `window.KUIKI_CONFIG={apiUrl:'',lang:'${lang}',homeView:[26.18,127.68],homeZoom:16,ageData:true};`;
// 時刻は決めて動かす（金曜 18:40・端末の時刻）。日付をまたぐ・時間帯の境目などで試験の結果が変わらないように（独立監査 M-3）
const FIXED = new Date(2026, 11, 4, 18, 40, 0);
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0;
const ok = (c, name, got) => { if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

async function page(w, simple, lang = 'ja') {
  const ctx = await b.newContext({ viewport: { width: w, height: w > 800 ? 1180 : 844 } });
  const pg = await ctx.newPage();
  await pg.clock.setFixedTime(FIXED);
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: cfg(lang) }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof takeAwayCard === 'function' && typeof Store !== 'undefined' && Store.data);
  // 区域を1つ「留守宅カードの段階」にして、家 h0〜h5 に留守の記録を入れる（時刻は今から決める）
  const info = await pg.evaluate(({ simple }) => {
    const s = document.getElementById('splash'); if (s) s.remove();
    UI.mode = simple ? 'simple' : 'detail'; UI.hello = 'off'; applyUi();
    const hl = document.getElementById('hello'); if (hl) hl.remove();
    const DAY = 864e5, now = Date.now(), iso = x => new Date(x).toISOString();
    const t = D().territories.find(x => !x.dummy && !isSpecial(x) && okPoly(x.polygon) && housesOf(x.id).filter(h => h.type !== 'apt' && !(h.units && h.units.length)).length >= 8);
    const hs = housesOf(t.id).filter(h => h.type !== 'apt' && !(h.units && h.units.length)).slice(0, 6);
    Object.assign(t, { holder: null, lentAt: null, group: null, returnedAt: iso(now - 2 * DAY), awayPoolAt: iso(now - 2 * DAY), lastLentAt: iso(now - 30 * DAY), lastFirstAt: iso(now - 2 * DAY), completedAt: iso(now - 300 * DAY), lend: 'open' });
    delete t.lastRoundFrom; delete t.focus; delete t.extStop;
    D().awayCards = [];
    const hids = new Set(housesOf(t.id).map(h => h.id));
    D().visits = D().visits.filter(v => !hids.has(v.houseId));
    let n = 0; const ats = {};
    const v = (h, ms) => { D().visits.push({ id: 'vy' + (n++), houseId: h.id, unit: '', result: 'away', at: iso(ms), by: D().users[0].id }); ats[h.id + '|'] = iso(ms); };
    v(hs[0], now - 7 * DAY);               // 同じ曜日・同じ時刻（1週間前）→ 試し済み
    v(hs[1], now - 6 * DAY);               // ちがう曜日・同じ時刻 → まだ
    v(hs[2], now - 14 * DAY - 50 * 60000); // 同じ曜日・50分前の時刻（境目をまたぐことがある）→ 試し済み
    v(hs[3], now - 7 * DAY - 150 * 60000); // 同じ曜日・2時間半前（時間帯がちがえば まだ・同じ時間帯なら 試し済み）
    v(hs[4], now - 8 * DAY);               // ちがう曜日 → まだ
    v(hs[5], now - 5 * DAY);               // ちがう曜日 → まだ
    D().settings.awayCap = 3; D().settings.awayMax = 3; D().settings.awayRecentDays = 0; D().settings.awayNoRepeat = 1; D().settings.awayAgainSlot = 1; D().settings.awayDayOnly = 0;
    if (typeof buildIndex === 'function') buildIndex();
    Store.save(); renderAll();
    const us = D().users.filter(u => u.active !== false);
    return { tid: t.id, a: us[0].id, keys: hs.map(h => h.id + '|'), ats, now };
  }, { simple: !!simple });
  return { pg, ctx, errs, info };
}
// 期待値（アプリとは別に、同じ決まりで計算する）
const band = d => { const h = d.getHours(); return h < 11 ? '朝' : h < 14 ? '昼' : h < 17 ? '午後' : h < 19 ? '夕方' : '夜'; };
const mins = d => d.getHours() * 60 + d.getMinutes();
const sameT = (a, d) => a.getDay() === d.getDay() && (band(a) === band(d) || Math.abs(mins(a) - mins(d)) <= 60);

for (const [w, simple] of [[390, false], [1280, false], [390, true]]) {
  const tag = `${w}px・${simple ? 'かんたん' : 'くわしい'}`;
  const { pg, ctx, errs, info } = await page(w, simple);
  const { tid, a, keys, ats } = info;
  await pg.evaluate(uid => { D().currentUser = uid; Store.save(); renderAll(); }, a);

  // RY-1：triedAtOf（今の日時）
  const res = await pg.evaluate(([tid, keys]) => { const items = unmetIndex().get(tid) || [], d = new Date(); return keys.map(k => { const x = items.find(y => y.k === k); return x ? triedAtOf(x, d) : 'なし'; }); }, [tid, keys]);
  const nowD = FIXED;
  const want = keys.map(k => sameT(new Date(ats[k]), nowD));
  ok(JSON.stringify(res) === JSON.stringify(want), `${tag} RY-1：同じ曜日で同じ時間帯か1時間以内なら試し済み、曜日がちがえば まだ`, { res, want });
  ok(res[0] === true && res[1] === false && res[2] === true && res[4] === false, `${tag} RY-1b：1週間前の同じ時刻・50分ずれは試し済み、6日前（ちがう曜日）は まだ`, res);

  // RY-2：曜日を決めない時間帯
  const r2 = await pg.evaluate(([tid, k]) => {
    const x = (unmetIndex().get(tid) || []).find(y => y.k === k);
    const mk = (w, m) => ({ w, m, b: m < 660 ? '朝' : m < 840 ? '昼' : m < 1020 ? '午後' : m < 1140 ? '夕方' : '夜' });
    const fri = Object.assign({}, x, { ab: [mk(5, 18 * 60 + 40)] });
    const allWd = Object.assign({}, x, { ab: [1, 2, 3, 4, 5].map(w => mk(w, 18 * 60)) });
    const we = Object.assign({}, x, { ab: [mk(6, 18 * 60), mk(0, 17 * 60 + 30)] });
    return { fri: triedSlotOf(fri, '平日・夕方'), allWd: triedSlotOf(allWd, '平日・夕方'), we: triedSlotOf(we, '土日・夕方'), weOther: triedSlotOf(we, '平日・夕方'),
      okFri: awayOk(fri, '平日・夕方', awayRule(), Date.now()), okAll: awayOk(allWd, '平日・夕方', awayRule(), Date.now()) };
  }, [tid, keys[0]]);
  ok(!r2.fri && r2.allWd && r2.we && !r2.weOther && r2.okFri && !r2.okAll, `${tag} RY-2：金曜の夕方だけ留守なら「平日・夕方」はまだ。月〜金すべて留守なら試し済み`, r2);

  // RY-9（R8）：おすすめタブ。今（金曜 18:40）を見ているときは、今と同じ曜日・時間に留守だった家（h0・h2）を出さず、曜日のちがう家（h1）は出す
  const r8 = await pg.evaluate(keys => { D().settings.donePct = 1; if (typeof buildIndex === 'function') buildIndex(); Store.save();
    const nv = window.KGReco.isNowView(), sl = window.KGReco.viewSlot(), ks = new Set(window.KGReco.afterItems(sl).map(x => x.k));
    const other = SLOTS.find(x => x !== sl && x.startsWith('平日')), ko = new Set(window.KGReco.afterItems(other).map(x => x.k));
    return { nv, sl, h0: ks.has(keys[0]), h1: ks.has(keys[1]), h2: ks.has(keys[2]), otherH0: ko.has(keys[0]) }; }, keys);
  ok(r8.nv && !r8.h0 && r8.h1 && !r8.h2 && r8.otherH0, `${tag} RY-9：おすすめタブ：今を見ているときは同じ曜日・時間に留守だった家を出さない（ほかの時間帯では出る）`, r8);
  await pg.evaluate(() => { D().settings.donePct = 90; Store.save(); });

  // 受け取る
  await pg.evaluate(tid => { const x = awaySuggestions(me().id, SLOTS).find(y => y.t.id === tid); takeAwayCardNow(tid, x.slot, false); try { closeSheet(); } catch (e) { /* */ } }, tid);
  const st = await pg.evaluate(keys => { const c = activeCards()[0]; openAwayCard(c.id); barHidden = false; /* 案内は「?」で出す（2026.13.212） */ const r = cardStates(c); return { map: keys.map(k => r.map.get(k)), hl: r.hl, tried: r.tried, view: r.view, curText: r.curText }; }, keys);
  const expView = k => (want[keys.indexOf(k)] ? 'dim' : 'hl');
  ok(st.view === 'new' && JSON.stringify(st.map) === JSON.stringify(keys.map(expView)), `${tag} RY-3：はじめは「まだの時間帯だけ」。試し済みは薄く（dim）、ほかは目立つ（hl）`, st);
  const wd = '日月火水木金土'[nowD.getDay()] + '曜の' + band(nowD);
  ok(st.curText === wd, `${tag} RY-4：帯の時間は曜日つき（${wd}）`, st.curText);
  const bar1 = await pg.evaluate(() => { renderCardBar(); const el = document.querySelector('#cardBar'); return el && !el.hidden ? el.textContent.replace(/\s+/g, ' ') : '(帯なし)'; });
  const nTried = want.filter(Boolean).length;
  const dw = '日月火水木金土'[nowD.getDay()] + '曜';
  ok(simple || (bar1.includes(`今（${wd}）まだの家 ${keys.length - nTried}`) && bar1.includes(`${dw}のこの時間（前後1時間をふくむ）に留守だった家 ${nTried}軒は、薄くしています`)), `${tag} RY-4b：帯「今（${wd}）まだの家」「${dw}のこの時間（前後1時間をふくむ）に留守だった家 N軒は、薄くしています」`, bar1);

  if (!simple) {
    // 「すべて」
    await pg.evaluate(() => { const c = activeCards()[0]; setCardView(c, 'all'); renderCardBar(); });
    const st2 = await pg.evaluate(keys => { const c = activeCards()[0]; const r = cardStates(c); return { map: keys.map(k => r.map.get(k)), view: r.view }; }, keys);
    ok(st2.view === 'all' && JSON.stringify(st2.map) === JSON.stringify(keys.map(k => (want[keys.indexOf(k)] ? 'tried' : 'hl'))), `${tag} RY-3b：「すべて」で試し済みは tried（点線の白い丸＋時計の印）`, st2);
    const pin = await pg.evaluate(k => { const h = houseById(parseKey(k)[0]); const ic = houseIcon(h, focusFn(), false); const d = document.createElement('div'); d.innerHTML = ic.options.html; const p = d.querySelector('.pin'); return { cls: p.className, clk: !!p.querySelector('b.clk') }; }, keys[0]);
    ok(/\btried\b/.test(pin.cls) && pin.clk, `${tag} RY-3c：試し済みの家の印に tried と時計の印`, pin);
    const css = await pg.evaluate(k => { const h = houseById(parseKey(k)[0]); const ic = houseIcon(h, focusFn(), false); const d = document.createElement('div'); d.innerHTML = ic.options.html; document.body.appendChild(d); const cs = getComputedStyle(d.querySelector('.pin')); const r = { border: cs.borderStyle, bg: cs.backgroundColor }; d.remove(); return r; }, keys[0]);
    ok(css.border === 'dashed' && css.bg === 'rgb(255, 255, 255)', `${tag} RY-3d：試し済みの家は点線の白い丸（白黒でも見分けられる）`, css);
    const bar2 = await pg.evaluate(() => { renderCardBar(); const el = document.querySelector('#cardBar'); return el && !el.hidden ? el.textContent.replace(/\s+/g, ' ') : '(帯なし)'; });
    ok(bar2.includes(`時計の印の家は、この一巡で、${dw}のこの時間（前後1時間をふくむ）にも留守でした`) && bar2.includes(`${dw}のこの時間に留守だった家 ${nTried}`), `${tag} RY-4c：「すべて」の帯に時計の印の説明と数`, bar2);
    // RY-5：開き直すと「まだの時間帯だけ」
    const back = await pg.evaluate(() => { const c = activeCards()[0]; focusCard = null; openAwayCard(c.id); barHidden = false; return cardView(c); });
    ok(back === 'new', `${tag} RY-5：個人のカードは開き直すと「まだの時間帯だけ」に戻る`, back);
    const ls = await pg.evaluate(() => { const c = activeCards()[0]; setCardView(c, 'all'); const v1 = cardView(c); CARD_ALL.day = '2000-01-01'; const v2 = cardView(c); return { v1, v2 }; });
    ok(ls.v1 === 'all' && ls.v2 === 'new', `${tag} RY-5b：「すべて」はその日だけ（日が変わると戻る）`, ls);
    // グループのカード：viewDay が今日のときだけ
    const g = await pg.evaluate(() => { const today = ymd(new Date()); const c = { id: 'gx', group: 'A', by: 'zz', view: 'all', viewDay: today }; const a = cardView(c); c.viewDay = '2026-12-01'; const b2 = cardView(c); delete c.viewDay; const c2 = cardView(c); return { a, b2, c2 }; });
    ok(g.a === 'all' && g.b2 === 'new' && g.c2 === 'new', `${tag} RY-5c：グループは司会者が切りかえた日（viewDay）だけ「すべて」。前の日・日のない古いカードは「まだ」`, g);
  }

  // RY-6：訪ね直したと数える条件
  const r6 = await pg.evaluate(() => {
    const mk = (y, mo, d, h, mi) => new Date(y, mo, d, h, mi).toISOString();
    const fri = mk(2026, 10, 6, 18, 45), s0 = [awayMark({ at: fri })], days0 = new Set([ymd(new Date(fri))]);
    const t = (at, result) => againOk({ at, result }, days0, s0);
    return { sameFri: t(mk(2026, 11, 4, 18, 50), 'away'), fri1903: t(mk(2026, 11, 4, 19, 3), 'away'), mon: t(mk(2026, 11, 7, 18, 50), 'away'), friMorning: t(mk(2026, 11, 4, 9, 0), 'away'), met: t(mk(2026, 11, 4, 18, 50), 'met'), sameDay: t(mk(2026, 10, 6, 19, 50), 'away') };
  });
  ok(!r6.sameFri && !r6.fri1903 && r6.mon && r6.friMorning && r6.met && !r6.sameDay, `${tag} RY-6：金曜18:45に留守 → 次の金曜18:50・19:03は数えない、月曜18:50・金曜の朝・会えたは数える`, r6);
  ok(errs.length === 0, `${tag} RY-8：画面のエラーなし`, errs);
  await ctx.close();
}

// RY-7：スペイン語
{
  const { pg, ctx, errs, info } = await page(390, false, 'es');
  await pg.evaluate(([tid, uid]) => { D().currentUser = uid; Store.save(); renderAll(); const x = awaySuggestions(me().id, SLOTS).find(y => y.t.id === tid); takeAwayCardNow(tid, x.slot, false); try { closeSheet(); } catch (e) { /* */ } const c = activeCards()[0]; openAwayCard(c.id); barHidden = false; setCardView(c, 'all'); renderCardBar(); }, [info.tid, info.a]);
  await pg.waitForTimeout(400);
  const bar = await pg.evaluate(() => { const el = document.querySelector('#cardBar'); return el && !el.hidden ? el.textContent.replace(/\s+/g, ' ') : '(帯なし)'; });
  ok(!/曜の|留守だった|時計の印/.test(bar) && /el viernes a esta hora/.test(bar) && /el viernes al atardecer/.test(bar), 'RY-7：スペイン語の帯で、曜日と時間帯・時計の印の説明が訳される（el viernes…）', bar);
  ok(errs.length === 0, 'RY-7b：スペイン語：画面のエラーなし', errs);
  await ctx.close();
}
await b.close();
console.log(ng ? `NG ${ng}件` : 'すべて OK');
process.exitCode = ng ? 1 : 0;
