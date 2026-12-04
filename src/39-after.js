/* ---------- 旅のあと：行った場所の地図、次の旅への引き継ぎ、フォトブック ---------- */

/* ===== 行った場所の地図 =====
   都道府県を同じ大きさの四角に置いた地図（タイルの地図）。行った所は塗りと斜線、これから行く所は点線の枠で、色だけに頼らない。 */
var PREF_TILE = {'北海道':[13,0],'青森県':[13,1],'秋田県':[12,2],'岩手県':[13,2],'山形県':[12,3],'宮城県':[13,3],
  '福井県':[8,4],'石川県':[9,4],'富山県':[10,4],'新潟県':[11,4],'福島県':[12,4],
  '島根県':[3,5],'鳥取県':[4,5],'兵庫県':[5,5],'京都府':[6,5],'滋賀県':[7,5],'岐阜県':[8,5],'長野県':[9,5],'群馬県':[10,5],'栃木県':[11,5],'茨城県':[12,5],
  '山口県':[2,6],'広島県':[3,6],'岡山県':[4,6],'大阪府':[5,6],'奈良県':[6,6],'三重県':[7,6],'愛知県':[8,6],'山梨県':[9,6],'埼玉県':[10,6],'東京都':[11,6],'千葉県':[12,6],
  '福岡県':[1,7],'愛媛県':[3,7],'香川県':[4,7],'和歌山県':[6,7],'静岡県':[9,7],'神奈川県':[10,7],
  '長崎県':[0,8],'佐賀県':[1,8],'大分県':[2,8],'高知県':[3,8],'徳島県':[4,8],'熊本県':[1,9],'宮崎県':[2,9],'鹿児島県':[1,10],'沖縄県':[0,11]};
