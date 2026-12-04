/* ---------- 探す・決める：混みやすい日、季節の見どころ、費用の見積もり、雨の日プラン ---------- */

/* ===== 祝日（祝日法に沿ってこの端末で計算する。1980〜2099 年の春分・秋分の近似式を使う） ===== */
var holCache = {};
function nthMon(y, m, n){ var d = new Date(y, m - 1, 1), wd = d.getDay(), first = 1 + ((8 - wd) % 7); return first + (n - 1) * 7; }
function jpHolidays(y){
  if (holCache[y]) return holCache[y];
  var H = {}, k = function(m, d){ return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); };
  var add = function(m, d, n){ H[k(m, d)] = n; };
  var sp = Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4)), au = Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
  add(1, 1, '元日'); add(1, nthMon(y, 1, 2), '成人の日'); add(2, 11, '建国記念の日'); add(2, 23, '天皇誕生日'); add(3, sp, '春分の日');
  add(4, 29, '昭和の日'); add(5, 3, '憲法記念日'); add(5, 4, 'みどりの日'); add(5, 5, 'こどもの日'); add(7, nthMon(y, 7, 3), '海の日');
  add(8, 11, '山の日'); add(9, nthMon(y, 9, 3), '敬老の日'); add(9, au, '秋分の日'); add(10, nthMon(y, 10, 2), 'スポーツの日');
  add(11, 3, '文化の日'); add(11, 23, '勤労感謝の日');
  var keys = Object.keys(H).sort();
  /* 国民の休日：祝日にはさまれた平日 */
  keys.forEach(function(a){ var d = pd(a), n2 = iso(addDays(d, 2)), n1 = iso(addDays(d, 1)); if (H[n2] && !H[n1] && addDays(d, 1).getDay() !== 0) H[n1] = '国民の休日'; });
  /* 振替休日：日曜の祝日のあと、最初の平日 */
  Object.keys(H).sort().forEach(function(a){ var d = pd(a); if (d.getDay() !== 0) return; var x = addDays(d, 1); while (H[iso(x)]) x = addDays(x, 1); H[iso(x)] = '振替休日'; });
  holCache[y] = H; return H;
}
function holidayOf(d){ return jpHolidays(d.getFullYear())[iso(d)] || ''; }
function isOff(d){ var m = d.getMonth() + 1, dd = d.getDate(); return d.getDay() === 0 || d.getDay() === 6 || !!holidayOf(d) || (m === 12 && dd >= 29) || (m === 1 && dd <= 3); }
/* その日を含む休みの続き（土日・祝日・年末年始） */
function offRun(d){
  if (!isOff(d)) return null;
  var a = d, b = d;
  while (isOff(addDays(a, -1)) && diffDays(addDays(a, -1), d) < 20) a = addDays(a, -1);
  while (isOff(addDays(b, 1)) && diffDays(d, addDays(b, 1)) < 20) b = addDays(b, 1);
  return {from:a, to:b, len:diffDays(a, b) + 1};
}
/* 混みやすい時期 */
function busyOf(d){
  var m = d.getMonth() + 1, dd = d.getDate(), r = offRun(d);
  if ((m === 12 && dd >= 28) || (m === 1 && dd <= 4)) return {kind:'nen', label:'年末年始'};
  if ((m === 4 && dd >= 29) || (m === 5 && dd <= 6)) return {kind:'gw', label:'ゴールデンウィーク'};
  if (m === 8 && dd >= 11 && dd <= 17) return {kind:'obon', label:'お盆'};
  if (r && r.len >= 3) return {kind:'renkyu', label:r.len + ' 連休', run:r};
  return null;
}
function dayBusyBadge(t, d){
  var dt = dayDate(t, d); if (!dt) return '';
  var h = holidayOf(dt), b = busyOf(dt);
  return (h ? badge('祝日 ' + h) : '') + (b ? badge(b.label, 'warning') : '');
}
function crowdChecks(t){
  var s = pd(t.start); if (!s) return [];
  var busy = [], hol = [], satNight = 0;
  for (var d = 1; d <= t.days; d++) {
    var dt = dayDate(t, d), b = busyOf(dt);
    if (b && busy.indexOf(b.label) < 0) busy.push(b.label);
    if (holidayOf(dt)) hol.push(md(dt) + ' ' + holidayOf(dt));
    if (d < t.days && isOff(addDays(dt, 1))) satNight++;
  }
  var out = [];
  if (busy.length) out.push({kind:'warn', text:'日程が' + busy.join('・') + 'に重なります' + (hol.length ? '（' + hol.join('、') + '）' : '') + '。宿や新幹線・飛行機が混みやすく、料金も上がりやすい時期です。早めに予約し、人気の所は朝のうちに回ると安心です。', act:'goto-tab', tab:'stay', label:'予約を見る'});
  else if (satNight && t.days > 1) out.push({kind:'info', text:'休みの前の夜に泊まります（' + satNight + NB + '泊）。宿は平日より混みやすく、料金も上がりやすい夜です。', act:'goto-tab', tab:'stay', label:'予約を見る'});
  return out;
}

