// 使い方：サイトを http://localhost:8765 で開いた状態で
//   node tools/kai-event-test.mjs [ポート]
// 2026-12-19（R A さんの依頼）：巡回訪問や大会などの「会衆のイベント」をホームのカレンダーに入れる（2026.13.227）。
//  CE-1  区域係だけ、「この日に予定を入れる」のえらぶ画面に「会衆のイベント」が出る（監督・司会者・伝道者には出ない）（古いサーバーで出ないことは、試作モードでは LIVE を変えられないため、ここでは見ない）
//  CE-2  入れる画面：名前・はじまる日（押した日）・おわる日（同じ日）・時刻・場所・ひとこと。名前がないと保存しない
//  CE-3  おわる日がはじまる日より前・15日以上は赤い字で知らせ、保存しない。はじまる日を変えると日数を保っておわる日も動く
//  CE-4  保存すると係の設定 congEvents に入り、閉じてその日がえらばれる。カレンダーに黄色い帯（はじまる日と日曜に名前の4字・続く日は字なし）
//  CE-5  伝道者にも帯と一覧が出る。一覧のいちばん上に「★ 名前」「何日目/何日」。読み上げにもイベントの名前
//  CE-6  イベントを押すと いつ・場所・ひとこと・Googleカレンダー（何日も続くときは終日の期間）。伝道者には直す・消すがない
//  CE-7  区域係は直す（名前・日を変える）・消す（確かめのあと）ことができる。「取り消す」でもどる
//  CE-8  イベントのある月だけ、下の説明に「会衆のイベント」が出る
//  CE-9  iPhone（390・320）で横にはみ出さない・画面のエラーがない
//  CE-10 重なったイベント（+1・名前）・送る形（congEvPrev）・取り消しはこの操作の分だけ（監査の直し）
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
    D().settings.capEvents = 1; D().settings.congEvents = [];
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


const set = (pg, list) => pg.evaluate(l => { D().settings.congEvents = l; renderHome(); }, list);
const JK = { id: 'ceJ', name: '巡回訪問', start: '2026-12-22', end: '2026-12-27', time: '', place: '会館', note: '26日の集まりは巡回監督と' };

