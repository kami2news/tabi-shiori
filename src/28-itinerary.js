/* ---------- 行程表（旅行会社の日程表の書き方にならう）---------- */
/* 移動の線: 鉄道は白黒の帯、バスは二重線、車は太線、飛行機は長い破線、船は二重の破線、徒歩は点、自転車は短い破線 */
var LINE_KIND = {shinkansen:'rail', train:'rail', bus:'bus', car:'car', plane:'plane', ship:'ship', walk:'walk', bike:'bike', other:'plain', '':'plain'};
var LINE_LABEL = {rail:'鉄道', bus:'バス', car:'車・タクシー', plane:'飛行機', ship:'船', walk:'徒歩', bike:'自転車', plain:'そのほかの移動'};
function samePlace(a, b){
  a = String(a || '').replace(/\s/g, ''); b = String(b || '').replace(/\s/g, '');
  return !!(a && b && (a.indexOf(b) === 0 || b.indexOf(a) === 0));
}
function lineKind(mode){ return LINE_KIND[mode || ''] || 'plain'; }
function minutesOf(s){ var m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; }
function duration(a, b){
  var x = minutesOf(a), y = minutesOf(b); if (x == null || y == null || y <= x) return '';
  var d = y - x, h = Math.floor(d / 60), m = d % 60;
  return (h ? h + NB + '時間' : '') + (h && m ? NB : '') + (m ? m + NB + '分' : '');
}
function stayForNight(t, d){
  for (var i = 0; i < t.stays.length; i++) { var s = t.stays[i], a = s.day || 1, n = Math.max(1, s.nights || 1); if (d >= a && d < a + n) return s; }
  return null;
}
/* 食事: 予定の食事の時刻と、宿の朝食・夕食つきから出す */
function meals(t, d){
  var food = t.items.filter(function(it){ return it.day === d && it.cat === 'food'; });
  var at = function(lo, hi){ return food.some(function(it){ var m = minutesOf(it.start); return m != null && m >= lo && m < hi; }); };
  var prev = stayForNight(t, d - 1), cur = stayForNight(t, d);
  return {
    breakfast: at(0, 630) ? '○' : (prev && prev.breakfast ? '宿' : '－'),
    lunch: at(630, 900) ? '○' : '－',
    dinner: at(900, 1440) ? '○' : (cur && cur.dinner ? '宿' : '－')
  };
}
function lineLegend(kinds){
  if (!kinds.length) return '';
  return '<ul class="ln-legend" aria-label="移動の線の見方">' + kinds.map(function(k){ return '<li><span class="ln ln--h" data-line="' + k + '" aria-hidden="true"></span>' + LINE_LABEL[k] + '</li>'; }).join('') + '</ul>';
}
function usedLines(t, day){
  var seen = {}, out = [];
  t.items.forEach(function(it){ if (it.cat === 'move' && (!day || it.day === day)) { var k = lineKind(it.mode); if (!seen[k]) { seen[k] = 1; out.push(k); } } });
  return out;
}

