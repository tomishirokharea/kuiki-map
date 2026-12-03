// 使い方：リポジトリの上で python3 -m http.server 8766 を動かしてから  node tools/owari-hikari-test.mjs http://localhost:8766
// 「追加を終わる」をほのかに光らせる（2026.13.185・2026-12-04）。光の色をオレンジに（2026.13.186・見本 C に決定）
// ・1軒でも足すか消したら、「追加を終わる」（開いた帯・小さくした帯の2つとも）のまわりに、薄い光のふちがゆっくり浮かんでは消える
// ・始めたときは光らない。終わって次に始めたときも光らない。消したのを取り消して0にもどれば止まる
// ・動きを減らす設定の人には、動かさずにオレンジのふちだけ（はっきり見える濃さ）
// 光っているところの画面写真：/tmp/owari-hikari-*.png
import { chromium } from 'playwright';
const DARK = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPQMNAAAAEEAIGeJKDrAAAAAElFTkSuQmCC', 'base64'); // 暗い写真のかわり（1点の濃い色）
const TILE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/58BAwAI/AL+hc2rNAAAAABJRU5ErkJggg==', 'base64');
const ROOT = process.argv[2] || 'http://localhost:8766';
const b = await chromium.launch({ channel: 'chrome' });
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK  ' : 'NG  ') + m); if (!c) fails++; };

async function open(opt = {}) {
  const ctx = await b.newContext({ viewport: opt.land ? { width: 844, height: 390 } : { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: true, isMobile: true, reducedMotion: opt.reduce ? 'reduce' : 'no-preference' });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => { const u = r.request().url();
    if (/script\.google/.test(u)) return r.abort();
    if (/gsi\.go\.jp/.test(u) && /\.(png|jpg)/.test(u)) return r.fulfill({ status: 200, contentType: 'image/png', body: /\.jpg/.test(u) ? DARK : TILE }); // 写真（jpg）は暗く
    if (/gsi\.go\.jp|fonts\.g|open-meteo/.test(u)) return r.abort();
    return r.continue(); });
  await pg.goto(ROOT + '/index.html?renshu=1&c=kaitaku');
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && document.querySelector('#homeDouga'));
  await pg.waitForTimeout(1200);
  await pg.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); window.ask = async () => true; });
  await pg.evaluate(() => { UI.mode = 'detail'; uiSave(); applyUi(); });
  await pg.evaluate(() => takeTerr('t3'));
  await pg.waitForTimeout(400);
  const tid = await pg.evaluate(() => D().territories.find(t => t.holder === me().id).id);
  await pg.evaluate(t => openTerr(t), tid); await pg.waitForTimeout(1500);
  return { ctx, pg, errs, tid };
}
// ボタンの ::after（光のふち）のようす
const glow = (pg, sel) => pg.evaluate(sel => {
  const el = document.querySelector(sel); if (!el) return null;
  const s = getComputedStyle(el, '::after'), r = el.getBoundingClientRect();
  return { name: s.animationName, dur: s.animationDuration, ease: s.animationTimingFunction, iter: s.animationIterationCount,
    op: s.opacity, shadow: s.boxShadow, pe: s.pointerEvents, content: s.content, visible: r.width > 0 && !el.closest('[hidden]') };
}, sel);
// アニメーションのいちばん濃いところ（50%）の opacity
const peak = (pg, sel) => pg.evaluate(sel => {
  const el = document.querySelector(sel);
  const a = el.getAnimations({ subtree: true }).find(x => x.animationName === 'endGlow');
  if (!a) return null;
  a.pause(); a.currentTime = a.effect.getComputedTiming().duration / 2;
  const v = getComputedStyle(el, '::after').opacity; return Number(v);
}, sel);
const resume = (pg, sel) => pg.evaluate(sel => { const el = document.querySelector(sel); el.getAnimations({ subtree: true }).forEach(a => a.play()); }, sel);
const nudged = pg => pg.evaluate(() => document.getElementById('addBar').classList.contains('nudge'));

// 区域の中で、家の印から遠い点
async function freeSpot(pg, tid) {
  return pg.evaluate(t => { const tt = terrById(t); const la = tt.polygon.map(p => p[0]), ln = tt.polygon.map(p => p[1]);
    const hs = D().houses.filter(h => h.terrId === t); let best = null, bd = -1;
    for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const a = Math.min(...la) + (Math.max(...la) - Math.min(...la)) * i / 12, o = Math.min(...ln) + (Math.max(...ln) - Math.min(...ln)) * j / 12;
      if (terrOf(a, o) !== t) continue;
      const d = Math.min(...hs.map(h => Math.hypot(h.lat - a, h.lng - o))); if (d > bd) { bd = d; best = [a, o]; } }
    return best; }, tid);
}

