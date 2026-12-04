/* ---------- 移動時間の目安 ----------
   予定の場所の位置（候補から入れた予定は位置つき。ほかは「場所の位置を調べる」で Nominatim に 1 件ずつ聞く）から、
   次の予定までの直線距離を出し、歩く道のりを直線の 1.3 倍・時速 4.5 km、乗り物は 1.4 倍・時速 20 km とみて目安を出す。
   経路検索ではないので「目安」と書く。乗り物の予定（移動）をはさむ所は、その予定の時刻を使うので出さない。 */
var WALK_KMH = 4.5, WALK_DETOUR = 1.3, RIDE_KMH = 20, RIDE_DETOUR = 1.4;
function geoQuery(t, it){ return it.cat === 'move' ? '' : String(it.place || it.title || '').replace(/^(朝食|昼食|夕食|ランチ|ディナー)\s*[：:・]?\s*/, '').trim(); }
function itemPos(t, it){
  if (it.cat === 'move' || it.lat == null || it.geoQ !== geoQuery(t, it)) return null;
  return {lat:+it.lat, lng:+it.lng};
}
function hop(a, b){
  var km = distKm(a.lat, a.lng, b.lat, b.lng);
  var walk = Math.max(1, Math.round(km * WALK_DETOUR / WALK_KMH * 60)), ride = Math.max(3, Math.round(km * RIDE_DETOUR / RIDE_KMH * 60) + 5);
  return {km:km, walk:walk, ride:ride, by:km <= 1.5 ? 'walk' : 'ride', min:km <= 1.5 ? walk : ride};
}
function hopNote(h, gapMin){
  var txt = '次まで 約 ' + kmLabel(h.km) + '・' + (h.by === 'walk' ? '徒歩 約 ' + h.walk + NB + '分' : '車やバスで 約 ' + h.ride + NB + '分（歩くと ' + h.walk + NB + '分）') + 'の目安（直線距離から）';
  var tight = gapMin != null && gapMin < h.min;
  return {text:txt + (tight ? '。予定の間は ' + gapMin + NB + '分なので、時間が足りないかもしれません' : ''), warn:tight};
}
/* その日の、位置が分からない予定 */
function unlocated(t, d){ return t.items.filter(function(it){ return it.day === d && it.cat !== 'move' && geoQuery(t, it) && !itemPos(t, it); }); }
var locating = {};
function locateDay(t, d, next){
  var dest = (t.destination || '').trim();
  var list = unlocated(t, d); if (!list.length || locating[d]) { if (next) next(0, 0); return; }
  locating[d] = {n:list.length, i:0};
  refreshLocate(t, d);
  var go1 = function(center){
    var it = list[locating[d].i]; if (!it) { finish(); return; }
    var q = geoQuery(t, it), key = 'place:' + q + '|' + dest, cached = geoCache()[key];
    var done = function(p){
      if (p) { it.lat = p.lat; it.lng = p.lng; it.geoQ = q; }
      locating[d].i++; refreshLocate(t, d);
      setTimeout(function(){ go1(center); }, cached ? 0 : 1100);
    };
    if (cached) { done(cached.lat != null ? cached : null); return; }
    var vb = center ? '&bounded=1&viewbox=' + [center.lng - .3, center.lat + .25, center.lng + .3, center.lat - .25].map(function(x){ return x.toFixed(4); }).join(',') : '';
    fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=ja&countrycodes=jp&q=' + encodeURIComponent(q) + vb)
      .then(function(r){ return r.json(); })
      .then(function(a){ var p = a && a[0] ? {lat:+a[0].lat, lng:+a[0].lon} : {lat:null}; geoRemember(key, p); done(p.lat != null ? p : null); })
      .catch(function(){ done(null); });
  };
  var finish = function(){
    var found = list.filter(function(it){ return itemPos(t, it); }).length;
    delete locating[d];
    if (next) { commit(); next(found, list.length); return; }
    histBreak(); commit(); render();
    toast(d + '日目の ' + list.length + NB + '件のうち ' + found + NB + '件の位置が分かりました。' + (found < list.length ? '分からなかった予定は「場所」に施設の名前や住所を入れると見つかりやすくなります。' : ''), {kind:found ? 'success' : 'warning'});
  };
  if (dest) geoFor(dest, function(g){ go1(g); }, function(){ go1(null); }); else go1(null);
}
function refreshLocate(t, d){
  var mp = document.getElementById('map-locate'); if (mp) mp.outerHTML = mapLocateNote(t);
  var el = document.getElementById('locate-' + d); if (!el) return;
  var s = locating[d];
  el.outerHTML = locateBtn(t, d);
  if (s) { var nb = document.getElementById('locate-' + d); if (nb) nb.focus(); }
}
function locateBtn(t, d){
  var s = locating[d], n = unlocated(t, d).length;
  if (s) return '<p class="locate" id="locate-' + d + '" tabindex="-1" role="status">' + icon('sync') + '場所の位置を調べています（' + s.i + ' / ' + s.n + '）。地図データの決まりで 1 件ずつ 1 秒空けます。</p>';
  if (!n) return '';
  return '<p class="locate" id="locate-' + d + '"><button type="button" class="km1-btn km1-btn--sm km1-btn--subtle" data-act="locate" data-day="' + d + '">' + icon('walk') + '場所の位置を調べて、移動時間の目安を出す<span class="sr">（' + d + '日目、' + n + NB + '件）</span></button><span class="sec-note">' + n + NB + '件・約 ' + Math.max(1, Math.round(n * 1.1)) + NB + '秒</span></p>';
}

