/* ---------- 予約：各社の予約サイトへ、行き先・日にち・人数を入れて飛ぶ ----------
   どのサイトとも契約や API 連携はしていない。公開されている検索ページの URL に条件を入れて開くだけ。
   楽天トラベルとじゃらんは Shift_JIS のページなので、accept-charset 付きのフォームを送って開く。 */

var BOOK_STATUS = [['', '予約は要らない'], ['need', '予約が要る（まだ）'], ['done', '予約した']];
function bookLabel(s){ return s === 'done' ? '予約済み' : s === 'need' ? '要予約' : ''; }
function bookBadge(r){
  if (r.book === 'done') return '<span class="verify verify--ok">' + icon('ticket') + '予約済み</span>';
  if (r.book === 'need') return '<span class="verify verify--no">' + icon('ticket') + '要予約</span>';
  return '';
}

function ymdParts(d){ return {y:String(d.getFullYear()), m:String(d.getMonth() + 1), d:String(d.getDate()), iso:iso(d), compact:iso(d).replace(/-/g, '')}; }
/* 行き先の「石川県金沢市」から「金沢市」を取り出す（地域の欄に県名まで入るとうまく探せないサイト向け） */
var PREF_HEAD = /^(北海道|東京都|京都府|大阪府|.{2,3}?県)(.+)$/;
function cityOf(dest){ var m = PREF_HEAD.exec(String(dest || '').trim()); return m ? m[2] : String(dest || '').trim(); }
function prefOf(dest){ var m = /^(北海道|東京都|京都府|大阪府|.{2,3}?県)/.exec(String(dest || '').trim()); return m ? m[1] : ''; }

/* 予約の種類を決める */
function bookKind(r, isStay){
  if (isStay || r.cat === 'stay') return 'stay';
  if (r.cat === 'move') {
    if (r.mode === 'shinkansen' || r.mode === 'train') return 'rail';
    if (r.mode === 'plane') return 'plane';
    if (r.mode === 'bus') return 'bus';
    if (r.mode === 'car') return 'car';
    if (r.mode === 'ship') return 'ship';
    return 'transit';
  }
  if (r.cat === 'food') return 'food';
  return 'activity';
}
var BOOK_KIND_LABEL = {stay:'宿', rail:'新幹線・特急', plane:'飛行機', bus:'高速バス', car:'レンタカー', ship:'船', transit:'乗り物', food:'お店', activity:'入場券・体験'};

/* 検索の条件をまとめる */
function bookCtx(t, r, isStay){
  var day = r.day || 1, d0 = dayDate(t, day);
  var c = {kind:bookKind(r, isStay), people:memberCount(t), area:t.destination || '', date:d0, time:r.start || '', nights:1, abroad:isAbroad(t)};
  if (c.kind === 'stay') {
    c.nights = isStay ? (r.nights || 1) : 1;
    c.date = d0; c.out = d0 ? addDays(d0, c.nights) : null;
    c.keyword = '';
    if (isStay && r.checkin) c.time = r.checkin;
  }
  if (r.cat === 'move') { c.from = r.from || ''; c.to = r.to || ''; }
  if (c.kind === 'food' || c.kind === 'activity') {
    c.keyword = String(r.place && r.place !== r.title ? r.place : r.title || '').replace(/^(朝食|昼食|夕食|朝ごはん|昼ごはん|夜ごはん|ランチ|ディナー)\s*[：:・]?\s*/, '').trim();
  }
  return c;
}
/* 旅全体の宿探し */
function tripStayCtx(t){
  var d0 = pd(t.start);
  return {kind:'stay', people:memberCount(t), area:t.destination || '', date:d0, out:d0 ? addDays(d0, Math.max(1, t.days - 1)) : null, nights:Math.max(1, t.days - 1), keyword:'', abroad:isAbroad(t)};
}

