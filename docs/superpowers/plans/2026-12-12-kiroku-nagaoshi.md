# 会えた・留守はワンタップで記録・長押しで再訪問　実装計画

**Goal:** 会えた・留守のボタンをワンタップで記録だけに、長押しで再訪問の選択にする（詳しく・かんたん・集合住宅で同じ）。
**Spec:** docs/superpowers/specs/2026-12-12-kiroku-nagaoshi-design.md
**版:** 2026.13.200（index.html の app-version・app.js の APP_JS_VER・sw.js の APP_CACHE kuiki-app-v200）

### Task 1: 共通の押し方と質問の枠（app.js・index.html）
- [ ] `bindResultPress`・`resultPress`・`followAskHtml(res)`・`awayFollow`・`metNext` の変更・toast の「再訪問に入れる」をなくす
- [ ] CSS：沈む・たまる・暗くする・askbox
### Task 2: 3つの画面に組みこむ
- [ ] openTarget（詳しく）・kantan.js simpleTarget・openAptSeq（seqStepsHtml）
### Task 3: 言葉・お知らせ・版
- [ ] i18n-es.js・CHANGELOG（news: 1）・版を上げる
### Task 4: 試験
- [ ] tools/kiroku-nagaoshi-test.mjs を書いて通す。既存の tools/memo-jidou-hozon-test.mjs・rusu-youbi-test.mjs の回帰
### Task 5: 独立監査 → 直し → PR → マージ（公開）
