/* =========================================================
   区域マップ：スペイン語の辞書の足し分（i18n-es-ichi.js）／ Diccionario adicional (compartir ubicación, 05/12/2026)
   ・i18n-es.js の「あと」に読み込みます（index.html の辞書の行）。
   ・現在地をなかまに知らせる（ichi.js・現在地ボタンの長押し・待ち合わせ用）の文
   ・名前の入る文は「型」の辞書（{0}）で訳す（登録されている人の名前はそのまま残る・i18n.js の C4）
   ========================================================= */
window.KUIKI_I18N = window.KUIKI_I18N || {};
window.KUIKI_I18N.es = Object.assign(window.KUIKI_I18N.es || {}, {
/* 知らせる画面 */
"現在地を知らせる": "Compartir mi ubicación",
"待ち合わせのときに": "Para encontrarse con alguien",
"えらんだ人の地図に、今のあなたの場所と名前が出ます。場所はこの1回だけで、歩いても更新されません。1時間たつと自動で消えます。": "En el mapa de la persona elegida aparecerán su ubicación actual y su nombre. Es solo esta vez; no se actualiza al caminar. Desaparece sola después de 1 hora.",
"現在地を調べています…": "Buscando su ubicación…",
"現在地が分かりました": "Ubicación encontrada",
"（誤差 約{0}m）": "(margen de unos {0} m)",
"この端末では現在地を使えません": "Este dispositivo no puede usar la ubicación",
"現在地を取得できませんでした。端末の位置情報の設定を確認してください": "No se pudo obtener la ubicación. Revise los ajustes de ubicación del dispositivo",
"知らせる人をえらぶ（1人）": "Elija a quién avisar (1 persona)",
"知らせる人をえらんでください": "Elija a quién avisar",
"知らせられる人がいません。": "No hay nadie a quien avisar.",
"{0}さんに知らせる": "Avisar a {0}",
"{0}さんに知らせる（現在地を調べています…）": "Avisar a {0} (buscando su ubicación…)",
"{0}さんに知らせる（現在地が分かりません）": "Avisar a {0} (no se encontró su ubicación)",
"もう一度調べる": "Buscar otra vez",
"知らせています…": "Avisando…",
"{0}さんに知らせています": "Avisó a {0}",
"（たった今）": "(ahora mismo)",
"（約{0}分前に）": "(hace unos {0} min)",
"取り消す": "Cancelar",
"{0}さんに現在地を知らせました（1時間で自動で消えます）": "Su ubicación se envió a {0} (desaparece sola en 1 hora)",
"{0}さんへの知らせを取り消しました": "Se canceló el aviso a {0}",
"取り消せませんでした。電波のよい所で、もう一度ためしてください": "No se pudo cancelar. Inténtelo de nuevo donde haya buena señal",
"知らせられませんでした。電波のよい所で、もう一度ためしてください": "No se pudo avisar. Inténtelo de nuevo donde haya buena señal",
"この機能は、サーバーが新しくなってから使えるようになります": "Esta función estará disponible cuando se actualice el servidor",
/* 受け取り */
"{0}さんが現在地を知らせました": "{0} compartió su ubicación",
"地図で見る": "Ver en el mapa",
"{0}さんはここにいます": "{0} está aquí",
"たった今知らせた場所です。": "Ubicación compartida ahora mismo.",
"約{0}分前に知らせた場所です。": "Ubicación compartida hace unos {0} minutos.",
"あなたから約{0}m": "A unos {0} m de usted",
"あなたから約{0}km": "A unos {0} km de usted",
"場所はその時点のもので、動いても更新されません。知らせてから1時間（あと約{0}分）で、自動で消えます。": "La ubicación es de ese momento; no se actualiza al moverse. Desaparece sola 1 hora después de avisar (quedan unos {0} min).",
"Googleマップで道順を見る": "Ver la ruta en Google Maps",
"この印を消す": "Quitar esta marca",
"印を消しました": "Marca quitada",
/* 地図の「?」の1行（<b>長押し</b>で文が分かれるので、切れはしで訳す） */
"右下の現在地ボタンを": "En el botón de ubicación (abajo a la derecha del mapa),",
"すると、今いる場所をなかまに知らせられます（待ち合わせ用。1時間で自動で消えます）。": "y podrá avisar dónde está a un hermano (para encontrarse; desaparece sola en 1 hora).",
/* 変更の一覧 */
"待ち合わせ用：地図の右下の現在地ボタンを長押しすると、今いる場所を、えらんだ1人に知らせられるようにしました。相手の地図にあなたの名前の印が出て、押すとGoogleマップの道順も開けます。場所はその1回だけで、1時間たつと自動で消えます（「取り消す」でも消せます）。": "Para encontrarse: mantenga pulsado el botón de ubicación (abajo a la derecha del mapa) para avisar dónde está a una persona elegida. En su mapa aparece una marca con su nombre y, al tocarla, se puede abrir la ruta en Google Maps. Es solo esa vez y desaparece sola en 1 hora (también con «Cancelar»)."
});
