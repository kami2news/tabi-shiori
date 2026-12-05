/* ---------- 旅行中：今日のモード、立て替えをすばやく、運行情報と気象警報、もしものとき ---------- */

/* ===== 気象警報・注意報（気象庁の発表を、そのまま出す。予報や判断はこのサイトでは作らない） =====
   2026 年 5 月 29 日からの新しい防災気象情報にあわせ、bosai/warning/data/r8/{office}.json を読む。
   大雨・土砂災害・河川氾濫・高潮は名前と段階が変わったので、種類の名前はこのサイトで付けず「気象庁のページで確かめる」にする。
   名前の変わっていない警報・注意報だけ、種類の名前を出す。 */
var WARN_NAME = {'02':'暴風雪警報', '05':'暴風警報', '06':'大雪警報', '07':'波浪警報', '13':'風雪注意報', '14':'雷注意報', '15':'強風注意報', '16':'波浪注意報', '17':'融雪注意報',
  '20':'濃霧注意報', '21':'乾燥注意報', '22':'なだれ注意報', '23':'低温注意報', '24':'霜注意報', '25':'着氷注意報', '26':'着雪注意報', '32':'暴風雪特別警報', '35':'暴風特別警報', '36':'大雪特別警報', '37':'波浪特別警報'};
var warnSt = {key:'', status:'idle', data:null};
function warnArea(t){
  var city = cityOf(t.destination || ''), a = jmaAreas; if (!a || !a.class20s) return null;
  var c20 = Object.keys(a.class20s).filter(function(k){ return a.class20s[k].name === city; })[0];
  if (!c20) return null;
  var c15 = a.class20s[c20].parent, c10 = a.class15s && a.class15s[c15] ? a.class15s[c15].parent : null, off = c10 && a.class10s && a.class10s[c10] ? a.class10s[c10].parent : null;
  return off ? {c20:c20, office:off, name:a.class20s[c20].name} : null;
}
function loadWarn(t, force){
  var key = (t.destination || '').trim(); if (!key) return;
  if (!force && warnSt.key === key && warnSt.status !== 'idle') return;
  warnSt = {key:key, status:'busy', data:null};
  jmaOffice(key).then(function(){
    var ar = warnArea(t); if (!ar) throw new Error('area');
    return fetch('https://www.jma.go.jp/bosai/warning/data/r8/' + ar.office + '.json').then(function(r){ if (!r.ok) throw new Error('http'); return r.json(); }).then(function(list){
      var act = [], heads = [], latest = '', office = '';
      (Array.isArray(list) ? list : [list]).forEach(function(e){
        var it = ((e.warning && e.warning.class20Items) || []).filter(function(x){ return x.areaCode === ar.c20; })[0];
        if (e.reportDatetime > latest) { latest = e.reportDatetime; office = e.publishingOffice || office; }
        if (!it) return;
        var on = (it.kinds || []).filter(function(k){ return k.code && (k.status === '発表' || k.status === '継続'); });
        on.forEach(function(k){
          var nm = WARN_NAME[k.code], ty = (k.properties || []).map(function(p){ return p.type; }).filter(function(x){ return x && !/危険度/.test(x); })[0];
          if (nm && ty && nm.indexOf(ty) < 0) nm = '';
          act.push({name:nm || '', status:k.status});
        });
        if (on.length && e.headlineText) heads.push(e.headlineText);
      });
      warnSt = {key:key, status:'ok', data:{area:ar, act:act, heads:heads, at:latest, office:office}};
    });
  }).catch(function(){ warnSt = {key:key, status:'error', data:null}; }).then(function(){ var el = document.getElementById('warn-box'); var tt = trip(); if (el && tt) el.outerHTML = warnBox(tt); });
}
function jmaWarnUrl(ar){ return 'https://www.jma.go.jp/bosai/warning/#area_type=class20s&area_code=' + (ar ? ar.c20 : ''); }
function warnBox(t){
  var h = '<section class="sec warn-box" id="warn-box" aria-labelledby="warn-title">' + secHead('気象警報・注意報', {id:'warn-title', sub:'気象庁'});
  if (!t.destination) return h + emptyRow('「基本情報」で行き先を入れると、その市町村の警報・注意報が出ます。') + '</section>';
  if (warnSt.status === 'busy' || warnSt.status === 'idle') return h + '<p class="empty-row">気象庁の発表を読み込んでいます…</p></section>';
  if (warnSt.status === 'error') return h + '<p class="empty-row">読み込めませんでした。<a class="km1-link" href="https://www.jma.go.jp/bosai/warning/" target="_blank" rel="noopener">気象庁の警報・注意報のページ</a>で確かめてください。</p></section>';
  var d = warnSt.data, unnamed = d.act.filter(function(x){ return !x.name; }).length, named = d.act.filter(function(x){ return x.name; });
  h += '<p class="warn-box__area">' + icon('location') + esc(d.area.name) + '</p>';
  if (!d.act.length) h += '<p class="warn-box__none">' + icon('status-success') + 'いま発表されている警報・注意報はありません。</p>';
  else {
    h += '<ul class="warn-list">' + named.map(function(x){ return '<li class="' + (/警報/.test(x.name) ? 'is-warn' : '') + '">' + icon(/警報/.test(x.name) ? 'status-warning' : 'status-info') + esc(x.name) + '（' + esc(x.status) + '）</li>'; }).join('') +
      (unnamed ? '<li class="is-warn">' + icon('status-warning') + '大雨・土砂災害・河川氾濫・高潮などの情報が ' + unnamed + NB + '件出ています。段階（レベル）は気象庁のページで確かめてください。</li>' : '') + '</ul>';
    if (d.heads.length) h += d.heads.map(function(x){ return '<p class="warn-box__head">' + esc(x) + '</p>'; }).join('');
  }
  var at = d.at ? new Date(d.at) : null;
  h += '<p class="sec-note">出典：<a class="km1-link" href="' + esc(jmaWarnUrl(d.area)) + '" target="_blank" rel="noopener">気象庁ホームページ「警報・注意報」</a>' + (d.office ? '（' + esc(d.office) + (at ? '・' + (at.getMonth() + 1) + '/' + at.getDate() + ' ' + at.getHours() + ':' + String(at.getMinutes()).padStart(2, '0') + ' 発表' : '') + '）' : '') + '。発表された内容をそのまま並べています。最新の発表と段階は、リンク先で確かめてください。</p></section>';
  return h;
}