/* 1. 足す → 光る（開いた帯・小さくした帯）→ 終わる → 次は光らない */
{
  const { ctx, pg, errs, tid } = await open();
  await pg.evaluate(() => document.getElementById('btnAdd').click()); await pg.waitForTimeout(500);
  ok(!(await nudged(pg)), '始めたときは光らない');
  const g0 = await glow(pg, '#addCancel');
  ok(g0 && g0.name === 'none', '始めたときの「追加を終わる」に動きがない（' + (g0 && g0.name) + '）');
  const ll = await freeSpot(pg, tid);
  await pg.evaluate(ll => { map.setView(L.latLng(ll[0], ll[1]), 19, { animate: false }); }, ll); await pg.waitForTimeout(700);
  const n0 = await pg.evaluate(() => D().houses.length);
  await pg.evaluate(ll => addAt(L.latLng(ll[0], ll[1])), ll); await pg.waitForTimeout(600);
  const n1 = await pg.evaluate(() => D().houses.length);
  ok(n1 === n0 + 1, `家が1軒増えた（${n0}→${n1}）`);
  ok(await nudged(pg), '1軒足すと、帯に光る印が付く');
  const g1 = await glow(pg, '#addCancel');
  ok(g1 && g1.name === 'endGlow', '開いた帯の「追加を終わる」が光る（' + (g1 && g1.name) + '）');
  ok(g1 && parseFloat(g1.dur) >= 2.5 && parseFloat(g1.dur) <= 4, 'ゆっくり（1回 ' + (g1 && g1.dur) + '）');
  ok(g1 && /ease-in-out/.test(g1.ease) && g1.iter === 'infinite', 'なめらかに、くり返す（' + (g1 && g1.ease) + '・' + (g1 && g1.iter) + '）');
  ok(g1 && g1.pe === 'none', '光のふちは、押すじゃまをしない（pointer-events ' + (g1 && g1.pe) + '）');
  const p1 = await peak(pg, '#addCancel');
  ok(p1 !== null && p1 >= 0.8 && p1 <= 0.95, 'いちばん濃いときは、見本 C と同じ濃さ（opacity ' + p1 + '）');
  ok(/rgb\(249, 115, 22\)/.test(g1.shadow) && /rgb\(253, 186, 116\)/.test(g1.shadow), '光はオレンジ（見本 C の色）');
  await pg.screenshot({ path: '/tmp/owari-hikari-hiraita.png', clip: { x: 0, y: 220, width: 390, height: 260 } }); // 開いた帯の「追加を終わる」が入る高さ
  await resume(pg, '#addCancel');
  // 小さくする
  await pg.evaluate(() => setAddFold(true)); await pg.waitForTimeout(300);
  const g2 = await glow(pg, '#addEndMini');
  ok(g2 && g2.visible && g2.name === 'endGlow', '小さくした帯の「追加を終わる」も光る（' + (g2 && g2.name) + '）');
  const p2 = await peak(pg, '#addEndMini');
  ok(p2 !== null && p2 >= 0.8 && p2 <= 0.95, '小さくした帯でも、いちばん濃いときは見本 C と同じ濃さ（opacity ' + p2 + '）');
  await pg.screenshot({ path: '/tmp/owari-hikari-chiisai.png', clip: { x: 0, y: 0, width: 390, height: 200 } });
  await resume(pg, '#addEndMini');
  // 「追加を終わる」はふつうに押せる（光のふちの上でも）
  const bx = await pg.evaluate(() => { const r = document.getElementById('addEndMini').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const top = await pg.evaluate(p => { const e = document.elementFromPoint(p.x, p.y); return e && e.id; }, bx);
  ok(top === 'addEndMini', 'ボタンの真ん中を押すと、ボタンに届く（' + top + '）');
  await pg.mouse.click(bx.x, bx.y); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => mode === 'normal' && document.getElementById('addBar').hidden), '「追加を終わる」で、追加が終わる');
  // 次に始める
  await pg.evaluate(() => document.getElementById('btnAdd').click()); await pg.waitForTimeout(500);
  ok(!(await nudged(pg)), '次に始めたときは、また光らない');
  ok((await glow(pg, '#addCancel')).name === 'none', '次に始めたときの「追加を終わる」に動きがない');
  ok(!errs.length, 'エラーなし ' + errs.slice(0, 2).join(' | '));
  await ctx.close();
}

