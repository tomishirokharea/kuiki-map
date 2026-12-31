#!/usr/bin/env python3
"""公開前の版を、スマホで確かめるためのページ（test-kakunin/）を作る（2026-12-30・R A さんの承認）。
使い方： python3 tools/kakunin-page.py <ブランチやコミット> <置き場所（例：../out/test-kakunin）>
・アプリの中身はそのまま写し、config.js だけを差しかえる（サーバーの住所は空＝試作モード。本番には何も送らない）
・本番と同じ github.io の中なので、端末の保存も分ける：localStorage は「test::」を付け、
  地図の画像の控え（caches）と Service Worker には、確認用のページから触らせない
・名前に「test」を入れること（app.js・i18n.js の名札 NS が test になる）
"""
import io, re, subprocess, sys, tarfile
from pathlib import Path

rev, out = sys.argv[1], Path(sys.argv[2])
assert 'test' in out.name, '置き場所の名前に test を入れてください'
assert not out.exists(), f'{out} はもうあります'
SKIP = ('tools/', 'docs/', '.github/', '.superpowers/', '.gitignore', 'sw.js', 'test-')
CONFIG = """/* 確認用のページの設定（tools/kakunin-page.py が作る）。サーバーにはつながず、本番の保存場所にも触らない */
(function () {
  'use strict';
  var P = Storage.prototype, pre = function (k) { k = String(k); return k.indexOf('::') < 0 ? 'test::' + k : k; };
  ['getItem', 'setItem', 'removeItem'].forEach(function (n) {
    var f = P[n];
    P[n] = function (k, v) { return n === 'setItem' ? f.call(this, pre(k), v) : f.call(this, pre(k)); };
  });
  P.clear = function () { /* 本番の分まで消えるので、何もしない */ };
  try { Object.defineProperty(window, 'caches', { value: undefined, configurable: true }); } catch (e) { /* 何もしない */ }
  try {
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {
      controller: null, ready: new Promise(function () {}), addEventListener: function () {}, removeEventListener: function () {},
      register: function () { return Promise.reject(new Error('kakunin')); } } });
  } catch (e) { /* 何もしない */ }
})();
window.KUIKI_CONFIG = { apiUrl: '', ns: 'test', lang: 'ja', homeView: [26.33, 127.80], homeZoom: 10, ageData: true };
"""
tar = tarfile.open(fileobj=io.BytesIO(subprocess.check_output(['git', 'archive', '--format=tar', rev])))
for m in tar.getmembers():
    if not m.isfile() or m.name.startswith(SKIP):
        continue
    p = out / m.name
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(tar.extractfile(m).read())
(out / 'config.js').write_text(CONFIG, encoding='utf-8')
# 「こまったこと・提案を送る」：サーバーがなくても入口と送る画面を見られるようにする（本番は係の設定で送れる人だけ。確認用のページでは、「使う人」がだれでも出す。送るを押しても、どこにも送らない）
ik = out / 'iken.js'
t = ik.read_text(encoding='utf-8')
for a, b in (("if (!LIVE || !D() || Number(st().ikenOn) !== 1) return false;", "return !!D() && !RENSHU; // 確認用のページでは、「使う人」がだれでも出す"),
             ("    const ph = photos.slice(0, PH_MAX);\n", "    sheetGuard = null; closeSheet(); photos = []; toast('確認用のページなので、送っていません'); return;\n    const ph = photos.slice(0, PH_MAX);\n")):
    assert t.count(a) == 1, a
    t = t.replace(a, b)
