// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/oshijun-haishi-test.mjs [ポート]
// 2026.13.188：地図の「おすすめ順」（番号つきの回る順）をなくし、自分の区域はいつも「進み具合」で出す（R A さん・2026-12-04）。
// 「?」（区域のようす）の切りかえ・「おすすめの一覧」、区域カードの「番号順に回れます」、設定の「自分の区域を回るときの表示」をなくす。
// 家のまとまりを地図で見るときの番号（おすすめタブ・KGReco.openKF）は別の機能なので残す。
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const cfg = lang => `window.KUIKI_CONFIG={apiUrl:'',lang:'${lang}',homeView:[26.18,127.68],homeZoom:16,ageData:true};`;
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0;
const ok = (c, name, got) => { if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

// 場面：試作のデータで、家のいちばん多い区域を自分の区域にする。saved：以前に「おすすめ順」を保存していた人（me().roundMode='reco'）
async function page(w, simple, lang = 'ja', saved = 'reco') {
  const ctx = await b.newContext({ viewport: { width: w, height: w > 800 ? 1180 : 844 } });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: cfg(lang) }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof openTerr === 'function' && typeof Store !== 'undefined' && Store.data && typeof renderLegend === 'function' && window.KGReco);
  const tid = await pg.evaluate(({ simple, saved }) => {
    const s = document.getElementById('splash'); if (s) s.remove();
    UI.mode = simple ? 'simple' : 'detail'; UI.hello = 'off'; UI.cReco = 'on'; applyUi(); // cReco：区域カードの「回り方の案内」（前の「今のおすすめ」）を出す
    const hl = document.getElementById('hello'); if (hl) hl.remove();
    const nw = document.getElementById('news'); if (nw) nw.hidden = true;
    const d = D(), u = me();
    const t = d.territories.filter(x => !x.dummy && !isSpecial(x) && okPoly(x.polygon)).map(x => ({ x, n: housesOf(x.id).length })).sort((a, b) => b.n - a.n)[0].x;
    d.territories.forEach(x => { if (x.holder === u.id) { delete x.holder; delete x.lentAt; } });
    delete t.group; delete t.awayPoolAt; t.holder = u.id; t.lentAt = new Date(Date.now() - 86400000).toISOString();
    if (saved) u.roundMode = saved; else delete u.roundMode;
    Store.save(); renderAll();
    return t.id;
  }, { simple: !!simple, saved });
  return { pg, ctx, errs, tid };
}
const legend = pg => pg.evaluate(() => { const e = document.getElementById('legendInfo'); return e ? e.innerHTML : ''; });