function q(s){ return encodeURIComponent(s); }
/* 予約サイトの一覧。prefill: 条件を入れて開くか（false はサイトの入口を開くだけ） */
function bookLinks(c){
  var L = [], d = c.date ? ymdParts(c.date) : null, o = c.out ? ymdParts(c.out) : null;
  var place = c.keyword || c.area;
  if (c.abroad) return bookLinksAbroad(c, d, o, place);
  if (c.kind === 'stay') {
    if (!place) return L;
    var jp = c.keyword || cityOf(c.area);
    var rk = [['f_query', jp]];
    if (d && o) rk = rk.concat([['f_nen1', d.y], ['f_tuki1', d.m], ['f_hi1', d.d], ['f_nen2', o.y], ['f_tuki2', o.m], ['f_hi2', o.d]]);
    rk = rk.concat([['f_otona_su', String(c.people)], ['f_heya_su', '1']]);
    L.push({id:'rakuten', label:'楽天トラベル', sjis:{action:'https://kw.travel.rakuten.co.jp/keyword/Search.do', params:rk}, prefill:true});
    var jl = [['keyword', jp]];
    if (d) jl = jl.concat([['stayYear', d.y], ['stayMonth', d.m], ['stayDay', d.d]]);
    jl = jl.concat([['stayCount', String(c.nights)], ['roomCount', '1'], ['adultNum', String(c.people)]]);
    L.push({id:'jalan', label:'じゃらん', sjis:{action:'https://www.jalan.net/uw/uwp2011/uww2011init.do', params:jl}, prefill:true});
    L.push({id:'booking', label:'Booking.com', url:'https://www.booking.com/searchresults.ja.html?ss=' + q(place) + (d && o ? '&checkin=' + d.iso + '&checkout=' + o.iso : '') + '&group_adults=' + c.people + '&no_rooms=1', prefill:true});
    L.push({id:'expedia', label:'エクスペディア', url:'https://www.expedia.co.jp/Hotel-Search?destination=' + q(c.keyword ? c.keyword + (c.area ? ' ' + c.area : '') : c.area) + (d && o ? '&startDate=' + d.iso + '&endDate=' + o.iso : '') + '&adults=' + c.people, prefill:true});
    return L;
  }
  if (c.kind === 'rail' || c.kind === 'bus' || c.kind === 'ship' || c.kind === 'transit') {
    if (c.from && c.to) {
      L.push({id:'yahoo', label:'Yahoo!乗換案内', url:yahooTransitUrl(c.from, c.to, d, c.time), prefill:true,
        note:c.kind === 'rail' ? 'JR 東日本の新幹線・特急なら、結果から「えきねっと」でそのまま買えます' : '時刻と運賃を確かめられます'});
    }
    if (c.kind === 'rail') {
      L.push({id:'ekinet', label:'えきねっと（JR 東日本）', url:'https://www.eki-net.com/', note:'東北・北海道・上越・北陸新幹線など'});
      L.push({id:'smartex', label:'スマートEX', url:'https://smart-ex.jp/', note:'東海道・山陽・九州新幹線'});
      L.push({id:'e5489', label:'e5489（JR 西日本）', url:'https://www.jr-odekake.net/goyoyaku/', note:'西日本・四国・九州の JR'});
    }
    if (c.kind === 'bus') L.push({id:'bushikaku', label:'バス比較なび', url:'https://www.bushikaku.net/', note:'高速バス・夜行バスを各社まとめて比べる'});
    return L;
  }
  if (c.kind === 'plane') {
    if (c.from || c.to) L.push({id:'gflights', label:'Google フライト', url:'https://www.google.com/travel/flights?q=' + q('Flights' + (c.from ? ' from ' + c.from : '') + (c.to ? ' to ' + c.to : '') + (d ? ' on ' + d.iso : '') + ' one way ' + c.people + ' adults') + '&hl=ja&curr=JPY', prefill:true, note:'各社の便と運賃を並べて比べる'});
    L.push({id:'jal', label:'JAL 国内線', url:'https://www.jal.co.jp/ja-jp/book-dom.html'});
    L.push({id:'ana', label:'ANA 国内線', url:'https://www.ana.co.jp/ja/jp/domestic/'});
    return L;
  }
  if (c.kind === 'car') {
    L.push({id:'rakucar', label:'楽天トラベル レンタカー', url:'https://travel.rakuten.co.jp/cars/'});
    L.push({id:'jalancar', label:'じゃらんレンタカー', url:'https://www.jalan.net/rentacar/'});
    return L;
  }
  if (c.kind === 'food') {
    var tb = 'https://tabelog.com/rst/rstsearch/?sa=' + q(cityOf(c.area)) + '&sk=' + q(c.keyword || '');
    if (d) { tb += '&svd=' + d.compact + '&svps=' + c.people + '&vac_net=1'; if (/^\d{1,2}:\d{2}/.test(c.time)) tb += '&svt=' + c.time.replace(':', '').padStart(4, '0'); }
    L.push({id:'tabelog', label:'食べログ', url:tb, prefill:true, note:d ? '日にち・時刻・人数で空いているお店を探す' : ''});
    L.push({id:'gmaps', label:'Google マップ', url:mapSearchUrl((c.keyword || '') + ' ' + c.area), prefill:true, note:'お店の電話・予約ページを見る'});
    return L;
  }
  L.push({id:'web', label:'公式サイトを探す', url:'https://www.google.com/search?q=' + q((c.keyword || '') + ' ' + cityOf(c.area) + ' 予約 公式'), prefill:true, note:'入場券や体験の予約は、まず公式サイトで'});
  L.push({id:'asoview', label:'アソビュー', url:'https://www.asoview.com/', note:'体験・レジャーの予約サイト'});
  return L;
}