var PREF_RE = /(北海道|東京都|京都府|大阪府|青森県|岩手県|宮城県|秋田県|山形県|福島県|茨城県|栃木県|群馬県|埼玉県|千葉県|神奈川県|新潟県|富山県|石川県|福井県|山梨県|長野県|岐阜県|静岡県|愛知県|三重県|滋賀県|兵庫県|奈良県|和歌山県|鳥取県|島根県|岡山県|広島県|山口県|徳島県|香川県|愛媛県|高知県|福岡県|佐賀県|長崎県|熊本県|大分県|宮崎県|鹿児島県|沖縄県)/g;
function tripPrefs(t){
  var s = {}, add = function(x){ String(x || '').replace(PREF_RE, function(m){ s[m] = 1; return m; }); };
  add(t.destination); t.stays.forEach(function(x){ add(x.name + ' ' + (x.address || '')); }); t.items.forEach(function(it){ if (it.cat !== 'move') add(it.place); });
  return Object.keys(s);
}
function tripEnded(t){ var s = pd(t.start); return !!s && diffDays(addDays(s, t.days - 1), today()) > 0; }
function visitedData(){
  var went = {}, plan = {};
  data.trips.forEach(function(t){ var ps = tripPrefs(t), ended = tripEnded(t); ps.forEach(function(p){ var m = ended ? went : plan; (m[p] = m[p] || []).push(t); }); });
  return {went:went, plan:plan};
}
function renderVisited(){
  var V = visitedData(), n = Object.keys(V.went).length, cell = 40, gap = 4, W = 14 * (cell + gap), H = 12 * (cell + gap);
  var tiles = Object.keys(PREF_TILE).map(function(p){
    var xy = PREF_TILE[p], x = xy[0] * (cell + gap), y = xy[1] * (cell + gap), w = !!V.went[p], pl = !w && !!V.plan[p];
    var lab = p.replace(/[都府県]$/, '').replace('北海道', '北海道');
    return '<g class="vt' + (w ? ' vt--went' : pl ? ' vt--plan' : '') + '"><title>' + esc(p + (w ? '：行った（' + V.went[p].map(function(t){ return t.title || '旅'; }).join('、') + '）' : pl ? '：これから行く' : '')) + '</title>' +
      '<rect x="' + x + '" y="' + y + '" width="' + cell + '" height="' + cell + '" rx="4"/>' + (w ? '<rect x="' + x + '" y="' + y + '" width="' + cell + '" height="' + cell + '" rx="4" fill="url(#vt-hatch)"/>' : '') +
      '<text x="' + (x + cell / 2) + '" y="' + (y + cell / 2 + 4) + '" text-anchor="middle">' + esc(lab.length > 3 ? lab.slice(0, 3) : lab) + '</text></g>';
  }).join('');
  var rows = Object.keys(PREF_TILE).filter(function(p){ return V.went[p] || V.plan[p]; });
  var h = '<div class="main__inner main__inner--wide visited"><a class="km1-btn km1-btn--subtle back" href="#">' + icon('chevron-left') + '旅の一覧</a>' +
    '<h1 class="find__title">行った場所の地図</h1><p class="find__lead">これまでの旅で行った都道府県です。行き先・宿の住所・予定の場所に書かれた都道府県から数えています。</p>' +
    '<p class="visited__count"><span class="num">' + n + '</span> / 47 都道府県</p>' +
    '<div class="visited__map" tabindex="0" role="region" aria-label="都道府県の地図（横にスクロールできます）"><svg viewBox="-2 -2 ' + (W + 4) + ' ' + (H + 4) + '" role="img" aria-label="行った都道府県の地図。行った所 ' + n + '、これから行く所 ' + Object.keys(V.plan).filter(function(p){ return !V.went[p]; }).length + '"><defs><pattern id="vt-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="rgba(255,255,255,.35)" stroke-width="2"/></pattern></defs>' + tiles + '</svg></div>' +
    '<p class="visited__legend"><span class="vl vl--went"></span>行った（塗りと斜線）<span class="vl vl--plan"></span>これから行く（点線）<span class="vl"></span>まだ</p>';
  h += '<section class="sec">' + secHead('都道府県ごとの旅', {count:rows.length + NB + 'か所'}) + (rows.length ? '<ul class="km1-list km1-list--dividers">' + rows.map(function(p){
    var ts = (V.went[p] || []).concat(V.plan[p] || []);
    return '<li class="km1-li"><div class="km1-li__primary km1-li__primary--static"><span class="km1-li__text"><span class="km1-li__title">' + esc(p) + (V.went[p] ? badge('行った', 'brand') : badge('これから')) + '</span><span class="km1-li__desc">' +
      ts.map(function(t){ return '<a class="km1-link" href="#trip-' + esc(t.id) + '">' + esc(t.title || '名前のない旅') + '</a>' + (pd(t.start) ? '（' + esc(tripRange(t)) + '）' : ''); }).join('、') + '</span></span></div></li>';
  }).join('') + '</ul>' : emptyRow('行き先に都道府県の名前（例：石川県金沢市）を入れた旅が終わると、ここに出ます。')) + '</section>';
  return h + '<p class="sec-note">地図は都道府県を同じ大きさの四角で並べたもので、実際の形や広さとは違います。</p></div>';
}

