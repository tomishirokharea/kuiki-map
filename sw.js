/* =========================================================
   区域マップ：圏外でもアプリを開けるようにする仕組み（Service Worker）
   index.html と同じ場所（GitHub Pages の kuiki-map）に置きます。

   ・画面（index.html・config.js・schedule.js・言語のファイル）：まずインターネットから新しいものを取りに行き、
     つながらないとき（6秒待っても返事がないとき）だけ、前に保存した画面を使う
     → ふだんはいつも最新の版。圏外でも開ける
   ・地図の部品など（vendor に置いた Leaflet・pdf.js など）と文字（Googleフォント）：一度取ったら、保存したものを使う
     （vendor のファイル名には版の番号が入っているので、中身が変わるときは名前ごと変わる）
   ・国土地理院の地図の画像（淡色地図 pale・標準地図 std）：一度見たものは保存し、次からは保存したものを先に使う
     （保存するのは、会衆の区域のまわり＝全区域を囲む四角＋500m だけ。その四角は画面から知らせてもらう。
       旅行先など、四角の外の地図は保存しない。写真の地図も保存しない。画像のURLのタイル番号 z/x/y を緯度経度に直して、四角と比べる）
   ・サーバー（GAS）とのやりとり・版の確認には、手を出さない
   ・招待コード（?t=）の入ったURLは保存しない（URLの ? から後ろを消して保存する）
   ========================================================= */
