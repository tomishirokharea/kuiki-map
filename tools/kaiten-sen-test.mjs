// 使い方：node tools/kaiten-sen-test.mjs   （サーバーは要りません。ファイルをそのまま読みこみます）
// 地図を2本指で回したまま、ピンチで拡大・縮小したり、大きく場所を飛んだりすると、区域の線（SVG）や家の点・土地の線（canvas）が
// 本来の場所からずれて見えた不具合が、もどっていないかを確かめる。
// しくみ：線や点を描く面（renderer）の真ん中が、画面のどこに出ているか（実際）と、地図の計算で出るべき場所（正しい）をくらべる。
// 回していないときも同じことを確かめ、これまでの動きをこわしていないことも見る。
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};";
const TYPES = { '.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0;
const ok = (c, name, got) => { if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

async function page(w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.host !== 'kuiki.test') return r.abort();
    if (u.pathname === '/config.js') return r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG });
    if (u.pathname === '/sw.js') return r.fulfill({ status: 404, body: '' });
    try { const body = await readFile(path.join(ROOT, decodeURIComponent(u.pathname))); return r.fulfill({ status: 200, contentType: TYPES[path.extname(u.pathname)] || 'application/octet-stream', body }); }
    catch { return r.fulfill({ status: 404, body: '' }); }
  });
  await pg.goto('http://kuiki.test/index.html');
  await pg.waitForFunction(() => typeof setMapDeg === 'function' && typeof map !== 'undefined' && map && typeof Store !== 'undefined' && Store.data);
  await pg.evaluate(() => {
    const s = document.getElementById('splash'); if (s) s.remove();
    UI.mode = 'detail'; UI.mapRot = 'on'; applyUi(); showView('map'); map.invalidateSize(false);
    if (map.getSize().x < 100) throw new Error('地図が画面に出ていない');
    map.setView([26.18, 127.68], 16, { animate: false });
    const c = map.getCenter(), d = 0.002;
    // 区域の線と同じ「ふつうの描き方（SVG）」の線と、家の点と同じ canvas の点を置く
    window.__poly = L.polygon([[c.lat - d, c.lng - d], [c.lat - d, c.lng + d], [c.lat + d, c.lng + d], [c.lat + d, c.lng - d]], { color: '#000' }).addTo(map);
    window.__dot = L.circleMarker(c, { renderer: dotRenderer, radius: 4 }).addTo(map);
    // 描く面を描き直すたびに、その面の真ん中が地図のどこ（緯度経度）かを控える
    window.__ctr = new Map();
    const watch = r => { const rec = () => { const bb = r._bounds; window.__ctr.set(r, map.layerPointToLatLng(bb.min.add(bb.max).divideBy(2))); }; r.on('update', rec); rec(); };
    window.__svg = __poly._renderer; watch(__svg); watch(dotRenderer);
    // 描く面の真ん中が、画面のどこに出ているか（実際）と、出るべき場所（正しい）のずれ（画面の点の数）
    window.__gap = r => {
      const box = r._container.getBoundingClientRect(), mc = map.getContainer().getBoundingClientRect();
      const act = L.point(box.left + box.width / 2 - mc.left, box.top + box.height / 2 - mc.top);
      const c0 = map.getSize().divideBy(2), p = map.latLngToContainerPoint(window.__ctr.get(r));
      const exp = map._kmRad ? c0.add(rotPt(p.subtract(c0), map._kmRad)) : p;
      return Math.round(act.distanceTo(exp) * 10) / 10;
    };
    window.__gaps = () => ({ svg: __gap(__svg), canvas: __gap(dotRenderer) });
  });
  return { pg, ctx, errs };
}
const TOL = 2; // 画面の点で2つまでは、丸めの差として許す
const check = (name, g) => { ok(g.svg <= TOL, name + '：区域の線（SVG）', g); ok(g.canvas <= TOL, name + '：家の点など（canvas）', g); };

for (const [w, h, dev] of [[390, 844, 'スマホ縦'], [1180, 820, 'タブレット横']]) {
  for (const deg of [40, 0]) {
    const tag = `${dev}・${deg ? `${deg}°回した` : '回していない'}`;
    const { pg, ctx, errs } = await page(w, h);
    await pg.waitForTimeout(600); // 地図を開いたときの動き（なめらかな拡大など）が終わるのを待つ
    await pg.evaluate(deg => { setMapDeg(deg); map.fire('moveend'); }, deg);
    await pg.waitForTimeout(50);
    check(`${tag}・止まっているとき`, await pg.evaluate(() => __gaps()));
    // ピンチの途中（Leaflet の2本指の拡大と同じ呼び方）
    await pg.evaluate(() => { const z = map.getZoom(); map._move(map.getCenter(), z + 0.6, { pinch: true, round: false }); });
    check(`${tag}・ピンチで拡大している途中`, await pg.evaluate(() => __gaps()));
    await pg.evaluate(() => { const z = map.getZoom(); map._move(map.getCenter(), z - 1.1, { pinch: true, round: false }); });
    check(`${tag}・ピンチで縮小している途中`, await pg.evaluate(() => __gaps()));
    // ピンチを終えて、なめらかに拡大の段に合わせる
    await pg.evaluate(() => map.setZoom(Math.round(map.getZoom()) + 1));
    await pg.waitForTimeout(600);
    check(`${tag}・なめらかな拡大のあと`, await pg.evaluate(() => __gaps()));
    // 大きく飛ぶ（アニメーションなしの描き直し viewreset が起きる）
    await pg.evaluate(() => map.setView(map.getCenter(), map.getZoom() - 5));
    await pg.waitForTimeout(300);
    check(`${tag}・大きく縮小して描き直したあと`, await pg.evaluate(() => __gaps()));
    await pg.evaluate(() => map.setView([26.18, 127.68], 17, { animate: false }));
    await pg.waitForTimeout(300);
    check(`${tag}・場所を飛んで描き直したあと`, await pg.evaluate(() => __gaps()));
    // なめらかな拡大の途中で回し始めた（2本の指で拡大しながらひねった）とき
    await pg.evaluate(deg => { setMapDeg(0); map.setZoom(map.getZoom() + 1); setMapDeg(deg); }, deg);
    await pg.waitForTimeout(600);
    check(`${tag}・なめらかな拡大の途中で回し始めたあと`, await pg.evaluate(() => __gaps()));
    ok(!errs.length, `${tag}・画面のエラーなし`, errs);
    await ctx.close();
  }
}
await b.close(); console.log(ng ? `NG ${ng}件` : 'すべてOK'); process.exit(ng ? 1 : 0);