/* OpenStreetMap の営業時間（Mo-Fr 11:00-21:00; Su off）を日本語の書き方に */
function osmHours(h){
  var W = {Mo:'月', Tu:'火', We:'水', Th:'木', Fr:'金', Sa:'土', Su:'日', PH:'祝日'};
  return String(h || '').replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, function(m){ return W[m]; })
    .replace(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/g, '$1〜$2').replace(/([月火水木金土日])-([月火水木金土日])/g, '$1〜$2')
    .replace(/\boff\b|\bclosed\b/gi, '休み').replace(/24\/7/, '24 時間').replace(/\s*;\s*/g, '、').replace(/\s*,\s*/g, '・');
}
/* OpenStreetMap の営業時間を読む。よく使われる書き方（曜日・時刻・off・24/7）だけを読み、ほかの書き方は「分からない」(null) にする */
var OH_D = ['Su','Mo','Tu','We','Th','Fr','Sa'];
function ohParse(h){
  h = String(h || '').trim(); if (!h) return null;
  if (/^24\/7$/.test(h)) return [0,1,2,3,4,5,6].map(function(){ return [[0, 1440]]; });
  var week = [null, null, null, null, null, null, null], any = false, bad = false;
  h.split(/\s*;\s*/).forEach(function(r){
    if (!r || bad) return;
    var m = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?\s*,?\s*)+)?\s*(.*)$/.exec(r); if (!m) { bad = true; return; }
    var dayPart = (m[1] || '').trim(), timePart = m[2].trim(), days = [];
    if (dayPart) {
      dayPart.split(/\s*,\s*/).forEach(function(x){
        if (!x || x === 'PH') return;
        var a = x.split('-'), i0 = OH_D.indexOf(a[0]), i1 = a[1] ? OH_D.indexOf(a[1]) : i0;
        for (var k = 0, i = i0; k < 7; k++, i = (i + 1) % 7) { days.push(i); if (i === i1) break; }
      });
      if (!days.length) return;
    } else days = [0,1,2,3,4,5,6];
    var ranges;
    if (/^(off|closed)$/i.test(timePart)) ranges = [];
    else if (/^24\/7$/.test(timePart)) ranges = [[0, 1440]];
    else {
      ranges = [];
      timePart.split(/\s*,\s*/).forEach(function(x){
        var t = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\+?$/.exec(x); if (!t) { bad = true; return; }
        var a = +t[1] * 60 + +t[2], b = +t[3] * 60 + +t[4]; if (b <= a) b += 1440;
        ranges.push([a, b]);
      });
    }
    days.forEach(function(d){ week[d] = ranges; }); any = true;
  });
  if (bad || !any) return null;
  return week.map(function(x){ return x || []; });
}
function ohOpenAt(week, dow, min){ return week[dow].some(function(r){ return min >= r[0] && min < r[1]; }); }
/* 旅の日の昼（12 時）と夜（18 時半）に開いている日数 */
function ohTrip(t, hours){
  var w = ohParse(hours); if (!w) return null;
  var days = [], s = pd(t.start);
  if (s) for (var i = 0; i < t.days; i++) days.push(addDays(s, i).getDay()); else days = [0,1,2,3,4,5,6];
  var c = function(min){ return days.filter(function(d){ return ohOpenAt(w, d, min); }).length; };
  return {n:days.length, lunch:c(720), dinner:c(1110), dated:!!s};
}
function ohLabel(o){
  if (!o) return '';
  var one = function(k, name){ return o[k] === o.n ? name + ' 営業' : o[k] === 0 ? name + ' 休み' : name + ' ' + o[k] + '/' + o.n + NB + '日'; };
  return (o.dated ? '旅の日：' : '') + one('lunch', '昼') + '・' + one('dinner', '夜');
}