const APP_CACHE = 'kuiki-app-v260'; // v260：2026.13.260（縮めた地図の区域の番号を目印の印に重ねない）
// v259：2026.13.259（下のタブの名前の欠けを直す）
// v251：2026.13.251（訪ねなくてよい住居以外をうすい灰色に・「?」にこの地図に出ている印）
// v250：2026.13.250（状況のグラフで、だれもカードを持っていない区域の記録を数えない）
// v249：2026.13.249（長く使っていないスマホは登録も外れる・エクセルを読む部品を新しく）
// v248：2026.13.248（集合住宅・二世帯：えらんだ部屋をおぼえ、開き直しても最初の部屋にもどらない）
// v247：2026.13.247（集合住宅：「部屋番号を押してください」の案内の字をなくす）
// v246：2026.13.246（集合住宅：部屋をえらぶまで記録しない・長押しの枠に部屋番号・新しい再訪問を上に。再訪問のリストとメモは変えない）
// v245：2026.13.245（再訪問の名前を自分で変えられる）
// v243：2026.13.243（留守宅の印を小さく・おすすめの地図も同じ印に）
// v242：2026.13.242（留守宅カードの地図：これから訪ねる家を黄色い点線の「留」に）
// v241：2026.13.241（建物の編集の「種別・印」で、この部屋の編集だけをすぐ出す）
// v228：2026.13.228（集合住宅の部屋を店や会社の名前にしても同じ階のまま）
// v227：2026.13.227（会衆のイベントをカレンダーに）
// v226：2026.13.226（1日だけの区域も受け取りは区域の決まりのとおり）
// v225：2026.13.225（集合住宅の部屋の画面に、前回より前の記録も2回分）
// v224：2026.13.224（カレンダーで月を変えても画面が上にもどらない）
// v223：2026.13.223（1日だけ貸す区域・並べ方「エレベーターありが先」）
// v222：2026.13.222（自分の区域の留守宅カードで、集合住宅の部屋に前の結果の色）
// v220：2026.13.220（雨の日は、期限が近い区域より集合住宅を先に）
// v219：2026.13.219（集まりの予定を入れる画面の見た目を作り直し）
// v218：2026.13.218（直す記録の一覧から、家を地図に枠の印で出す）
// v217：2026.13.217（スマホ：現在地のボタン1回で、追いかけと向き）
// v216：2026.13.216（iPhone：現在地を追いかけるとき、はじめから向きも出す）
// v215：2026.13.215（区域カード・おすすめから入った地図では、入った区域だけをえらべる）
// v214：2026.13.214（設定「現在地を追いかける」）
// v213：2026.13.213（留守宅カードも、受け取る前に確かめる）
// v212：2026.13.212（留守宅カード・おすすめの地図の下の案内を、はじめは出さない）
// v211：2026.13.211（再訪問のタブ：記録した家のカードを同じ場所に残す）
// v210：2026.13.210（家の記録の画面：これまでの記録などをはじめから見せる）
// v209：2026.13.209（家の記録の画面：会えた・留守を下に・拒否は「会えた」の長押しの枠に）
// v208：2026.13.208（住居以外を回った割合に入れるかの係の設定）
// v203：2026.13.203（建物の編集：いちばん上の階を減らす）
// v202：2026.13.202（続けて入力に部屋のない階も出す）
// v201：2026.13.201（建物の編集：各階の「−」で部屋だけ消して階を残す）
// v200：2026.13.200（会えた・留守はワンタップで記録だけ・長押しで再訪問）
// v195：2026.13.195（係の設定「自分の区域以外を選べないようにする」がオフなら、ほかの区域の家でも確認を出さない）
// v194：2026.13.194（現在地の知らせ：紫の帯だけに・地図で見るで2人が入る拡大と点滅・iPhoneの帯の位置）
// v193：2026.13.193（現在地の知らせ：何人にでも知らせる・下の知らせを二重にしない）
// v192：2026.13.192（現在地の知らせ：消えない帯・タブの数字・開いたときの画面・印の光・30分に短縮）
// v191：2026.13.191（現在地をなかまに知らせる：現在地ボタンの長押し・待ち合わせ用）
// v190：2026.13.190（留守宅カードを受け取ると、その区域のまだ会えていない家が全部入る）
// v189：2026.13.189（留守宅カードは区域ごとに1枚：同じ区域の2枚目を受け取れていたのを直す）
// v188：2026.13.188（地図の番号つきの「おすすめ順」をなくす）
// v187：2026.13.187（区域をもらうのおすすめ順を3段に：急ぎ→今月中→そのほか）
// v186：2026.13.186（「追加を終わる」の光をオレンジに）
// v185：2026.13.185（「追加を終わる」をほのかに光らせる）
// v184：2026.13.184（全区域の○%のひと言を 11・2・5・8 月に1回ずつに）
// v183：2026.13.183（月の予定の印刷：年も出す・はじめの月）
// v182：2026.13.182（再訪問のメモを自動で保存する）
// v180：2026.13.180（地図を回したまま拡大・縮小しても、区域の線などがずれない）
// v179：2026.13.179（分析用に書き出す：AI の答えの型・要点・親番号ごと）
// v178：2026.13.178（区域係の状況に「分析用に書き出す」）
// v177：2026.13.177（再訪問の地図の印を一覧とそろえる・紙の S-13 だけの区域の「今回」）
// v176：2026.13.176（S-13 の紙の記録を直すポップ・未来の完了日を入力・期限の計算・点検で止める）
// v175：2026.13.175（状況グラフの日の内訳に、区域ごとのおおよその時間）
// v174：2026.13.174（起動時のお知らせは大きな変更だけ・設定の版を押すと変更の一覧）
// v173：2026.13.173（奉仕時間・自分の予定などを、同じ人のほかの端末と合わせる）
// v172：2026.13.172（係の「人」：その人の登録済みのスマホを表示）
// v171：2026.13.171（おすすめの地図：2つめの区域の家も出す・家どうしの距離に上限）
// v170：2026.13.170（状況グラフ：おすすめの色分け・数えない拒否・いちばん上へ）
// v168：2026.13.168（係の画面「人」：訪問の記録がある人は「登録まだ」に入れない）
// v167：2026.13.167（通信の失敗の記録を区域係に送る・係の画面「人」の登録まだ／しばらく開いていない）
// v166：2026.13.166（通信の失敗の記録／開いたときの「つながっていません」を見直す）
// v165：2026.13.165（共通リンクのQR：一覧を読んでいる途中に押すと「ありません」と出たのを直す）
// v164：2026.13.164（共通QRの登録が届かない・見送りと出るのを直す／係の画面で名前を直せる）
// v163：2026.13.163（家を足すとき、区域の中のタップで家が足せなかったのを直す）
// v162：2026.13.162（開拓者の練習 ?renshu=1&c=kaitaku）
// v161：2026.13.161（会衆の境）
// v160：2026.13.160（地図の名前の重なりを減らす）
// v159：2026.13.159（おすすめの作り直し：留守宅カードの区域・近い数軒・押さえをなくす）
// v156：2026.13.156（区域をもらう・留守宅カードは、はじめ5件・留守宅カードにも「地図」・地図から一覧の同じところにもどる）
// v155：2026.13.155（再訪問を本人だけのリストに・留守の家も再訪問に・引き継ぎ待ちをなくす・「受け持ち」を「再訪問」に）
// v154：2026.13.154（初めて使う人の地図の見やすさの初期値）
// v153：2026.13.153（「司会だけする」の一覧に「地図で見る」）
// v152：2026.13.152（「今日回る人」にえらばれた人の画面にも、同じカードを今日回る人が出る）
// v151：2026.13.151（スワイプで出したボタンが1回で働くように）
// v150：2026.13.150（会えた家に、あとからほかの人が留守と記録しても地図の印は「会」・家の画面でそのことを知らせる）
// v149：2026.13.149（向きの確かめ（v148の北ボタンの長押し）を取りのぞく）
// v148：2026.13.148（「北」ボタンを長く押すと、向きの確かめの数字を出す・一時的）
// v147：2026.13.147（iPhoneで向きが90°ずれるのを直す）
// v146：2026.13.146（現在地ボタンをもう一度押すと向きに合わせる）
// v142：2026.13.142（記録のない家が「引き継ぎを待っている家」に出ないように・リセットで再訪問の印も消す・残った印の掃除）
// v141：2026.13.141（全体の集まりの予定：司会者の名前・監督と司会者が入れる・くり返し）
// v140：2026.13.140（伝道者の区域カードの画面にも「個人の区域」の見出しを付けた）
// v139：2026.13.139（係の画面の並びを見直した：状況は上のタブ・区域の決まりは設定・集まりの予定はホーム・家の印）
// v137：2026.13.137（区域番号の札を、家の印・建物の名前と重ならない所へずらす）
// v136：2026.13.136（外国語の印を部屋の名前の前に・建物の印から外す・地図の印の重なり）
// v135：2026.13.135（外国語の印の色を見やすく）
// v134：2026.13.134（家の編集の「この家の印」に「？」と一言）
// v133：2026.13.133（家の編集でアパートに変えるときも、エレベーターと建物のメモ）
// v132：2026.13.132（家の種別「外国語」と言語・区域係の外国語の家の一覧）
// v131：2026.13.131（地図で区域をタップして、くわしい情報を見て受け取る・係に頼む）
const LIB_CACHE = 'kuiki-lib-v2'; // v2：地図の部品を CDN から vendor に移した（古い CDN の控えは消える）
const TILE_CACHE = 'kuiki-tiles-v1';   // 地図の画像（画面側の kangaeru.js・chizu.js も同じ入れ物に入れる。名前を変えるときは両方）
const AREA_CACHE = 'kuiki-tilearea-v1'; // 保存してよい場所（四角）
const KEEP = [APP_CACHE, LIB_CACHE, TILE_CACHE, AREA_CACHE];
const TILE_RE = /^\/xyz\/(pale|std)\/(\d+)\/(\d+)\/(\d+)\.png$/;   // 見やすい地図（pale）と、地名の多い地図（std）
const AREA_KEY = 'https://kuiki.invalid/area';
let AREA = undefined; // [南, 西, 北, 東]。undefined＝まだ読んでいない、null＝区域がない
const NET_WAIT_MS = 6000;
// 圏外用に控える、アプリのファイル（新しくファイルを足したら、ここに名前を足す）
const APP_NAMES = ['config', 'schedule', 'kantan', 'tsuzuki', 'kangaeru', 'chizu', 'apt-import', 'apt-wizard', 'apt-heya', 'naoshi', 'kyohi', 'chui', 'kml-koushin', 'help', 'douga', 'kyoukai', 'sakai', 'torikomi', 'tokubetsu', 'nozoku', 'i18n', 'i18n-es', 'i18n-es-chizu', 'i18n-es-kyoukai', 'i18n-es-sakai', 'i18n-es-tokubetsu', 'guruchu', 'i18n-es-guruchu', 'meibo', 'i18n-es-meibo', 'i18n-es-shikai', 'i18n-es-tenken', 'i18n-es-kaizen', 'i18n-es-osusume', 'houkoku', 'iken', 'i18n-es-houkoku', 'joukyou-graph', 'i18n-es-joukyou', 'i18n-es-shinai', 'i18n-es-obi', 'obi', 'app', 'chizu-okuru', 'heya-wake', 'app-head', 'kimari', 'gaikokugo', 'tochi-kugiri', 'ichi', 'i18n-es-ichi'];
const APP_FILES = new RegExp('/(' + APP_NAMES.join('|') + ')\\.js$');

