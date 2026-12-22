// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/kakari-osusume-test.mjs [ポート]
// 2026.13.229：「区域係のおすすめ」にまとめる（R A さん 2026-12-22）
//   KO-1 留守宅カードをえらぶ：期限が近い留守宅カード（期限の近い順）→ 14日以上受け取られていないカード → そのほか。おすすめには「区域係のおすすめ」の札
//   KO-2 おすすめは、行ける時間に合わなくても出す（合わないふつうのカードは今までどおり出さない）
//   KO-3 期限が近いと見なす日数は係の設定 awayPinDays（0＝使わない）。設定の行で変えられる
//   KO-4 係の画面「受け取られていない留守宅カード」：期限が近いカードを先頭に「期限まであと○日・あと○軒で完了」
//   KO-5 区域のカルテで「おすすめから外す」「おすすめにもどす」。外すと一覧の上に出ない。係の行には「おすすめから外しています」
//   KO-6 だれかが受け取ったカードは出ない・グループの一覧・かんたんモードでも同じ並び・エラーなし
// 2026.13.233：留守宅カードの一覧も1区域＝1枚のカードに。「区域係のおすすめ」の札は出さない（並びでいちばん上・R A さん 2026-12-22 午後）
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const cfg = lang => `window.KUIKI_CONFIG={apiUrl:'',lang:'${lang}',homeView:[26.18,127.68],homeZoom:16,ageData:true};`;
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0;
const ok = (c, name, got) => { if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

/* 区域を4つ留守宅カードの段階にする（どれもだれも持っていない。6軒とも平日の昼に留守）
   D：期限まで10日・留守宅カードにして2日／E：期限まで25日・2日／W：期限まで265日・20日（受け取られていない）／N：期限まで65日・2日（ふつう） */
async function page(w, simple, lang = 'ja') {
  const ctx = await b.newContext({ viewport: { width: w, height: w > 800 ? 1180 : 844 } });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: cfg(lang) }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof openAwayPick === 'function' && typeof Store !== 'undefined' && Store.data && window.KM);
  const info = await pg.evaluate(({ simple }) => {
    const s = document.getElementById('splash'); if (s) s.remove();
    UI.mode = simple ? 'simple' : 'detail'; UI.hello = 'off'; applyUi();
    const hl = document.getElementById('hello'); if (hl) hl.remove();
    const nw = document.getElementById('news'); if (nw) nw.hidden = true;
    const DAY = 864e5, now = Date.now(), iso = x => new Date(x).toISOString();
    const singles = t => housesOf(t.id).filter(h => h.type !== 'apt' && !(h.units && h.units.length));
    const ts = D().territories.filter(x => !x.dummy && !isSpecial(x) && okPoly(x.polygon) && singles(x).length >= 6).slice(0, 4);
    if (ts.length < 4) return null;
    const plan = [['D', 10, 2], ['E', 25, 2], ['W', 265, 20], ['N', 65, 2]];
    const d1 = new Date(now - 25 * DAY); while (d1.getDay() === 0 || d1.getDay() === 6) d1.setDate(d1.getDate() - 1); d1.setHours(13, 0, 0, 0);
    D().awayCards = [];
    const out = {};
    ts.forEach((t, i) => {
      const [k, left, pool] = plan[i];
      Object.assign(t, { holder: null, lentAt: null, group: null, returnedAt: iso(now - pool * DAY), awayPoolAt: iso(now - pool * DAY), lastLentAt: iso(now - 40 * DAY), lastFirstAt: iso(now - pool * DAY),
        completedAt: iso(now - (365 - left) * DAY), lend: 'open' });
      delete t.lastRoundFrom; delete t.focus; delete t.extStop; delete t.paperDone; delete t.awayRecoOff;
      const hs = singles(t).slice(0, 6), hids = new Set(housesOf(t.id).map(h => h.id)); // この区域の記録は全部消して、6軒だけ作る
      D().visits = D().visits.filter(v => !hids.has(v.houseId));
      // 月〜金の5日とも、昼（13時）に留守（どの平日の昼も試した＝行ける時間「平日・昼」には合わない）
      for (let wd = 0, d = new Date(d1); wd < 5; d.setDate(d.getDate() - 1)) {
        if (d.getDay() === 0 || d.getDay() === 6) continue;
        hs.forEach((h, j) => D().visits.push({ id: `vko${i}_${j}_${wd}`, houseId: h.id, unit: '', result: 'away', at: iso(d.getTime() + j * 60000), by: D().users[0].id }));
        wd++;
      }
      out[k] = { id: t.id, no: t.no };
    });
    (D().s13 || []).forEach(x => { if (ts.some(t => t.id === x.terrId)) x.c = ''; });
    D().returns = (D().returns || []).filter(r => !ts.some(t => t.id === r.terrId)); // 巡回の始まりを lastLentAt（40日前）にそろえる
    Object.assign(D().settings, { awayCap: 15, awayMax: 3, extOn: 1, awayNoRepeat: 1, awayRecentDays: 0, awayPinDays: 60, groupOn: 1 });
    const u = me(); u.role = 'admin'; u.group = 'グループA'; u.overseer = true;
    u.slots = [slotOf(d1)]; // 6軒とも試した時間帯だけ（ふつうのカードは合わない）
    if (typeof buildIndex === 'function') buildIndex();
    KM.memoClear && KM.memoClear();
    Store.save(); renderAll();
    return { T: out, slot: u.slots[0] };
  }, { simple: !!simple });
  return { pg, ctx, errs, info };
}
const pick = (pg, grp) => pg.evaluate(grp => {
  closeSheet(); openAwayPick(grp);
  const m = document.querySelector('#sheet #apMore'); if (m) m.click();
  return [...document.querySelectorAll('#sheet article')].filter(a => a.querySelector('[data-awaytake2]')).map(a => ({ id: a.querySelector('[data-awaytake2]').dataset.awaytake2, reco: /区域係のおすすめ/.test(a.textContent) }));
}, grp);
const todayRow = pg => pg.evaluate(async () => {
  closeSheet(); showView('admin'); renderAdmin(); paintToday();
  await new Promise(r => setTimeout(r, 300));
  const e = document.getElementById('adToday'); const t = e ? e.textContent.replace(/\s+/g, ' ') : '';
  const i = t.indexOf('受け取られていない留守宅カード'); return i < 0 ? '' : t.slice(i, i + 400);
});
const memoClear = pg => pg.evaluate(() => { KM.memoClear && KM.memoClear(); if (typeof buildIndex === 'function') buildIndex(); });

