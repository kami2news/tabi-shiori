/* ---------- 行き先から探す ----------
   テーマ・時期・日数・出発地から、行き先の候補を並べる。行き先の一覧はこのファイルに書いた固定のもの（約 60 か所）。
   順番は、選んだ条件に合う数と、出発地からの近さだけで決める。広告や掲載料による順位付けはしない（ステマ規制）。
   見どころの時期は「例年」の目安。距離は都道府県庁からの直線距離で、所要時間ではない。
   写真は Wikipedia の記事の代表写真（Wikimedia Commons。自由に使えるものだけ、作者つき）。 */
var FIND_TH = [['on','温泉'],['ma','街歩き'],['re','歴史'],['sh','自然'],['um','海'],['ku','食'],['yu','雪'],['ar','アート']];
var FIND_THL = {}; FIND_TH.forEach(function(x){ FIND_THL[x[0]] = x[1]; });
/* n 名前, q 旅の行き先に入れる文字, w Wikipedia の記事, p 緯度経度, th テーマ, s 例年の見どころ [[月...], 文], h 見どころ */
var FIND = [
  {n:'札幌', q:'北海道札幌市', w:'札幌市', p:[43.062,141.354], th:['ma','ku','yu'], s:[[[12,1,2],'雪景色'],[[6,7,8],'過ごしやすい夏']], h:'大通公園・時計台・すすきの'},
  {n:'小樽', q:'北海道小樽市', w:'小樽市', p:[43.190,140.994], th:['ma','ku','um','yu'], s:[[[12,1,2],'雪の運河']], h:'小樽運河・寿司・ガラス工房'},
  {n:'函館', q:'北海道函館市', w:'函館市', p:[41.768,140.729], th:['ma','ku','re','um'], s:[[[4,5],'五稜郭の桜']], h:'函館山の夜景・朝市・五稜郭'},
  {n:'富良野・美瑛', q:'北海道富良野市', w:'富良野市', p:[43.342,142.383], th:['sh','yu'], s:[[[7],'ラベンダー'],[[1,2],'雪原']], h:'丘の景色・花畑'},
  {n:'登別', q:'北海道登別市', w:'登別温泉', p:[42.493,141.146], th:['on','sh'], s:[], h:'地獄谷・温泉街'},
  {n:'知床', q:'北海道斜里町', w:'知床五湖', p:[44.06,145.0], th:['sh','um'], s:[[[6,7,8,9],'知床五湖を歩く季節'],[[2,3],'流氷']], h:'知床五湖・観光船・野生の動物'},
  {n:'弘前', q:'青森県弘前市', w:'弘前市', p:[40.603,140.464], th:['re','ma'], s:[[[4,5],'弘前城の桜']], h:'弘前城・洋館・りんご'},
  {n:'奥入瀬・十和田湖', q:'青森県十和田市', w:'奥入瀬渓流', p:[40.55,140.95], th:['sh','on'], s:[[[5,6,7],'新緑'],[[10,11],'紅葉']], h:'渓流の散策・十和田湖'},
  {n:'平泉', q:'岩手県平泉町', w:'平泉町', p:[38.987,141.114], th:['re'], s:[[[11],'紅葉']], h:'中尊寺・毛越寺'},
  {n:'松島', q:'宮城県松島町', w:'松島', p:[38.372,141.06], th:['um','sh','re','ku'], s:[[[11,12,1,2],'牡蠣']], h:'島めぐりの船・瑞巌寺'},
  {n:'銀山温泉', q:'山形県尾花沢市', w:'銀山温泉', p:[38.57,140.53], th:['on','yu','re'], s:[[[12,1,2],'雪の温泉街']], h:'大正ロマンの旅館街'},
  {n:'会津若松', q:'福島県会津若松市', w:'会津若松市', p:[37.495,139.93], th:['re','ma'], s:[[[4],'鶴ヶ城の桜']], h:'鶴ヶ城・七日町通り'},
  {n:'日光', q:'栃木県日光市', w:'日光市', p:[36.72,139.698], th:['re','sh','on'], s:[[[10,11],'紅葉']], h:'日光東照宮・華厳の滝・中禅寺湖'},
  {n:'草津温泉', q:'群馬県草津町', w:'草津温泉', p:[36.62,138.596], th:['on','yu'], s:[[[12,1,2,3],'雪と湯けむり']], h:'湯畑・湯もみ'},
  {n:'伊香保温泉', q:'群馬県渋川市', w:'伊香保温泉', p:[36.497,138.92], th:['on','re'], s:[[[11],'紅葉']], h:'石段街'},
  {n:'浅草', q:'東京都台東区', w:'浅草', p:[35.714,139.797], th:['re','ma','ku'], s:[], h:'浅草寺・仲見世・隅田川'},
  {n:'川越', q:'埼玉県川越市', w:'川越市', p:[35.925,139.486], th:['ma','re','ku'], s:[], h:'蔵造りの町並み・菓子屋横丁'},
  {n:'秩父', q:'埼玉県秩父市', w:'秩父市', p:[35.992,139.085], th:['sh','re'], s:[[[4,5],'芝桜']], h:'羊山公園・長瀞の川下り'},
  {n:'横浜', q:'神奈川県横浜市', w:'横浜市', p:[35.444,139.638], th:['ma','ku','um'], s:[], h:'みなとみらい・中華街・山下公園'},
  {n:'鎌倉', q:'神奈川県鎌倉市', w:'鎌倉市', p:[35.319,139.547], th:['re','ma','um'], s:[[[6],'あじさい'],[[11,12],'紅葉']], h:'大仏・鶴岡八幡宮・江ノ電'},
  {n:'箱根', q:'神奈川県箱根町', w:'箱根町', p:[35.232,139.107], th:['on','sh','ar'], s:[[[11],'紅葉']], h:'芦ノ湖・大涌谷・美術館'},
  {n:'熱海', q:'静岡県熱海市', w:'熱海市', p:[35.096,139.072], th:['on','um','ku'], s:[[[1,2],'梅']], h:'温泉・海辺の散歩・干物'},
  {n:'河口湖', q:'山梨県富士河口湖町', w:'富士河口湖町', p:[35.497,138.755], th:['sh'], s:[[[4],'桜と富士山'],[[11],'紅葉と富士山']], h:'富士山の眺め・湖畔'},
  {n:'軽井沢', q:'長野県軽井沢町', w:'軽井沢町', p:[36.348,138.597], th:['sh','ma'], s:[[[7,8],'避暑'],[[10],'紅葉']], h:'旧軽井沢・高原の散歩'},
  {n:'松本', q:'長野県松本市', w:'松本市', p:[36.238,137.972], th:['re','ma','sh'], s:[], h:'松本城・中町通り'},
  {n:'上高地', q:'長野県松本市安曇', w:'上高地', p:[36.25,137.64], th:['sh'], s:[[[5,6,7,8,9,10],'山歩きの季節（冬は道が閉じる）']], h:'河童橋・梓川の散策'},
  {n:'越後湯沢', q:'新潟県湯沢町', w:'湯沢町', p:[36.936,138.81], th:['yu','on'], s:[[[12,1,2,3],'スキー']], h:'スキー場・温泉'},
  {n:'佐渡', q:'新潟県佐渡市', w:'佐渡島', p:[38.02,138.37], th:['sh','re','um','ku'], s:[], h:'金山・たらい舟'},
  {n:'立山黒部', q:'富山県立山町', w:'立山黒部アルペンルート', p:[36.578,137.6], th:['sh','yu'], s:[[[4,5,6],'雪の大谷'],[[10],'紅葉']], h:'室堂・黒部ダム（冬は閉じる）'},
  {n:'金沢', q:'石川県金沢市', w:'金沢市', p:[36.561,136.656], th:['re','ma','ku','ar'], s:[[[11,12,1,2],'兼六園の雪吊り']], h:'兼六園・ひがし茶屋街・近江町市場'},
  {n:'白川郷', q:'岐阜県白川村', w:'白川郷', p:[36.258,136.906], th:['re','yu'], s:[[[1,2],'雪の合掌造り']], h:'合掌造りの集落'},
  {n:'高山', q:'岐阜県高山市', w:'高山市', p:[36.146,137.252], th:['re','ma','ku'], s:[], h:'古い町並み・朝市'},
  {n:'伊勢', q:'三重県伊勢市', w:'伊勢市', p:[34.487,136.709], th:['re','ku'], s:[], h:'伊勢神宮・おかげ横丁'},
  {n:'京都', q:'京都府京都市', w:'京都市', p:[35.011,135.768], th:['re','ma','ku','ar'], s:[[[3,4],'桜'],[[11,12],'紅葉']], h:'寺社・祇園・嵐山'},
  {n:'奈良', q:'奈良県奈良市', w:'奈良市', p:[34.685,135.843], th:['re'], s:[[[4],'桜'],[[11],'紅葉']], h:'東大寺・奈良公園の鹿'},
  {n:'大阪', q:'大阪府大阪市', w:'大阪市', p:[34.694,135.502], th:['ma','ku'], s:[], h:'道頓堀・食べ歩き・大阪城'},
  {n:'神戸', q:'兵庫県神戸市', w:'神戸市', p:[34.69,135.196], th:['ma','ku','um'], s:[], h:'港町・北野異人館・夜景'},
  {n:'城崎温泉', q:'兵庫県豊岡市', w:'城崎温泉', p:[35.626,134.81], th:['on','ma','ku','yu'], s:[[[11,12,1,2,3],'カニの季節']], h:'外湯めぐり・柳の通り'},
  {n:'姫路', q:'兵庫県姫路市', w:'姫路市', p:[34.839,134.694], th:['re'], s:[[[4],'姫路城の桜']], h:'姫路城・好古園'},
  {n:'白浜', q:'和歌山県白浜町', w:'白浜町', p:[33.678,135.348], th:['on','um'], s:[[[7,8],'海水浴']], h:'白良浜・温泉'},
  {n:'高野山', q:'和歌山県高野町', w:'高野山', p:[34.213,135.586], th:['re','sh'], s:[[[11],'紅葉']], h:'奥之院・宿坊に泊まる'},
  {n:'熊野古道', q:'和歌山県田辺市', w:'熊野古道', p:[33.84,135.77], th:['re','sh','on'], s:[], h:'古道歩き・熊野本宮大社'},
  {n:'出雲', q:'島根県出雲市', w:'出雲市', p:[35.367,132.755], th:['re','ku'], s:[], h:'出雲大社・出雲そば'},
  {n:'倉敷', q:'岡山県倉敷市', w:'倉敷市', p:[34.596,133.772], th:['ma','ar','re'], s:[], h:'美観地区・大原美術館'},
  {n:'宮島', q:'広島県廿日市市', w:'厳島', p:[34.296,132.32], th:['re','um','ku'], s:[[[11],'紅葉谷'],[[11,12,1,2],'牡蠣']], h:'厳島神社・弥山'},
  {n:'尾道', q:'広島県尾道市', w:'尾道市', p:[34.409,133.205], th:['ma','um'], s:[], h:'坂道と寺の町・しまなみ海道'},
  {n:'直島', q:'香川県直島町', w:'直島', p:[34.46,133.995], th:['ar','um'], s:[], h:'島の美術館・屋外の作品'},
  {n:'道後温泉', q:'愛媛県松山市', w:'道後温泉', p:[33.852,132.786], th:['on','re'], s:[], h:'道後温泉本館・松山城'},
  {n:'高知', q:'高知県高知市', w:'高知市', p:[33.559,133.531], th:['ku','ma'], s:[], h:'ひろめ市場・日曜市・かつお'},
  {n:'福岡', q:'福岡県福岡市', w:'福岡市', p:[33.59,130.402], th:['ku','ma'], s:[], h:'屋台・ラーメン・博多の町'},
  {n:'太宰府', q:'福岡県太宰府市', w:'太宰府市', p:[33.519,130.535], th:['re'], s:[[[2,3],'梅']], h:'太宰府天満宮・九州国立博物館'},
  {n:'長崎', q:'長崎県長崎市', w:'長崎市', p:[32.75,129.878], th:['re','ma','ku'], s:[], h:'稲佐山の夜景・グラバー園'},
  {n:'阿蘇', q:'熊本県阿蘇市', w:'阿蘇市', p:[32.952,131.12], th:['sh','on'], s:[[[5,6,7,8,9,10],'草原の緑']], h:'草千里・火口の眺め'},
  {n:'由布院', q:'大分県由布市', w:'由布院温泉', p:[33.263,131.356], th:['on','ma'], s:[], h:'金鱗湖・湯の坪街道'},
  {n:'別府', q:'大分県別府市', w:'別府市', p:[33.284,131.491], th:['on'], s:[], h:'地獄めぐり・砂湯'},
  {n:'屋久島', q:'鹿児島県屋久島町', w:'屋久島', p:[30.358,130.528], th:['sh'], s:[[[4,5,10,11],'山歩きによい季節']], h:'縄文杉・白谷雲水峡'},
  {n:'那覇', q:'沖縄県那覇市', w:'那覇市', p:[26.212,127.679], th:['um','ku','re','ma'], s:[[[4,5,6,7,8,9,10],'海の季節']], h:'国際通り・首里城・市場'},
  {n:'石垣島', q:'沖縄県石垣市', w:'石垣島', p:[24.34,124.156], th:['um','sh'], s:[[[5,6,7,8,9,10],'海の季節']], h:'川平湾・離島めぐり'}
];
/* 出発地：都道府県庁の位置 */
var PREF_POS = {'北海道':[43.064,141.347],'青森県':[40.824,140.740],'岩手県':[39.704,141.153],'宮城県':[38.269,140.872],'秋田県':[39.719,140.102],'山形県':[38.240,140.364],'福島県':[37.750,140.468],
  '茨城県':[36.342,140.447],'栃木県':[36.566,139.884],'群馬県':[36.391,139.061],'埼玉県':[35.857,139.649],'千葉県':[35.605,140.123],'東京都':[35.690,139.692],'神奈川県':[35.448,139.643],
  '新潟県':[37.902,139.023],'富山県':[36.695,137.211],'石川県':[36.594,136.626],'福井県':[36.065,136.222],'山梨県':[35.664,138.568],'長野県':[36.651,138.181],'岐阜県':[35.391,136.722],'静岡県':[34.977,138.383],'愛知県':[35.180,136.907],
  '三重県':[34.730,136.509],'滋賀県':[35.004,135.868],'京都府':[35.021,135.756],'大阪府':[34.686,135.520],'兵庫県':[34.691,135.183],'奈良県':[34.685,135.833],'和歌山県':[34.226,135.168],
  '鳥取県':[35.504,134.238],'島根県':[35.472,133.051],'岡山県':[34.662,133.935],'広島県':[34.397,132.460],'山口県':[34.186,131.471],
  '徳島県':[34.066,134.559],'香川県':[34.340,134.043],'愛媛県':[33.842,132.766],'高知県':[33.560,133.531],
  '福岡県':[33.607,130.418],'佐賀県':[33.249,130.299],'長崎県':[32.745,129.874],'熊本県':[32.790,130.742],'大分県':[33.238,131.613],'宮崎県':[31.911,131.424],'鹿児島県':[31.560,130.558],'沖縄県':[26.212,127.681]};
