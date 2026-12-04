/* ---------- 地図で旅の形を見る ----------
   ライブラリを使わない軽い地図。OpenStreetMap のタイル（256 px、Web メルカトル）を並べ、その上に SVG で日ごとの道のりを描く。
   日ごとに色と線の模様（DAY_STYLE）を変え、色だけに頼らない。印は番号つきのボタンで、押すと下にその予定が出る。
   タイルは表示したときだけ読み込む（OpenStreetMap のタイルの利用方針：出典の表示、大量の先読みをしない）。 */
var mapSt = {tripId:null, z:13, cx:0, cy:0, day:0, sel:null};
function m2x(lng, z){ return (lng + 180) / 360 * 256 * Math.pow(2, z); }
function m2y(lat, z){ var s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * Math.pow(2, z); }
/* 地図に載せる点：日ごと・時刻順。宿（位置の分かるもの）も入れる */
function mapPoints(t){
  var out = [];
  for (var d = 1; d <= t.days; d++) {
    sortItems(t.items.filter(function(x){ return x.day === d && x.cat !== 'move'; })).forEach(function(it){
      var p = itemPos(t, it); if (p) out.push({d:d, lat:p.lat, lng:p.lng, it:it, title:it.title, time:it.start ? tm(it.start) : ''});
    });
  }
  return out;
}
function mapFit(t, w, h){
  var pts = mapPoints(t).filter(function(p){ return !mapSt.day || p.d === mapSt.day; });
  if (!pts.length) return false;
  var la = pts.map(function(p){ return p.lat; }), lo = pts.map(function(p){ return p.lng; });
  var n = Math.max.apply(null, la), s = Math.min.apply(null, la), e = Math.max.apply(null, lo), wv = Math.min.apply(null, lo);
  var z = 16;
  while (z > 3 && (m2x(e, z) - m2x(wv, z) > w - 80 || m2y(s, z) - m2y(n, z) > h - 80)) z--;
  mapSt.z = z; mapSt.cx = (m2x(e, z) + m2x(wv, z)) / 2; mapSt.cy = (m2y(s, z) + m2y(n, z)) / 2;
  return true;
}
function mapLocateNote(t){
  var miss = 0; for (var d = 1; d <= t.days; d++) miss += unlocated(t, d).length;
  var busy = Object.keys(locating).length;
  if (busy) { var k = Object.keys(locating)[0], s = locating[k]; return '<p class="map-note" id="map-locate" role="status">' + icon('sync') + k + NB + '日目の場所の位置を調べています（' + s.i + ' / ' + s.n + '）。地図データの決まりで 1 件ずつ 1 秒空けます。</p>'; }
  if (!miss) return '<p class="map-note" id="map-locate"></p>';
  return '<p class="map-note" id="map-locate">位置の分からない予定が ' + miss + NB + '件あります。' + (store.readOnly ? '' : '<button type="button" class="km1-btn km1-btn--sm" data-act="map-locate">' + icon('location') + '場所の位置を調べる（約 ' + Math.max(1, Math.round(miss * 1.1)) + NB + '秒）</button>') + '</p>';
}
function mapView(t){
  var pts = mapPoints(t), days = [];
  for (var d = 1; d <= t.days; d++) days.push(d);
  var h = '<section class="sec" aria-labelledby="map-title">' + secHead('地図で見る', {id:'map-title', count:pts.length + NB + 'か所'});
  h += '<div class="map-days" role="radiogroup" aria-label="地図に出す日">' + [0].concat(days).map(function(d){
    var on = mapSt.day === d, st = d ? dayStyle(d) : null;
    return '<button type="button" role="radio" aria-checked="' + on + '" class="map-day' + (on ? ' is-on' : '') + '" data-act="map-day" data-day="' + d + '"' + (st ? ' style="--day-c:' + st.v + '"' : '') + '>' +
      (st ? '<svg width="22" height="8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke="' + st.c + '" stroke-width="3" stroke-linecap="round" stroke-dasharray="' + st.dash + '"/></svg>' : '') + (d ? d + NB + '日目' : 'すべての日') + '</button>';
  }).join('') + '</div>';
  h += '<div class="tmap" id="tmap" tabindex="0" role="application" aria-roledescription="地図" aria-label="旅の地図。日ごとの道のりと、予定の場所の印。印はボタンで、押すと予定が下に出ます。">' +
    '<div class="tmap__tiles" id="tmap-tiles"></div><svg class="tmap__lines" id="tmap-lines" aria-hidden="true"></svg><div class="tmap__pins" id="tmap-pins"></div>' +
    '<div class="tmap__zoom"><button type="button" class="tmap__btn" data-act="map-zoom" data-dz="1" aria-label="近くを大きく">＋</button><button type="button" class="tmap__btn" data-act="map-zoom" data-dz="-1" aria-label="広く見る">−</button><button type="button" class="tmap__btn" data-act="map-fit" aria-label="ぜんぶ入るように戻す">' + icon('grid') + '</button></div>' +
    '<p class="tmap__attr">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</p>' +
    (pts.length ? '' : '<p class="tmap__empty">' + (t.destination ? '位置の分かる予定がまだありません。下の「場所の位置を調べる」を押すか、「行きたい所」の候補から日程に入れると、ここに道のりが出ます。' : '「基本情報」で行き先を入れると、地図が出ます。') + '</p>') + '</div>';
  h += mapLocateNote(t);
  h += '<div id="map-sel" aria-live="polite">' + mapSelCard(t) + '</div>';
  h += '<p class="sec-note">線は予定の順につないだ直線で、実際の道ではありません。地図のデータは OpenStreetMap の協力者によるものです。</p>';
  return h + '</section>';
}
function mapSelCard(t){
  var it = mapSt.sel ? find(t.items, mapSt.sel) : null; if (!it) return '';
  var st = dayStyle(it.day);
  return '<div class="map-sel" style="--day-c:' + st.v + '">' + catMark(it.cat) + '<div class="map-sel__text"><p class="map-sel__title">' + esc(it.title) + '</p><p class="map-sel__meta">' + it.day + NB + '日目' + (it.start ? ' · ' + tm(it.start) + (it.end ? '〜' + tm(it.end) : '') : '') + (it.place ? ' · ' + esc(it.place) : '') + '</p></div>' +
    (store.readOnly ? '' : '<button type="button" class="km1-btn km1-btn--sm" data-act="edit-item" data-id="' + esc(it.id) + '">' + icon('edit') + '予定を開く</button>') + '</div>';
}
var mapTiles = {};
function mountMap(){
  var t = trip(), box = document.getElementById('tmap'); if (!t || !box) return;
  var w = box.clientWidth, h = box.clientHeight;
  if (mapSt.tripId !== t.id || mapSt.refit) {
    mapSt.tripId = t.id; mapSt.refit = false; mapSt.cx = 0;
    if (!mapFit(t, w, h) && t.destination) {
      geoFor(t.destination, function(g){ if (trip() !== t || mapSt.cx) return; mapSt.z = 12; mapSt.cx = m2x(g.lng, 12); mapSt.cy = m2y(g.lat, 12); var b = document.getElementById('tmap'); if (b) { b.classList.remove('is-blank'); mapTiles = {}; drawMap(t); bindMapPan(b); } }, function(){});
    }
  }
  if (!mapSt.cx) { box.classList.add('is-blank'); return; }
  mapTiles = {};
  drawMap(t);
  bindMapPan(box);
}
function drawMap(t){
  var box = document.getElementById('tmap'); if (!box) return;
  var w = box.clientWidth, h = box.clientHeight, z = mapSt.z, n = Math.pow(2, z);
  var ox = mapSt.cx - w / 2, oy = mapSt.cy - h / 2;
  var tl = document.getElementById('tmap-tiles'), want = {};
  for (var tx = Math.floor(ox / 256); tx <= Math.floor((ox + w) / 256); tx++) for (var ty = Math.floor(oy / 256); ty <= Math.floor((oy + h) / 256); ty++) {
    if (ty < 0 || ty >= n) continue;
    var wx = ((tx % n) + n) % n, key = z + '/' + wx + '/' + ty + '@' + tx;
    want[key] = 1;
    var img = mapTiles[key];
    if (!img) { img = document.createElement('img'); img.alt = ''; img.draggable = false; img.decoding = 'async'; img.src = 'https://tile.openstreetmap.org/' + z + '/' + wx + '/' + ty + '.png'; tl.appendChild(img); mapTiles[key] = img; }
    img.style.transform = 'translate(' + Math.round(tx * 256 - ox) + 'px,' + Math.round(ty * 256 - oy) + 'px)';
  }
  Object.keys(mapTiles).forEach(function(k){ if (!want[k]) { mapTiles[k].remove(); delete mapTiles[k]; } });
  var pts = mapPoints(t), svg = document.getElementById('tmap-lines'), pins = document.getElementById('tmap-pins'), lines = '', ph = '';
  svg.setAttribute('width', w); svg.setAttribute('height', h);
  var P = function(p){ return [m2x(p.lng, z) - ox, m2y(p.lat, z) - oy]; };
  for (var d = 1; d <= t.days; d++) {
    if (mapSt.day && mapSt.day !== d) continue;
    var dp = pts.filter(function(p){ return p.d === d; }), st = dayStyle(d);
    if (dp.length > 1) {
      var pl = dp.map(function(p){ var q = P(p); return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ');
      lines += '<polyline points="' + pl + '" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" opacity=".85"/>' +
        '<polyline points="' + pl + '" fill="none" stroke="' + st.c + '" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="' + st.dash + '"/>';
    }
    dp.forEach(function(p, i){
      var q = P(p); if (q[0] < -30 || q[1] < -30 || q[0] > w + 30 || q[1] > h + 30) return;
      ph += '<button type="button" class="tpin' + (mapSt.sel === p.it.id ? ' is-sel' : '') + '" data-act="map-pin" data-id="' + esc(p.it.id) + '" style="--day-c:' + st.v + ';transform:translate(' + Math.round(q[0]) + 'px,' + Math.round(q[1]) + 'px)" aria-label="' + esc(d + NB + '日目の ' + (i + 1) + ' 番目：' + p.title + (p.time ? '（' + p.time + '）' : '')) + '">' + (i + 1) + '</button>';
    });
  }
  svg.innerHTML = lines; pins.innerHTML = ph;
}
function bindMapPan(box){
  if (box.dataset.bound) return; box.dataset.bound = '1';
  var drag = null;
  box.addEventListener('pointerdown', function(e){ if (e.target.closest('button,a')) return; drag = {x:e.clientX, y:e.clientY, cx:mapSt.cx, cy:mapSt.cy, id:e.pointerId}; box.setPointerCapture(e.pointerId); box.classList.add('is-drag'); });
  box.addEventListener('pointermove', function(e){ if (!drag || e.pointerId !== drag.id) return; mapSt.cx = drag.cx - (e.clientX - drag.x); mapSt.cy = drag.cy - (e.clientY - drag.y); var t = trip(); if (t) drawMap(t); });
  var end = function(e){ if (!drag) return; drag = null; box.classList.remove('is-drag'); };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  box.addEventListener('dblclick', function(e){ if (e.target.closest('button,a')) return; var r = box.getBoundingClientRect(); mapZoom(1, e.clientX - r.left, e.clientY - r.top); });
  box.addEventListener('keydown', function(e){
    if (e.target !== box) return;
    var k = {ArrowLeft:[-80, 0], ArrowRight:[80, 0], ArrowUp:[0, -80], ArrowDown:[0, 80]}[e.key];
    if (k) { e.preventDefault(); mapSt.cx += k[0]; mapSt.cy += k[1]; drawMap(trip()); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); mapZoom(1); } else if (e.key === '-') { e.preventDefault(); mapZoom(-1); }
  });
}
function mapZoom(dz, fx, fy){
  var box = document.getElementById('tmap'); if (!box) return;
  var nz = Math.max(3, Math.min(18, mapSt.z + dz)); if (nz === mapSt.z) return;
  var w = box.clientWidth, h = box.clientHeight, f = Math.pow(2, nz - mapSt.z);
  fx = fx == null ? w / 2 : fx; fy = fy == null ? h / 2 : fy;
  var wx = mapSt.cx - w / 2 + fx, wy = mapSt.cy - h / 2 + fy;
  mapSt.cx = wx * f - fx + w / 2; mapSt.cy = wy * f - fy + h / 2; mapSt.z = nz;
  Object.keys(mapTiles).forEach(function(k){ mapTiles[k].remove(); }); mapTiles = {};
  drawMap(trip());
}
function mapLocateAll(t){
  var days = []; for (var d = 1; d <= t.days; d++) if (unlocated(t, d).length) days.push(d);
  var found = 0, total = 0;
  var step = function(){
    var d = days.shift();
    if (d == null) { histBreak(); commit(); mapSt.refit = true; render(); toast(total ? total + NB + '件のうち ' + found + NB + '件の位置が分かりました。' + (found < total ? '分からなかった予定は「場所」に施設の名前や住所を入れると見つかりやすくなります。' : '') : '位置を調べる予定はありませんでした。', {kind:found ? 'success' : 'warning'}); return; }
    locateDay(t, d, function(f, n){ found += f; total += n; var mp = document.getElementById('map-locate'); if (mp) mp.outerHTML = mapLocateNote(t); step(); });
  };
  step();
}

/* しおり用の止まった地図：幅・高さ（px）に合わせて全部の日の道のりが入るように描く */
function staticMap(t, w, h){
  var pts = mapPoints(t); if (pts.length < 2) return '';
  var la = pts.map(function(p){ return p.lat; }), lo = pts.map(function(p){ return p.lng; });
  var n = Math.max.apply(null, la), s = Math.min.apply(null, la), e = Math.max.apply(null, lo), wv = Math.min.apply(null, lo), z = 16;
  while (z > 3 && (m2x(e, z) - m2x(wv, z) > w - 60 || m2y(s, z) - m2y(n, z) > h - 60)) z--;
  var cx = (m2x(e, z) + m2x(wv, z)) / 2, cy = (m2y(s, z) + m2y(n, z)) / 2, ox = cx - w / 2, oy = cy - h / 2, N = Math.pow(2, z), tiles = '';
  for (var tx = Math.floor(ox / 256); tx <= Math.floor((ox + w) / 256); tx++) for (var ty = Math.floor(oy / 256); ty <= Math.floor((oy + h) / 256); ty++) {
    if (ty < 0 || ty >= N) continue;
    tiles += '<img src="https://tile.openstreetmap.org/' + z + '/' + (((tx % N) + N) % N) + '/' + ty + '.png" alt="" style="left:' + Math.round(tx * 256 - ox) + 'px;top:' + Math.round(ty * 256 - oy) + 'px">';
  }
  var lines = '', pins = '';
  for (var d = 1; d <= t.days; d++) {
    var dp = pts.filter(function(p){ return p.d === d; }), st = dayStyle(d);
    var xy = dp.map(function(p){ return [m2x(p.lng, z) - ox, m2y(p.lat, z) - oy]; });
    if (xy.length > 1) {
      var pl = xy.map(function(q){ return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ');
      lines += '<polyline points="' + pl + '" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/><polyline points="' + pl + '" fill="none" stroke="' + st.c + '" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="' + st.dash + '"/>';
    }
    xy.forEach(function(q, i){ pins += '<g transform="translate(' + q[0].toFixed(1) + ',' + q[1].toFixed(1) + ')"><circle r="9" fill="#ffffff" stroke="' + st.c + '" stroke-width="3.5"/><circle r="11" fill="none" stroke="#616161" stroke-width="1"/><text y="3.6" text-anchor="middle" font-size="10" font-weight="600" fill="#242424">' + (i + 1) + '</text></g>'; });
  }
  return '<div class="bk-map" style="width:' + w + 'px;height:' + h + 'px">' + tiles + '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' + lines + pins + '</svg><span class="bk-map__attr">© OpenStreetMap contributors</span></div>';
}