/* 2. 消す → 光る。取り消して0にもどれば止まる */
{
  const { ctx, pg, errs, tid } = await open();
  await pg.evaluate(() => document.getElementById('btnAdd').click()); await pg.waitForTimeout(500);
  await pg.evaluate(() => document.querySelector('#addBar [data-addmode="del"]').click()); await pg.waitForTimeout(300);
  // 自分の区域の、記録のない仮の家を1軒えらぶ（確かめなしで消える家）
  const hid = await pg.evaluate(t => { const h = D().houses.find(h => h.terrId === t && h.prov && h.type !== 'apt' && !houseRecText(h)); return h && h.id; }, tid);
  ok(!!hid, '消せる家がある（' + hid + '）');
  const toasts = [];
  await pg.exposeFunction('__t2', (s, has) => toasts.push({ s, has }));
  await pg.evaluate(() => { const o = window.toast; window.toast = function (m, undo) { if (typeof undo === 'function' && /消しました/.test(String(m))) window.__undo = undo; try { window.__t2(String(m), !!undo); } catch (e) {} return o.apply(this, arguments); }; });
  const n0 = await pg.evaluate(() => D().houses.length);
  await pg.evaluate(id => onHouseTap(id), hid); // 家の印を押したときと同じ
  await pg.waitForTimeout(600);
  const n1 = await pg.evaluate(() => D().houses.length);
  ok(n1 === n0 - 1, `家が1軒へった（${n0}→${n1}）`);
  ok(await nudged(pg), '1軒消すと、光る');
  ok((await glow(pg, '#addCancel')).name === 'endGlow' || (await glow(pg, '#addEndMini')).name === 'endGlow', '消したときも「追加を終わる」が光る');
  const canUndo = await pg.evaluate(() => typeof window.__undo === 'function');
  ok(canUndo, '消したあとに「取り消す」がある（' + toasts.map(t => t.s + (t.has ? '［取り消す］' : '')).join(' / ') + '）');
  if (canUndo) {
    await pg.evaluate(() => window.__undo()); await pg.waitForTimeout(500);
    ok(await pg.evaluate(() => D().houses.length) === n0, '取り消すと家がもどる');
    ok(!(await nudged(pg)), '取り消して0にもどると、光が止まる');
  }
  ok(!errs.length, 'エラーなし ' + errs.slice(0, 2).join(' | '));
  await ctx.close();
}

/* 3. 動きを減らす設定：動かさずに薄いふちだけ */
{
  const { ctx, pg, errs, tid } = await open({ reduce: true });
  await pg.evaluate(() => document.getElementById('btnAdd').click()); await pg.waitForTimeout(500);
  const ll = await freeSpot(pg, tid);
  await pg.evaluate(ll => { map.setView(L.latLng(ll[0], ll[1]), 19, { animate: false }); }, ll); await pg.waitForTimeout(700);
  await pg.evaluate(ll => addAt(L.latLng(ll[0], ll[1])), ll); await pg.waitForTimeout(600);
  const g = await glow(pg, '#addCancel');
  ok(g && g.name === 'none', '動きを減らす設定では動かない（' + (g && g.name) + '）');
  ok(g && Number(g.op) >= 0.6 && Number(g.op) <= 0.95 && /rgb\(249, 115, 22\)/.test(g.shadow), '動きを減らす設定でも、オレンジのふちがはっきり出る（opacity ' + (g && g.op) + '）');
  await pg.screenshot({ path: '/tmp/owari-hikari-ugokanai.png', clip: { x: 0, y: 220, width: 390, height: 260 } });
  ok(!errs.length, 'エラーなし ' + errs.slice(0, 2).join(' | '));
  await ctx.close();
}

/* 4. 写真の地図でも光が出る・横向きで小さくした帯の光が切れない */
{
  const { ctx, pg, errs, tid } = await open({ land: true });
  await pg.evaluate(() => document.getElementById('btnAdd').click()); await pg.waitForTimeout(500);
  await pg.evaluate(() => { if (baseName === 'pale') document.getElementById('addBase').click(); }); await pg.waitForTimeout(800);
  ok(await pg.evaluate(() => baseName !== 'pale'), '写真の地図にした（' + await pg.evaluate(() => baseName) + '）');
  const ll = await freeSpot(pg, tid);
  await pg.evaluate(ll => { map.setView(L.latLng(ll[0], ll[1]), 19, { animate: false }); }, ll); await pg.waitForTimeout(700);
  await pg.evaluate(ll => addAt(L.latLng(ll[0], ll[1])), ll); await pg.waitForTimeout(600);
  const g = await glow(pg, '#addCancel');
  ok(g && g.name === 'endGlow' && /rgb\(249, 115, 22\)/.test(g.shadow), '写真の地図でも、オレンジの光が動いている');
  await pg.evaluate(() => setAddFold(true)); await pg.waitForTimeout(300);
  const ov = await pg.evaluate(() => getComputedStyle(document.getElementById('addBar')).overflow);
  ok(ov === 'visible', '横向きで小さくした帯は、光が切れない（overflow ' + ov + '）');
  await peak(pg, '#addEndMini');
  await pg.screenshot({ path: '/tmp/owari-hikari-shashin.png', clip: { x: 0, y: 0, width: 500, height: 200 } });
  await resume(pg, '#addEndMini');
  // 開いた帯（光ったまま）は、今までどおりスクロールできる
  await pg.evaluate(() => setAddFold(false)); await pg.waitForTimeout(300);
  const ov2 = await pg.evaluate(() => getComputedStyle(document.getElementById('addBar')).overflow);
  ok(ov2 === 'auto', '横向きの開いた帯は、今までどおりスクロールできる（overflow ' + ov2 + '）');
  ok(!errs.length, 'エラーなし ' + errs.slice(0, 2).join(' | '));
  await ctx.close();
}

await b.close();
console.log(fails ? `\n${fails} 件 NG` : '\nすべて OK');
process.exit(fails ? 1 : 0);
