/* ---------- 描画 ---------- */
var root = document.getElementById('app');
function render(){
  var t = trip();
  document.title = t ? (t.title || '名前のない旅') + ' | 旅のしおり' : '旅のしおり';
  root.innerHTML =
    '<div class="app" data-view="' + ui.view + '">' +
      '<header class="bar" id="bar"></header>' +
      '<div id="banner"></div>' +
      '<div class="layout">' +
        '<aside class="side" aria-label="旅の一覧">' + renderSide() + '</aside>' +
        '<main class="main" id="main">' + renderMain() + '</main>' +
      '</div>' +
    '</div>';
  renderBar(); renderBanner();
  if (ui.view === 'booklet') layoutBooklet();
  if (ui.scrollToday) {
    var tt = trip(), sd = tt && todayDay(tt), sec = sd && document.getElementById('sec-day-' + sd);
    ui.scrollToday = false;
    if (sec) { sec.scrollIntoView({block:'start'}); if (!focusAfter) focusAfter = '#add-day-' + sd; }
  }
  if (focusAfter) {
    var el = $(focusAfter); focusAfter = null;
    if (el) el.focus();
  }
}

function renderBar(){
  var bar = $('#bar'); if (!bar) return;
  var status, btn = '';
  if (store.saving) status = icon('sync') + '<span>保存しています</span>';
  else if (store.api && !store.readOnly) {
    status = dirty ? icon('status-warning') + '<span>保存していない変更があります</span>' : icon('check') + '<span>保存済み</span>';
    btn = '<button type="button" class="bar__btn' + (dirty ? ' bar__btn--attn' : '') + '" data-act="save"' + (dirty ? '' : ' disabled aria-disabled="true"') + '>' + icon('save') + '保存</button>';
  } else if (!lsOk) status = icon('status-warning') + '<span>このブラウザでは保存できません。「書き出す」で控えを取ってください</span>';
  else status = icon('check') + '<span>' + (store.readOnly ? '閲覧のみ。変更はこのブラウザにだけ残ります' : '変更はこのブラウザに自動で残ります') + '</span>';
  bar.classList.toggle('bar--has-btn', !!btn);
  bar.innerHTML = '<a class="bar__brand" href="#">' + icon('book') + '旅のしおり</a>' +
    '<span class="bar__status" role="status">' + status + '</span>' + btn +
    '<a class="bar__btn bar__btn--icon" href="#search" aria-label="すべての旅から探す"' + (ui.view === 'search' ? ' aria-current="page"' : '') + '>' + icon('search') + '</a>';
}

function renderBanner(){
  var el = $('#banner'); if (!el) return;
  if (!staleDraft) { el.innerHTML = ''; return; }
  var when = new Date(staleDraft.savedAt || Date.now());
  el.innerHTML = '<div class="km1-alert km1-alert--warning banner" role="alert"><span class="km1-alert__icon">' + icon('status-warning') + '</span><div class="km1-alert__body">' +
    '<p class="km1-alert__title">保存していない変更がこのブラウザに残っています（' + md(when) + ' ' + when.getHours() + ':' + String(when.getMinutes()).padStart(2,'0') + '）</p>' +
    '<div class="km1-alert__text">しおりがあとから別の画面で保存されたため、いまの内容とは別に残しています。' +
    '<button type="button" class="km1-btn km1-btn--sm" data-act="draft-load">残っている変更を開く</button>' +
    '<button type="button" class="km1-btn km1-btn--sm km1-btn--subtle" data-act="draft-drop">残っている変更を削除</button></div></div></div>';
}