/* ---------- お店の候補（OpenStreetMap） ----------
   宿の一覧と同じく、押したときだけ Nominatim で集め、7 日間端末に覚える。料金は分からないので載せない。 */
var FOOD_KINDS = [
  {id:'washoku', label:'和食・定食', re:/japanese|washoku|teishoku|udon|soba|tempura|tonkatsu|yakitori|和食|定食|食堂|割烹|料亭/i},
  {id:'sushi', label:'寿司・海鮮', re:/sushi|seafood|fish|寿司|鮨|すし|海鮮|魚/i},
  {id:'noodle', label:'ラーメン・麺', re:/ramen|noodle|udon|soba|ラーメン|らーめん|麺|そば|うどん/i},
  {id:'izakaya', label:'居酒屋・バー', re:/izakaya|bar|pub|居酒屋|酒場|バー/i},
  {id:'cafe', label:'カフェ・甘味', re:/cafe|coffee|tea|dessert|cake|ice_cream|カフェ|珈琲|喫茶|甘味|スイーツ/i},
  {id:'other', label:'洋食・そのほか', re:/./}
];
var foods = {key:'', status:'idle', list:[], error:''};
var ff = {kinds:['washoku','sushi','noodle','izakaya','cafe','other'], radius:'1', base:'', lunch:false, dinner:false};
function foodKind(x){
  var s = [(x.extratags || {}).cuisine || '', x.name || '', x.type === 'cafe' ? 'cafe' : '', x.type === 'bar' || x.type === 'pub' ? 'bar' : ''].join(' ');
  for (var i = 0; i < FOOD_KINDS.length - 1; i++) if (FOOD_KINDS[i].re.test(s)) return FOOD_KINDS[i].id;
  return 'other';
}
function foodBases(t){
  var out = [{id:'', label:(t.destination || '行き先') + 'の中心'}];
  t.stays.forEach(function(s){ if (s.lat != null) out.push({id:'stay:' + s.id, label:s.name + 'の近く', lat:+s.lat, lng:+s.lng}); });
  t.items.forEach(function(it){ var p = itemPos(t, it); if (p && it.cat !== 'stay') out.push({id:'item:' + it.id, label:it.title + 'の近く（' + it.day + '日目）', lat:p.lat, lng:p.lng}); });
  return out;
}
function loadFoods(t, force){
  var dest = (t.destination || '').trim(); if (!dest) return;
  var base = foodBases(t).filter(function(b){ return b.id === ff.base; })[0] || foodBases(t)[0];
  var key = dest + '|' + base.id + '|' + ff.radius;
  if (!force && foods.key === key && foods.status !== 'idle') return;
  var cached = !force && osmHotelCache('food:' + key);
  if (cached) { foods = {key:key, status:'ok', list:cached, error:''}; refreshFoods(); return; }
  foods = {key:key, status:'busy', step:'位置を調べています', list:[], error:''};
  refreshFoods();
  var run = function(g){
    var r = +ff.radius, dLat = r / 111, dLng = r / (111 * Math.cos(g.lat * Math.PI / 180));
    var vb = [(g.lng - dLng).toFixed(5), (g.lat + dLat).toFixed(5), (g.lng + dLng).toFixed(5), (g.lat - dLat).toFixed(5)].join(',');
    var qs = [['restaurant', 'お店'], ['cafe', 'カフェ']], seen = {}, list = [], i = 0;
    var next = function(){
      if (foods.key !== key) return;
      if (i >= qs.length) { list.sort(function(a, b){ return a.km - b.km; }); foods.status = 'ok'; foods.list = list; osmHotelCache('food:' + key, list); refreshFoods(); return; }
      var q = qs[i++]; foods.step = q[1] + 'を探しています（' + i + '/' + qs.length + '）'; refreshFoods();
      fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&extratags=1&accept-language=ja&limit=40&bounded=1&viewbox=' + vb + '&q=' + encodeURIComponent(q[0]))
        .then(function(res){ if (!res.ok) throw new Error('http'); return res.json(); })
        .then(function(a){
          (a || []).forEach(function(x){
            if (!x.name || seen[x.osm_type + x.osm_id] || !/^(restaurant|cafe|fast_food|bar|pub|food_court|ice_cream)$/.test(x.type)) return;
            seen[x.osm_type + x.osm_id] = 1;
            var e = x.extratags || {}, km = distKm(g.lat, g.lng, +x.lat, +x.lon); if (km > r) return;
            list.push({name:x.name, kind:foodKind(x), km:km, lat:+x.lat, lng:+x.lon, hours:e.opening_hours || '', web:safeUrl(e.website || e['contact:website'] || '')});
          });
          setTimeout(next, 1100);
        })
        .catch(function(){ if (foods.key !== key) return; foods.status = 'error'; foods.error = netMsg(); refreshFoods(); });
    };
    next();
  };
  if (base.lat != null) run(base);
  else geoFor(dest, run, function(msg){ if (foods.key !== key) return; foods.status = 'error'; foods.error = msg; refreshFoods(); });
}
function refreshFoods(){
  var t = trip(); if (!t || ui.view !== 'trip' || ui.tab !== 'wish') return;
  var el = document.getElementById('cand-foods'); if (!el) return;
  var a = document.activeElement, keep = a && el.contains(a) ? {name:a.name, value:a.type === 'checkbox' ? a.value : null, act:a.dataset && a.dataset.act} : null;
  el.outerHTML = foodSection(t);
  if (keep) { var root = document.getElementById('cand-foods'), x = keep.name ? $('[name="' + keep.name + '"]' + (keep.value ? '[value="' + keep.value + '"]' : ''), root) : null; if (!x && keep.act) x = $('[data-act="' + keep.act + '"]', root); if (x) x.focus(); }
}
function foodSection(t){
  var h = '<section class="sec cand" id="cand-foods" aria-labelledby="cand-foods-title">' + secHead('お店の候補', {id:'cand-foods-title'});
  if (!t.destination) return h + emptyRow('「基本情報」で行き先を入れると、まわりのお店を集められます。') + '</section>';
  var bases = foodBases(t), st = foods;
  h += '<form class="cand-filter" data-form="food-filter" aria-label="お店の絞り込み"><fieldset class="cand-filter__group"><legend>種類</legend><div class="chip-row">' +
    FOOD_KINDS.map(function(k){ return '<label class="chip"><input type="checkbox" name="kind" value="' + k.id + '"' + (ff.kinds.indexOf(k.id) >= 0 ? ' checked' : '') + '><span>' + k.label + '</span></label>'; }).join('') + '</div></fieldset>' +
    '<div class="cand-filter__row"><label class="cand-filter__sel"><span>どこの近く</span><select class="km1-select km1-select--sm" name="base">' + bases.map(function(b){ return '<option value="' + esc(b.id) + '"' + (ff.base === b.id ? ' selected' : '') + '>' + esc(b.label) + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>範囲</span><select class="km1-select km1-select--sm" name="radius">' + [['0.5','500 m'],['1','1 km'],['2','2 km']].map(function(o){ return '<option value="' + o[0] + '"' + (ff.radius === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div>' +
    '<fieldset class="cand-filter__group"><legend>' + (pd(t.start) ? '旅の日に開いている' : '開いている') + '</legend><div class="chip-row">' +
    '<label class="chip"><input type="checkbox" name="lunch"' + (ff.lunch ? ' checked' : '') + '><span>昼（12 時）</span></label>' +
    '<label class="chip"><input type="checkbox" name="dinner"' + (ff.dinner ? ' checked' : '') + '><span>夜（18 時半）</span></label></div></fieldset></form>';
  if (st.status === 'busy') return h + candBusy(st.step, '位置を調べる → お店 → カフェの順に探す。地図データの決まりで 1 秒ずつ空けるので、3 秒ほどかかります。') + '</section>';
  if (st.status === 'error') return h + candError(st.error, 'foods-retry') + '</section>';
  if (st.status !== 'ok') return h + '<p class="cand-go"><button type="button" class="km1-btn km1-btn--primary" data-act="foods-go" id="foods-go">' + icon('search') + 'お店を集める</button><span class="sec-note">地図データ（OpenStreetMap）から、選んだ場所の近くのお店とカフェを集めます。宿や予定の位置が分かっていれば、その近くでも探せます。</span></p></section>';
  var list = st.list.filter(function(x){
    if (ff.kinds.indexOf(x.kind) < 0) return false;
    if (!ff.lunch && !ff.dinner) return true;
    var o = ohTrip(t, x.hours); return !!o && (!ff.lunch || o.lunch > 0) && (!ff.dinner || o.dinner > 0);
  }), shown = list.slice(0, ui.foodMore ? 80 : 15);
  var d0 = pd(t.start), have = {}; t.wishes.forEach(function(w){ have[w.name] = 1; });
  h += '<p class="cand-count" role="status">' + list.length + NB + '軒' + (list.length !== st.list.length ? '（全 ' + st.list.length + NB + '軒から絞り込み）' : '') + '</p>';
  h += list.length ? '<ul class="km1-list km1-list--dividers cand-list">' + shown.map(function(x, i){
    var kind = FOOD_KINDS.filter(function(k){ return k.id === x.kind; })[0].label;
    var tb = 'https://tabelog.com/rst/rstsearch/?sa=' + encodeURIComponent(cityOf(t.destination)) + '&sk=' + encodeURIComponent(x.name) + (d0 ? '&svd=' + iso(d0).replace(/-/g, '') + '&svps=' + memberCount(t) : '');
    return '<li class="km1-li cand-row"><span class="cand-row__img cand-row__img--none" aria-hidden="true">' + icon('store') + '</span>' +
      '<span class="cand-row__text"><span class="cand-row__name">' + esc(x.name) + '</span><span class="cand-row__info">' + esc([kind, kmLabel(x.km), ohLabel(ohTrip(t, x.hours)), x.hours ? '営業 ' + osmHours(x.hours).slice(0, 40) + '（地図データの登録。公式で確かめる）' : ''].filter(Boolean).join(' · ')) + '</span></span>' +
      '<span class="cand-row__acts">' + mapLink(mapSearchUrl(x.name + ' ' + cityOf(t.destination)), '「' + x.name + '」を地図で開く') +
      (x.web ? '<a class="km1-btn km1-btn--sm km1-btn--subtle" href="' + esc(x.web) + '" target="_blank" rel="noopener">' + icon('globe') + '<span>公式<span class="sr">サイト（' + esc(x.name) + '）</span></span></a>' : '') +
      '<a class="km1-btn km1-btn--sm" href="' + esc(tb) + '" target="_blank" rel="noopener">' + icon('open-external') + '<span>食べログ<span class="sr">で「' + esc(x.name) + '」を探す</span></span></a>' +
      (have[x.name] ? '<span class="km1-badge km1-badge--success row-badge">行きたい所に入れた</span>' : '<button type="button" class="km1-btn km1-btn--sm" data-act="food-wish" data-i="' + st.list.indexOf(x) + '" id="food-wish-' + i + '">' + icon('add') + '<span>行きたい所に入れる<span class="sr">（' + esc(x.name) + '）</span></span></button>') + '</span></li>';
  }).join('') + '</ul>' + (list.length > shown.length ? '<button type="button" class="km1-btn cand-more" data-act="food-more">あと ' + Math.min(65, list.length - shown.length) + NB + '軒を見る</button>' : '')
    : emptyRow('この条件に合うお店は見つかりませんでした。種類を増やすか、範囲を広げます。' + (ff.lunch || ff.dinner ? '営業時間が地図データにないお店は、昼・夜の絞り込みでは出ません。' : ''));
  return h + '<p class="sec-note">お店の名前と位置は <a class="km1-link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> から集めています。登録のないお店も多く、料金や評判はこの画面では分かりません。昼（12 時）・夜（18 時半）に開いているかは地図データの営業時間から出した目安で、祝日や臨時休業は分かりません。「食べログ」を押すと、そのお店を日にちと人数を入れて探します。このサイトは食べログと提携していません。</p></section>';
}

/* 確かめた営業時間・料金を 1 行に */
function checkedLine(it){
  var a = [it.hours ? '営業 ' + it.hours : '', it.feeNote ? '料金 ' + it.feeNote : ''].filter(Boolean);
  if (!a.length) return '';
  var d = it.verifiedAt ? pd(it.verifiedAt) : null;
  return a.join(' · ') + (d ? '（' + (d.getMonth() + 1) + '/' + d.getDate() + ' に確かめた）' : '');
}
/* しおりに載せる、次の予定までの目安 */
function hopLine(t, its, i){
  var it = its[i], p = itemPos(t, it); if (!p) return '';
  for (var j = i + 1; j < its.length; j++) {
    if (its[j].cat === 'move') return '';
    var q = itemPos(t, its[j]);
    if (q) { var h = hop(p, q); return h.km < 0.15 ? '' : '次まで ' + (h.by === 'walk' ? '徒歩 約 ' + h.walk : '車・バス 約 ' + h.ride) + NB + '分（目安）'; }
    if (geoQuery(t, its[j])) return '';
  }
  return '';
}
