/* ---------- ゆとり: 詰め込みすぎの日程を数で見せる ---------- */
/* 1 日の幅（最初の予定〜最後の予定の終わり）のうち、予定・移動・空きがそれぞれどれだけか。
   終わりの時刻がない予定は長さが分からないので、空きにも予定にも数えない（その分を「長さ未定」とする） */
var TIGHT_MIN = 15; /* 場所が変わるのに、あいだがこれより短いと「乗り継ぎが近い」 */
function dayLoad(t, d){
  var its = sortItems(t.items.filter(function(x){ return x.day === d && x.start; }));
  if (!its.length) return null;
  var start = minutesOf(its[0].start), end = start;
  its.forEach(function(x){ end = Math.max(end, minutesOf(x.end || x.start)); });
  var span = end - start, busy = 0, move = 0, unknown = 0, tight = [];
  its.forEach(function(x, i){
    var s = minutesOf(x.start), e = x.end ? minutesOf(x.end) : null;
    if (e != null && e > s) { if (x.cat === 'move') move += e - s; else busy += e - s; }
    else if (i < its.length - 1) unknown++;
    var y = its[i + 1]; if (!y) return;
    var gap = minutesOf(y.start) - (e != null ? e : s);
    var fromPlace = x.cat === 'move' ? x.to : x.place, toPlace = y.cat === 'move' ? y.from : y.place;
    var placeChange = fromPlace && toPlace && !samePlace(fromPlace, toPlace);
    if (e != null && gap >= 0 && gap < TIGHT_MIN && (placeChange || x.cat === 'move' && y.cat !== 'move' && y.place && !samePlace(x.to, y.place)))
      tight.push({a:x, b:y, gap:gap});
  });
  var free = Math.max(0, span - busy - move);
  var ratio = span > 0 ? free / span : 1;
  var level = span < 60 ? 'none' : ratio < 0.1 ? 'tight' : ratio < 0.25 ? 'normal' : 'easy';
  return {start:start, end:end, span:span, busy:busy, move:move, free:free, ratio:ratio, level:level, tight:tight, unknown:unknown};
}
var YUTORI_LABEL = {tight:'詰まり気味', normal:'ふつう', easy:'ゆったり', none:'予定が少ない'};
function minLabel(m){ var h = Math.floor(m / 60), r = m % 60; return (h ? h + '時間' : '') + (r || !h ? r + '分' : ''); }
function yutoriBar(t, d){
  var L = dayLoad(t, d); if (!L || L.span < 60) return '';
  var p = function(v){ return (v / L.span * 100).toFixed(1); };
  var txt = 'ゆとり ' + Math.round(L.ratio * 100) + '%（' + YUTORI_LABEL[L.level] + '）';
  var detail = tm(String(Math.floor(L.start / 60)).padStart(2, '0') + ':' + String(L.start % 60).padStart(2, '0')) + '〜' + tm(String(Math.floor(L.end / 60)).padStart(2, '0') + ':' + String(L.end % 60).padStart(2, '0')) +
    ' のうち、予定 ' + minLabel(L.busy) + '・移動 ' + minLabel(L.move) + '・空き ' + minLabel(L.free) + (L.unknown ? '（終わりの時刻がない予定が ' + L.unknown + NB + '件）' : '');
  return '<div class="yutori yutori--' + L.level + '">' +
    '<div class="yutori__head"><span class="yutori__label">' + (L.level === 'tight' ? icon('status-warning') : '') + txt + '</span><span class="yutori__detail">' + esc(detail) + '</span></div>' +
    '<div class="yutori__bar" role="img" aria-label="' + esc(txt + '。' + detail) + '">' +
      '<span class="yutori__seg yutori__seg--busy" style="width:' + p(L.busy) + '%"></span>' +
      '<span class="yutori__seg yutori__seg--move ln" data-line="rail" style="width:' + p(L.move) + '%"></span>' +
      '<span class="yutori__seg yutori__seg--free" style="width:' + p(L.free) + '%"></span></div>' +
    '<div class="yutori__legend" aria-hidden="true"><span><i class="yutori__sw yutori__seg--busy"></i>予定</span><span><i class="yutori__sw yutori__seg--move ln" data-line="rail"></i>移動</span><span><i class="yutori__sw yutori__seg--free"></i>空き</span></div></div>';
}
