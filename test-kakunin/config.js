/* 確認用のページの設定（tools/kakunin-page.py が作る）。サーバーにはつながず、本番の保存場所にも触らない */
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