/* 概要ページの行程表: 1 日 1 行。行程は「地名 ― 地名 ＝＝ 地名〈泊〉」の流れで書く */
function routeHtml(t, d){
  var its = sortItems(t.items.filter(function(it){ return it.day === d; }));
  var parts = [], lastPlace = '';
  var node = function(text, cls){ parts.push('<span class="rt-node' + (cls ? ' ' + cls : '') + '">' + text + '</span>'); };
  var joint = function(){ if (parts.length && !/rt-seg/.test(parts[parts.length - 1])) parts.push('<span class="rt-join" aria-hidden="true"></span>'); };
  if (d === 1 && (t.meet.place || t.meet.time)) { node(esc(t.meet.place || '集合') + '<small class="num">' + esc(tm(t.meet.time)) + ' 集合</small>'); lastPlace = t.meet.place || ''; }
  its.forEach(function(it){
    if (it.cat === 'move') {
      if (it.from && !samePlace(it.from, lastPlace)) { joint(); node(esc(it.from)); }
      parts.push('<span class="rt-seg"><small class="num">' + esc(tm(it.start)) + '</small><span class="ln ln--h" data-line="' + lineKind(it.mode) + '" aria-hidden="true"></span><small>' + esc([modeLabel(it.mode), it.service].filter(Boolean).join(' ') || it.title) + '</small><span class="ln ln--h" data-line="' + lineKind(it.mode) + '" aria-hidden="true"></span><small class="num">' + esc(tm(it.end)) + '</small></span>');
      if (it.to) { node(esc(it.to)); lastPlace = it.to; } else lastPlace = '';
      return;
    }
    if (it.cat === 'stay' && stayForNight(t, d)) return;
    joint(); node(visitMark(it) + esc(it.title) + (it.cat === 'food' ? '<small>食事</small>' : ''), it.likes ? 'rt-node--liked' : ''); lastPlace = it.place || '';
  });
  var st = stayForNight(t, d);
  if (st) { joint(); node(esc(st.name) + '〈泊〉', 'rt-node--stay'); }
  else if (d === t.days && (t.disband.place || t.disband.time)) {
    if (samePlace(t.disband.place, lastPlace) && parts.length) parts[parts.length - 1] = parts[parts.length - 1].replace(/<\/span>$/, '<small>解散</small></span>');
    else { joint(); node(esc(t.disband.place || '解散') + '<small class="num">' + esc(tm(t.disband.time)) + ' 解散</small>'); }
  }
  return parts.length ? parts.join('') : '<span class="muted">予定なし</span>';
}
function itineraryTable(t){
  var head = '<div class="rt-row rt-row--head"><span>日次</span><span>行程</span><span>食事</span><span>宿泊</span></div>';
  var rows = [];
  for (var d = 1; d <= t.days; d++) {
    var dt = dayDate(t, d), m = meals(t, d), st = stayForNight(t, d);
    rows.push('<div class="rt-row"><span class="rt-day"><b>' + d + NB + '日目</b><span class="num">' + (dt ? md(dt) : '') + '</span></span>' +
      '<span class="rt-route">' + (t.dayTitles[d] ? '<span class="rt-title">' + esc(t.dayTitles[d]) + '</span>' : '') + routeHtml(t, d) + '</span>' +
      '<span class="rt-meal">朝 ' + m.breakfast + '<br>昼 ' + m.lunch + '<br>夕 ' + m.dinner + '</span>' +
      '<span class="rt-stay">' + (st ? esc(st.name) : (d === t.days ? '—' : '未定')) + '</span></div>');
  }
  return {head:head, rows:rows};
}

