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
idx = out / 'index.html'
s = idx.read_text(encoding='utf-8')
s, n = re.subn(r'<title>([^<]*)</title>', r'<title>【確認用】\1</title>\n<meta name="robots" content="noindex">', s, count=1)
assert n == 1
idx.write_text(s, encoding='utf-8')
left = [str(p) for p in out.rglob('*') if p.suffix in ('.js', '.html') and b'script.google.com/macros/s/' in p.read_bytes()]
print('files', sum(1 for p in out.rglob('*') if p.is_file()), 'サーバーの住所らしい文字が残るファイル', left)
