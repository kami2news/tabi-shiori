/* ---------- 交通の時刻と経路へのつなぎ ----------
   経路や時刻はこのサイトでは調べない。出発・到着・日にち・時刻を入れて、乗換案内や地図のサイトを開くだけ。
   出発・到着が空の移動は、その前後の予定の場所（前の夜の宿・集合場所・次の予定）から補って見せる。 */

function yahooTransitUrl(from, to, d, time){
  var t0 = /^(\d{1,2}):(\d{2})/.exec(time || '') || [null, '8', '00'];
  return 'https://transit.yahoo.co.jp/search/result?from=' + q(from) + '&to=' + q(to) +
    (d ? '&y=' + d.y + '&m=' + String(d.m).padStart(2, '0') + '&d=' + String(d.d).padStart(2, '0') : '') +
    '&hh=' + String(+t0[1]).padStart(2, '0') + '&m1=' + t0[2][0] + '&m2=' + t0[2][1] + '&type=1&ticket=ic&expkind=1&ws=3&s=0';
}
/* 予定の場所の呼び名（移動なら到着地） */
function placeName(it, end){
  if (it.cat === 'move') return end === 'from' ? it.from || '' : it.to || '';
  return String(it.place || it.title || '').replace(/^(朝食|昼食|夕食|ランチ|ディナー)\s*[：:・]?\s*/, '').trim();
}
function moveEnds(t, it){
  var its = sortItems(t.items.filter(function(x){ return x.day === it.day; })), i = its.indexOf(it), from = it.from || '', to = it.to || '', gf = false, gt = false;
  if (!from) {
    for (var a = i - 1; a >= 0 && !from; a--) from = placeName(its[a], 'to');
    if (!from && it.day === 1) from = t.meet.place || '';
    if (!from) { var s0 = stayForNight(t, it.day - 1); if (s0) from = s0.name; }
    gf = !!from;
  }
  if (!to) {
    for (var b = i + 1; b < its.length && !to; b++) to = placeName(its[b], 'from');
    if (!to && it.day === t.days) to = t.disband.place || '';
    if (!to) { var s1 = stayForNight(t, it.day); if (s1) to = s1.name; }
    gt = !!to;
  }
  if (from && to && from === to) return {from:it.from || '', to:it.to || '', guessFrom:false, guessTo:false};
  return {from:from, to:to, guessFrom:gf, guessTo:gt};
}
/* 地名に行き先を足して、同じ名前の別の場所に飛ばないようにする */
function withArea(t, s){ var a = cityOf(t.destination); return a && s && s.indexOf(a) < 0 && !/駅|空港|港|インター|IC$/.test(s) ? s + ' ' + a : s; }
function routeLinks(t, it, e){
  var d = dayDate(t, it.day), dp = d ? ymdParts(d) : null, L = [], m = it.mode || '';
  if (!e.from || !e.to) return L;
  if (m === 'plane') {
    L.push({label:'Google フライト', url:'https://www.google.com/travel/flights?q=' + q('Flights from ' + e.from + ' to ' + e.to + (dp ? ' on ' + dp.iso : '') + ' one way') + '&hl=ja&curr=JPY', note:'便と時刻を並べて比べる'});
    L.push({label:'Google マップ', url:mapRouteUrl(e.from, e.to, 'train'), note:'空港までの行き方を見る'});
    return L;
  }
  if (m === 'car' || m === 'walk' || m === 'bike') {
    L.push({label:'Google マップ', url:mapRouteUrl(withArea(t, e.from), withArea(t, e.to), m), note:{car:'車の道順と時間', walk:'歩く道順と時間', bike:'自転車の道順'}[m]});
    return L;
  }
  if (!isAbroad(t)) L.push({label:'Yahoo!乗換案内', url:yahooTransitUrl(e.from, e.to, dp, it.start), note:(dp ? md(d) + ' ' : '') + (it.start ? tm(it.start) + ' 発' : '8:00 発') + 'の時刻と運賃'});
  L.push({label:'Google マップ', url:mapRouteUrl(withArea(t, e.from), withArea(t, e.to), m || 'train'), note:'電車・バスの経路を地図で'});
  return L;
}
function routeBtn(t, it){
  var e = moveEnds(t, it);
  if (!e.from || !e.to) return '';
  return '<button type="button" class="km1-btn km1-btn--subtle km1-btn--icon map-link" data-act="route" data-id="' + esc(it.id) + '" aria-label="「' + esc(it.title) + '」の時刻と経路を調べる">' + icon('map') + '</button>';
}
function routeDialog(t, it){
  var e = moveEnds(t, it), L = routeLinks(t, it, e), d = dayDate(t, it.day);
  var body;
  if (!L.length) body = '<p>出発と到着が分かりません。予定を開いて「出発」と「到着」を入れると、時刻と経路を調べられます。</p>';
  else {
    body = '<p class="book-cond">' + icon('search') + '入れる条件：' + esc(e.from + ' → ' + e.to) + '（' + esc([d ? md(d) : '', it.start ? tm(it.start) + ' 発' : '', modeLabel(it.mode)].filter(Boolean).join('・')) + '）</p>' +
      (e.guessFrom || e.guessTo ? '<p class="book-cond book-cond--sub">' + icon('status-info') + (e.guessFrom && e.guessTo ? '出発と到着' : e.guessFrom ? '出発' : '到着') + 'は、前後の予定や宿から入れました。違うときは予定を開いて直します。</p>' : '') +
      '<ul class="book-links">' + L.map(function(x){
        return '<li><a class="book-link" href="' + esc(x.url) + '" target="_blank" rel="noopener"><span class="book-link__name">' + esc(x.label) + '</span><span class="book-link__note">条件を入れて開く' + (x.note ? '・' + esc(x.note) : '') + '</span>' + icon('open-external') + '</a></li>';
      }).join('') + '</ul>' +
      '<p class="sec-note">このサイトでは経路や時刻を調べていません。開いた先の結果が、ダイヤ改正や運休を含めていちばん新しい情報です。各社とは提携していません。</p>';
  }
  var keep = (e.guessFrom || e.guessTo) && !store.readOnly;
  openDialog({title:'「' + it.title + '」の時刻と経路', body:body, submitLabel:null, cancelLabel:'閉じる', focusSel:'#item-' + it.id,
    extra:keep ? {label:'この出発・到着を予定に入れる', icon:'check', fn:function(){
      var old = {from:it.from, to:it.to};
      it.from = e.from; it.to = e.to; commit(); focusAfter = '#item-' + it.id; render();
      toast('「' + it.title + '」に出発と到着を入れました。', {kind:'success', action:'元に戻す', onAction:function(){ it.from = old.from; it.to = old.to; commit(); render(); }});
    }} : store.readOnly ? null : {label:'予定を開く', icon:'edit', fn:function(){ itemDialog(t, it); }}});
}
/* 予定と予定のあいだの道順（位置の分かる 2 か所を、地図サイトで開く） */
function hopDirUrl(a, b, by){
  return 'https://www.google.com/maps/dir/?api=1&origin=' + a.lat.toFixed(6) + ',' + a.lng.toFixed(6) + '&destination=' + b.lat.toFixed(6) + ',' + b.lng.toFixed(6) + '&travelmode=' + (by === 'walk' ? 'walking' : 'transit');
}

