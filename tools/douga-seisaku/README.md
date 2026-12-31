# 使い方の動画の作り方（douga/ の mp4）

1. アプリを `python3 -m http.server 8765` で開き、このフォルダで `mkdir shots` のあと `node capture.js`（Playwright）。練習モードの架空のデータで画面を撮り、押す場所を shots/box.json に書く。
2. `python3 koe.py`：6本の原稿（K）から声を作る。読みとアクセントはカナで1語ずつ決めてある（漢字まかせだと「会えた」「区域」などの抑揚がくずれる）。文字起こしで読みを確かめる。VOICEVOX core 0.16.4・辞書・8.vvm（voicevox_vvm 0.16.3）を `tts/` に置く。声は WhiteCUL（ノーマル・23）。画面に「VOICEVOX:WhiteCUL」と書くこと。規約で宗教の活動に使えない声（四国めたん・ずんだもんなど）は使わない。
3. `python3 make_koe.py`：字幕・指の動き・声を合わせて out/ に mp4 と表紙を作る（ffmpeg・Pillow・BIZ UDゴシック）。

本物の名前・住所・記録は撮らない。画面を変えたら撮り直す。試験は `node tools/douga-test.mjs`。
