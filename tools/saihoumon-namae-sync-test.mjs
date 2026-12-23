// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/saihoumon-namae-sync-test.mjs [ポート]
// 2026.13.245：再訪問の呼び名を、同じ人のほかの端末と合わせる（偽のサーバーで MemoSync.once を動かす）
//  NS-1  呼び名を送るとき、暗号化した中身に v:2 と nm が入る
//  NS-2  古い版（v:2 なし）の中身が届いても、この端末の呼び名は残り、送り直す
//  NS-3  古い版の「消した」が届いても、呼び名だけの家の呼び名は残る
//  NS-4  新しい版（v:2）で呼び名を外した中身が届くと、呼び名が消える
//  NS-5  呼び名だけの家で呼び名を外すと、「消した」ではなく v:2 の空の中身を送り、そのあと「消した」を送らない
//  NS-6  呼び名の無い家は、前と同じ（v:2 の印だけ付く・メモと📌はそのまま合わせる）
import { chromium } from 'playwright';
const port = process.argv[2] || '8765';
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[26.18,127.68],homeZoom:16,ageData:true};";
const b = await chromium.launch();
let ng = 0, all = 0;
const ok = (c, name, got) => { all++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };
const pg = await (await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Tokyo' })).newPage();
const errs = []; pg.on('pageerror', e => errs.push(String(e)));
await pg.route('**/*', r => /gsi\.go\.jp|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
await pg.goto(`http://localhost:${port}/index.html`);
await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && typeof MemoSync === 'object');
await pg.waitForTimeout(800);
const R = await pg.evaluate(async () => {
  const my = me().id, now = Date.now();
  const hs = D().houses.filter(x => x.type !== 'apt').slice(0, 3), ks = hs.map(h => K(h.id, ''));
  D().follows = {}; ks.forEach(k => { D().follows[k] = { by: my, since: new Date(now - 864e5).toISOString(), touchedAt: new Date(now).toISOString() }; });
  lsDel(MEMO_PREFIX + my); lsDel('kuiki_pins_' + my); lsDel(nickKey()); lsDel(MemoSync.stKey());
  const raw = new Uint8Array(32); crypto.getRandomValues(raw);
  const key = { uid: my, kid: 'K1', ck: await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']) };
  MemoSync.getKey = async () => key;
  // 偽のサーバー：k → { v, del, d }
  const srv = {}; let ver = 0, log = [];
  window.api = async (action, ex) => {
    if (action !== 'memo_sync') return {};
    log.push(ex.items.map(i => ({ k: i.k, del: i.del || 0, d: i.d })));
    const rows = [], conflicts = [];
    ex.items.forEach(i => {
      if (srv[i.k] && srv[i.k].v !== i.base) { conflicts.push(i.k); rows.push([i.k, srv[i.k].v, 0, srv[i.k].del, srv[i.k].d]); return; } // 本物のサーバーと同じく、古い版の上書きは受けない
      ver++; srv[i.k] = { v: ver, del: i.del ? 1 : 0, d: i.d || '' }; rows.push([i.k, ver, 0, i.del ? 1 : 0, i.d || '']);
    });
    Object.keys(srv).forEach(k => { if (srv[k].v > ex.since && !rows.some(r => r[0] === k)) rows.push([k, srv[k].v, 0, srv[k].del, srv[k].d]); });
    return { kid: 'K1', now: ver, rows, conflicts, my: 0 };
  };
  const once = async () => { log = []; MemoSync.pull = true; const again = await MemoSync.once(); return { again, sent: log[0] || [] }; };
  const dec = async (k, d) => memoDecRaw(key, k, d);
  const push = async (k, obj, del) => { ver++; srv[k] = { v: ver, del: del ? 1 : 0, d: del ? '' : await memoEnc(key, k, obj) }; }; // ほかの端末が送った
  const out = {};
  // NS-1
  let o = nicksAll(); o[ks[0]] = '角の家'; nicksSaveRaw(o);
  let r1 = await once();
  const s1 = r1.sent.find(i => i.k === ks[0]);
  out.ns1 = s1 ? await dec(ks[0], s1.d) : null;
  await once();
  // NS-2 古い版の中身（v なし・nm なし・メモだけ）
  await push(ks[0], { t: '古い版のメモ', at: new Date().toISOString(), n: null, p: 0 });
  const r2 = await once();
  out.ns2 = { nick: nickOf(ks[0]), memo: (memoOf(ks[0]) || {}).text, again: r2.again };
  const r2b = await once(); const s2 = r2b.sent.find(i => i.k === ks[0]);
  out.ns2b = s2 ? await dec(ks[0], s2.d) : null;
  // NS-3 古い版の「消した」（呼び名だけの家）
  o = nicksAll(); o[ks[1]] = 'ポストの家'; nicksSaveRaw(o); await once(); await once();
  await push(ks[1], null, true);
  await once();
  out.ns3 = nickOf(ks[1]);
  await once(); await once();
  out.ns3srv = srv[ks[1]].del ? 'del' : (await dec(ks[1], srv[ks[1]].d)).nm;
  // NS-4 新しい版で呼び名を外した中身
  await push(ks[1], { v: 2, t: '', at: new Date().toISOString(), n: null, p: 0 });
  await once();
  out.ns4 = nickOf(ks[1]);
  // NS-5 この端末で呼び名だけの家の呼び名を外す
  o = nicksAll(); o[ks[2]] = '赤い門'; nicksSaveRaw(o); await once(); await once();
  o = nicksAll(); delete o[ks[2]]; nicksSaveRaw(o);
  const r5 = await once(); const s5 = r5.sent.find(i => i.k === ks[2]);
  out.ns5 = s5 ? { del: s5.del, pl: s5.d ? await dec(ks[2], s5.d) : null } : null;
  const r5b = await once();
  out.ns5b = r5b.sent.filter(i => i.k === ks[2]).length;
  // NS-6 呼び名の無い家：メモと📌
  const m = memoAll(); m[ks[2]] = { text: 'ふつうのメモ', at: new Date().toISOString() }; memoSaveRaw(m);
  const r6 = await once(); const s6 = r6.sent.find(i => i.k === ks[2]);
  out.ns6 = s6 ? await dec(ks[2], s6.d) : null;
  await push(ks[2], { t: 'ほかの端末のメモ', at: new Date(Date.now() + 1000).toISOString(), n: null, p: 1 });
  await once();
  out.ns6b = { memo: (memoOf(ks[2]) || {}).text, pin: pinsAll().has(ks[2]), nick: nickOf(ks[2]) };
  // NS-8（監査 H-1 の A）：この端末で呼び名を外した家に、ほかの端末がメモを書く → 取りこみ、「消した」を送らない
  const k3 = K(D().houses.filter(x => x.type !== 'apt')[3].id, '');
  D().follows[k3] = { by: my, since: new Date(now - 864e5).toISOString(), touchedAt: new Date(now).toISOString() };
  o = nicksAll(); o[k3] = '青い屋根'; nicksSaveRaw(o); await once(); await once();
  o = nicksAll(); delete o[k3]; nicksSaveRaw(o); await once(); await once();
  await push(k3, { v: 2, t: 'B端末で書いたメモ', at: new Date().toISOString(), n: null, p: 0 });
  await once(); const r8 = await once();
  out.ns8 = { memo: (memoOf(k3) || {}).text, sentDel: r8.sent.filter(i => i.k === k3).length, srvDel: srv[k3].del };
  // NS-9（B）：空の中身を受けたあと、ほかの端末が新しい呼び名を付ける → 取りこむ
  const k4 = K(D().houses.filter(x => x.type !== 'apt')[4].id, '');
  D().follows[k4] = { by: my, since: new Date(now - 864e5).toISOString(), touchedAt: new Date(now).toISOString() };
  await push(k4, { v: 2, t: '', at: '', n: null, p: 0, nm: '前の呼び名' }); await once();
  await push(k4, { v: 2, t: '', at: new Date().toISOString(), n: null, p: 0 }); await once();
  await push(k4, { v: 2, t: '', at: '', n: null, p: 0, nm: '新しい呼び名' }); await once(); const r9 = await once();
  out.ns9 = { nick: nickOf(k4), sent: r9.sent.filter(i => i.k === k4).length };
  // NS-10（D）：古い版が呼び名だけの中身を受けた行（空の中身の印）から新しい版になり、ほかの端末が呼び名を付ける → 取りこみ、空の中身で消さない
  const k5 = K(D().houses.filter(x => x.type !== 'apt')[5].id, '');
  D().follows[k5] = { by: my, since: new Date(now - 864e5).toISOString(), touchedAt: new Date(now).toISOString() };
  const st = MemoSync.load(); st.rows[k5] = { v: ++ver, h: memoPlHash({ t: '', at: '', n: null, p: 0 }), del: 0 }; MemoSync.save(st);
  srv[k5] = { v: ver, del: 0, d: await memoEnc(key, k5, { t: '', at: '', n: null, p: 0 }) };
  await push(k5, { v: 2, t: '', at: '', n: null, p: 0, nm: 'ほかの端末の呼び名' }); await once(); await once(); const r10 = await once();
  out.ns10 = { nick: nickOf(k5), sent: r10.sent.filter(i => i.k === k5).length };
  return out;
});
ok(R.ns1 && R.ns1.v === 2 && R.ns1.nm === '角の家', 'NS-1 呼び名を送る中身に v:2 と nm', R.ns1);
ok(R.ns2.nick === '角の家' && R.ns2.memo === '古い版のメモ' && R.ns2.again && R.ns2b && R.ns2b.nm === '角の家' && R.ns2b.t === '古い版のメモ', 'NS-2 古い版の中身：メモは取りこみ、呼び名は残して送り直す', [R.ns2, R.ns2b]);
ok(R.ns3 === 'ポストの家' && R.ns3srv === 'ポストの家', 'NS-3 古い版の「消した」：呼び名だけの家の呼び名は残り、送り直す', [R.ns3, R.ns3srv]);
ok(R.ns4 === '', 'NS-4 新しい版で呼び名を外した中身：呼び名が消える', R.ns4);
ok(R.ns5 && !R.ns5.del && R.ns5.pl && R.ns5.pl.v === 2 && !R.ns5.pl.nm && R.ns5b === 0, 'NS-5 呼び名を外すと v:2 の空の中身を送り、そのあと「消した」を送らない', [R.ns5, R.ns5b]);
ok(R.ns6 && R.ns6.v === 2 && R.ns6.t === 'ふつうのメモ' && !('nm' in R.ns6) && R.ns6b.memo === 'ほかの端末のメモ' && R.ns6b.pin && R.ns6b.nick === '', 'NS-6 呼び名の無い家のメモ・📌は今までどおり', [R.ns6, R.ns6b]);
ok(R.ns8.memo === 'B端末で書いたメモ' && R.ns8.sentDel === 0 && !R.ns8.srvDel, 'NS-8 呼び名を外した家に、ほかの端末で書いたメモ：取りこみ、消さない', R.ns8);
ok(R.ns9.nick === '新しい呼び名' && R.ns9.sent === 0, 'NS-9 空の中身を受けたあと、ほかの端末の新しい呼び名を取りこむ', R.ns9);
ok(R.ns10.nick === 'ほかの端末の呼び名' && R.ns10.sent === 0, 'NS-10 古い版のときの空の行からでも、ほかの端末の呼び名を取りこむ', R.ns10);
ok(!errs.length, 'NS-7 画面のエラーがない', errs);
await b.close();
console.log(`\n${all - ng}/${all} 合格`);
process.exit(ng ? 1 : 0);