/* ===== 季節の見どころ（行き先から探すの一覧を使う） ===== */
function findEntryOf(t){
  var dest = String(t.destination || '').trim(); if (!dest) return null;
  var c = cityOf(dest);
  for (var i = 0; i < FIND.length; i++) { var x = FIND[i]; if (x.q === dest || (c && x.q.indexOf(c) >= 0) || dest.indexOf(cityOf(x.q)) >= 0) return x; }
  return null;
}
function seasonChecks(t){
  var x = findEntryOf(t), s = pd(t.start); if (!x || !s) return [];
  var ms = []; for (var d = 1; d <= t.days; d++) { var m = dayDate(t, d).getMonth() + 1; if (ms.indexOf(m) < 0) ms.push(m); }
  var hit = null; ms.some(function(m){ var v = findSeason(x, m); if (v) hit = {m:m, label:v}; return !!v; });
  if (!hit) return [];
  return [{kind:'idea', text:'例年 ' + hit.m + ' 月の' + x.n + 'は「' + hit.label + '」の時期です。年によって前後するので、時期と見ごろは公式の観光案内で確かめます。', act:'season-web', q:x.n + ' ' + hit.label + ' 見ごろ', label:'見ごろを調べる'}];
}
function findCalendar(){
  var h = '<div class="fcal">';
  for (var m = 1; m <= 12; m++) {
    var list = []; FIND.forEach(function(x, i){ var v = findSeason(x, m); if (v) list.push({x:x, i:i, v:v}); });
    h += '<section class="fcal__m" aria-labelledby="fcal-' + m + '"><h2 class="fcal__h" id="fcal-' + m + '"><span class="num">' + m + '</span>&nbsp;月</h2>' +
      (list.length ? '<ul class="fcal__list">' + list.map(function(r){ return '<li><button type="button" class="fcal__chip" data-act="find-cal" data-m="' + m + '" data-i="' + r.i + '"><b>' + esc(r.x.n) + '</b><span>' + esc(r.v) + '</span></button></li>'; }).join('') + '</ul>' : '<p class="muted">この一覧には、この月の見どころはありません。</p>') + '</section>';
  }
  return h + '</div><p class="sec-note">見どころの時期は例年の目安で、年によって前後します。押すと、その月を選んで候補の一覧に戻ります。</p>';
}
function findCalPick(m, i){
  var f = findState(); f.month = String(m); f.th = []; ui.findMode = 'list';
  var list = findRank(), idx = list.map(function(r){ return r.i; }).indexOf(i);
  f.shown = Math.max(12, idx + 1); focusAfter = '.fcard [data-act=find-pick][data-i="' + i + '"]'; render();
  var el = document.querySelector(focusAfter); if (el) el.closest('.fcard').scrollIntoView({block:'center'});
}

