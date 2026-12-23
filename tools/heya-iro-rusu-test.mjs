// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/heya-iro-rusu-test.mjs [ポート]
// 2026-12-19（R A さんへの報告）：自分の区域の留守宅カードで集合住宅を回るとき、部屋のボタンに受け取る前の結果（会・留）の色が付かず、
// 下の「前回：会えた」と食い違っていた。留守宅カードで回るときは、受け取る前の結果の色も出す（緑のチェック・見出しの数は今の巡回のまま）
//  HI-1  区域を持っていない人：前の結果の色（今までどおり）
//  HI-2  自分の区域（カードなし）：色は今の巡回の結果だけ（総点検 L5）。受け取る前の会・留は、白いボタンに字だけ（2026-12-19）
//  HI-3  自分の区域＋自分の留守宅カード：前の結果の色。緑のチェック・見出しの数は今の巡回のまま
//  HI-4  グループの留守宅カードで一緒に回る人：前の結果の色
//  HI-5  ほかの区域のカード・終えたカード・ほかの人のカード（一緒に回らない）・期限の切れたカード・一緒に回る期限の切れた人・
//        この建物の部屋が入っていないカード・カードの画面を開いていない（区域カードとして回る）：今の巡回の結果だけ
//  HI-9  点線は「最近会えた家」の日数（skipDays）の中の結果だけ・前回の行の「受け取る前」の札
//  HI-8  見本のカード（dummy）・続きから受け取った区域（roundFrom）でも、カードの画面なら前の結果の色
//  HI-6  受け取る前に会えて、受け取ったあとに留守：今の巡回では「留」・カードのときも前の巡回の「会」にはしない
//  HI-7  スマホ・PC の幅で、画面のエラーがない
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};";
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0, all = 0;
const ok = (c, name, got) => { all++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

async function run(vp, tag) {
  const ctx = await b.newContext({ viewport: vp, timezoneId: 'Asia/Tokyo', locale: 'ja-JP' });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openAptSeq === 'function');
  await pg.waitForTimeout(800);
  await pg.evaluate(() => { document.querySelectorAll('.splash,#splash').forEach(e => e.remove()); D().settings.groupOn = 1; });
  // 場面：集合住宅の4部屋。u0＝20日前に会えた（ほかの人）・u1＝20日前に留守・u2＝昨日会えた（自分）・u3＝20日前に会えて、昨日留守
  // card：null／'mine'／'helper'／'other-terr'／'ended'／'other'（ほかの人のカード・一緒に回らない）／'expired'／'helper-old'／'nokeys'／'nofocus'／'dummy'／'cont'
  const scene = (holder, card, sd) => pg.evaluate(([holder, card, sd]) => {
    D().settings.skipDays = sd === undefined ? 30 : sd;
    const my = me().id, DAY = 864e5, now = Date.now(), iso = d => new Date(now - d * DAY).toISOString();
    const h = D().houses.find(x => x.type === 'apt' && x.units.length >= 4 && x.terrId && !hasSkip(x));
    const t = terrById(h.terrId), t2 = D().territories.find(x => x.id !== t.id);
    const [u0, u1, u2, u3] = h.units;
    h.units.forEach(u => { delete D().dnc[K(h.id, u)]; });
    D().visits = D().visits.filter(v => v.houseId !== h.id);
    D().visits.push({ id: 'hi0', houseId: h.id, unit: u0, result: 'met', at: iso(20), by: 'other' });
    D().visits.push({ id: 'hi1', houseId: h.id, unit: u1, result: 'away', at: iso(20), by: 'other' });
    D().visits.push({ id: 'hi2', houseId: h.id, unit: u2, result: 'met', at: iso(1), by: my });
    D().visits.push({ id: 'hi3a', houseId: h.id, unit: u3, result: 'met', at: iso(20), by: 'other' });
    D().visits.push({ id: 'hi3b', houseId: h.id, unit: u3, result: 'away', at: iso(1), by: my });
    buildIndex();
    t.holder = holder ? my : null; t.lentAt = holder ? iso(10) : null; t.helpers = []; delete t.roundFrom;
    if (card === 'cont') { t.roundFrom = iso(12); t.cont = 1; }
    if (!holder) { t.returnedAt = iso(5); }
    D().awayCards = [];
    if (card) {
      const grp = ['helper', 'other', 'helper-old'].includes(card);
      const other = h.units.length ? D().houses.find(x => x.id !== h.id && x.terrId === t.id) : null;
      const c = { id: 'chi', terrId: card === 'other-terr' ? t2.id : t.id, slot: 'wd-am', by: grp ? 'other' : my, at: iso(2), expiresAt: new Date(now + (card === 'expired' ? -1 : 5) * DAY).toISOString(),
        keys: card === 'nokeys' ? (other ? [K(other.id, '')] : []) : h.units.map(u => K(h.id, u)), all: 1 };
      if (card === 'ended') c.endedAt = iso(1);
      if (card === 'dummy') c.dummy = 1;
      if (grp) { c.group = 'g'; c.helpers = card === 'other' ? [] : [{ uid: my, until: new Date(now + (card === 'helper-old' ? -1 : 1) * DAY).toISOString() }]; c.mode = 'share'; c.parts = []; }
      D().awayCards.push(c);
    }
    focusCard = card && card !== 'nofocus' ? 'chi' : null;
    openAptSeq(h.id, h.units[0]); // 部屋を決めて開く（決めずに開くと、どの部屋もえらばれない・2026.13.246）
    const ch = [...document.querySelectorAll('#sheet .uchip')].slice(0, 4);
    return { st: ch.map(c => (c.className.match(/st-(\w+)/) || [])[1]).join(','), done: ch.map(c => c.classList.contains('donec') ? 1 : 0).join(''),
      head: document.querySelector('#sheet').textContent.slice(0, 120),
      glyph: ch.map(c => (c.querySelector('.ust') || {}).textContent || '').join(','),
      pv: ch.map(c => (c.className.match(/pv-(\w+)/) || [])[1] || '-').join(','),
      aria: ch.map(c => c.getAttribute('aria-label')).join('|'), tag: !!document.querySelector('#sheet .pvtag') };
  }, [holder, card, sd]);

  let r = await scene(false, null);
  ok(r.st === 'met,away,met,away' && r.pv === '-,-,-,-' && r.glyph === '会,留,会,留', `HI-1 [${tag}] 区域を持っていない人：前の結果の色`, r);
  r = await scene(true, null);
  ok(r.st === 'new,new,met,away' && r.done === '0011' && r.pv === 'met,away,-,-' && r.glyph === '会,留,会,留' && /受け取る前 会えた/.test(r.aria) && /受け取る前 留守/.test(r.aria),
    `HI-2 [${tag}] 自分の区域（カードなし）：色は今の巡回だけ・受け取る前の結果は白いボタンに字だけ（pv）`, r);
  r = await scene(true, 'mine');
  ok(r.st === 'met,away,met,away' && r.pv === '-,-,-,-' && r.glyph === '会,留,会,留' && r.done === '0011' && /受け取ってから訪ねた部屋 2 \/ /.test(r.head), `HI-3 [${tag}] 自分の区域＋自分の留守宅カード：前の結果の色・緑のチェックと数は今の巡回`, r);
  r = await scene(true, 'helper');
  ok(r.st === 'met,away,met,away', `HI-4 [${tag}] グループの留守宅カードで一緒に回る人：前の結果の色`, r);
  for (const c of ['other-terr', 'ended', 'other', 'expired', 'helper-old', 'nokeys', 'nofocus']) {
    r = await scene(true, c);
    ok(r.st === 'new,new,met,away' && r.pv === 'met,away,-,-', `HI-5 [${tag}] カード「${c}」：今の巡回の結果だけ`, r);
  }
  r = await scene(true, 'mine');
  ok(r.st.split(',')[3] === 'away', `HI-6 [${tag}] 受け取る前に会えて、あとで留守：カードのときも「留」`, r);
  ok(r.tag === false, `HI-9 [${tag}] 今の部屋（u0）が留守宅カードの色のときは「受け取る前」の札を出さない`, r);
  r = await scene(true, null);
  ok(r.tag === true, `HI-9 [${tag}] 今の部屋が点線のときは、前回の行に「受け取る前」の札`, r);
  r = await scene(true, null, 10);
  ok(r.st === 'new,new,met,away' && r.pv === '-,-,-,-' && r.glyph === ',,会,留' && !r.tag, `HI-9 [${tag}] 「最近会えた家」の日数（10日）より前の結果は、点線にしない`, r);
  r = await scene(true, null, 0);
  ok(r.pv === '-,-,-,-', `HI-9 [${tag}] 「最近会えた家」を使わない（0日）ときは、点線を出さない`, r);
  r = await scene(true, 'dummy');
  ok(r.st === 'met,away,met,away', `HI-8 [${tag}] 見本のカード：前の結果の色`, r);
  r = await scene(true, 'cont');
  ok(r.st === 'met,away,met,away' && r.done === '0011', `HI-8 [${tag}] 続きから受け取った区域＋カード：前の結果の色・緑のチェックは今の巡回`, r);
  ok(!errs.length, `HI-7 [${tag}] 画面のエラーがない`, errs);
  await ctx.close();
}
await run({ width: 390, height: 844 }, 'スマホ');
await run({ width: 1280, height: 860 }, 'PC');
await b.close();
console.log(`\n${all - ng}/${all} 合格`);
process.exit(ng ? 1 : 0);
