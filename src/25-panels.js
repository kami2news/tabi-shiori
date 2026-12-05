/* ---------- 編集の画面（タブの中身） ---------- */
function secHead(title, opt){
  opt = opt || {};
  return '<div class="sec-head"><h2 class="sec-title"' + (opt.id ? ' id="' + opt.id + '"' : '') + '>' + title + '</h2>' +
    (opt.sub ? '<span class="sec-sub">' + opt.sub + '</span>' : '') +
    (opt.count != null ? '<span class="sec-count">' + opt.count + '</span>' : '') +
    (opt.end ? '<span class="sec-head__end">' + opt.end + '</span>' : '') + '</div>';
}
function addBtn(act, label, id, extra){
  return '<button type="button" class="km1-btn km1-btn--sm" data-act="' + act + '"' + (id ? ' id="' + id + '"' : '') + (extra || '') + '>' + icon('add') + '<span>' + label + '</span></button>';
}
/* 押すと編集のダイアログが開く一覧の行 */
function editRow(o){
  return '<li class="km1-li' + (o.cls ? ' ' + o.cls : '') + '"><button type="button" class="km1-li__primary" data-act="' + o.act + '" data-id="' + esc(o.id) + '" id="' + o.domId + '">' +
    (o.time != null ? '<span class="km1-li__time num">' + o.time + '</span>' : '') +
    (o.lead ? '<span class="km1-li__lead">' + o.lead + '</span>' : '') +
    '<span class="km1-li__text"><span class="km1-li__title">' + (o.mark || '') + '<span>' + o.title + '</span>' + (o.badges || '') + '</span>' +
    (o.desc ? '<span class="km1-li__desc">' + o.desc + '</span>' : '') + '</span>' +
    (o.meta ? '<span class="km1-li__meta num">' + o.meta + '</span>' : '') + '</button></li>';
}
function withMap(rowHtml, url, label){ return url ? rowHtml.replace(/<\/li>$/, mapLink(url, label) + '</li>') : rowHtml; }
/* 確かめた印: Claude の提案から入れた予定は、確かめるまで「未確認」と出す */
function verifyBadge(it){
  if (it.verified) return '<span class="verify verify--ok">' + icon('check') + '確認済み</span>';
  if (it.source === 'claude') return '<span class="verify verify--no">' + icon('status-warning') + '未確認（Claude の提案）</span>';
  if (it.source === 'wikipedia') return '<span class="verify verify--no">' + icon('status-warning') + '未確認（Wikipedia から）</span>';
  if (it.source === 'osm') return '<span class="verify verify--no">' + icon('status-warning') + '未確認（地図データから）</span>';
  return '';
}
function badge(text, kind){ return '<span class="km1-badge ' + (kind ? 'km1-badge--' + kind : 'km1-badge--outline') + ' row-badge">' + text + '</span>'; }
function emptyRow(text){ return '<p class="empty-row">' + text + '</p>'; }

