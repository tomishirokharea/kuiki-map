# 再訪問のメモを自動で保存する　実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 再訪問の「メモ・記録」画面（openMemo）で、保存ボタンを押さなくても、文と約束がどの閉じ方でも残るようにする。

**Architecture:** 下から出る画面に「書きかけを保存する処理」を1つだけ持てる入れ物（`sheetSave`）を作り、`setSheet`・`closeSheet` の最初と、画面が隠れたときに呼ぶ。openMemo は入力の約1秒後と、その入れ物から呼ばれたときに保存する。サーバー・データの形・MemoSync は変えない。

**Tech Stack:** 素の JavaScript（app.js 1ファイル・ビルドなし）、試験は Node 22 ＋ Playwright（chromium）、GitHub Pages。

**Spec:** docs/superpowers/specs/2026-12-02-memo-jidou-hozon-design.md（プロジェクト claude/memo-jidou-hozon-sekkei-20261202.md）

## Global Constraints
- サーバー（auto/gas）・データの形（`kuiki_memo_<人id>` の `{ text, at, next? }`）・MemoSync の中身は変えない。
- 記録の途中のメモ（`memoStepHtml` の `#stepMemo`・「記録する」）と建物のメモ（`#fNote`）は変えない。
- 打っている間の保存：入力が止まって 1000ms 後。約束の日・時刻は変えたらすぐ。
- 打っている間の同期の予約：`MemoSync.soon(15000)`。閉じたとき：`MemoSync.soon()`（今の約2秒）。
- 「メモを保存する」（`#memoSave`）はなくす。「もどる」（`#memoBack`）は今の場所のまま。
- 状態の行の文（そのまま使う）：初め「書いた内容は自動で保存されます」（メモがあれば「書いた内容は自動で保存されます（最後に保存：{fmtDate}）」）／保存後「✓ 自動で保存しました（{fmtTime}）」／失敗「このスマホに保存できませんでした」／合わせたとき「ほかの端末で書いた内容を合わせました」。
- 版 2026.13.182（index.html の app-version・app.js の APP_JS_VER・sw.js の APP_CACHE `kuiki-app-v182`）。
- 起動時のお知らせ（R A さん承認・2026-12-02）：「再訪問のメモは、書くと自動で保存されるようになりました。「メモを保存する」ボタンはなくなりました。」。出すのは再訪問を使う人（`featFollow()`）だけ（変更の一覧には全員に出す）。
- 画面の文はすべてスペイン語の辞書（i18n-es-kaizen.js）にも足す。色だけで状態を伝えない（✓ と文で伝える）。

## Review Focus
1. 空白・改行だけの文（trim で空）→「空」と同じ扱い：打っている途中は前の文を残し、閉じたら消して［取り消す］。→ Task 2 の T-C3
2. このスマホに保存できない（localStorage がいっぱい）→ 状態の行に「このスマホに保存できませんでした」、閉じたときも同じお知らせ。「保存しました」とは出さない。→ Task 2 の T-F1
3. 約束の日だけを空にする → 約束が消えて保存され、文は残る。→ Task 2 の T-A3
4. 1000字ちょうどを貼り付けてすぐ閉じる → 1000字のまま残る（切れない）。→ Task 2 の T-A4
5. 「もどる」をすばやく2回押す → エラーなし、お知らせは1回、メモは1つ。→ Task 2 の T-B9

---

### Task 1: 下から出る画面の「書きかけを保存する」入れ物

**Files:**
- Modify: `app.js`（`setSheet`・`closeSheet` のあたり 3565〜3607 行）
- Create: `tools/memo-jidou-hozon-test.mjs`

**Interfaces:**
- Produces:
  - `let sheetSave = null;` … `(leave: boolean) => void`。開いている画面が1つだけ入れる。
  - `function flushSheetSave(leave: boolean): void` … `sheetSave` があれば呼ぶ。`leave` が true なら呼ぶ前に `sheetSave = null`。中の例外は `console.error` で受け止め、画面の切りかえを止めない。
  - `setSheet(html)` と `closeSheet()` は、いちばん最初に `flushSheetSave(true)` を呼ぶ。
  - `visibilitychange`（`document.hidden` のとき）と `pagehide` で `flushSheetSave(false)`（入れ物は残す）。

- [ ] **Step 1: 試験のひな形と K1〜K4 を書く**

`tools/memo-jidou-hozon-test.mjs` を `tools/hitokoto-tsuika-test.mjs` と同じ形（自前の http サーバー・試作モードの CFG・`ok()`・`open(browser, port, lang, errs, width)`・最後に「結果：合格／不合格」と終了コード）で作る。追加の共通関数：
- `setupFollow(pg, opts)`：一軒家（`type !== 'apt'`・`terrId` あり・拒否でない）を選び、`D().follows[k] = { by: me().id, since, touchedAt }`、`opts.text`/`opts.next` があればメモを置き、`k` を返す。2軒目が要る試験のため `opts.skip` 件とばせる。