/* 一覧 */
function sortedTrips(){
  var t0 = today();
  return data.trips.slice().sort(function(a, b){
    var sa = pd(a.start), sb = pd(b.start);
    var pa = sa && diffDays(t0, addDays(sa, a.days - 1)) < 0, pb = sb && diffDays(t0, addDays(sb, b.days - 1)) < 0;
    if (pa !== pb) return pa ? 1 : -1;
    var c = (a.start || '').localeCompare(b.start || '');
    return pa ? -c : c;
  });
}
function renderSide(){
  var list = sortedTrips();
  var h = '<div class="sec-head"><h1 class="sec-title">旅の一覧</h1><span class="sec-count">' + list.length + '</span>' +
    '<span class="sec-head__end"><button type="button" class="km1-btn' + (ui.view === 'list' ? ' km1-btn--primary' : '') + '" data-act="new-trip" id="new-trip">' + icon('add') + '旅を追加</button></span></div>';
  if (list.length) h += '<form class="search-box search-box--side" role="search" data-form="side-search"><label class="sr" for="side-q">すべての旅から探す</label>' + icon('search') + '<input type="search" class="km1-input" id="side-q" name="q" value="' + esc(ui.q || '') + '" placeholder="予定・場所・持ち物を探す" autocomplete="off" enterkeyhint="search"></form>';
  var ongoing = list.filter(function(x){ return todayDay(x); })[0];
  if (ongoing) {
    var od = todayDay(ongoing);
    h += '<a class="today-card" href="#trip-' + esc(ongoing.id) + '-schedule" data-act="go-today" data-id="' + esc(ongoing.id) + '">' +
      '<span class="today-card__label">旅行中 · ' + od + '日目</span><span class="today-card__title">' + esc(ongoing.title || '名前のない旅') + '</span>' +
      '<span class="today-card__go">今日の日程を開く' + icon('chevron-right') + '</span></a>';
  }
  if (!list.length) {
    h += '<div class="km1-empty"><span class="km1-empty__icon">' + icon('map', {size:24}) + '</span><p class="km1-empty__title">旅はまだありません</p>' +
      '<p class="km1-empty__body">「旅を追加」で名前と日にちを決めると、日ごとの予定・持ち物・予算をまとめて、しおりとして印刷できます。</p>' +
      '<div class="km1-empty__actions"><button type="button" class="km1-btn" data-act="sample">見本の旅（金沢 2泊3日）を入れる</button></div></div>';
  } else {
    h += '<ul class="km1-list km1-list--dividers">' + list.map(function(t){
      var s = pd(t.start), cd = countdown(t);
      var sel = t.id === ui.tripId;
      return '<li class="km1-li trip-li' + (sel ? ' km1-li--selected' : '') + '"><a class="km1-li__primary" href="#trip-' + esc(t.id) + '"' + (sel ? ' aria-current="page"' : '') + ' id="trip-link-' + esc(t.id) + '">' +
        '<span class="km1-li__time">' + (s ? (s.getMonth()+1) + '/' + s.getDate() + '<small>' + s.getFullYear() + '</small>' : '—') + '</span>' +
        '<span class="km1-li__text"><span class="km1-li__title">' + esc(t.title || '名前のない旅') + '</span>' +
        '<span class="km1-li__desc">' + esc([t.destination, nightsLabel(t.days)].filter(Boolean).join(' · ')) + '</span>' +
        (cd ? '<span class="km1-li__desc trip-li__cd">' + esc(cd.text) + '</span>' : '') + '</span></a></li>';
    }).join('') + '</ul>';
  }
  h += '<div class="tools"><button type="button" class="km1-btn km1-btn--sm" data-act="export">' + icon('download') + 'データを書き出す</button>' +
    '<button type="button" class="km1-btn km1-btn--sm" data-act="import">' + icon('upload') + 'データを読み込む</button></div>' +
    '<p class="hint-block">書き出したデータは、別の端末で「データを読み込む」に貼り付けると同じ旅を開けます。</p>' +
    (store.offline ? '<p class="hint-block">' + icon('check') + 'この端末では、一度開いたあとは電波がなくても開けます。ホーム画面に追加すると、アプリのように使えます。</p>' : '');
  return h;
}