/* ===== 次の旅への引き継ぎ ===== */
function carryDialog(t){
  var opts = [['members', '参加する人', t.members.length], ['packing', '持ち物（準備の印は外す）', t.packing.length], ['rules', 'きまり', t.rules.length], ['troubles', '困ったときの場面', t.troubles.length], ['contacts', '連絡先（宿は除く）', t.contacts.length], ['next', '「次の旅に生かすこと」をメモに', t.record && t.record.next ? 1 : 0]].filter(function(o){ return o[2]; });
  openDialog({title:'次の旅のひな形にする', submitLabel:'次の旅をつくる', focusSel:'#carry',
    body:'<p class="sec-note">「' + esc(t.title || '名前のない旅') + '」から引き継いで、新しい旅をつくります。いまの旅は変わりません。</p>' +
      field('cr-title', '次の旅の名前', '<input class="km1-input" id="cr-title" name="title" required>', '例：次の夏の旅', null, true) +
      field('cr-dest', '行き先', '<input class="km1-input" id="cr-dest" name="destination" aria-describedby="cr-dest-hint">', '決まっていなければ空で') +
      '<div class="frow">' + field('cr-start', '出発日', '<input type="date" class="km1-input" id="cr-start" name="start">', '', null, true) + field('cr-end', '最終日', '<input type="date" class="km1-input" id="cr-end" name="end">', '', null, true) + '</div>' +
      '<fieldset class="cat-pick"><legend>引き継ぐもの</legend><div class="share-opts">' + opts.map(function(o){ return '<label class="km1-check"><input type="checkbox" class="km1-check__box" name="o_' + o[0] + '" checked><span>' + esc(o[1]) + (o[0] !== 'next' ? '（' + o[2] + '）' : '') + '</span></label>'; }).join('') + '</div></fieldset>',
    onOpen:function(d){ var s = $('#cr-start', d), e = $('#cr-end', d); s.addEventListener('change', function(){ if (s.value && (!e.value || e.value < s.value)) e.value = s.value; }); },
    onSubmit:function(f, fail){
      var title = val(f, 'title'), s = pd(val(f, 'start')), e = pd(val(f, 'end'));
      if (!title) fail('title', '旅の名前を入力してください。');
      if (!s) fail('start', '出発日を選んでください。');
      if (!e || (s && e < s)) fail('end', '最終日を出発日と同じか、それより後にしてください。');
      if (!title || !s || !e || e < s) return false;
      var on = function(k){ var el = f.elements['o_' + k]; return !!(el && el.checked); };
      var re = function(list){ return clone(list).map(function(x){ x.id = uid(); return x; }); };
      var mIds = {}, members = on('members') ? t.members.map(function(m){ var nm = clone(m); nm.id = uid(); mIds[m.id] = nm.id; return nm; }) : [];
      var nt = {id:uid(), title:title, destination:val(f, 'destination'), start:iso(s), days:diffDays(s, e) + 1, members:members, cover:'brand', createdAt:Date.now()};
      if (on('packing')) nt.packing = re(t.packing).map(function(p){ p.done = false; p.doneBy = {}; if (p.owner && mIds[p.owner]) p.owner = mIds[p.owner]; return p; });
      if (on('rules')) nt.rules = re(t.rules);
      if (on('troubles')) nt.troubles = re(t.troubles);
      if (on('contacts')) nt.contacts = re(t.contacts.filter(function(c){ return !/宿|ホテル|旅館/.test(c.name || ''); }));
      if (on('next')) nt.notes = [{id:uid(), title:'前の旅（' + (t.title || '') + '）から', body:t.record.next}];
      nt = normalizeTrip(nt); data.trips.push(nt); commit(); dlgState.focusSel = null;
      setTimeout(function(){ focusAfter = '#tab-schedule'; go('#trip-' + nt.id + '-schedule'); toast('「' + title + '」をつくりました。「' + (t.title || '前の旅') + '」から引き継いでいます。', {kind:'success'}); }, 0);
      return true;
    }});
}