```js
// K1 setSheet は前の画面の処理を leave=true で1回だけ呼び、入れ物を空にする
const s1 = await pg.evaluate(() => { const c = []; sheetSave = l => c.push(l); setSheet('<h2>a</h2>'); setSheet('<h2>b</h2>'); return { c, left: sheetSave }; });
ok(JSON.stringify(s1.c) === '[true]' && s1.left === null, 'K1 setSheet で1回だけ呼ぶ', s1);
// K2 closeSheet も同じ
// K3 画面が隠れたとき：leave=false で呼び、入れ物は残す（document.hidden を true にして visibilitychange を送る。終わったら戻す）
// K4 中で例外が起きても、setSheet は次の画面を出す（#sheetBody に新しい h2）
```

- [ ] **Step 2: 試験が落ちることを確かめる**

Run: `node tools/memo-jidou-hozon-test.mjs`
Expected: K1〜K4 が NG（`sheetSave is not defined`）

- [ ] **Step 3: `sheetSave`・`flushSheetSave` を作り、`setSheet`・`closeSheet`・画面が隠れたときに呼ぶ**

- [ ] **Step 4: 試験が通ることを確かめる**

Run: `node tools/memo-jidou-hozon-test.mjs`
Expected: K1〜K4 が OK、「結果：合格」

- [ ] **Step 5: コミット**

```bash
git add app.js tools/memo-jidou-hozon-test.mjs
git commit -m "feat: 下から出る画面に、閉じる前に書きかけを保存する入れ物を足す"
```

---

### Task 2: メモの画面を自動で保存する

**Files:**
- Modify: `app.js`（`openMemo` 6101〜6165 行・`shareMemo` の「先にメモを保存してください」6196 行）
- Test: `tools/memo-jidou-hozon-test.mjs`

**Interfaces:**
- Consumes: Task 1 の `sheetSave`・`flushSheetSave(leave)`。
- Produces（openMemo の中だけ。外からは今までどおり `openMemo(k, back)`）：
  - メモ欄 `<textarea id="memoText" data-mk="<k>">`、状態の行 `<p class="hint" id="memoSt" role="status" aria-live="polite">`（メモ欄のすぐ下・約束の欄の上）。
  - `saveNow(leave: boolean)`（openMemo の中の関数。下の決め方）。
  - `#memoSave` と「最後に保存：」の行はなくす。`keepMemo` は `saveNow(false)` に置きかえる。
  - `shareMemo` の空のときの文を「先にメモを書いてください」に。

`saveNow(leave)` の決め方（順番が大事なので書いておく。`lastText` は開いたとき・書いたとき・取りこんだときの、保存されている文。`dirty` はこの開いている間に書いたか）：

```
el = #memoText。ないか el.dataset.mk !== k なら何もしない（別の家の画面）
text = el.value.trim()、nx = readNext('memoNext')、o = memoAll()、st = o[k]、cur = st ? st.text : ''
if cur !== lastText:                       // 開いている間に、ほかの端末やスタンプで変わった
  text = (text === lastText) ? cur : (text === cur ? cur : mergeMemoText(text, cur))
  lastText = cur
  el.value が text とちがえば el.value = text、状態の行「ほかの端末で書いた内容を合わせました」
if !leave && !text: text = cur             // 打っている途中の空は保存しない（約束の変更だけは保存する）
if !text && !nx:                           // 文も約束もない
  leave で st があれば → 消す（memoSaveAll）、お知らせ「メモを消しました」＋［取り消す］（st を戻す）
  return
changed = text !== cur || 約束（日付・時刻）が st.next とちがう
if changed:                                // 変わっていないときは書かない（日時だけ新しくしない）
  o[k] = { text, at: 今, next? } を書く：
  leave なら memoSaveAll(o)、そうでなければ memoSaveRaw(o) のあと onMemoVer があれば MemoSync.soon(15000)
  書けなければ状態の行とお知らせ「このスマホに保存できませんでした」で終わり（dirty にしない）
  書けたら lastText = text、dirty = true、状態の行「✓ 自動で保存しました（fmtTime）」
if !leave: return
leave のとき（書いていなくても dirty なら）：
  文だけ空にした（cur があり text が空・約束あり）→「メモの文を消しました」＋［取り消す］（st を戻す）
  そうでなく dirty → onMemoVer があれば MemoSync.soon()、「メモを保存しました（memoScope()）」
  dirty なら setTimeout で、再訪問のタブなら renderFollowList()、ホームなら renderHome()
  MemoSync.editing = null
```

