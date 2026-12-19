// 使い方：リポジトリの上で python3 -m http.server 8766 を動かしてから  node tools/heya-mise-namae-test.mjs http://localhost:8766
// 建物の編集：部屋の名前を店や会社の名前（コンビニなど）に直しても、同じ階のまま（2026.13.228・R A さん 2026-12-19）
import { chromium } from 'playwright';
const ROOT = process.argv[2] || 'http://localhost:8766';
const SHOT = process.env.SHOT || '';
const b = await chromium.launch();
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'OK  ' : 'NG  ') + m); if (!c) fails++; };
const ctx = await b.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOT ? 2 : 1, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
await pg.route('**/*', r => { const u = r.request().url(); if (/gsi\.go\.jp|fonts\.g|open-meteo|script\.google/.test(u)) return r.abort(); return r.continue(); });
await pg.goto(ROOT + '/index.html?renshu=1');
await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openBuilding === 'function');
await pg.waitForTimeout(1000);
await pg.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); window.__toasts = []; const o = window.toast;
  window.toast = function (m, u) { window.__toasts.push(String(m)); window.__undo = u; return o.apply(this, arguments); };
  window.ask = async () => true; UI.mode = 'detail'; uiSave(); applyUi(); });
const mk = (units, extra) => pg.evaluate(([units, extra]) => {
  const t = D().territories[0], h0 = D().houses.find(h => h.terrId === t.id);
  const h = Object.assign({ id: 'hMN' + Math.random().toString(36).slice(2, 7), terrId: t.id, lat: h0.lat, lng: h0.lng, label: '試験マンション', kind: 'apt', units }, extra || {});
  D().houses.push(h); return h.id;
}, [units, extra]);
const rows = () => pg.$$eval('#sheet .brow', xs => xs.map(r => r.querySelector('.bfl').textContent + ':' + [...r.querySelectorAll('[data-bt]')].map(x => x.textContent.replace('部屋はまだ', '')).join(',')));
const groups = hid => pg.evaluate(h => { const x = houseById(h); return unitGroups(x).map(([g, us]) => (g || 'そのほか') + ':' + us.map(u => uName(x, u)).join(',')); }, hid);
const ren = async (hid, u, v) => {
  await pg.evaluate(h => openBuilding(h), hid); await pg.waitForTimeout(300);
  await pg.click(`[data-bt="${u}"]`); await pg.waitForTimeout(200);
  await pg.click('#bRenGo'); await pg.waitForTimeout(200);
  const hint = await pg.$eval('#sheet .bact', x => x.textContent);
  await pg.fill('#bRen', v); await pg.click('#bRenOk'); await pg.waitForTimeout(400);
  return hint;
};