/* 日程 */
/* 並び: 時刻のある予定は時刻の順。時刻のない予定は slot（並べ替えで決めた位置）で、まだ決めていなければ最後 */
function sortKey(it, i){ return it.start ? minutesOf(it.start) : (it.slot != null ? it.slot : 100000 + i); }
function sortItems(items){
  return items.map(function(it, i){ return {it:it, k:sortKey(it, i), i:i}; })
    .sort(function(a, b){ return (a.k - b.k) || (a.it.start ? 0 : 1) - (b.it.start ? 0 : 1) || a.i - b.i; })
    .map(function(x){ return x.it; });
}
function sortByDay(items){ return items.slice().sort(function(a, b){ return (a.day - b.day) || (a.start || '99').localeCompare(b.start || '99'); }); }
/* 費用は円か、現地の通貨（cur）。円の合計には、旅のレート（t.fx）で換算した値を使う */
function itemCostTotal(t, it){ var c = (Number(it.cost) || 0) * fxRate(t, it.cur); return it.costUnit === 'total' ? c : c * memberCount(t); }
function expTotal(t, x, n){ return (Number(x.amount) || 0) * fxRate(t, x.cur) * (x.unit === 'total' ? 1 : n); }
function costLabel(t, amount, unit, cur){
  if (!amount) return '';
  if (!cur || cur === 'JPY') return yen(amount) + (unit === 'total' ? '' : '/人');
  var r = fxRate(t, cur);
  return fmtMoney(amount, cur) + (unit === 'total' ? '' : '/人') + (r ? '（約 ' + yen(Math.round(amount * r)) + '）' : '（円に換算するレートがありません）');
}
function dayLabel(t, d){ var dt = dayDate(t, d); return d + NB + '日目' + (dt ? ' ' + md(dt) : ''); }
/* 編集画面の縦の行程: 押すと予定を開く行。時間の重なりと空き時間をあいだに出す */
function moveBtns(it, list){
  var i = list.indexOf(it);
  return '<span class="move-btns"><span class="drag-handle" data-drag="' + esc(it.id) + '" aria-hidden="true" title="ドラッグで動かす">' + icon('drag') + '</span><button type="button" class="km1-btn km1-btn--subtle km1-btn--icon" data-act="mv" data-dir="-1" data-id="' + esc(it.id) + '" id="mv-up-' + esc(it.id) + '" aria-label="「' + esc(it.title) + '」を上へ"' + (i <= 0 ? ' disabled' : '') + '>' + icon('arrow-up') + '</button>' +
    '<button type="button" class="km1-btn km1-btn--subtle km1-btn--icon" data-act="mv" data-dir="1" data-id="' + esc(it.id) + '" id="mv-down-' + esc(it.id) + '" aria-label="「' + esc(it.title) + '」を下へ"' + (i >= list.length - 1 ? ' disabled' : '') + '>' + icon('arrow-down') + '</button></span>';
}
function etlRow(t, it, list){
  var move = it.cat === 'move', k = lineKind(it.mode);
  var desc = move ? [it.from || it.to ? (it.from || '?') + ' → ' + (it.to || '?') : '', [modeLabel(it.mode), it.service].filter(Boolean).join(' '), it.seat, duration(it.start, it.end)]
    : [it.place && it.place !== it.title ? it.place : '', it.end ? '〜' + tm(it.end) + (duration(it.start, it.end) ? '（' + duration(it.start, it.end) + '）' : '') : ''];
  desc.push(checkedLine(it));
  desc = desc.filter(Boolean).join(' · ') + (it.memo ? (desc.filter(Boolean).length ? ' · ' : '') + 'メモあり' : '');
  return '<li class="etl-row' + (move ? ' etl-row--seg' : '') + '"><button type="button" class="etl-main" data-act="edit-item" data-id="' + esc(it.id) + '" id="item-' + esc(it.id) + '">' +
    '<span class="etl-time num">' + (it.start ? tm(it.start) : '<span class="muted">—</span><span class="sr">時刻なし</span>') + (move && it.start ? '<small>発</small>' : '') + '</span>' +
    '<span class="etl-spine" aria-hidden="true">' + (move ? '<span class="ln ln--v" data-line="' + k + '"></span>' : catMark(it.cat, 'etl-mark')) + '</span>' +
    '<span class="etl-body"><span class="etl-text"><span class="etl-title">' + esc(it.title) + (move ? '<span class="sr">（' + LINE_LABEL[k] + '）</span>' : '') + verifyBadge(it) + bookBadge(it) + '</span>' + (desc ? '<span class="etl-desc">' + esc(desc) + '</span>' : '') + '</span>' +
    (it.cost ? '<span class="etl-cost num">' + esc(costLabel(t, it.cost, it.costUnit, it.cur)) + '</span>' : '') + '</span></button>' +
    (list ? moveBtns(it, list) : ((move ? routeBtn(t, it) : mapLink(itemMapUrl(t, it), '「' + it.title + '」の場所を地図で開く')) || '<span class="map-gap" aria-hidden="true"></span>')) + '</li>';
}
function etlNote(text, warn){
  return '<li class="etl-note' + (warn ? ' etl-note--warn' : '') + '"><span class="etl-time"></span><span class="etl-spine" aria-hidden="true"></span><span class="etl-note__text">' + (warn ? icon('status-warning') : '') + text + '</span></li>';
}
function etlKey(time, label, place, cls){
  return '<li class="etl-row etl-row--key"><div class="etl-main etl-main--static"><span class="etl-time num">' + esc(tm(time)) + '</span><span class="etl-spine" aria-hidden="true"><span class="tl-dot ' + cls + '"></span></span>' +
    '<span class="etl-body"><span class="etl-text"><span class="etl-title">' + label + '</span>' + (place ? '<span class="etl-desc">' + esc(place) + '</span>' : '') + '</span></span></div></li>';
}
function dayEditor(t, d){
  var items = sortItems(t.items.filter(function(it){ return it.day === d; }));
  var rows = [];
  if (d === 1 && (t.meet.time || t.meet.place)) rows.push(etlKey(t.meet.time, '集合', t.meet.place, 'tl-dot--meet'));
  var prev = null, dt0 = dayDate(t, d), now = new Date(), nowM = null;
  if (dt0 && dt0.getFullYear() === now.getFullYear() && dt0.getMonth() === now.getMonth() && dt0.getDate() === now.getDate()) nowM = now.getHours() * 60 + now.getMinutes();
  var nowRow = function(){ return '<li class="etl-now"><span class="etl-time num">' + now.getHours() + ':' + String(now.getMinutes()).padStart(2, '0') + '</span><span class="etl-spine" aria-hidden="true"><span class="etl-now__dot"></span></span><span class="etl-now__text">いま</span></li>'; };
  var L = dayLoad(t, d), tightBefore = {};
  if (L) L.tight.forEach(function(x){ tightBefore[x.b.id] = x; });
  var lastLoc = null, stayHintFor = unregisteredStays(t).filter(function(x){ return x.day === d; })[0];
  items.forEach(function(it){
    if (it.cat === 'move') lastLoc = null;
    else {
      var pos = itemPos(t, it);
      if (pos && lastLoc) {
        var hp = hop(lastLoc.pos, pos), a = lastLoc.it, gapMin = a.start && it.start ? minutesOf(it.start) - minutesOf(a.end || a.start) : null;
        if (hp.km >= 0.15) { var hn = hopNote(hp, gapMin); rows.push(etlNote('<span>' + esc(hn.text) + ' <a class="km1-link etl-dir" href="' + esc(hopDirUrl(lastLoc.pos, pos, hp.by)) + '" target="_blank" rel="noopener">道順<span class="sr">（「' + esc(a.title) + '」から「' + esc(it.title) + '」まで、地図で開く）</span></a></span>', hn.warn)); }
      }
      lastLoc = pos ? {it:it, pos:pos} : (geoQuery(t, it) ? null : lastLoc);
    }
    var tg = tightBefore[it.id];
    if (tg) rows.push(etlNote('「' + esc(tg.a.title) + '」から ' + tg.gap + NB + '分で次の場所へ。移動の時間が足りないかもしれません', true));
    if (nowM != null && it.start && minutesOf(it.start) > nowM) { rows.push(nowRow()); nowM = null; }
    if (prev && prev.start && it.start) {
      var pe = minutesOf(prev.end || prev.start), ns = minutesOf(it.start);
      if (prev.end && ns < pe) rows.push(etlNote('「' + esc(prev.title) + '」と時間が重なっています（' + tm(prev.end) + ' まで）', true));
      else if (prev.end && ns - pe >= 60) rows.push(etlNote('空き時間 ' + duration(prev.end, it.start)));
    }
    rows.push(etlRow(t, it, ui.reorderDay === d ? items : null));
    if (stayHintFor === it && ui.reorderDay !== d && !store.readOnly) rows.push(stayHint(t, it));
    if (it.start) prev = it;
  });
  if (nowM != null && items.length) rows.push(nowRow());
  var st = stayForNight(t, d);
  if (st && !items.some(function(it){ return it.cat === 'stay'; })) rows.push(etlKey(st.checkin, esc(st.name) + ' に泊まる', st.address, 'tl-dot--stay'));
  if (d === t.days && (t.disband.time || t.disband.place)) rows.push(etlKey(t.disband.time, '解散', t.disband.place, 'tl-dot--meet'));
  return rows.length ? '<ol class="etl">' + rows.join('') + '</ol>' : '';
}
function panelSchedule(t){
  var view = ui.schedView || 'day';
  var h = progressStrip(t) + '<div class="sched-tools"><div class="km1-seg" role="radiogroup" aria-label="日程の見せ方">' +
    [['day','日ごと'],['map','地図'],['table','行程表']].map(function(v){ var on = view === v[0]; return '<button type="button" role="radio" aria-checked="' + on + '" class="km1-seg__opt' + (on ? ' km1-seg__opt--on' : '') + '" data-act="sched-view" data-view="' + v[0] + '" tabindex="' + (on ? 0 : -1) + '">' + v[1] + '</button>'; }).join('') +
    '</div><a class="km1-btn km1-btn--sm' + (todayDay(t) ? ' km1-btn--primary' : '') + ' today-link" href="#today-' + esc(t.id) + '">' + icon('clock') + '今日のモード</a></div>';
  if (view === 'map') return h + mapView(t);
  if (view === 'table') {
    var pts = pointCards(t);
    if (pts) h += '<section class="sec">' + secHead('旅のポイント', {sub:'写真や「行きたい」の多い予定から'}) + pts + '</section>';
    h += '<section class="sec">' + secHead('行程表', {count:t.days + NB + '日', end:'<span class="sec-hint itc-hint">右の矢印でその日を開きます</span>'}) +
      '<div class="itc-legend">' + lineLegend(usedLines(t)) + markLegend() + '</div><div class="itc-list">' + itinCards(t, {open:true}).join('') + '</div>' +
      '<p class="sec-note">食事の「○」は日程の食事から、「（宿）」は宿の朝食・夕食つきから出しています。◎ は料金を入れた観光・体験、星の印は気になる所で「行きたい」の付いた所です。</p></section>';
    return h;
  }
  for (var d = 1; d <= t.days; d++) {
    var n = t.items.filter(function(x){ return x.day === d; }).length;
    var dt = dayDate(t, d), title = t.dayTitles[d] || '', td = todayDay(t);
    h += '<section class="sec day-sec" aria-labelledby="day-' + d + '" id="sec-day-' + d + '" style="--day-c:' + dayStyle(d).v + '">' +
      secHead('<span class="num">' + d + '</span>&nbsp;日目' + (td === d ? badge('今日', 'brand') : td && td + 1 === d ? badge('明日') : ''), {id:'day-' + d, sub:(dt ? md(dt) : '') + (title ? '<span class="day-title">' + esc(title) + '</span>' : '') + dayFaces(t, d) + '<span class="wx-slot" data-wx-day="' + d + '">' + wxChip(t, d) + '</span>' + dayBusyBadge(t, d), count:n + NB + '件',
        end:(n > 1 ? '<button type="button" class="km1-btn km1-btn--sm' + (ui.reorderDay === d ? ' km1-btn--primary' : ' km1-btn--subtle') + '" data-act="reorder" data-day="' + d + '" id="reorder-' + d + '" aria-pressed="' + (ui.reorderDay === d) + '">' + icon(ui.reorderDay === d ? 'check' : 'sort') + '<span>' + (ui.reorderDay === d ? '並べ替えを終える' : '並べ替え') + '<span class="sr">（' + d + NB + '日目）</span></span></button>' : '') +
          '<button type="button" class="km1-btn km1-btn--sm km1-btn--subtle" data-act="day-title" data-day="' + d + '" id="day-title-' + d + '">' + icon('edit') + '<span>' + (title ? '題名を直す' : '題名を付ける') + '<span class="sr">（' + d + NB + '日目）</span></span></button>' +
          '<span class="rain-slot" data-rain-day="' + d + '">' + rainBtn(t, d) + '</span>' + addBtn('add-item', '予定を追加<span class="sr">（' + d + NB + '日目）</span>', 'add-day-' + d, ' data-day="' + d + '"')});
    var body = yutoriLine(t, d) + dayEditor(t, d) + (store.readOnly ? '' : locateBtn(t, d));
    if (ui.reorderDay === d) body = '<p class="sec-note reorder-note">' + icon('status-info') + 'つまみをドラッグするか、矢印で順番を入れ替えます。別の日の欄まで運ぶと、その日に移ります。時刻のある予定どうしは、長さはそのままで開始の時刻を入れ替えます。</p>' + body;
    h += n || body ? body : '';
    if (!n) h += '<div class="day-empty">' + icon('sparkle') + '<p>この日の予定はまだありません。下の欄に 1 行で書くか、「行きたい所」から入れます。</p>' + (store.readOnly || !t.destination ? '' : '<button type="button" class="km1-btn km1-btn--sm" data-act="draft">おまかせで下書き</button>') + '</div>';
    if (ui.reorderDay !== d && !store.readOnly) h += quickForm(d);
    h += '</section>';
  }
  var out = t.items.filter(function(it){ return it.day > t.days || it.day < 1; });
  if (out.length) {
    h += '<section class="sec"><div class="km1-alert km1-alert--warning"><span class="km1-alert__icon">' + icon('status-warning') + '</span><div class="km1-alert__body"><p class="km1-alert__title">どの日にも入っていない予定が ' + out.length + NB + '件あります</p>' +
      '<p class="km1-alert__text">旅の日数を短くしたためです。予定を開いて日を選び直すと、日程に戻ります。</p></div></div>' +
      '<ol class="etl">' + sortItems(out).map(function(it){ return etlRow(t, it); }).join('') + '</ol></section>';
  }
  var used = {}; t.items.forEach(function(it){ if (it.cat !== 'move') used[it.cat] = 1; });
  var ids = CATS.filter(function(c){ return used[c.id]; }).map(function(c){ return c.id; });
  if (ids.length || usedLines(t).length) h += '<section class="sec">' + secHead('印と線の見方') + '<div class="legend-box">' + (ids.length ? catLegend(ids) : '') + lineLegend(usedLines(t)) + '</div></section>';
  return h;
}

