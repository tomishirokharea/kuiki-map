// 使い方：リポジトリの上で python3 -m http.server 8766 を動かしてから  node tools/kai-heya-kesu-test.mjs http://localhost:8766
// 建物の編集：各階の「−」で、その階の部屋をぜんぶ消して階だけ残す（2026.13.201・R A さん 2026-12-13）
import { chromium } from 'playwright';
const ROOT = process.argv[2] || 'http://localhost:8766';
const SHOT = process.env.SHOT || '';
const b = await chromium.launch();
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK  ' : 'NG  ') + m); if (!c) fails++; };
async function page(vp) {
  const ctx = await b.newContext(Object.assign({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }, vp));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => { const u = r.request().url(); if (/gsi\.go\.jp|fonts\.g|open-meteo|script\.google/.test(u)) return r.abort(); return r.continue(); });
  await pg.goto(ROOT + '/index.html?renshu=1');
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openBuilding === 'function');
  await pg.waitForTimeout(1000);
  await pg.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); window.__toasts = []; const o = window.toast;
    window.toast = function (m, u) { window.__toasts.push(String(m)); window.__undo = u; return o.apply(this, arguments); };
    window.__asks = []; window.__askAns = true; window.ask = async (m, o) => { window.__asks.push(o || { m }); return window.__askAns; };
    UI.mode = 'detail'; uiSave(); applyUi(); });
  return { ctx, pg, errs };
}
// 建物を1つ作る（練習のデータに足す）
const mk = (pg, units, extra) => pg.evaluate(([units, extra]) => {
  const t = D().territories[0], h0 = D().houses.find(h => h.terrId === t.id);
  const h = Object.assign({ id: 'hKK' + Math.random().toString(36).slice(2, 7), terrId: t.id, lat: h0.lat, lng: h0.lng, label: '試験マンション', kind: 'apt', units }, extra || {});
  D().houses.push(h); return h.id;
}, [units, extra]);
const U = (pg, hid) => pg.evaluate(h => houseById(h).units.slice(), hid);
const btns = (pg) => pg.$$eval('[data-bclr]', xs => xs.map(x => x.dataset.bclr + '|' + x.getAttribute('aria-label')));

