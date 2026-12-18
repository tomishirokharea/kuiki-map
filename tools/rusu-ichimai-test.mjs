// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/rusu-ichimai-test.mjs [ポート]
// 2026.13.189：留守宅カードは区域ごとに1枚（2026-10-30 の決まり K5）。
//   報告（R A さん・2026-12-04）：留守宅の同じ区域（9-2）のカードを、別々の人が受け取れてしまった。
//   原因：画面も「ほかのカードと家が重ならないか」だけで候補を作っていた。カードは時間帯ごと・1枚の軒数（awayCardMax）までなので、
//         だれかが受け取ったあとも、同じ区域のちがう時間帯・残りの家のカードが、ほかの人（と本人）の一覧に出て、受け取れた。
//   直したあと：受け取り中のカード（だれのものでも。見本は数えない）がある区域は、どの一覧にも出さず、受け取りも断る。
// 試作モード（サーバーなし）。区域を1つ「留守宅カードの段階」にし、留守の家を6軒作る。1枚の軒数は 2軒にして、残りの家が出る形にする（2026.13.190 からは1枚の軒数を使わないが、そのまま試す）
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
  await pg.waitForFunction(() => typeof takeAwayCard === 'function' && typeof openAwayPick === 'function' && typeof Store !== 'undefined' && Store.data);
  const info = await pg.evaluate(({ simple }) => {
    const s = document.getElementById('splash'); if (s) s.remove();
    UI.mode = simple ? 'simple' : 'detail'; UI.hello = 'off'; applyUi();
    const hl = document.getElementById('hello'); if (hl) hl.remove();
    const DAY = 864e5, now = Date.now(), iso = x => new Date(x).toISOString();
    // 区域：家（一戸建て）が6軒以上ある、ふつうの区域を1つ
    const t = D().territories.find(x => !x.dummy && !isSpecial(x) && okPoly(x.polygon) && housesOf(x.id).filter(h => h.type !== 'apt' && !(h.units && h.units.length)).length >= 6);
    const hs = housesOf(t.id).filter(h => h.type !== 'apt' && !(h.units && h.units.length)).slice(0, 6);
    // 留守宅カードの段階：20日前に受け取り、1回目を2日前に終えて留守宅カードにして返した（だれも持っていない）
    Object.assign(t, { holder: null, lentAt: null, group: null, returnedAt: iso(now - 2 * DAY), awayPoolAt: iso(now - 2 * DAY), lastLentAt: iso(now - 20 * DAY), lastFirstAt: iso(now - 2 * DAY), completedAt: iso(now - 300 * DAY), lend: 'open' });
    delete t.lastRoundFrom; delete t.focus; delete t.extStop;
    D().awayCards = [];
    const hids = new Set(hs.map(h => h.id));
    D().visits = D().visits.filter(v => !hids.has(v.houseId));
    // 1回目：6軒とも平日の昼に留守（19日前）
    const d1 = new Date(now - 19 * DAY); while (d1.getDay() === 0 || d1.getDay() === 6) d1.setDate(d1.getDate() - 1); d1.setHours(13, 0, 0, 0);
    hs.forEach((h, i) => D().visits.push({ id: 'vri' + i, houseId: h.id, unit: '', result: 'away', at: iso(d1.getTime() + i * 60000), by: D().users[0].id }));
    D().settings.awayCardMax = 2; // 1枚2軒まで（残りの家が、ほかのカードの候補として残る形）
    D().settings.awayMax = 3;
    D().settings.extOn = 1;
    if (typeof buildIndex === 'function') buildIndex();
    Store.save(); renderAll();
    const us = D().users.filter(u => u.active !== false);
    return { tid: t.id, no: t.no, a: us[0].id, b: us[1].id, adm: (us.find(u => u.role === 'admin') || us[0]).id };
  }, { simple: !!simple });
  return { pg, ctx, errs, info };
}
const asUser = (pg, uid) => pg.evaluate(uid => { D().currentUser = uid; Store.save(); renderAll(); }, uid);
const sugg = (pg, tid) => pg.evaluate(tid => awaySuggestions(me().id, SLOTS).filter(x => x.t.id === tid).map(x => x.slot + ':' + x.keys.length), tid);
const cardsOn = (pg, tid) => pg.evaluate(tid => activeCards().filter(c => c.terrId === tid).map(c => c.by + ':' + c.slot + ':' + c.keys.length), tid);
const toastTxt = pg => pg.evaluate(() => { const e = document.querySelector('#toast'); return e ? e.textContent.trim() : ''; });
const pickHas = (pg, tid) => pg.evaluate(tid => { openAwayPick(false); const m = document.querySelector('#sheet #apMore'); if (m) m.click(); return [...document.querySelectorAll('#sheet [data-awaytake2]')].some(x => x.dataset.awaytake2 === tid); }, tid);
const close = pg => pg.evaluate(() => { if (typeof closeSheet === 'function') closeSheet(); });