/* ===== 運行情報（各社のページを開くだけ） ===== */
var JR_INFO = {
  e:{label:'JR東日本 列車運行情報', url:'https://traininfo.jreast.co.jp/train_info/'},
  c:{label:'JR東海（運行情報はトップから）', url:'https://jr-central.co.jp/'},
  w:{label:'JR西日本 列車運行情報', url:'https://trafficinfo.westjr.co.jp/'},
  k:{label:'JR九州 運行情報', url:'https://www.jrkyushu.co.jp/trains/info/'},
  h:{label:'JR北海道 列車運行情報', url:'https://www3.jrhokkaido.co.jp/webunkou/'},
  s:{label:'JR四国 列車運行情報', url:'https://www.jr-shikoku.co.jp/info/'}
};
var PREF_JR = {'北海道':'h','青森県':'e','岩手県':'e','宮城県':'e','秋田県':'e','山形県':'e','福島県':'e','茨城県':'e','栃木県':'e','群馬県':'e','埼玉県':'e','千葉県':'e','東京都':'e','神奈川県':'e','新潟県':'e','長野県':'e','山梨県':'e',
  '静岡県':'c','愛知県':'c','岐阜県':'c','三重県':'c','富山県':'w','石川県':'w','福井県':'w','滋賀県':'w','京都府':'w','大阪府':'w','兵庫県':'w','奈良県':'w','和歌山県':'w','鳥取県':'w','島根県':'w','岡山県':'w','広島県':'w','山口県':'w',
  '徳島県':'s','香川県':'s','愛媛県':'s','高知県':'s','福岡県':'k','佐賀県':'k','長崎県':'k','熊本県':'k','大分県':'k','宮崎県':'k','鹿児島県':'k'};