/* ===== 費用の見積もり（目安） ===== */
var EST_STAY = [['biz', 'ビジネスホテル', 9000], ['city', 'シティホテル', 16000], ['ryokan', '旅館（2 食つき）', 22000], ['guest', 'ゲストハウス・ホステル', 4500], ['none', '泊まる所の費用はなし', 0]];
var EST_FOOD = 5000, EST_LOCAL = 1000;
function destPosQuick(t){
  var dest = String(t.destination || '').trim(); if (!dest) return null;
  var g = cand.geo[dest]; if (g && g.status === 'ok') return {lat:g.lat, lng:g.lng};
  var s = geoCache()[dest]; if (s) return {lat:s.lat, lng:s.lng};
  var x = findEntryOf(t); if (x) return {lat:x.p[0], lng:x.p[1]};
  var pf = /^(北海道|東京都|京都府|大阪府|.{2,3}県)/.exec(dest); if (pf && PREF_POS[pf[1]]) return {lat:PREF_POS[pf[1]][0], lng:PREF_POS[pf[1]][1]};
  return null;
}
/* 片道の運賃の目安：都道府県庁どうしの直線距離から、実際の運賃（普通車指定席・通常期、2026 年）に合わせた表で読む。
   合わせた区間：東京→金沢 14,600 円・新大阪 14,720 円（2026 年の公表値で確認）、小田原（在来線）・静岡・名古屋・仙台・博多（おおよその値）。
   北陸新幹線のように回り道の多い区間は 2 割ほど安く出る。
   900 km を超える所は飛行機の運賃の目安。 */
var FARE_TABLE = [[0, 0], [60, 1700], [150, 6500], [300, 12000], [400, 14800], [900, 23500], [1500, 32000]];
function fareGuess(km){
  if (km == null) return null;
  var T = FARE_TABLE, y = T[T.length - 1][1];
  for (var i = 1; i < T.length; i++) if (km <= T[i][0]) { var a = T[i - 1], b = T[i]; y = a[1] + (b[1] - a[1]) * (km - a[0]) / (b[0] - a[0]); break; }
  return Math.max(0, Math.round(y / 500) * 500);
}
/* 出発地の都道府県：見積もりで選んだもの → 集合場所や最初の移動の出発地にある大きな駅・都市の名前 → 行き先から探すで選んだもの */
var CITY_PREF = [['札幌','北海道'],['函館','北海道'],['青森','青森県'],['盛岡','岩手県'],['仙台','宮城県'],['秋田','秋田県'],['山形','山形県'],['郡山','福島県'],['福島','福島県'],['水戸','茨城県'],['宇都宮','栃木県'],['高崎','群馬県'],['前橋','群馬県'],['大宮','埼玉県'],['さいたま','埼玉県'],['千葉','千葉県'],['成田','千葉県'],['船橋','千葉県'],
  ['新横浜','神奈川県'],['横浜','神奈川県'],['川崎','神奈川県'],['小田原','神奈川県'],['羽田','東京都'],['東京','東京都'],['品川','東京都'],['新宿','東京都'],['上野','東京都'],['池袋','東京都'],['渋谷','東京都'],['新潟','新潟県'],['富山','富山県'],['金沢','石川県'],['福井','福井県'],['甲府','山梨県'],['長野','長野県'],['松本','長野県'],['岐阜','岐阜県'],['静岡','静岡県'],['浜松','静岡県'],
  ['名古屋','愛知県'],['中部国際','愛知県'],['津','三重県'],['大津','滋賀県'],['京都','京都府'],['新大阪','大阪府'],['大阪','大阪府'],['梅田','大阪府'],['難波','大阪府'],['伊丹','大阪府'],['関西空港','大阪府'],['神戸','兵庫県'],['三ノ宮','兵庫県'],['姫路','兵庫県'],['奈良','奈良県'],['和歌山','和歌山県'],['鳥取','鳥取県'],['松江','島根県'],['岡山','岡山県'],['広島','広島県'],['山口','山口県'],
  ['徳島','徳島県'],['高松','香川県'],['松山','愛媛県'],['高知','高知県'],['博多','福岡県'],['福岡','福岡県'],['小倉','福岡県'],['佐賀','佐賀県'],['長崎','長崎県'],['熊本','熊本県'],['大分','大分県'],['宮崎','宮崎県'],['鹿児島','鹿児島県'],['那覇','沖縄県']];
