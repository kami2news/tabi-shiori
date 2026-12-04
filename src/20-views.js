/* ---------- 描画 ---------- */
var root = document.getElementById('app');
function render(){
  var t = trip();
  document.title = t ? (t.title || '名前のない旅') + ' | 旅のしおり' : '旅のしおり';
  root.innerHTML =
    '<div class="app" data-view="' + ui.view + '"' + (data.trips.length ? '' : ' data-empty="1"') + '>' +
      '<header class="bar" id="bar"></header>' +
      '<div id="banner"></div>' +
      '<div class="layout">' +
        '<aside class="side" aria-label="旅の一覧">' + renderSide() + '</aside>' +
        '<main class="main" id="main">' + renderMain() + '</main>' +
      '</div>' +
    '</div>';
  renderBar(); renderBanner(); fitTabs(); setTimeout(kickCand, 0);
  if (ui.view === 'booklet') layoutBooklet();
  else if (ui.view === 'photobook') pbPageStyle();
  else { var ps = document.getElementById('page-style'); if (ps) ps.remove(); }
  hydratePhotos(root);
  var hi = $('.hero__img', root); if (hi) hi.addEventListener('error', function(){ var h = hi.closest('.hero'); hi.remove(); if (h) { h.classList.remove('hero--photo'); var c = $('.hero__credit', h); if (c) c.remove(); } });
  if (ui.view === 'trip' && ui.tab === 'schedule' && ui.schedView === 'map') mountMap();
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
    '<span class="bar__status" role="status">' + status + '</span>' +
    (store.readOnly ? '' : '<button type="button" class="bar__btn bar__btn--icon" data-act="undo" aria-label="元に戻す（Ctrl+Z）" title="元に戻す（Ctrl+Z）"' + (hist.undo.length ? '' : ' disabled aria-disabled="true"') + '>' + icon('undo') + '</button>' +
      '<button type="button" class="bar__btn bar__btn--icon" data-act="redo" aria-label="やり直す（Ctrl+Shift+Z）" title="やり直す（Ctrl+Shift+Z）"' + (hist.redo.length ? '' : ' disabled aria-disabled="true"') + '>' + icon('redo') + '</button>') + btn +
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
  h += '<div class="side-links"><a class="km1-btn km1-btn--sm km1-btn--subtle side-find" href="#find"' + (ui.view === 'find' ? ' aria-current="page"' : '') + '>' + icon('location') + '行き先から探す</a>' +
    '<a class="km1-btn km1-btn--sm km1-btn--subtle side-find" href="#visited"' + (ui.view === 'visited' ? ' aria-current="page"' : '') + '>' + icon('map') + '行った場所の地図</a></div>';
  var ongoing = list.filter(function(x){ return todayDay(x); })[0];
  if (ongoing) {
    var od = todayDay(ongoing);
    h += '<a class="today-card" href="#today-' + esc(ongoing.id) + '">' +
      '<span class="today-card__label">旅行中 · ' + od + NB + '日目</span><span class="today-card__title">' + esc(ongoing.title || '名前のない旅') + '</span>' +
      '<span class="today-card__go">今日のモードを開く' + icon('chevron-right') + '</span></a>';
  }
  if (!list.length) {
    h += '<div class="km1-empty"><span class="km1-empty__icon">' + icon('map', {size:24}) + '</span><p class="km1-empty__title">旅はまだありません</p>' +
      '<p class="km1-empty__body">「旅を追加」で名前と日にちを決めると、ここに並びます。</p></div>';
  } else {
    h += '<ul class="km1-list km1-list--dividers">' + list.map(function(t){
      var s = pd(t.start), cd = countdown(t);
      var sel = t.id === ui.tripId;
      return '<li class="km1-li trip-li' + (sel ? ' km1-li--selected' : '') + '"><a class="km1-li__primary" href="#trip-' + esc(t.id) + '"' + (sel ? ' aria-current="page"' : '') + ' id="trip-link-' + esc(t.id) + '">' +
        '<span class="km1-li__time">' + (s ? (s.getMonth()+1) + '/' + s.getDate() + '<small>' + s.getFullYear() + '</small>' : '—') + '</span>' +
        tripThumb(t) + '<span class="km1-li__text"><span class="km1-li__title">' + esc(t.title || '名前のない旅') + '</span>' +
        '<span class="km1-li__desc">' + esc([t.destination, nightsLabel(t.days)].filter(Boolean).join(' · ')) + '</span>' +
        (cd ? '<span class="km1-li__desc trip-li__cd">' + esc(cd.text) + '</span>' : '') + '</span></a></li>';
    }).join('') + '</ul>';
  }
  h += '<div class="tools"><button type="button" class="km1-btn km1-btn--sm" data-act="export">' + icon('download') + 'データを書き出す</button>' +
    '<button type="button" class="km1-btn km1-btn--sm" data-act="import">' + icon('upload') + 'データを読み込む</button></div>' +
    '<p class="hint-block">書き出したデータは、別の端末で「データを読み込む」に貼り付けると同じ旅を開けます。</p>' +
    (store.offline ? '<p class="hint-block">' + icon('check') + 'この端末では、一度開いたあとは電波がなくても開けます。ホーム画面に追加すると、アプリのように使えます。</p>' : '') +
    '<p class="hint-block"><a class="km1-link" href="#about">このサイトについて</a>（旅行業者ではないこと、予約の相手、外部に送られる情報）</p>';
  return h;
}