for (const [w, simple] of [[390, false], [1280, false], [390, true]]) {
  const tag = `${w}px・${simple ? 'かんたん' : 'くわしい'}`;
  const { pg, ctx, errs, info } = await page(w, simple);
  const { tid, no, a, b: bb } = info;
  // A さんが受け取る
  await asUser(pg, a);
  const sa0 = await sugg(pg, tid);
  ok(sa0.length >= 1, `${tag}：（前提）受け取る前は、区域${no}の留守宅カードが候補に出る（2026.13.190 から区域ごとに1行）`, sa0);
  ok(await pickHas(pg, tid), `${tag}：（前提）受け取る前は、「留守宅カードをえらぶ」の画面に区域${no}が出る`, null);
  await close(pg);
  const slot0 = sa0[0].split(':')[0];
  await pg.evaluate(([tid, slot]) => { takeAwayCardNow(tid, slot, false); closeSheet && closeSheet(); }, [tid, slot0]);
  ok((await cardsOn(pg, tid)).length === 1, `${tag}：A さんが区域${no}の留守宅カードを受け取れる`, await cardsOn(pg, tid));
  // A さん本人の一覧：同じ区域のほかの時間帯は出ない
  ok((await sugg(pg, tid)).length === 0, `${tag}：受け取った本人の一覧に、同じ区域のほかの時間帯のカードは出ない`, await sugg(pg, tid));
  // B さん
  await asUser(pg, bb);
  ok((await sugg(pg, tid)).length === 0, `${tag}：ほかの人（B さん）の一覧に、同じ区域のカードは出ない（残りの家・ほかの時間帯でも）`, await sugg(pg, tid));
  ok(!(await pickHas(pg, tid)), `${tag}：B さんの「留守宅カードをえらぶ」の画面にも出ない`, null);
  await close(pg);
  const otherSlot = SLOTS_OF(slot0);
  await pg.evaluate(([tid, slot]) => takeAwayCardNow(tid, slot, false), [tid, otherSlot]);
  ok((await cardsOn(pg, tid)).length === 1, `${tag}：B さんが区域${no}を受け取ろうとしても、2枚目はできない`, await cardsOn(pg, tid));
  ok(/区域.*の留守宅カードは、ほかの人が受け取っています/.test(await toastTxt(pg)), `${tag}：B さんには「ほかの人が受け取っています」と出る`, await toastTxt(pg));
  // A さんが同じ区域の2枚目を受け取ろうとしたとき
  await asUser(pg, a);
  await pg.evaluate(([tid, slot]) => takeAwayCardNow(tid, slot, false), [tid, otherSlot]);
  ok((await cardsOn(pg, tid)).length === 1 && /あなたがもう受け取っています/.test(await toastTxt(pg)), `${tag}：A さん本人の2枚目もできず、「あなたがもう受け取っています」と出る`, [await cardsOn(pg, tid), await toastTxt(pg)]);
  // A さんが返すと、B さんが受け取れる
  await pg.evaluate(tid => { const c = activeCards().find(x => x.terrId === tid); commit('返した', () => { c.endedAt = new Date().toISOString(); }); }, tid);
  await asUser(pg, bb);
  const sb = await sugg(pg, tid);
  ok(sb.length >= 1, `${tag}：A さんが返したあとは、B さんの一覧に出る`, sb);
  await pg.evaluate(([tid, slot]) => { takeAwayCardNow(tid, slot, false); closeSheet && closeSheet(); }, [tid, sb[0].split(':')[0]]);
  ok((await cardsOn(pg, tid)).length === 1 && (await cardsOn(pg, tid))[0].startsWith(bb + ':'), `${tag}：B さんが受け取れる（1枚だけ）`, await cardsOn(pg, tid));
  // 見本（検証用のダミー）のカードは数えない
  await pg.evaluate(tid => { const c = activeCards().find(x => x.terrId === tid); commit('返した', () => { c.endedAt = new Date().toISOString(); }); }, tid);
  await pg.evaluate(([tid, a]) => {
    const it = (unmetIndex().get(tid) || []).slice(0, 1).map(x => x.k);
    D().awayCards.push({ id: 'cdum1', terrId: tid, slot: SLOTS[0], by: a, at: new Date().toISOString(), expiresAt: new Date(Date.now() + 5 * 864e5).toISOString(), keys: it, dummy: true, dv: [] });
    Store.save(); renderAll();
  }, [tid, a]);
  ok((await sugg(pg, tid)).length >= 1, `${tag}：見本（検証用のダミー）のカードがあっても、その区域のカードは出る（今までどおり）`, await sugg(pg, tid));
  ok(errs.length === 0, `${tag}：画面のエラーなし`, errs);
  await ctx.close();
}

