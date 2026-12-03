# S5 を年に4回に　実装計画

**Goal:** みんなの奉仕の S5 を、11月・2月・5月・8月に端末ごと1回ずつだけ出す。
**Spec:** docs/superpowers/specs/2026-12-04-kanryou-ritsu-hindo-design.md

## Global Constraints
- 窓の月：月の番号 m（0始まり）で `((m - 8 + 12) % 12) % 3 === 2`（11月・2月・5月・8月）
- 3か月の印：`${serviceYear(t)}-${Math.floor(((m - 8 + 12) % 12) / 3)}`（例 2026年11月 → `2027-0`、2027年8月 → `2027-3`）
- 記録：localStorage `kuiki_obi_s5`（`kuiki_obi_last` と同じく素の localStorage）
- `ObiR.pick(obi, today, last, rng)` の4引数の動きは今と同じ。5つ目 `noS5` が真なら S5 を外す
- 版 2026.13.184・CHANGELOG（news なし）・スペイン語1行

## Task 1: obi.js
- 試験 tools/obi-s5-hindo-test.mjs（試作モード・page.evaluate で日付と OBI を渡す）
  - Q1 窓の月の判定と印（`ObiR.s5Quarter(t)` → 印 or null）：12か月分
  - Q2 窓の外の月：みんなの奉仕の日すべてで S5 が出ない（S5 と S3 などがある OBI）
  - Q3 窓の月：はじめのみんなの奉仕の日に S5、印が残る。その月の残りの日は S5 なし
  - Q4 1奉仕年度（2026-09-01〜2027-08-31）を毎日開く：S5 はちょうど4回、月は 11・2・5・8
  - Q5 窓の月で cv がない日は S5 なし・印なし。cv が届いた次のみんなの奉仕の日に S5
  - Q6 pick の4引数・eligible は今までどおり S5 を含む（互換）
  - Q7 obiOn=0 は null のまま。壊れた印は「まだ」として扱う
  - Q8 画面のエラー0
- 実装：`s5Quarter(t)`、helloText で窓の月かつ未表示なら eligible から S5 を先に、ちがえば pick(..., noS5=true)。S5 を出したら印を書く
## Task 2: 版・変更の一覧・回帰（tools/*-test.mjs 全部）
## Task 3: 独立監査 → 直し → PR・マージ・公開の確認・資料
