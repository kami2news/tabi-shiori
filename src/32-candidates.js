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
  sf:{types:['sight','museum','history','shrine','park','view','spa','nature','event'], rainy:false, official:false, radius:6000, sort:'famous'},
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
  // 「アメリカ合衆国 ハワイ州ホノルル」「京都・奈良」のように言葉を並べた行き先は、そのままでは見つからないことがある。
  // 見つからなければ、前の言葉を外したもの → いちばん後ろの言葉、の順に探し直す（地図データの約束どおり 1 秒あける）
  var toks = q.split(/[\s\u3000・、,，\/／]+/).filter(Boolean), tries = [q];
  [toks.slice(1).join(' '), toks[toks.length - 1], toks[0]].forEach(function(x){ if (x && tries.indexOf(x) < 0) tries.push(x); });
  var ask = function(k){ return fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&accept-language=ja&q=' + encodeURIComponent(tries[k]), {headers:{'Accept':'application/json'}})
    .then(function(r){ if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
    .then(function(a){ return (a && a.length) || k + 1 >= tries.length ? a : new Promise(function(ok){ setTimeout(ok, 1100); }).then(function(){ return ask(k + 1); }); }); };
  ask(0)
    .then(function(a){
      if (!a || !a.length) { fin({status:'error', error:'「' + q + '」の場所が見つかりませんでした。「基本情報」の行き先を、市町村の名前（例：石川県金沢市）にすると見つかりやすくなります。'}); return; }
      var ad = a[0].address || {};
      // 国（ISO 3166-1 の 2 文字）と、州・県の符号（時間帯を決めるのに使う。例：US-HI）
      var g2 = {status:'ok', lat:+a[0].lat, lng:+a[0].lon, label:a[0].display_name || q, cc:String(ad.country_code || '').toUpperCase(), rg:ad['ISO3166-2-lvl4'] || ''};
      geoRemember(q, {lat:g2.lat, lng:g2.lng, label:g2.label, cc:g2.cc, rg:g2.rg}); fin(g2);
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
/* 観光地の候補の集め方（2026-12-05 に作り直し）
   1. Wikipedia の位置検索：中心から近い順に最大 500 件（近くの小さな所を拾う）
   2. Wikidata の位置検索：範囲の中で、記事のある言語の数（よく知られている度合い）が多い順に最大 300 件
      （位置検索は近い順に打ち切られるので、京都のように所が多い町では、少し離れた有名な所が落ちていた）
   3. 両方を合わせ、Wikipedia の閲覧数（30 日）・説明・写真・位置を 50 件ずつ取る
   4. Wikidata で「何であるか」（P31）・文化財の指定（P1435）・公式サイト（P856）を取り、種類を決める。
      駅・学校・会社・役所・出来事（○○の変・事件）・市区町村などは外す（文化財に指定された建物は残す）
   5. 閲覧数・言語の数・文化財・近さで「よく知られた順」に並べる */
var SPOT_TITLE_NOT = /^.{1,5}郡$|駅$|高等学校$|中学校$|小学校$|大学$|放送局$|銀行$|警察署$|裁判所|検察庁|線$|^.{1,6}[市区町村]$|事件$|の変$|の乱$|の戦い$|一覧$|の文化財$/;
var CLASS_NOT = /^郡$|郡 \(|district of Japan|行政区画|administrative|歓楽街|red-light|映画館|movie theat|cinema|シネマコンプレックス|シネコン|multiplex|大使館|embassy|領事館|consulate|外交|diplomatic|競技場|サッカー場|野球場|球場|sports venue|pitch|体育館|gymnasium|人間|^human$|出来事|事件|^event$|戦い|戦争|^battle|^war$|incident|massacre|企業|会社|company|business|organi[sz]ation|団体|学校|school|universit|大学|college|駅$|station|行政区|市町村|municipalit|^city|^ward|prefecture|都道府県|放送|broadcast|病院|hospital|裁判所|court|警察|police|ホテル|hotel|旅館|鉄道路線|railway line|図書館|library|官公庁|government|オフィスビル|office building|商業施設|shopping (mall|center)|百貨店|department store|スタジアム|stadium|アリーナ|arena|コンサートホール|concert hall|墓地|cemetery|高速道路|highway|国道/i;
var CLASS_TYPE = [
  ['history', /城|グスク|gusuku|castle|宮殿|palace|御所/i],           // 城・宮殿は、博物館を兼ねていても「城・史跡」
  ['shrine', /神社|寺院|寺$|仏閣|shrine|temple|教会|church|cathedral|聖堂|モスク|mosque|稲荷|八幡宮|天満宮|大社/i],
  ['museum', /美術館|博物館|資料館|記念館|文学館|水族館|科学館|museum|gallery|aquarium|能楽堂/i],
  ['park', /庭園|公園|garden|^park|national park|植物園|botanical/i],
  ['history', /史跡|historic site|遺跡|archaeolog|邸宅|mansion|villa|別邸|墳|kofun|tumulus|記念碑|monument|武家屋敷|町家|関所|宿場|門$|gate|洋館|historic building|歴史的建造物/i],
  ['spa', /温泉|hot spring|onsen|銭湯|浴場/i],
  ['view', /^山$|mountain|展望|observation|tower|タワー|峠|mountain pass|高原|plateau|^hill/i],
  ['nature', /滝|waterfall|湖|lake|海岸|coast|beach|浜|渓谷|gorge|canyon|峡|^island|^島|砂丘|dune|湿原|wetland|^bay|^湾|^cape|^岬/i],
  ['event', /祭|festival|行事/i],                          // 祭りは、ほかに当てはまらないときだけ（神社が祭りの分類も持つことがある）
  ['sight', /劇場|theat(er|re)|歌舞伎|市場|market|商店街|shopping street|街並み|町並み|花街|hanamachi|茶屋街|保存地区|historic district|old town|動物園|^zoo|遊園地|amusement park|テーマパーク|theme park|^橋|bridge|観光地|tourist attraction|landmark|広場|square|plaza|^street|通り/i]
];
function wikiJson(params){
  return fetch('https://ja.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&' + params, {headers:{'Api-User-Agent':WIKI_UA}})
    .then(function(r){ if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
}
function wdJson(params){
  return fetch('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&' + params, {headers:{'Api-User-Agent':WIKI_UA}})
    .then(function(r){ if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
}
/* 読み込みを同時に n 件までにする（Wikipedia・Wikidata は一度にたくさん読むと止められる） */
function inTurn(fns, n){
  var out = new Array(fns.length), i = 0;
  var worker = function(){ if (i >= fns.length) return Promise.resolve(); var k = i++; return fns[k]().then(function(v){ out[k] = v; return worker(); }); };
  var ws = []; for (var w = 0; w < Math.min(n || 1, fns.length); w++) ws.push(worker());
  return Promise.all(ws).then(function(){ return out; });
}
/* 記事のある言語の数（よく知られている度合い）を、Wikidata の SPARQL でまとめて 1 回で取る */
function spotSitelinks(list){
  var need = list.filter(function(s){ return s.qid && !s.sl; }); if (!need.length) return Promise.resolve();
  var by = {}; need.forEach(function(s){ by[s.qid] = s; });
  var q = 'SELECT ?item ?sl WHERE { VALUES ?item { ' + need.slice(0, 400).map(function(s){ return 'wd:' + s.qid; }).join(' ') + ' } ?item wikibase:sitelinks ?sl . }';
  return fetch('https://query.wikidata.org/sparql?format=json', {method:'POST', headers:{'Accept':'application/sparql-results+json', 'Content-Type':'application/x-www-form-urlencoded', 'Api-User-Agent':WIKI_UA}, body:'query=' + encodeURIComponent(q)})
    .then(function(r){ if (!r.ok) throw new Error('http'); return r.json(); })
    .then(function(j){ ((j.results && j.results.bindings) || []).forEach(function(b){ var s = by[b.item.value.replace(/^.*\//, '')]; if (s) s.sl = +b.sl.value || 0; }); })
    .catch(function(){ list.forEach(function(s){ if (!s.sl) s.sl = Math.max(0, Math.log2(1 + s.len / 2000)); }); });   // 読めないときは記事の長さで代える
}
/* 日本語版の閲覧数（30 日の合計）。1 回で全部は返らない（続きがある）ので、続きを順に読む。4 秒で打ち切る */
function spotViews(list){
  if (!list.length) return Promise.resolve();
  var by = {}; list.forEach(function(s){ by[s.title] = s; });
  var titles = list.map(function(s){ return s.title; }), t0 = Date.now();
  var step = function(cont, n){
    if (n > 12 || Date.now() - t0 > 4000) return Promise.resolve();
    return wikiJson('prop=pageviews&pvipdays=30&titles=' + titles.map(encodeURIComponent).join('|') + Object.keys(cont).map(function(k){ return '&' + k + '=' + encodeURIComponent(cont[k]); }).join(''))
      .then(function(j){
        ((j.query && j.query.pages) || []).forEach(function(p){ var s = by[p.title]; if (!s || !p.pageviews) return; var v = 0, any = false; Object.keys(p.pageviews).forEach(function(d){ if (p.pageviews[d] != null) { any = true; v += +p.pageviews[d]; } }); if (any) s.pv = v; });
        return j.continue && j.continue.pvipcontinue ? step(j.continue, n + 1) : null;
      });
  };
  return step({}, 0).catch(function(){});
}
function chunks(a, n){ var out = []; for (var i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; }
/* Wikidata の位置検索（SPARQL）。読めなくても、Wikipedia の位置検索だけで続ける */
function wdAround(g, km){
  var q = 'SELECT ?title ?sl WHERE { SERVICE wikibase:around { ?item wdt:P625 ?c . bd:serviceParam wikibase:center "Point(' + g.lng.toFixed(5) + ' ' + g.lat.toFixed(5) + ')"^^geo:wktLiteral . bd:serviceParam wikibase:radius "' + km + '" . } ' +
    '?item wikibase:sitelinks ?sl . FILTER(?sl >= 2) ?a schema:about ?item ; schema:isPartOf <https://ja.wikipedia.org/> ; schema:name ?title . } ORDER BY DESC(?sl) LIMIT 300';
  var ctl = new AbortController(), to = setTimeout(function(){ ctl.abort(); }, 15000);
  return fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), {signal:ctl.signal, headers:{'Accept':'application/sparql-results+json', 'Api-User-Agent':WIKI_UA}})
    .then(function(r){ clearTimeout(to); if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
    .then(function(j){ return ((j.results && j.results.bindings) || []).map(function(b){ return {title:b.title.value, sl:+b.sl.value || 0}; }); })
    .catch(function(){ clearTimeout(to); return []; });
}
function spotClassify(title, desc, classLabels, heritage){
  var cls = classLabels.join(' / ');
  if (SPOT_TITLE_NOT.test(title.replace(/ \(.*\)$/, ''))) return '';
  if (classLabels.some(function(l){ return CLASS_NOT.test(l); }) && !heritage) return '';
  for (var i = 0; i < CLASS_TYPE.length; i++) if (classLabels.some(function(l){ return CLASS_TYPE[i][1].test(l); })) return CLASS_TYPE[i][0];
  var bytext = spotType(title, desc);
  if (bytext) return bytext;
  return heritage ? 'history' : '';
}
/* ---------- Wikipedia・Wikidata の側 ----------
   Wikipedia の記事がある所を集め、Wikidata で種類・文化財の指定・公式サイトを付ける。読めないときは Promise が失敗する */
function wikiSpots(g, r, step){
  var near = wikiJson('generator=geosearch&ggscoord=' + g.lat.toFixed(5) + '|' + g.lng.toFixed(5) + '&ggsradius=' + r + '&ggslimit=500&prop=description')
    .then(function(j){ return ((j.query && j.query.pages) || []).map(function(p){ return p.title; }); });
  return Promise.all([near, wdAround(g, Math.round(r / 100) / 10)]).then(function(rs){
    var sl = {}, titles = [], seen = {};
    rs[1].forEach(function(x){ sl[x.title] = Math.max(sl[x.title] || 0, x.sl); });
    rs[1].map(function(x){ return x.title; }).concat(rs[0]).forEach(function(x){ if (!seen[x] && !SPOT_TITLE_NOT.test(x.replace(/ \(.*\)$/, ''))) { seen[x] = 1; titles.push(x); } });
    titles = titles.slice(0, 450);
    step('記事の説明と位置を読んでいます');
    return inTurn(chunks(titles, 50).map(function(ch){
      return function(){ return wikiJson('redirects=1&prop=description|pageimages|coordinates|info|pageprops&ppprop=wikibase_item&piprop=thumbnail|name&pithumbsize=160&colimit=50&titles=' + ch.map(encodeURIComponent).join('|')); };
    }), 2).then(function(js){
      var list = [], byQ = {}, got = {};
      js.forEach(function(j){ ((j.query && j.query.pages) || []).forEach(function(p){
        var c = (p.coordinates || [])[0]; if (!c || p.missing || got[p.title]) return;
        var km = distKm(g.lat, g.lng, c.lat, c.lon); if (km * 1000 > r * 1.05) return;
        got[p.title] = 1;
        var s = {title:p.title, name:p.title.replace(/ \(.*\)$/, ''), desc:p.description || '', type:'', indoor:false, km:km, len:p.length || 0, lat:c.lat, lng:c.lon, pv:null, sl:sl[p.title] || 0,
          img:'', thumb:p.thumbnail ? safeUrl(p.thumbnail.source) : '', file:p.pageimage || '', credit:null, url:'https://ja.wikipedia.org/wiki/' + encodeURIComponent(p.title.replace(/ /g, '_')),
          wiki:true, qid:(p.pageprops && p.pageprops.wikibase_item) || '', web:'', heritage:[], cls:[]};
        list.push(s); if (s.qid) byQ[s.qid] = s;
      }); });
      step('種類を見分けています');
      var qids = Object.keys(byQ), clsIds = {}, heriIds = {};
      return inTurn(chunks(qids, 50).map(function(ch){ return function(){ return wdJson('props=claims&ids=' + ch.join('|')).catch(function(){ return {entities:{}}; }); }; }), 2)
        .then(function(rs2){
          rs2.forEach(function(rr){ Object.keys(rr.entities || {}).forEach(function(q){
            var s = byQ[q], cl = (rr.entities[q] || {}).claims || {}; if (!s) return;
            s.web = safeUrl(pickWeb(cl));
            s.clsIds = (cl.P31 || []).map(function(c){ var v = wdValue(c); return v && v.id; }).filter(Boolean);
            s.heritageIds = (cl.P1435 || []).map(function(c){ var v = wdValue(c); return v && v.id; }).filter(Boolean);
            s.clsIds.forEach(function(x){ clsIds[x] = 1; }); s.heritageIds.forEach(function(x){ heriIds[x] = 1; });
          }); });
          var ids = Object.keys(clsIds).concat(Object.keys(heriIds));
          return inTurn(chunks(ids, 50).map(function(ch){ return function(){ return wdJson('props=labels&languages=ja|en&ids=' + ch.join('|')).catch(function(){ return {entities:{}}; }); }; }), 2);
        })
        .then(function(rs3){
          var lab = {}, out = [];
          rs3.forEach(function(rr){ Object.keys(rr.entities || {}).forEach(function(q){ var L = (rr.entities[q] || {}).labels || {}; lab[q] = [L.ja && L.ja.value, L.en && L.en.value].filter(Boolean); }); });
          list.forEach(function(s){
            s.cls = [].concat.apply([], (s.clsIds || []).map(function(x){ return lab[x] || []; }));
            s.heritage = (s.heritageIds || []).map(function(h){ return (lab[h] || [])[0] || ''; }).filter(Boolean);
            s.type = spotClassify(s.title, s.desc, s.cls, s.heritage.length > 0); if (!s.type) return;
            s.top = s.heritage.some(function(h){ return /国宝|世界遺産|World Heritage|特別名勝|特別史跡|特別天然記念物/.test(h); });
            out.push(s);
          });
          return spotSitelinks(out).then(function(){ return out; });
        });
    });
  });
}
/* ---------- 地図データ（OpenStreetMap）の側 ----------
   Wikipedia に記事がない所（湧き水・展望台・町家・小さな資料館など）も拾い、営業時間・公式サイト・
   「観光地」の印（tourism=attraction）・文化財の印（heritage）を、Wikipedia とは別の目で見るために使う。
   Overpass API（OpenStreetMap のデータを範囲で取り出す公開サーバー）は混みやすいので、
   4 か所に順に頼み、1 か所 25 秒・全体 34 秒ほどで打ち切る。読めなくても Wikipedia の側だけで続ける。
   同じ範囲は 7 日間この端末に覚えておき、同じ問い合わせをくり返さない（公開サーバーの使い方の決まり）。 */
var OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
var OSMS_LS = 'tabi-shiori-osm-spots';
var OSM_NAME_NOT = /^(展望台|展望所|展望広場|眺望台|道祖神|石碑|記念碑|碑|句碑|歌碑|案内板|説明板|鳥居|公園|広場|庭園|神社|寺|お寺|地蔵|お地蔵さん|祠|鐘楼|山門|手水舎|狛犬|灯籠|石灯籠|像|銅像|お茶屋|Viewpoint|Shrine|Temple)$|スタンプ|御朱印所|朱印所|授与所|受付|案内所|休憩所|休憩館|トイレ|駐車場|売店|ボウル|ボウリング|カラオケ|撮影スポット|写真スポット|フォトスポット|開始|入口$|^Photo|^Stamp/i;
/* お寺・神社・お城の中の建物（金堂・三門・本殿・櫓跡など）は、その寺社・城の候補に含まれるので、地図データだけの候補にはしない */
var OSM_PART = /^(.{0,3}(門|堂|殿|塔|楼|蔵|倉|舎|閣|廊|間|院|亭|庵|櫓|櫓跡|社|宮)|本堂|本殿|拝殿|幣殿|書院|庫裡|庫裏|浴室|鐘楼|経蔵|宝物殿|宝物館|天守|天守閣|天守閣跡|.{1,4}櫓跡|.{1,3}丸跡)$/;
var OSM_HIST_NOT = /^(railway_car|locomotive|aircraft|ship|tank|cannon|vehicle|boundary_stone|milestone|wayside_cross|wayside_shrine|stone|optical_telegraph|bomb_crater|pillory|marker)$/;
function osmSpotCache(key, v){
  try {
    var c = JSON.parse(localStorage.getItem(OSMS_LS) || '{}'), now = Date.now();
    Object.keys(c).forEach(function(k){ if (now - c[k].at > 7 * 864e5) delete c[k]; });
    if (v) {
      var ks = Object.keys(c).sort(function(a, b){ return c[b].at - c[a].at; }); ks.slice(5).forEach(function(k){ delete c[k]; });   // 新しい 6 か所まで
      c[key] = {at:now, list:v}; localStorage.setItem(OSMS_LS, JSON.stringify(c)); return v;
    }
    return c[key] ? c[key].list : null;
  } catch(e){ return null; }
}
function osmSpotType(tg){
  var h = tg.historic || '', tr = tg.tourism || '', nat = tg.natural || '';
  if (OSM_HIST_NOT.test(h)) return '';
  if (/^(castle|palace|fort|city_gate)$/.test(h)) return 'history';
  if (h === 'district') return 'sight';   // 茶屋街・武家屋敷の町並みなど
  if (tg.amenity === 'place_of_worship') return 'shrine';
  if (/^(museum|gallery|aquarium)$/.test(tr)) return 'museum';
  if (/^(park|garden)$/.test(tg.leisure || '')) return 'park';
  if (h) return 'history';
  if (nat === 'hot_spring' || tg.amenity === 'public_bath') return 'spa';
  if (tr === 'viewpoint' || nat === 'peak' || nat === 'volcano') return 'view';
  if (/^(waterfall|beach|cape|spring|bay)$/.test(nat)) return 'nature';
  if (/^(zoo|theme_park|attraction)$/.test(tr)) return 'sight';
  return '';
}
/* 地図データだけの所に、地図の印から短い説明を付ける（Wikipedia の説明の代わり） */
function osmKind(tg){
  var r = tg.religion, h = tg.historic, tr = tg.tourism, nat = tg.natural;
  if (tg.amenity === 'place_of_worship') return r === 'buddhist' ? '寺' : r === 'shinto' ? '神社' : r === 'christian' ? '教会' : '祈りの場';
  if (h === 'castle') return '城'; if (h === 'district') return '歴史のある町並み'; if (h === 'ruins') return '遺構・跡'; if (h === 'archaeological_site') return '遺跡'; if (h === 'tomb') return '墓所・古墳';
  if (h === 'city_gate') return '門'; if (h === 'monument') return '記念碑'; if (h === 'manor' || h === 'building' || h === 'house') return '歴史のある建物';
  if (tr === 'museum') return '博物館・資料館'; if (tr === 'gallery') return '美術館・ギャラリー'; if (tr === 'aquarium') return '水族館'; if (tr === 'zoo') return '動物園'; if (tr === 'theme_park') return 'テーマパーク'; if (tr === 'viewpoint') return '眺めのよい所';
  if (nat === 'peak' || nat === 'volcano') return '山'; if (nat === 'waterfall') return '滝'; if (nat === 'beach') return '浜'; if (nat === 'cape') return '岬'; if (nat === 'hot_spring' || tg.amenity === 'public_bath') return '温泉';
  if (tg.leisure === 'garden') return '庭園'; if (tg.leisure === 'park') return '公園';
  return tg.heritage ? '文化財' : '見どころ';
}
/* Overpass の返事を、旅の候補に使う形にそろえる（名前・種類・位置と、ほかの言語の名前の数などの手がかり） */
function osmSpotPick(els, jp){
  var out = [], JA = /[\u3040-\u30ff\u3400-\u9fff]/;
  (els || []).forEach(function(e){
    var tg = e.tags || {}, nm = String(tg['name:ja'] || tg.name || '').trim(), c = e.center || e;
    if (!nm || c.lat == null || OSM_NAME_NOT.test(nm) || SPOT_TITLE_NOT.test(nm)) return;
    if (jp && !JA.test(nm)) return;   // 日本の中で日本語の名前がない所は、外国人向けの体験教室などが多いので外す
    if (tg.historic === 'memorial' && !tg.heritage && tg.tourism !== 'attraction') return;   // 由来の札・旧町名の碑は外す
    var type = osmSpotType(tg); if (!type) return;
    out.push({n:nm, t:type, lat:+c.lat, lng:+c.lon, id:e.type + '/' + e.id, wd:/^Q\d+$/.test(tg.wikidata || '') ? tg.wikidata : '',
      at:tg.tourism === 'attraction' ? 1 : 0, her:tg.heritage ? String(tg.heritage) : '', langs:Object.keys(tg).filter(function(k){ return /^name:/.test(k) && k !== 'name:ja'; }).length,
      web:safeUrl(String(tg.website || tg['contact:website'] || '').split(';')[0].trim()), hours:String(tg.opening_hours || '').slice(0, 120), k:osmKind(tg)});
  });
  return out;
}
function osmSpots(g, r, jp){
  var dLat = r / 111000, dLng = r / (111000 * Math.cos(g.lat * Math.PI / 180));
  var key = g.lat.toFixed(3) + ',' + g.lng.toFixed(3) + '|' + r + (jp ? '' : '|w'), cached = osmSpotCache(key);
  if (cached) return Promise.resolve(cached);
  var bb = [g.lat - dLat, g.lng - dLng, g.lat + dLat, g.lng + dLng].map(function(x){ return x.toFixed(4); }).join(',');
  var q = '[out:json][timeout:25][bbox:' + bb + '];(' +
    'nwr[tourism~"^(attraction|museum|gallery|viewpoint|zoo|aquarium|theme_park)$"][name];' +
    'nwr[historic~"^(castle|palace|fort|city_gate|ruins|archaeological_site|tomb|monument|district|manor)$"][name];' +
    'nwr[heritage][name];' +
    'nwr[leisure~"^(park|garden)$"][name][wikidata];' +
    'nwr[amenity=place_of_worship][name][wikidata];' +
    'nwr[natural~"^(peak|volcano|waterfall|beach|cape|hot_spring)$"][name];' +
    'nwr[amenity=public_bath]["bath:type"=onsen][name];' +
    ');out center tags 1500;';
  var t0 = Date.now();
  var tryAt = function(i){
    if (i >= OVERPASS.length || Date.now() - t0 > 32000) return Promise.resolve(null);
    var ctl = new AbortController(), to = setTimeout(function(){ ctl.abort(); }, Math.min(25000, 34000 - (Date.now() - t0)));
    return fetch(OVERPASS[i], {method:'POST', signal:ctl.signal, headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:'data=' + encodeURIComponent(q)})
      .then(function(res){ if (!res.ok) throw new Error('http ' + res.status); return res.text(); })
      .then(function(tx){
        clearTimeout(to);
        var j = JSON.parse(tx);   // 混んでいるサーバーは 200 のまま HTML の説明を返すことがある（JSON でなければ次へ）
        if (j.remark && !(j.elements || []).length) throw new Error('remark');
        return osmSpotCache(key, osmSpotPick(j.elements, jp));
      })
      .catch(function(){ clearTimeout(to); return tryAt(i + 1); });
  };
  return tryAt(0);
}
/* 名前の比べ方：全角半角・空白・かっこ書き・「の」をそろえる */
function spotNorm(s){ return String(s || '').normalize('NFKC').replace(/[（(].*?[）)]/g, '').replace(/[\s・･の]/g, '').toLowerCase(); }
/* 地図データの手がかりの強さ：観光地の印・文化財の印・ほかの言語の名前の数・公式サイト・営業時間 */
function osmSig(o){ return o ? (o.at ? 0.5 : 0) + (o.her ? 0.4 : 0) + Math.log2(1 + o.langs) * 0.2 + (o.web ? 0.1 : 0) + (o.hours ? 0.05 : 0) : 0; }
/* 2 つの出どころを照らし合わせる。Wikidata の番号が同じか、名前が同じで近い（600 m 以内）なら同じ所として 1 枚にまとめ、
   地図データだけにある所は、地図データの名前・種類で足す */
function spotMerge(wiki, osm, g, r){
  var list = (wiki || []).slice(), byQ = {}, byN = {};
  list.forEach(function(s){ if (s.qid) byQ[s.qid] = s; (byN[spotNorm(s.name)] = byN[spotNorm(s.name)] || []).push(s); });
  var near = function(a, b, km){ return distKm(a.lat, a.lng, b.lat, b.lng) <= km; };
  (osm || []).forEach(function(o){
    var n = spotNorm(o.n), hit = (o.wd && byQ[o.wd]) || (byN[n] || []).filter(function(s){ return near(s, o, 0.6); })[0];
    if (!hit && n.length >= 3) hit = list.filter(function(s){ var m = spotNorm(s.name); return m.length >= 3 && (m.indexOf(n) >= 0 || n.indexOf(m) >= 0) && near(s, o, 0.25); })[0];
    if (hit) {
      if (!hit.osm || osmSig(o) > osmSig(hit.osm)) hit.osm = o;
      if (!hit.web && o.web) hit.web = o.web;
      if (!hit.hours && o.hours) hit.hours = o.hours;
      return;
    }
    if (OSM_PART.test(o.n.replace(/[（(].*$/, '')) && !o.at) return;
    if ((byN[n] || []).some(function(x){ return near(x, o, 1.5); })) return;   // 同じ名前の点と面の二重など
    var km = distKm(g.lat, g.lng, o.lat, o.lng); if (km * 1000 > r * 1.05) return;
    var s = {title:o.n, name:o.n, desc:o.k ? o.k + (o.at ? '（地図データで観光地として登録）' : '') : '', type:o.t, indoor:false, km:km, len:0, lat:o.lat, lng:o.lng, pv:null, sl:0, img:'', thumb:'', file:'', credit:null,
      url:'https://www.openstreetmap.org/' + o.id, wiki:false, qid:o.wd, web:o.web, hours:o.hours, heritage:o.her === '1' ? ['世界遺産'] : o.her ? ['文化財'] : [], cls:[], top:o.her === '1', osm:o};
    list.push(s); byN[n] = (byN[n] || []).concat([s]);
  });
  list.forEach(function(s){ if (s.osm) s.osmUrl = 'https://www.openstreetmap.org/' + s.osm.id; });
  // 地図データだけの候補は、手がかりの強い順に 150 件まで（京都のように所が多い町で、小さな所ばかりにならないように）
  var only = list.filter(function(s){ return !s.wiki; }).sort(function(a, b){ return osmSig(b.osm) - osmSig(a.osm) || a.km - b.km; }).slice(150);
  return only.length ? list.filter(function(s){ return only.indexOf(s) < 0; }) : list;
}
/* 並べ方：
   ・Wikipedia の記事がある所は、日本語版の閲覧数（30 日）・記事のある言語の数（上位 40 件）
   ・地図データの手がかり（観光地の印・文化財・ほかの言語の名前・公式サイト・営業時間）
   ・両方に載っている所は少し上げる（別々の人たちが「行く所」として登録している）
   ・文化財の指定・公式サイト・近さ */
function spotBase(s, rk){
  return (s.top ? 0.6 : s.heritage.length ? 0.3 : 0) + (s.web ? 0.1 : 0) - (s.km / rk) * 0.35 + (s.wiki && s.osm ? 0.25 : 0) + osmSig(s.osm) * (s.wiki ? 0.5 : 1);
}
function spotFame(s){
  if (s.pv != null) return Math.log10(s.pv + 10);
  return s.wiki ? 1 + Math.log2(1 + s.sl) * 0.3 : 1.2;   // 地図データだけの所は、閲覧数の代わりに地図データの手がかり（spotBase）で比べる
}
function loadSpots(t, force){
  var dest = (t.destination || '').trim(); if (!dest) return;
  var r = Math.min(10000, +cand.sf.radius || 3000), key = dest + '|' + r;
  if (!force && cand.spots.key === key && cand.spots.status !== 'idle') return;
  if (!force && spotCache[key]) { cand.spots = Object.assign({}, spotCache[key], {key:key, status:'ok', error:''}); refreshCand(); return; }
  cand.spots = {key:key, status:'busy', step:'位置を調べています', list:[], error:''};
  refreshCand();
  var live = function(){ return cand.spots.key === key; }, step = function(x){ if (live()) { cand.spots.step = x; refreshCand(); } };
  geoFor(dest, function(g){
    if (!live()) return;
    step('観光地を集めています（Wikipedia・Wikidata と地図データ）');
    var wDone = false, oDone = false, wait = function(){ if (wDone && !oDone) step('地図データ（OpenStreetMap）の返事を待っています。混んでいると 30 秒ほどかかります'); };
    var wp = wikiSpots(g, r, function(x){ if (!wDone) step(x); }).then(function(v){ wDone = true; wait(); return v; }, function(){ wDone = true; wait(); return null; });
    var op = osmSpots(g, r, !isAbroad(t)).then(function(v){ oDone = true; return v; });
    Promise.all([wp, op]).then(function(rs){
      if (!live()) return;
      if (!rs[0] && !(rs[1] || []).length) { cand.spots.status = 'error'; cand.spots.error = netMsg(); refreshCand(); return; }
      var rk = r / 1000, out = spotMerge(rs[0], rs[1], g, r);
      out.forEach(function(s){ s.indoor = spotIndoor(s.type); s.base = spotBase(s, rk); s.score = (s.wiki ? Math.log2(1 + s.sl) * 0.5 : 0.3) + s.base; });
      out.sort(function(x, y){ return y.score - x.score; });
      step('よく見られている所を調べています');
      return spotViews(out.filter(function(s){ return s.wiki; }).slice(0, 40)).then(function(){
        if (!live()) return;
        out.forEach(function(s){ s.score = spotFame(s) + Math.log2(1 + s.sl) * 0.2 + s.base; });
        out.sort(function(x, y){ return y.score - x.score; });
        var res = {list:out, wikiFail:!rs[0], osmFail:!rs[1], nOsm:out.filter(function(s){ return !s.wiki; }).length};
        if (rs[0] && rs[1]) spotCache[key] = res;   // 片方が読めなかったときは覚えず、次に開いたときに取り直す
        Object.assign(cand.spots, res, {status:'ok', trace:'ok'}); refreshCand();
        creditPhotos(out, key);
      });
    }).catch(function(){ if (!live()) return; cand.spots.status = 'error'; cand.spots.error = netMsg(); refreshCand(); });
  }, function(msg){ if (!live()) return; cand.spots.status = 'error'; cand.spots.error = msg; refreshCand(); });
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
/* 外から来た HTML から文字だけを取り出す（DOMParser は画像の読み込みや onerror を動かさないので安全） */
function stripHtml(s){ var d = new DOMParser().parseFromString('<body>' + String(s || ''), 'text/html'); return ((d.body && d.body.textContent) || '').replace(/\s+/g, ' ').trim(); }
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
function spotsFiltered(t){
  var f = cand.sf, have = {}; t.wishes.forEach(function(w){ have[w.name] = 1; });
  var l = cand.spots.list.filter(function(s){ return f.types.indexOf(s.type) >= 0 && (!f.rainy || s.indoor) && (!f.official || s.web); })
    .map(function(s){ return Object.assign({have:!!have[s.name]}, s); });
  if (f.sort === 'near') l.sort(function(a, b){ return a.km - b.km; });
  return l;
}
function spotSection(t){
  var h = '<section class="sec cand" id="cand-spots" aria-labelledby="cand-spots-title">' + secHead('見つける', {id:'cand-spots-title', sub:t.destination ? esc(t.destination) + 'のまわりの観光地' : ''});
  if (!t.destination) return h + emptyRow('「基本情報」で行き先を入れると、まわりの観光地の候補がここに自動で出ます。') + '</section>';
  var f = cand.sf, st = cand.spots;
  h += '<form class="cand-filter" data-form="spot-filter" aria-label="観光地の絞り込み"><fieldset class="cand-filter__group"><legend>種類</legend><div class="chip-row">' +
    SPOT_TYPES.map(function(x){ return '<label class="chip"><input type="checkbox" name="type" value="' + x.id + '"' + (f.types.indexOf(x.id) >= 0 ? ' checked' : '') + '><span>' + x.label + '</span></label>'; }).join('') + '</div></fieldset>' +
    '<div class="cand-filter__row"><label class="chip"><input type="checkbox" name="rainy"' + (f.rainy ? ' checked' : '') + '><span>雨の日も行ける（屋内）</span></label>' +
    '<label class="chip"><input type="checkbox" name="official"' + (f.official ? ' checked' : '') + '><span>公式サイトで確かめられる所だけ</span></label>' +
    '<label class="cand-filter__sel"><span>範囲</span><select class="km1-select" name="radius">' + [[1500,'1.5 km'],[3000,'3 km'],[6000,'6 km'],[10000,'10 km']].map(function(o){ return '<option value="' + o[0] + '"' + (+f.radius === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>並び順</span><select class="km1-select" name="sort">' + [['famous','よく知られた順'],['near','近い順']].map(function(o){ return '<option value="' + o[0] + '"' + ((f.sort || 'famous') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div></form>';
  if (st.status === 'busy') h += candBusy(st.step, '位置を調べる → Wikipedia・Wikidata と地図データ（OpenStreetMap）から集める → 照らし合わせて並べる。ふつうは 5〜15 秒、地図データが混んでいるときは 30 秒ほどかかります。');
  else if (st.status === 'error') h += candError(st.error, 'spots-retry');
  else if (st.status === 'ok') {
    var list = spotsFiltered(t), shown = list.slice(0, ui.spotMore ? 80 : 12);
    h += '<p class="cand-count" role="status">' + list.length + NB + '件' + (list.length !== st.list.length ? '（全 ' + st.list.length + NB + '件から絞り込み）' : '') + '</p>';
    h += list.length ? '<ul class="wboard wboard--cand">' + shown.map(function(s, i){ return spotCard(t, s, i); }).join('') + '</ul>' + (list.length > shown.length ? '<button type="button" class="km1-btn cand-more" data-act="spot-more">あと ' + Math.min(68, list.length - shown.length) + NB + '件を見る</button>' : '')
      : emptyRow('この条件に合う所はありませんでした。種類を増やすか、範囲を広げます。');
    if (st.osmFail) h += candPartial('地図データ（OpenStreetMap）のサーバーが混んでいて、今回は Wikipedia・Wikidata だけで集めました。Wikipedia に記事がない所と、営業時間の目安は入っていません。', 'spots-retry');
    if (st.wikiFail) h += candPartial('Wikipedia が読めなかったので、今回は地図データ（OpenStreetMap）だけで集めました。閲覧数が使えないので「よく知られた順」の確かさが下がります。', 'spots-retry');
    h += '<p class="sec-note">' + heartIc() + ' を押すと上の「気になる所」に入ります。候補は 2 つの別々の出どころを照らし合わせて集めています。ひとつは Wikipedia・Wikidata（記事のある所、日本語版の閲覧数・記事のある言語の数・文化財の指定）、もうひとつは地図データの <a class="km1-link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>（地図を作る人たちが「観光地」「文化財」として登録した所、営業時間・公式サイト。Wikipedia に記事がない湧き水・展望台・町家なども入る）。両方に載っている所は少し上に並べ、駅・学校・会社・出来事などは外しています。営業時間と料金は公式サイトで確かめます。日程に入れた予定は、確かめるまで「未確認」と出ます。写真は Wikimedia Commons など（写真ごとに作者とライセンスを表示。表示できない写真は出しません）。地図データ © OpenStreetMap contributors（ODbL）。</p>';
  }
  return h + '</section>';
}
function candBusy(step, steps){
  return '<div class="ask-progress" role="status"><span class="km1-spinner" aria-hidden="true"><span class="km1-spinner__ring"></span></span><div><p class="ask-progress__title">' + esc(step || '集めています') + '</p><p class="ask-progress__steps">' + esc(steps) + '</p></div></div>';
}
/* 片方の出どころだけで集めたときの知らせ（候補は出ている。止まってはいない） */
function candPartial(msg, act){
  return '<div class="km1-alert km1-alert--info cand-partial" role="status"><span class="km1-alert__icon">' + icon('status-info') + '</span><div class="km1-alert__body"><p class="km1-alert__text">' + esc(msg) + '</p>' +
    '<p class="cand-partial__act"><button type="button" class="km1-btn km1-btn--sm" data-act="' + act + '">' + icon('sync') + 'もう一度集める</button></p></div></div>';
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
    '<label class="cand-filter__sel"><span>1 泊 1 室の上限</span><select class="km1-select" name="max">' + [['', '決めない'], [8000,'8,000 円'], [12000,'12,000 円'], [18000,'18,000 円'], [25000,'25,000 円'], [35000,'35,000 円'], [50000,'50,000 円']].map(function(o){ return '<option value="' + o[0] + '"' + (String(f.max) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>下限</span><select class="km1-select" name="min">' + [['', '決めない'], [5000,'5,000 円'], [10000,'10,000 円'], [20000,'20,000 円'], [30000,'30,000 円']].map(function(o){ return '<option value="' + o[0] + '"' + (String(f.min) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>部屋数</span><select class="km1-select" name="rooms">' + [1,2,3,4,5].map(function(n){ return '<option value="' + n + '"' + (+f.rooms === n ? ' selected' : '') + '>' + n + NB + '室</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>範囲</span><select class="km1-select" name="radius">' + [['1','1 km'],['2','2 km'],['3','3 km']].map(function(o){ return '<option value="' + o[0] + '"' + (f.radius === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>並び順</span><select class="km1-select" name="sort">' + [['standard','おすすめ順'], ['+roomCharge','安い順'], ['-roomCharge','高い順']].map(function(o){ return '<option value="' + o[0] + '"' + (f.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div>' +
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
        '<p class="hotel__info">' + esc([x.review ? '評価 ' + (+x.review).toFixed(1) + '（' + x.reviews + NB + '件）' : '', x.meals ? x.meals + 'つきのプランあり' : '', x.station ? x.station + '駅の近く' : ''].filter(Boolean).join(' · ')) + '</p>' +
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
    '<div class="cand-filter__row"><label class="cand-filter__sel"><span>価格帯の目安</span><select class="km1-select" name="tier">' +
    [['1','安めだけ'], ['2','ふつうまで'], ['3','ふつう〜高めまで'], ['5','決めない']].map(function(o){ return '<option value="' + o[0] + '"' + (ohf.tier === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>範囲</span><select class="km1-select" name="radius">' + [['1','1 km'],['2','2 km'],['4','4 km']].map(function(o){ return '<option value="' + o[0] + '"' + (ohf.radius === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="cand-filter__sel"><span>並び順</span><select class="km1-select" name="sort">' + [['near','近い順'], ['cheap','安そうな順']].map(function(o){ return '<option value="' + o[0] + '"' + (ohf.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div></form>';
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
      '<span class="cand-row__text"><span class="cand-row__name">' + esc(x.name) + '</span><span class="cand-row__info">' + esc([kind + (x.stars ? '（' + x.stars + NB + 'つ星）' : ''), '価格帯の目安：' + TIER_LABEL[x.tier], kmLabel(x.km)].join(' · ')) + '</span></span>' +
      '<span class="cand-row__acts">' + mapLink(mapSearchUrl(x.name + ' ' + cityOf(t.destination)), '「' + x.name + '」を地図で開く') +
      (x.web ? '<a class="km1-btn km1-btn--sm km1-btn--subtle" href="' + esc(x.web) + '" target="_blank" rel="noopener">' + icon('globe') + '<span>公式<span class="sr">サイト（' + esc(x.name) + '）</span></span></a>' : '') +
      '<a class="km1-btn km1-btn--sm" href="' + esc(bk) + '" target="_blank" rel="noopener">' + icon('open-external') + '<span>料金と空室<span class="sr">（' + esc(x.name) + '、Booking.com で開く）</span></span></a>' +
      (reg ? '<span class="km1-badge km1-badge--success row-badge">宿に入れた</span>' : '<button type="button" class="km1-btn km1-btn--sm" data-act="osm-stay" data-i="' + st.list.indexOf(st.list.filter(function(y){ return y.name === x.name; })[0]) + '" id="osm-stay-' + i + '">' + icon('add') + '<span>宿に入れる<span class="sr">（' + esc(x.name) + '）</span></span></button>') + '</span></li>';
  }).join('') + '</ul>' + (list.length > shown.length ? '<button type="button" class="km1-btn cand-more" data-act="hotel-more">あと ' + Math.min(65, list.length - shown.length) + NB + '軒を見る</button>' : '')
    : emptyRow('この条件に合う宿は見つかりませんでした。種類を増やすか、価格帯や範囲を広げます。');
  return h + '<p class="sec-note">宿の名前と位置は <a class="km1-link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> から集めています。料金と空室はこの画面では分からないので、価格帯は宿の種類と星の数からの目安です。「料金と空室」を押すと、旅の日程と人数を入れた Booking.com でその宿を開きます。載っていない宿もあるので、下の予約サイトでも探せます。</p>';
}