function renderMain(){
  var t = trip();
  if (ui.view === 'booklet' && t) return renderBooklet(t);
  if (ui.view === 'search') return renderSearch();
  if (ui.view === 'shared') return renderShared();
  if (!t && !data.trips.length) {
    var rows = [['calendar','日ごとの予定','時刻・種類・場所・費用を入れると、日ごとに時刻の順で並びます。'],['task-list','持ち物','チェックを付けながら準備を進められます。'],['wallet','予算','予定の費用から、合計と 1 人あたりを出します。'],['map','行きたい所','時間があれば寄りたい所や雨の日の候補を残し、あとから日程に入れられます。'],['print','しおり','表紙・もくじ・日程・宿・持ち物・きまり・旅の記録までを冊子にして、A5・A4、または A4 に 2 面の中綴じ冊子で印刷できます。']];
    return '<div class="main__inner"><div class="sec-head"><h2 class="sec-title">このサイトでできること</h2></div><ul class="km1-list km1-list--dividers">' + rows.map(function(r){
      return '<li class="km1-li"><div class="km1-li__primary km1-li__primary--static"><span class="km1-li__lead">' + icon(r[0], {size:24}) + '</span><span class="km1-li__text"><span class="km1-li__title">' + r[1] + '</span><span class="km1-li__desc">' + r[2] + '</span></span></div></li>';
    }).join('') + '</ul></div>';
  }
  if (!t) {
    return '<div class="main__inner"><div class="km1-empty"><span class="km1-empty__icon">' + icon('book', {size:24}) + '</span>' +
      '<p class="km1-empty__title">旅を選んでください</p><p class="km1-empty__body">左の一覧から旅を選ぶと、日程・持ち物・予算・メモを編集できます。新しい旅は「旅を追加」から作ります。</p></div></div>';
  }
  var cd = countdown(t);
  var h = '<div class="main__inner">' +
    '<a class="km1-btn km1-btn--subtle back" href="#">' + icon('chevron-left') + '旅の一覧</a>' +
    '<div class="trip-head"><p class="trip-head__dates">' + esc(tripRange(t, true)) + NB + NB + esc(nightsLabel(t.days)) +
      '</p>' + (cd ? '<p class="trip-head__count">' + esc(cd.text) + '</p>' : '') +
    '<div class="trip-head__row"><div><h1 class="trip-head__title">' + esc(t.title || '名前のない旅') + '</h1>' +
      '<p class="trip-head__sub">' + esc([t.destination, t.members.length ? t.members.length + NB + '人（' + memberNames(t).join('、') + '）' : ''].filter(Boolean).join(' · ') || '行き先と参加する人は「基本情報」で入れられます') + '</p></div>' +
      '<div class="trip-head__actions"><button type="button" class="km1-btn" data-act="share-open" id="share-open">' + icon('share') + '共有リンク</button><a class="km1-btn km1-btn--primary" href="#shiori-' + esc(t.id) + '">' + icon('book') + 'しおりを表示</a></div></div></div>' +
    '<div class="km1-tablist" role="tablist" aria-label="旅の中身">' + TABS.map(function(x){
      var on = x.id === ui.tab;
      return '<button type="button" role="tab" class="km1-tab" id="tab-' + x.id + '" aria-selected="' + on + '" aria-controls="panel" tabindex="' + (on ? 0 : -1) + '" data-tab="' + x.id + '">' + x.label + '</button>';
    }).join('') + '</div>' +
    '<div role="tabpanel" id="panel" aria-labelledby="tab-' + ui.tab + '">';
  if (ui.tab === 'schedule') h += panelSchedule(t);
  else if (ui.tab === 'wish') h += panelWish(t);
  else if (ui.tab === 'recommend') h += panelRecommend(t);
  else if (ui.tab === 'packing') h += panelPacking(t);
  else if (ui.tab === 'stay') h += panelStay(t);
  else if (ui.tab === 'budget') h += panelBudget(t);
  else if (ui.tab === 'notes') h += panelNotes(t);
  else h += panelInfo(t);
  return h + '</div></div>';
}

