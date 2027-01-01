/* 確認用のページだけ */(function () {
  var id = '0101122812';
  function chk() {
    fetch('kid.txt?x=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
      t = t.trim(); if (/^\d{10}$/.test(t) && t !== id && location.search.indexOf('k=' + t) < 0) location.replace('?k=' + t);
    }).catch(function () {});
  }
  addEventListener('pageshow', chk); document.addEventListener('visibilitychange', function () { if (!document.hidden) chk(); });
  addEventListener('load', function () { setTimeout(function () { if (typeof toast === 'function') toast('確認用のページ：1月1日 12:28 の版です'); }, 2500); });
})();
/* この版を初めて開いたときだけ、本番の係の人と同じ画面（区域係C・くわしい表示＝下のタブが6つ）にする。そのあと自分で変えた設定は、そのまま */
addEventListener('load', function () {
  var n = 0, t = setInterval(function () {
    if (typeof Store === 'undefined' || !Store.data) { if (++n > 200) clearInterval(t); return; }
    clearInterval(t);
    if (localStorage.getItem('kk_set') === '0101122812') return;
    var a = D().users.find(function (u) { return u.role === 'admin'; });
    if (!a) return;
    localStorage.setItem('kk_set', '0101122812');
    D().currentUser = a.id; Store.save();
    uiLoad(); UI.mode = 'detail'; UI.size = 'normal'; UI.pct = 0; UI.fFollow = 'on'; uiSave(); applyUi();
    updateTabs(); fillWho(); renderAll(); showView('home');
  }, 100);
});