function prefFromPlace(s){ s = String(s || ''); var p = prefOf(s); if (p && PREF_POS[p]) return p; for (var i = 0; i < CITY_PREF.length; i++) if (s.indexOf(CITY_PREF[i][0]) === 0) return CITY_PREF[i][1]; return ''; }
function originOf(t){
  if (t.est && t.est.from !== undefined) return {pref:t.est.from, how:''};
  var mv = sortByDay(t.items).filter(function(x){ return x.cat === 'move' && x.day === 1; })[0];
  var p = prefFromPlace(t.meet && t.meet.place) || (mv ? prefFromPlace(mv.from) : '');
  if (p && p !== prefOf(t.destination)) return {pref:p, how:'集合場所・最初の移動から'};
  return {pref:findState().from || '', how:findState().from ? '行き先から探すで選んだ出発地' : ''};
}
function estimate(t){
  var e = t.est || {}, O = originOf(t), from = O.pref, pos = destPosQuick(t), o = PREF_POS[from];
  var km = o && pos ? distKm(o[0], o[1], pos.lat, pos.lng) : null;
  var nights = Math.max(0, t.days - 1), st = EST_STAY.filter(function(x){ return x[0] === (e.stay || 'biz'); })[0] || EST_STAY[0];
  var fare = e.fare !== undefined && e.fare !== '' ? Number(e.fare) || 0 : (fareGuess(km) || 0) * 2;
  var n = memberCount(t), sights = 0;
  t.items.forEach(function(it){ if (it.cat === 'sight' || it.cat === 'activity') sights += itemCostTotal(t, it) / n; });
  var rows = [
    {k:'fare', label:'行き帰りの交通', v:fare, none:!(e.fare !== undefined && e.fare !== '') && km == null, note:e.fare !== undefined && e.fare !== '' ? '入れた額' : km != null ? from + 'から直線 ' + Math.round(km) + NB + 'km をもとにした往復の目安' + (O.how ? '（出発地は' + O.how + '）' : '') : '出発地を選ぶと目安が出ます（合計に入っていません）'},
    {k:'stay', label:'宿', v:st[2] * nights, note:nights ? st[1] + '・' + nights + NB + '泊（1 人 1 泊 ' + yen(st[2]) + ' の目安）' : '日帰り'},
    {k:'food', label:'食事', v:(st[0] === 'ryokan' ? EST_FOOD * t.days - 4000 * nights : EST_FOOD * t.days), note:'1 日 ' + yen(EST_FOOD) + '（朝 800・昼 1,500・夜 3,000 円くらい）' + (st[0] === 'ryokan' && nights ? '。旅館の朝夕食の分は引いています' : '')},
    {k:'local', label:'現地の交通', v:EST_LOCAL * t.days, note:'1 日 ' + yen(EST_LOCAL) + '（バス・電車の目安）'},
    {k:'sight', label:'観光・体験', v:Math.round(sights), note:'予定に入れた入場料・体験の費用（1 人あたり）'}
  ];
  return {rows:rows, total:rows.reduce(function(s, r){ return s + Math.max(0, r.v); }, 0), km:km, from:from};
}
function estimateSection(t){
  if (isAbroad(t)) return '<section class="sec" id="est-sec">' + secHead('費用の見積もり（目安）') + '<p class="sec-note">海外の旅は、交通費や宿代の目安を出していません。予約サイトで見た値段を、予定や「そのほかの費用」に入れると、ここで合計できます（現地の通貨のままでも入れられます）。</p></section>';
  var e = t.est || {}, E = estimate(t), ro = store.readOnly ? ' disabled' : '';
  var opt = function(v, l, cur){ return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>'; };
  var h = '<section class="sec" id="est-sec">' + secHead('費用の見積もり（目安）', {sub:'1 人あたり'}) +
    '<form class="est-form" data-form="est" onsubmit="return false"><div class="frow">' +
      field('est-from', '出発地', '<select class="km1-select" id="est-from" name="from"' + ro + '>' + opt('', '選ばない', E.from) + Object.keys(PREF_POS).map(function(p){ return opt(p, p, E.from); }).join('') + '</select>') +
      field('est-stay', '泊まる所', '<select class="km1-select" id="est-stay" name="stay"' + ro + '>' + EST_STAY.map(function(x){ return opt(x[0], x[1], e.stay || 'biz'); }).join('') + '</select>') +
      field('est-fare', '行き帰りの交通（分かっていれば）', '<input class="km1-input num" id="est-fare" name="fare" inputmode="numeric" value="' + esc(e.fare === undefined ? '' : e.fare) + '" placeholder="' + esc(String(E.rows[0].v || '')) + '"' + ro + ' aria-describedby="est-fare-hint">', '空なら距離からの目安') +
    '</div></form>' +
    '<table class="est-table"><tbody>' + E.rows.map(function(r){ return '<tr><th scope="row">' + esc(r.label) + '<small>' + esc(r.note) + '</small></th><td class="num">' + (r.none ? '—' : esc(yen(Math.max(0, r.v)))) + '</td></tr>'; }).join('') +
    '</tbody><tfoot><tr><th scope="row">合計（1 人あたり）' + (E.rows[0].none ? '<small>行き帰りの交通は入っていません</small>' : '') + '</th><td class="num"><b>' + esc(yen(E.total)) + '</b></td></tr></tfoot></table>' +
    (store.readOnly ? '' : '<div class="est-acts"><button type="button" class="km1-btn" data-act="est-limit">' + icon('wallet') + '約 ' + esc(yen(Math.ceil(E.total / 1000) * 1000)) + ' を予算の上限にする</button></div>') +
    '<p class="sec-note"><b>実際の料金ではありません。</b>運賃は直線距離から出した目安で、区間によっては 2 割ほど違います。宿と食事は種類ごとのおおよその額です。時期（連休・休みの前の夜）や予約の早さで大きく変わります。決まった費用は予定や「そのほかの費用」に入れると、上の合計に入ります。</p></section>';
  return h;
}
document.addEventListener('change', function(e){
  var fm = e.target.form; if (!fm || fm.dataset.form !== 'est') return;
  var t = trip(); if (!t || store.readOnly) return;
  t.est = t.est || {};
  t.est.from = fm.elements.from.value; t.est.stay = fm.elements.stay.value;
  var fv = String(fm.elements.fare.value || '').trim(); if (fv === '') delete t.est.fare; else { var n = parseAmount(fv); if (!isNaN(n)) t.est.fare = n; }
  if (t.est.from) { findState().from = t.est.from; try { localStorage.setItem('tabi-shiori-find', JSON.stringify({from:t.est.from})); } catch(err){} }
  commit(); focusAfter = '#' + e.target.id; render();
});

/* ===== 雨の日プラン ===== */
var INDOOR = /美術館|博物館|資料館|記念館|水族館|科学館|ミュージアム|ギャラリー|文学館|図書館|温泉|湯|スパ|市場|ショッピング|モール|百貨店|デパート|商店街|アーケード|カフェ|喫茶|工房|体験|映画|劇場|ホール|プラネタリウム|室内|屋内|駅ビル|地下街|酒蔵|蔵元/;
var OUTDOOR = /公園|庭園|園$|山|岳|峠|滝|海|浜|ビーチ|岬|川|湖|池|渓|展望|散歩|散策|街歩き|町並み|茶屋街|ハイキング|トレッキング|登山|ハイク|サイクリング|自転車|クルーズ|船|遊覧|動物園|牧場|花畑|農園|キャンプ|ピクニック|外観|城跡|古道|参道|ロープウェイ/;
function isOutdoor(it){ var s = it.title + ' ' + (it.place || ''); return (it.cat === 'sight' || it.cat === 'activity') && OUTDOOR.test(s) && !INDOOR.test(s); }
function rainyDay(t, d){
  var w = wxDay(t, d); if (!w) return false;
  if (w.kind === 'fc') { var f = wx.fc.days[iso(dayDate(t, d))]; return Math.floor(+f.code / 100) === 3 || +f.pop >= 50; }
  var c = wx.clim && wx.clim.days[d - 1]; return !!(c && c.wet >= .4);
}
function rainCands(t){ return t.wishes.filter(function(w){ return w.rainy || INDOOR.test(w.name + ' ' + (w.place || '')); }); }
function rainBtn(t, d){
  if (store.readOnly || !rainyDay(t, d) || !t.items.some(function(it){ return it.day === d && isOutdoor(it); })) return '';
  return '<button type="button" class="km1-btn km1-btn--sm km1-btn--subtle" data-act="rain-plan" data-day="' + d + '" id="rain-' + d + '">' + icon('weather-rain') + '<span>雨の日プラン<span class="sr">（' + d + NB + '日目）</span></span></button>';
}
function rainDialog(t, d){
  var outs = sortItems(t.items.filter(function(it){ return it.day === d && isOutdoor(it); })), cs = rainCands(t), w = wxDay(t, d);
  var body = '<p class="sec-note">' + icon('weather-rain') + d + NB + '日目は' + (w ? (w.kind === 'fc' ? '気象庁の予報で「' + esc(w.text) + '」' + (w.pop ? '（降水 ' + esc(w.pop) + '）' : '') : '例年「' + esc(w.text) + '」（' + esc(w.pop) + '）の時期') : '雨になりそう') + 'です。外で過ごす予定を、屋内で楽しめる所に差し替える案です。差し替えた予定は「行きたい所」に残ります。</p>';
  if (!cs.length) body += '<p>差し替えに使える候補がまだありません。「行きたい所」で「雨の日も行ける」に印を付けた場所や、美術館・博物館・温泉・市場などが候補になります。</p>';
  body += '<ul class="rain-list">' + outs.map(function(it){
    return '<li class="rain-row"><div class="rain-row__from"><span class="num">' + esc(it.start ? tm(it.start) : '—') + '</span> ' + esc(it.title) + '</div>' +
      (cs.length ? field('rain-' + it.id, '「' + esc(it.title) + '」の代わり', '<select class="km1-select" id="rain-' + esc(it.id) + '" name="r_' + esc(it.id) + '"><option value="">そのまま行く</option>' + cs.map(function(c, i){ return '<option value="' + i + '"' + (i === outs.indexOf(it) ? ' selected' : '') + '>' + esc(c.name + (c.rainy ? '（雨の日も行ける）' : '')) + '</option>'; }).join('') + '</select>') : '') + '</li>';
  }).join('') + '</ul>' +
    (t.destination ? '<p><a class="km1-link" href="' + esc(mapSearchUrl('美術館 博物館 水族館 ' + t.destination)) + '" target="_blank" rel="noopener">屋内で楽しめる所を地図で探す</a></p>' : '');
  openDialog({title:d + NB + '日目の雨の日プラン', body:body, submitLabel:cs.length ? '差し替える' : null, cancelLabel:cs.length ? 'キャンセル' : '閉じる', focusSel:'#rain-' + d,
    onSubmit:function(f){
      var snapI = clone(t.items), snapW = clone(t.wishes), n = 0, used = {};
      outs.forEach(function(it){
        var v = f.elements['r_' + it.id] && f.elements['r_' + it.id].value; if (v === '' || v == null || used[v]) return;
        used[v] = 1; var c = cs[+v]; if (!c) return;
        var rec = {id:uid(), day:it.day, start:it.start || '', end:it.end || '', cat:'sight', title:c.name, place:c.place || '', memo:c.note || '', url:c.url || '', costUnit:'person', source:c.source || ''};
        if (c.lat != null) { rec.lat = c.lat; rec.lng = c.lng; rec.geoQ = geoQuery(t, rec); }
        t.items = t.items.filter(function(x){ return x !== it; }); t.items.push(rec);
        t.wishes = t.wishes.filter(function(x){ return x !== c; });
        t.wishes.push({id:uid(), name:it.title, place:it.place || '', note:'雨の日プランで差し替え（もとは ' + it.day + NB + '日目' + (it.start ? ' ' + tm(it.start) : '') + '）', url:it.url || ''});
        n++;
      });
      if (!n) return true;
      commit(); render();
      toast(n + NB + '件の予定を、屋内の所に差し替えました。', {kind:'success', action:'元に戻す', onAction:function(){ t.items = snapI; t.wishes = snapW; commit(); render(); }});
      return '#rain-' + d;
    }});
}
