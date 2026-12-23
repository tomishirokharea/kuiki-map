// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/heya-chui-test.mjs [ポート]
// 2026-12-22 R A さんの声：集合住宅を開いても、どの部屋にどんな注意があるか分からない（地図の！は出ている）。
// 注意を押したら、少ないタップで直したり外したりしたい。
//  HC-1  部屋の一覧：注意のある部屋（「家id|部屋」のキー・場所だけの印の room）に「！」、ない部屋には出ない
//  HC-2  開いたとき（注意のない部屋がえらばれていても）、注意の枠に建物と全部の部屋の注意が部屋の順に出る
//  HC-3  注意のある部屋をえらぶと、その行が「いまの部屋」
//  HC-4  注意の行を押す → 直す画面（文が入っている）→ 保存すると文が変わり、同じ部屋の画面にもどる
//  HC-5  外す → 確かめで「やめる」→ 直す画面のまま・注意は残る
//  HC-6  外す → 確かめで「外す」→ 注意が消え、部屋の「！」も消え、同じ部屋の画面にもどる
//  HC-7  一戸建ての記録の画面でも、注意を押すと直せて、もとの画面にもどる
//  HC-8  変えずに保存 → 何も変えずにもどる（記録の at も変わらない）
//  HC-9  部屋の名前を店の名前に直した部屋（ul）でも、その部屋に「！」が出る
//  HC-10 スペイン語：注意の枠と直す画面に日本語が残らない
//  HC-11 スマホ・PC の幅で、画面のエラーがない・部屋の！が画面の中
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const cfg = lang => `window.KUIKI_CONFIG={apiUrl:'',lang:'${lang}',homeView:[26.18,127.68],homeZoom:16,ageData:true};`;
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0, all = 0;
const ok = (c, name, got) => { all++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };
const JP = /[\u3040-\u30ff\u4e00-\u9fff]/;

