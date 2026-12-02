/* ---------- 候補：行き先が決まったら、まわりの観光地と宿を自動で出す ----------
   観光地：Wikipedia の位置検索（行き先の位置は OpenStreetMap の Nominatim）。キーは要らない。
   宿：楽天トラベルの空室検索 API。アプリ ID とアクセスキーが要る（RAKUTEN_APP_ID / RAKUTEN_ACCESS_KEY）。
   どちらも結果は保存せず、画面を開いている間だけ持つ。位置だけは端末に覚えておく。 */

var RAKUTEN_APP_ID = '';
var RAKUTEN_ACCESS_KEY = '';
function rakutenReady(){ return !!(RAKUTEN_APP_ID && RAKUTEN_ACCESS_KEY); }

var cand = {
  geo:{}, // 行き先の文字 → {status, lat, lng, label, error}
  spots:{key:'', status:'idle', list:[], error:''},
  hotels:{key:'', status:'idle', list:[], total:0, error:''},
  sf:{types:['sight','museum','history','shrine','park','view','spa','nature','event'], rainy:false, official:false, radius:3000, sort:'famous'},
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

/* ---- 観光地（Wikipedia の位置検索） ----
   OpenStreetMap の Overpass API は公開サーバーが混みやすく、30 秒以上かかったり 504 で失敗したりした。
   Wikipedia の位置検索は 1〜2 秒で返り、記事がある所＝ある程度知られた所なので、候補の質もよい。
   種類は記事の短い説明（例：「石川県金沢市にある庭園」）から見分け、駅・学校・役所などは除く。 */
var SPOT_TYPES = [
  {id:'sight', label:'街並み・市場'}, {id:'museum', label:'博物館・美術館'}, {id:'history', label:'城・史跡'}, {id:'shrine', label:'寺社'},
  {id:'park', label:'公園・庭園'}, {id:'view', label:'山・展望'}, {id:'spa', label:'温泉'}, {id:'nature', label:'海・滝・湖'}, {id:'event', label:'祭り・行事'}
];
var SPOT_RULES = [
  ['event', /祭$|祭り|まつり|祭礼|花火大会|神事|行事|例大祭|火祭/],
  ['museum', /美術館|博物館|資料館|記念館|文学館|水族館|科学館|ミュージアム|能楽堂|劇場|工芸館|ギャラリー|館$|館 /],
  ['shrine', /神社|寺院|寺$|寺\b|仏閣|大社|八幡宮|天満宮|教会|聖堂|稲荷/],
  ['park', /庭園|公園|植物園|緑地/],
  ['history', /城|史跡|武家屋敷|歴史的建造物|古墳|遺跡|文化財|旧.{1,8}邸|町家|関所|宿場|藩/],
  ['spa', /温泉|銭湯|浴場/],
  ['view', /山$|山\b|展望|タワー|峠|岬|高原/],
  ['nature', /滝|海岸|浜|湖|渓谷|峡|島$|砂丘|湿原/],
  ['sight', /市場|茶屋街|茶屋|街並み|町並み|商店街|観光|名所|横丁|動物園|遊園地|テーマパーク|伝統的建造物群|保存地区|芸術村/]
];
var SPOT_NOT = /駅|学校|高校|中学|小学|大学|幼稚園|保育|病院|警察|消防|裁判所|検察|庁|放送|ラジオ|テレビ|新聞|銀行|信用|会社|企業|ホテル|旅館|路線|道路|国道|県道|かつて|廃止|選挙|政党|団体|人物|事務所|発電|工場|ビル|マンション|郵便|図書館|体育館|スタジアム|競技場|ホール|商業施設|百貨店|墓|碑|会館|公民館|村$/;
function spotType(title, desc){
  var s = (desc || '') + ' ' + title;
  if (SPOT_NOT.test(desc || '') || SPOT_NOT.test(title.replace(/[（(].*$/, ''))) return '';
  for (var i = 0; i < SPOT_RULES.length; i++) if (SPOT_RULES[i][1].test(s)) return SPOT_RULES[i][0];
  return '';
}
function spotIndoor(type){ return type === 'museum' || type === 'spa'; }
var spotCache = {};
function loadSpots(t, force){
  var dest = (t.destination || '').trim(); if (!dest) return;
  var key = dest + '|' + cand.sf.radius;
  if (!force && cand.spots.key === key && cand.spots.status !== 'idle') return;
  if (!force && spotCache[key]) { cand.spots = {key:key, status:'ok', list:spotCache[key], error:''}; refreshCand(); return; }
  cand.spots = {key:key, status:'busy', step:'位置を調べています', list:[], error:''};
  refreshCand();
  geoFor(dest, function(g){
    if (cand.spots.key !== key) return;
    cand.spots.step = '観光地を集めています'; refreshCand();
    var url = 'https://ja.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=geosearch' +
      '&ggscoord=' + g.lat.toFixed(5) + '|' + g.lng.toFixed(5) + '&ggsradius=' + Math.min(10000, cand.sf.radius) + '&ggslimit=300' +
      '&prop=description|pageimages|coordinates|info|pageprops&ppprop=wikibase_item&piprop=thumbnail|name&pithumbsize=160&pilimit=300&colimit=300';
    var ctl = new AbortController(), to = setTimeout(function(){ ctl.abort(); }, 20000);
    fetch(url, {signal:ctl.signal, headers:{'Api-User-Agent':WIKI_UA}})
      .then(function(r){ if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function(j){
        clearTimeout(to);
        if (cand.spots.key !== key) return;
        var list = [];
        ((j.query && j.query.pages) || []).forEach(function(p){
          var type = spotType(p.title, p.description); if (!type) return;
          var c = (p.coordinates || [])[0]; if (!c) return;
          var km = distKm(g.lat, g.lng, c.lat, c.lon);
          list.push({name:p.title.replace(/ \(.*\)$/, ''), desc:p.description || '', type:type, indoor:spotIndoor(type), km:km, len:p.length || 0, lat:c.lat, lng:c.lon,
            img:'', thumb:p.thumbnail ? safeUrl(p.thumbnail.source) : '', file:p.pageimage || '', credit:null, url:'https://ja.wikipedia.org/wiki/' + encodeURIComponent(p.title.replace(/ /g, '_')), qid:(p.pageprops && p.pageprops.wikibase_item) || '', web:'', heritage:[],
            score:Math.log(1 + (p.length || 0)) - km * 0.15});
        });
        list.sort(function(x, y){ return y.score - x.score; });
        spotCache[key] = list;
        cand.spots.status = 'ok'; cand.spots.list = list; cand.spots.trace = 'busy'; refreshCand();
        traceSources(list, key); creditPhotos(list, key);
      })
      .catch(function(){ clearTimeout(to); if (cand.spots.key !== key) return; cand.spots.status = 'error'; cand.spots.error = netMsg(); refreshCand(); });
  }, function(msg){ if (cand.spots.key !== key) return; cand.spots.status = 'error'; cand.spots.error = msg; refreshCand(); });
}
/* 出典をたどる：Wikipedia の記事から Wikidata へ進み、公式サイト（P856）と文化財の指定（P1435）を取る。
   公式サイトの中身はブラウザから読めない（ほかのサイトの読み取りは止められている）ので、リンクとして見せ、
   営業日・料金はそこで確かめてもらう。 */
function wdValue(c){ return c && c.mainsnak && c.mainsnak.datavalue ? c.mainsnak.datavalue.value : null; }
function pickWeb(cl){
  var ws = (cl.P856 || []).filter(function(c){ return c.rank !== 'deprecated'; });
  var ja = ws.filter(function(c){ var q = c.qualifiers && c.qualifiers.P407; return q && q.some(function(x){ return x.datavalue && x.datavalue.value.id === 'Q5287'; }); });
  var v = wdValue((ja.length ? ja : ws.filter(function(c){ return c.rank === 'preferred'; }).concat(ws))[0]);
  return v ? String(v).replace(/^http:\/\//, 'https://') : '';
}
/* 写真は Wikimedia Commons などの自由なライセンスでも、作者とライセンスの表示が条件になっていることが多い。
   写真ごとに作者・ライセンスを取り、表示できたものだけを出す（取れない写真や自由でない写真は出さない）。 */
var WIKI_UA = 'tabi-shiori/1.0 (https://github.com/kami2news/tabi-shiori)';
function stripHtml(s){ var d = document.createElement('div'); d.innerHTML = String(s || ''); return (d.textContent || '').replace(/\s+/g, ' ').trim(); }
function creditPhotos(list, key){
  var withFile = list.filter(function(s){ return s.file && s.thumb; }).slice(0, 100), byFile = {};
  withFile.forEach(function(s){ (byFile[s.file.replace(/_/g, ' ')] = byFile[s.file.replace(/_/g, ' ')] || []).push(s); });
  var files = Object.keys(byFile), chunks = [];
  for (var i = 0; i < files.length; i += 50) chunks.push(files.slice(i, i + 50));
  Promise.all(chunks.map(function(ch){
    return fetch('https://ja.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=imageinfo&iiprop=extmetadata|url&iiextmetadatafilter=Artist|LicenseShortName|LicenseUrl|NonFree|AttributionRequired|Attribution&titles=' + ch.map(function(f){ return encodeURIComponent('File:' + f); }).join('|'), {headers:{'Api-User-Agent':WIKI_UA}})
      .then(function(r){ return r.json(); });
  })).then(function(rs){
    rs.forEach(function(r){ ((r.query && r.query.pages) || []).forEach(function(pg){
      var ii = (pg.imageinfo || [])[0]; if (!ii) return;
      var m = ii.extmetadata || {}, val = function(k){ return m[k] ? stripHtml(m[k].value) : ''; };
      if (val('NonFree') === 'true' || !val('LicenseShortName')) return;
      var cr = {artist:val('Attribution') || val('Artist') || '作者不明', license:val('LicenseShortName'), licenseUrl:safeUrl(val('LicenseUrl').replace(/^\/\//, 'https://')), page:safeUrl(ii.descriptionurl || '')};
      (byFile[pg.title.replace(/^(File|ファイル):/, '')] || []).forEach(function(s){ s.credit = cr; s.img = s.thumb; });
    }); });
    if (cand.spots.key === key) refreshCand();
  }).catch(function(){});
}
function traceSources(list, key){
  var ids = list.map(function(s){ return s.qid; }).filter(Boolean), byQ = {}, heri = {};
  list.forEach(function(s){ if (s.qid) byQ[s.qid] = s; });
  var chunks = []; for (var i = 0; i < ids.length && i < 250; i += 50) chunks.push(ids.slice(i, i + 50));
  var api = 'https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&';
  Promise.all(chunks.map(function(ch){ return fetch(api + 'props=claims&ids=' + ch.join('|'), {headers:{'Api-User-Agent':WIKI_UA}}).then(function(r){ return r.json(); }); }))
    .then(function(rs){
      rs.forEach(function(r){ Object.keys(r.entities || {}).forEach(function(q){
        var s = byQ[q], cl = (r.entities[q] || {}).claims || {}; if (!s) return;
        s.web = safeUrl(pickWeb(cl));
        s.heritageIds = (cl.P1435 || []).map(function(c){ var v = wdValue(c); return v && v.id; }).filter(Boolean);
        s.heritageIds.forEach(function(h){ heri[h] = 1; });
      }); });
      var hs = Object.keys(heri);
      return hs.length ? fetch(api + 'props=labels&languages=ja&ids=' + hs.slice(0, 50).join('|')).then(function(r){ return r.json(); }) : {entities:{}};
    })
    .then(function(r){
      list.forEach(function(s){
        s.heritage = (s.heritageIds || []).map(function(h){ var e = r.entities && r.entities[h]; return e && e.labels && e.labels.ja ? e.labels.ja.value : ''; }).filter(Boolean);
        if (s.heritage.length) s.score += 1.5;
        if (s.web) s.score += 0.5;
      });
      list.sort(function(x, y){ return y.score - x.score; });
      if (cand.spots.key === key) { cand.spots.trace = 'ok'; refreshCand(); }
    })
    .catch(function(){ if (cand.spots.key === key) { cand.spots.trace = 'error'; refreshCand(); } });
}
function spotsFiltered(t){
  var f = cand.sf, have = {}; t.wishes.forEach(function(w){ have[w.name] = 1; });
  var l = cand.spots.list.filter(function(s){ return f.types.indexOf(s.type) >= 0 && (!f.rainy || s.indoor) && (!f.official || s.web); })
    .map(function(s){ return Object.assign({have:!!have[s.name]}, s); });
  if (f.sort === 'near') l.sort(function(a, b){ return a.km - b.km; });
  return l;
}
function spotSection(t){
  var h = '<section class="sec cand" id="cand-spots" aria-labelledby="cand-spots-title">' + secHead('まわりの観光地の候補', {id:'cand-spots-title', sub:t.destination ? esc(t.destination) + 'の中心から' : ''});
  if (!t.destination) return h + emptyRow('「基本情報」で行き先を入れると、まわりの観光地の候補がここに自動で出ます。') + '</section>';
  var f = cand.sf, st = cand.spots;
  h += '<form class="cand-filter" data-form="spot-filter" aria-label="観光地の絞り込み"><fieldset class="cand-filter__group"><legend>種類</legend><div class="chip-row">' +
    SPOT_TYPES.map(function(x){ return '<label class="chip"><input type="checkbox" name="type" value="' + x.id + '"' + (f.types.indexOf(x.id) >= 0 ? ' checked' : '') + '><span>' + x.label + '</span></label>'; }).join('') + '</div></fieldset>' +
    '<div class="cand-filter__row"><label class="chip"><input type="checkbox" name="rainy"' + (f.rainy ? ' checked' : '') + '><span>雨の日も行ける（屋内）</span></label>' +
    '<label class="chip"><input type="checkbox" name="official"' + (f.official ? ' checked' : '') + '><span>公式サイトで確かめられる所だけ</span></label>' +
    '<label class="cand-filter__sel"><span>範囲</span><select class="km1-select km1-select--sm" name="radius">' + [[1500,'1.5 km'],[3000,'3 km'],[6000,'6 km'],[10000,'10 km']].map(function(o){ return '<option value="' + o[0] + '"' + (+f.radius === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>並び順</span><select class="km1-select km1-select--sm" name="sort">' + [['famous','よく知られた順'],['near','近い順']].map(function(o){ return '<option value="' + o[0] + '"' + ((f.sort || 'famous') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div></form>';
  if (st.status === 'busy') h += candBusy(st.step, '位置を調べる → 観光地を集める → 並べる。ふつうは 2〜5 秒かかります。');
  else if (st.status === 'error') h += candError(st.error, 'spots-retry');
  else if (st.status === 'ok') {
    var list = spotsFiltered(t), shown = list.slice(0, ui.spotMore ? 80 : 12);
    h += '<p class="cand-count" role="status">' + list.length + NB + '件' + (list.length !== st.list.length ? '（全 ' + st.list.length + NB + '件から絞り込み）' : '') + '</p>';
    h += list.length ? '<ul class="km1-list km1-list--dividers cand-list">' + shown.map(function(s, i){
      var type = SPOT_TYPES.filter(function(x){ return x.id === s.type; })[0].label;
      var info = [type, kmLabel(s.km), s.indoor ? '屋内' : '', s.desc, s.type === 'event' ? '開催日は公式で確かめます' : ''].filter(Boolean).join(' · ');
      var src = '<span class="cand-src">出典：<a class="km1-link" href="' + esc(s.url) + '" target="_blank" rel="noopener">Wikipedia</a>' +
        (s.web ? ' → <a class="km1-link" href="' + esc(s.web) + '" target="_blank" rel="noopener">公式サイト（' + esc(s.web.replace(/^https:\/\/(www\.)?/, '').split('/')[0]) + '）</a>' : st.trace === 'busy' ? ' → 公式サイトをたどっています' : ' → 公式サイトは見つかりませんでした') + '</span>' +
        (s.credit ? '<span class="cand-src">写真：<a class="km1-link" href="' + esc(s.credit.page) + '" target="_blank" rel="noopener">' + esc(s.credit.artist.slice(0, 40)) + '</a>（' + (s.credit.licenseUrl ? '<a class="km1-link" href="' + esc(s.credit.licenseUrl) + '" target="_blank" rel="noopener">' + esc(s.credit.license) + '</a>' : esc(s.credit.license)) + '）</span>' : '');
      return '<li class="km1-li cand-row">' + (s.img && s.credit ? '<img class="cand-row__img" src="' + esc(s.img) + '" alt="" loading="lazy">' : '<span class="cand-row__img cand-row__img--none" aria-hidden="true">' + icon('location') + '</span>') +
        '<span class="cand-row__text"><span class="cand-row__name">' + esc(s.name) + (s.heritage || []).slice(0, 2).map(function(x){ return '<span class="km1-badge km1-badge--outline row-badge">' + esc(x) + '</span>'; }).join('') + '</span><span class="cand-row__info">' + esc(info) + '</span>' + src + '</span>' +
        '<span class="cand-row__acts">' + mapLink(mapSearchUrl(s.name + ' ' + cityOf(t.destination)), '「' + s.name + '」を地図で開く') +
        (s.have ? '<span class="km1-badge km1-badge--success row-badge">行きたい所に入れた</span>' : '<button type="button" class="km1-btn km1-btn--sm" data-act="cand-wish" data-name="' + esc(s.name) + '" id="cand-wish-' + i + '">' + icon('add') + '<span>行きたい所に入れる<span class="sr">（' + esc(s.name) + '）</span></span></button>') + '</span></li>';
    }).join('') + '</ul>' + (list.length > shown.length ? '<button type="button" class="km1-btn cand-more" data-act="spot-more">あと ' + Math.min(68, list.length - shown.length) + NB + '件を見る</button>' : '')
      : emptyRow('この条件に合う所はありませんでした。種類を増やすか、範囲を広げます。');
    h += '<p class="sec-note">Wikipedia に記事がある場所を、記事の詳しさ・文化財の指定・近さから「よく知られた順」に並べています。Wikipedia は入口として使い、記事に結びついた Wikidata から公式サイトと文化財の指定までたどっています。営業日・料金は公式サイトで確かめます。日程に入れた予定は、確かめるまで「未確認」と出ます。説明は <a class="km1-link" href="https://ja.wikipedia.org/" target="_blank" rel="noopener">Wikipedia</a>・Wikidata、写真は Wikimedia Commons など（写真ごとに作者とライセンスを表示。表示できない写真は出しません）、位置は <a class="km1-link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> から。</p>';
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
  if (ui.tab === 'wish') { loadSpots(t); loadEvents(t); }
  if (ui.tab === 'schedule' || ui.tab === 'recommend') loadWeather(t);
  if (ui.tab === 'recommend') loadEvents(t);
  if (ui.tab === 'stay') { if (rakutenReady()) loadHotels(t); else loadOsmHotels(t, false, true); }
}
function hotelSection(t){
  var h = '<section class="sec cand" id="cand-hotels" aria-labelledby="cand-hotels-title">' + secHead('宿の候補', {id:'cand-hotels-title', sub:t.days > 1 && pd(t.start) ? md(pd(t.start)) + 'から ' + (t.days - 1) + NB + '泊・' + memberCount(t) + NB + '人' : ''});
  if (!t.destination) return h + emptyRow('「基本情報」で行き先を入れると、空いている宿の候補がここに出ます。') + '</section>';
  if (!rakutenReady()) return h + osmHotelBody(t) + '</section>';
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
  toast('「' + t.destination + '」のまわりの観光地と宿の候補を集めています。', {action:'候補を見る', onAction:function(){ focusAfter = '#cand-spots-title'; go('#trip-' + t.id + '-wish'); }});
}

/* ---- 宿（キーなし：OpenStreetMap の宿の一覧） ----
   料金と空室は分からない。宿の種類から価格帯の目安を出し、料金と空室は宿ごとに予約サイトで確かめる。
   Nominatim の利用規約（1 秒に 1 回まで）に合わせて、3 つの検索を 1.1 秒ずつ空けて送る。 */
var OSM_HOTEL_KINDS = [
  {id:'business', label:'ビジネスホテル', tier:2}, {id:'hotel', label:'ホテル', tier:3}, {id:'ryokan', label:'旅館', tier:4},
  {id:'cheap', label:'ゲストハウス・ホステル', tier:1}
];
var TIER_LABEL = {1:'安め（相部屋・素泊まりが多い）', 2:'ふつう', 3:'ふつう〜高め', 4:'高め（食事つきが多い）', 5:'高め'};
var BUSINESS_RE = /東横|toyoko|アパホテル|apa hotel|ルートイン|route.?inn|ドーミー|dormy|スーパーホテル|super hotel|コンフォート|comfort|ロイネット|roynet|ベッセル|vessel|ホテルウィング|hotel wing|リッチモンド|richmond|ダイワ|サンルート|sunroute|ヴィアイン|via inn|ユニゾ|unizo|相鉄フレッサ|sotetsu fresa|ホテルマイステイズ|mystays|ビジネス|business|イン$|inn$/i;
var RYOKAN_RE = /旅館|ryokan|御宿|お宿|の宿|荘$|亭$|楼$|屋$|ya$/i;
var osmHotels = {key:'', status:'idle', list:[], error:''};
var ohf = {kinds:['business','hotel','ryokan','cheap'], tier:'5', radius:'2', sort:'near'};
function osmHotelKind(x){
  var nm = (x.name || '') + ' ' + ((x.extratags && x.extratags['name:en']) || '');
  if (x.type === 'hostel' || x.type === 'guest_house') return 'cheap';
  if ((x.extratags && x.extratags.hotel === 'ryokan') || RYOKAN_RE.test(nm)) return 'ryokan';
  if (BUSINESS_RE.test(nm)) return 'business';
  return 'hotel';
}
/* Nominatim は「範囲の中の場所をまとめて取る使い方」を嫌うので、自動では送らず、押したときだけ集める。
   同じ条件は 7 日間この端末に覚えておき、同じ問い合わせをくり返さない。 */
var OSMH_LS = 'tabi-shiori-osm-hotels';
function osmHotelCache(key, v){
  try {
    var c = JSON.parse(localStorage.getItem(OSMH_LS) || '{}'), now = Date.now();
    Object.keys(c).forEach(function(k){ if (now - c[k].at > 7 * 864e5) delete c[k]; });
    if (v) { c[key] = {at:now, list:v}; localStorage.setItem(OSMH_LS, JSON.stringify(c)); return v; }
    return c[key] ? c[key].list : null;
  } catch(e){ return null; }
}
function loadOsmHotels(t, force, auto){
  var dest = (t.destination || '').trim(); if (!dest) return;
  var key = dest + '|' + ohf.radius;
  if (!force && osmHotels.key === key && osmHotels.status !== 'idle') return;
  var cached = !force && osmHotelCache(key);
  if (cached) { osmHotels = {key:key, status:'ok', list:cached, error:'', cached:true}; refreshCand(); return; }
  if (auto) { if (osmHotels.key !== key) { osmHotels = {key:key, status:'idle', list:[], error:''}; refreshCand(); } return; }
  osmHotels = {key:key, status:'busy', step:'位置を調べています', list:[], error:''};
  refreshCand();
  geoFor(dest, function(g){
    if (osmHotels.key !== key) return;
    var dLat = (+ohf.radius) / 111, dLng = (+ohf.radius) / (111 * Math.cos(g.lat * Math.PI / 180));
    var vb = [(g.lng - dLng).toFixed(5), (g.lat + dLat).toFixed(5), (g.lng + dLng).toFixed(5), (g.lat - dLat).toFixed(5)].join(',');
    var qs = [['hotel', 'ホテルと旅館'], ['guest house', 'ゲストハウス'], ['hostel', 'ホステル']], seen = {}, list = [], i = 0;
    var next = function(){
      if (osmHotels.key !== key) return;
      if (i >= qs.length) {
        osmHotels.status = 'ok'; osmHotels.list = list; osmHotelCache(key, list); refreshCand(); return;
      }
      var q = qs[i++];
      osmHotels.step = q[1] + 'を探しています（' + i + '/' + qs.length + '）'; refreshCand();
      fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&extratags=1&accept-language=ja&limit=40&bounded=1&viewbox=' + vb + '&q=' + encodeURIComponent(q[0]))
        .then(function(r){ if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
        .then(function(a){
          (a || []).forEach(function(x){
            if (!x.name || seen[x.osm_type + x.osm_id] || !/^(hotel|guest_house|hostel|motel|apartment)$/.test(x.type)) return;
            seen[x.osm_type + x.osm_id] = 1;
            var e = x.extratags || {}, kind = osmHotelKind(x), stars = parseInt(e.stars, 10) || 0;
            var tier = OSM_HOTEL_KINDS.filter(function(k){ return k.id === kind; })[0].tier;
            if (stars >= 4) tier = 5; else if (stars && stars <= 2 && tier > 2) tier = 2;
            list.push({name:x.name, kind:kind, tier:tier, stars:stars, lat:+x.lat, lng:+x.lon, km:distKm(g.lat, g.lng, +x.lat, +x.lon), web:safeUrl(e.website || e['contact:website'] || ''), tel:e.phone || e['contact:phone'] || '',
              address:(x.display_name || '').split(',').slice(0, 3).join(' ')});
          });
          setTimeout(next, 1100);
        })
        .catch(function(){ if (osmHotels.key !== key) return; osmHotels.status = 'error'; osmHotels.error = netMsg(); refreshCand(); });
    };
    next();
  }, function(msg){ if (osmHotels.key !== key) return; osmHotels.status = 'error'; osmHotels.error = msg; refreshCand(); });
}
function osmHotelBody(t){
  var st = osmHotels, h = '';
  h += '<form class="cand-filter" data-form="osm-hotel-filter" aria-label="宿の絞り込み"><fieldset class="cand-filter__group"><legend>種類</legend><div class="chip-row">' +
    OSM_HOTEL_KINDS.map(function(k){ return '<label class="chip"><input type="checkbox" name="kind" value="' + k.id + '"' + (ohf.kinds.indexOf(k.id) >= 0 ? ' checked' : '') + '><span>' + k.label + '</span></label>'; }).join('') + '</div></fieldset>' +
    '<div class="cand-filter__row"><label class="cand-filter__sel"><span>価格帯の目安</span><select class="km1-select km1-select--sm" name="tier">' +
    [['1','安めだけ'], ['2','ふつうまで'], ['3','ふつう〜高めまで'], ['5','決めない']].map(function(o){ return '<option value="' + o[0] + '"' + (ohf.tier === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>範囲</span><select class="km1-select km1-select--sm" name="radius">' + [['1','1 km'],['2','2 km'],['4','4 km']].map(function(o){ return '<option value="' + o[0] + '"' + (ohf.radius === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>並び順</span><select class="km1-select km1-select--sm" name="sort">' + [['near','近い順'], ['cheap','安そうな順']].map(function(o){ return '<option value="' + o[0] + '"' + (ohf.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div></form>';
  if (t.budgetLimit && t.days > 1) h += '<p class="sec-note">予算の上限は 1 人 ' + yen(t.budgetLimit) + '。宿に半分使うなら、1 人 1 泊 ' + yen(Math.round(t.budgetLimit / 2 / (t.days - 1) / 500) * 500) + 'くらいまでが目安です。</p>';
  if (st.status === 'busy') return h + candBusy(st.step, '位置を調べる → ホテルと旅館・ゲストハウス・ホステルの順に探す。地図データの決まりで 1 秒ずつ空けるので、5 秒ほどかかります。');
  if (st.status === 'error') return h + candError(st.error, 'osm-hotels-retry');
  if (st.status !== 'ok') return h + '<p class="cand-go"><button type="button" class="km1-btn km1-btn--primary" data-act="osm-hotels-go" id="osm-hotels-go">' + icon('search') + 'まわりの宿を集める</button><span class="sec-note">地図データ（OpenStreetMap）から、ホテル・旅館・ゲストハウス・ホステルを集めます。5 秒ほどかかります。</span></p>';
  var list = st.list.filter(function(x){ return ohf.kinds.indexOf(x.kind) >= 0 && x.tier <= +ohf.tier && x.km <= +ohf.radius; });
  list.sort(ohf.sort === 'cheap' ? function(a, b){ return a.tier - b.tier || a.km - b.km; } : function(a, b){ return a.km - b.km; });
  var shown = list.slice(0, ui.hotelMore ? 80 : 15), d0 = pd(t.start), d1 = d0 ? addDays(d0, Math.max(1, t.days - 1)) : null;
  h += '<p class="cand-count" role="status">' + list.length + NB + '軒' + (list.length !== st.list.length ? '（全 ' + st.list.length + NB + '軒から絞り込み）' : '') + '</p>';
  h += list.length ? '<ul class="km1-list km1-list--dividers cand-list">' + shown.map(function(x, i){
    var kind = OSM_HOTEL_KINDS.filter(function(k){ return k.id === x.kind; })[0].label;
    var bk = 'https://www.booking.com/searchresults.ja.html?ss=' + encodeURIComponent(x.name + ' ' + cityOf(t.destination)) + (d0 && d1 && t.days > 1 ? '&checkin=' + iso(d0) + '&checkout=' + iso(d1) : '') + '&group_adults=' + memberCount(t) + '&no_rooms=1';
    var reg = t.stays.some(function(s){ return s.name === x.name; });
    return '<li class="km1-li cand-row"><span class="cand-row__img cand-row__img--none" aria-hidden="true">' + icon('building') + '</span>' +
      '<span class="cand-row__text"><span class="cand-row__name">' + esc(x.name) + '</span><span class="cand-row__info">' + esc([kind + (x.stars ? '（★' + x.stars + '）' : ''), '価格帯の目安：' + TIER_LABEL[x.tier], kmLabel(x.km)].join(' · ')) + '</span></span>' +
      '<span class="cand-row__acts">' + mapLink(mapSearchUrl(x.name + ' ' + cityOf(t.destination)), '「' + x.name + '」を地図で開く') +
      (x.web ? '<a class="km1-btn km1-btn--sm km1-btn--subtle" href="' + esc(x.web) + '" target="_blank" rel="noopener">' + icon('globe') + '<span>公式<span class="sr">サイト（' + esc(x.name) + '）</span></span></a>' : '') +
      '<a class="km1-btn km1-btn--sm" href="' + esc(bk) + '" target="_blank" rel="noopener">' + icon('open-external') + '<span>料金と空室<span class="sr">（' + esc(x.name) + '、Booking.com で開く）</span></span></a>' +
      (reg ? '<span class="km1-badge km1-badge--success row-badge">宿に入れた</span>' : '<button type="button" class="km1-btn km1-btn--sm" data-act="osm-stay" data-i="' + st.list.indexOf(st.list.filter(function(y){ return y.name === x.name; })[0]) + '" id="osm-stay-' + i + '">' + icon('add') + '<span>宿に入れる<span class="sr">（' + esc(x.name) + '）</span></span></button>') + '</span></li>';
  }).join('') + '</ul>' + (list.length > shown.length ? '<button type="button" class="km1-btn cand-more" data-act="hotel-more">あと ' + Math.min(65, list.length - shown.length) + NB + '軒を見る</button>' : '')
    : emptyRow('この条件に合う宿は見つかりませんでした。種類を増やすか、価格帯や範囲を広げます。');
  return h + '<p class="sec-note">宿の名前と位置は <a class="km1-link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> から集めています。料金と空室はこの画面では分からないので、価格帯は宿の種類と星の数からの目安です。「料金と空室」を押すと、旅の日程と人数を入れた Booking.com でその宿を開きます。載っていない宿もあるので、下の予約サイトでも探せます。</p>';
}