for (const [w, simple] of [[390, false], [1280, false], [390, true]]) {
  const tag = `${w}px・${simple ? 'かんたん' : 'くわしい'}`;
  const { pg, ctx, errs, info } = await page(w, simple);
  if (!info) { ok(false, `${tag}：（前提）家が6軒以上の区域が4つある`, null); await ctx.close(); continue; }
  const T = info.T, id = k => T[k].id;
  // KO-1・KO-2
  let l = await pick(pg, false);
  ok(l.length >= 3 && l[0].id === id('D') && l[1].id === id('E') && l[2].id === id('W'), `${tag}：KO-1 期限まで10日→25日→受け取られていない20日の順でいちばん上`, l);
  ok(l.every(x => !x.reco), `${tag}：KO-1 札は出さない（2026.13.233）`, l.slice(0, 3));
  ok(!l.some(x => x.id === id('N')), `${tag}：KO-2 行ける時間に合わないふつうのカード（N）は出ない`, l);
  const look = await pg.evaluate(() => { const a = [...document.querySelectorAll('#sheet article.pick')]; return { n: a.length, card: a.every(x => x.classList.contains('rqc') && x.closest('.rqlist') && x.querySelector('.rqh .stamp') && x.querySelector('.rqf [data-awaytake2]') && x.querySelector('details.kp-more')), tag: !!document.querySelector('#sheet .kreco,#sheet .focustag') }; });
  ok(look.n >= 3 && look.card && !look.tag, `${tag}：KO-6 1区域＝1枚のカード（番号の枠・区切りの下に受け取る・くわしく）・札なし`, look);
  // 行ける時間を全部にすると、N も出る（札なし・おすすめの下）
  await pg.evaluate(() => { me().slots = SLOTS.slice(); Store.save(); });
  l = await pick(pg, false);
  const iN = l.findIndex(x => x.id === id('N'));
  ok(iN >= 3 && !l[iN].reco && l[0].id === id('D'), `${tag}：KO-2 時間が合えば N も出る（札なし・おすすめより下）`, l);
  await pg.evaluate(slot => { me().slots = [slot]; Store.save(); }, info.slot);
  // KO-3 設定
  await pg.evaluate(() => { D().settings.awayPinDays = 0; Store.save(); });
  l = await pick(pg, false);
  ok(l.length === 1 && l[0].id === id('W'), `${tag}：KO-3 awayPinDays=0 なら期限ではおすすめにしない（受け取られていない W だけ）`, l);
  await pg.evaluate(() => { D().settings.awayPinDays = 20; Store.save(); });
  l = await pick(pg, false);
  ok(l.map(x => x.id).join() === [id('D'), id('W')].join(), `${tag}：KO-3 awayPinDays=20 なら期限まで10日の D だけが期限のおすすめ`, l);
  await pg.evaluate(() => { D().settings.awayPinDays = 60; Store.save(); });
  // KO-4 係の画面
  const row = await todayRow(pg);
  ok(/受け取られていない留守宅カード\s*3区域/.test(row), `${tag}：KO-4 係の行は3区域（期限が近い2つ＋受け取られていない1つ）`, row);
  const pD = row.indexOf(`区域${T.D.no}（期限まであと10日・あと`), pE = row.indexOf(`区域${T.E.no}（期限まであと25日・あと`), pW = row.indexOf(`区域${T.W.no}（20日）`);
  ok(pD >= 0 && pE > pD && pW > pE && /軒で完了/.test(row), `${tag}：KO-4 期限の近い順に「期限まであと○日・あと○軒で完了」、そのあとに受け取られていない日数`, row);
  // KO-5 カルテで外す
  const kt = await pg.evaluate(tid => { const b = document.querySelector(`#adToday [data-tkarte="${tid}"]`); if (!b) return 'no-btn'; b.click(); return document.getElementById('sheet').textContent.replace(/\s+/g, ' '); }, id('D'));
  ok(/区域係のおすすめ」として、一覧のいちばん上に出しています（自動・期限まであと10日）/.test(kt), `${tag}：KO-5 カルテに自動のおすすめの行`, kt.slice(0, 200));
  const off = await pg.evaluate(tid => { const b = document.querySelector('#sheet [data-recooff]'); if (!b) return null; b.click(); return terrById(tid).awayRecoOff; }, id('D'));
  ok(off && off === (await pg.evaluate(tid => terrById(tid).awayPoolAt, id('D'))), `${tag}：KO-5 「おすすめから外す」で awayRecoOff に留守宅カードの日時が入る`, off);
  const kt2 = await pg.evaluate(() => document.getElementById('sheet').textContent.replace(/\s+/g, ' '));
  ok(/区域係のおすすめ」から外しています/.test(kt2) && /おすすめにもどす/.test(kt2), `${tag}：KO-5 外したあとのカルテ`, kt2.slice(0, 200));
  l = await pick(pg, false);
  ok(!l.some(x => x.id === id('D')) && l[0].id === id('E'), `${tag}：KO-5 外したカードは一覧の上に出ない（行ける時間に合わないので出ない）`, l);
  const row2 = await todayRow(pg);
  ok(row2.includes(`区域${T.D.no}（期限まであと10日`) && /おすすめから外しています/.test(row2), `${tag}：KO-5 係の行に「おすすめから外しています」`, row2);
  await pg.evaluate(tid => { const b = document.querySelector(`#adToday [data-tkarte="${tid}"]`); if (b) b.click(); const c = document.querySelector('#sheet [data-recoon]'); if (c) c.click(); }, id('D'));
  ok(await pg.evaluate(tid => !terrById(tid).awayRecoOff, id('D')), `${tag}：KO-5 「おすすめにもどす」で印が消える`, null);
  l = await pick(pg, false);
  ok(l[0] && l[0].id === id('D'), `${tag}：KO-5 もどすと、また一番上`, l);
  // KO-6 だれかが受け取ったら出ない
  await pg.evaluate(tid => { const u = D().users.find(x => x !== me()); D().awayCards.push({ id: 'cko', terrId: tid, slot: SLOTS[0], by: u.id, at: new Date().toISOString(), expiresAt: new Date(Date.now() + 7 * 864e5).toISOString(), keys: [], all: 1 }); Store.save(); }, id('D'));
  await memoClear(pg);
  l = await pick(pg, false);
  ok(!l.some(x => x.id === id('D')), `${tag}：KO-6 だれかが受け取ったカードは出ない`, l);
  await pg.evaluate(() => { D().awayCards = D().awayCards.filter(c => c.id !== 'cko'); Store.save(); });
  await memoClear(pg);
  // KO-6 グループ
  const g = await pick(pg, true);
  ok(g.length >= 3 && g[0].id === id('D') && !g[0].reco, `${tag}：KO-6 グループの留守宅カードの一覧でも、おすすめがいちばん上（札なし）`, g);
  ok(!errs.length, `${tag}：エラーなし`, errs);
  await ctx.close();
}