/* ---------- CE-1 入口 ---------- */
{
  const pg = await newPage();
  for (const role of ['pub', 'lead', 'ov']) {
    await as(pg, role);
    await pg.click('#kcAdd'); await wait(300);
    const has = await pg.evaluate(() => !!document.querySelector('#kcPickEv'));
    ok(!has, `CE-1 ${role}：「会衆のイベント」は出ない`, has);
    await pg.evaluate(() => closeSheet());
  }
  await as(pg, 'admin');
  await pg.click('#kcAdd'); await wait(300);
  ok(await pg.evaluate(() => !!document.querySelector('#kcPickEv') && /巡回訪問・大会など/.test(document.querySelector('#kcPickEv').textContent)), 'CE-1 区域係：えらぶ画面に「会衆のイベント」', '');
  await pg.evaluate(() => closeSheet());
  /* ---------- CE-2・3・4 入れる ---------- */
  await pg.click('.kc-d[data-day="2026-12-23"]'); await wait(300);
  await pg.click('#kcAdd'); await wait(300);
  await pg.click('#kcPickEv'); await wait(300);
  const f = await pg.evaluate(() => [document.querySelector('#sheetTitle').textContent, document.querySelector('#ceStart').value, document.querySelector('#ceEnd').value, document.querySelector('#ceName').value]);
  ok(f[0] === '会衆のイベントを入れる' && f[1] === '2026-12-23' && f[2] === '2026-12-23' && f[3] === '', 'CE-2 押した日がはじまる日・おわる日に入る', f);
  await pg.click('#ceSave'); await wait(200);
  ok(await pg.evaluate(() => !document.querySelector('#sheet').hidden && document.querySelector('#ceName').getAttribute('aria-invalid') === 'true' && !document.querySelector('#ceNameErr').hidden && !(D().settings.congEvents || []).length), 'CE-2 名前がないと保存しない（赤い字）', '');
  await pg.fill('#ceName', '地区大会');
  await pg.fill('#ceEnd', '2026-12-22'); await wait(100);
  const e1 = await pg.evaluate(() => [document.querySelector('#ceEndErr').hidden, document.querySelector('#ceEndErr').textContent]);
  ok(!e1[0] && /前/.test(e1[1]), 'CE-3 おわる日が前なら赤い字', e1);
  await pg.click('#ceSave'); await wait(200);
  ok(await pg.evaluate(() => !(D().settings.congEvents || []).length), 'CE-3 そのままでは保存しない', '');
  await pg.fill('#ceEnd', '2027-01-06'); await wait(100);
  ok(await pg.evaluate(() => /14日まで/.test(document.querySelector('#ceEndErr').textContent)), 'CE-3 15日以上は「14日まで」', '');
  await pg.fill('#ceEnd', '2026-12-25'); await wait(100);
  await pg.fill('#ceStart', '2026-12-25'); await wait(100);
  const mv = await pg.evaluate(() => [document.querySelector('#ceEnd').value, document.querySelector('#ceEndErr').hidden, document.querySelector('#ceSum').textContent]);
  ok(mv[0] === '2026-12-27' && mv[1] && /3日間/.test(mv[2]), 'CE-3 はじまる日を変えると、日数（3日）を保っておわる日も動く', mv);
  await pg.fill('#cePlace', '大会ホール'); await pg.fill('#ceTime', '09:30');
  await pg.click('#ceSave'); await wait(400);
  const sv = await pg.evaluate(() => [D().settings.congEvents, document.querySelector('#sheet').hidden, document.querySelector('#kcDay').dataset.date]);
  ok(sv[0].length === 1 && sv[0][0].name === '地区大会' && sv[0][0].start === '2026-12-25' && sv[0][0].end === '2026-12-27' && sv[0][0].time === '09:30' && sv[0][0].place === '大会ホール' && /^ce/.test(sv[0][0].id) && sv[1] && sv[2] === '2026-12-25', 'CE-4 保存すると congEvents に入り、閉じてはじまる日がえらばれる', sv);
  const bands = await pg.evaluate(() => ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'].map(d => { const b = document.querySelector(`.kc-d[data-day="${d}"] .kc-ev`); return b ? [b.className, b.textContent] : null; }));
  ok(bands[0] && /\bs\b/.test(bands[0][0]) && bands[0][1] === '地区大会' && bands[1] && /cont/.test(bands[1][0]) && bands[2] && /\be\b/.test(bands[2][0]) && bands[2][1] === '地区大会' && !bands[3], 'CE-4 帯：はじまる日に名前・続く日は字なし・日曜（27日）にも名前・終わりの次の日はなし', bands);
  ok(await pg.evaluate(() => document.querySelector('.kc-d[data-day="2026-12-26"]').classList.contains('ev')), 'CE-4 イベントの日は、ます目の地がうすい黄色（ev）', '');
  ok(await pg.evaluate(() => /会衆のイベント/.test(document.querySelector('.kc-keys').textContent)), 'CE-8 イベントのある月は説明に出る', '');
  await pg.click('.kc-nav[data-cm="-1"]'); await wait(200);
  ok(await pg.evaluate(() => !/会衆のイベント/.test(document.querySelector('.kc-keys').textContent)), 'CE-8 イベントのない月（11月）は説明に出ない', '');
  await pg.click('[data-cmtoday]'); await wait(200);

  /* ---------- CE-7 直す・消す ---------- */
  await pg.click('.kc-d[data-day="2026-12-26"]'); await wait(300);
  await pg.click('[data-cevopen]'); await wait(300);
  ok(await pg.evaluate(() => !!document.querySelector('#cevEdit') && !!document.querySelector('#cevDel')), 'CE-7 区域係には直す・消す', '');
  await pg.click('#cevEdit'); await wait(300);
  ok(await pg.evaluate(() => document.querySelector('#sheetTitle').textContent === 'イベントを直す' && document.querySelector('#ceName').value === '地区大会' && document.querySelector('#ceStart').value === '2026-12-25'), 'CE-7 直す画面に今の値', '');
  await pg.fill('#ceName', '地区大会（直し）'); await pg.click('#ceSave'); await wait(400);
  const ed = await pg.evaluate(() => D().settings.congEvents);
  ok(ed.length === 1 && ed[0].name === '地区大会（直し）' && ed[0].id === ed[0].id, 'CE-7 直すと同じイベントが変わる（ふえない）', ed);
  await pg.click('.kc-d[data-day="2026-12-25"]'); await wait(300);
  await pg.click('[data-cevopen]'); await wait(300);
  await pg.click('#cevDel'); await wait(300);
  ok(await pg.evaluate(() => /全員のカレンダーから消えます/.test(document.body.textContent) && D().settings.congEvents.length === 1), 'CE-7 消す前に確かめる', '');
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '消す' && x.offsetParent); b.click(); }); await wait(400);
  ok(await pg.evaluate(() => D().settings.congEvents.length === 0 && !document.querySelector('.kc-ev')), 'CE-7 消すとカレンダーから消える', '');
  await pg.evaluate(() => { const b = [...document.querySelectorAll('#toast button, .toast button')].find(x => /取り消/.test(x.textContent)); if (b) b.click(); }); await wait(400);
  ok(await pg.evaluate(() => (D().settings.congEvents || []).length === 1), 'CE-7 「取り消す」でもどる', await pg.evaluate(() => D().settings.congEvents));
  ok(pg.errs.length === 0, 'CE-9 画面のエラーがない（区域係）', pg.errs);
}