async function run(vp, tag, lang) {
  const ctx = await b.newContext({ viewport: vp, timezoneId: 'Asia/Tokyo', locale: 'ja-JP' });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.addInitScript(l => { try { localStorage.setItem('kuiki_lang', l); } catch (e) {} }, lang);
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: cfg(lang) }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof openAptSeq === 'function' && typeof window.openChuiEdit === 'function');
  await pg.waitForTimeout(800);
  await pg.evaluate(() => document.querySelectorAll('.splash,#splash').forEach(e => e.remove()));

  // 建物：部屋[1] に「家id|部屋」の注意、部屋[3] に場所だけの印（room）の注意、建物ぜんたいの注意。部屋[0] をえらんで開く
  const setup = () => pg.evaluate(async () => {
    const h = D().houses.find(x => x.type === 'apt' && x.units.length >= 10 && x.terrId && !hasSkip(x) && x.units.every(u => /^\d{3,4}$/.test(u)));
    D().caution = {};
    h.units.forEach(u => { delete D().dnc[K(h.id, u)]; });
    delete D().dnc[K(h.id, '')];
    delete h.ul;
    D().caution[K(h.id, h.units[1])] = { n: '犬がいます', s: 'pub', at: '2026-12-01T00:00:00.000Z' };
    D().caution['pin:hc1'] = { n: '夜勤', s: 'kml', at: '2026-12-01T00:00:00.000Z', p: 1, room: h.units[3], h: h.id, lat: h.lat, lng: h.lng };
    D().caution[K(h.id, '')] = { n: 'オートロック', s: 'adm', at: '2026-12-01T00:00:00.000Z' };
    window.__h = h.id;
    openAptSeq(h.id, h.units[0]);
    await new Promise(r => setTimeout(r, 300));
    return { id: h.id, units: h.units };
  });
  const look = () => pg.evaluate(() => {
    const S = document.querySelector('#sheet');
    const chips = [...S.querySelectorAll('.uchip')].map(c => ({ j: Number(c.dataset.jump), cau: !!c.querySelector('.ucau'), al: c.getAttribute('aria-label') }));
    const rows = [...S.querySelectorAll('.notice.chui li')].map(li => ({ t: li.innerText.replace(/\s+/g, ' ').trim(), cur: li.classList.contains('cur'), btn: !!li.querySelector('[data-chedit]') }));
    const room = S.querySelector('.seqroom b');
    return { chips, rows, room: room ? room.textContent : null, edit: !!S.querySelector('#ceN'), notice: (S.querySelector('.notice.chui') || {}).innerText || '' };
  });

  const H = await setup();
  let r = await look();
  if (lang === 'ja') {
    const withCau = r.chips.filter(c => c.cau).map(c => c.j);
    ok(withCau.length === 2 && withCau.includes(1) && withCau.includes(3) && /注意あり/.test(r.chips.find(c => c.j === 1).al), `HC-1 [${tag}] 注意のある部屋だけに！`, withCau);
    ok(r.rows.length === 3 && /^建物：オートロック/.test(r.rows[0].t) && r.rows[1].t.startsWith(`${H.units[1]}号室：犬がいます`) && r.rows[2].t.startsWith(`${H.units[3]}号室：夜勤`) && r.rows.every(x => !x.cur),
      `HC-2 [${tag}] 開いたときから建物と全部の部屋の注意`, r.rows);
    // HC-15 区域係でない人：場所だけの注意（pin・マイマップから）は直せない（サーバーと同じ）→ 押せる行にしない。家につながった注意は押せる
    ok(r.rows[0].btn && r.rows[1].btn && !r.rows[2].btn && await pg.evaluate(() => !isAdmin()), `HC-15 [${tag}] 係以外は場所だけの注意を押せない`, r.rows);
    await pg.click(`#sheet .uchip[data-jump="3"]`); await pg.waitForTimeout(150);
    r = await look();
    ok(r.rows[0].cur && /夜勤/.test(r.rows[0].t) && /いまの部屋/.test(r.rows[0].t) && r.rows.filter(x => x.cur).length === 1 && /^建物/.test(r.rows[1].t), `HC-3 [${tag}] えらんだ部屋の行が「いまの部屋」でいちばん上`, r.rows);
    // HC-13 会えたを押したあと（年代などの途中）は、注意を押しても入力が消えないよう、直すボタンを出さない
    { const bb = await pg.locator('#sheet [data-res="away"]').boundingBox(); await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await pg.mouse.down(); await pg.waitForTimeout(1200); await pg.mouse.up(); await pg.waitForTimeout(200); }
    const r13 = await pg.evaluate(() => ({ step: !!document.querySelector('#sheet [data-fol]'), btn: document.querySelectorAll('#sheet [data-chedit]').length, rows: document.querySelectorAll('#sheet .notice.chui li').length }));
    ok(r13.step && r13.btn === 0 && r13.rows === 3, `HC-13 [${tag}] 記録の途中は直すボタンを出さない（注意は出る）`, r13);
    await pg.evaluate(() => openAptSeq(window.__h, houseById(window.__h).units[3])); await pg.waitForTimeout(150);

    // HC-4 直す
    await pg.locator('#sheet .notice.chui li', { hasText: '犬' }).locator('[data-chedit]').click(); await pg.waitForTimeout(150);
    r = await look();
    const val = await pg.$eval('#ceN', e => e.value).catch(() => null);
    ok(r.edit && val === '犬がいます', `HC-4a [${tag}] 押すと直す画面（文が入っている）`, { val });
    await pg.fill('#ceN', '大きい犬がいます'); await pg.click('#ceSave'); await pg.waitForTimeout(200);
    r = await look();
    const n1 = await pg.evaluate(u => D().caution[K(window.__h, u)].n, H.units[1]);
    ok(n1 === '大きい犬がいます' && r.room === H.units[3] && !r.edit && r.rows.some(x => x.t.includes('大きい犬がいます')), `HC-4b [${tag}] 保存して同じ部屋にもどる`, { n1, room: r.room });

    // ここから下は区域係（場所だけの注意も直せる・外せる）
    await pg.evaluate(() => { const a = D().users.find(u => u.role === 'admin'); window.__me0 = D().currentUser; D().currentUser = a.id; openAptSeq(window.__h, houseById(window.__h).units[3]); }); await pg.waitForTimeout(200);
    // HC-8 変えずに保存
    await pg.locator('#sheet .notice.chui li', { hasText: '夜勤' }).locator('[data-chedit]').click(); await pg.waitForTimeout(150);
    await pg.click('#ceSave'); await pg.waitForTimeout(150);
    const at8 = await pg.evaluate(() => D().caution['pin:hc1'].at);
    r = await look();
    ok(at8 === '2026-12-01T00:00:00.000Z' && r.room === H.units[3] && !r.edit, `HC-8 [${tag}] 変えずに保存は何も変えない`, { at8 });

    // HC-5 外す → やめる
    await pg.locator('#sheet .notice.chui li', { hasText: '夜勤' }).locator('[data-chedit]').click(); await pg.waitForTimeout(150);
    await pg.click('#ceDel'); await pg.waitForTimeout(150);
    await pg.click('#askBox [data-askno].askbtn'); await pg.waitForTimeout(150);
    r = await look();
    ok(r.edit && await pg.evaluate(() => !!D().caution['pin:hc1']), `HC-5 [${tag}] やめると直す画面のまま・注意は残る`, r.edit);

    // HC-6 外す → 外す
    await pg.click('#ceDel'); await pg.waitForTimeout(150);
    await pg.click('#askBox [data-askyes]'); await pg.waitForTimeout(250);
    r = await look();
    ok(await pg.evaluate(() => !D().caution['pin:hc1']) && !r.edit && r.room === H.units[3] && !r.chips.find(c => c.j === 3).cau && r.rows.length === 2,
      `HC-6 [${tag}] 外すと消え、！も消えて同じ部屋にもどる`, r);
    // HC-12 お知らせの「取り消す」：注意がもどり、同じ部屋の画面が開いたまま
    await pg.evaluate(() => { const b = [...document.querySelectorAll('#toast button')].find(x => /取り消/.test(x.textContent)); if (b) b.click(); });
    await pg.waitForTimeout(300);
    r = await look();
    ok(await pg.evaluate(() => !!D().caution['pin:hc1']) && r.room === H.units[3] && r.chips.find(c => c.j === 3).cau, `HC-12 [${tag}] 取り消すと注意がもどり、同じ部屋の画面`, r.room);

    await pg.evaluate(() => { D().currentUser = window.__me0; });
    // HC-14 ほかの部屋の注意が7件からは、たたむ（いまの部屋の注意は外に出る）
    const r14 = await pg.evaluate(async () => {
      const h = houseById(window.__h);
      const us = h.units.filter((u, i) => i !== 1 && i !== 3).slice(0, 7);
      us.forEach((u, i) => { D().caution[K(h.id, u)] = { n: 'テスト' + i, s: 'pub' }; });
      openAptSeq(h.id, h.units[1]); await new Promise(r => setTimeout(r, 200));
      const n = document.querySelector('#sheet .notice.chui');
      const outer = [...n.querySelectorAll(':scope > ul > li:not(.chmore)')].map(x => x.innerText);
      const out = { more: !!n.querySelector('.chmore details:not([open])'), top: outer[0], bldOut: outer.some(t => /^建物/.test(t)), sum: (n.querySelector('.chmore summary') || {}).textContent };
      const enough = us.length === 7;
      us.forEach(u => { delete D().caution[K(h.id, u)]; });
      out.enough = enough;
      return out;
    });
    ok(r14.enough && r14.more && r14.bldOut && /犬/.test(r14.top) && /ほかの部屋の注意（\d+件）/.test(r14.sum), `HC-14 [${tag}] 多いときはほかの部屋をたたむ`, r14);
    // HC-9 店の名前にした部屋
    await pg.evaluate(u => { const h = houseById(window.__h); h.ul = { [u]: 'コンビニ' }; openAptSeq(h.id, h.units[0]); }, H.units[1]); await pg.waitForTimeout(200);
    r = await look();
    ok(r.chips.find(c => c.j === 1).cau && r.rows.some(x => /コンビニ.*大きい犬/.test(x.t)), `HC-9 [${tag}] 店の名前にした部屋にも！`, r.rows);
    await pg.evaluate(() => { delete houseById(window.__h).ul; });

    // HC-7 一戸建て
    const hh = await pg.evaluate(async () => {
      const h = D().houses.find(x => x.type === 'house' && x.terrId && !D().dnc[K(x.id, '')]);
      D().caution[K(h.id, '')] = { n: '午前は控える', s: 'pub', at: '2026-12-01T00:00:00.000Z' };
      openTarget(h.id, '', false); await new Promise(r => setTimeout(r, 200));
      return h.id;
    });
    await pg.click('#sheet .notice.chui [data-chedit]'); await pg.waitForTimeout(150);
    await pg.fill('#ceN', '午後に訪ねる'); await pg.click('#ceSave'); await pg.waitForTimeout(200);
    const r7 = await pg.evaluate(id => ({ n: D().caution[K(id, '')].n, back: !document.querySelector('#ceN') && /午後に訪ねる/.test((document.querySelector('#sheet .notice.chui') || {}).innerText || '') }), hh);
    ok(r7.n === '午後に訪ねる' && r7.back, `HC-7 [${tag}] 一戸建てでも直してもどる`, r7);

    // HC-11 ！が画面の中（はみ出して切れていない）
    await pg.evaluate(() => openAptSeq(window.__h, houseById(window.__h).units[0])); await pg.waitForTimeout(200);
    const inb = await pg.evaluate(() => { const e = document.querySelector('#sheet .uchip .ucau'); if (!e) return null; const a = e.getBoundingClientRect(), s = document.querySelector('#sheet').getBoundingClientRect(); return a.left >= s.left && a.right <= s.right && a.width >= 16; });
    ok(inb === true, `HC-11a [${tag}] 部屋の！が画面の中`, inb);
  } else {
    await pg.locator('#sheet .notice.chui li', { hasText: '犬' }).locator('[data-chedit]').click(); await pg.waitForTimeout(400);
    const ed = await pg.evaluate(() => { const S = document.querySelector('#sheet').cloneNode(true); S.querySelectorAll('[data-notr],textarea').forEach(e => e.remove()); return S.innerText; });
    await pg.click('#ceBack'); await pg.waitForTimeout(400);
    const nt = await pg.evaluate(() => { const S = document.querySelector('#sheet .notice.chui').cloneNode(true); S.querySelectorAll('[data-notr]').forEach(e => e.remove()); return S.innerText; });
    ok(!JP.test(ed) && !JP.test(nt), `HC-10 [${tag}] スペイン語で日本語が残らない`, { ed, nt });
  }
  ok(errs.length === 0, `HC-11b [${tag}] 画面のエラーなし`, errs);
  await ctx.close();
}
await run({ width: 375, height: 667 }, 'スマホ', 'ja');
await run({ width: 1280, height: 900 }, 'PC', 'ja');
await run({ width: 390, height: 844 }, 'スマホ・es', 'es');
await b.close();
console.log(`heya-chui: ${all - ng}/${all} 合格`);
process.exit(ng ? 1 : 0);