var FIND_DAYS = [['', '決めていない'], ['1', '日帰り'], ['2', '1\u00a0泊\u00a02\u00a0日'], ['3', '2\u00a0泊\u00a03\u00a0日'], ['4', '3\u00a0泊以上']];
var findSt = null;
function findState(){
  if (findSt) return findSt;
  var saved = {}; try { saved = JSON.parse(localStorage.getItem('tabi-shiori-find') || '{}'); } catch(e){}
  findSt = {th:[], month:'', days:'', from:PREF_POS[saved.from] ? saved.from : '', shown:12};
  return findSt;
}
/* 旅の中から開いたときは、その旅の時期と日数を入れておく */
function findFromTrip(t){
  var f = findState(), s = pd(t.start);
  if (s) f.month = String(s.getMonth() + 1);
  f.days = String(Math.min(4, Math.max(1, t.days)));
}
function findDist(x, from){ var o = PREF_POS[from]; return o ? distKm(o[0], o[1], x.p[0], x.p[1]) : null; }
function findReach(km){
  if (km == null) return null;
  if (km <= 100) return {lv:1, text:'近場（片道 1〜2 時間くらい）'};
  if (km <= 300) return {lv:2, text:'中くらい（片道 2〜4 時間くらい）'};
  if (km <= 700) return {lv:3, text:'遠め（新幹線で長く乗るか、飛行機）'};
  return {lv:4, text:'遠く（飛行機が早い）'};
}
/* 日数に対して、行き帰りの時間がちょうどよいか */
function findFits(days, lv){ if (!days || !lv) return null; return lv <= {1:1, 2:3, 3:4, 4:4}[days]; }
function findSeason(x, month){ if (!month) return null; for (var i = 0; i < x.s.length; i++) if (x.s[i][0].indexOf(month) >= 0) return x.s[i][1]; return null; }
function findRank(){
  var f = findState(), month = parseInt(f.month, 10) || 0, days = parseInt(f.days, 10) || 0;
  return FIND.map(function(x, i){
    var hit = f.th.filter(function(k){ return x.th.indexOf(k) >= 0; });
    var km = findDist(x, f.from), rc = findReach(km), fit = findFits(days, rc && rc.lv), ss = findSeason(x, month);
    var score = hit.length * 3 + (ss ? 2 : 0) + (fit === true ? 2 : fit === false ? -3 : 0);
    return {x:x, i:i, hit:hit, km:km, rc:rc, fit:fit, ss:ss, score:score};
  }).filter(function(r){ return !f.th.length || r.hit.length; })
    .sort(function(a, b){ return (b.score - a.score) || ((a.km == null ? 0 : a.km) - (b.km == null ? 0 : b.km)) || (a.i - b.i); });
}
/* 写真：表示している候補の分だけ、まとめて 2 回の問い合わせで集める */
var findImg = {};
function findImgCache(){ try { return JSON.parse(localStorage.getItem('tabi-shiori-findimg') || '{}'); } catch(e){ return {}; } }
function loadFindImgs(list){
  var c = findImgCache(), need = [];
  list.forEach(function(x){
    if (findImg[x.w]) return;
    var v = c[x.w]; if (v && Date.now() - v.at < 30 * 864e5) { findImg[x.w] = v; return; }
    findImg[x.w] = {status:'busy'}; need.push(x.w);
  });
  if (!need.length) return;
  var api = 'https://ja.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*';
  var done = function(map){
    var all = findImgCache();
    need.forEach(function(w){ var v = map[w] || {status:'none', at:Date.now()}; findImg[w] = v; all[w] = v; });
    try { localStorage.setItem('tabi-shiori-findimg', JSON.stringify(all)); } catch(e){}
    if (ui.view === 'find') need.forEach(function(w){ var el = document.querySelector('[data-find-img="' + CSS.escape(w) + '"]'); if (el) el.outerHTML = findPhoto(w); });
  };
  fetch(api + '&redirects=1&prop=pageimages&piprop=thumbnail|name&pithumbsize=640&titles=' + encodeURIComponent(need.join('|')), {headers:{'Api-User-Agent':WIKI_UA}})
    .then(function(r){ return r.json(); })
    .then(function(j){
      var q0 = j.query || {}, back = {};
      (q0.normalized || []).concat(q0.redirects || []).forEach(function(m){ back[m.to] = back[m.from] || m.from; });
      var files = {};
      (q0.pages || []).forEach(function(p){
        if (!p.thumbnail || !p.pageimage || /\.(svg|gif)$/i.test(p.pageimage)) return;
        files['File:' + p.pageimage] = {w:back[p.title] || p.title, src:safeUrl(p.thumbnail.source)};
      });
      var names = Object.keys(files); if (!names.length) return {};
      return fetch(api + '&prop=imageinfo&iiprop=extmetadata|url&iiextmetadatafilter=Artist|LicenseShortName|NonFree|Attribution&titles=' + encodeURIComponent(names.join('|')), {headers:{'Api-User-Agent':WIKI_UA}})
        .then(function(r){ return r.json(); })
        .then(function(k){
          var out = {}, kq = k.query || {}, kb = {};
          (kq.normalized || []).forEach(function(m){ kb[m.to] = m.from; });
          (kq.pages || []).forEach(function(pg){
            var f = files[kb[pg.title] || pg.title] || files[pg.title], ii = (pg.imageinfo || [])[0]; if (!f || !ii) return;
            var m = ii.extmetadata || {}, val = function(x){ return m[x] ? stripHtml(m[x].value) : ''; };
            if (val('NonFree') === 'true' || !val('LicenseShortName')) return;
            out[f.w] = {status:'ok', src:f.src, credit:{artist:val('Attribution') || val('Artist') || '作者不明', license:val('LicenseShortName'), page:safeUrl(ii.descriptionurl || '')}, at:Date.now()};
          });
          return out;
        });
    })
    .then(function(map){ done(map || {}); })
    .catch(function(){ need.forEach(function(w){ findImg[w] = {status:'none', at:0}; }); if (ui.view === 'find') need.forEach(function(w){ var el = document.querySelector('[data-find-img="' + CSS.escape(w) + '"]'); if (el) el.outerHTML = findPhoto(w); }); });
}
function findPhoto(w){
  var v = findImg[w];
  if (v && v.status === 'ok') return '<span class="fcard__phw" data-find-img="' + esc(w) + '"><span class="fcard__ph"><img src="' + esc(v.src) + '" alt="" loading="lazy" decoding="async"></span><a class="fcard__cr" href="' + esc(v.credit.page) + '" target="_blank" rel="noopener">写真：' + esc(String(v.credit.artist).slice(0, 24)) + '（' + esc(v.credit.license) + '）</a></span>';
  return '<span class="fcard__phw" data-find-img="' + esc(w) + '"><span class="fcard__ph fcard__ph--none' + (v && v.status === 'busy' ? ' fcard__ph--busy' : '') + '" aria-hidden="true">' + icon('image', {size:24}) + '</span></span>';
}
function findCard(r, from){
  var x = r.x, t = from;
  var tags = r.hit.map(function(k){ return '<span class="fchip fchip--on">' + esc(FIND_THL[k]) + '</span>'; }).join('') +
    x.th.filter(function(k){ return r.hit.indexOf(k) < 0; }).map(function(k){ return '<span class="fchip">' + esc(FIND_THL[k]) + '</span>'; }).join('');
  var why = [];
  if (r.ss) why.push('<li class="fwhy--season">' + icon('calendar') + '<span>例年 ' + esc(findState().month) + ' 月：' + esc(r.ss) + '</span></li>');
  if (r.rc) why.push('<li class="' + (r.fit === false ? 'fwhy--far' : '') + '">' + icon('train') + '<span>' + esc(r.rc.text) + '・直線 ' + Math.round(r.km) + NB + 'km' + (r.fit === false ? '。この日数だと移動が長め' : '') + '</span></li>');
  return '<li class="fcard">' + findPhoto(x.w) +
    '<div class="fcard__body"><h3 class="fcard__name">' + esc(x.n) + '<small>' + esc(prefOf(x.q)) + '</small></h3>' +
    '<p class="fcard__hl">' + esc(x.h) + '</p><p class="fcard__tags">' + tags + '</p>' + (why.length ? '<ul class="fcard__why">' + why.join('') + '</ul>' : '') +
    '<div class="fcard__acts">' + (store.readOnly ? '' : '<button type="button" class="km1-btn km1-btn--sm km1-btn--primary" data-act="find-pick" data-i="' + r.i + '">' + (t ? 'この旅の行き先にする' : 'ここで旅をつくる') + '<span class="sr">（' + esc(x.n) + '）</span></button>') +
      '<a class="km1-btn km1-btn--sm km1-btn--subtle" href="https://ja.wikipedia.org/wiki/' + encodeURIComponent(x.w) + '" target="_blank" rel="noopener">' + icon('open-external') + 'Wikipedia<span class="sr">で「' + esc(x.n) + '」を読む</span></a>' +
      '<a class="km1-btn km1-btn--sm km1-btn--subtle" href="https://www.google.com/search?q=' + encodeURIComponent(x.n + ' 観光 公式') + '" target="_blank" rel="noopener">' + icon('search') + '公式の観光案内<span class="sr">（' + esc(x.n) + '）を探す</span></a></div></div></li>';
}
function renderFind(){
  var f = findState(), from = ui.findTrip ? find(data.trips, ui.findTrip) : null;
  var list = findRank(), shown = list.slice(0, f.shown);
  var opt = function(v, l, cur){ return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>'; };
  var h = '<div class="main__inner main__inner--wide find">' +
    (from ? '<a class="km1-btn km1-btn--subtle back" href="#trip-' + esc(from.id) + '-info">' + icon('chevron-left') + '「' + esc(from.title || '名前のない旅') + '」に戻る</a>' : '<a class="km1-btn km1-btn--subtle back" href="#">' + icon('chevron-left') + '旅の一覧</a>') +
    '<h1 class="find__title">行き先から探す</h1><p class="find__lead">したいこと・時期・日数・出発地を選ぶと、合う行き先を並べます。</p>' +
    '<div class="km1-seg find__mode" role="radiogroup" aria-label="見せ方">' + [['list', '候補を並べる'], ['cal', '季節のカレンダー']].map(function(v){ var on = (ui.findMode || 'list') === v[0]; return '<button type="button" role="radio" aria-checked="' + on + '" class="km1-seg__opt' + (on ? ' km1-seg__opt--on' : '') + '" data-act="find-mode" data-mode="' + v[0] + '" tabindex="' + (on ? 0 : -1) + '">' + v[1] + '</button>'; }).join('') + '</div>' +
    '';
  if (ui.findMode === 'cal') return h + findCalendar() + '</div>';
  loadFindImgs(shown.map(function(r){ return r.x; }));
  h += '<form class="find__form" id="find-form" data-form="find" onsubmit="return false">' +
      '<fieldset class="find__th"><legend>したいこと（いくつでも）</legend><div class="find__chips">' + FIND_TH.map(function(x){
        return '<label class="fpick"><input type="checkbox" name="th" value="' + x[0] + '"' + (f.th.indexOf(x[0]) >= 0 ? ' checked' : '') + '><span>' + x[1] + '</span></label>'; }).join('') + '</div></fieldset>' +
      '<div class="frow find__row">' +
        field('find-month', '時期', '<select class="km1-select" id="find-month" name="month">' + opt('', '決めていない', f.month) + [1,2,3,4,5,6,7,8,9,10,11,12].map(function(m){ return opt(m, m + ' 月', f.month); }).join('') + '</select>') +
        field('find-days', '日数', '<select class="km1-select" id="find-days" name="days">' + FIND_DAYS.map(function(d){ return opt(d[0], d[1], f.days); }).join('') + '</select>') +
        field('find-from', '出発地', '<select class="km1-select" id="find-from" name="from">' + opt('', '選ばない', f.from) + Object.keys(PREF_POS).map(function(p){ return opt(p, p, f.from); }).join('') + '</select>') +
      '</div></form>' +
    secHead('合う行き先') +
    '<p class="find__count" role="status">' + (list.length ? list.length + NB + 'か所' + (f.th.length ? '（選んだことのどれかができる所）' : '') : '選んだことができる行き先が、この一覧にはありません。選ぶ数を減らしてみてください。') + '</p>' +
    '<ul class="fgrid">' + shown.map(function(r){ return findCard(r, from); }).join('') + '</ul>' +
    (list.length > shown.length ? '<p class="find__more"><button type="button" class="km1-btn" data-act="find-more">もっと見る（あと ' + (list.length - shown.length) + NB + 'か所）</button></p>' : '') +
    '<p class="sec-note">並び順は、選んだことに合う数、その月の例年の見どころがあるか、日数に対して行き帰りが長すぎないか、出発地からの近さだけで決めています。広告や掲載料による順位付けはしていません。' +
    '見どころの時期は例年の目安で、年によって前後します。開花・紅葉・営業の期間は、公式の観光案内で確かめてください。距離は都道府県庁からの直線距離で、所要時間ではありません。' +
    '写真は Wikipedia の記事の代表写真（Wikimedia Commons）で、作者とライセンスを写真の下に出しています。' + (f.from ? '出発地はこの端末にだけ覚えておきます。' : '') + '</p></div>';
  return h;
}
document.addEventListener('change', function(e){
  var fm = e.target.form; if (!fm || fm.dataset.form !== 'find') return;
  var f = findState();
  f.th = $$('input[name=th]:checked', fm).map(function(x){ return x.value; });
  f.month = fm.elements.month.value; f.days = fm.elements.days.value; f.from = fm.elements.from.value; f.shown = 12;
  try { localStorage.setItem('tabi-shiori-find', JSON.stringify({from:f.from})); } catch(err){}
  focusAfter = e.target.id ? '#' + e.target.id : '#find-form input[value="' + e.target.value + '"]'; render();
});
function findPick(i){
  var x = FIND[i]; if (!x) return;
  var t = ui.findTrip ? find(data.trips, ui.findTrip) : null;
  if (t) {
    var old = t.destination;
    t.destination = x.q; commit(); focusAfter = '#info-dest'; go('#trip-' + t.id + '-info');
    toast('行き先を「' + x.q + '」にしました。', {kind:'success', action:old ? '元に戻す' : null, onAction:old ? function(){ t.destination = old; commit(); render(); } : null});
    return;
  }
  var f = findState(), dd = parseInt(f.days, 10) || 0;
  newTripDialog({title:x.n + (dd ? ' ' + nightsLabel(dd === 4 ? 4 : dd) : ''), destination:x.q});
}
