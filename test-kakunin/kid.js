/* 確認用のページだけ */(function () {
  var id = '1231151936';
  function chk() {
    fetch('kid.txt?x=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
      t = t.trim(); if (/^\d{10}$/.test(t) && t !== id && location.search.indexOf('k=' + t) < 0) location.replace('?k=' + t);
    }).catch(function () {});
  }
  addEventListener('pageshow', chk); document.addEventListener('visibilitychange', function () { if (!document.hidden) chk(); });
  addEventListener('load', function () { setTimeout(function () { if (typeof toast === 'function') toast('確認用のページ：12月31日 15:19 の版です'); }, 2500); });
})();
