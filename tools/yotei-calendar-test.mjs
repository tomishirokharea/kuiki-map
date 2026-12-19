// 使い方：サイトを http://localhost:8765 で開いた状態で
//   node tools/yotei-calendar-test.mjs [ポート]
// 2026-12-18（R A さんの依頼）：ホームの「奉仕の予定」のカレンダーを作り直す（2026.13.220）。
//  YC-1   月のます目：前後の月の日もならび、祝日はいつも出る（うすい赤・短い名前・見出しに名前）。今日に印
//  YC-2   集まりの札：見える予定は今と同じ（全体＋自分のグループ、区域係は全部）。札は「時刻＋グループの頭の字」。2件まで＋「+N」
//  YC-3   日を押すと、同じ画面の下にその日の予定（集まり・自分の予定・再訪問の約束）。その日の予定が見えるところまで動く
//  YC-4   その日の奉仕時間：−／＋・数字を入れる・保存。保存する前に描き直しても、入れかけの時間が残る。先の日は計画だけ
//  YC-5   予定を入れる入口は「この日に予定を入れる」だけ（上の「＋ 集まりの予定を入れる」はない）。伝道者はすぐ自分の予定の画面
//  YC-6   司会者・監督・区域係は、はじめに「自分だけの予定／奉仕の集まり」をえらぶ。集まりは今の入力画面で、押した日が入っている
//  YC-7   自分の予定の画面：集まりの画面と同じ作り（いつ・なにをする・下にまとめと もどる／保存する）。内容がないと保存しない
//  YC-8   日の長押し（0.5秒）で予定を入れる画面。ふつうに押したときは開かない
//  YC-9   カレンダーを左右にはらうと月が変わる（左＝次の月）。たてに動かしたときは変わらない。「今日」でもどる
//  YC-10  自分の予定を押すと「Googleカレンダーに入れる・消す」。消すと消える
//  YC-11  前の「この日」の画面を呼んでいたところ（記録のあとの「直す」）は、ホームのその日をえらぶ
//  YC-12  かんたんモード：カレンダーは「カレンダーで見る」の中。「これからの予定」の自分の予定を押すと、カレンダーを開いてその日
//  YC-13  iPhone（390・320）・PC・文字の大きさ「もっと大きい」で、横にはみ出さない
//  YC-14  集まりの予定を押すと、今と同じ操作の画面（直す・消す）。スワイプの編集・削除も今と同じ
//  YC-15  画面のエラーがない
import { chromium } from 'playwright';
const port = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '8765';
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16};";
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0, all = 0;
const ok = (c, name, got) => { all++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };
const wait = ms => new Promise(r => setTimeout(r, ms));

async function newPage(vp = { width: 390, height: 844 }, touch = true, mode = 'detail', q = '') {
  const ctx = await b.newContext({ viewport: vp, timezoneId: 'Asia/Tokyo', hasTouch: touch, isMobile: touch, locale: 'ja-JP' });
  // 今日を 2026-12-19（土）9:00 に決める（祝日・今日の印を決まった形で試す）
  await ctx.addInitScript(() => {
    const T = new Date('2026-12-19T09:00:00+09:00').getTime(), D0 = Date, off = T - D0.now();
    class FD extends D0 { constructor(...a) { if (!a.length) super(D0.now() + off); else super(...a); } static now() { return D0.now() + off; } }
    window.Date = FD;
  });
  const pg = await ctx.newPage();
  pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e) + (process.env.STK ? e.stack : '')));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  await pg.goto(`http://localhost:${port}/index.html${q}`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof calHtml === 'function');
  await pg.waitForTimeout(800);
  await pg.evaluate(mode => {
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    const hl = document.getElementById('hello'); if (hl) hl.hidden = true;
    UI.hello = 'off'; UI.mode = mode; UI.fTime = 'on';
    window.__orig = JSON.parse(JSON.stringify({ role: me().role, overseer: me().overseer, leader: me().leader, group: me().group }));
    // 試験の予定：全体（水 19:00）・北・南・自分の予定・計画・記録
    const g = groupsAll();
    D().schedules = [
      { id: 'tA', date: '2026-12-23', time: '19:00', end: '20:00', group: '', place: '会館', note: '全体の集まり', host: '司会A', by: 'x', at: '' },
      { id: 'tN', date: '2026-12-19', time: '09:30', end: '11:30', group: g[0], place: '北公民館の前', note: '', by: 'x', at: '' },
      { id: 'tS', date: '2026-12-19', time: '10:00', end: '', group: g[1], place: '南の会館', note: '', by: 'x', at: '' },
      { id: 'tN2', date: '2026-12-19', time: '13:00', end: '', group: g[0], place: '駅', note: '', by: 'x', at: '' },
      { id: 'tN3', date: '2026-12-19', time: '15:00', end: '', group: g[0], place: '公園', note: '', by: 'x', at: '' }];
    const o = myData(); o.events = [{ id: 'e1', date: '2026-12-22', time: '15:00', title: '病院' }]; o.log = { '2026-12-16': 60 }; o.plan = { '2026-12-26': 120 }; mySave(o);
    calMonth = null; calSel = null; calMinDraft = null;
    showView('home'); renderHome();
  }, mode);
  return pg;
}
const as = (pg, role) => pg.evaluate(role => {
  closeSheet();
  const m = me(); Object.assign(m, window.__orig);
  const g = groupsAll();
  if (role === 'admin') m.role = 'admin';
  else { m.role = 'user'; m.group = g[0]; m.overseer = role === 'ov'; m.leader = role === 'lead'; }
  renderHome();
}, role);
const cellText = (pg, d) => pg.evaluate(d => { const c = document.querySelector(`.kc-d[data-day="${d}"]`); return c ? c.textContent.replace(/\s+/g, ' ').trim() : null; }, d);
const dayText = pg => pg.evaluate(() => { const c = document.querySelector('#kcDay'); return c ? c.textContent.replace(/\s+/g, ' ').trim() : null; });