/* 新しい版を入れるとき（install）：画面のファイルを先に取って、新しい控えに入れておく（M2・2026.13.102）。
   そろわなかったとき（電波がない・途中で切れた）は新しい控えを捨て、古い控えは activate でも消さない（新しい版に切りかわった直後に圏外でも開けるように） */
const scopeOf = () => new URL('./', self.registration.scope).href;
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    try {
      const c = await caches.open(APP_CACHE), base = scopeOf();
      await c.addAll([base, base + 'index.html'].concat(APP_NAMES.map(n => base + n + '.js')).map(u => new Request(u, { cache: 'no-cache' })));
      // 版がそろっているか（配信の途中で、新しい index.html と古い app.js がまざっていないか）を確かめる。そろわなければ使わない（監査5 M-3）
      const iv = ((await (await c.match(base + 'index.html')).text()).match(/name="app-version" content="([^"]+)"/) || [])[1];
      const jv = ((await (await c.match(base + 'app.js')).text()).match(/APP_JS_VER = '([^']+)'/) || [])[1];
      // sw.js の版は APP_CACHE の番号（kuiki-app-v104 → 2026.13.104 の 104）。版上げのたびに必ず上げる番号なので、別の番号は置かない（上げ忘れで取りこみが止まらないように）
      if (!iv || iv !== jv || iv.split('.').pop() !== APP_CACHE.slice(11)) throw new Error('version mismatch ' + iv + ' / ' + jv + ' / ' + APP_CACHE);
    } catch (err) {
      // そろわない・取れない：新しい控えを捨て、install を失敗にする。前の版の Service Worker と控えがそのまま使われ、
      // 次に更新を確かめたとき（開き直し・版の確認）に、もう一度入れ直す（監査6 M2）
      try { await caches.delete(APP_CACHE); } catch (x) { /* */ }
      throw err;
    }
  })());
});