そのほかの決まり：
- メモ欄の `input` → 1000ms のタイマー（打つたびにやり直す）で `saveNow(false)`。`change`（欄を離れた）→ すぐ `saveNow(false)`。約束の日・時刻の `input`・`change` → すぐ `saveNow(false)`。
- `setSheet(...)` のあとで `sheetSave = leave => { タイマーを止める; saveNow(leave); }` を入れる。
- `done()`（もどる・メモを消すのあと）：最初に `flushSheetSave(true)`、あとは今までどおり。
- 「メモを消す」：確認で「消す」を選んだら、タイマーを止めて `sheetSave = null` にしてから消す（自動保存で作り直さない）。
- 会えた・留守のスタンプ：タイマーを止めて `saveNow(false)` → 今の約束の処理 → `const hook = sheetSave, elRef = #memoText; sheetSave = null;` → `await stampFollow(...)` → `sheetSave === null && #memoText === elRef` なら `sheetSave = hook`（「もう一度記録しますか？」でやめたとき、自動保存を続ける。進んだときは新しい画面が入れ物を持つので戻さない。こうしないと、保存のお知らせが記録の［取り消す］を上書きする）。

- [ ] **Step 1: 試験を書く**（`setupFollow` で家を用意し、`openMemo(k)` で開く。ネットの時間待ちは `waitForTimeout`）

```js
// T-U1 画面：#memoSave がない・#memoBack がある・#memoSt は role="status" で「書いた内容は自動で保存されます」
// T-A1 pg.fill('#memoText','土曜の午前') → 400ms 後はまだ保存されていない → さらに 900ms 後 memoOf(k).text === '土曜の午前'、#memoSt に「✓ 自動で保存しました（」
// T-A2 約束の日に '2026-12-20' を入れて change → すぐ memoOf(k).next.date === '2026-12-20'
// T-A3 約束があるメモで、日付を空にして change → memoOf(k).next が無い・文は残る
// T-A4 1000字を fill してすぐ #memoBack → memoOf(k).text.length === 1000
// T-B1〜B8 閉じ方ごと（fill してすぐ）：#memoBack／×（[data-close]）／#backdrop.click()／Escape キー／closeSheet()（下スワイプと同じ関数）／
//          「くわしく記録する」#memoRec／外に残す（[data-share="copy"]、注意の画面が出たら kuiki_share_ok_ を先に立てておく）／
//          openMemo(k, () => { window.__b = 1; closeSheet(); }) の「もどる」→ どれも memoOf(k).text === 書いた文（B8 は __b === 1 も）
// T-B9 #memoBack を2回続けて click → エラーなし・#toast の「メモを保存しました」が1回・memoAll() のキーは k の1つ
// T-B10 showView('follow') で再訪問のタブを出してから openMemo(k) → 打ってすぐ × → 再訪問のカード（.fcard の .fmemo）に書いた文が出る
// T-V1 画面が隠れた（visibilitychange）→ 保存され、画面は開いたまま（#sheet が hidden でない）
// T-C1 「abc」のメモで欄を空にして 1300ms → memoOf(k).text === 'abc'（途中の空は保存しない）
// T-C2 そのまま #memoBack → memoOf(k) === null、#toast に［取り消す］→ 押すと memoOf(k).text === 'abc'
// T-C3 '  \n  ' だけにして閉じる → T-C2 と同じ（消えて、取り消せる）
// T-C4 約束ありで文だけ空にして閉じる → text === ''・next は残る・「メモの文を消しました」＋［取り消す］で 'abc' に戻る
// T-D1 「メモを消す」→ 確認で消す → 1500ms 待っても memoOf(k) === null
// T-E1 開いて何もせず閉じる → memoOf(k).at が開く前と同じ
// T-F1 lsSet を一時的に「false を返す」に置きかえて打つ → #memoSt に「このスマホに保存できませんでした」、閉じても「保存しました」は出ない（終わったら元に戻す）
// T-S1 'xyz' と打ってすぐ「会えた」→ メモの1行目が「○月○日 ○:○○　会えた」・'xyz' を含む・#toast に［取り消す］が見えている
// T-S2 2分以内にもう一度「会えた」→ 確認で「やめる」→ 'xyz2' と打って 1300ms → memoOf(k).text が 'xyz2' を含む（自動保存が続く）
// T-G1 k1 で 'one' と打ってすぐ openMemo(k2) → k1 は 'one'・k2 は null → k2 で 'two' と打って閉じる → k1 'one'・k2 'two'
// T-H1 'base' のメモを開き、打たないまま memoSaveRaw で text を 'base\nipad' に → 閉じる → 保存は 'base\nipad'（重ならない）・at は書きかえない
// T-H2 'base' を開き 'base mine' と打つ → memoSaveRaw で 'base\nipad' に → 1300ms → 保存と欄の両方に 'mine' と 'ipad'
//       → さらに '!' を打って 1300ms → まだ 'ipad' を含む（上書きで消えない）
// T-Y1 MemoSync.soon を記録する形に置きかえ：打っている間の呼び出しは 15000 だけ・閉じたときに引数なし（または 2000 以下）が1回
// T-W1 幅390でメモの画面に横のはみ出しがない（document.documentElement.scrollWidth <= 390）
```

