/* =========================================================
   区域マップ：スペイン語の辞書の足し分（i18n-es-ichi.js）／ Diccionario adicional (compartir ubicación, 05/12/2026)
   ・i18n-es.js の「あと」に読み込みます（index.html の辞書の行）。
   ・現在地をなかまに知らせる（ichi.js・現在地ボタンの長押し・待ち合わせ用）の文
   ・2026.13.192：30分に短縮・消えない帯・タブの数字の文を追加（13.194 で開いたときの画面の文はなくした）
   ・名前の入る文は「型」の辞書（{0}）で訳す（登録されている人の名前はそのまま残る・i18n.js の C4）
   ========================================================= */
window.KUIKI_I18N = window.KUIKI_I18N || {};
window.KUIKI_I18N.es = Object.assign(window.KUIKI_I18N.es || {}, {
/* 知らせる画面 */
"現在地を知らせる": "Compartir mi ubicación",
"待ち合わせのときに": "Para encontrarse con alguien",
"えらんだ人の地図に、今のあなたの場所と名前が出ます。場所はこの1回だけで、歩いても更新されません。30分たつと自動で消えます。": "En el mapa de las personas elegidas aparecerán su ubicación actual y su nombre. Es solo esta vez; no se actualiza al caminar. Desaparece sola después de 30 minutos.",
"現在地を調べています…": "Buscando su ubicación…",
"現在地が分かりました": "Ubicación encontrada",
"（誤差 約{0}m）": "(margen de unos {0} m)",
"この端末では現在地を使えません": "Este dispositivo no puede usar la ubicación",
"現在地を取得できませんでした。端末の位置情報の設定を確認してください": "No se pudo obtener la ubicación. Revise los ajustes de ubicación del dispositivo",
"もう一度調べる": "Buscar otra vez",
"知らせる人をえらぶ（何人でもえらべます）": "Elija a quién avisar (puede elegir varias personas)",
"えらんだ{0}人に知らせる": "Avisar a las {0} personas elegidas",
"えらんだ{0}人に知らせる（現在地を調べています…）": "Avisar a las {0} personas elegidas (buscando su ubicación…)",
"えらんだ{0}人に知らせる（現在地が分かりません）": "Avisar a las {0} personas elegidas (no se encontró su ubicación)",
"1回に知らせられるのは{0}人までです": "Se puede avisar a {0} personas como máximo cada vez",
"{0}人に現在地を知らせました（30分で自動で消えます）": "Su ubicación se envió a {0} personas (desaparece sola en 30 minutos)",
"{0}人への知らせを取り消しました": "Se canceló el aviso a {0} personas",
"まとめて取り消す": "Cancelar todos",
"{0}人に知らせています": "Avisó a {0} personas",
"1人ずつ見る・取り消す": "Ver y cancelar uno por uno",
"次の{0}人に、今の場所を知らせますか？": "¿Avisar su ubicación actual a estas {0} personas?",
"知らせる": "Avisar",
"知らせられない人が入っていました。この画面を閉じて、開き直してください": "Hay alguien a quien no se puede avisar. Cierre esta pantalla y vuelva a abrirla",
"えらんだ人に知らせずに閉じますか？": "¿Cerrar sin avisar a las personas elegidas?",
"知らせる人をえらんでください": "Elija a quién avisar",
"知らせられる人がいません。": "No hay nadie a quien avisar.",
"{0}さんに知らせる": "Avisar a {0}",
"{0}さんに知らせる（現在地を調べています…）": "Avisar a {0} (buscando su ubicación…)",
"{0}さんに知らせる（現在地が分かりません）": "Avisar a {0} (no se encontró su ubicación)",
"知らせています…": "Avisando…",
"{0}さんに知らせています": "Avisó a {0}",
"（たった今）": "(ahora mismo)",
"（約{0}分前に）": "(hace unos {0} min)",
"取り消す": "Cancelar",
"{0}さんに現在地を知らせました（30分で自動で消えます）": "Su ubicación se envió a {0} (desaparece sola en 30 minutos)",
"{0}さんへの知らせを取り消しました": "Se canceló el aviso a {0}",
"取り消せませんでした。電波のよい所で、もう一度ためしてください": "No se pudo cancelar. Inténtelo de nuevo donde haya buena señal",
"知らせられませんでした。電波のよい所で、もう一度ためしてください": "No se pudo avisar. Inténtelo de nuevo donde haya buena señal",
"この機能は、サーバーが新しくなってから使えるようになります": "Esta función estará disponible cuando se actualice el servidor",
/* 受け取り（帯・タブの数字・開いたときの画面・印） */
"{0}さんが現在地を知らせました": "{0} compartió su ubicación",
"（約{0}分前）": "(hace unos {0} min)",
"地図で見る": "Ver en el mapa",
"現在地の知らせ": "Aviso de ubicación",
"あなたから約{0}m": "A unos {0} m de usted",
"あなたから約{0}km": "A unos {0} km de usted",
"Googleマップで道順を見る": "Ver la ruta en Google Maps",
"{0}さんが知らせた場所": "Ubicación que compartió {0}",
"たった今の場所（動いても変わりません）": "Ubicación de ahora mismo (no cambia aunque se mueva)",
"約{0}分前の場所（動いても変わりません）": "Ubicación de hace unos {0} min (no cambia aunque se mueva)",
"Googleマップで行く": "Ir con Google Maps",
"印を消す": "Quitar marca",
"印を消しました": "Marca quitada",
/* 地図の「?」の1行（<b>長押し</b>で文が分かれるので、切れはしで訳す） */
"右下の現在地ボタンを": "En el botón de ubicación (abajo a la derecha del mapa),",
"すると、今いる場所をなかまに知らせられます（待ち合わせ用。30分で自動で消えます）。": "y podrá avisar dónde está a los hermanos (para encontrarse; desaparece sola en 30 minutos).",
/* 変更の一覧 */
"なかまの現在地が届いたときの知らせを、紫の帯ひとつにまとめました（アプリを開いたときの画面はなくしました）。帯の「地図で見る」を押すと、自分と相手の両方が見えるところまで地図を近づけ、相手の印をしばらく点滅させます。相手の印を押すと「Googleマップで行く」か「印を消す」をえらべます。ホーム画面に追加したiPhoneで、帯が下のタブにかかっていたのを直しました。": "Ahora el aviso de ubicación de un hermano es una sola franja morada (ya no aparece la pantalla al abrir la aplicación). Al tocar «Ver en el mapa», el mapa se acerca hasta mostrarlos a usted y a la otra persona, y la marca de esa persona parpadea un rato. Al tocar su marca, puede elegir «Ir con Google Maps» o «Quitar marca». Se corrigió que, en el iPhone con la app en la pantalla de inicio, la franja tapara las pestañas de abajo.",
"現在地を知らせるとき、何人でもえらべるようにしました（1回に20人まで。グループの「全員えらぶ」もあります）。受け取った知らせの帯は、ほかのお知らせと重ならないようにし、地図では右下のボタンと区域カードの案内をふさがない場所に出すようにしました。": "Al compartir su ubicación, ahora puede elegir a varias personas (hasta 20 cada vez; también está «Elegir a todos» del grupo). La franja del aviso recibido ya no se superpone con otros avisos, y en el mapa aparece donde no tapa los botones de abajo a la derecha ni la guía de la tarjeta de territorio.",
"待ち合わせ用：地図の右下の現在地ボタンを長押しすると、今いる場所を、えらんだ人に知らせられるようにしました。相手の地図にあなたの名前の印が出て、押すとGoogleマップの道順も開けます。場所はその1回だけで、30分たつと自動で消えます（「取り消す」でも消せます）。": "Para encontrarse: mantenga pulsado el botón de ubicación (abajo a la derecha del mapa) para avisar dónde está a las personas elegidas. En su mapa aparece una marca con su nombre y, al tocarla, se puede abrir la ruta en Google Maps. Es solo esa vez y desaparece sola en 30 minutos (también con «Cancelar»).",
"なかまが知らせた現在地に気づきやすくしました。届くと、押すまで消えない帯と、地図タブの赤い数字が出ます。アプリを開いたときに届いていると、はじめに画面で知らせます。地図の印は見るまでほのかに光ります。知らせが自動で消えるまでの時間は、1時間から30分に変えました。": "Ahora es más fácil notar la ubicación que compartió un hermano. Al llegar, aparece una franja que no se quita hasta tocarla y un número rojo en la pestaña del mapa. Si llega mientras la aplicación está cerrada, se avisa con una pantalla al abrirla. La marca del mapa brilla suavemente hasta que la vea. El aviso ahora desaparece solo a los 30 minutos (antes, 1 hora)."
});