function opsLinks(t){
  var L = [{label:'Yahoo!路線情報（全国の運行情報）', url:'https://transit.yahoo.co.jp/diainfo'}], seen = {};
  var add = function(k){ if (k && !seen[k] && JR_INFO[k]) { seen[k] = 1; L.push(JR_INFO[k]); } };
  var pf = /^(北海道|東京都|京都府|大阪府|.{2,3}県)/.exec(t.destination || ''); add(pf && PREF_JR[pf[1]]);
  add(PREF_JR[originOf(t).pref]);
  if (t.items.some(function(it){ return it.mode === 'shinkansen' && /のぞみ|ひかり|こだま/.test(it.title + (it.service || '')); })) add('c');
  t.items.filter(function(it){ return it.mode === 'plane' && it.service; }).forEach(function(it){ var s = it.service.replace(/\s|便/g, ''); L.push({label:it.service + ' の運航状況', url:'https://www.google.com/search?q=' + encodeURIComponent(s + ' 運航状況')}); });
  return L;
}
function opsBox(t){
  return '<section class="sec" id="ops-box">' + secHead('運行情報') + '<div class="ops-links">' + opsLinks(t).map(function(x){ return '<a class="km1-btn" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + icon('train') + esc(x.label) + icon('open-external') + '</a>'; }).join('') + '</div>' +
    '<p class="sec-note">各社の運行情報のページを開きます。遅れや運休はこのサイトでは調べていません。</p></section>';
}

/* ===== 今日のモード ===== */
function todayOf(t){ var d = todayDay(t); return {d:d || 1, real:!!d}; }
function nextItem(t, d, real){
  var its = sortItems(t.items.filter(function(it){ return it.day === d; })), now = new Date(), nm = now.getHours() * 60 + now.getMinutes();
  if (!real) return {cur:null, next:its[0] || null, nm:null, list:its};
  var cur = null, next = null;
  its.forEach(function(it){
    var s = minutesOf(it.start), e = minutesOf(it.end);
    if (s != null && s <= nm && (e != null ? e > nm : s + 60 > nm)) cur = it;
    if (!next && s != null && s > nm) next = it;
  });
  return {cur:cur, next:next, nm:nm, list:its};
}
function navUrl(t, it){
  if (it.cat === 'move') { var e = moveEnds(t, it); return e.to ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(withArea(t, e.to)) + '&travelmode=transit' : ''; }
  var p = itemPos(t, it); if (p) return 'https://www.google.com/maps/dir/?api=1&destination=' + p.lat.toFixed(6) + ',' + p.lng.toFixed(6) + '&travelmode=transit';
  var q = placeName(it); return q ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(withArea(t, q)) + '&travelmode=transit' : '';
}
function untilLabel(min){ if (min == null) return ''; if (min < 60) return 'あと ' + min + NB + '分'; var h = Math.floor(min / 60), m = min % 60; return 'あと ' + h + NB + '時間' + (m ? ' ' + m + NB + '分' : ''); }
function renderToday(){
  var t = trip();
  if (!t) return '<div class="main__inner"><p class="empty-row">旅が見つかりませんでした。</p></div>';
  loadWeather(t); loadWarn(t);
  var td = todayOf(t), d = ui.todayDay || td.d, real = td.real && d === td.d, N = nextItem(t, d, real), dt = dayDate(t, d), st = stayForNight(t, d);
  var h = '<div class="main__inner today"><a class="km1-btn km1-btn--subtle back" href="#trip-' + esc(t.id) + '-schedule">' + icon('chevron-left') + '「' + esc(t.title || '名前のない旅') + '」の日程</a>' +
    '<header class="today__head"><p class="today__kicker">今日のモード</p><h1 class="today__title"><span class="num">' + d + '</span>&nbsp;日目' + (dt ? '<small>' + esc(md(dt)) + '</small>' : '') + '</h1><span class="wx-slot" data-wx-day="' + d + '">' + wxChip(t, d) + '</span></header>';
  if (!real) h += '<p class="today__note">' + icon('status-info') + (td.real ? '今日は ' + td.d + NB + '日目です。' : '今日は旅の日ではないので、') + d + NB + '日目を見ています。' + '</p>';
  h += '<div class="today__days" role="group" aria-label="日を選ぶ">' + Array.from({length:t.days}, function(_, i){ var n = i + 1; return '<a class="km1-btn km1-btn--sm' + (n === d ? ' km1-btn--primary' : '') + '" href="#today-' + esc(t.id) + '-' + n + '"' + (n === d ? ' aria-current="page"' : '') + '>' + n + NB + '日目</a>'; }).join('') + '</div>';
  var nx = N.next, cur = N.cur;
  if (cur) h += '<p class="today__now">' + icon('clock') + 'いま：<b>' + esc(cur.title) + '</b>' + (cur.end ? '（' + esc(tm(cur.end)) + ' まで）' : '') + '</p>';
  if (nx) {
    var until = real && N.nm != null && nx.start ? minutesOf(nx.start) - N.nm : null, nav = navUrl(t, nx);
    h += '<section class="next-card" aria-labelledby="next-title"><p class="next-card__label">' + (real ? '次の予定' : 'この日の最初の予定') + (until != null ? '<span class="next-card__until">' + esc(untilLabel(until)) + '</span>' : '') + '</p>' +
      '<h2 class="next-card__title" id="next-title"><span class="num">' + esc(nx.start ? tm(nx.start) : '—') + '</span> ' + esc(nx.title) + '</h2>' +
      '<p class="next-card__place">' + esc(nx.cat === 'move' ? [moveEnds(t, nx).from, moveEnds(t, nx).to].filter(Boolean).join(' → ') : (nx.place || '')) + '</p>' +
      '<div class="next-card__acts">' + (nav ? '<a class="km1-btn km1-btn--primary" href="' + esc(nav) + '" target="_blank" rel="noopener">' + icon('map') + '道順を地図で開く</a>' : '') +
        (nx.cat === 'move' ? '<button type="button" class="km1-btn" data-act="route" data-id="' + esc(nx.id) + '">' + icon('train') + '時刻と経路</button>' : '') +
        '<button type="button" class="km1-btn" data-act="edit-item" data-id="' + esc(nx.id) + '" id="item-' + esc(nx.id) + '">' + icon('note') + '予定を開く</button></div></section>';
  } else if (N.list.length) h += '<p class="today__note">' + icon('status-success') + 'この日の予定は、あとはありません。' + (st ? '今夜は「' + esc(st.name) + '」に泊まります。' : '') + '</p>';
  h += '<section class="sec">' + secHead('この日の予定', {count:N.list.length + NB + '件'}) + (N.list.length ? '<ol class="today-list">' + N.list.map(function(it){
    var past = real && N.nm != null && minutesOf(it.end || it.start) != null && minutesOf(it.end || it.start) < N.nm;
    return '<li class="today-list__row' + (past ? ' is-past' : '') + (it === cur ? ' is-now' : '') + '"><span class="num today-list__t">' + esc(it.start ? tm(it.start) : '—') + '</span>' + catMark(it.cat) + '<span class="today-list__title">' + esc(it.title) + (past ? '<span class="sr">（終わった予定）</span>' : '') + '</span>' + (mapLink(it.cat === 'move' ? '' : itemMapUrl(t, it), '「' + it.title + '」の場所を地図で開く') || '') + '</li>';
  }).join('') + '</ol>' : emptyRow('この日の予定はまだありません。')) + '</section>';
  if (st) h += '<section class="sec">' + secHead('今夜の宿') + '<p class="today-stay"><b>' + esc(st.name) + '</b>' + (st.checkin ? '<span>チェックイン ' + esc(tm(st.checkin)) + '</span>' : '') + (st.address ? '<span>' + esc(st.address) + '</span>' : '') + '</p><div class="next-card__acts">' +
    '<a class="km1-btn" href="' + esc('https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(st.address || withArea(t, st.name)) + '&travelmode=transit') + '" target="_blank" rel="noopener">' + icon('map') + '宿への道順</a>' + (st.phone ? '<a class="km1-btn" href="tel:' + esc(st.phone.replace(/[^\d+]/g, '')) + '">' + icon('phone') + '宿に電話</a>' : '') + '</div></section>';
  h += '<div class="today-tools">' + (store.readOnly ? '' : '<button type="button" class="km1-btn km1-btn--lg" data-act="quick-pay" id="quick-pay">' + icon('wallet') + '立て替えを記録</button>') +
    '<a class="km1-btn km1-btn--lg" href="#sos-' + esc(t.id) + '">' + icon('status-warning') + 'もしものとき</a></div>';
  h += (isAbroad(t) ? abroadTodayBox(t) : warnBox(t) + opsBox(t)) + '</div>';
  return h;
}

/* ===== 立て替えをすばやく ===== */
var QP_WHAT = ['食事', 'カフェ', '電車・バス', 'タクシー', '入場料', 'お土産', '宿', 'そのほか'];
function quickPayDialog(t){
  if (t.members.length < 2) { toast('立て替えは、参加する人が 2 人以上のときに記録できます。「基本情報」で人を入れます。', {kind:'warning'}); return; }
  var last = ui.qpPayer && find(t.members, ui.qpPayer) ? ui.qpPayer : t.members[0].id;
  openDialog({title:'立て替えを記録', submitLabel:'記録', focusSel:'#quick-pay', initialFocus:'#qp-amt',
    body:field('qp-amt', curOptions(t, '') ? '金額' : '金額（円）', '<input class="km1-input num qp-amt" id="qp-amt" name="amt" inputmode="decimal" autocomplete="off" aria-describedby="qp-amt-hint">', '全員で割ります。割る人を変えるときは「予算」で直します', null, true) +
      (curOptions(t, '') ? field('qp-cur', '通貨', '<select class="km1-select" id="qp-cur" name="cur">' + curOptions(t, isAbroad(t) && t.fx ? t.fx.cur : '') + '</select>') : '') +
      '<fieldset class="cat-pick"><legend>何に</legend><div class="cat-pick__opts">' + QP_WHAT.map(function(w, i){ return '<label class="cat-pick__opt"><input type="radio" name="what" value="' + esc(w) + '"' + (i === 0 ? ' checked' : '') + '>' + esc(w) + '</label>'; }).join('') + '</div></fieldset>' +
      '<fieldset class="cat-pick"><legend>払った人</legend><div class="cat-pick__opts">' + t.members.map(function(m){ return '<label class="cat-pick__opt"><input type="radio" name="payer" value="' + esc(m.id) + '"' + (m.id === last ? ' checked' : '') + '>' + esc(m.name) + '</label>'; }).join('') + '</div></fieldset>',
    onSubmit:function(f, fail){
      var amt = parseAmount(val(f, 'amt')); if (isNaN(amt) || !amt) { fail('amt', '金額を数字で入れてください（例：1200）。'); return false; }
      var what = (f.querySelector('input[name=what]:checked') || {}).value || 'そのほか', payer = (f.querySelector('input[name=payer]:checked') || {}).value;
      var td = todayOf(t), cur = f.elements.cur ? val(f, 'cur') : '', rec = {id:uid(), title:what + '（' + td.d + NB + '日目）', amount:amt, cur:cur, payer:payer, among:[]};
      t.payments.push(rec); ui.qpPayer = payer; commit(); render();
      toast((cur ? fmtMoney(amt, cur) : yen(amt)) + ' を記録しました（' + (find(t.members, payer) || {}).name + 'が立て替え）。', {kind:'success', action:'元に戻す', onAction:function(){ t.payments = t.payments.filter(function(x){ return x !== rec; }); commit(); render(); }});
      return '#quick-pay';
    }});
}

/* ===== もしものとき ===== */
function renderSos(){
  var t = trip();
  if (!t) return '<div class="main__inner"><p class="empty-row">旅が見つかりませんでした。</p></div>';
  loadWarn(t);
  var pos = destPosQuick(t), d = todayOf(t).d, st = stayForNight(t, d) || stayForNight(t, d - 1);
  var near = function(q, label, ic){ return '<a class="km1-btn km1-btn--lg sos-btn" href="' + esc('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q)) + '" target="_blank" rel="noopener">' + icon(ic) + esc(label) + '</a>'; };
  var tel = function(n, label, sub){ return '<a class="sos-tel" href="tel:' + esc(n.replace(/[^\d#+]/g, '')) + '"><span class="sos-tel__n num">' + esc(n) + '</span><span class="sos-tel__l">' + esc(label) + '</span>' + (sub ? '<span class="sos-tel__s">' + esc(sub) + '</span>' : '') + '</a>'; };
  var h = '<div class="main__inner sos"><a class="km1-btn km1-btn--subtle back" href="#today-' + esc(t.id) + '">' + icon('chevron-left') + '今日のモード</a><h1 class="sos__title">もしものとき</h1>';
  var ab = isAbroad(t);
  h += ab ? abroadSos(t, tel) : '';
  h += (ab ? '' : '<section class="sec" aria-labelledby="sos-call">' + secHead('すぐに電話', {id:'sos-call'}) + '<div class="sos-tels">' +
      tel('119', '救急・火事', '急な病気やけが、火事') + tel('110', '警察', '事件・事故') + tel('#7119', '救急車を呼ぶか迷ったとき', '救急安心センター。地域によってはつながりません') + tel('171', '災害用伝言ダイヤル', '大きな災害のとき、家族と安否を伝え合う') +
    '</div></section>') +
    '<section class="sec">' + secHead('近くを地図で探す') + '<div class="sos-near">' + near('救急病院', '救急病院', 'status-warning') + near('病院', '病院', 'building') + near('交番 警察署', '交番・警察署', 'location') + near('避難所', '避難所', 'flag') + near('薬局', '薬局', 'store') + '</div>' +
      '<p class="sec-note">Google マップで、いまいる場所のまわりを探します（位置の使用を許すと近い順に出ます）。救急のときは、まず ' + (ab ? '上の救急の番号' : '119') + ' に電話します。</p></section>';
  if (!ab) h += '<section class="sec">' + secHead('ハザードマップ') + '<a class="km1-btn" href="' + esc('https://disaportal.gsi.go.jp/maps/' + (pos ? '?ll=' + pos.lat.toFixed(5) + ',' + pos.lng.toFixed(5) + '&z=13&base=pale' : '')) + '" target="_blank" rel="noopener">' + icon('map') + '重ねるハザードマップ（国土交通省）で' + esc(cityOf(t.destination || '') || '行き先') + 'を見る' + icon('open-external') + '</a>' +
      '<p class="sec-note">洪水・土砂災害・津波などで危ない場所と、避難場所を地図で確かめられます。</p></section>';
  if (st || t.contacts.length) h += '<section class="sec">' + secHead('連絡先') + '<ul class="km1-list km1-list--dividers">' +
    (st && st.phone ? '<li class="km1-li"><a class="km1-li__primary" href="tel:' + esc(st.phone.replace(/[^\d+]/g, '')) + '"><span class="km1-li__lead">' + icon('building') + '</span><span class="km1-li__text"><span class="km1-li__title">' + esc(st.name) + '（宿）</span><span class="km1-li__desc num">' + esc(st.phone) + '</span></span></a></li>' : '') +
    t.contacts.map(function(c){ return '<li class="km1-li">' + (c.phone ? '<a class="km1-li__primary" href="tel:' + esc(String(c.phone).replace(/[^\d+]/g, '')) + '">' : '<div class="km1-li__primary km1-li__primary--static">') + '<span class="km1-li__lead">' + icon('phone') + '</span><span class="km1-li__text"><span class="km1-li__title">' + esc(c.name || '') + '</span><span class="km1-li__desc num">' + esc(c.phone || '電話番号なし') + '</span></span>' + (c.phone ? '</a>' : '</div>') + '</li>'; }).join('') + '</ul></section>';
  if (t.troubles.length) h += '<section class="sec">' + secHead('困ったときのきまり') + '<ul class="km1-list km1-list--dividers">' + t.troubles.map(function(x){ return '<li class="km1-li"><div class="km1-li__primary km1-li__primary--static"><span class="km1-li__text"><span class="km1-li__title">' + esc(x.case || '') + '</span><span class="km1-li__desc">' + esc(x.action || '') + '</span></span></div></li>'; }).join('') + '</ul></section>';
  h += ab ? '</div>' : warnBox(t) + '<p class="sec-note">このページの電話番号は、日本国内のものです。</p></div>';
  return h;
}
/* 1 分ごとに「あと何分」を新しくする。キーボードで操作中（どこかにフォーカスがある）ときは、フォーカスを奪わないよう描き直さない */
setInterval(function(){ var a = document.activeElement; if (ui.view === 'today' && !document.querySelector('dialog[open]') && (!a || a === document.body)) render(); }, 60000);
