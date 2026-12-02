# 毎日はじめのひと言に2つの言葉を足す　実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 毎日はじめのひと言に「聖書レッスン」の言葉（日替わり）と「留守」の言葉（人ごとに60日に1回）を足す。

**Architecture:** app.js の「毎日はじめのひと言」の部分（HELLO_WORDS〜showHello）だけを変える。留守の言葉は、人ごと・端末ごとの「60日の区切り」の番号を localStorage に残して、区切りが進んだ最初のひと言で出す。サーバー・obi.js・kantan.js は変えない。

**Tech Stack:** 素の JavaScript（app.js・classic script）、試験は Node 22 ＋ playwright（chromium）、試作モード（apiUrl 空）。

**Spec:** docs/superpowers/specs/2026-12-02-hitokoto-tsuika-design.md

## Global Constraints
- 聖書レッスンの言葉（そのまま）：`興味がありそうな人にストレートに聖書レッスンを勧めてみては？`
- 留守の言葉（そのまま・全角カンマ「，」）：`留守であるということは，誰かがいつかは帰ってくる，ということです`
- 出典の表示：`w21/5 15ページ`
- 間隔：60日。区切り P＝floor((epochDay ＋ hsh % 60) ÷ 60)。epochDay は端末の日付の年月日から `Math.floor(Date.UTC(年, 月, 日) / DAY)`。hsh は既存の `helloSeed(now).hsh`
- localStorage のキー：`'kuiki_hello_rusu_' + me().id`
- 順番：① 個人の言葉 → ② 留守の言葉 → ③ みんなの奉仕 → ④ 天気の言葉 → ⑤ ふだんの言葉
- スペイン語（`window.KI.lang` が `'ja'` 以外）：2つとも出さない。ふだんの言葉は既存の16文のまま
- 既存の `HELLO_WORDS`（16文）は中身も順も変えない（追加は別の定数）
- 版：2026.13.181（index.html の app-version・app.js の APP_JS_VER・sw.js の APP_CACHE `kuiki-app-v181`・CHANGELOG）。CHANGELOG に news の印は付けない
- かんたんモード・`UI.hello==='off'` の人には出ない（既存の決まりのまま。kantan.js・helloDue は変えない）

## Review Focus
1. 記録がない人（更新直後）：その日には出ず、記録だけ作られる → Task 1 の T3
2. 区切りの日に開かず、数日後に開いた人：次に開いた日に1回だけ出る → T4
3. 雨・暑い日が区切りの日：その日は出さず、記録も進めない（翌日以降に出る） → T5
4. 留守の言葉の日に、みんなの奉仕の「前の日の種類」（`kuiki_obi_last`）が変わらない → T7
5. localStorage の記録が壊れている（数でない）：エラーにならず、記録しなおして出さない → T3b

---

### Task 1: ひと言の選び方に2つの言葉を足す

**Files:**
- Modify: `app.js`（HELLO_WORDS の直後〜showHello。今の 13957〜14070行あたり）
- Create: `tools/hitokoto-tsuika-test.mjs`（tools/henkou-ichiran-test.mjs と同じ作り：自前の http サーバー・試作モードの config・390×844・Asia/Tokyo・外部通信は止める）

**Interfaces:**
- Produces（すべて app.js のグローバル）:
  - `HELLO_LESSON`（文字列）、`HELLO_RUSU = { text, src }`（文字列2つ）
  - `helloJa() -> boolean`
  - `helloWordsList() -> string[]`（ja：HELLO_WORDS の後ろに HELLO_LESSON。es：HELLO_WORDS）
  - `helloRusuKey() -> string`
  - `helloRusuPeriod(now: Date) -> number`
  - `helloRusuDue(o, now: Date) -> boolean`（記録がない・壊れているときは今の P を書いて false）
  - `helloWord(o, ob, at, rusu?: boolean) -> string`（rusu が真なら ① のあとに HELLO_RUSU.text。⑤ は helloWordsList() から選ぶ）