/* ===== フォトブック（写真は端末の中のまま。印刷・PDF で保存） ===== */
function pbPages(t){
  var P = [], recs = [];
  for (var d = 1; d <= t.days; d++) { var r = t.record.days[String(d)]; if (r && (r.photos.length || r.text)) recs.push({d:d, r:r}); }
  var first = recs.reduce(function(a, x){ return a || x.r.photos[0]; }, null), di = getDestImg(t.destination);
  var coverImg = t.coverPhoto && /^data:image\//.test(t.coverPhoto) ? '<img src="' + esc(t.coverPhoto) + '" alt="">' : first ? '<img data-photo="' + esc(first.id) + '" alt="">' : di && di.status === 'ok' ? '<img src="' + esc(di.src) + '" alt="">' : '';
  P.push('<section class="pb-page pb-cover"><div class="pb-cover__ph" data-photo-box>' + coverImg + '</div><div class="pb-cover__text"><p class="pb-cover__dates">' + esc(tripRange(t, true)) + '　' + esc(nightsLabel(t.days)) + '</p><h1 class="pb-cover__title">' + esc(t.title || '旅') + '</h1>' + (t.destination ? '<p class="pb-cover__dest">' + esc(t.destination) + '</p>' : '') + (t.members.length ? '<p class="pb-cover__who">' + esc(memberNames(t).join('・')) + '</p>' : '') + '</div></section>');
  var fig = function(p, cls){ return '<figure class="pb-fig ' + (cls || '') + '" data-photo-box><img data-photo="' + esc(p.id) + '" alt="' + esc(p.cap || '') + '">' + (p.cap ? '<figcaption>' + esc(p.cap) + '</figcaption>' : '') + '</figure>'; };
  recs.forEach(function(x){
    var ph = x.r.photos.slice(), dt = dayDate(t, x.d), wx = REC_WX.filter(function(w){ return w[0] === x.r.weather; })[0];
    var head = '<header class="pb-day"><span class="pb-day__n" style="--day-c:' + dayStyle(x.d).v + '">' + x.d + '</span><span class="pb-day__t">' + x.d + NB + '日目' + (dt ? '　' + esc(md(dt)) : '') + (wx && wx[0] ? '　' + esc(wx[1]) : '') + '</span></header>';
    var firstN = x.r.text ? 2 : 3, chunk = ph.splice(0, firstN);
    P.push('<section class="pb-page">' + head + (x.r.text ? '<p class="pb-text">' + esc(x.r.text) + '</p>' : '') + '<div class="pb-grid pb-grid--' + chunk.length + (x.r.text ? ' pb-grid--short' : '') + '">' + chunk.map(function(p, i){ return fig(p, chunk.length === 3 && i === 0 ? 'pb-fig--big' : ''); }).join('') + '</div></section>');
    while (ph.length) { var c = ph.splice(0, 4); P.push('<section class="pb-page"><div class="pb-grid pb-grid--' + c.length + ' pb-grid--full">' + c.map(function(p){ return fig(p); }).join('') + '</div></section>'); }
  });
  if (t.record.review || t.record.next) P.push('<section class="pb-page pb-end"><h2>ふりかえり</h2>' + (t.record.review ? '<h3>いちばんよかったこと</h3><p class="pb-text">' + esc(t.record.review) + '</p>' : '') + (t.record.next ? '<h3>次の旅に生かすこと</h3><p class="pb-text">' + esc(t.record.next) + '</p>' : '') + '</section>');
  return P;
}
function renderPhotobook(){
  var t = trip(); if (!t) return '<div class="main__inner"><p class="empty-row">旅が見つかりませんでした。</p></div>';
  var paper = ui.pbPaper || 'a5', P = pbPages(t), nph = Object.keys(t.record.days).reduce(function(s, k){ return s + (+k <= t.days ? t.record.days[k].photos.length : 0); }, 0);
  var h = '<div class="pb-wrap"><div class="bk-toolbar no-print"><a class="km1-btn km1-btn--subtle" href="#trip-' + esc(t.id) + '-record">' + icon('chevron-left') + 'アルバムに戻る</a>' +
    '<div class="km1-seg" role="radiogroup" aria-label="紙の大きさ">' + [['a5', 'A5'], ['a4', 'A4']].map(function(v){ var on = paper === v[0]; return '<button type="button" role="radio" aria-checked="' + on + '" class="km1-seg__opt' + (on ? ' km1-seg__opt--on' : '') + '" data-act="pb-paper" data-paper="' + v[0] + '" tabindex="' + (on ? 0 : -1) + '">' + v[1] + '</button>'; }).join('') + '</div>' +
    '<button type="button" class="km1-btn km1-btn--primary push" data-act="pb-print">' + icon('print') + '印刷・PDF で保存</button></div>' +
    '<p class="bk-hint no-print">' + P.length + NB + 'ページ・写真 ' + nph + NB + '枚。写真はこの端末に保存したものを使い、どこにも送りません。' + (nph ? '' : '「アルバム」で写真を入れると、写真が大きく並ぶページになります。') + '</p>' +
    '<div class="pb pb--' + paper + '">' + P.join('') + '</div></div>';
  return h;
}
/* 紙の大きさは、フォトブックを開いているあいだずっと入れておく（ブラウザの印刷から直接印刷しても合うように） */
function pbPageStyle(){
  var el = document.getElementById('page-style');
  if (!el) { el = document.createElement('style'); el.id = 'page-style'; document.head.appendChild(el); }
  el.textContent = '@page{size:' + ((ui.pbPaper || 'a5') === 'a4' ? 'A4' : 'A5') + ' portrait;margin:0}';
}
function pbPrint(){
  pbPageStyle();
  try { window.print(); } catch(err){ toast('印刷画面を開けませんでした。このページを新しいタブで開いてから押してください。', {kind:'warning'}); }
}