for (const [w, simple, saved] of [[390, false, 'reco'], [1280, false, 'reco'], [390, false, null], [390, true, 'reco']]) {
  const tag = `${w}px・${simple ? 'かんたん' : 'くわしい'}・${saved ? '前におすすめ順を保存' : '保存なし'}`;
  const { pg, ctx, errs, tid } = await page(w, simple, 'ja', saved);
  await pg.evaluate(tid => { closeSheet(); showView('map'); openTerr(tid); }, tid);
  await pg.waitForTimeout(800);
  await pg.evaluate(() => { map.setZoom(19); });
  await pg.waitForTimeout(600);
  await pg.evaluate(() => toggleLegend(true));
  await pg.waitForTimeout(200);
  const lg = await legend(pg);
  ok(lg.length > 0 && !/data-rmode/.test(lg) && !/おすすめ順/.test(lg), `${tag}：「?」に「おすすめ順／進み具合」の切りかえがない`, lg.slice(0, 300));
  ok(!/id="lgList"/.test(lg) && !/おすすめの一覧/.test(lg) && !/numbadge/.test(lg), `${tag}：「おすすめの一覧」・番号の札がない`, lg.slice(0, 300));
  if (!simple) { // かんたん表示の「?」は「あと○軒」の形（kantan.js・変えていない）
    ok(/まだ \d+/.test(lg) && /済み \d+/.test(lg), `${tag}：進み具合（まだ・済み）が出る`, lg.slice(0, 300));
    ok(/緑のチェックが全部の家につくと完了です/.test(lg) || /すべての家に緑のチェック/.test(lg), `${tag}：完了の説明が出る`, lg.slice(0, 300));
  } else ok(/あと/.test(lg), `${tag}：かんたん表示の「?」は今まで通り（あと○軒）`, lg.slice(0, 200));
  ok(/id="lgReturn"/.test(lg), `${tag}：「返す」は残る`, lg.slice(0, 300));
  // 印の見かたの番号の説明は、何の番号か分かる言葉に（監査 L2）
  const keysTxt = await pg.evaluate(() => { const e = document.getElementById('legendKeys'); return e ? e.textContent : ''; });
  ok(!simple ? (/回る順番（おすすめタブの「地図で見る」）/.test(keysTxt) && !/おすすめの順番/.test(keysTxt)) : !/おすすめの順番/.test(keysTxt), `${tag}：印の見かたに「おすすめの順番」がない`, keysTxt.match(/.{0,20}順番.{0,20}/g));
  const nums = await pg.evaluate(() => ({ rn: roundNums ? roundNums.size : 0, s: document.querySelectorAll('#map .leaflet-marker-pane .pin s').length, pins: document.querySelectorAll('#map .leaflet-marker-pane .pin').length, mode: roundMode() }));
  ok(nums.pins > 0 && nums.rn === 0 && nums.s === 0 && nums.mode === 'progress', `${tag}：家の印に番号を出さない（いつも進み具合）`, nums);
  // 区域カードの画面
  await pg.evaluate(() => { toggleLegend(false); showView('cards'); });
  await pg.waitForTimeout(300);
  const cards = await pg.evaluate(() => document.getElementById('view-cards').textContent);
  ok(!/番号順に回れます/.test(cards) && !/のおすすめ \d+か所/.test(cards), `${tag}：区域カードに「番号順に回れます」が出ない`, cards.match(/.{0,40}おすすめ.{0,40}/g));
  // 記録のあとの「次の家」の候補（nextCandidates。パネルそのものは以前から本番では出していない：schedule.js の showNextPanel）
  const nx = await pg.evaluate(tid => { roundTerr = tid; const h = housesOf(tid)[0]; return nextCandidates(h.id).map(x => x.why); }, tid);
  ok(nx.length > 0 && nx.every(y => y === 'まだ訪ねていない家'), `${tag}：記録のあとの「次の家」は、まだ訪ねていない家から`, nx.slice(0, 3));
  // 設定（歯車）の地図のページ（くわしい表示だけ目次がある）
  if (!simple) {
    const st = await pg.evaluate(async () => {
      openUiSheet();
      await new Promise(r => setTimeout(r, 200));
      const btn = [...document.querySelectorAll('#sheet button')].find(x => /^地図/.test(x.textContent.trim()));
      if (btn) btn.click();
      await new Promise(r => setTimeout(r, 300));
      return document.getElementById('sheet').textContent;
    });
    ok(/地図の印と操作/.test(st) && !/自分の区域を回るときの表示/.test(st) && !/自分の区域を回るとき/.test(st), `${tag}：設定の地図のページに「自分の区域を回るときの表示」がない`, st.slice(0, 200));
    const sh = await pg.evaluate(async () => {
      closeSheet(); openUiSheet();
      await new Promise(r => setTimeout(r, 200));
      const btn = [...document.querySelectorAll('#sheet button')].find(x => /^画面に出すもの/.test(x.textContent.trim()));
      if (btn) btn.click();
      await new Promise(r => setTimeout(r, 300));
      return document.getElementById('sheet').textContent;
    });
    ok(/回り方の案内/.test(sh) && !/今の時間帯に訪ねるとよい家の数/.test(sh), `${tag}：区域カードに出すもの「今のおすすめ」は「回り方の案内」に`, sh.slice(0, 200));
    await pg.evaluate(() => closeSheet());
  }
  ok(!errs.length, `${tag}：エラーなし`, errs);
  await ctx.close();
}