/* 行きたい所 */
function panelWish(t){
  var done = t.wishes.filter(function(w){ return w.day; });
  var row = function(w){
    return withMap(editRow({act:'edit-wish', id:w.id, domId:'wish-' + w.id, lead:icon('location'), title:esc(w.name),
      badges:(w.rainy ? badge('雨の日も行ける') : '') + (w.day ? badge(w.day + NB + '日目に入れた', 'success') : '') + (w.source === 'claude' ? badge('Claude の提案') : w.source === 'wikipedia' || w.source === 'osm' ? badge(w.refs && w.refs.official ? '公式サイトあり' : w.source === 'osm' ? '地図データから' : 'Wikipedia から') : ''),
      desc:esc([w.place, w.note].filter(Boolean).join(' · '))}), mapSearchUrl(w.name + ' ' + (t.destination || '')), '「' + w.name + '」を地図で開く');
  };
  var h = boardSection(t);
  h += spotSection(t) + eventSection(t) + foodSection(t);
  if (done.length) h += '<section class="sec">' + secHead('日程に入れた所', {count:done.length + NB + '件'}) + '<ul class="km1-list km1-list--dividers">' + done.map(row).join('') + '</ul></section>';
  return h;
}

/* 持ち物とお土産 */
function packGroups(t){
  var g = PACK_GROUPS.slice();
  t.packing.forEach(function(p){ if (g.indexOf(p.group) < 0) g.push(p.group); });
  return g;
}
/* 持ち物：「各自で持つ物」は人ごとに準備の印を付け、「みんなで 1 つ」の物は担当が持つ。
   参加する人が 2 人以上いるときだけ、人ごとの印になる（1 人のときは今までどおり 1 つの印）。 */