/* 海外の旅：日本の国内向けの予約サイト（楽天トラベル・じゃらん・えきねっとなど）は出さない */
function bookLinksAbroad(c, d, o, place){
  var L = [];
  if (c.kind === 'stay') {
    if (!place) return L;
    L.push({id:'booking', label:'Booking.com', url:'https://www.booking.com/searchresults.ja.html?ss=' + q(place) + (d && o ? '&checkin=' + d.iso + '&checkout=' + o.iso : '') + '&group_adults=' + c.people + '&no_rooms=1', prefill:true});
    L.push({id:'expedia', label:'エクスペディア', url:'https://www.expedia.co.jp/Hotel-Search?destination=' + q(place) + (d && o ? '&startDate=' + d.iso + '&endDate=' + o.iso : '') + '&adults=' + c.people, prefill:true});
    L.push({id:'agoda', label:'アゴダ', url:'https://www.agoda.com/ja-jp/search?textToSearch=' + q(place) + (d && o ? '&checkIn=' + d.iso + '&checkOut=' + o.iso : '') + '&adults=' + c.people + '&rooms=1', prefill:true});
    return L;
  }
  if (c.kind === 'plane') {
    L.push({id:'gflights', label:'Google フライト', url:'https://www.google.com/travel/flights?q=' + q('Flights' + (c.from ? ' from ' + c.from : '') + (c.to ? ' to ' + c.to : '') + (d ? ' on ' + d.iso : '')) + '&hl=ja&curr=JPY', prefill:true, note:'航空会社と時刻を比べて、各社のサイトで予約します'});
    L.push({id:'skyscanner', label:'スカイスキャナー', url:'https://www.skyscanner.jp/', note:'航空券をまとめて比べる'});
    return L;
  }
  if (c.kind === 'food') { L.push({id:'gmaps', label:'Google マップ', url:mapSearchUrl((c.keyword || '') + ' ' + c.area), prefill:true, note:'お店の電話・予約ページを見る'}); return L; }
  if ((c.kind === 'rail' || c.kind === 'bus' || c.kind === 'ship' || c.kind === 'transit') && c.from && c.to) {
    L.push({id:'gmaps', label:'Google マップ', url:mapRouteUrl(c.from, c.to, 'train'), prefill:true, note:'電車・バスの経路と時刻の目安。きっぷは運行する会社の公式サイトで'});
    return L;
  }
  L.push({id:'web', label:'公式サイトを探す', url:'https://www.google.com/search?q=' + q((c.keyword || '') + ' ' + c.area + ' 公式'), prefill:true, note:'入場券や体験の予約は、まず公式サイトを探します'});
  return L;
}
function bookLinksHtml(c, idp){
  var L = bookLinks(c);
  if (!L.length) return '<p class="sec-note">' + (c.kind === 'stay' ? '「基本情報」で行き先を入れると、宿の予約サイトを開けます。' : '出発と到着を入れると、時刻と運賃を調べられます。') + '</p>';
  BOOK_CACHE[idp] = L;
  var cond = [c.date ? md(c.date) + (c.kind === 'stay' ? 'から ' + c.nights + NB + '泊' : '') : '', c.time && c.kind !== 'stay' ? tm(c.time) : '', c.people + NB + '人'].filter(Boolean).join('・');
  return '<p class="book-cond">' + icon('search') + '入れる条件：' + esc([c.kind === 'stay' || c.kind === 'food' ? (c.keyword || c.area) : '', c.from && c.to ? c.from + ' → ' + c.to : ''].filter(Boolean).join(' ') + (cond ? '（' + cond + '）' : '')) + '</p>' +
    (c.kind === 'stay' ? '<p class="book-cond book-cond--sub">決まった宿を予約するときは、開いた先で宿の名前を入れて探します。</p>' : '') + '<ul class="book-links">' + L.map(function(x, i){
      var inner = '<span class="book-link__name">' + esc(x.label) + '</span><span class="book-link__note">' + (x.prefill ? '条件を入れて開く' : 'サイトを開く') + (x.note ? '・' + esc(x.note) : '') + '</span>' + icon('open-external');
      return '<li>' + (x.sjis ? '<button type="button" class="book-link" data-act="book-open" data-ref="' + idp + '" data-i="' + i + '">' + inner + '</button>'
        : '<a class="book-link" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + inner + '</a>') + '</li>';
    }).join('') + '</ul>';
}
var BOOK_CACHE = {};
function openSjis(x){
  var f = document.createElement('form');
  f.method = 'get'; f.action = x.sjis.action; f.acceptCharset = 'Shift_JIS'; f.target = '_blank'; f.rel = 'noopener';
  x.sjis.params.forEach(function(p){ var i = document.createElement('input'); i.type = 'hidden'; i.name = p[0]; i.value = p[1]; f.appendChild(i); });
  document.body.appendChild(f); f.submit(); f.remove();
}

/* 予約の記録（予定・宿の両方） */
function bookDialog(t, r, isStay){
  var c = bookCtx(t, r, isStay);
  formDialog({value:r, editTitle:(isStay ? r.name : r.title) + ' の予約',
    intro:bookLinksHtml(c, 'dlg'),
    fields:[{name:'book', label:'予約', type:'select', options:BOOK_STATUS}, {name:'bookSite', label:'予約したサイト・会社', hint:'例：楽天トラベル、えきねっと、お店に電話', half:true},
      {name:'bookNo', label:'予約番号', hint:'しおりに載せるかは「載せる内容」で選べます', half:true}],
    onSave:function(){}, focusOf:function(){ return isStay ? '#stay-' + r.id : '#item-' + r.id; }});
}

/* 予約の一覧：予約した物・まだの物・決めていない乗り物と宿 */
function bookRows(t){
  var rows = [];
  t.stays.forEach(function(s){ rows.push({r:s, stay:true, day:s.day || 1, name:s.name, sub:stayNights(t, s)}); });
  sortByDay(t.items).forEach(function(it){
    var k = bookKind(it);
    var maybe = it.cat === 'move' && ['rail', 'plane', 'bus', 'ship', 'car'].indexOf(k) >= 0 && (it.mode !== 'train' || /特急|新幹線|ライナー/.test(it.title + it.service));
    if (it.book || maybe) rows.push({r:it, stay:false, day:it.day, name:it.title, sub:dayLabel(t, it.day) + (it.start ? ' ' + tm(it.start) : '')});
  });
  return rows;
}
function panelBooking(t){
  var rows = bookRows(t);
  var need = rows.filter(function(x){ return x.r.book === 'need'; }).length, done = rows.filter(function(x){ return x.r.book === 'done'; }).length;
  var h = '<section class="sec">' + secHead('予約', {count:done + NB + '件済み' + (need ? '・' + need + NB + '件まだ' : ''), end:store.readOnly ? '' : '<button type="button" class="km1-btn km1-btn--sm" data-act="mail-import" id="mail-import">' + icon('mail') + '予約メールから入れる</button>'});
  h += rows.length ? '<ul class="km1-list km1-list--dividers">' + rows.map(function(x){
    var st = x.r.book === 'done' ? '予約済み' + (x.r.bookSite ? '・' + x.r.bookSite : '') + (x.r.bookNo ? '・番号あり' : '') : x.r.book === 'need' ? 'まだ予約していません' : '予約が要るか決めていません';
    return editRow({act:'book', id:x.r.id, domId:'book-' + x.r.id, lead:icon(x.stay || x.r.cat === 'stay' ? 'building' : 'ticket'), title:esc(x.name) + bookBadge(x.r),
      desc:esc(x.sub + ' · ' + BOOK_KIND_LABEL[bookKind(x.r, x.stay)] + ' · ' + st)}).replace('data-act="book"', 'data-act="book" data-stay="' + (x.stay ? 1 : 0) + '"');
  }).join('') + '</ul>' : emptyRow('新幹線・飛行機・バスの移動や宿を入れると、ここに並びます。押すと予約サイトを開いたり、予約番号を書いたりできます。');
  h += '<p class="sec-note"><b>このサイトは旅行業者ではなく、予約の受付や代金の受け取りはしていません。</b>予約の契約は、あなたとリンク先の会社との間で結ばれます。各社とは契約や提携をしておらず、行き先・日にち・人数を入れた検索のページを開くだけなので、空き・料金・取消の条件は開いた先で確かめてください。<a class="km1-link" href="#about">このサイトについて</a></p></section>';
  h += hotelSection(t);
  if (t.days > 1 || !t.stays.length) h += '<section class="sec">' + secHead('予約サイトで探す', {sub:t.days > 1 ? md(pd(t.start) || today()) + 'から ' + (t.days - 1) + NB + '泊・' + memberCount(t) + NB + '人' : ''}) + bookLinksHtml(tripStayCtx(t), 'trip') + '</section>';
  return h;
}

/* しおりに載せる 1 行：「予約済み・えきねっと・番号 ABC123」 */
function bookLine(r, b){
  if (r.book === 'need') return '予約：まだ';
  if (r.book !== 'done') return '';
  return ['予約済み', r.bookSite, b && b.bookno && r.bookNo ? '番号 ' + r.bookNo : ''].filter(Boolean).join('・');
}