/* ---------- CE-10 重なったイベント・送る形・取り消し（監査の直し） ---------- */
{
  const pg = await newPage();
  await as(pg, 'admin');
  await set(pg, [{ id: 'oA', name: '巡回訪問', start: '2026-12-21', end: '2026-12-23', time: '', place: '', note: '' }, { id: 'oB', name: '地区大会', start: '2026-12-23', end: '2026-12-25', time: '', place: '', note: '' }]);
  const r = await pg.evaluate(() => ['2026-12-23', '2026-12-24'].map(d => { const c = document.querySelector(`.kc-d[data-day="${d}"]`); return [c.querySelector('.kc-ev').textContent, c.querySelector('.kc-ev').className, (c.querySelector('.kc-more') || {}).textContent]; }));
  ok(r[0][0] === '巡回訪問' || /cont/.test(r[0][1]), 'CE-10 重なった日は先のイベントの帯', r);
  ok(r[0][2] === '+1' && r[1][0] === '地区大会' && !/cont/.test(r[1][1]), 'CE-10 2つある日は「+1」・次の日はあとのイベントの名前が出る', r);
  // 送る形：変えたときは一覧と「前に知っていた id」（congEvPrev）。まとめるときは前に知っていた id を合わせる
  const sent = await pg.evaluate(() => {
    Store.buildFp();
    D().settings.congEvents = D().settings.congEvents.filter(x => x.id !== 'oA');
    const ch = Store.collectChanges(true);
    const m = mergeChanges([{ settings: { congEvents: [], congEvPrev: ['p1', 'p2'], congEvCh: ['c1'] } }, { settings: { congEvents: [{ id: 'n' }], congEvPrev: ['p2', 'n0'], congEvCh: ['n'] } }]);
    D().settings.congEvents = D().settings.congEvents.map(x => Object.assign({}, x, { name: '直し' }));
    const ch2 = Store.collectChanges(true);
    return [ch.settings, m.settings.congEvPrev.sort().join(',') + '|' + m.settings.congEvCh.sort().join(','), ch2.settings.congEvCh, 'congEvPrev' in D().settings];
  });
  ok(sent[0] && sent[0].congEvents.length === 1 && sent[0].congEvPrev.sort().join(',') === 'oA,oB' && sent[0].congEvCh.length === 0 && !('awayDays' in sent[0]), 'CE-10 送るのは変えた項目（イベントの一覧）と、前に知っていた id', sent[0]);
  ok(sent[2] && sent[2].join(',') === 'oB' && !sent[3], 'CE-10 直したイベントの id は congEvCh で送る・手元の設定には残さない', sent.slice(2));
  ok(sent[1] === 'n0,p1,p2|c1,n', 'CE-10 送り直しでまとめるとき、前に知っていた id は合わせる（消したことを忘れない）', sent[1]);
  // 取り消し：ほかの係が入れたイベントは残す
  await set(pg, [{ id: 'oA', name: '巡回訪問', start: '2026-12-21', end: '2026-12-23', time: '', place: '', note: '' }]);
  await pg.evaluate(() => { commit('消した', () => { D().settings.congEvents = []; }); D().settings.congEvents = D().settings.congEvents.concat({ id: 'oth', name: 'ほかの係', start: '2026-12-28', end: '2026-12-28', time: '', place: '', note: '' }); D().settings.awayDays = 9; });
  await pg.evaluate(() => { const b = [...document.querySelectorAll('#toast button, .toast button')].find(x => /取り消/.test(x.textContent)); b.click(); }); await wait(300);
  const u = await pg.evaluate(() => [D().settings.congEvents.map(x => x.id).sort().join(','), D().settings.awayDays]);
  ok(u[0] === 'oA,oth' && u[1] === 9, 'CE-10 取り消すと消したイベントだけもどり、そのあいだのほかの変更（イベント・設定）は残る', u);
  ok(pg.errs.length === 0, 'CE-10 画面のエラーがない', pg.errs);
  await pg.context().close();
}