// スペイン語：断ったときの文が訳される
{
  const { pg, ctx, errs, info } = await page(390, false, 'es');
  const { tid, a, b: bb } = info;
  await asUser(pg, a);
  const s0 = await sugg(pg, tid);
  await pg.evaluate(([tid, slot]) => { takeAwayCardNow(tid, slot, false); closeSheet && closeSheet(); }, [tid, s0[0].split(':')[0]]);
  await asUser(pg, bb);
  await pg.evaluate(([tid, slot]) => takeAwayCardNow(tid, slot, false), [tid, s0[0].split(':')[0]]);
  await pg.waitForTimeout(200);
  const t1 = await toastTxt(pg);
  ok(/otra persona/i.test(t1) && !/[぀-ヿ]/.test(t1), 'スペイン語：「ほかの人が受け取っています」が訳される', t1);
  await asUser(pg, a);
  await pg.evaluate(([tid, slot]) => takeAwayCardNow(tid, slot, false), [tid, s0[0].split(':')[0]]);
  await pg.waitForTimeout(200);
  const t2 = await toastTxt(pg);
  ok(/ya recibió/i.test(t2) && !/[぀-ヿ]/.test(t2), 'スペイン語：「もう受け取っています」が訳される', t2);
  { const miss = await pg.evaluate(() => { const es = (window.KUIKI_I18N || {}).es || {}; const it = CHANGELOG.find(c => c.v === APP_VERSION && !c.role); return [it ? it.items[0][1] : '(なし)', 'この区域のあなたの留守宅カードも、返すと終わります。', '担当者のこの区域の留守宅カードも、返すと終わります。', '担当者が持っている、その区域の留守宅カード（{0}枚）は終わります。'].filter(k => !es[k]); });
    ok(!miss.length, 'スペイン語：変更の一覧の1行・返す画面の知らせの訳がある', miss); }
  ok(errs.length === 0, 'スペイン語：画面のエラーなし', errs);
  await ctx.close();
}