/* ---------- 伝道者（北グループ・集まりを入れられない） ---------- */
{
  const pg = await newPage();
  await as(pg, 'pub');
  const head = await pg.evaluate(() => document.querySelector('.kc-head b').textContent);
  ok(head === '2026年12月', 'YC-1 今月の見出し', head);
  const n = await pg.$$eval('.kc-d', a => a.length);
  ok(n % 7 === 0 && n >= 35, 'YC-1 前後の月の日もならぶ（7の倍数）', n);
  ok(await pg.evaluate(() => document.querySelector('.kc-d[data-day="2026-11-29"]').classList.contains('out')), 'YC-1 前の月の日は薄い', '');
  ok(await pg.evaluate(() => document.querySelector('.kc-d[data-day="2026-12-19"]').classList.contains('today')), 'YC-1 今日に印', '');
  await pg.click('.kc-nav[data-cm="1"]'); await wait(200);
  const jan = await pg.evaluate(() => { const c = document.querySelector('.kc-d[data-day="2027-01-01"]'); return [c.classList.contains('hol'), c.querySelector('.kc-hn') && c.querySelector('.kc-hn').textContent, (c.getAttribute('aria-label') || '').includes('元日')]; });
  ok(jan[0] && jan[1] === '元日' && jan[2], 'YC-1 祝日（元日）はうすい赤・名前・読み上げ', jan);
  const sei = await cellText(pg, '2027-01-11');
  ok(/成人/.test(sei), 'YC-1 成人の日は短い名前「成人」', sei);
  await pg.click('.kc-d[data-day="2027-01-11"]'); await wait(300);
  ok(/成人の日/.test(await dayText(pg)), 'YC-1 その日の見出しに祝日の名前', await dayText(pg));
  await pg.click('[data-cmtoday]'); await wait(200);
  ok(await pg.evaluate(() => document.querySelector('.kc-head b').textContent === '2026年12月' && document.querySelector('#kcDay').dataset.date === '2026-12-19'), 'YC-9 「今日」で今月・今日にもどる', '');

  const c19 = await cellText(pg, '2026-12-19');
  const G = await pg.evaluate(() => groupsAll().slice(0, 2).map(g => [...g][0]));
  ok(c19.includes('9:30' + G[0]) && !c19.includes('10時' + G[1]) && /\+1/.test(c19), 'YC-2 伝道者：自分のグループだけ・札「9:30＋グループの頭の字」・2件まで＋「+1」', [c19, G]);
  const c23 = await cellText(pg, '2026-12-23');
  ok(/19時全/.test(c23), 'YC-2 全体の集まりの札「19時全」', c23);
  const c22 = await cellText(pg, '2026-12-22');
  ok(/15:00/.test(c22) && await pg.evaluate(() => !!document.querySelector('.kc-d[data-day="2026-12-22"] .kc-mine')), 'YC-2 自分の予定は線つきの字', c22);
  ok(/1h/.test(await cellText(pg, '2026-12-16')) && /2h/.test(await cellText(pg, '2026-12-26')), 'YC-2 奉仕した時間・計画が右下', '');
  ok(!(await pg.$('#homeScNew')), 'YC-5 上の「＋ 集まりの予定を入れる」はない', '');

  // YC-3 日を押す → 下にその日の予定・そこまで動く
  await pg.evaluate(() => scrollTo(0, 0));
  await pg.click('.kc-d[data-day="2026-12-22"]'); await wait(1200);
  const t22 = await dayText(pg);
  ok(/12月22日（火）/.test(t22) && /病院/.test(t22) && /自分の予定/.test(t22), 'YC-3 押した日の予定が下に出る（自分の予定）', t22);
  const top = await pg.evaluate(() => document.querySelector('#kcDay').getBoundingClientRect().top);
  const atEnd = await pg.evaluate(() => { const v = document.querySelector('#view-home'); return v.scrollTop > 0 && v.scrollTop + v.clientHeight >= v.scrollHeight - 2; });
  ok(top >= 0 && (top < 844 * 0.5 || (atEnd && top < 844 - 200)), 'YC-3 その日の予定が見えるところまで動く（下が足りないときは、いちばん下まで）', [top, atEnd]);
  ok(await pg.evaluate(() => document.querySelector('.kc-d[data-day="2026-12-22"]').getAttribute('aria-pressed') === 'true'), 'YC-3 えらんだ日に印（aria-pressed）', '');

  // YC-4 奉仕時間
  await pg.click('.kc-d[data-day="2026-12-16"]'); await wait(400);
  ok(await pg.evaluate(() => document.querySelector('#dMinH').value === '1' && document.querySelector('#dMinM').value === '0'), 'YC-4 記録した時間が出る（1時間0分）', '');
  await pg.click('#kcDay [data-dm="15"]'); await pg.click('#kcDay [data-dm="15"]');
  await pg.evaluate(() => renderHome()); // 保存する前に描き直しても残る
  ok(await pg.evaluate(() => document.querySelector('#dMinH').value === '1' && document.querySelector('#dMinM').value === '30'), 'YC-4 −／＋・描き直しても入れかけが残る', await pg.evaluate(() => [document.querySelector('#dMinH').value, document.querySelector('#dMinM').value]));
  await pg.fill('#dMinM', '45'); await pg.click('#kcMinSave'); await wait(200);
  ok(await pg.evaluate(() => myData().log['2026-12-16'] === 105), 'YC-4 数字を入れて保存（1時間45分）', await pg.evaluate(() => myData().log['2026-12-16']));
  await pg.click('.kc-d[data-day="2026-12-26"]'); await wait(300);
  ok(await pg.evaluate(() => !document.querySelector('#dMinH') && /この日の計画 2時間/.test(document.querySelector('#kcDay').textContent)), 'YC-4 先の日は計画だけ', await dayText(pg));

  // YC-5・YC-7 伝道者：すぐ自分の予定の画面
  await pg.click('#kcAdd'); await wait(300);
  const f = await pg.evaluate(() => ({ t: document.querySelector('#sheetTitle').textContent, date: document.querySelector('#evDate').value, steps: [...document.querySelectorAll('#sheet [data-sfgo]')].map(x => x.textContent), sf: document.querySelector('#sheet').classList.contains('sf-sheet'), foot: !!document.querySelector('#sheet .sf-foot #evSave'), sum: document.querySelector('#evSum').textContent }));
  ok(f.t === '自分の予定を入れる' && f.date === '2026-12-26', 'YC-5 伝道者は選ばずに自分の予定の画面・押した日が入る', f);
  ok(f.sf && f.foot && f.steps.join('/') === 'いつ/なにをする' && /12月26日/.test(f.sum), 'YC-7 集まりの画面と同じ作り（印・まとめ・もどる／保存する）', f);
  await pg.click('#evSave'); await wait(200);
  ok(await pg.evaluate(() => !document.querySelector('#sheet').hidden && document.querySelector('#evTitle').getAttribute('aria-invalid') === 'true' && !document.querySelector('#evTitleErr').hidden), 'YC-7 内容がないと保存しない（欄に印）', '');
  await pg.fill('#evTitle', '〇〇さんと奉仕');
  await pg.evaluate(() => { const e = document.querySelector('#evTime'); e.value = '14:00'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(await pg.evaluate(() => document.querySelector('#evTimeV').textContent === '14:00' && !document.querySelector('#evTimeClear').hidden), 'YC-7 時刻の板と消すボタン', '');
  await pg.click('#evSave'); await wait(300);
  const saved = await pg.evaluate(() => myData().events.find(e => e.title === '〇〇さんと奉仕'));
  ok(saved && saved.date === '2026-12-26' && saved.time === '14:00' && Object.keys(saved).sort().join() === 'date,id,time,title', 'YC-7 保存の形は今と同じ（id・date・time・title）', saved);
  ok(/〇〇さんと奉仕/.test(await dayText(pg)) && await pg.evaluate(() => document.querySelector('#sheet').hidden), 'YC-7 保存すると閉じて、その日に出る', await dayText(pg));

  // YC-10 自分の予定を押す → 操作・消す
  await pg.click('#kcDay [data-evopen]'); await wait(300);
  const acts = await pg.evaluate(() => document.querySelector('#sheet').textContent);
  ok(/Googleカレンダーに入れる/.test(acts) && /この予定を消す/.test(acts), 'YC-10 自分の予定の操作', acts.slice(0, 80));
  await pg.click('#evDel'); await wait(200); await pg.click('[data-askyes]'); await wait(300);
  ok(await pg.evaluate(() => !myData().events.some(e => e.title === '〇〇さんと奉仕')), 'YC-10 消すと消える', '');

  // YC-8 長押し・ふつうに押す
  await pg.evaluate(() => scrollTo(0, 0));
  const bx = await pg.locator('.kc-d[data-day="2026-12-24"]').boundingBox();
  await pg.mouse.move(bx.x + 20, bx.y + 20); await pg.mouse.down(); await wait(650); await pg.mouse.up(); await wait(400);
  ok(await pg.evaluate(() => !document.querySelector('#sheet').hidden && document.querySelector('#evDate') && document.querySelector('#evDate').value === '2026-12-24'), 'YC-8 長押しで予定を入れる画面（その日）', '');
  await pg.evaluate(() => closeSheet());
  await pg.click('.kc-d[data-day="2026-12-25"]'); await wait(300);
  ok(await pg.evaluate(() => document.querySelector('#sheet').hidden), 'YC-8 ふつうに押したときは開かない', '');

  // YC-9 左右にはらう
  await pg.evaluate(() => scrollTo(0, 0));
  const g = await pg.locator('.kc-grid').boundingBox();
  const swipe = async (dx, dy) => { await pg.mouse.move(g.x + g.width / 2, g.y + 150); await pg.mouse.down(); await pg.mouse.move(g.x + g.width / 2 + dx / 2, g.y + 150 + dy / 2); await pg.mouse.move(g.x + g.width / 2 + dx, g.y + 150 + dy); await pg.mouse.up(); await wait(250); };
  await swipe(-120, 5);
  ok(await pg.evaluate(() => document.querySelector('.kc-head b').textContent) === '2027年1月', 'YC-9 左にはらうと次の月', await pg.evaluate(() => document.querySelector('.kc-head b').textContent));
  await swipe(120, 0);
  ok(await pg.evaluate(() => document.querySelector('.kc-head b').textContent) === '2026年12月', 'YC-9 右にはらうと前の月', '');
  await swipe(30, 140);
  ok(await pg.evaluate(() => document.querySelector('.kc-head b').textContent) === '2026年12月', 'YC-9 たてに動かしたときは変わらない', '');
  ok(await pg.evaluate(() => document.querySelector('#sheet').hidden), 'YC-9 はらったときに予定の画面は開かない', '');

  // YC-11 openDay（記録のあとの「直す」）
  await pg.evaluate(() => { showView('map'); openDay('2026-12-16'); });
  await wait(600);
  ok(await pg.evaluate(() => currentView === 'home' && document.querySelector('#kcDay').dataset.date === '2026-12-16'), 'YC-11 「直す」はホームのその日へ', await pg.evaluate(() => currentView));

  // YC-14 集まりの予定を押す → 今と同じ操作の画面
  await pg.click('.kc-d[data-day="2026-12-23"]'); await wait(300);
  await pg.click('#kcDay [data-sopen="tA"]'); await wait(300);
  const sa = await pg.evaluate(() => document.querySelector('#sheet').textContent);
  ok(/Googleカレンダーに入れる/.test(sa) && !/この予定を直す/.test(sa), 'YC-14 伝道者：Googleカレンダーに入れる（直せない）', sa.slice(0, 60));
  await pg.evaluate(() => closeSheet());
  ok(!pg.errs.length, 'YC-15 伝道者：画面のエラーがない', pg.errs);
  await pg.context().close();
}

/* ---------- 司会者・監督・区域係 ---------- */
for (const role of ['lead', 'ov', 'admin']) {
  const pg = await newPage();
  await as(pg, role);
  const c19 = await cellText(pg, '2026-12-19');
  const G = await pg.evaluate(() => groupsAll().slice(0, 2).map(g => [...g][0]));
  if (role === 'admin') ok(c19.includes('9:30' + G[0]) && c19.includes('10時' + G[1]), 'YC-2 区域係：全部のグループの札', [c19, G]);
  await pg.click('.kc-d[data-day="2026-12-20"]'); await wait(300);
  await pg.click('#kcAdd'); await wait(300);
  const pick = await pg.evaluate(() => [document.querySelector('#sheetTitle').textContent, !!document.querySelector('#kcPickMine'), !!document.querySelector('#kcPickSched')]);
  ok(pick[0] === 'どんな予定を入れますか' && pick[1] && pick[2], `YC-6 ${role}：はじめに「自分だけ／奉仕の集まり」をえらぶ`, pick);
  await pg.click('#kcPickSched'); await wait(300);
  const sf = await pg.evaluate(() => [document.querySelector('#sheetTitle').textContent, document.querySelector('#scDate') && document.querySelector('#scDate').value]);
  ok(sf[0] === '集まりの予定を入れる' && sf[1] === '2026-12-20', `YC-6 ${role}：集まりは今の入力画面・押した日が入る`, sf);
  await pg.fill('#scPlace', '試験の場所'); await pg.click('#scSave'); await wait(300);
  const s = await pg.evaluate(() => D().schedules.find(x => x.place === '試験の場所'));
  ok(s && s.date === '2026-12-20' && await pg.evaluate(() => document.querySelector('#sheet').hidden) && /試験の場所/.test(await dayText(pg)), `YC-6 ${role}：保存すると閉じて、その日に出る`, s);
  await pg.click('#kcAdd'); await wait(300); await pg.click('#kcPickMine'); await wait(300);
  ok(await pg.evaluate(() => document.querySelector('#sheetTitle').textContent === '自分の予定を入れる' && document.querySelector('#evDate').value === '2026-12-20'), `YC-6 ${role}：自分だけの予定の画面`, '');
  await pg.evaluate(() => closeSheet());
  // YC-14 直せる人：集まりを押すと直す・消す
  await pg.click(`#kcDay [data-sopen="${s.id}"]`); await wait(300);
  ok(/この予定を直す/.test(await pg.evaluate(() => document.querySelector('#sheet').textContent)), `YC-14 ${role}：入れた予定は直せる`, '');
  await pg.evaluate(() => closeSheet());
  ok(!pg.errs.length, `YC-15 ${role}：画面のエラーがない`, pg.errs);
  await pg.context().close();
}

/* ---------- かんたんモード ---------- */
{
  const pg = await newPage(undefined, true, 'simple');
  await as(pg, 'pub');
  ok(await pg.evaluate(() => !document.querySelector('#kcDay') && !!document.querySelector('#kCalBtn')), 'YC-12 かんたん：カレンダーは「カレンダーで見る」の中', '');
  await pg.evaluate(() => { const o = myData(); o.events.push({ id: 'e9', date: '2026-12-21', time: '', title: 'かんたんの予定' }); mySave(o); renderHome(); });
  await pg.click('[data-day="2026-12-21"]'); await wait(700);
  ok(await pg.evaluate(() => !!document.querySelector('#kcDay') && document.querySelector('#kcDay').dataset.date === '2026-12-21' && /かんたんの予定/.test(document.querySelector('#kcDay').textContent)), 'YC-12 「これからの予定」を押すと、カレンダーを開いてその日', await pg.evaluate(() => !!document.querySelector('#kcDay')));
  await as(pg, 'lead');
  ok(await pg.evaluate(() => !!document.querySelector('#kcTopAdd')), 'YC-12 かんたん：集まりを入れられる人には、上に「＋ 予定を入れる」（同じ入口）', await pg.evaluate(() => [isSimple(), canAddSched(), document.querySelector('#homeSchedTools').innerHTML.slice(0, 80)]));
  await pg.click('#kcTopAdd'); await wait(300);
  ok(await pg.evaluate(() => !!document.querySelector('#kcPickSched')), 'YC-12 かんたん：「＋ 予定を入れる」も「自分だけ／奉仕の集まり」をえらぶ', '');
  await pg.evaluate(() => closeSheet());
  await as(pg, 'pub');
  ok(await pg.evaluate(() => !document.querySelector('#kcTopAdd')), 'YC-12 かんたん：伝道者には上のボタンは出ない（今までどおり）', await pg.evaluate(() => [isSimple(), canAddSched(), me().role, me().leader, me().overseer]));
  // YC-27 かんたん：時間を打っている途中に描き直しても、上の中身が2つにならず、欄から外れない。離れたら描き直す
  await pg.evaluate(() => { if (!document.querySelector('#kcDay')) document.querySelector('#kCalBtn').click(); });
  await pg.click('.kc-d[data-day="2026-12-18"]'); await wait(300);
  await pg.focus('#dMinH'); await wait(80); await pg.keyboard.type('2');
  await pg.evaluate(() => { D().schedules.push({ id: 'tLate', date: '2026-12-18', time: '18:00', group: '', place: '遅い集まり', by: 'x', at: '' }); renderHome(); });
  ok(await pg.evaluate(() => document.querySelectorAll('#homeCal .khome').length === 1 && document.querySelectorAll('#kCalBtn').length === 1 && document.activeElement.id === 'dMinH'), 'YC-27 かんたん：打っている途中の描き直しで、上が2つにならず欄から外れない', await pg.evaluate(() => [document.querySelectorAll('#homeCal .khome').length, document.activeElement.id]));
  await pg.evaluate(() => document.activeElement.blur()); await wait(700);
  ok(await pg.evaluate(() => /遅い集まり/.test(document.querySelector('#kcDay').textContent) && document.querySelectorAll('#homeCal .khome').length === 1), 'YC-27 かんたん：欄を離れると、とばした描き直しをする（入れかけの時間は残る）', await pg.evaluate(() => [document.querySelector('#dMinH').value, calMinDraft]));
  ok(await pg.evaluate(() => document.querySelector('#dMinH').value === '2'), 'YC-27 かんたん：描き直しても入れかけの時間が残る', await pg.evaluate(() => document.querySelector('#dMinH').value));
  // YC-28 ほかの日を押して自動で保存したら「取り消す」で前にもどせる
  await pg.click('.kc-d[data-day="2026-12-17"]'); await wait(300);
  ok(await pg.evaluate(() => myData().log['2026-12-18'] === 120 && !!document.querySelector('#toast .tact')), 'YC-28 自動で保存した知らせに「取り消す」', await pg.evaluate(() => [myData().log['2026-12-18'], document.querySelector('#toast').textContent]));
  await pg.click('#toast .tact'); await wait(200);
  ok(await pg.evaluate(() => myData().log['2026-12-18'] === undefined), 'YC-28 「取り消す」で前の時間（なし）にもどる', await pg.evaluate(() => myData().log['2026-12-18']));
  ok(!pg.errs.length, 'YC-15 かんたん：画面のエラーがない', pg.errs);
  await pg.context().close();
}

/* ---------- スペイン語 ---------- */
{
  const pg = await newPage(undefined, true, 'detail', '?lang=es');
  await as(pg, 'lead');
  await pg.click('.kc-d[data-day="2026-12-22"]'); await wait(400);
  await pg.click('[data-cm="1"]'); await wait(200); await pg.click('.kc-d[data-day="2027-01-01"]'); await wait(400);
  await pg.click('#kcAdd'); await wait(400);
  const jp = await pg.evaluate(() => {
    const names = new Set(groupsAll().concat(D().schedules.map(s => s.place), ['北公民館の前', '南の会館', '会館', '病院', '司会A']));
    const txt = [...document.querySelectorAll('.kc, #kcDay, #sheet')].map(e => e.innerText).join('\n');
    return txt.split(/\n|\s{2,}/).map(t => t.trim()).filter(t => /[\u3040-\u30ff\u3400-\u9fff]/.test(t) && ![...names].some(n => n && t.includes(n)));
  });
  ok(!jp.length, 'YC-16 スペイン語：カレンダー・その日の予定・えらぶ画面に訳していない日本語がない', jp);
  await pg.click('#kcPickMine'); await wait(400);
  const jp2 = await pg.evaluate(() => [...document.querySelectorAll('#sheet')].map(e => e.innerText).join('\n').split('\n').map(t => t.trim()).filter(t => /[\u3040-\u30ff\u3400-\u9fff]/.test(t)));
  ok(!jp2.length, 'YC-16 スペイン語：自分の予定の画面に訳していない日本語がない', jp2);
  await pg.evaluate(() => { closeSheet(); calMonth = null; calSel = '2026-12-19'; renderHome(); });
  await wait(300);
  const chips = await pg.evaluate(() => [...document.querySelectorAll('.kc-chip')].map(c => c.textContent));
  ok(chips.length && chips.every(t => !/[時全]/.test(t)), 'YC-16 スペイン語：札に「時」「全」が出ない', chips);
  const al = await pg.evaluate(() => {
    const names = groupsAll().concat(['北公民館の前', '南の会館', '会館', '病院', '司会A']);
    return [...document.querySelectorAll('.kc-d')].map(c => c.getAttribute('aria-label')).filter(a => { let t = a; names.forEach(n => { t = t.split(n).join(''); }); return /[\u3040-\u30ff\u3400-\u9fff]/.test(t); });
  });
  ok(!al.length, 'YC-16 スペイン語：ます目の読み上げに訳していない日本語がない', al.slice(0, 3));
  await pg.evaluate(() => { const o = myData(); o.events.push({ id: 'eX', date: '2026-12-19', time: '', title: 'prueba' }); mySave(o); openEventActions('eX'); });
  await pg.click('#evDel'); await wait(300);
  const at = await pg.evaluate(() => document.querySelector('#askTitle').textContent);
  ok(!/[\u3040-\u30ff\u3400-\u9fff]/.test(at), 'YC-16 スペイン語：自分の予定を消す確かめが訳される', at);
  await pg.click('[data-askno]'); await wait(200);
  ok(!pg.errs.length, 'YC-15 スペイン語：画面のエラーがない', pg.errs);
  await pg.context().close();
}

/* ---------- 監査の直し（2026.13.220 の監査で見つかったところ） ---------- */
{
  const pg = await newPage();
  await as(pg, 'admin');
  // YC-17 時間の下書き：押して離れただけでは作らない・保存した値が変わったら（タイマー・ダイヤル・同期）下書きを捨てる
  await pg.click('.kc-d[data-day="2026-12-19"]'); await wait(400);
  await pg.focus('#dMinH'); await pg.evaluate(() => document.activeElement.blur());
  ok(await pg.evaluate(() => calMinDraft === null), 'YC-17 時間の欄を押して離れただけでは下書きを作らない', await pg.evaluate(() => calMinDraft));
  await pg.evaluate(() => { const o = myData(); o.log['2026-12-19'] = 60; mySave(o); renderHome(); });
  ok(await pg.evaluate(() => document.querySelector('#dMinH').value === '1' && document.querySelector('#dMinM').value === '0'), 'YC-17 ほかで記録した時間（1時間）がそのまま出る', '');
  await pg.click('#kcMinSave'); await wait(200);
  ok(await pg.evaluate(() => myData().log['2026-12-19'] === 60), 'YC-17 そのまま保存しても消えない', await pg.evaluate(() => myData().log['2026-12-19']));
  await pg.fill('#dMinH', '3'); await pg.evaluate(() => document.activeElement.blur());
  ok(await pg.evaluate(() => calMinDraft && calMinDraft.min === 180 && calMinDraft.base === 60), 'YC-17 打ちかえたら下書き（もとの値も覚える）', await pg.evaluate(() => calMinDraft));
  await pg.evaluate(() => { const o = myData(); o.log['2026-12-19'] = 90; mySave(o); renderHome(); }); // タイマーの「奉仕終了」など
  ok(await pg.evaluate(() => document.querySelector('#dMinH').value === '1' && document.querySelector('#dMinM').value === '30' && calMinDraft === null), 'YC-17 保存した値がかわったら、下書きを捨てて新しい値を出す', await pg.evaluate(() => [document.querySelector('#dMinH').value, document.querySelector('#dMinM').value, calMinDraft]));
  await pg.click('#kcMinSave'); await wait(200);
  ok(await pg.evaluate(() => myData().log['2026-12-19'] === 90), 'YC-17 そのあと保存しても、ほかで入れた時間は消えない', await pg.evaluate(() => myData().log['2026-12-19']));

  // YC-21 描き直しても、打っている欄・押した日から目印（フォーカス）が外れない
  await pg.focus('#dMinH'); await wait(80); await pg.keyboard.type('2');
  await pg.evaluate(() => renderHome()); // 同期のあとの描き直し
  ok(await pg.evaluate(() => document.activeElement && document.activeElement.id === 'dMinH'), 'YC-21 打っている途中に描き直しても、欄から外れない（キーボードが閉じない）', await pg.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.tagName)));
  await pg.evaluate(() => document.activeElement.blur());
  await pg.focus('.kc-d[data-day="2026-12-17"]'); await pg.keyboard.press('Enter'); await wait(300);
  ok(await pg.evaluate(() => document.activeElement && document.activeElement.dataset.day === '2026-12-17' && document.querySelector('#kcDay').dataset.date === '2026-12-17'), 'YC-21 キーボードで日をえらんでも、その日に目印が残る', await pg.evaluate(() => document.activeElement && (document.activeElement.dataset.day || document.activeElement.tagName)));

  // YC-22 保存していない時間は、日や月を変えるときに保存する（だまって捨てない）
  ok(await pg.evaluate(() => myData().log['2026-12-19'] === 150), 'YC-22 ほかの日をえらぶと、入れかけの時間（2時間30分）を保存', await pg.evaluate(() => myData().log['2026-12-19']));
  await pg.fill('#dMinH', '4'); await pg.evaluate(() => document.activeElement.blur());
  await pg.click('[data-cm="1"]'); await wait(300);
  ok(await pg.evaluate(() => myData().log['2026-12-17'] === 240 && /奉仕時間を保存しました/.test(document.querySelector('#toast').textContent)), 'YC-22 月を変えるときも保存して、知らせる', await pg.evaluate(() => [myData().log['2026-12-17'], document.querySelector('#toast').textContent]));
  await pg.click('[data-cmtoday]'); await wait(300);

  // YC-23 えらぶ画面から入った画面の「もどる」は、えらぶ画面へ
  await pg.click('.kc-d[data-day="2026-12-20"]'); await wait(300); await pg.click('#kcAdd'); await wait(300);
  await pg.click('#kcPickMine'); await wait(300); await pg.click('#evBack'); await wait(300);
  ok(await pg.evaluate(() => document.querySelector('#sheetTitle').textContent === 'どんな予定を入れますか'), 'YC-23 自分の予定の「もどる」で、えらぶ画面へ', await pg.evaluate(() => document.querySelector('#sheetTitle') && document.querySelector('#sheetTitle').textContent));
  await pg.click('#kcPickSched'); await wait(300); await pg.click('#scBack'); await wait(300);
  ok(await pg.evaluate(() => document.querySelector('#sheetTitle').textContent === 'どんな予定を入れますか'), 'YC-23 集まりの「もどる」で、えらぶ画面へ', '');
  await pg.evaluate(() => closeSheet());

  // YC-24 日付の形でないものは受けつけない
  await pg.evaluate(() => { selectDay('2026-12-20"><b id=x>'); openAddFor('<img src=x>'); });
  ok(await pg.evaluate(() => !document.querySelector('#x') && document.querySelector('#sheet').hidden && document.querySelector('#kcDay').dataset.date === '2026-12-20'), 'YC-24 日付の形でないものは、えらばない・開かない', '');

  // YC-25 憲法記念日の短い名前・今日は aria-current
  await pg.evaluate(() => { calMonth = new Date(2027, 4, 1); calSel = '2027-05-03'; renderHome(); });
  ok(await pg.evaluate(() => document.querySelector('.kc-d[data-day="2027-05-03"] .kc-hn').textContent === '憲法'), 'YC-25 憲法記念日は「憲法」', await pg.evaluate(() => document.querySelector('.kc-d[data-day="2027-05-03"] .kc-hn').textContent));
  await pg.click('[data-cmtoday]'); await wait(200);
  ok(await pg.evaluate(() => document.querySelector('.kc-d[data-day="2026-12-19"]').getAttribute('aria-current') === 'date' && document.querySelectorAll('.kc-d[aria-pressed]').length === 1), 'YC-25 今日は aria-current・えらんだ日だけ aria-pressed', '');

  // YC-26 描くたびにメモを何度も読まない
  const n = await pg.evaluate(() => { let c = 0; const f = window.memoAll; window.memoAll = function () { c++; return f.apply(this, arguments); }; try { renderHome(); } finally { window.memoAll = f; } return c; });
  ok(n <= 3, 'YC-26 1回描くあいだにメモを読むのは3回まで', n);
  ok(!pg.errs.length, 'YC-15 監査の直し：画面のエラーがない', pg.errs);
  await pg.context().close();
}