/* ---------- 宿の入れ方の案内 ----------
   予定の中に「ホテル」「旅館」「チェックイン」などがあり、その夜の宿がまだ入っていないときに、宿として入れるよう勧める。
   宿として入れると、行程表の「宿泊」・しおりの「宿」のページ・予約の一覧に載る。 */
var STAY_WORD = /ホテル|旅館|民宿|ペンション|ゲストハウス|ホステル|宿坊|お宿|の宿|宿泊|チェックイン|コテージ|ロッジ|グランピング|hotel|ryokan|\binn\b|hostel/i;
function stayLikeItem(t, it){
  if (it.cat === 'move' || it.cat === 'food') return false;
  if (t.days < 2 || it.day < 1 || it.day >= t.days) return false;
  var s = it.title + ' ' + (it.place || '');
  if (/チェックアウト|朝食|夕食|宿題|日帰り/.test(s)) return false;
  return it.cat === 'stay' || STAY_WORD.test(s);
}
function unregisteredStays(t){
  var seen = {};
  return sortByDay(t.items).filter(function(it){
    if (!stayLikeItem(t, it) || stayForNight(t, it.day) || seen[it.day]) return false;
    seen[it.day] = 1; return true;
  });
}
function stayNameFrom(it){
  var p = String(it.place || '').trim();
  if (p && STAY_WORD.test(p) && !/[都道府県市区町村]\S*\d/.test(p)) return p;
  var n = String(it.title || '').replace(/[\s　]*[（(][^）)]*\d+\s*泊目[^）)]*[）)]/g, '').replace(/[\s　]*(に)?(チェックイン|泊まる|宿泊|到着|へ)$/, '').replace(/^(チェックイン|宿泊)[\s　：:・]*/, '').trim();
  return n || p || it.title;
}
/* 何泊か：次の夜からも宿が空いていて、別の宿らしい予定がなければ続けて泊まるとみる */
function stayNightsGuess(t, it){
  var n = 1;
  for (var d = it.day + 1; d < t.days; d++) {
    if (stayForNight(t, d)) break;
    var other = t.items.filter(function(x){ return x.day === d && x !== it && stayLikeItem(t, x); });
    if (other.some(function(x){ return stayNameFrom(x) !== stayNameFrom(it); })) break;
    n++;
  }
  return Math.min(7, n);
}
function stayHint(t, it){
  return '<li class="etl-note etl-note--hint"><span class="etl-time"></span><span class="etl-spine" aria-hidden="true"></span><span class="etl-note__text">' + icon('building') +
    '<span>「' + esc(stayNameFrom(it)) + '」を宿として入れると、行程表の「宿泊」やしおりの「宿」のページに載ります。</span>' +
    '<button type="button" class="km1-btn km1-btn--sm" data-act="item-to-stay" data-id="' + esc(it.id) + '">宿として入れる<span class="sr">（' + esc(it.title) + '）</span></button></span></li>';
}
function itemToStay(t, it){
  var name = stayNameFrom(it), addr = it.place && it.place !== name ? it.place : '';
  stayDialog(t, null, {name:name, day:it.day, nights:stayNightsGuess(t, it), checkin:it.start || '', address:addr, book:it.book || 'done', bookSite:it.bookSite || '', bookNo:it.bookNo || '', memo:it.memo || '',
    focus:'#item-' + it.id,
    intro:'<p class="sec-note">' + icon('status-info') + '日程の「' + esc(it.title) + '」から入れました。泊まる数とチェックインを確かめて「追加」を押します。日程の予定はそのまま残ります。</p>'},
    function(r){
      t.items.forEach(function(x){ if ((x === it || (stayLikeItem(t, x) && stayNameFrom(x) === name)) && x.day >= r.day && x.day < r.day + r.nights) x.cat = 'stay'; });
      toast('「' + name + '」を宿に入れました。行程表の「宿泊」に出ます。', {kind:'success'}); });
}