function packPeople(t){ return t.members.filter(function(m){ return m.name; }); }
function packPer(t){ return packPeople(t).length >= 2; }
function packIsDone(t, p, m){
  if (!packPer(t) || p.share) return !!p.done;
  if (m) return !!p.doneBy[m.id];
  var ps = packPeople(t); return ps.length && ps.every(function(x){ return p.doneBy[x.id]; });
}
function packStats(t, m){
  var n = 0, d = 0;
  t.packing.forEach(function(p){
    if (!packPer(t) || p.share) { if (m && packPer(t) && (!p.owner || p.owner !== m.name)) return; n++; if (p.done) d++; return; }
    var ps = m ? [m] : packPeople(t);
    ps.forEach(function(x){ n++; if (p.doneBy[x.id]) d++; });
  });
  return {n:n, d:d};
}
function panelPacking(t){
  var per = packPer(t), ps = packPeople(t), who = per ? ps.filter(function(m){ return m.id === ui.packWho; })[0] || null : null;
  var st = packStats(t, who), done = st.d, all = st.n;
  var pct = all ? Math.round(done / all * 100) : 0;
  var others = data.trips.filter(function(x){ return x !== t && x.packing.length; });
  var h = '<section class="sec">' + secHead('持ち物', {count:t.packing.length + NB + '個', end:(others.length ? '<button type="button" class="km1-btn km1-btn--sm" data-act="pack-copy" id="pack-copy">' + icon('copy') + 'ほかの旅から写す</button>' : '') + '<button type="button" class="km1-btn km1-btn--sm" data-act="pack-preset">' + icon('task-list') + 'よく使う持ち物をまとめて追加</button>'});
  if (per) {
    h += '<div class="pack-who"><span class="pack-who__label" id="pack-who-label">だれの準備を見るか</span><div class="km1-seg" role="radiogroup" aria-labelledby="pack-who-label">' +
      [{id:'', name:'全員'}].concat(ps).map(function(m){ var on = (who ? who.id : '') === m.id; var s2 = m.id ? packStats(t, m) : null;
        return '<button type="button" role="radio" aria-checked="' + on + '" class="km1-seg__opt' + (on ? ' km1-seg__opt--on' : '') + '" data-act="pack-who" data-id="' + esc(m.id) + '" tabindex="' + (on ? 0 : -1) + '">' + esc(m.name) + (s2 ? '<span class="pack-who__n num">' + s2.d + '/' + s2.n + '</span>' : '') + '</button>'; }).join('') + '</div></div>';
  }
  if (all) h += '<div class="km1-progress' + (done === all ? ' km1-progress--success' : '') + '" style="margin-top:12px"><div class="km1-progress__head"><span class="km1-progress__label">' + (who ? esc(who.name) + 'の準備' : per ? '全員の準備（人ごとの印の合計）' : '準備できた持ち物') + '</span><span class="km1-progress__value num">' + (done === all ? 'すべて準備済み' : done + ' / ' + all) + '</span></div>' +
    '<div class="km1-progress__track" role="progressbar" aria-label="準備できた持ち物" aria-valuemin="0" aria-valuemax="' + all + '" aria-valuenow="' + done + '"><div class="km1-progress__bar" style="width:' + pct + '%"></div></div></div>';
  h += '<form class="pack-add" data-form="pack-add" novalidate>' +
    '<div class="km1-field"><label class="km1-label" for="pack-name">持ち物の名前</label><input class="km1-input" id="pack-name" name="name" autocomplete="off" aria-describedby="pack-name-hint"></div>' +
    '<div class="km1-field"><label class="km1-label" for="pack-group">分類</label><select class="km1-select" id="pack-group" name="group">' +
      PACK_GROUPS.map(function(g){ return '<option>' + esc(g) + '</option>'; }).join('') + '</select></div>' +
    '<button type="submit" class="km1-btn">' + icon('add') + '持ち物を追加</button></form>' +
    '<p class="km1-hint" id="pack-name-hint">例：カメラ。Enter キーでも追加できます。' + (per ? '足した物は「各自で持つ」になります。テントや救急セットのように「みんなで 1 つ」の物は、行の「編集」で切り替えて担当を決めます。' : '「必ず持つもの」の印や、みんなで使う物の担当は、行の「編集」から付けます。') + '</p>';
  if (!t.packing.length) h += emptyRow('持ち物はまだありません。上の欄から足すか、「よく使う持ち物をまとめて追加」を押します。');
  packGroups(t).forEach(function(g){
    var list = t.packing.filter(function(p){ return p.group === g && (!who || !p.share || p.owner === who.name); });
    if (!list.length) return;
    list.sort(function(a, b){ return (b.must ? 1 : 0) - (a.must ? 1 : 0); });
    var gd = list.filter(function(p){ return packIsDone(t, p, who); }).length;
    h += '<h3 class="sub-title">' + esc(g) + ' <span class="sec-count">' + gd + ' / ' + list.length + '</span></h3><ul class="km1-list km1-list--dividers">' +
      list.map(function(p){
        var isDone = packIsDone(t, p, who), each = per && !p.share;
        var main = (each && !who) ? '<div class="row-check pack-row"><span class="pack-name">' + esc(p.name) + '</span>' + (p.must ? badge('必ず持つ', 'brand') : '') + '<span class="pack-each" role="group" aria-label="' + esc(p.name) + 'を準備した人">' +
            ps.map(function(m){ return '<label class="pack-person"><input type="checkbox" data-act="pack-person" data-id="' + esc(p.id) + '" data-m="' + esc(m.id) + '" id="pack-' + esc(p.id) + '-' + esc(m.id) + '"' + (p.doneBy[m.id] ? ' checked' : '') + '><span>' + esc(m.name) + '</span></label>'; }).join('') + '</span></div>'
          : '<div class="row-check"><label class="km1-check"><input type="checkbox" class="km1-check__box" ' + (each ? 'data-act="pack-person" data-m="' + esc(who.id) + '"' : 'data-act="pack-toggle"') + ' data-id="' + esc(p.id) + '" id="pack-' + esc(p.id) + '"' + (isDone ? ' checked' : '') + '><span class="pack-name">' + esc(p.name) + '</span>' +
            (p.must ? badge('必ず持つ', 'brand') : '') + (p.share && per ? '<span class="pack-owner">みんなで 1 つ' + (p.owner ? '・担当 ' + esc(p.owner) : '・担当なし') + '</span>' : p.owner ? '<span class="pack-owner">担当 ' + esc(p.owner) + '</span>' : '') + '</label></div>';
        return '<li class="km1-li' + (isDone ? ' pack-done' : '') + '">' + main +
          '<span class="km1-li__trail"><button type="button" class="km1-btn km1-btn--subtle km1-btn--icon" data-act="pack-edit" data-id="' + esc(p.id) + '" id="pack-edit-' + esc(p.id) + '" aria-label="' + esc(p.name) + 'を編集">' + icon('edit') + '</button>' +
          '<button type="button" class="km1-btn km1-btn--subtle km1-btn--icon" data-act="pack-del" data-id="' + esc(p.id) + '" aria-label="' + esc(p.name) + 'を削除">' + icon('delete') + '</button></span></li>';
      }).join('') + '</ul>';
  });
  if (per) {
    var noOwner = t.packing.filter(function(p){ return p.share && !p.owner; });
    if (noOwner.length) h += '<p class="sec-note">' + icon('status-warning') + '担当が決まっていない「みんなで 1 つ」の物が ' + noOwner.length + NB + '個あります（' + esc(noOwner.slice(0, 4).map(function(p){ return p.name; }).join('、')) + (noOwner.length > 4 ? 'など' : '') + '）。</p>';
  }
  h += '</section>';
  var sum = t.souvenirs.reduce(function(a, x){ return a + (Number(x.budget) || 0); }, 0);
  h += '<section class="sec">' + secHead('お土産リスト', {count:t.souvenirs.filter(function(x){ return x.done; }).length + ' / ' + t.souvenirs.length, end:addBtn('add-souv', 'お土産を追加', 'add-souv')});
  h += t.souvenirs.length ? '<ul class="km1-list km1-list--dividers">' + t.souvenirs.map(function(x){
      return '<li class="km1-li' + (x.done ? ' pack-done' : '') + '"><div class="row-check"><label class="km1-check"><input type="checkbox" class="km1-check__box" data-act="souv-toggle" data-id="' + esc(x.id) + '" id="souv-' + esc(x.id) + '"' + (x.done ? ' checked' : '') + '><span class="pack-name">' + esc((x.to ? x.to + '：' : '') + (x.what || '')) + '</span>' +
        (x.budget ? '<span class="pack-owner num">' + esc(yen(x.budget)) + '</span>' : '') + '</label></div>' +
        '<span class="km1-li__trail"><button type="button" class="km1-btn km1-btn--subtle km1-btn--icon" data-act="edit-souv" data-id="' + esc(x.id) + '" id="souv-edit-' + esc(x.id) + '" aria-label="' + esc(x.to || x.what) + 'へのお土産を編集">' + icon('edit') + '</button></span></li>';
    }).join('') + '</ul>' + (sum ? '<p class="sec-note">お土産の予算の合計 <span class="num">' + esc(yen(sum)) + '</span>。予算のページには入りません。入れるときは「そのほかの費用」に足します。</p>' : '')
    : emptyRow('誰に何を買うかを残しておくと、買い忘れを防げます。');
  return h + '</section>';
}