/* YC-18 指の長押しのあと、指を離したときの「押した」が、開いた画面に当たらない（CDP の指の動き） */
for (const role of ['admin', 'pub']) {
  const pg = await newPage();
  await as(pg, role);
  await pg.evaluate(() => scrollTo(0, 0));
  const bx = await pg.locator('.kc-d[data-day="2026-12-24"]').boundingBox();
  const cdp = await pg.context().newCDPSession(pg);
  const pt = [{ x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt }); await wait(800);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(500);
  const r = await pg.evaluate(() => [document.querySelector('#sheetTitle') && document.querySelector('#sheetTitle').textContent, document.activeElement && document.activeElement.id, document.querySelector('#sheet').hidden]);
  ok(!r[2] && r[0] === (role === 'admin' ? 'どんな予定を入れますか' : '自分の予定を入れる') && r[1] !== 'evDate', `YC-18 ${role}：長押しのあとの「押した」は開いた画面に当たらない`, r);
  await pg.evaluate(() => closeSheet()); await wait(450);
  // 止めたのは1回だけ：そのあとのふつうの押しは効く
  await pg.click('.kc-d[data-day="2026-12-25"]'); await wait(300);
  ok(await pg.evaluate(() => document.querySelector('#kcDay').dataset.date === '2026-12-25'), `YC-18 ${role}：そのあとのふつうの押しは効く`, '');
  if (role === 'pub') {
    // YC-19 直せない集まりは、はらっても動かず、次の押しで操作が出る
    await pg.click('.kc-d[data-day="2026-12-19"]'); await wait(400);
    ok(await pg.evaluate(() => [...document.querySelectorAll('#kcDay [data-sopen]')].every(r => !r.classList.contains('swipe-body'))), 'YC-19 直せない集まりの行は、はらえない', '');
    const rb = await pg.locator('#kcDay [data-sopen]').first().boundingBox();
    await pg.mouse.move(rb.x + rb.width - 20, rb.y + 20); await pg.mouse.down(); await pg.mouse.move(rb.x + 40, rb.y + 22, { steps: 5 }); await pg.mouse.up(); await wait(600);
    await pg.evaluate(() => closeSheet()); await wait(300); // マウスでは、はらったあとに「押した」も出るので閉じておく
    ok(await pg.evaluate(() => !document.querySelector('#kcDay').classList.contains('open')), 'YC-19 はらっても、その日の欄が「開いた」にならない', '');
    await pg.click('#kcDay [data-sopen]'); await wait(300);
    ok(await pg.evaluate(() => !document.querySelector('#sheet').hidden), 'YC-19 次に押すと操作の画面が出る', '');
  }
  ok(!pg.errs.length, `YC-15 長押し ${role}：画面のエラーがない`, pg.errs);
  await pg.context().close();
}

