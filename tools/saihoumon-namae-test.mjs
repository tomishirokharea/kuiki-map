// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/saihoumon-namae-test.mjs [ポート]
// 2026.13.245（R A さんの声）：再訪問の名前（カードのいちばん上の家の名前）を、各奉仕者が自分で書き換えられる
//  NM-1     カードの名前を押すと「名前を変える」が開く（今の名前が見出し・空の欄の薄い字が元の名前）
//  NM-2     保存すると、カードに新しい名前・その下に小さく元の名前。家の名前（h.label）は変わらない
//  NM-3     ［取り消す］で元にもどる
//  NM-4     さがす欄で、変えた名前でも見つかる
//  NM-5     ［元の名前にもどす］・空で保存 → 元の名前
//  NM-6     メモ・記録の見出し・リストから外すの見出し・ホームの今日の約束・カレンダーにも、変えた名前
//  NM-7     家の記録の画面（地図から開く・みんなの画面）は、家の名前のまま
//  NM-8     長さは30字まで・改行や制御文字は空白に・HTML はそのまま字として出す
//  NM-9     ほかの端末と合わせる中身：名前が無いときの印は前と同じ・名前ありの暗号化→復号・合わせ方
//  NM-10    受け持ちが外れたら、猶予のあと名前も消える・「この端末から消す」で消える
//  NM-11    バックアップに名前が入る・戻すと、名前が無い家にだけ戻る
//  NM-12    自分の再訪問でない家には、名前を出さない
//  NM-13    スマホ・PC の幅で、名前のボタンの大きさ・はみ出し・画面のエラー
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const shot = process.env.SHOT || '';
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};";
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0, all = 0;
const ok = (c, name, got) => { all++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };

async function run(vp, tag, touch) {
  const ctx = await b.newContext({ viewport: vp, timezoneId: 'Asia/Tokyo', hasTouch: !!touch, isMobile: !!touch, locale: 'ja-JP', deviceScaleFactor: shot ? 2 : 1 });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof renderFollowList === 'function');
  await pg.waitForTimeout(1000);
  await pg.evaluate(() => {
    document.querySelectorAll('.splash,#splash').forEach(e => e.remove());
    const n = document.getElementById('news'); if (n) n.hidden = true;
    try { closeHello(true); } catch (e) { /* なにもしない */ }
    UI.fFollow = 'on'; UI.hello = 'off'; applyUi();
    const hl = document.getElementById('hello'); if (hl) hl.remove();
  });
  // 場面：自分の再訪問を3軒（ふつうの家2軒・集合住宅の部屋1つ）。ほかの人の再訪問を1軒
  const S = await pg.evaluate(() => {
    const my = me().id, DAY = 864e5, now = Date.now();
    const hs = D().houses.filter(x => x.type !== 'apt' && x.terrId && !hasSkip(x)).slice(0, 3);
    const apt = D().houses.find(x => x.type === 'apt' && x.terrId && x.units && x.units.length);
    D().follows = {};
    lsDel('kuiki_pins_' + my); lsDel(MEMO_PREFIX + my); lsDel(MEMO_PREFIX + 'nick_' + my);
    const ks = [K(hs[0].id, ''), K(hs[1].id, '')];
    if (apt) ks.push(K(apt.id, apt.units[0]));
    ks.forEach(k => { D().follows[k] = { by: my, since: new Date(now - 10 * DAY).toISOString(), touchedAt: new Date(now - DAY).toISOString() }; });
    const other = K(hs[2].id, '');
    D().follows[other] = { by: 'someone-else', since: new Date(now - 10 * DAY).toISOString(), touchedAt: new Date(now - DAY).toISOString() };
    [hs[0], hs[1], apt].filter(Boolean).forEach(h => { const t = terrById(h.terrId); t.holder = my; t.lentAt = new Date(now - 20 * DAY).toISOString(); });
    buildIndex(); Store.save(); showView('cards'); showView('follow');
    return { ks, other, label0: hs[0].label || '', orig0: targetName(hs[0], ''), aptOrig: apt ? targetName(apt, apt.units[0]) : '' };
  });
  const k0 = S.ks[0];
  const card = k => pg.locator(`#myFollows .fcard[data-fk="${k}"]`);
  const cardTitle = k => pg.evaluate(k => { const c = [...document.querySelectorAll('#myFollows .fcard')].find(c => c.dataset.fk === k); return c ? { b: c.querySelector('.fname b').firstChild.textContent, orig: (c.querySelector('.forig') || {}).textContent || '' } : null; }, k);
  const tap = async loc => { const bb = await loc.boundingBox(); if (touch) await pg.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await pg.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await pg.waitForTimeout(250); };
  const sheetText = () => pg.evaluate(() => ($('#sheet') && !$('#sheet').hidden ? $('#sheet').innerText : ''));
  const origText = await pg.evaluate(s => { const d = document.createElement('div'); d.innerHTML = s; return d.textContent; }, S.orig0);

  // NM-1
  await card(k0).scrollIntoViewIfNeeded();
  await tap(card(k0).locator('.fname'));
  const s1 = await pg.evaluate(() => ({ open: !!$('#nickIn'), ph: $('#nickIn') && $('#nickIn').placeholder, val: $('#nickIn') && $('#nickIn').value, reset: !!$('#nickReset'), head: ($('#sheet .sheet-head, #sheet h2') || {}).textContent || '' }));
  ok(s1.open && s1.ph === '例：角の青い屋根の家' && !/電話番号/.test(await sheetText()) && s1.val === '' && !s1.reset && (await sheetText()).includes(origText), `NM-1 [${tag}] 名前を押すと「名前を変える」が開く`, s1);
  if (shot) await pg.screenshot({ path: `${shot}/nick-sheet-${tag}.png` });

  // NM-2
  await pg.fill('#nickIn', '  関心のある若いお母さん  ');
  await tap(pg.locator('#nickSave'));
  const t2 = await cardTitle(k0);
  const lab2 = await pg.evaluate(k => houseById(parseKey(k)[0]).label || '', k0);
  const toast2 = await pg.evaluate(() => $('#toast').innerText);
  ok(t2 && t2.b === '関心のある若いお母さん' && t2.orig === origText && lab2 === S.label0 && /名前を変えました/.test(toast2) && /取り消す/.test(toast2),
    `NM-2 [${tag}] 保存：カードに新しい名前・下に元の名前・家の名前は変わらない`, { t2, lab2, toast2 });
  if (shot) { await card(k0).scrollIntoViewIfNeeded(); await pg.screenshot({ path: `${shot}/nick-card-${tag}.png` }); }

  // NM-3 取り消す
  await pg.evaluate(() => $('#toast .tact').click()); await pg.waitForTimeout(200);
  const t3 = await cardTitle(k0);
  ok(t3 && t3.b === origText && !t3.orig && (await pg.evaluate(k => nickOf(k), k0)) === '', `NM-3 [${tag}] ［取り消す］で元の名前にもどる`, t3);

  // NM-4 さがす
  await pg.evaluate(k => { const o = nicksAll(); o[k] = '田中さんの家'; nicksSave(o); renderFollowList(); }, k0);
  await pg.fill('#fQ', '田中さん'); await pg.waitForTimeout(150);
  const f4 = await pg.evaluate(() => [...document.querySelectorAll('#myFollows .fcard')].map(c => c.dataset.fk));
  await pg.fill('#fQ', ''); await pg.waitForTimeout(150);
  ok(f4.length === 1 && f4[0] === k0, `NM-4 [${tag}] さがす欄で、変えた名前でも見つかる`, f4);

  // NM-5 元の名前にもどす・空で保存
  await card(k0).scrollIntoViewIfNeeded();
  await tap(card(k0).locator('.fname'));
  const v5 = await pg.evaluate(() => $('#nickIn').value);
  await tap(pg.locator('#nickReset'));
  const t5a = await cardTitle(k0);
  await pg.evaluate(k => { const o = nicksAll(); o[k] = 'X'; nicksSave(o); renderFollowList(); }, k0);
  await tap(card(k0).locator('.fname'));
  await pg.fill('#nickIn', '   '); await tap(pg.locator('#nickSave'));
  const t5b = await cardTitle(k0), st5 = await pg.evaluate(() => nicksAll());
  ok(v5 === '田中さんの家' && t5a.b === origText && t5b.b === origText && !(k0 in st5), `NM-5 [${tag}] ［元の名前にもどす］・空で保存 → 元の名前`, { v5, t5a, t5b, st5 });

  // NM-6 ほかの画面
  const r6 = await pg.evaluate(async k => {
    const o = nicksAll(); o[k] = '赤い車の家'; nicksSave(o);
    const m = memoAll(); m[k] = { text: 'メモ', at: new Date().toISOString(), next: { date: ymd(new Date()), time: '10:00' } }; memoSaveAll(m);
    apptCache = null;
    openMemo(k); const memoHead = $('#sheet').innerText; closeSheet();
    openReleaseSheet(k, false); const relHead = $('#sheet').innerText; closeSheet();
    const todo = todayTodoHtml([]);
    calSel = ymd(new Date()); const cal = dayPanelHtml(myData(), ymd(new Date()));
    return { memo: memoHead.includes('赤い車の家'), rel: relHead.includes('赤い車の家'), todo: todo.includes('赤い車の家'), cal: cal.includes('赤い車の家') };
  }, k0);
  ok(r6.memo && r6.rel && r6.todo && r6.cal, `NM-6 [${tag}] メモ・記録／リストから外す／今日やることの約束／カレンダーの日にも、変えた名前`, r6);

  // NM-7 家の記録の画面（openTarget）は家の名前のまま
  const r7 = await pg.evaluate(k => { const [h, u] = parseKey(k); openTarget(h, u, false); const t = $('#sheet').innerText; closeSheet(); return { nick: t.includes('赤い車の家') }; }, k0);
  ok(!r7.nick, `NM-7 [${tag}] 家の記録の画面は、家の名前のまま`, r7);

  // NM-8 長さ・制御文字・HTML
  await card(k0).scrollIntoViewIfNeeded();
  await tap(card(k0).locator('.fname'));
  await pg.evaluate(() => { $('#nickIn').removeAttribute('maxlength'); $('#nickIn').value = '<img src=x onerror="window.__x=1">\n' + 'あ'.repeat(40); });
  await tap(pg.locator('#nickSave'));
  const r8 = await pg.evaluate(k => ({ v: nickOf(k), x: window.__x || 0, imgs: document.querySelectorAll('#myFollows .fname img').length, txt: [...document.querySelectorAll('#myFollows .fcard')].find(c => c.dataset.fk === k).querySelector('.fname b').firstChild.textContent }), k0);
  ok(r8.v.length === 30 && !/\n/.test(r8.v) && r8.x === 0 && r8.imgs === 0 && r8.txt === r8.v && r8.v.startsWith('<img src=x'), `NM-8 [${tag}] 30字まで・改行は空白・HTML は字のまま`, r8);

  // NM-9 ほかの端末と合わせる中身
  const r9 = await pg.evaluate(async k => {
    const memos = { [k]: { text: 'a', at: '2026-12-01T00:00:00.000Z' } }, pins = new Set();
    const p0 = memoPl(memos, pins, k), p0n = memoPl(memos, pins, k, {});
    const oldHash = (() => { const s = JSON.stringify([p0.t, p0.at, p0.n, p0.p]); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + '.' + s.length; })();
    const p1 = memoPl(memos, pins, k, { [k]: '呼び名' });
    const onlyNick = memoPl({}, new Set(), k, { [k]: '呼び名だけ' });
    const raw = new Uint8Array(32); crypto.getRandomValues(raw);
    const key = { uid: me().id, ck: await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']) };
    const dec = await memoDec(key, k, await memoEnc(key, k, onlyNick));
    const m2 = {}, p2 = new Set(), n2 = {};
    memoPlApply(m2, p2, k, dec, n2);
    const mg = memoPlMerge({ t: 'x', at: '2026-12-02T00:00:00Z', n: null, p: 0 }, { t: 'y', at: '2026-12-01T00:00:00Z', n: null, p: 0, nm: '古いほうの名前' });
    const n3 = { [k]: 'z' }; memoPlApply({}, new Set(), k, { t: 'a', at: '', n: null, p: 0 }, n3);
    return { same: memoPlHash(p0) === oldHash && memoPlHash(p0n) === oldHash, diff: memoPlHash(p1) !== oldHash, only: !!onlyNick && onlyNick.nm === '呼び名だけ',
      dec: dec.nm, applied: n2[k], memoKept: !(k in m2), merged: mg.nm, cleared: !(k in n3) };
  }, k0);
  ok(r9.same && r9.diff && r9.only && r9.dec === '呼び名だけ' && r9.applied === '呼び名だけ' && r9.memoKept && r9.merged === '古いほうの名前' && r9.cleared,
    `NM-9 [${tag}] ほかの端末と合わせる：名前なしの印は前と同じ・暗号化→復号・合わせ方`, r9);

  // NM-11 バックアップ・戻す（NM-10 で消す前に）
  const r11 = await pg.evaluate(async k => {
    const o = nicksAll(); o[k] = 'バックアップの名前'; nicksSaveRaw(o);
    const bk = backupPayload();
    const inBk = bk.nicks && bk.nicks[k];
    const o2 = nicksAll(); delete o2[k]; nicksSaveRaw(o2);
    checkRestore(bk); await new Promise(r => setTimeout(r, 50)); $('#rsApply').click(); await new Promise(r => setTimeout(r, 100));
    const back = nickOf(k);
    const o3 = nicksAll(); o3[k] = '今の名前'; nicksSaveRaw(o3);
    checkRestore(bk); await new Promise(r => setTimeout(r, 50)); $('#rsApply').click(); await new Promise(r => setTimeout(r, 100));
    return { inBk, back, keep: nickOf(k) };
  }, k0);
  ok(r11.inBk === 'バックアップの名前' && r11.back === 'バックアップの名前' && r11.keep === '今の名前', `NM-11 [${tag}] バックアップに入る・戻すと名前が無い家にだけ戻る`, r11);

  // NM-12 自分の再訪問でない家
  const r12 = await pg.evaluate(k => { const o = nicksAll(); o[k] = 'ほかの人の家の名前'; nicksSaveRaw(o); const [h] = parseKey(k); return { n: nickOf(k), t: followTitle(houseById(h), '') }; }, S.other);
  ok(r12.n === '' && !r12.t.includes('ほかの人の家の名前'), `NM-12 [${tag}] 自分の再訪問でない家には、名前を出さない`, r12);

  // NM-13 見た目（名前のボタンの高さ・はみ出し）
  await pg.evaluate(k => { const o = nicksAll(); o[k] = 'とても長い名前の家のテストでございます、とても長い名前'; nicksSaveRaw(o); renderFollowList(); }, S.ks[1]);
  const r13 = await pg.evaluate(() => {
    const out = [];
    document.querySelectorAll('#myFollows .fcard').forEach(c => {
      const bt = c.querySelector('.fname').getBoundingClientRect(), cr = c.getBoundingClientRect(), ed = c.querySelector('.fnedit').getBoundingClientRect();
      out.push({ h: Math.round(bt.height), over: bt.right > cr.right + 1 || ed.right > cr.right + 1 });
    });
    return out;
  });
  if (shot) { await pg.evaluate(() => $('#view-follow').scrollTop = 0); await pg.screenshot({ path: `${shot}/nick-list-${tag}.png` }); }
  ok(r13.length >= 2 && r13.every(x => x.h >= 44 && !x.over), `NM-13 [${tag}] 名前のボタンは高さ44以上・はみ出さない`, r13);

  // NM-10 受け持ちが外れたら消える（最後に：場面をこわすため）
  const r10 = await pg.evaluate(k => {
    const o = nicksAll(); o[k] = '消える名前'; nicksSaveRaw(o);
    delete D().follows[k];
    purgeMemos(); const first = k in nicksAll();
    const lk = memoLostKey(), lost = JSON.parse(lsGet(lk) || '{}'); lost[k] = Date.now() - MEMO_GRACE_MS - 1000; lsSet(lk, JSON.stringify(lost));
    purgeMemos(); const after = k in nicksAll();
    const o2 = nicksAll(); o2['x|'] = 'a'; nicksSaveRaw(o2); clearAllMemos(false);
    return { first, after, cleared: lsGet(nickKey()) == null };
  }, k0);
  ok(r10.first && !r10.after && r10.cleared, `NM-10 [${tag}] 外れたら猶予のあと消える・「この端末から消す」で消える`, r10);

  ok(!errs.length, `NM-14 [${tag}] 画面のエラーがない`, errs);
  await ctx.close();
}
await run({ width: 390, height: 844 }, 'スマホ', true);
await run({ width: 1280, height: 900 }, 'PC', false);
await b.close();
console.log(`\n${all - ng}/${all} 合格`);
process.exit(ng ? 1 : 0);