/* ---------- CE-5・6 伝道者の見え方 ---------- */
for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 640 }]) {
  const pg = await newPage(vp);
  await as(pg, 'pub');
  await set(pg, [JK, { id: 'ceT', name: '巡回大会', start: '2027-01-17', end: '2027-01-17', time: '09:30', place: 'ホール', note: '' }]);
  const b27 = await pg.evaluate(() => { const b = document.querySelector('.kc-d[data-day="2026-12-27"] .kc-ev'); return b && b.textContent; });
  ok(b27 === '巡回訪問', `CE-5 ${vp.width}：伝道者にも帯（週のはじめにも名前）`, b27);
  const lab = await pg.evaluate(() => document.querySelector('.kc-d[data-day="2026-12-23"]').getAttribute('aria-label'));
  ok(/イベント 巡回訪問/.test(lab), `CE-5 ${vp.width}：読み上げにイベントの名前`, lab);
  await pg.click('.kc-d[data-day="2026-12-23"]'); await wait(400);
  const first = await pg.evaluate(() => { const r = document.querySelector('#kcDay .kc-row'); return r && [r.dataset.cevopen, r.textContent.replace(/\s+/g, ' ').trim()]; });
  ok(first && first[0] === 'ceJ' && /2日目\s*\/6日/.test(first[1]) && /★ 巡回訪問/.test(first[1]), `CE-5 ${vp.width}：一覧のいちばん上に「★ 巡回訪問」「2日目/6日」`, first);
  await pg.click('[data-cevopen="ceJ"]'); await wait(300);
  const v = await pg.evaluate(() => [document.querySelector('#sheet').textContent.replace(/\s+/g, ' '), !!document.querySelector('#cevEdit'), !!document.querySelector('#cevDel'), (document.querySelector('#sheet a[href*="calendar.google"]') || {}).href]);
  ok(/12月22日（火） 〜 12月27日（日）（6日間）/.test(v[0]) && /会館/.test(v[0]) && /巡回監督/.test(v[0]) && !v[1] && !v[2], `CE-6 ${vp.width}：いつ・場所・ひとこと。伝道者には直す・消すがない`, v.slice(0, 3));
  ok(/dates=20261222\/20261228/.test(v[3]) && /text=%E5%B7%A1/.test(v[3]), `CE-6 ${vp.width}：Googleカレンダーは終日で22日〜27日`, v[3]);
  await pg.evaluate(() => closeSheet());
  await pg.click('.kc-nav[data-cm="1"]'); await wait(200);
  await pg.click('.kc-d[data-day="2027-01-17"]'); await wait(300);
  const t = await pg.evaluate(() => document.querySelector('#kcDay .kc-row').textContent.replace(/\s+/g, ' '));
  ok(/9:30/.test(t) && /巡回大会/.test(t) && /ホール/.test(t), `CE-5 ${vp.width}：1日のイベントは時刻と場所`, t);
  await pg.click('[data-cevopen="ceT"]'); await wait(300);
  const h = await pg.evaluate(() => document.querySelector('#sheet a[href*="calendar.google"]').href);
  ok(/dates=20270117T093000\/20270117T103000/.test(h), `CE-6 ${vp.width}：時刻のある1日のイベントは時刻つき`, h);
  await pg.evaluate(() => closeSheet());
  const ov = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(ov <= 0, `CE-9 ${vp.width}：横にはみ出さない`, ov);
  ok(pg.errs.length === 0, `CE-9 ${vp.width}：画面のエラーがない`, pg.errs);
  await pg.context().close();
}
await b.close();
console.log(`kai-event: ${all - ng}/${all} 合格`);
process.exit(ng ? 1 : 0);
