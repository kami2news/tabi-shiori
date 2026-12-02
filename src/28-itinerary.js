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
  return (h ? h + '時間' : '') + (m ? m + '分' : '');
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
    joint(); node(esc(it.title)); lastPlace = it.place || '';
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
    rows.push('<div class="rt-row"><span class="rt-day"><b>' + d + '日目</b><span class="num">' + (dt ? md(dt) : '') + '</span></span>' +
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
        body:'<p class="tl-seg">' + esc(it.title) + '</p>' + D(esc(info)) + memo, cost:esc(costLabel(t, it.cost, it.costUnit))}));
      if (it.to) { rows.push(tlRow({time:tm(it.end) + (it.end ? '<small>着</small>' : ''), mark:tlDot('tl-dot--station'), body:P(esc(it.to)), cls:'tl-row--station'})); lastPlace = it.to; }
      else lastPlace = '';
      return;
    }
    var dur = duration(it.start, it.end);
    var desc = [it.place && it.place !== it.title ? it.place : '', it.end ? '〜' + tm(it.end) + (dur ? '（' + dur + '）' : '') : ''].filter(Boolean).join(' · ');
    rows.push(tlRow({time:tm(it.start), mark:catMark(it.cat, 'tl-mark'), body:P(esc(it.title)) + D(esc(desc)) + memo, cost:esc(costLabel(t, it.cost, it.costUnit))}));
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