// 設定の行（KO-3）：区域の決まりにあり、＋で10日ふえる
{
  const { pg, ctx, errs, info } = await page(1280, false);
  const r = await pg.evaluate(async () => {
    showView('admin'); renderAdmin();
    const tabs = [...document.querySelectorAll('[data-atab],[data-apane]')];
    const btn = document.querySelector('[data-atab="set"]'); if (btn) btn.click();
    renderAdmin();
    await new Promise(r => setTimeout(r, 300));
    const row = document.querySelector('.setrow[data-hk="awayPinDays"]');
    if (!row) return { has: false };
    const before = row.querySelector('output').textContent;
    row.querySelector('[data-kset="awayPinDays"][data-d="10"]').click();
    await new Promise(r => setTimeout(r, 200));
    return { has: true, before, after: D().settings.awayPinDays, txt: row.textContent.replace(/\s+/g, ' ') };
  });
  ok(r.has && r.before === '期限まで60日' && r.after === 70, 'KO-3 設定の行があり、＋で70日になる', r);
  ok(!errs.length, '設定：エラーなし', errs);
  await ctx.close();
}

// スペイン語：札と変更の一覧
{
  const { pg, ctx, errs, info } = await page(390, false, 'es');
  if (info) {
    await pick(pg, false);
    const t = await pg.evaluate(() => [...document.querySelectorAll('#sheet .rqlist')].map(e => { const c = e.cloneNode(true); c.querySelectorAll('.rqnm[data-notr]').forEach(x => x.remove()); return c.textContent; }).join(' ')); // 区域の名前（データ）は訳さない
    ok(!!t && !/[ぁ-んァ-ヶ一-龠]/.test(t), 'スペイン語：留守宅カードの一覧のカードの文字が訳される', (t.match(/.{0,30}[ぁ-んァ-ヶ一-龠].{0,30}/) || [t.slice(0, 200)])[0]);
  }
  ok(!errs.length, 'スペイン語：エラーなし', errs);
  await ctx.close();
}
await b.close();
console.log(ng ? `NG ${ng}件` : 'すべて OK');
process.exit(ng ? 1 : 0);