{ const { ctx, pg, errs } = await page({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOT ? 2 : 1, isMobile: true, hasTouch: true });
  // KK-1：部屋のある階にだけ「−」が出る
  const hid = await mk(pg, ['101', '102', '201', '202', '3階']);
  await pg.evaluate(h => openBuilding(h), hid); await pg.waitForTimeout(400);
  const bs = await btns(pg);
  ok(bs.length === 2 && bs.some(x => x.startsWith('|1|')) && bs.some(x => x.startsWith('|2|')), 'KK-1 部屋のある1階・2階にだけ「−」（枠だけの3階には出ない） ' + JSON.stringify(bs));
  ok(/1階の部屋をぜんぶ消す（階は残す）/.test(bs.join()), 'KK-2 読み上げの名前 ');
  const hint = await pg.$eval('#sheet', s => s.textContent);
  ok(/「−」で、その階の部屋をぜんぶ消します（階は残ります）/.test(hint), 'KK-3 説明の文');
  if (SHOT) await pg.screenshot({ path: SHOT + '-sp.png' });
  // KK-4：やめる → 変わらない
  await pg.evaluate(() => { window.__askAns = false; }); await pg.click('[data-bclr="|1"]'); await pg.waitForTimeout(300);
  ok(JSON.stringify(await U(pg, hid)) === JSON.stringify(['101', '102', '201', '202', '3階']), 'KK-4 確認で「やめる」なら何も変わらない');
  const a = await pg.evaluate(() => window.__asks.slice(-1)[0]);
  ok(a && /1階の部屋をぜんぶ消しますか/.test(a.title) && a.body === '1階の2部屋を消して、1階は部屋のない階にします。' && a.ok === '部屋を消す', 'KK-5 確認の文 ' + JSON.stringify(a));
  // KK-6：消す → 1階は枠だけ、2階はそのまま
  await pg.evaluate(() => { window.__askAns = true; }); await pg.click('[data-bclr="|1"]'); await pg.waitForTimeout(400);
  const u1 = await U(pg, hid);
  ok(JSON.stringify(u1.slice().sort()) === JSON.stringify(['201', '202', '3階'].sort()), 'KK-6 1階の部屋だけ消える（データに枠は置かない） ' + JSON.stringify(u1));
  const rows = await pg.$$eval('.brow .bfl', xs => xs.map(x => x.textContent));
  ok(rows.join() === '3階,2階,1階', 'KK-7 画面の階：' + rows.join());
  ok((await pg.evaluate(() => window.__toasts.slice(-1)[0])) === '1階の部屋を消しました', 'KK-8 お知らせ');
  ok((await btns(pg)).length === 1, 'KK-9 消したあとの1階には「−」が出ない');
  // KK-10：取り消す
  await pg.evaluate(() => window.__undo()); await pg.waitForTimeout(400);
  ok(JSON.stringify((await U(pg, hid)).slice().sort()) === JSON.stringify(['101', '102', '201', '202', '3階'].sort()), 'KK-10 取り消すで元にもどる ' + JSON.stringify(await U(pg, hid)));
  // KK-11：消したあとに「＋」で足すと、枠が消えて101
  await pg.evaluate(h => openBuilding(h), hid); await pg.waitForTimeout(300);
  await pg.click('[data-bclr="|1"]'); await pg.waitForTimeout(400);
  await pg.click('[data-badd="|1"]'); await pg.waitForTimeout(400);
  const u2 = await U(pg, hid);
  ok(u2.includes('101') && u2.length === 4, 'KK-11 そのあと「＋」で101が入り、枠は消える ' + JSON.stringify(u2));
  // KK-12：記録のある部屋がある階：区域係でない人は消せない
  const hid2 = await mk(pg, ['101', '102', '201']);
  await pg.evaluate(h => saveVisit(h, '101', 'away', {}, true), hid2); await pg.waitForTimeout(300);
  const hasRec = await pg.evaluate(h => unitHasRec(h, '101'), hid2);
  const role = await pg.evaluate(() => { const m = me(); const r = { role: m.role, mgr: m.mgr }; m.role = 'user'; m.mgr = false; return r; });
  await pg.evaluate(h => openBuilding(h), hid2); await pg.waitForTimeout(300);
  await pg.click('[data-bclr="|1"]'); await pg.waitForTimeout(300);
  ok(hasRec && (await U(pg, hid2)).includes('101') && /区域係だけが消せます/.test(await pg.evaluate(() => window.__toasts.slice(-1)[0])), 'KK-12 記録のある階はふつうの人は消せない（記録あり=' + hasRec + '）');
  // KK-13：区域係なら消せて、記録の件数を確認に出す
  await pg.evaluate(r => { const m = me(); m.role = 'admin'; }, role);
  await pg.click('[data-bclr="|1"]'); await pg.waitForTimeout(400);
  const a2 = await pg.evaluate(() => window.__asks.slice(-1)[0]);
  const u3 = await U(pg, hid2);
  ok(!u3.includes('101') && !u3.includes('102') && u3.includes('201') && /記録1件も見えなくなります/.test(a2.body), 'KK-13 区域係は消せる・確認に記録の件数 ' + JSON.stringify(u3) + ' ' + a2.body);
  await pg.evaluate(r => { const m = me(); m.role = r.role; m.mgr = r.mgr; }, role);
  // KK-14：棟の名前のある建物（A101）も同じ。いちばん上の階には「−」を出さない
  const hid3 = await mk(pg, ['A101', 'A102', 'A201']);
  await pg.evaluate(h => openBuilding(h), hid3); await pg.waitForTimeout(300);
  ok(JSON.stringify((await btns(pg)).map(x => x.split('|').slice(0, 2).join('|'))) === '["A|1"]', 'KK-14 棟の名前のある建物：1階にだけ「−」（いちばん上の2階には出ない） ' + JSON.stringify(await btns(pg)));
  // KK-18：写真と同じ「部屋はまだ」の枠だけの建物：1階の枠を消すと、1階は部屋のない階として残る
  const hid4 = await mk(pg, ['1階', '2階', '3階']);
  await pg.evaluate(h => openBuilding(h), hid4); await pg.waitForTimeout(300);
  ok((await btns(pg)).length === 2, 'KK-18a 枠だけの建物：1階・2階に「−」 ' + JSON.stringify(await btns(pg)));
  if (SHOT) await pg.screenshot({ path: SHOT + '-waku-mae.png' });
  await pg.click('[data-bclr="|1"]'); await pg.waitForTimeout(400);
  const a4 = await pg.evaluate(() => window.__asks.slice(-1)[0]);
  const u4 = await U(pg, hid4), rows4 = await pg.$$eval('.brow .bfl', xs => xs.map(x => x.textContent));
  ok(JSON.stringify(u4.slice().sort()) === '["2階","3階"]' && rows4.join() === '3階,2階,1階' && a4.body === '1階の「部屋はまだ」の枠を消して、1階は部屋のない階にします。', 'KK-18b 1階の枠が消え、1階は部屋のない階として出る ' + JSON.stringify({ u4, rows4, b: a4.body }));
  const head = await pg.$eval('#sheet', s => s.textContent);
  ok(/3階建て/.test(head), 'KK-18c 見出しは3階建てのまま');
  if (SHOT) await pg.screenshot({ path: SHOT + '-waku-ato.png' });
  // KK-19：部屋が2階からの建物（201・301）にも、1階が部屋のない階として出る
  const hid5 = await mk(pg, ['201', '202', '301', '302']);
  await pg.evaluate(h => openBuilding(h), hid5); await pg.waitForTimeout(300);
  ok((await pg.$$eval('.brow .bfl', xs => xs.map(x => x.textContent))).join() === '3階,2階,1階', 'KK-19 2階からの建物も1階の行が出る');
  await pg.click('[data-badd="|1"]'); await pg.waitForTimeout(400);
  ok((await U(pg, hid5)).includes('101'), 'KK-20 部屋のない1階の「＋」で101が足せる');
  // KK-21：枠だけの建物の部屋のない1階で「＋」→ 101 ではなく「1階」の枠（監査 I-2）
  await pg.evaluate(h => openBuilding(h), hid4); await pg.waitForTimeout(300);
  await pg.click('[data-badd="|1"]'); await pg.waitForTimeout(400);
  const u6 = await U(pg, hid4);
  ok(u6.includes('1階') && !u6.includes('101'), 'KK-21 枠だけの建物：部屋のない1階の「＋」で「1階」の枠がもどる ' + JSON.stringify(u6));
  // KK-22：1201 のように下が大きく空く建物は、今までどおり部屋のある階から（空の行を長く並べない）
  const hid6 = await mk(pg, ['1201', '1202', '1301']);
  await pg.evaluate(h => openBuilding(h), hid6); await pg.waitForTimeout(300);
  ok((await pg.$$eval('.brow .bfl', xs => xs.map(x => x.textContent))).join() === '13階,12階', 'KK-22 12階からの建物は12階から');
  const hid7 = await mk(pg, ['301', '302', '401']);
  await pg.evaluate(h => openBuilding(h), hid7); await pg.waitForTimeout(300);
  ok((await pg.$$eval('.brow .bfl', xs => xs.map(x => x.textContent))).join() === '4階,3階,2階,1階', 'KK-23 3階からの建物は1階から');
  // KK-24：消すと行ごと消えてしまう階には「−」を出さない（再監査 I-A）
  for (const [us, want] of [[['101', '401', '402'], '[]'], [['301', '401', '402', '501'], '["|4"]'], [['1201', '1202', '1301'], '[]'], [['101', '201', '301', '302'], '["|2","|1"]']]) {
    const hx = await mk(pg, us); await pg.evaluate(h => openBuilding(h), hx); await pg.waitForTimeout(250);
    const got = JSON.stringify((await btns(pg)).map(x => x.split('|').slice(0, 2).join('|')));
    ok(got === want, 'KK-24 ' + us.join(',') + ' の「−」：' + got);
  }
  // KK-25：続けて入力でも、部屋のない1階を「部屋なし」で出す（2026.13.202）
  const seqOf = async (us) => { const hx = await mk(pg, us); await pg.evaluate(h => openAptSeq(h), hx); await pg.waitForTimeout(300);
    return pg.$$eval('#sheet .ustrips > *', xs => xs.map(x => x.classList.contains('ugrp') ? x.textContent : x.classList.contains('ufnone') ? '[' + x.textContent + ']' : '(' + x.children.length + ')').join(' ')); };
  const s16 = await seqOf(['201', '202', '203', '204', '301', '302', '303', '304', '401', '402', '403', '404', '501', '502', '503', '504']);
  ok(s16 === '5階 (4) 4階 (4) 3階 (4) 2階 (4) 1階 [部屋なし]', 'KK-25 16部屋・2階からの建物：' + s16);
  const s4 = await seqOf(['201', '202', '301', '302']);
  ok(s4 === '3階 (2) 2階 (2) 1階 [部屋なし]', 'KK-26 部屋が少なくても部屋のない階があれば階ごとに：' + s4);
  const s3 = await seqOf(['101', '102', '201']);
  ok(s3 === '', 'KK-27 部屋のない階がない小さな建物は今までどおり分けない：' + JSON.stringify(s3));
  const s12 = await seqOf(['1201', '1202', '1301']);
  ok(s12 === '', 'KK-28 12階からの建物は空の階を足さない：' + JSON.stringify(s12));
  const s0 = await pg.evaluate(() => JSON.stringify(seqFloorGroups({ id: 'x', units: ['001', '301'] })));
  ok(s0 === '[]', 'KK-29 0階の部屋（001）がある建物は今までどおり（部屋が消えない）：' + s0);
  const s15 = await pg.evaluate(() => JSON.stringify(seqFloorGroups({ id: 'x', units: ['201', '601'] }).map(([g, us]) => g + ':' + us.length)));
  ok(s15 === '["6階:1","3〜5階:0","2階:1","1階:0"]', 'KK-30 部屋のない階が続くときはまとめる：' + s15);
  if (SHOT) { await seqOf(['201', '202', '203', '301', '302', '303']); await pg.screenshot({ path: SHOT + '-seq.png' }); }
  // KK-31〜：「− N階を減らす」（2026.13.203）
  const hd = await mk(pg, ['101', '102', '201', '202', '301', '302']);
  await pg.evaluate(h => openBuilding(h), hd); await pg.waitForTimeout(300);
  const dbt = await pg.$$eval('[data-bdropfl]', xs => xs.map(x => x.textContent));
  ok(dbt.join() === '− 3階を減らす', 'KK-31 「− 3階を減らす」が出る ' + JSON.stringify(dbt));
  if (SHOT) await pg.screenshot({ path: SHOT + '-genzou.png' });
  await pg.evaluate(() => { window.__askAns = false; }); await pg.click('[data-bdropfl]'); await pg.waitForTimeout(300);
  ok((await U(pg, hd)).length === 6, 'KK-32 やめるなら何も変わらない');
  const ad = await pg.evaluate(() => window.__asks.slice(-1)[0]);
  ok(ad.title === '3階を減らしますか？' && ad.body === '3階と、その階の2部屋を消して、2階建てにします。' && ad.ok === '階を減らす', 'KK-33 確認の文 ' + JSON.stringify(ad));
  await pg.evaluate(() => { window.__askAns = true; }); await pg.click('[data-bdropfl]'); await pg.waitForTimeout(400);
  const ud = await U(pg, hd), rd = await pg.$$eval('.brow .bfl', xs => xs.map(x => x.textContent));
  ok(!ud.includes('301') && !ud.includes('302') && ud.length === 4 && rd.join() === '2階,1階', 'KK-34 3階が部屋ごとなくなる ' + JSON.stringify({ ud, rd }));
  ok((await pg.evaluate(() => window.__toasts.slice(-1)[0])) === '3階を減らしました', 'KK-35 お知らせ');
  ok(/2階建て/.test(await pg.$eval('#sheet', x => x.textContent)), 'KK-36 見出しが2階建て');
  await pg.evaluate(() => window.__undo()); await pg.waitForTimeout(400);
  ok((await U(pg, hd)).length === 6, 'KK-37 取り消すでもどる');
  // 1つの階しかない建物・下が部屋のない階だけの建物には出さない
  const h1 = await mk(pg, ['201', '202']);
  await pg.evaluate(h => openBuilding(h), h1); await pg.waitForTimeout(300);
  ok((await pg.$$('[data-bdropfl]')).length === 0, 'KK-38 下に部屋のある階がない建物には出さない（1階は部屋なし）');
  // 下に部屋のない階をはさむとき：3階を減らすと1階建て（2階の部屋なしも消える）と確認に出す
  const hg = await mk(pg, ['101', '301']);
  await pg.evaluate(h => openBuilding(h), hg); await pg.waitForTimeout(300);
  await pg.click('[data-bdropfl]'); await pg.waitForTimeout(400);
  const ag = await pg.evaluate(() => window.__asks.slice(-1)[0]);
  ok(/1階建てにします/.test(ag.body) && JSON.stringify(await U(pg, hg)) === '["101"]', 'KK-39 部屋のない階をはさむとき ' + ag.body);
  // 記録のある部屋の階：ふつうの人は減らせない
  const hr = await mk(pg, ['101', '201']);
  await pg.evaluate(h => saveVisit(h, '201', 'away', {}, true), hr); await pg.waitForTimeout(200);
  const rl = await pg.evaluate(() => { const m = me(); const r = { role: m.role, mgr: m.mgr }; m.role = 'user'; m.mgr = false; return r; });
  await pg.evaluate(h => openBuilding(h), hr); await pg.waitForTimeout(300);
  await pg.click('[data-bdropfl]'); await pg.waitForTimeout(300);
  ok((await U(pg, hr)).includes('201') && /区域係だけ/.test(await pg.evaluate(() => window.__toasts.slice(-1)[0])), 'KK-40 記録のある階はふつうの人は減らせない');
  await pg.evaluate(r => { const m = me(); m.role = r.role; m.mgr = r.mgr; }, rl);
  // KK-41：棟が分かれている建物では「N階建て」を確認に出さない（監査 I-1）
  const hab = await mk(pg, ['A101', 'A201', 'A301', 'B101', 'B201']);
  await pg.evaluate(h => openBuilding(h), hab); await pg.waitForTimeout(300);
  await pg.evaluate(() => { window.__askAns = false; }); await pg.click('[data-bdropfl="B|2"]'); await pg.waitForTimeout(300);
  const ab = await pg.evaluate(() => window.__asks.slice(-1)[0]);
  ok(ab.body === '2階と、その階の1部屋を消します。', 'KK-41 棟のある建物の確認 ' + ab.body);
  await pg.evaluate(() => { window.__askAns = true; });
  // KK-42〜：R A さんの手順（2026-12-13）：1階の部屋を「−」で消す → 2階の 201〜203 を 101〜103 に名前を直す → 2階のまま
  const hn = await mk(pg, ['101', '102', '103', '201', '202', '203']);
  await pg.evaluate(h => openBuilding(h), hn); await pg.waitForTimeout(300);
  await pg.click('[data-bclr="|1"]'); await pg.waitForTimeout(400);
  for (const [from, to] of [['201', '101'], ['202', '102'], ['203', '103']]) {
    await pg.click(`[data-bt="${from}"]`); await pg.waitForTimeout(200);
    await pg.click('#bRenGo'); await pg.waitForTimeout(200);
    await pg.fill('#bRen', to); await pg.click('#bRenOk'); await pg.waitForTimeout(400);
  }
  const rowsN = await pg.$$eval('.brow', xs => xs.map(x => x.querySelector('.bfl').textContent + ':' + [...x.querySelectorAll('[data-bt]')].map(b => b.textContent).join('/')));
  ok(rowsN.join(' ') === '2階:101/102/103 1階:', 'KK-42 名前を 101〜103 に直しても2階のまま、1階は部屋なし ' + JSON.stringify(rowsN));
  ok(/2階建て/.test(await pg.$eval('#sheet', x => x.textContent)), 'KK-43 2階建てのまま');
  // 2階の「＋」は 104（データの番号は 204）
  await pg.click('[data-badd="|2"]'); await pg.waitForTimeout(400);
  const ul = await pg.evaluate(h => ({ units: houseById(h).units, ul: houseById(h).ul }), hn);
  ok(ul.units.includes('204') && ul.ul['204'] === '104', 'KK-44 2階の「＋」は「104」（2階に出る） ' + JSON.stringify(ul));
  // 上に階を足す：3階は 201〜204 と呼ぶ
  await pg.click('[data-bfl=""]'); await pg.waitForTimeout(400);
  const rows3 = await pg.$$eval('.brow', xs => xs.map(x => x.querySelector('.bfl').textContent + ':' + [...x.querySelectorAll('[data-bt]')].map(b => b.textContent).join('/')));
  ok(rows3[0] === '3階:301/302/303/304' && rows3[1] === '2階:101/102/103/104', 'KK-45 上に階を足す：201 はほかの部屋の元の番号なので 301〜（2階はそのまま） ' + JSON.stringify(rows3));
  // 続けて入力でも2階の見出しの下に 101〜
  await pg.evaluate(h => openAptSeq(h), hn); await pg.waitForTimeout(300);
  const sq = await pg.$$eval('#sheet .ustrips > *', xs => xs.map(x => x.textContent.replace(/\s+/g, '')).join(' '));
  ok(/^3階 301302303304 2階 101102103104 1階 部屋なし$/.test(sq), 'KK-46 続けて入力：' + sq);
  // KK-47：同じ階の中での呼び方の変更（東-201・2A）は今までどおり、名前の形で足す（監査 I-1）
  const fmtCase = async (units, ul, row) => { const hx = await mk(pg, units, { ul }); return pg.evaluate(([h, row]) => { const hh = houseById(h), g = bldLayout(hh).groups[0], r = g.rows.find(x => x.fl === row);
    return { pre: g.pre, next: nextUnitName(hh, g, r), up: nextFloorUnits(hh, g) }; }, [hx, row]); };
  const e1 = await fmtCase(['201', '202'], { 201: '東-201', 202: '東-202' }, 2);
  ok(e1.next.name === '東-203' && e1.next.key === '東-203' && e1.up.map(x => x.name).join() === '東-301,東-302', 'KK-47a 東-201 の呼び方 ' + JSON.stringify(e1));
  const e2 = await fmtCase(['201', '202'], { 201: '2A', 202: '2B' }, 2);
  ok(e2.next.name === '2C' && e2.up.map(x => x.name).join() === '3A,3B', 'KK-47b 2A の呼び方 ' + JSON.stringify(e2));
  await mk(pg, ['101', '102'], { ul: { 101: 'A-1', 102: 'A-2' } });
  const e3o = await pg.evaluate(() => { const h = D().houses[D().houses.length - 1]; return bldLayout(h).other.length; });
  ok(e3o === 2, 'KK-47d A-1 は「そのほか」 ' + e3o);
  // KK-48：101・102 を 201・202 と呼ぶ建物でも「上に階を足す」で足せる（再監査 I-1）
  const e4 = await fmtCase(['101', '102'], { 101: '201', 102: '202' }, 1);
  ok(e4.up.length === 2 && e4.up.every(x => !['101', '102', '201', '202'].includes(x.key)), 'KK-48 上に階を足す ' + JSON.stringify(e4.up));
  // KK-49：1部屋だけ別の階の番号に直した階の「上に階を足す」は、元の番号で（再監査 M-1）
  const e5 = await fmtCase(['201', '202', '203'], { 201: '105' }, 2);
  ok(e5.up.map(x => x.name).join() === '301,302,303', 'KK-49 ' + JSON.stringify(e5.up));
  ok(!errs.length, 'KK-15 エラーなし ' + errs.slice(0, 2).join(' | '));
  await ctx.close();
}
// PC の幅でも並び
{ const { ctx, pg, errs } = await page({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: SHOT ? 2 : 1 });
  const hid = await mk(pg, ['101', '102', '103', '201', '202', '203']);
  await pg.evaluate(h => openBuilding(h), hid); await pg.waitForTimeout(400);
  const r = await pg.evaluate(() => { const a = document.querySelector('[data-badd="|1"]').getBoundingClientRect(), m = document.querySelector('[data-bclr="|1"]').getBoundingClientRect(); return { dy: Math.abs(a.top - m.top), gap: m.left - a.right, w: m.width, h: m.height }; });
  ok(r.dy < 2 && r.gap > 0 && r.gap < 12 && r.w >= 44 && r.h >= 44, 'KK-16 PC：「＋」のすぐ右に同じ大きさの「−」 ' + JSON.stringify(r));
  if (SHOT) await pg.screenshot({ path: SHOT + '-pc.png' });
  ok(!errs.length, 'KK-17 エラーなし');
  await ctx.close();
}
console.log(fails ? 'NG ' + fails : 'ALL OK');
await b.close();