/* 日ごとのページ: 時刻・線・中身の 3 列。移動は出発と到着の 2 つの点と、そのあいだの線で描く */
function tlRow(o){
  return '<div class="tl-row' + (o.cls ? ' ' + o.cls : '') + '"' + (o.line ? ' data-line="' + o.line + '"' : '') + '>' +
    '<span class="tl-time num">' + (o.time || '') + '</span>' +
    '<span class="tl-spine" aria-hidden="true">' + (o.mark || '') + '</span>' +
    '<div class="tl-body">' + o.body + '</div>' +
    '<span class="tl-cost num">' + (o.cost || '') + '</span></div>';
}
function tlDot(cls){ return '<span class="tl-dot ' + (cls || '') + '"></span>'; }
function dayTimeline(t, d){
  var its = sortItems(t.items.filter(function(it){ return it.day === d; }));
  var rows = [], lastPlace = '';
  var P = function(x){ return '<p class="tl-title">' + x + '</p>'; };
  var D = function(x){ return x ? '<p class="tl-desc">' + x + '</p>' : ''; };
  if (d === 1 && (t.meet.time || t.meet.place)) { rows.push(tlRow({time:tm(t.meet.time), mark:tlDot('tl-dot--meet'), body:P('集合') + D(esc(t.meet.place)), cls:'tl-row--key'})); lastPlace = t.meet.place || ''; }
  its.forEach(function(it, ii){
    var url = safeUrl(it.url);
    var bl = bookLine(it, t.booklet), ck = it.cat === 'move' ? '' : checkedLine(it), hl = hopLine(t, its, ii);
    var memo = (bl ? '<p class="tl-book">' + esc(bl) + '</p>' : '') + (ck ? '<p class="tl-book">' + esc(ck) + '</p>' : '') + (hl ? '<p class="tl-hop">' + esc(hl) + '</p>' : '') + (it.memo ? '<p class="tl-memo">' + esc(it.memo) + '</p>' : '') + (url ? D(esc(url.replace(/^https:\/\//, '').slice(0, 60))) : '');
    if (it.cat === 'move') {
      var k = lineKind(it.mode);
      var fromShown = it.from && !samePlace(it.from, lastPlace);
      if (fromShown) rows.push(tlRow({time:tm(it.start) + (it.start ? '<small>発</small>' : ''), mark:tlDot('tl-dot--station'), body:P(esc(it.from)), cls:'tl-row--station'}));
      var info = [[modeLabel(it.mode), it.service].filter(Boolean).join(' '), it.seat, duration(it.start, it.end)].filter(Boolean).join(' · ');
      rows.push(tlRow({line:k, cls:'tl-row--seg', mark:'<span class="ln ln--v" data-line="' + k + '"></span>',
        time:(!fromShown && it.start ? tm(it.start) + '<small>発</small>' : ''),
        body:'<p class="tl-seg">' + esc(it.title) + '</p>' + D(esc(info)) + memo, cost:esc(costLabel(t, it.cost, it.costUnit, it.cur))}));
      if (it.to) { rows.push(tlRow({time:tm(it.end) + (it.end ? '<small>着</small>' : ''), mark:tlDot('tl-dot--station'), body:P(esc(it.to)), cls:'tl-row--station'})); lastPlace = it.to; }
      else lastPlace = '';
      return;
    }
    var dur = duration(it.start, it.end);
    var desc = [it.place && it.place !== it.title ? it.place : '', it.end ? '〜' + tm(it.end) + (dur ? '（' + dur + '）' : '') : ''].filter(Boolean).join(' · ');
    rows.push(tlRow({time:tm(it.start), mark:catMark(it.cat, 'tl-mark'), body:P(esc(it.title)) + D(esc(desc)) + memo, cost:esc(costLabel(t, it.cost, it.costUnit, it.cur))}));
    lastPlace = it.place || '';
  });
  var st = stayForNight(t, d);
  if (st && !its.some(function(it){ return it.cat === 'stay'; }))
    rows.push(tlRow({time:'', mark:tlDot('tl-dot--stay'), body:P(esc(st.name) + ' に泊まる') + D(esc([st.checkin ? 'チェックイン ' + tm(st.checkin) + ' から' : '', st.address].filter(Boolean).join(' · '))), cls:'tl-row--key'}));
  if (d === t.days && (t.disband.time || t.disband.place)) rows.push(tlRow({time:tm(t.disband.time), mark:tlDot('tl-dot--meet'), body:P('解散') + D(esc(t.disband.place)), cls:'tl-row--key'}));
  if (!rows.length) rows.push(tlRow({time:'', mark:'', body:'<p class="tl-desc">予定なし</p>'}));
  rows[0] = rows[0].replace('class="tl-row', 'class="tl-row tl-row--first');
  rows[rows.length - 1] = rows[rows.length - 1].replace('class="tl-row', 'class="tl-row tl-row--last');
  return rows;
}

/* 地図: 場所の検索と、移動の経路。どの端末でも開ける Google マップの共通の URL を使う */
function mapSearchUrl(q){ q = String(q || '').trim(); return q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : ''; }
function mapRouteUrl(from, to, mode){
  if (!from || !to) return '';
  var tm2 = {walk:'walking', bike:'bicycling', car:'driving', bus:'transit', train:'transit', shinkansen:'transit'}[mode || ''] || 'transit';
  return 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(from) + '&destination=' + encodeURIComponent(to) + '&travelmode=' + tm2;
}
function itemMapUrl(t, it){
  if (it.cat === 'move') return mapRouteUrl(it.from, it.to, it.mode);
  if (!it.place) return '';
  var q = it.place;
  if (t.destination && it.place.indexOf(t.destination) < 0) q = it.place + ' ' + t.destination;
  return mapSearchUrl(q);
}
function mapLink(url, label){
  if (!url) return '';
  return '<a class="km1-btn km1-btn--subtle km1-btn--icon map-link" href="' + esc(url) + '" target="_blank" rel="noopener" aria-label="' + esc(label) + '">' + icon('map') + '</a>';
}
/* 今日が旅の何日目か（旅の外なら 0） */
function todayDay(t){
  var s = pd(t.start); if (!s) return 0;
  var d = diffDays(s, today()) + 1;
  return d >= 1 && d <= t.days ? d : 0;
}

/* 旅行会社の日程表にならった印：◎ 入場・体験（料金あり）、○ 立ち寄り（見学・散策・買い物）。食事と宿は印なし */
function visitMark(it){
  if (['sight', 'shop', 'activity'].indexOf(it.cat) < 0) return '';
  var paid = Number(it.cost) > 0 && (it.cat === 'sight' || it.cat === 'activity');
  return '<span class="rt-mk" aria-label="' + (paid ? '入場・体験' : '立ち寄り') + '">' + (paid ? '◎' : '○') + '</span>';
}
function markLegend(){ return '<ul class="ln-legend mk-legend" aria-label="印の見方"><li><span class="rt-mk" aria-hidden="true">◎</span>入場・体験（料金あり）</li><li><span class="rt-mk" aria-hidden="true">○</span>立ち寄り</li><li><span class="mk-star">' + starIc() + '</span>みんなの行きたい所</li></ul>'; }
function mealMarks(t, d){
  var m = meals(t, d), one = function(v, k){ var on = v !== '－'; return '<span class="itc-meal' + (on ? ' is-on' : '') + '"><b aria-hidden="true">' + (on ? '○' : '×') + '</b>' + k + (v === '宿' ? '<small>（宿）</small>' : '') + '<span class="sr">' + (on ? 'あり' : 'なし') + '</span></span>'; };
  return one(m.breakfast, '朝') + one(m.lunch, '昼') + one(m.dinner, '夕');
}
/* 行程のカード（びゅう・HIS・JTB などの日程表の形）：日の帯・行程・宿泊・食事 */
function itinCards(t, opt){
  opt = opt || {};
  var out = [];
  for (var d = 1; d <= t.days; d++) {
    var dt = dayDate(t, d), st = stayForNight(t, d), ds = dayStyle(d);
    var liked = t.items.filter(function(x){ return x.day === d && x.likes > 0; });
    var stayInfo = st ? [st.breakfast ? '朝食つき' : '', st.dinner ? '夕食つき' : '', st.rooms ? '部屋割りあり' : '', st.checkin ? 'チェックイン ' + tm(st.checkin) : ''].filter(Boolean).join(' · ') : '';
    out.push('<article class="itc" style="--day-c:' + ds.v + '">' +
      '<div class="itc__day"><small>DAY</small><b class="num">' + d + '</b><span>日目</span>' + (dt ? '<span class="itc__date num">' + md(dt) + '</span>' : '') + '</div>' +
      '<div class="itc__rows">' +
        '<div class="itc__row"><span class="itc__label">' + icon('train') + '行程</span><div class="itc__body">' + (t.dayTitles[d] ? '<p class="itc__title">' + esc(t.dayTitles[d]) + '</p>' : '') + '<div class="rt-route">' + routeHtml(t, d) + '</div>' +
          (liked.length ? '<p class="itc__star">' + starIc() + 'みんなの行きたい所：' + liked.map(function(x){ return esc(x.title) + '（行きたい ' + x.likes + NB + '人）'; }).join('・') + '</p>' : '') + '</div></div>' +
        '<div class="itc__row"><span class="itc__label">' + icon('building') + '宿泊</span><div class="itc__body">' + (st ? '<b>' + esc(st.name) + '</b>' + (stayInfo ? '<span class="itc__sub">' + esc(stayInfo) + '</span>' : '') : '<span class="muted">' + (d === t.days ? '—（最終日）' : '未定') + '</span>') + '</div></div>' +
        '<div class="itc__row"><span class="itc__label">' + catMark('food') + '食事</span><div class="itc__body itc__meals">' + mealMarks(t, d) + '</div></div>' +
      '</div>' + (opt.open ? '<button type="button" class="itc__open" data-act="open-day" data-day="' + d + '" id="rt-day-' + d + '" aria-label="' + d + NB + '日目の日程を開く">' + icon('chevron-right') + '<span class="itc__open-t" aria-hidden="true">この日を日ごとで開く</span></button>' : '') + '</article>');
  }
  return out;
}
/* 旅のポイント（ツアーのポイントの形）：写真や ♡ の多い予定を 3 つまで */
function tripPoints(t){
  var c = t.items.filter(function(x){ return x.cat !== 'move' && x.cat !== 'stay' && ((x.photo && x.photo.src && x.photo.credit) || x.likes > 0); });
  c.sort(function(a, b){ return ((b.photo ? 2 : 0) + (b.likes || 0)) - ((a.photo ? 2 : 0) + (a.likes || 0)) || a.day - b.day; });
  return c.slice(0, 3);
}
function pointCards(t, forPrint){
  var ps = tripPoints(t); if (!ps.length) return '';
  return '<ol class="tpts' + (forPrint ? ' tpts--print' : '') + '">' + ps.map(function(x, i){
    var c = cat(x.cat), art = x.photo && x.photo.credit ? '<span class="tpts__img"><img src="' + esc(bigThumb(x.photo.src)) + '" alt=""></span>' : '<span class="tpts__img km1-pat" data-pattern="' + c.pattern + '" style="--km1-cat:var(--cat-' + c.color + ')" aria-hidden="true"></span>';
    return '<li class="tpts__item">' + art + '<div class="tpts__text"><span class="tpts__no">POINT ' + (i + 1) + '</span><b>' + esc(x.title) + '</b><span class="tpts__meta">' + x.day + NB + '日目' + (x.start ? ' ' + tm(x.start) : '') + (x.likes ? ' · 行きたい ' + x.likes + NB + '人' : '') + '</span>' +
      (x.memo ? '<span class="tpts__memo">' + esc(String(x.memo).slice(0, 60)) + '</span>' : '') +
      (x.photo && x.photo.credit ? '<span class="tpts__credit">写真：' + esc(String(x.photo.credit.artist).slice(0, 24)) + '（' + esc(x.photo.credit.license) + '）</span>' : '') + '</div></li>';
  }).join('') + '</ol>';
}