// MN-1〜5：101 を「コンビニ」に → 1階のまま、102 の前
const hid = await mk(['101', '102', '201', '202']);
const hint = await ren(hid, '101', 'コンビニ');
ok(/店や会社の名前（例：コンビニ）にしても、部屋は同じ階のままです/.test(hint), 'MN-1 名前を直すときの説明');
let r = await rows();
ok(r.join('|') === '2階:201,202|1階:コンビニ,102', 'MN-2 建物の編集：コンビニは1階の102の前・「そのほか」はない ' + r.join('|'));
ok(JSON.stringify(await groups(hid)) === '["2階:201,202","1階:コンビニ,102"]', 'MN-3 部屋の入力・カードの階分け（unitGroups）も1階 ' + JSON.stringify(await groups(hid)));
ok(await pg.evaluate(h => { const x = houseById(h); return x.units.includes('101') && x.ul['101'] === 'コンビニ'; }, hid), 'MN-4 データは元の番号101のまま（記録はそのまま）');
await pg.click('[data-badd="|1"]'); await pg.waitForTimeout(400);
ok(JSON.stringify(await pg.evaluate(h => houseById(h).units, hid)) === '["101","102","103","201","202"]', 'MN-5 1階の「＋」は103（101とかさならない）・部屋の並びも元の番号の場所（続けて入力の順・監査 I-2） ' + JSON.stringify(await pg.evaluate(h => houseById(h).units, hid)));
if (SHOT) { await pg.evaluate(h => openBuilding(h), hid); await pg.waitForTimeout(300); await pg.screenshot({ path: SHOT + '-sp.png' }); }
// MN-6：階分けの画面（部屋の入力）でも「そのほか」が出ない
ok(await pg.evaluate(h => seqFloorGroups(houseById(h)).every(([g]) => g), hid), 'MN-6 続けて入力の階分けに「そのほか」がない');
ok(await pg.evaluate(h => roomsText(houseById(h), ['101', '102', '103']), hid) === '1階（3部屋）', 'MN-7 部屋の名前の短い形（1階の全部）');
// MN-8：番号にもどすと、ふつう
await ren(hid, '101', '101'); r = await rows();
ok(r.join('|') === '2階:201,202|1階:101,102,103', 'MN-8 名前を101にもどす ' + r.join('|'));
// MN-9：「セブン-イレブン」のようにハイフンの入った名前も同じ階（棟と読まない）
await ren(hid, '102', 'セブン-イレブン'); r = await rows();
ok(r.join('|') === '2階:201,202|1階:101,セブン-イレブン,103', 'MN-9 ハイフンの入った店の名前も1階 ' + r.join('|'));
ok(JSON.stringify(await groups(hid)) === '["2階:201,202","1階:101,セブン-イレブン,103"]', 'MN-10 unitGroups も棟にしない ' + JSON.stringify(await groups(hid)));
// MN-11：名前で足した店は「そのほか」のまま。えらぶと、階に入れるやり方を出す
const hid2 = await mk(['102', '201', 'コンビニ']);
await pg.evaluate(h => openBuilding(h), hid2); await pg.waitForTimeout(300);
r = await rows();
ok(r.join('|') === '2階:201|1階:102|そのほか:コンビニ', 'MN-11 名前で足した店はそのほか ' + r.join('|'));
await pg.click('[data-bt="コンビニ"]'); await pg.waitForTimeout(200);
ok(/その階の「＋」で部屋を足してから、その部屋の名前を直してください/.test(await pg.$eval('#sheet .bact', x => x.textContent)), 'MN-12 そのほかの部屋をえらぶと、階に入れるやり方の説明');
await pg.click('[data-bt="102"]'); await pg.waitForTimeout(200);
ok(!/その階の「＋」で/.test(await pg.$eval('#sheet .bact', x => x.textContent)), 'MN-13 階の中の部屋には、その説明を出さない');
// MN-14：棟の名前のある建物（A-101）も同じ棟・同じ階
const hid3 = await mk(['A-101', 'A-102', 'A-201', 'B-101']);
await ren(hid3, 'A-101', 'コンビニ');
ok(JSON.stringify(await groups(hid3)) === '["A棟:コンビニ,A-102,A-201","B棟:B-101"]', 'MN-14 棟の建物：A棟のまま ' + JSON.stringify(await groups(hid3)));
r = await rows();
ok(r.some(x => x === '1階:コンビニ,A-102'), 'MN-15 建物の編集でもA棟の1階 ' + r.join('|'));
// MN-16：2階を 101・102 と呼ぶ建物に店があっても、「＋」は 10x の呼び方（元の番号は2階）
const hid4 = await mk(['201', '202', '203'], { ul: { 201: '101', 202: '102', 203: '薬局' } });
await pg.evaluate(h => openBuilding(h), hid4); await pg.waitForTimeout(300);
r = await rows();
ok(r.join('|') === '2階:101,102,薬局|1階:', 'MN-16 呼び方のちがう階の店も2階 ' + r.join('|'));
await pg.click('[data-badd="|2"]'); await pg.waitForTimeout(400);
const u4 = await pg.evaluate(h => { const x = houseById(h); return x.units.map(u => u + '=' + uName(x, u)); }, hid4);
ok(u4.length === 4 && u4.some(s => /^20\d=10\d$/.test(s) && !['201=101', '202=102'].includes(s)), 'MN-17 「＋」は元の番号20x・名前10x ' + JSON.stringify(u4));
// MN-18：「部屋はまだ」の枠（1階）を店の名前にしても、こわれない（今までどおり、そのほか）
const hid5 = await mk(['1階', '2階'], { ul: { '1階': 'コンビニ' } });
await pg.evaluate(h => openBuilding(h), hid5); await pg.waitForTimeout(300);
ok((await rows()).length >= 1, 'MN-18 枠の名前を直した建物も開ける ' + (await rows()).join('|'));
// MN-21：数字の入った名前（まとめて変えた A-1・通し番号・○○2号店）は今までどおり
const hid6 = await mk(['101', '102', '103', '201'], { ul: { 101: 'A-1', 102: '2', 103: 'ローソン2号店' } });
await pg.evaluate(h => openBuilding(h), hid6); await pg.waitForTimeout(300);
r = await rows();
ok(r.join('|') === '2階:201|1階:|そのほか:2,A-1,ローソン2号店', 'MN-21 数字の入った名前は今までどおり（階に入れない） ' + r.join('|'));
ok((await groups(hid6)).some(g => g.startsWith('A棟:A-1')), 'MN-22 A-1 は今までどおり A棟 ' + JSON.stringify(await groups(hid6)));
// MN-23〜26：頭の文字を足した（東-101）・階を文字にした（A-1）建物では、今までどおり（店だけ別の棟に出ない・監査 I-1）
const hid7 = await mk(['101', '102', '201', '202'], { ul: { 101: '東-101', 102: '東-102', 201: '東-201', 202: '東-202' } });
const hint7 = await ren(hid7, '101', 'コンビニ');
ok(!/同じ階のままです/.test(hint7), 'MN-23 東-101 の建物では「同じ階のまま」の説明を出さない');
r = await rows();
ok(r.join('|') === '2階:東-201,東-202|1階:東-102|そのほか:コンビニ', 'MN-24 東-101 の建物：今までどおりそのほか（棟の名前なしの行を作らない） ' + r.join('|'));
ok(JSON.stringify(await groups(hid7)) === '["そのほか:コンビニ","東棟:東-102,東-201,東-202"]', 'MN-25 東-101 の建物の unitGroups も今までどおり ' + JSON.stringify(await groups(hid7)));
const hid8 = await mk(['101', '102', '201'], { ul: { 101: 'コンビニ', 102: 'A-2', 201: 'B-1' } });
ok(JSON.stringify(await groups(hid8)) === '["そのほか:コンビニ","A棟:A-2","B棟:B-1"]', 'MN-26 A-1 の建物も今までどおり ' + JSON.stringify(await groups(hid8)));
await pg.evaluate(h => openBuilding(h), hid8); await pg.waitForTimeout(300);
await pg.click('[data-bt="102"]'); await pg.waitForTimeout(200);
ok(!/その階の「＋」で/.test(await pg.$eval('#sheet .bact', x => x.textContent)), 'MN-27 名前を変えた部屋（A-2）には「＋で足してから」の説明を出さない（監査 Minor-3）');
// MN-28：呼び方のちがう階（2階を 102・103 と呼ぶ）の店は、元の番号の順で先頭（監査 Minor-1）
const hid9 = await mk(['201', '202', '203'], { ul: { 201: 'コンビニ', 202: '102', 203: '103' } });
await pg.evaluate(h => openBuilding(h), hid9); await pg.waitForTimeout(300);
r = await rows();
ok(r[0] === '2階:コンビニ,102,103', 'MN-28 呼び方のちがう階の店も、元の番号の順 ' + r.join('|'));
// MN-29：その階の「上に階を足す」は、呼び方のちがう名前の形のまま（店を入れずに決める・監査 Minor-2）
const hid10 = await mk(['301', '302', '303'], { ul: { 301: 'コンビニ', 302: '102', 303: '103' } });
const up9 = await pg.evaluate(h => { const x = houseById(h), g = bldLayout(x).groups[0]; return nextFloorUnits(x, g).map(y => y.key + '=' + y.name); }, hid10);
ok(JSON.stringify(up9) === '["401=201","402=202","403=203"]', 'MN-29 上に階を足す ' + JSON.stringify(up9));
// MN-30：後ろに「号」を足した建物（101号）も今までどおり（再監査 I-1）
const hid11 = await mk(['101', '102', '201'], { ul: { 101: 'コンビニ', 102: '102号', 201: '201号' } });
ok(JSON.stringify(await groups(hid11)) === '["そのほか:コンビニ,102号,201号"]', 'MN-30 101号の建物は今までどおり ' + JSON.stringify(await groups(hid11)));
// MN-19：PC の幅でも同じ
await pg.setViewportSize({ width: 1280, height: 900 });
await pg.evaluate(h => openBuilding(h), hid); await pg.waitForTimeout(300);
r = await rows();
ok(r.join('|') === '2階:201,202|1階:101,セブン-イレブン,103', 'MN-19 PCの幅 ' + r.join('|'));
if (SHOT) await pg.screenshot({ path: SHOT + '-pc.png' });
ok(!errs.length, 'MN-20 画面のエラーなし ' + errs.join(' / '));
console.log(`heya-mise-namae: ${n - fails}/${n} 合格`);
await b.close(); process.exit(fails ? 1 : 0);