/* YC-29 月を変えても（はらう・‹ ›・今日）画面が上にもどらない（R A さんの声・2026-12-19）。
   描き直しの途中で画面の高さを読む（スマホでは途中の短い中身で位置が切りつめられる）形も試す */
for (const mode of ['simple', 'detail']) {
  const pg = await newPage({ width: 390, height: 700 }, true, mode);
  await as(pg, 'admin');
  // iPhone の Safari は、中身が変わったときに位置を保つしくみ（overflow-anchor）がないので、同じ形にして試す
  await pg.evaluate(() => { document.querySelectorAll('#view-home, #view-home *').forEach(e => { e.style.overflowAnchor = 'none'; }); document.documentElement.style.overflowAnchor = 'none'; });
  await pg.evaluate(() => { const f = window.printMonthPicker; window.printMonthPicker = function () { void document.querySelector('#view-home').scrollHeight; void document.querySelector('#view-home').scrollTop; return f.apply(this, arguments); }; });
  await pg.evaluate(() => { if (!document.querySelector('#kcDay') && document.querySelector('#kCalBtn')) document.querySelector('#kCalBtn').click(); });
  await wait(200);
  const pos = () => pg.evaluate(() => Math.round(document.querySelector('#homeCal .kc').getBoundingClientRect().top));
  await pg.evaluate(() => { const v = document.querySelector('#view-home'), k = document.querySelector('#homeCal .kc'); v.scrollTop += k.getBoundingClientRect().top - 90; });
  await wait(200);
  const p0 = await pos(), st0 = await pg.evaluate(() => document.querySelector('#view-home').scrollTop);
  const g = await pg.locator('.kc-grid').boundingBox();
  const y = Math.min(650, g.y + 120);
  await pg.mouse.move(g.x + g.width - 30, y); await pg.mouse.down(); await pg.mouse.move(g.x + g.width / 2, y, { steps: 4 }); await pg.mouse.move(g.x + 30, y, { steps: 4 }); await pg.mouse.up(); await wait(300);
  const p1 = await pos(), m1 = await pg.evaluate(() => document.querySelector('.kc-head b').textContent);
  await pg.evaluate(() => document.querySelector('[data-cm="1"]').click()); await wait(300);
  const p2 = await pos();
  await pg.evaluate(() => document.querySelector('[data-cmtoday]').click()); await wait(300);
  const p3 = await pos();
  ok(st0 > 100 && m1 === '2027年1月' && [p1, p2, p3].every(p => Math.abs(p - p0) <= 2), `YC-29 ${mode}：月を変えても画面の位置が変わらない（はらう・‹ ›・今日）`, { st0, p0, p1, p2, p3, m1 });
  await pg.evaluate(() => document.querySelector('#kcMinSave').click()); await wait(300); // 奉仕時間の保存など、ほかの描き直しでも
  const p4 = await pos();
  ok(Math.abs(p4 - p0) <= 2, `YC-29 ${mode}：奉仕時間を保存して描き直しても、画面の位置が変わらない`, { p0, p4 });
  ok(await pg.evaluate(() => document.querySelector('#homeCal').style.minHeight === ''), `YC-29 ${mode}：描き直しのあと、高さの固定を外す`, '');
  ok(!pg.errs.length, `YC-15 月を変える ${mode}：画面のエラーがない`, pg.errs);
  await pg.context().close();
}