// 自分の区域の留守宅カードを持ったまま、区域を「留守宅カードにして返す」と、そのカードは終わる（ほかの人が受け取れる・独立監査 M1-③）
{
  const { pg, ctx, errs, info } = await page(390, false);
  const { tid, no, a, b: bb } = info;
  await asUser(pg, a);
  await pg.evaluate(([tid, a]) => {
    const t = terrById(tid), DAY = 864e5, iso = x => new Date(x).toISOString();
    Object.assign(t, { holder: a, lentAt: iso(Date.now() - 20 * DAY), firstDoneAt: iso(Date.now() - 2 * DAY), firstDonePct: 100 });
    delete t.awayPoolAt; delete t.poolRetId; delete t.returnedAt;
    Store.save(); renderAll();
  }, [tid, a]);
  const own = await sugg(pg, tid);
  ok(own.length >= 1, `自分の区域：（前提）持っている本人には、自分の区域の留守宅カードが出る`, own);
  await pg.evaluate(([tid, slot]) => { takeAwayCardNow(tid, slot, false); try { closeSheet(); } catch (e) { /* */ } }, [tid, own[0].split(':')[0]]);
  ok((await cardsOn(pg, tid)).length === 1, '自分の区域：（前提）本人が自分の区域の留守宅カードを受け取る', await cardsOn(pg, tid));
  // 直す前にできてしまった形：同じ区域の B さんのカード（前から）と、ほかの区域の A さんのカード
  await pg.evaluate(([tid, a, bb]) => {
    const other = D().territories.find(x => x.id !== tid && !x.dummy && !isSpecial(x)), iso = x => new Date(x).toISOString(), exp = iso(Date.now() + 5 * 864e5);
    D().awayCards.push({ id: 'cLegacyB', terrId: tid, slot: SLOTS[1], by: bb, at: iso(Date.now() - 864e5), expiresAt: exp, keys: [] });
    D().awayCards.push({ id: 'cOtherA', terrId: other.id, slot: SLOTS[2], by: a, at: iso(Date.now() - 864e5), expiresAt: exp, keys: [] });
    Store.save(); renderAll();
  }, [tid, a, bb]);
  { const note = await pg.evaluate(tid => { openReturnSheet(tid); const S = document.querySelector('#sheet'); return S ? S.textContent : ''; }, tid);
    ok(/この区域のあなたの留守宅カードも、返すと終わります/.test(note), '自分の区域：返す画面に「この区域のあなたの留守宅カードも、返すと終わります」と出る', note.slice(0, 200));
    await close(pg); }
  await pg.evaluate(tid => poolReturn(tid, true), tid);
  const st = await pg.evaluate(([tid, a]) => { const t = terrById(tid); return { pool: !!t.awayPoolAt, holder: t.holder || null, mineLive: activeCards().filter(c => c.terrId === tid && c.by === a).length,
    legacyB: !D().awayCards.find(c => c.id === 'cLegacyB').endedAt, otherA: !D().awayCards.find(c => c.id === 'cOtherA').endedAt }; }, [tid, a]);
  ok(st.pool && !st.holder && st.mineLive === 0, '自分の区域：「留守宅カードにして返す」と、本人のその区域の留守宅カードも終わる', st);
  ok(st.legacyB && st.otherA, '自分の区域：ほかの人のカード・ほかの区域の本人のカードは終えない', st);
  await pg.evaluate(() => { D().awayCards.forEach(c => { if (c.id === 'cLegacyB') c.endedAt = new Date().toISOString(); }); Store.save(); renderAll(); });
  await asUser(pg, bb);
  ok((await sugg(pg, tid)).length >= 1, '自分の区域：返したあとは、ほかの人の一覧にその区域の留守宅カードが出る', await sugg(pg, tid));
  // 正式に返す（finishTerr）・係の担当交代（recordHandover）でも、本人のその区域のカードは終わる
  for (const how of ['finish', 'handover', 'unlend']) {
    await asUser(pg, a);
    await pg.evaluate(([tid, a]) => {
      const t = terrById(tid), DAY = 864e5, iso = x => new Date(x).toISOString();
      Object.assign(t, { holder: a, lentAt: iso(Date.now() - 20 * DAY), firstDoneAt: iso(Date.now() - 2 * DAY), firstDonePct: 100 });
      delete t.awayPoolAt; delete t.poolRetId; delete t.returnedAt;
      D().awayCards.forEach(c => { if (c.terrId === tid && !c.endedAt) c.endedAt = new Date().toISOString(); });
      D().awayCards.push({ id: 'cOwn' + Date.now(), terrId: tid, slot: SLOTS[0], by: a, at: iso(Date.now() - 3600000), expiresAt: iso(Date.now() + 5 * DAY), keys: [] });
      Store.save(); renderAll();
    }, [tid, a]);
    await pg.evaluate(([tid, how, bb]) => {
      if (how === 'finish') return finishTerr(tid, true);
      if (how === 'unlend') { commit('貸し出しをなかったことに', () => s13UnLend(terrById(tid))); return; }
      commit('担当を変えた', () => { const t = terrById(tid), now = new Date().toISOString(); recordHandover(t, now); t.holder = bb; t.lentAt = now; });
    }, [tid, how, bb]);
    await pg.waitForTimeout(200);
    const live = await pg.evaluate(([tid, a]) => activeCards().filter(c => c.terrId === tid && c.by === a).length, [tid, a]);
    ok(live === 0, `自分の区域：${{ finish: '正式に返す', handover: '係の担当交代', unlend: 'S-13 の「貸し出しをなかったことにする」' }[how]}でも、前の担当者のその区域の留守宅カードは終わる`, live);
  }
  ok(errs.length === 0, '自分の区域：画面のエラーなし', errs);
  await ctx.close();
}
// サーバーが「区域ごとに1枚」で断ったときの文（ほぼ同時に先に受け取られた）の訳。断られる流れそのものは auto の tests/e2e/rusu-ichimai.e2e.js で確かめる
for (const lang of ['ja', 'es']) {
  const { pg, ctx, errs, info } = await page(390, false, lang);
  await pg.evaluate(no => toast(`区域${no}の留守宅カードは、先に受け取られていました。元の状態にもどしました`), info.no);
  await pg.waitForTimeout(200);
  const tt = await toastTxt(pg);
  ok(lang === 'ja' ? /先に受け取られていました/.test(tt) : (/ya había sido recibida/.test(tt) && !/[぀-ヿ]/.test(tt)), `${lang}：「先に受け取られていました」の文（スペイン語は訳される）`, tt);
  ok(errs.length === 0, `${lang}：画面のエラーなし`, errs);
  await ctx.close();
}

function SLOTS_OF(s) { const all = ['平日・朝', '平日・昼', '平日・夕方', '平日・夜', '土日・朝', '土日・昼', '土日・夕方', '土日・夜']; return all.find(x => x !== s) || s; }

await b.close();
console.log(ng ? `NG ${ng}件` : 'すべて OK');
process.exit(ng ? 1 : 0);