- [ ] **Step 2: 試験が落ちることを確かめる**

Run: `node tools/memo-jidou-hozon-test.mjs`
Expected: K1〜K4 は OK、T-U1・T-A1・T-B1 など（自動保存・ボタン・状態の行）が NG

- [ ] **Step 3: openMemo を上の決め方で書きかえ、shareMemo の文を直す**

- [ ] **Step 4: 試験が通ることを確かめる**

Run: `node tools/memo-jidou-hozon-test.mjs`
Expected: すべて OK、「結果：合格」

- [ ] **Step 5: コミット**

```bash
git add app.js tools/memo-jidou-hozon-test.mjs
git commit -m "feat: 再訪問のメモを、保存ボタンなしで自動で保存する"
```

---

### Task 3: 版・お知らせ・スペイン語・回帰

**Files:**
- Modify: `index.html`（5 行の app-version）、`app.js`（7 行の APP_JS_VER・2974 行の CHANGELOG・3442 行の showNewsIfAny）、`sw.js`（16 行の APP_CACHE）、`i18n-es-kaizen.js`
- Test: `tools/memo-jidou-hozon-test.mjs`

**Interfaces:**
- Consumes: Task 2 の画面の文。
- Produces:
  - CHANGELOG の先頭に `{ v: '2026.13.182', news: 1, feat: 'follow', items: [['再', '再訪問のメモは、書くと自動で保存されるようになりました。「メモを保存する」ボタンはなくなりました。']] }`
  - `showNewsIfAny` の絞り込みに「`c.feat === 'follow'` なら `featFollow()` の人だけ」を足す（例外は false 扱い）。`clShow`（変更の一覧）は変えない。
  - sw.js：`const APP_CACHE = 'kuiki-app-v182'; // v182：2026.13.182（再訪問のメモを自動で保存する）`

- [ ] **Step 1: 試験を足す**

```js
// T-N1 lsSet(SEEN_VER,'2026.13.181')・UI.fFollow='on' で showNewsIfAny(()=>{}) → #news に「書くと自動で保存される」
// T-N2 UI.fFollow='off' では #news が出ない（then が呼ばれる）
// T-N3 変更の一覧（changelogHtml()）には、fFollow='off' でも 2026.13.182 の文がある
// T-R1 index.html の app-version・app.js の APP_JS_VER が '2026.13.182'、sw.js の APP_CACHE が 'kuiki-app-v182'（ファイルを読んで比べる）
// T-L1 ?lang=es でメモの画面を開き、打って保存 → #memoSt に日本語の文字がない。CHANGELOG の 182 の文も訳がある（KUIKI_I18N.es に鍵がある）
// T-L2 スペイン語の辞書に足した鍵：状態の行の4つ・「メモの文を消しました」・「先にメモを書いてください」・お知らせの文
// T-Z1 画面のエラー（pageerror）がない（ja・es とも）
```

- [ ] **Step 2: 試験が落ちることを確かめる**

Run: `node tools/memo-jidou-hozon-test.mjs`
Expected: T-N1〜T-L2 が NG

- [ ] **Step 3: 版・CHANGELOG・showNewsIfAny・sw.js・スペイン語の辞書を直す**

- [ ] **Step 4: 新しい試験と、ほかの試験をすべて動かす**

Run: `node tools/memo-jidou-hozon-test.mjs`
Expected: すべて OK

Run（ポート 8765 を使う試験のため、先にサイトを出しておく）:
```bash
python3 -m http.server 8765 >/dev/null 2>&1 & SRV=$!
for f in tools/*-test.mjs; do echo "== $f"; timeout 600 node "$f" 2>&1 | tail -2; done
kill $SRV
```
Expected: 19本すべて「合格」（または各試験の合格の表示）。落ちたものは、main（fa3c997）でも落ちるかを確かめてから報告する。

- [ ] **Step 5: コミット**

```bash
git add index.html app.js sw.js i18n-es-kaizen.js tools/memo-jidou-hozon-test.mjs
git commit -m "chore: 版 2026.13.182・再訪問のメモの自動保存のお知らせとスペイン語"
```

---

## 終わったあと（計画の外・いつもの流れ）
- 別の確認役（いちばん力のあるモデル）が、ブランチ全体を設計と照らして監査する。
- 作業ブランチを push して PR を作る。main へのマージ・公開は R A さんの承認のあと。
- 実施報告を docs とプロジェクト（claude/memo-jidou-hozon-jissou-20261202.md）に残し、ドライブの「05 区域」の 00_概要.md を新しい版にする。