/* ---------- 幅・文字の大きさ ---------- */
for (const [w, h, touch, z] of [[390, 844, true, 1], [320, 640, true, 1], [390, 844, true, 1.3], [1280, 900, false, 1]]) {
  const pg = await newPage({ width: w, height: h }, touch);
  await as(pg, 'admin');
  if (z !== 1) await pg.evaluate(z => { document.documentElement.style.setProperty('--z', z); renderHome(); }, z);
  await pg.click('.kc-d[data-day="2026-12-19"]'); await wait(500);
  const r = await pg.evaluate(() => {
    const kc = document.querySelector('.kc').getBoundingClientRect(), day = document.querySelector('#kcDay').getBoundingClientRect();
    const cells = [...document.querySelectorAll('.kc-d')].map(c => c.getBoundingClientRect());
    return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, kcR: kc.right, dayR: day.right, minCell: Math.min(...cells.map(c => c.width)), addH: document.querySelector('#kcAdd').getBoundingClientRect().height };
  });
  ok(r.sw <= r.cw && r.kcR <= r.cw + 0.5 && r.dayR <= r.cw + 0.5 && r.minCell > 30, `YC-13 ${w}px・文字${z}：横にはみ出さない`, r);
  ok(r.addH >= 48, `YC-13 ${w}px・文字${z}：「この日に予定を入れる」は押しやすい高さ`, r.addH);
  // YC-20 札の字が切れない（時刻とグループの字が、どちらも札の中に全部見える）
  const cut = await pg.evaluate(() => [...document.querySelectorAll('.kc-grid .kc-chip')].filter(c => {
    const cr = c.getBoundingClientRect();
    return [...c.children].some(sp => { const r = sp.getBoundingClientRect(); return r.right > cr.right + 0.5 || r.bottom > cr.bottom + 0.5 || sp.scrollWidth > sp.clientWidth + 0.5; });
  }).map(c => c.textContent));
  ok(!cut.length, `YC-20 ${w}px・文字${z}：札の時刻・グループの字が切れない`, cut);
  ok(await pg.evaluate(() => getComputedStyle(document.querySelector('.kc-mine')).textOverflow === 'ellipsis'), `YC-20 ${w}px・文字${z}：自分の予定の字は、入らないとき「…」`, '');
  await pg.screenshot({ path: `/tmp/yc-${w}-${z}.png` });
  ok(!pg.errs.length, `YC-15 ${w}px・文字${z}：画面のエラーがない`, pg.errs);
  await pg.context().close();
}

await b.close();
console.log(`\n${all - ng}/${all} 合格`);
process.exit(ng ? 1 : 0);