ik.write_text(t, encoding='utf-8')
idx = out / 'index.html'
s = idx.read_text(encoding='utf-8')
s, n = re.subn(r'<title>([^<]*)</title>', r'<title>【確認用】\1</title>\n<meta name="robots" content="noindex">', s, count=1)
assert n == 1
# いつも最新の版で見られるように（2026-12-31：R A さんのスマホに前の版が残り、直した所が見えなかった）
#  ・部品（js・css）の住所に版を付け、前の版と混ざらないようにする
#  ・開いたとき・画面にもどったときに kid.txt を見て、新しい版があれば自動で開き直す。いま何の版かを、開いたときに下に出す
from datetime import datetime, timedelta, timezone
now = datetime.now(timezone(timedelta(hours=9)))
KID = now.strftime('%m%d%H%M%S')
s, n = re.subn(r'(<(?:script src|link rel="stylesheet" href)="(?!https?:)[^"?]+\.(?:js|css))"', rf'\1?k={KID}"', s)
assert n > 30, n
WATCH = f"""/* 確認用のページだけ */(function () {{
  var id = '{KID}';
  function chk() {{
    fetch('kid.txt?x=' + Date.now(), {{ cache: 'no-store' }}).then(function (r) {{ return r.ok ? r.text() : ''; }}).then(function (t) {{
      t = t.trim(); if (/^\\d{{10}}$/.test(t) && t !== id && location.search.indexOf('k=' + t) < 0) location.replace('?k=' + t);
    }}).catch(function () {{}});
  }}
  addEventListener('pageshow', chk); document.addEventListener('visibilitychange', function () {{ if (!document.hidden) chk(); }});
  addEventListener('load', function () {{ setTimeout(function () {{ if (typeof toast === 'function') toast('確認用のページ：{now.month}月{now.day}日 {now:%H:%M} の版です'); }}, 2500); }});
}})();
"""
assert s.count('</body>') == 1
(out / 'kid.js').write_text(WATCH, encoding='utf-8') # index.html の中に直接書くと、アプリの安全の決まり（CSP）で動かない
s = s.replace('</body>', f'<script src="kid.js?k={KID}"></script>\n</body>')
(out / 'kid.txt').write_text(KID + '\n', encoding='utf-8')
idx.write_text(s, encoding='utf-8')
# kiku.html：動画（6本×2つの表示）を、押すだけで声つきで確かめるページ（R A さん「すぐ確認できるように」2026-12-31）
KIKU = """<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>【確認用】動画と声</title><style>
body{margin:0;padding:16px;font:18px/1.5 system-ui,sans-serif;color:#17324D;background:#EEF3F1;max-width:560px;margin:auto}
h1{font-size:22px;margin:4px 0}h2{font-size:19px;margin:0 0 8px}
section{background:#fff;border-radius:14px;padding:12px;margin:14px 0}
video{display:block;width:100%;max-height:70vh;background:#17324D;border-radius:10px}
button{width:100%;min-height:60px;margin:8px 0 0;border:0;border-radius:12px;background:#17324D;color:#fff;font:700 19px system-ui,sans-serif}
</style></head><body><h1>動画と声の確認</h1><p>ボタンを押すと、すぐ声が出ます。音が出ないときは、スマホの音量とマナーモードを確かめてください。</p>
<div id="l"></div><p>声：VOICEVOX:WhiteCUL　地図：地理院タイル（国土地理院）</p>
<script src="douga.js"></script><script>
var V=[],G=[],next=false,l=document.getElementById('l');
[['detail','「くわしい表示」の人に出る6本'],['simple','「かんたん表示」の人に出る6本']].forEach(function(g){
  var h=document.createElement('h1'),a=document.createElement('button'),f=V.length;h.style.marginTop='28px';
  h.textContent=g[1];a.textContent='▶ この6本をつづけて聞く';a.onclick=function(){next=true;go(f)};l.append(h,a);
DOUGA.list.filter(function(v){return v.ready&&v.file.ja&&v.mode===g[0]}).forEach(function(v,n){
  var i=V.length;G.push(g[0]);
  var s=document.createElement('section'),h=document.createElement('h2'),m=document.createElement('video'),b=document.createElement('button');
  h.textContent=(n+1)+'. '+v.t.ja;m.controls=true;m.setAttribute('playsinline','');m.preload='none';m.poster=DOUGA.base+v.poster;m.src=DOUGA.base+v.file.ja+'?v=7';
  b.textContent='▶ 声つきで見る';b.onclick=function(){next=false;go(i)};
  m.onplay=function(){V.forEach(function(x){if(x!==m)x.pause()})};
  m.onended=function(){if(next&&G[i+1]===G[i])go(i+1)};
  s.append(h,m,b);l.append(s);V.push(m)})});
function go(i){V[i].muted=false;V[i].currentTime=0;V[i].play();V[i].scrollIntoView({block:'center',behavior:'smooth'})}
</script></body></html>
"""
if (out / 'douga.js').exists():
    (out / 'kiku.html').write_text(KIKU, encoding='utf-8')
left = [str(p) for p in out.rglob('*') if p.suffix in ('.js', '.html') and b'script.google.com/macros/s/' in p.read_bytes()]
print('files', sum(1 for p in out.rglob('*') if p.is_file()), 'サーバーの住所らしい文字が残るファイル', left)