/* 予算 */
function budget(t){
  var n = memberCount(t), byCat = {}, total = 0;
  t.items.forEach(function(it){ var v = itemCostTotal(t, it); if (v) { byCat[it.cat] = (byCat[it.cat] || 0) + v; total += v; } });
  t.expenses.forEach(function(x){ var v = expTotal(t, x, n); if (v) { byCat[x.cat] = (byCat[x.cat] || 0) + v; total += v; } });
  var noRate = t.items.filter(function(it){ return it.cost && !fxRate(t, it.cur); }).length + t.expenses.filter(function(x){ return x.amount && !fxRate(t, x.cur); }).length;
  return {n:n, total:total, per:total / n, byCat:byCat, noRate:noRate};
}
function panelBudget(t){
  var b = budget(t), max = 0;
  CATS.forEach(function(c){ max = Math.max(max, b.byCat[c.id] || 0); });
  var lim = Number(t.budgetLimit) || 0, h = '<section class="sec">';
  if (b.noRate) h += '<p class="ab-warn">' + icon('status-warning') + '現地の通貨で入れた費用が ' + b.noRate + NB + '件あり、円に換算するレートがないので合計に入っていません。「基本情報」の「行き先の国」でレートを入れます。</p>';
  if (lim) {
    /* KM1 の計器（Readout）: 1 人あたりの費用を、上限に対する目盛りの上で見せる */
    var over = b.per > lim, pct = Math.min(100, b.per / lim * 100), vt = yen(b.per) + ' / ' + yen(lim);
    h += '<section class="km1-readout' + (over ? ' km1-readout--over' : '') + '" aria-label="1\u00a0人あたりの費用">' +
      '<div class="km1-readout__head"><span>1\u00a0人あたりの費用</span><span class="km1-num">上限 ' + esc(yen(lim)) + '</span></div>' +
      '<p class="km1-readout__value">' + Math.round(b.per).toLocaleString('ja-JP') + '<span class="km1-readout__unit">円</span></p>' +
      '<div class="km1-readout__scale"><div class="km1-meter km1-readout__meter' + (over ? ' km1-meter--over' : '') + '">' +
        '<div class="km1-meter__track" role="meter" aria-label="1\u00a0人あたりの費用" aria-valuemin="0" aria-valuemax="' + lim + '" aria-valuenow="' + Math.round(b.per) + '" aria-valuetext="' + esc(vt) + '"><span class="km1-meter__bar km1-meter__bar--' + (over ? 'danger' : 'brand') + '" style="left:0;width:' + pct.toFixed(1) + '%"></span>' + (over ? '<span class="km1-meter__limit" aria-hidden="true"></span>' : '') + '</div>' +
        '<span class="km1-meter__ticks" aria-hidden="true"></span><span class="km1-meter__scale" aria-hidden="true"><span>0</span><span>50%</span><span>100%</span></span></div></div>' +
      '<dl class="km1-readout__foot"><div class="km1-readout__cell"><dt>全員分（' + b.n + NB + '人）</dt><dd class="km1-num">' + esc(yen(b.total)) + '</dd></div>' +
        '<div class="km1-readout__cell' + (over ? ' km1-readout__cell--danger' : '') + '"><dt>' + (over ? '超過' : '残り') + '</dt><dd class="km1-num">' + esc(yen(Math.abs(lim - b.per))) + '</dd></div></dl></section>';
  } else {
    h += '<div class="total"><div><p class="total__label">費用の合計（' + b.n + NB + '人分）</p><p class="total__big">' + Math.round(b.total).toLocaleString('ja-JP') + '<span class="unit">円</span></p></div>' +
      '<div><p class="total__label">1\u00a0人あたり</p><p class="total__mid">' + Math.round(b.per).toLocaleString('ja-JP') + '<span class="unit">円</span></p></div></div>';
  }
  if (!t.members.length) h += '<p class="sec-note">参加する人が入っていないため、1 人として計算しています。人数は「基本情報」で入れます。</p>';
  h += '<div class="limit"><div class="km1-field"><label class="km1-label" for="limit">予算の上限（1\u00a0人あたり・円）</label><input class="km1-input num" id="limit" inputmode="numeric" data-bind="budgetLimit" value="' + (lim || '') + '" aria-describedby="limit-hint"></div></div>' +
    '<p class="km1-hint" id="limit-hint">上限を入れると、1 人あたりの費用を目盛りで見られます。空にすると上限なしになります。</p></section>';
  h += estimateSection(t);
  h += '<section class="sec">' + secHead('種類ごとの費用');
  if (!b.total) h += emptyRow('費用はまだありません。予定に費用を入れるか、下の「費用を追加」から入れます。');
  else h += '<ul class="bud-rows">' + CATS.filter(function(c){ return b.byCat[c.id]; }).map(function(c){
      var v = b.byCat[c.id];
      return '<li class="bud-row"><span class="bud-row__label">' + catMark(c.id) + esc(c.label) + '</span>' +
        '<span class="bud-row__bar" aria-hidden="true"><span class="km1-pat km1-pat--lg" data-pattern="' + c.pattern + '" style="--km1-cat:var(--cat-' + c.color + ');width:' + (v / max * 100).toFixed(1) + '%"></span></span>' +
        '<span class="bud-row__amt">' + esc(yen(v)) + '</span></li>';
    }).join('') + '</ul>';
  h += '</section>';
  var withCost = sortByDay(t.items.filter(function(it){ return it.cost; }));
  h += '<section class="sec">' + secHead('予定に入れた費用', {count:withCost.length + NB + '件'});
  h += withCost.length ? '<ul class="km1-list km1-list--dividers">' + withCost.map(function(it){
    return editRow({act:'edit-item', id:it.id, domId:'item-' + it.id, mark:catMark(it.cat), title:esc(it.title),
      desc:it.day + NB + '日目' + (it.start ? ' ' + tm(it.start) : '') + ' · ' + esc(costLabel(t, it.cost, it.costUnit, it.cur)), meta:esc(yen(itemCostTotal(t, it)))});
  }).join('') + '</ul>' : emptyRow('費用を入れた予定はまだありません。');
  h += '</section><section class="sec">' + secHead('そのほかの費用', {count:t.expenses.length + NB + '件', end:addBtn('add-exp', '費用を追加', 'add-exp')});
  h += t.expenses.length ? '<ul class="km1-list km1-list--dividers">' + t.expenses.map(function(x){
    return editRow({act:'edit-exp', id:x.id, domId:'exp-' + x.id, mark:catMark(x.cat), title:esc(x.name),
      desc:esc(cat(x.cat).label) + ' · ' + esc(costLabel(t, x.amount, x.unit, x.cur)), meta:esc(yen(expTotal(t, x, b.n)))});
  }).join('') + '</ul>' : emptyRow('現地での交通費やお土産代など、予定に入らない費用をここに入れます。');
  return h + '</section>' + panelSettle(t);
}