/* 画面から「保存してよい場所」を知らせてもらう（アプリを開いたときと、区域が変わったとき） */
self.addEventListener('message', e => {
  const d = e.data;
  if (!d || d.type !== 'kuiki-tile-area') return;
  const b = Array.isArray(d.box) && d.box.length === 4 && d.box.every(x => typeof x === 'number' && isFinite(x)) ? d.box : null;
  AREA = b;
  e.waitUntil(caches.open(AREA_CACHE).then(c => c.put(AREA_KEY, new Response(JSON.stringify(b)))).catch(() => {}));
});
async function loadArea() {
  if (AREA !== undefined) return AREA;
  try {
    const c = await caches.open(AREA_CACHE), r = await c.match(AREA_KEY);
    AREA = r ? await r.json() : null;
  } catch (err) { AREA = null; }
  return AREA;
}
const tileLat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / Math.pow(2, z); return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };
const tileLng = (x, z) => x / Math.pow(2, z) * 360 - 180;
function tileInArea(z, x, y, a) { // その画像の範囲が、四角と重なるか
  if (!a) return false;
  const n = tileLat(y, z), s = tileLat(y + 1, z), w = tileLng(x, z), ea = tileLng(x + 1, z);
  return !(s > a[2] || n < a[0] || w > a[3] || ea < a[1]);
}

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    // 新しい控えに index.html が入っているときだけ、古い版の控えを消す（入っていなければ、古い控えを圏外のときに使う）
    let ready = false;
    try { ready = keys.includes(APP_CACHE) && !!(await (await caches.open(APP_CACHE)).match(scopeOf() + 'index.html')); } catch (err) { ready = false; }
    if (ready) await Promise.all(keys.filter(k => k.startsWith('kuiki-') && !KEEP.includes(k)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

/* 圏外のときに使う、画面の控えを1つ決める：今の控えに index.html があればそれ、なければ番号のいちばん大きい kuiki-app-vN で index.html のあるもの */
async function oneCache(cur, scopeUrl) {
  try {
    if (await cur.match(scopeUrl + 'index.html')) return cur;
    const ks = (await caches.keys()).filter(k => /^kuiki-app-v\d+$/.test(k)).sort((a, b) => Number(b.slice(11)) - Number(a.slice(11)));
    for (const k of ks) { const c = await caches.open(k); if (await c.match(scopeUrl + 'index.html')) return c; }
  } catch (err) { /* 見つからなければ今の控え */ }
  return cur;
}
const isLib = u => u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const u = new URL(req.url);

  if (u.origin === self.location.origin) {
    if (u.searchParams.has('vcheck')) return; // 新しい版があるかの確認は、そのまま通す
    if (u.pathname.includes('/douga/')) return; // 使い方の動画と表紙は保存しない（圏外の端末に何十MBもためないため）
    if (u.pathname.includes('/vendor/')) { // 地図の部品など：一度取ったら保存したものを使う（圏外でも地図が出る）
      e.respondWith((async () => {
        const cache = await caches.open(LIB_CACHE);
        const hit = await cache.match(u.origin + u.pathname);
        if (hit) return hit;
        const res = await fetch(req);
        if (res && res.ok && res.type === 'basic') cache.put(u.origin + u.pathname, res.clone()).catch(() => {});
        return res;
      })());
      return;
    }
    const isPage = req.mode === 'navigate' || /\/(index\.html)?$/.test(u.pathname) || APP_FILES.test(u.pathname);
    if (!isPage) return;
    const key = u.origin + u.pathname; // ? から後ろ（招待コードなど）は保存しない
    e.respondWith((async () => {
      const cache = await caches.open(APP_CACHE);
      // ブラウザの控え（GitHub Pages は10分ほど控える）を使わず、毎回サーバーに確かめる（変わっていなければ短い返事で済む）。
      // 新しい index.html と古い schedule.js などがまざらないように（2026-10-22）
      const fresh = req.mode === 'navigate' ? req : new Request(req, { cache: 'no-cache' });
      const net = fetch(fresh).then(res => {
        if (res && res.ok && res.type === 'basic') cache.put(key, res.clone()).catch(() => {});
        return res;
      });
      try {
        return await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), NET_WAIT_MS))]);
      } catch (err) {
        const scopeUrl = new URL('./', self.registration.scope).href;
        // 今の控えに画面がなければ（install でそろわなかったとき）、index.html のある控えのうち、いちばん新しい版の1つから返す。
        // その版にないファイルだけ、前の版から（監査5 M-3：いくつも残っているとき、古い版がまざらないように）
        const one = await oneCache(cache, scopeUrl);
        const any = async k => (await one.match(k)) || (await caches.match(k));
        const hit = (await any(key)) ||
          (req.mode === 'navigate' ? (await any(scopeUrl)) || (await any(scopeUrl + 'index.html')) : null);
        if (hit) return hit;
        return net; // 保存したものがなければ、インターネットの返事を待つ
      }
    })());
    return;
  }

  if (u.hostname === 'cyberjapandata.gsi.go.jp') {
    const m = TILE_RE.exec(u.pathname);
    if (!m) return; // 写真の地図などは、そのまま通す
    e.respondWith((async () => {
      const cache = await caches.open(TILE_CACHE);
      const hit = await cache.match(req.url, { ignoreVary: true });
      if (hit) return hit;
      const res = await fetch(req); // つながらないときはここで失敗 → 画面側で透明になり、下のぼやけた地図が見える
      try {
        // 中身が見える取り方（cors）の画像だけ保存する（opaque は容量の数え方が大きくなるため保存しない）
        if (res && res.ok && res.type === 'cors' && tileInArea(+m[2], +m[3], +m[4], await loadArea())) cache.put(req.url, res.clone()).catch(() => {});
      } catch (err) { /* 保存できなくても表示はできる */ }
      return res;
    })());
    return;
  }

  if (isLib(u)) {
    e.respondWith((async () => {
      const cache = await caches.open(LIB_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).catch(() => {});
      return res;
    })());
  }
});
