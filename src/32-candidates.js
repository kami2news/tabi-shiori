/* ---------- 候補：行き先が決まったら、まわりの観光地と宿を自動で出す ----------
   観光地：OpenStreetMap（位置は Nominatim、観光地は Overpass API）。キーは要らない。
   宿：楽天トラベルの空室検索 API。アプリ ID とアクセスキーが要る（RAKUTEN_APP_ID / RAKUTEN_ACCESS_KEY）。
   どちらも結果は保存せず、画面を開いている間だけ持つ。位置だけは端末に覚えておく。 */

var RAKUTEN_APP_ID = '';
var RAKUTEN_ACCESS_KEY = '';
function rakutenReady(){ return !!(RAKUTEN_APP_ID && RAKUTEN_ACCESS_KEY); }

var cand = {
  geo:{}, // 行き先の文字 → {status, lat, lng, label, error}
  spots:{key:'', status:'idle', list:[], error:''},
  hotels:{key:'', status:'idle', list:[], total:0, error:''},
  sf:{types:['sight','museum','history','shrine','park','view','spa','nature'], free:false, rainy:false, radius:3000},
  hf:{max:'', min:'', cond:[], sort:'standard', radius:'3', rooms:'1'}
};

/* ---- 行き先の位置 ---- */
var GEO_LS = 'tabi-shiori-geo';
function geoCache(){ try { return JSON.parse(localStorage.getItem(GEO_LS) || '{}'); } catch(e){ return {}; } }
function geoRemember(q, g){ try { var c = geoCache(); c[q] = g; localStorage.setItem(GEO_LS, JSON.stringify(c)); } catch(e){} }
function geoFor(q, cb, ng){
  q = String(q || '').trim(); if (!q) return;
  var g = cand.geo[q];
  if (g && g.status === 'ok') { cb(g); return; }
  if (g && g.status === 'busy') { (g.wait = g.wait || []).push([cb, ng]); return; }
  var saved = geoCache()[q];
  if (saved) { cand.geo[q] = Object.assign({status:'ok'}, saved); cb(cand.geo[q]); return; }
  cand.geo[q] = {status:'busy', wait:[[cb, ng]]};
  var fin = function(g2){ var w = cand.geo[q].wait || []; cand.geo[q] = g2; w.forEach(function(x){ if (g2.status === 'ok') x[0](g2); else if (x[1]) x[1](g2.error); }); };
  fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=ja&q=' + encodeURIComponent(q), {headers:{'Accept':'application/json'}})
    .then(function(r){ if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
    .then(function(a){
      if (!a || !a.length) { fin({status:'error', error:'「' + q + '」の場所が見つかりませんでした。「基本情報」の行き先を、市町村の名前（例：石川県金沢市）にすると見つかりやすくなります。'}); return; }
      var g2 = {status:'ok', lat:+a[0].lat, lng:+a[0].lon, label:a[0].display_name || q};
      geoRemember(q, {lat:g2.lat, lng:g2.lng, label:g2.label}); fin(g2);
    })
    .catch(function(){ fin({status:'error', error:netMsg()}); });
}
function netMsg(){
  if (store.offline || navigator.onLine === false) return 'インターネットにつながっていないので、候補を集められません。';
  if (inFrame) return 'claude.ai の中では外のデータを読み込めないことがあります。公開ページ（' + SHARE_BASE + '）で開くと候補が出ます。';
  return '候補のデータを読み込めませんでした。少し待ってから「もう一度集める」を押します。';
}
function distKm(a, b, c, d){
  var R = 6371, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r;
  var h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) * Math.sin(y / 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}
function kmLabel(km){ return km < 1 ? Math.round(km * 1000 / 10) * 10 + NB + 'm' : km.toFixed(1) + NB + 'km'; }

/* 画面を書き直す（候補の欄だけ。入力中のフォームは壊さない） */
function refreshCand(){
  var t = trip(); if (!t || ui.view !== 'trip') return;
  var a = document.activeElement, sec = a && a.closest ? a.closest('.cand') : null;
  var keep = sec ? {sec:sec.id, name:a.name, value:a.type === 'checkbox' ? a.value : null, act:a.dataset && a.dataset.act} : null;
  var s = document.getElementById('cand-spots'); if (s && ui.tab === 'wish') s.outerHTML = spotSection(t);
  var h = document.getElementById('cand-hotels'); if (h && ui.tab === 'stay') h.outerHTML = hotelSection(t);
  if (keep) {
    var root = document.getElementById(keep.sec), el = null;
    if (root && keep.name) el = $('[name="' + keep.name + '"]' + (keep.value ? '[value="' + keep.value + '"]' : ''), root);
    if (root && !el && keep.act) el = $('[data-act="' + keep.act + '"]', root);
    if (el) el.focus();
  }
}

/* ---- 観光地 ---- */
var SPOT_TYPES = [
  {id:'sight', label:'見どころ'}, {id:'museum', label:'博物館・美術館'}, {id:'history', label:'城・史跡'}, {id:'shrine', label:'寺社'},
  {id:'park', label:'公園・庭園'}, {id:'view', label:'展望・山'}, {id:'spa', label:'温泉・銭湯'}, {id:'nature', label:'海・滝'}
];
function spotType(tg){
  if (/^(museum|gallery|aquarium)$/.test(tg.tourism) || tg.amenity === 'theatre' || tg.amenity === 'arts_centre') return 'museum';
  if (tg.historic) return 'history';
  if (tg.amenity === 'place_of_worship') return 'shrine';
  if (tg.leisure === 'park' || tg.leisure === 'garden') return 'park';
  if (tg.tourism === 'viewpoint' || tg.natural === 'peak') return 'view';
  if (/^(public_bath|onsen)$/.test(tg.amenity) || tg.natural === 'hot_spring' || tg.leisure === 'sauna') return 'spa';
  if (/^(beach|waterfall|cape|bay)$/.test(tg.natural)) return 'nature';
  return 'sight';
}
function spotIndoor(tg, type){ return tg.indoor === 'yes' || type === 'museum' || (type === 'spa' && tg.natural !== 'hot_spring') || tg.tourism === 'aquarium'; }
function loadSpots(t, force){
  var dest = (t.destination || '').trim(); if (!dest) return;
  var key = dest + '|' + cand.sf.radius;
  if (!force && cand.spots.key === key && cand.spots.status !== 'idle') return;
  cand.spots = {key:key, status:'busy', step:'位置を調べています', list:[], error:'', started:Date.now()};
  refreshCand();
  geoFor(dest, function(g){
    if (cand.spots.key !== key) return;
    cand.spots.step = '観光地を集めています'; refreshCand();
    var R = cand.sf.radius, a = '(around:' + R + ',' + g.lat + ',' + g.lng + ')';
    var ql = '[out:json][timeout:25];(' +
      'nwr' + a + '["tourism"~"^(attraction|museum|gallery|viewpoint|zoo|aquarium|theme_park)$"]["name"];' +
      'nwr' + a + '["historic"~"^(castle|monument|memorial|ruins|archaeological_site|city_gate|fort)$"]["name"];' +
      'nwr' + a + '["amenity"="place_of_worship"]["name"]["wikidata"];' +
      'nwr' + a + '["leisure"~"^(park|garden)$"]["name"]["wikidata"];' +
      'nwr' + a + '["amenity"~"^(theatre|arts_centre|public_bath|onsen)$"]["name"];' +
      'nwr' + a + '["natural"~"^(peak|beach|waterfall|hot_spring)$"]["name"];' +
      ');out center tags 300;';
    fetch('https://overpass-api.de/api/interpreter', {method:'POST', body:'data=' + encodeURIComponent(ql), headers:{'Content-Type':'application/x-www-form-urlencoded'}})
      .then(function(r){ if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function(j){
        if (cand.spots.key !== key) return;
        var seen = {}, list = [];
        (j.elements || []).forEach(function(e){
          var tg = e.tags || {}, name = tg['name:ja'] || tg.name; if (!name || seen[name]) return;
          var lat = e.lat != null ? e.lat : e.center && e.center.lat, lng = e.lon != null ? e.lon : e.center && e.center.lon; if (lat == null) return;
          seen[name] = 1;
          var type = spotType(tg);
          var score = (tg.wikidata ? 3 : 0) + (tg.wikipedia ? 2 : 0) + (tg.website ? 1 : 0) + (tg['name:en'] ? 1 : 0) + (tg.tourism === 'attraction' ? 1 : 0) + (tg.heritage ? 2 : 0);
          list.push({name:name, type:type, indoor:spotIndoor(tg, type), fee:tg.fee === 'no' ? 'free' : tg.fee && tg.fee !== 'no' ? 'paid' : '', hours:tg.opening_hours || '',
            km:distKm(g.lat, g.lng, lat, lng), lat:lat, lng:lng, score:score, url:safeUrl(tg.website || '') || (tg.wikipedia && /^ja:/.test(tg.wikipedia) ? 'https://ja.wikipedia.org/wiki/' + encodeURIComponent(tg.wikipedia.slice(3)) : '')});
        });
        list.sort(function(x, y){ return y.score - x.score || x.km - y.km; });
        cand.spots.status = 'ok'; cand.spots.list = list; refreshCand();
      })
      .catch(function(){ if (cand.spots.key !== key) return; cand.spots.status = 'error'; cand.spots.error = netMsg(); refreshCand(); });
  }, function(msg){ if (cand.spots.key !== key) return; cand.spots.status = 'error'; cand.spots.error = msg; refreshCand(); });
}
function spotsFiltered(t){
  var f = cand.sf, have = {}; t.wishes.forEach(function(w){ have[w.name] = 1; });
  return cand.spots.list.filter(function(s){ return f.types.indexOf(s.type) >= 0 && (!f.free || s.fee === 'free') && (!f.rainy || s.indoor); })
    .map(function(s){ return Object.assign({have:!!have[s.name]}, s); });
}
function spotSection(t){
  var h = '<section class="sec cand" id="cand-spots" aria-labelledby="cand-spots-title">' + secHead('まわりの観光地の候補', {id:'cand-spots-title', sub:t.destination ? esc(t.destination) + 'の中心から' : ''});
  if (!t.destination) return h + emptyRow('「基本情報」で行き先を入れると、まわりの観光地の候補がここに自動で出ます。') + '</section>';
  var f = cand.sf, st = cand.spots;
  h += '<form class="cand-filter" data-form="spot-filter" aria-label="観光地の絞り込み"><fieldset class="cand-filter__group"><legend>種類</legend><div class="chip-row">' +
    SPOT_TYPES.map(function(x){ return '<label class="chip"><input type="checkbox" name="type" value="' + x.id + '"' + (f.types.indexOf(x.id) >= 0 ? ' checked' : '') + '><span>' + x.label + '</span></label>'; }).join('') + '</div></fieldset>' +
    '<div class="cand-filter__row"><label class="chip"><input type="checkbox" name="free"' + (f.free ? ' checked' : '') + '><span>無料と分かっている所だけ</span></label>' +
    '<label class="chip"><input type="checkbox" name="rainy"' + (f.rainy ? ' checked' : '') + '><span>雨の日も行ける（屋内）</span></label>' +
    '<label class="cand-filter__sel"><span>範囲</span><select class="km1-select km1-select--sm" name="radius">' + [[1500,'1.5 km'],[3000,'3 km'],[6000,'6 km'],[12000,'12 km']].map(function(o){ return '<option value="' + o[0] + '"' + (+f.radius === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div></form>';
  if (st.status === 'busy') h += candBusy(st.step, '位置を調べる → 観光地を集める → 並べる。ふつうは 5〜20 秒かかります。');
  else if (st.status === 'error') h += candError(st.error, 'spots-retry');
  else if (st.status === 'ok') {
    var list = spotsFiltered(t), shown = list.slice(0, ui.spotMore ? 60 : 12);
    h += '<p class="cand-count" role="status">' + list.length + NB + '件' + (list.length !== st.list.length ? '（全 ' + st.list.length + NB + '件から絞り込み）' : '') + '</p>';
    h += list.length ? '<ul class="km1-list km1-list--dividers cand-list">' + shown.map(function(s, i){
      var type = SPOT_TYPES.filter(function(x){ return x.id === s.type; })[0].label;
      var info = [type, kmLabel(s.km), s.fee === 'free' ? '無料' : s.fee === 'paid' ? '有料' : '料金は不明', s.indoor ? '屋内' : '', s.hours ? '営業 ' + s.hours.slice(0, 40) : ''].filter(Boolean).join(' · ');
      return '<li class="km1-li cand-row"><span class="cand-row__icon">' + icon('location') + '</span><span class="cand-row__text"><span class="cand-row__name">' + esc(s.name) + '</span><span class="cand-row__info">' + esc(info) + '</span></span>' +
        '<span class="cand-row__acts">' + mapLink(mapSearchUrl(s.name + ' ' + cityOf(t.destination)), '「' + s.name + '」を地図で開く') +
        (s.have ? '<span class="km1-badge km1-badge--success row-badge">行きたい所に入れた</span>' : '<button type="button" class="km1-btn km1-btn--sm" data-act="cand-wish" data-name="' + esc(s.name) + '" id="cand-wish-' + i + '">' + icon('add') + '<span>行きたい所に入れる<span class="sr">（' + esc(s.name) + '）</span></span></button>') + '</span></li>';
    }).join('') + '</ul>' + (list.length > shown.length ? '<button type="button" class="km1-btn cand-more" data-act="spot-more">あと ' + Math.min(48, list.length - shown.length) + NB + '件を見る</button>' : '')
      : emptyRow('この条件に合う所はありませんでした。種類を増やすか、範囲を広げます。');
    h += '<p class="sec-note">OpenStreetMap に登録された場所を、名所として知られている順（説明のページがある所が上）に並べています。営業日・料金は変わることがあるので、行く前に公式の情報で確かめます。地図データ © <a class="km1-link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></p>';
  }
  return h + '</section>';
}
function candBusy(step, steps){
  return '<div class="ask-progress" role="status"><span class="km1-spinner" aria-hidden="true"><span class="km1-spinner__ring"></span></span><div><p class="ask-progress__title">' + esc(step || '集めています') + '</p><p class="ask-progress__steps">' + esc(steps) + '</p></div></div>';
}
function candError(msg, act){
  return '<div class="km1-alert km1-alert--warning" role="alert"><span class="km1-alert__icon">' + icon('status-warning') + '</span><div class="km1-alert__body"><p class="km1-alert__text">' + esc(msg) + '</p>' +
    '<p style="margin:8px 0 0"><button type="button" class="km1-btn km1-btn--sm" data-act="' + act + '">' + icon('sync') + 'もう一度集める</button></p></div></div>';
}

/* ---- 宿（楽天トラベル） ---- */
var HOTEL_CONDS = [['breakfast','朝食つき'], ['dinner','夕食つき'], ['onsen','温泉'], ['daiyoku','大浴場'], ['kinen','禁煙ルーム']];
var jsonpN = 0;
function jsonp(url, ms){
  return new Promise(function(ok, ng){
    var name = '__tabiJsonp' + (++jsonpN), s = document.createElement('script'), done = false;
    var end = function(){ done = true; try { delete window[name]; } catch(e){ window[name] = undefined; } s.remove(); };
    window[name] = function(d){ if (done) return; end(); ok(d); };
    s.onerror = function(){ if (done) return; end(); ng(new Error('load')); };
    setTimeout(function(){ if (done) return; end(); ng(new Error('timeout')); }, ms || 20000);
    s.src = url + (url.indexOf('?') < 0 ? '?' : '&') + 'callback=' + name;
    document.head.appendChild(s);
  });
}
/* 楽天の応答（formatVersion=1）から、宿ごとの基本情報と、いちばん安い空きプランの 1 泊の合計を取り出す */
function parseRakuten(j){
  var out = [];
  (j.hotels || []).forEach(function(h){
    var parts = h.hotel || [], b = null, cheapest = 0, plan = '', meals = '';
    parts.forEach(function(p){
      if (p.hotelBasicInfo) b = p.hotelBasicInfo;
    });
    parts.forEach(function(p){
      if (!p.roomInfo) return;
      var rb = null;
      p.roomInfo.forEach(function(ri){
        if (ri.roomBasicInfo) rb = ri.roomBasicInfo;
        if (ri.dailyCharge && ri.dailyCharge.total && (!cheapest || ri.dailyCharge.total < cheapest)) {
          cheapest = ri.dailyCharge.total; plan = rb ? rb.planName : '';
          meals = rb ? [rb.withBreakfastFlag ? '朝食' : '', rb.withDinnerFlag ? '夕食' : ''].filter(Boolean).join('・') : '';
        }
      });
    });
    if (b) out.push({no:b.hotelNo, name:b.hotelName, min:b.hotelMinCharge || 0, plan:plan, planTotal:cheapest, meals:meals, review:b.reviewAverage || 0, reviews:b.reviewCount || 0,
      img:safeUrl(b.hotelThumbnailUrl || ''), url:safeUrl(b.planListUrl || b.hotelInformationUrl || ''), access:b.access || '', address:(b.address1 || '') + (b.address2 || ''), tel:b.telephoneNo || '', station:b.nearestStation || '',
      lat:b.latitude, lng:b.longitude});
  });
  return out;
}
function hotelKey(t){ var f = cand.hf; return [t.destination, t.start, t.days, memberCount(t), f.max, f.min, f.cond.join(','), f.sort, f.radius, f.rooms].join('|'); }
function loadHotels(t, force){
  var dest = (t.destination || '').trim(); if (!dest || !rakutenReady()) return;
  var key = hotelKey(t);
  if (!force && cand.hotels.key === key && cand.hotels.status !== 'idle') return;
  cand.hotels = {key:key, status:'busy', step:'位置を調べています', list:[], total:0, error:''};
  refreshCand();
  geoFor(dest, function(g){
    if (cand.hotels.key !== key) return;
    cand.hotels.step = '空いている宿を探しています'; refreshCand();
    var f = cand.hf, d0 = pd(t.start), nights = Math.max(1, t.days - 1);
    var vacant = !!(d0 && t.days > 1);
    var base = 'https://openapi.rakuten.co.jp/engine/api/Travel/' + (vacant ? 'VacantHotelSearch/20170426' : 'SimpleHotelSearch/20260731');
    var p = {applicationId:RAKUTEN_APP_ID, accessKey:RAKUTEN_ACCESS_KEY, format:'json', latitude:g.lat.toFixed(6), longitude:g.lng.toFixed(6), datumType:1, searchRadius:f.radius, hits:30, sort:f.sort, responseType:'small'};
    if (vacant) {
      p.checkinDate = iso(d0); p.checkoutDate = iso(addDays(d0, nights)); p.adultNum = Math.min(10, memberCount(t)); p.roomNum = f.rooms;
      if (f.max) p.maxCharge = f.max; if (f.min) p.minCharge = f.min;
      if (f.cond.length) p.squeezeCondition = f.cond.join(',');
    } else {
      var sc = f.cond.filter(function(c){ return c !== 'breakfast' && c !== 'dinner'; });
      if (sc.length) p.squeezeCondition = sc.join(',');
    }
    var url = base + '?' + Object.keys(p).map(function(k){ return k + '=' + encodeURIComponent(p[k]); }).join('&');
    jsonp(url, 20000).then(function(j){
      if (cand.hotels.key !== key) return;
      if (j && j.error) {
        cand.hotels.status = j.error === 'not_found' ? 'ok' : 'error';
        cand.hotels.error = j.error === 'not_found' ? '' : '楽天トラベルから「' + (j.error_description || j.error) + '」と返ってきました。';
        cand.hotels.list = []; refreshCand(); return;
      }
      var list = parseRakuten(j);
      if (f.max) list = list.filter(function(x){ return !(x.planTotal || x.min) || (x.planTotal || x.min) <= +f.max * (vacant ? +f.rooms : 1); });
      if (f.min) list = list.filter(function(x){ return (x.planTotal || x.min) >= +f.min; });
      cand.hotels.status = 'ok'; cand.hotels.list = list; cand.hotels.vacant = vacant; cand.hotels.total = j.pagingInfo ? j.pagingInfo.recordCount : list.length; refreshCand();
    }, function(){
      if (cand.hotels.key !== key) return;
      cand.hotels.status = 'error'; cand.hotels.error = inFrame ? netMsg() : '楽天トラベルから空室を読み込めませんでした。条件が合う宿がないか、混み合っています。少し待ってから「もう一度集める」を押します。'; refreshCand();
    });
  }, function(msg){ if (cand.hotels.key !== key) return; cand.hotels.status = 'error'; cand.hotels.error = msg; refreshCand(); });
}
/* 開いているタブに合わせて候補を集め始める */
function kickCand(){
  var t = trip(); if (!t || ui.view !== 'trip' || store.readOnly) return;
  if (ui.tab === 'wish') loadSpots(t);
  if (ui.tab === 'stay') loadHotels(t);
}
function hotelSection(t){
  var h = '<section class="sec cand" id="cand-hotels" aria-labelledby="cand-hotels-title">' + secHead('宿の候補', {id:'cand-hotels-title', sub:t.days > 1 && pd(t.start) ? md(pd(t.start)) + 'から ' + (t.days - 1) + NB + '泊・' + memberCount(t) + NB + '人' : ''});
  if (!t.destination) return h + emptyRow('「基本情報」で行き先を入れると、空いている宿の候補がここに出ます。') + '</section>';
  if (!rakutenReady()) return h + '<p class="sec-note">宿の候補をこの画面に出す準備（楽天トラベルの API キー）がまだです。それまでは下の予約サイトのボタンで、条件を入れて探せます。</p></section>';
  var f = cand.hf, st = cand.hotels, budgetHint = t.budgetLimit && t.days > 1 ? '予算の上限は 1 人 ' + yen(t.budgetLimit) + '。宿に半分使うなら、1 泊 1 室あたり ' + yen(Math.round(t.budgetLimit / 2 / (t.days - 1) * memberCount(t) / Math.max(1, +f.rooms) / 1000) * 1000) + 'が目安です。' : '';
  h += '<form class="cand-filter" data-form="hotel-filter" aria-label="宿の絞り込み"><div class="cand-filter__row">' +
    '<label class="cand-filter__sel"><span>1 泊 1 室の上限</span><select class="km1-select km1-select--sm" name="max">' + [['', '決めない'], [8000,'8,000 円'], [12000,'12,000 円'], [18000,'18,000 円'], [25000,'25,000 円'], [35000,'35,000 円'], [50000,'50,000 円']].map(function(o){ return '<option value="' + o[0] + '"' + (String(f.max) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>下限</span><select class="km1-select km1-select--sm" name="min">' + [['', '決めない'], [5000,'5,000 円'], [10000,'10,000 円'], [20000,'20,000 円'], [30000,'30,000 円']].map(function(o){ return '<option value="' + o[0] + '"' + (String(f.min) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>部屋数</span><select class="km1-select km1-select--sm" name="rooms">' + [1,2,3,4,5].map(function(n){ return '<option value="' + n + '"' + (+f.rooms === n ? ' selected' : '') + '>' + n + NB + '室</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>範囲</span><select class="km1-select km1-select--sm" name="radius">' + [['1','1 km'],['2','2 km'],['3','3 km']].map(function(o){ return '<option value="' + o[0] + '"' + (f.radius === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>並び順</span><select class="km1-select km1-select--sm" name="sort">' + [['standard','おすすめ順'], ['+roomCharge','安い順'], ['-roomCharge','高い順']].map(function(o){ return '<option value="' + o[0] + '"' + (f.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div>' +
    '<fieldset class="cand-filter__group"><legend>条件</legend><div class="chip-row">' + HOTEL_CONDS.map(function(c){ return '<label class="chip"><input type="checkbox" name="cond" value="' + c[0] + '"' + (f.cond.indexOf(c[0]) >= 0 ? ' checked' : '') + '><span>' + c[1] + '</span></label>'; }).join('') + '</div></fieldset></form>' +
    (budgetHint ? '<p class="sec-note">' + esc(budgetHint) + '</p>' : '');
  if (st.status === 'busy') h += candBusy(st.step, '位置を調べる → 空室を探す → 並べる。ふつうは 3〜15 秒かかります。');
  else if (st.status === 'error') h += candError(st.error, 'hotels-retry');
  else if (st.status === 'ok') {
    h += '<p class="cand-count" role="status">' + st.list.length + NB + '件' + (st.vacant ? '（この日程で空室あり）' : '（日にちが未定なので、空きは確かめていません）') + '</p>';
    h += st.list.length ? '<ul class="hotel-list">' + st.list.map(function(x, i){
      var price = x.planTotal ? yen(x.planTotal) + '〜<small>（1 泊・' + f.rooms + NB + '室の合計）</small>' : x.min ? yen(x.min) + '〜<small>（1 泊 1 室の目安）</small>' : '料金は開いた先で';
      var reg = t.stays.some(function(s){ return s.name === x.name; });
      return '<li class="hotel">' + (x.img ? '<img class="hotel__img" src="' + esc(x.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<span class="hotel__img hotel__img--none" aria-hidden="true">' + icon('building', {size:24}) + '</span>') +
        '<div class="hotel__body"><p class="hotel__name">' + esc(x.name) + '</p>' +
        '<p class="hotel__price num">' + price + '</p>' +
        '<p class="hotel__info">' + esc([x.review ? '★ ' + (+x.review).toFixed(1) + '（' + x.reviews + NB + '件）' : '', x.meals ? x.meals + 'つきのプランあり' : '', x.station ? x.station + '駅の近く' : ''].filter(Boolean).join(' · ')) + '</p>' +
        (x.plan ? '<p class="hotel__plan">' + esc(x.plan.slice(0, 60)) + '</p>' : '') + '</div>' +
        '<div class="hotel__acts">' + (x.url ? '<a class="km1-btn km1-btn--sm" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + icon('open-external') + '楽天トラベルで見る</a>' : '') +
        (reg ? '<span class="km1-badge km1-badge--success row-badge">宿に入れた</span>' : '<button type="button" class="km1-btn km1-btn--sm" data-act="cand-stay" data-i="' + i + '" id="cand-stay-' + i + '">' + icon('add') + '<span>宿に入れる<span class="sr">（' + esc(x.name) + '）</span></span></button>') + '</div></li>';
    }).join('') + '</ul>' : emptyRow('この条件で空いている宿は見つかりませんでした。上限を上げるか、条件を減らすか、範囲を広げます。');
    h += '<p class="sec-note">楽天トラベルの空室と料金を、開いた時点で調べています。予約の前に、楽天トラベルのページで料金と条件を確かめます。<a class="km1-link" href="https://webservice.rakuten.co.jp/" target="_blank" rel="noopener">Supported by Rakuten Developers</a></p>';
  }
  return h + '</section>';
}

/* 行き先が決まったら、候補を集め始めて知らせる */
function candNotice(t){
  loadSpots(t);
  toast('「' + t.destination + '」のまわりの観光地' + (rakutenReady() ? 'と空いている宿' : '') + 'の候補を集めています。', {action:'候補を見る', onAction:function(){ focusAfter = '#cand-spots-title'; go('#trip-' + t.id + '-wish'); }});
}