/* 立て替えと精算: 誰がいくら払ったかから、誰が誰にいくら渡せばよいかを出す */
function settle(t){
  var bal = {}, paid = {}, owe = {};
  t.members.forEach(function(m){ bal[m.id] = 0; paid[m.id] = 0; owe[m.id] = 0; });
  t.payments.forEach(function(p){
    var among = (p.among && p.among.length ? p.among : t.members.map(function(m){ return m.id; })).filter(function(id){ return id in bal; });
    if (!(p.payer in bal) || !among.length) return;
    var amt = (Number(p.amount) || 0) * fxRate(t, p.cur);   // 現地の通貨は旅のレートで円にして精算する
    paid[p.payer] += amt; bal[p.payer] += amt;
    among.forEach(function(id){ owe[id] += amt / among.length; bal[id] -= amt / among.length; });
  });
  var cred = [], debt = [];
  Object.keys(bal).forEach(function(id){ var v = Math.round(bal[id]); if (v > 0) cred.push({id:id, v:v}); else if (v < 0) debt.push({id:id, v:-v}); });
  cred.sort(function(a, b){ return b.v - a.v; }); debt.sort(function(a, b){ return b.v - a.v; });
  var moves = [], i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    var x = Math.min(debt[i].v, cred[j].v);
    if (x > 0) moves.push({from:debt[i].id, to:cred[j].id, v:x});
    debt[i].v -= x; cred[j].v -= x;
    if (debt[i].v <= 0) i++; if (cred[j].v <= 0) j++;
  }
  return {paid:paid, owe:owe, bal:bal, moves:moves};
}
function memberName(t, id){ var m = find(t.members, id); return m ? m.name : '（外れた人）'; }
function panelSettle(t){
  var h = '<section class="sec">' + secHead('立て替えと精算', {count:t.payments.length + NB + '件', end:t.members.length >= 2 ? addBtn('add-pay', '立て替えを記録', 'add-pay') : ''});
  if (t.members.length < 2) return h + emptyRow('参加する人が 2 人以上いると、誰が誰にいくら渡せばよいかを出せます。人は「基本情報」で足します。') + '</section>';
  if (!t.payments.length) return h + emptyRow('宿代やごはん代を誰かがまとめて払ったら、ここに記録します。旅の最後に、誰が誰にいくら渡せば精算できるかを出します。') + '</section>';
  h += '<ul class="km1-list km1-list--dividers">' + t.payments.map(function(p){
    var among = p.among && p.among.length && p.among.length < t.members.length ? p.among.map(function(id){ return memberName(t, id); }).join('、') + 'で割る' : '全員で割る';
    return editRow({act:'edit-pay', id:p.id, domId:'pay-' + p.id, lead:icon('wallet'), title:esc(p.title || '立て替え'), desc:esc(memberName(t, p.payer) + 'が払った · ' + among), meta:esc(p.cur ? costLabel(t, p.amount, 'total', p.cur) : yen(p.amount))});
  }).join('') + '</ul>';
  var r = settle(t), foreign = t.payments.filter(function(p){ return p.cur; }), noRate = foreign.filter(function(p){ return !fxRate(t, p.cur); }).length;
  h += '<h3 class="sub-title">精算のしかた</h3>';
  if (foreign.length) h += '<p class="sec-note">現地の通貨の立て替えは、旅のレート（' + (t.fx && t.fx.rate ? '1' + NB + esc(t.fx.cur) + ' = ' + fmtRate(t.fx.rate) + NB + '円' : 'まだ入っていません') + '）で円にして精算します。' + (noRate ? 'レートがないので、' + noRate + NB + '件は精算に入っていません。' : '') + '</p>';
  h += r.moves.length ? '<ul class="settle-list">' + r.moves.map(function(m){
    return '<li><span class="settle-who">' + esc(memberName(t, m.from)) + '</span>' + icon('arrow-right') + '<span class="settle-who">' + esc(memberName(t, m.to)) + '</span><span class="settle-amt num">' + esc(yen(m.v)) + '</span></li>';
  }).join('') + '</ul>' : '<p class="sec-note">いまは精算の必要はありません。</p>';
  h += '<h3 class="sub-title">一人ずつの内訳</h3><div class="settle-table" role="table" aria-label="一人ずつの内訳"><div class="settle-row settle-row--head" role="row"><span role="columnheader">名前</span><span role="columnheader">払った</span><span role="columnheader">負担</span><span role="columnheader">差</span></div>' +
    t.members.map(function(m){ var b = Math.round(r.bal[m.id]); return '<div class="settle-row" role="row"><span role="cell">' + esc(m.name) + '</span><span role="cell" class="num">' + esc(yen(r.paid[m.id])) + '</span><span role="cell" class="num">' + esc(yen(r.owe[m.id])) + '</span><span role="cell" class="num">' + (b > 0 ? '<span class="settle-dir">受け取る</span> ' + esc(yen(b)) : b < 0 ? '<span class="settle-dir">渡す</span> ' + esc(yen(-b)) : '0' + NB + '円') + '</span></div>'; }).join('') + '</div>';
  return h + '<p class="sec-note">1 円未満は四捨五入しています。立て替えの記録は、しおりには載りません。</p></section>';
}