function renderMain(){
  var t = trip();
  if (ui.view === 'booklet' && t) return renderBooklet(t);
  if (ui.view === 'search') return renderSearch();
  if (ui.view === 'about') return renderAbout();
  if (ui.view === 'find') return renderFind();
  if (ui.view === 'vote') return renderVote();
  if (ui.view === 'today') return renderToday();
  if (ui.view === 'visited') return renderVisited();
  if (ui.view === 'photobook') return renderPhotobook();
  if (ui.view === 'sos') return renderSos();
  if (ui.view === 'shared') return renderShared();
  if (!t && !data.trips.length) return renderWelcome();
  if (!t) {
    return '<div class="main__inner"><div class="km1-empty"><span class="km1-empty__icon">' + icon('book', {size:24}) + '</span>' +
      '<p class="km1-empty__title">旅を選んでください</p><p class="km1-empty__body">左の一覧から旅を選ぶと、日程・持ち物・予算・メモを編集できます。新しい旅は「旅を追加」から作ります。</p></div></div>';
  }
  loadDestImg(t);
  var h = '<div class="main__inner">' +
    '<a class="km1-btn km1-btn--subtle back" href="#">' + icon('chevron-left') + '旅の一覧</a>' +
    tripHero(t) +
    '<div class="km1-tablist" role="tablist" aria-label="旅の中身">' + TABS.map(function(x){
      var on = x.id === ui.tab;
      return '<button type="button" role="tab" class="km1-tab" id="tab-' + x.id + '" aria-selected="' + on + '" aria-controls="panel" tabindex="' + (on ? 0 : -1) + '" data-tab="' + x.id + '">' + (TAB_ICON[x.id] ? icon(TAB_ICON[x.id]) : '') + '<span>' + x.label + '</span></button>';
    }).join('') + '</div>' +
    '<div role="tabpanel" id="panel" aria-labelledby="tab-' + ui.tab + '">';
  if (ui.tab === 'schedule') h += panelSchedule(t);
  else if (ui.tab === 'wish') h += panelWish(t);
  else if (ui.tab === 'recommend') h += panelRecommend(t);
  else if (ui.tab === 'packing') h += prepSection(t) + panelPacking(t);
  else if (ui.tab === 'stay') h += panelStay(t);
  else if (ui.tab === 'budget') h += panelBudget(t);
  else if (ui.tab === 'notes') h += panelNotes(t);
  else if (ui.tab === 'record') h += panelRecord(t);
  else h += panelInfo(t) + pollSection(t);
  return h + '</div></div>';
}


