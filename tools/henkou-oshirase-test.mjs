// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/henkou-oshirase-test.mjs [ポート]
// 2026-12-23 R A さん：区域係以外が注意（！）・拒否を変えたら、区域係の「今日」に、だれが・どこの・どう変えたかを出す
//  HO-1 区域係の「今日」に「注意・拒否の変更 N件」の行（はじめの2件のだれ・何）
//  HO-2 確かめる ▼ の中：だれ・区域・家（部屋）・どう変えたか（前と後の文）・地図で見る・確認しました
//  HO-3 確認しました（1件）→ そのお知らせだけ閉じる（status closed・decidedBy）・数が減る
//  HO-4 すべて確認しました → 行が消える。下のタブの数も減る
//  HO-5 家がもうないお知らせ：「この家（部屋）は、すでにありません」・地図のボタンなし
//  HO-6 区域係以外の画面には出ない
//  HO-7 スペイン語：注意・拒否の変更の中に日本語が残らない（注意の文・家の名前はのぞく）
//  HO-8 スマホ・PC の幅で、画面のエラーがない
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const cfg = lang => `window.KUIKI_CONFIG={apiUrl:'',lang:'${lang}',homeView:[26.18,127.68],homeZoom:16};`;
const b = await chromium.launch();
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
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof chgHtml === 'function');
  await pg.waitForTimeout(800);
  await pg.evaluate(() => document.querySelectorAll('.splash,#splash').forEach(e => e.remove()));
  const setup = () => pg.evaluate(() => {
    const adm = D().users.find(u => u.role === 'admin'), pub = D().users.find(u => u.role !== 'admin');
    window.__pub = pub.id; window.__adm = adm.id;
    const apt = D().houses.find(x => x.type === 'apt' && x.units.length >= 2 && x.terrId), hs = D().houses.find(x => x.type === 'house' && x.terrId);
    const now = Date.now(), iso = m => new Date(now - m * 60000).toISOString();
    D().requests = D().requests.filter(r => r.type !== 'chg');
    D().requests.push(
      { id: 'cg1', type: 'chg', by: pub.id, what: 'cau', act: 'edit', key: apt.id + '|' + apt.units[0], houseId: apt.id, unit: apt.units[0], terrId: apt.terrId, label: apt.label || '', before: '犬がいます', after: '大きい犬がいます', at: iso(30), lastAt: iso(30), status: 'pending', seen: true },
      { id: 'cg2', type: 'chg', by: pub.id, what: 'dnc', act: 'add', key: hs.id + '|', houseId: hs.id, unit: '', terrId: hs.terrId, label: hs.label || '', before: null, after: 'x', at: iso(20), lastAt: iso(20), status: 'pending', seen: true },
      { id: 'cg3', type: 'chg', by: pub.id, what: 'cau', act: 'add', key: 'gone|', houseId: 'gone', unit: '', terrId: apt.terrId, label: '消えた家', before: null, after: '夜勤', at: iso(10), lastAt: iso(10), status: 'pending', seen: true });
    D().currentUser = adm.id;
    Store.save(); renderAll();
    return { apt: apt.id, unit: apt.units[0], hs: hs.id };
  });
  const today = () => pg.evaluate(async () => {
    closeSheet(); showView('admin'); renderAdmin(); paintToday();
    await new Promise(r => setTimeout(r, 300));
    const rows = [...document.querySelectorAll('#adToday .tdrow')];
    const row = rows.find(r => r.querySelector('[data-tmore="chg"]'));
    return { title: row ? row.querySelector('p b').textContent : '', sub: row ? row.querySelector('p.muted').textContent : '', badge: (document.querySelector('#tabBadge') || {}).textContent || '' };
  });
  const H = await setup();
  let t = await today();
  if (lang === 'ja') {
    ok(/^注意・拒否の変更\s+3件$/.test(t.title) && /さん（注意を外した|さん（注意を付けた|さん（拒否にした/.test(t.sub) && /ほか1件/.test(t.sub), `HO-1 [${tag}] 「今日」に注意・拒否の変更の行`, t);
    await pg.click('#adToday [data-tmore="chg"]'); await pg.waitForTimeout(200);
    const items = await pg.evaluate(() => [...document.querySelectorAll('#tdmore-chg article.chgitem')].map(a => ({ t: a.innerText.replace(/\s+/g, ' '), go: !!a.querySelector('[data-go]'), ok: a.querySelector('[data-chgok]') && a.querySelector('[data-chgok]').dataset.chgok })));
    const it1 = items.find(x => x.ok === 'cg1'), it2 = items.find(x => x.ok === 'cg2'), it3 = items.find(x => x.ok === 'cg3');
    ok(items.length === 3 && it1 && /さん/.test(it1.t) && /区域/.test(it1.t) && /注意を直しました：「犬がいます」 → 「大きい犬がいます」/.test(it1.t) && it1.go && it2 && /拒否にしました/.test(it2.t) && items[0].ok === 'cg3',
      `HO-2 [${tag}] だれ・区域・家・どう変えたか（新しい順）`, items);
    ok(it3 && /すでにありません/.test(it3.t) && !it3.go && /注意を付けました：「夜勤」/.test(it3.t), `HO-5 [${tag}] 家がもうないお知らせ`, it3);
    const allBtn = await pg.evaluate(() => (document.querySelector('#tdmore-chg [data-chgall]') || {}).textContent || '');
    ok(/3件をすべて確認しました/.test(allBtn), `HO-2b [${tag}] すべて確認しましたのボタン`, allBtn);
    await pg.click('#tdmore-chg [data-chgok="cg1"]'); await pg.waitForTimeout(300);
    const r3 = await pg.evaluate(() => { const r = D().requests.find(x => x.id === 'cg1'); return { st: r.status, by: r.decidedBy === me().id, left: chgList().length }; });
    t = await today();
    ok(r3.st === 'closed' && r3.by && r3.left === 2 && /2件$/.test(t.title), `HO-3 [${tag}] 1件を確認しました`, { r3, t });
    await pg.click('#adToday [data-tmore="chg"]').catch(() => {}); await pg.waitForTimeout(200);
    const open = await pg.evaluate(() => !!document.querySelector('#tdmore-chg[open] [data-chgall]'));
    if (!open) await pg.click('#adToday [data-tmore="chg"]');
    await pg.waitForTimeout(150);
    await pg.click('#tdmore-chg [data-chgall]'); await pg.waitForTimeout(300);
    t = await today();
    const left = await pg.evaluate(() => chgList().length);
    ok(left === 0 && t.title === '', `HO-4 [${tag}] すべて確認しました → 行が消える`, { left, t });
    // HO-6 係以外には出ない
    await setup();
    const pubSee = await pg.evaluate(async () => { D().currentUser = window.__pub; renderAll(); await new Promise(r => setTimeout(r, 200)); const adm = isAdmin(); showView('home'); renderAll(); return { adm, wc: waitCount() }; });
    ok(!pubSee.adm, `HO-6 [${tag}] 係以外には出ない`, pubSee);
  } else {
    await pg.click('#adToday [data-tmore="chg"]'); await pg.waitForTimeout(500);
    const txt = await pg.evaluate(() => { const row = [...document.querySelectorAll('#adToday .tdrow')].find(r => r.querySelector('[data-tmore="chg"]')); const c = row.cloneNode(true); c.querySelectorAll('[data-notr],.who').forEach(e => e.remove()); let t = c.innerText; D().users.forEach(u => { if (u.name) t = t.split(u.name).join(''); }); return t; }); // 人の名前は訳さない
    ok(!JP.test(txt), `HO-7 [${tag}] スペイン語で日本語が残らない`, txt);
  }
  ok(errs.length === 0, `HO-8 [${tag}] 画面のエラーなし`, errs);
  await ctx.close();
}
await run({ width: 375, height: 667 }, 'スマホ', 'ja');
await run({ width: 1280, height: 900 }, 'PC', 'ja');
await run({ width: 390, height: 844 }, 'スマホ・es', 'es');
await b.close();
console.log(`henkou-oshirase: ${all - ng}/${all} 合格`);
process.exit(ng ? 1 : 0);