/* 宿と連絡先 */
function stayNights(t, s){
  var from = s.day || 1, n = Math.max(1, s.nights || 1), to = from + n - 1;
  return (n > 1 ? from + '〜' + to + NB + '日目の夜' : from + NB + '日目の夜') + '（' + n + NB + '泊）';
}
function panelStay(t){
  var h = panelBooking(t) + '<section class="sec">' + secHead('宿', {count:t.stays.length + NB + '件', end:addBtn('add-stay', '宿を追加', 'add-stay')});
  h += t.stays.length ? '<ul class="km1-list km1-list--dividers">' + t.stays.slice().sort(function(a, b){ return (a.day || 1) - (b.day || 1); }).map(function(s){
    return withMap(editRow({act:'edit-stay', id:s.id, domId:'stay-' + s.id, lead:icon('building'), title:esc(s.name) + bookBadge(s),
      desc:esc([stayNights(t, s), s.checkin ? 'チェックイン ' + tm(s.checkin) : '', s.checkout ? 'チェックアウト ' + tm(s.checkout) : '', s.address].filter(Boolean).join(' · ')) + (s.rooms ? ' · 部屋割りあり' : '')}), mapSearchUrl(s.address || s.name), '「' + s.name + '」を地図で開く');
  }).join('') + '</ul>' : emptyRow('泊まる宿の名前・住所・電話番号・チェックインの時刻・部屋割りを入れておくと、しおりに宿のページができます。');
  h += '</section><section class="sec">' + secHead('連絡先', {count:t.contacts.length + NB + '件', end:'<a class="km1-btn km1-btn--sm" href="#sos-' + esc(t.id) + '">' + icon('status-warning') + 'もしものとき</a>' + addBtn('add-contact', '連絡先を追加', 'add-contact')});
  h += t.contacts.length ? '<ul class="km1-list km1-list--dividers">' + t.contacts.map(function(c){
    return editRow({act:'edit-contact', id:c.id, domId:'contact-' + c.id, lead:icon('phone'), title:esc(c.name), desc:esc([c.phone, c.note].filter(Boolean).join(' · '))});
  }).join('') + '</ul>' : emptyRow('幹事や宿、家族の連絡先を入れておくと、しおりの「困ったとき」のページと裏表紙に載ります。');
  return h + '<p class="sec-note">しおりを落としたときのために、個人の電話番号を載せない形でも印刷できます（しおりの画面の「載せる内容」）。</p></section>';
}

/* きまり・困ったとき・メモ */
function panelNotes(t){
  var h = '<section class="sec">' + secHead('旅のきまり', {count:t.rules.length + NB + '件', end:(t.rules.length ? '' : '<button type="button" class="km1-btn km1-btn--sm" data-act="rule-preset">' + icon('task-list') + 'よくあるきまりを入れる</button>') + addBtn('add-rule', 'きまりを追加', 'add-rule')});
  h += t.rules.length ? '<ol class="km1-list km1-list--dividers rule-list">' + t.rules.map(function(r, i){
    return '<li class="km1-li"><button type="button" class="km1-li__primary" data-act="edit-rule" data-id="' + esc(r.id) + '" id="rule-' + esc(r.id) + '"><span class="km1-li__time num">' + (i + 1) + '</span><span class="km1-li__text"><span class="km1-li__title">' + esc(r.text) + '</span></span></button></li>';
  }).join('') + '</ol>' : emptyRow('みんなで守ることを書きます。大人数の旅ほど役に立ちます。');
  h += '</section><section class="sec">' + secHead('困ったとき', {count:t.troubles.length + NB + '件', end:(t.troubles.length ? '' : '<button type="button" class="km1-btn km1-btn--sm" data-act="trouble-preset">' + icon('task-list') + 'よくある場面を入れる</button>') + addBtn('add-trouble', '場面を追加', 'add-trouble')});
  h += t.troubles.length ? '<ul class="km1-list km1-list--dividers">' + t.troubles.map(function(x){
    return editRow({act:'edit-trouble', id:x.id, domId:'trouble-' + x.id, lead:icon('status-warning'), title:esc(x.case), desc:x.action ? esc(x.action) : '<span class="muted">どうするかは未記入（しおりには書き込み欄が出ます）</span>'});
  }).join('') + '</ul>' : emptyRow('はぐれたときの集合場所や、遅れるときの連絡先など、困ったときにどうするかを決めておきます。');
  h += '</section><section class="sec">' + secHead('メモ', {count:t.notes.length + NB + '件', end:addBtn('add-note', 'メモを追加', 'add-note')});
  h += t.notes.length ? '<ul class="km1-list km1-list--dividers">' + t.notes.map(function(n){
    return editRow({act:'edit-note', id:n.id, domId:'note-' + n.id, lead:icon('note'), title:esc(n.title || '見出しなし'), desc:esc((n.body || '').split('\n')[0].slice(0, 80))});
  }).join('') + '</ul>' : emptyRow('服装の目安や、宿のまわりのお店など、しおりに載せたいことを書きます。');
  return h + '</section>';
}