/* 旅がひとつもないときの最初の画面 */
function renderWelcome(){
  var steps = [
    ['edit', '予定を書く', '「<span class="num">13:00</span> 兼六園を散歩 <span class="num">500</span>&nbsp;円」のように 1 行で書くと、時刻・種類・費用を読み取って並べます。'],
    ['status-warning', 'ゆとりと抜けを確かめる', '詰め込みすぎの日、昼食や夕食の抜け、乗り換えの短さ、宿の入れ忘れを知らせます。'],
    ['book', 'しおりにする', '表紙・もくじ・行程表・持ち物・きまりまでを冊子に。A5・A4、または A4 に 2 面の中綴じで印刷でき、リンクで配れます。']
  ];
  var more = [['task-list','持ち物とお土産','人ごとの係や「必ず持つ物」を付けて、チェックしながら準備します。'],['wallet','予算と精算','予定の費用から 1 人あたりを出し、立て替えた分を誰が誰に払えばよいかまで計算します。'],['map','行きたい所','雨の日の候補や時間があれば寄りたい所を残し、あとから日程に入れます。'],['offline','電波がなくても','一度開けば、山の中や機内でも日程を見られます。']];
  var mini = '<div class="welcome__art" aria-hidden="true"><div class="mini-book">' +
    '<div class="mini-page mini-page--cover"><span class="mini-band"></span><span class="mini-kicker">旅のしおり</span><span class="mini-title">金沢 2\u00a0泊\u00a03\u00a0日</span><span class="mini-sub">12/25（金）〜12/27（日）</span><span class="mini-route"><i></i><i></i><i></i></span></div>' +
    '<div class="mini-page"><span class="mini-h">1日目</span>' +
    [['7:30','meet'],['8:00','move'],['11:00','food'],['13:00','sight'],['15:30','sight'],['18:00','stay']].map(function(r){ return '<span class="mini-row"><b class="num">' + r[0] + '</b><span class="mini-dot mini-dot--' + r[1] + '"></span><span class="mini-line"></span></span>'; }).join('') +
    '</div></div></div>';
  return '<div class="main__inner main__inner--wide"><section class="welcome" aria-labelledby="welcome-title"><div class="welcome__text">' +
    '<p class="welcome__kicker">旅行の計画づくりと、しおりづくり</p>' +
    '<h1 class="welcome__title" id="welcome-title">旅の計画から、<br>手に持てるしおりまで。</h1>' +
    '<p class="welcome__lead">予定を書いていくだけで、行程表・持ち物・予算・宿の連絡先をまとめた冊子になります。登録はいりません。無料で、広告もありません。データはこの端末の中だけに置きます。</p>' +
    '<div class="welcome__actions"><button type="button" class="km1-btn km1-btn--primary km1-btn--lg" data-act="new-trip" id="hero-new">' + icon('add') + '旅をつくる</button>' +
    '<a class="km1-btn km1-btn--lg" href="#find" id="hero-find">' + icon('search') + '行き先から探す</a>' +
    '<button type="button" class="km1-btn km1-btn--lg km1-btn--subtle" data-act="sample" id="hero-sample">見本の旅（金沢 2\u00a0泊\u00a03\u00a0日）を開く</button></div>' +
    '<p class="welcome__fine">旅行業者ではありません。予約は各社のサイトで直接行います。<a class="km1-link" href="#about">このサイトについて</a></p></div>' + mini + '</section>' +
    '<section class="sec" aria-labelledby="steps-title"><div class="sec-head"><h2 class="sec-title" id="steps-title">3 つの段階で仕上がります</h2></div><ol class="steps">' +
    steps.map(function(r, i){ return '<li class="step"><span class="step__no num">' + (i + 1) + '</span><span class="step__title">' + r[1] + '</span><span class="step__desc">' + r[2] + '</span></li>'; }).join('') + '</ol></section>' +
    '<section class="sec" aria-labelledby="more-title"><div class="sec-head"><h2 class="sec-title" id="more-title">ほかにできること</h2></div><ul class="km1-list km1-list--dividers more-list">' + more.map(function(r){
      return '<li class="km1-li"><div class="km1-li__primary km1-li__primary--static"><span class="km1-li__lead">' + icon(r[0], {size:24}) + '</span><span class="km1-li__text"><span class="km1-li__title">' + r[1] + '</span><span class="km1-li__desc">' + r[2] + '</span></span></div></li>';
    }).join('') + '</ul></section></div>';
}

/* 狭い画面でタブが画面の外に隠れるとき：選んだタブを見える位置に寄せる（続きがある側には影が出る） */
function fitTabs(){
  var tl = $('.km1-tablist'); if (!tl) return;
  var on = $('[role=tab][aria-selected=true]', tl);
  if (on && tl.scrollWidth > tl.clientWidth) tl.scrollLeft = Math.max(0, on.offsetLeft - (tl.clientWidth - on.offsetWidth) / 2);
}
window.addEventListener('resize', function(){ fitTabs(); });