// 家のまとまりを地図で見る（おすすめタブ・KGReco.openKF）ときの番号は、今まで通り出る（別の機能）
{
  const { pg, ctx, errs } = await page(390, false, 'ja', null);
  const n = await pg.evaluate(async () => {
    const hs = D().houses.filter(h => h.terrId && h.type !== 'apt' && isFinite(h.lat) && !houseHasRec(h)).slice(0, 3);
    KGReco.openKF({ keys: hs.map(h => K(h.id, '')) });
    await new Promise(r => setTimeout(r, 700));
    map.setView([hs[0].lat, hs[0].lng], 19);
    await new Promise(r => setTimeout(r, 600));
    renderHouses();
    await new Promise(r => setTimeout(r, 300));
    const s = [...document.querySelectorAll('#map .leaflet-marker-pane .pin s')].map(e => e.textContent);
    return { rn: roundNums ? roundNums.size : 0, want: hs.length, s };
  });
  ok(n.want === 3 && n.rn === 3 && n.s.length >= 1 && n.s.every(x => /^[123]$/.test(x)), 'おすすめ：家のまとまりを地図で見ると、家の印に番号（1〜3）が付いたまま', n);
  // 変更の一覧には出て、起動時のお知らせには出ない
  const cl = await pg.evaluate(() => ({ html: changelogHtml(), news: (CHANGELOG.find(c => c.v === '2026.13.188') || {}).news, ver: APP_VERSION, newer: verCmp(APP_VERSION, '2026.13.188') >= 0 }));
  // 版は 2026.13.188 か、それより後（あとの変更で版が上がっても、この確かめは変わらない・2026.13.189）
  ok(/番号が何を指すか分かりにくかった/.test(cl.html) && !cl.news && cl.newer, '変更の一覧に 2026.13.188 の1行・起動時のお知らせは出さない', { news: cl.news, ver: cl.ver });
  ok(!errs.length, 'おすすめ：エラーなし', errs);
  await ctx.close();
}

// スペイン語（くわしい）：「?」が開き、切りかえがない
{
  const { pg, ctx, errs, tid } = await page(390, false, 'es', 'reco');
  await pg.evaluate(tid => { showView('map'); openTerr(tid); }, tid);
  await pg.waitForTimeout(800);
  await pg.evaluate(() => toggleLegend(true));
  await pg.waitForTimeout(400);
  const t = await pg.evaluate(() => document.getElementById('legendInfo').innerHTML);
  ok(t.length > 0 && !/data-rmode/.test(t) && !/Orden recomendado|おすすめ順/.test(t), 'スペイン語：「?」が開き、おすすめ順の切りかえがない', t.slice(0, 200));
  const k = await pg.evaluate(() => document.getElementById('legendKeys').textContent);
  ok(/Orden para recorrer/.test(k) && !/回る順番/.test(k), 'スペイン語：印の見かたの番号の説明が訳される', k.match(/.{0,30}recorrer.{0,30}/));
  const sh = await pg.evaluate(async () => {
    closeSheet(); toggleLegend(false); openUiSheet();
    await new Promise(r => setTimeout(r, 200));
    const btn = [...document.querySelectorAll('#sheet button')].find(x => /^Qué mostrar/.test(x.textContent.trim()));
    if (btn) btn.click();
    await new Promise(r => setTimeout(r, 500));
    return document.getElementById('sheet').textContent;
  });
  ok(/Guía para recorrer/.test(sh) && !/回り方の案内|Recomendadas ahora/.test(sh), 'スペイン語：設定の「回り方の案内」が訳される', sh.slice(0, 160));
  ok(!errs.length, 'スペイン語：エラーなし', errs);
  await ctx.close();
}

await b.close();
console.log(ng ? `NG ${ng}件` : 'すべて OK');
process.exit(ng ? 1 : 0);