/* 基本情報 */
function panelInfo(t){
  var s = pd(t.start), e = s ? iso(addDays(s, t.days - 1)) : '';
  var h = '<section class="sec">' + secHead('旅の名前と日にち') +
    '<div class="form-body info-form">' +
    field('info-title', '旅の名前', '<input class="km1-input" id="info-title" data-bind="title" value="' + esc(t.title) + '" aria-describedby="info-title-hint">', '例：金沢 2\u00a0泊\u00a03\u00a0日') +
    field('info-theme', '旅のテーマ', '<input class="km1-input" id="info-theme" data-bind="theme" value="' + esc(t.theme || '') + '" aria-describedby="info-theme-hint">', 'しおりの表紙に載ります。例：冬の北陸でおいしいものを食べる旅') +
    field('info-dest', '行き先', '<input class="km1-input" id="info-dest" data-bind="destination" value="' + esc(t.destination) + '" aria-describedby="info-dest-hint">', '例：石川県金沢市。迷ったら<a class="km1-link" href="#find-' + esc(t.id) + '">行き先から探す</a>（この旅の時期と日数で探します）') +
    '<div class="frow">' +
      field('info-start', '出発日', '<input type="date" class="km1-input" id="info-start" data-bind="start" value="' + esc(t.start) + '">') +
      field('info-end', '最終日', '<input type="date" class="km1-input" id="info-end" data-bind="end" value="' + esc(e) + '" aria-describedby="info-end-hint">') +
    '</div></div></section>' + abroadSection(t) +
    '<section class="sec">' + secHead('集合と解散') + '<div class="form-body info-form">' +
    '<div class="frow frow--meet">' + field('meet-time', '集合の時刻（1\u00a0日目）', '<input type="time" class="km1-input" id="meet-time" data-bind="meet.time" value="' + esc(t.meet.time) + '">') +
      field('meet-place', '集合の場所', '<input class="km1-input" id="meet-place" data-bind="meet.place" value="' + esc(t.meet.place) + '" aria-describedby="meet-place-hint">', '例：東京駅 丸の内中央口') + '</div>' +
    '<div class="frow frow--meet">' + field('dis-time', '解散の時刻（最終日）', '<input type="time" class="km1-input" id="dis-time" data-bind="disband.time" value="' + esc(t.disband.time) + '">') +
      field('dis-place', '解散の場所', '<input class="km1-input" id="dis-place" data-bind="disband.place" value="' + esc(t.disband.place) + '">') + '</div>' +
    '</div></section>' +
    '<section class="sec">' + secHead('参加する人', {count:t.members.length + NB + '人', end:addBtn('add-member', '人を追加', 'add-member')});
  h += t.members.length ? '<ul class="km1-list km1-list--dividers">' + t.members.map(function(m){
    return editRow({act:'edit-member', id:m.id, domId:'member-' + m.id, lead:icon('person'), title:esc(m.name), badges:m.role ? badge(esc(m.role)) : '', desc:esc(m.note || '')});
  }).join('') + '</ul>' : emptyRow('人数は予算の 1 人あたりの計算に使います。幹事・会計などの役割や、ひとことも付けられます。');
  h += '</section><section class="sec">' + secHead('しおりの表紙', {end:'<a class="km1-btn km1-btn--sm" href="#shiori-' + esc(t.id) + '">' + icon('eye') + '表紙を見る</a>'}) +
    '<div class="form-body info-form"><fieldset class="cover-pick"><legend>形</legend><div class="cover-pick__opts">' + COVER_STYLES.map(function(c){
      return '<label class="cover-pick__opt"><input type="radio" name="coverStyle" value="' + c.id + '" data-bind="coverStyle"' + ((t.coverStyle || 'band') === c.id ? ' checked' : '') + '><span class="cover-pick__label">' + c.label + '</span><span class="cover-pick__desc">' + c.desc + '</span></label>';
    }).join('') + '</div></fieldset>' +
    '<fieldset class="cat-pick"><legend>色</legend><div class="cat-pick__opts">' + COVERS.map(function(c){
      return '<label class="cat-pick__opt"><input type="radio" name="cover" value="' + c.id + '" data-bind="cover"' + ((t.cover || 'brand') === c.id ? ' checked' : '') + '><span class="swatch" style="--sw:' + c.css + '"></span>' + c.label + '</label>';
    }).join('') + '</div></fieldset>' +
    '<div class="km1-field"><span class="km1-label" id="photo-label">写真</span>' +
      (t.coverPhoto ? '<img class="cover-thumb" src="' + esc(t.coverPhoto) + '" alt="いま表紙に入っている写真">' : '') +
      '<div class="danger-zone" style="margin-top:0"><button type="button" class="km1-btn" data-act="cover-photo" aria-describedby="photo-hint">' + icon('image') + (t.coverPhoto ? '写真を差し替える' : '写真を選ぶ') + '</button>' +
      (t.coverPhoto ? '<button type="button" class="km1-btn km1-btn--subtle" data-act="cover-photo-del">' + icon('delete') + '写真を外す</button>' : '') + '</div>' +
      '<input type="file" id="cover-file" accept="image/*" class="sr" tabindex="-1" aria-hidden="true">' +
      '<span class="km1-hint" id="photo-hint">表紙のタイトルの下に入ります。長い辺 1600 px に縮めて、この旅のデータに入れます。</span></div>' +
    '</div></section>' +
    '<section class="sec">' + secHead('この旅をまるごと扱う') +
    '<div class="danger-zone"><button type="button" class="km1-btn" data-act="dup-trip">' + icon('copy') + 'この旅を複製</button>' +
    '<button type="button" class="km1-btn km1-btn--danger" data-act="del-trip">' + icon('delete') + 'この旅を削除</button></div>' +
    '<p class="sec-note">複製すると、日程・持ち物・メモをそのまま写した新しい旅ができます。持ち物の準備の印は外れます。</p></section>';
  return h;
}
function field(id, label, control, hint, hintId, required){
  return '<div class="km1-field">' + '<label class="km1-label" for="' + id + '">' + label + (required ? '<span class="req" aria-hidden="true">必須</span>' : '') + '</label>' + control +
    '<span class="km1-hint" id="' + (hintId || id + '-hint') + '">' + (hint || '') + '</span></div>';
}