- [ ] **Step 1: 試験を書く**（`tools/hitokoto-tsuika-test.mjs`。どれも `page.evaluate` で日付を渡して確かめる。各試験の前に `WX = null`、`localStorage.removeItem(helloRusuKey())`）
  - T1：ja で `HELLO_WORDS.length === 16`、`helloWordsList().length === 17`、最後が HELLO_LESSON。es（`?lang=es`）で `helloWordsList().length === 16`
  - T2：ja で 2026-12-02 から120日のあいだに `helloWord(myData(), null, d) === HELLO_LESSON` の日が1日以上ある。es では0日
  - T3：記録なし → `helloRusuDue(o, d0) === false` かつ記録が `String(helloRusuPeriod(d0))`
  - T3b：記録を `'abc'` にする → false、エラーなし、記録が今の P
  - T4：記録を P0 にして、同じ区切りの日は false、P0+1 の区切りの最初の日の3日後でも true（その日に開かなかった人）
  - T4b：d0 から365日を1日ずつ、true なら記録を進める → true の日が5〜7回、どの2回も50日以上あく
  - T5：区切りが来た日に `WX = {at: new Date().toISOString(), r: 1}`（雨）→ false、記録は変わらない。WX を戻すと true
  - T6：`window.helloPersonal = () => 'あと少し。'` → helloRusuDue は false（試験のあと元に戻す）
  - T7：区切りが来た状態で `localStorage.kuiki_obi_last='S3'`、`localStorage.removeItem(helloKey())`、`UI.mode='detail'`、`showHello()` → `#helloTitle` が留守の言葉、`#hello .hwx` に「w21/5 15ページ」、`.hobi` が無い、`kuiki_obi_last` は 'S3' のまま、記録が今の P。閉じて hello の日付を消し、もう一度 showHello → 留守の言葉ではない
  - T8：`UI.mode='simple'` で showHello → `#hello` は hidden のまま
  - T9：es で区切りが来た状態でも helloRusuDue は false
  - T10：T7 の画面で横のはみ出しが無い（390・1280 の幅）、画面のエラー0件
- [ ] **Step 2: 走らせて落ちることを確かめる**　`node tools/hitokoto-tsuika-test.mjs` → T1 から NG（`helloWordsList is not defined`）
- [ ] **Step 3: 実装**
  - 定数と関数を HELLO_WORDS の直後に置く。`helloJa`：`!(window.KI && KI.lang && KI.lang !== 'ja')`
  - `helloRusuDue`：`helloJa()` でない・`helloPersonal(o)` がある・`helloWxKind()` がある → false（記録はさわらない。ただし記録が無い/壊れているときの初期化は、これらの判定より先に行う）。今の P が記録より大きければ true
  - `showHello`：`const rusu = helloRusuDue(o, now); if (rusu) lsSet(helloRusuKey(), String(helloRusuPeriod(now)));`。`ob` は `!rusu` のときだけ求める。見出しは `helloWord(o, ob && ob.text, now, rusu)`。天気の行の位置に、rusu なら `<p class="hwx"><span>w21/5 15ページ</span></p>`、ちがえば今までどおり `helloWxLine()`
  - helloWord の ⑤ を `HELLO_WORDS` から `helloWordsList()` に変える（天気の言葉 HELLO_WX はそのまま）
- [ ] **Step 4: 走らせて合格を確かめる**　`node tools/hitokoto-tsuika-test.mjs` → 「結果：合格」
- [ ] **Step 5: コミット**　`git add app.js tools/hitokoto-tsuika-test.mjs && git commit -m "feat: 毎日はじめのひと言に聖書レッスンと留守の言葉を足す"`

### Task 2: 版を上げ、変更の一覧に1行・回帰の確認

**Files:**
- Modify: `index.html:5`、`app.js:7`、`app.js` の CHANGELOG の先頭、`sw.js:16`
- Modify: `i18n-es-kaizen.js`（変更の一覧の1行の訳だけ。ひと言の訳は足さない）

**Interfaces:**
- Consumes: Task 1 の変更

- [ ] **Step 1:** 版を 2026.13.181 にそろえる（index.html の app-version、APP_JS_VER、APP_CACHE `kuiki-app-v181` とその行のコメント）
- [ ] **Step 2:** CHANGELOG の先頭に `{ v: '2026.13.181', items: [['言', 'くわしいモードの毎日はじめのひと言に、聖書レッスンを勧める言葉と、留守の家を訪ね直す励ましの言葉（w21/5 15ページ・2か月に1回くらい）を加えました。']] }`（news の印なし）。アイコンの1文字は、既存の CHANGELOG で使っている文字から近いものを選ぶ（無ければ '言'）
- [ ] **Step 3:** 同じ文のスペイン語訳を i18n-es-kaizen.js に1行（「solo en japonés」を入れる）
- [ ] **Step 4: 回帰の試験**　`node tools/hitokoto-tsuika-test.mjs`・`node tools/henkou-ichiran-test.mjs`・`node tools/hyouji-5ken-test.mjs`・`node tools/nakama-test.mjs` → すべて「合格」。`for f in *.js; do node --check $f; done` でエラー0
- [ ] **Step 5:** `grep -n "2026\.13\.181\|kuiki-app-v181" index.html app.js sw.js` で4か所
- [ ] **Step 6: コミット**　`git commit -am "chore: 版 2026.13.181（毎日はじめのひと言に2つの言葉）"`

### Task 3: 全体の監査と報告
- [ ] 新しい目（別の確認役）で、ブランチ全体の差分を設計書と照らす（既存の言葉・天気・みんなの奉仕・個人の言葉・報告の画面の流れが変わっていないか）
- [ ] PR を作る。マージ・公開は R A さんの承認を待つ
- [ ] プロジェクトの資料に実装報告、Googleドライブ「05_区域・訪問記録システム」の 00_概要.md を新しい版にする
