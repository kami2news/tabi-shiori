/* ---------- 予定のドラッグ（マウス・指） ----------
   並べ替えのときに出るつまみを押さえて運ぶ。同じ日の中なら落とした位置へ、別の日の欄なら その日へ移す。
   キーボードでは、つまみの横の矢印ボタンで同じことができる。Esc で取りやめ。 */
var drag = null;
function dragTarget(x, y){
  var el = document.elementFromPoint(x, y); if (!el) return null;
  var sec = el.closest('section[id^="sec-day-"]'); if (!sec) return null;
  var day = parseInt(sec.id.slice(8), 10), row = el.closest('.etl-row'), before = null;
  if (day === drag.it.day) {
    var rows = $$('.etl-row', sec).filter(function(r){ return r.querySelector('[data-drag]'); });
    for (var i = 0; i < rows.length; i++) { var b = rows[i].getBoundingClientRect(); if (y < b.top + b.height / 2) { before = rows[i]; break; } }
    return {day:day, sec:sec, before:before, rows:rows};
  }
  return {day:day, sec:sec, row:row};
}
function dragPaint(tg){
  $$('.drop-line, .drop-day').forEach(function(e){ if (e.classList.contains('drop-line')) e.remove(); else e.classList.remove('drop-day'); });
  if (!tg) return;
  if (tg.day === drag.it.day) {
    var line = document.createElement('li'); line.className = 'drop-line'; line.setAttribute('aria-hidden', 'true');
    var list = $('.etl', tg.sec); if (!list) return;
    if (tg.before) list.insertBefore(line, tg.before); else { var rs = tg.rows; if (rs.length) rs[rs.length - 1].after(line); }
  } else tg.sec.classList.add('drop-day');
}
document.addEventListener('pointerdown', function(e){
  var h = e.target.closest('[data-drag]'); if (!h || e.button > 0) return;
  var t = trip(); if (!t) return;
  var it = t.items.filter(function(x){ return x.id === h.dataset.drag; })[0]; if (!it) return;
  e.preventDefault();
  var row = h.closest('.etl-row'), r = row.getBoundingClientRect();
  var ghost = row.cloneNode(true); ghost.classList.add('drag-ghost'); ghost.removeAttribute('id');
  $$('[id]', ghost).forEach(function(n){ n.removeAttribute('id'); });
  ghost.style.width = r.width + 'px'; ghost.style.left = r.left + 'px'; ghost.style.top = r.top + 'px';
  document.body.appendChild(ghost); row.classList.add('is-dragging');
  drag = {it:it, t:t, row:row, ghost:ghost, dy:e.clientY - r.top, x:e.clientX, y:e.clientY, id:e.pointerId, tg:null};
  try { h.setPointerCapture(e.pointerId); } catch(err){}
  document.documentElement.classList.add('is-drag');
});
document.addEventListener('pointermove', function(e){
  if (!drag || e.pointerId !== drag.id) return;
  drag.x = e.clientX; drag.y = e.clientY;
  drag.ghost.style.top = (e.clientY - drag.dy) + 'px';
  drag.tg = dragTarget(e.clientX, e.clientY); dragPaint(drag.tg);
  var edge = 64, vh = window.innerHeight;
  if (e.clientY < edge + 48) window.scrollBy(0, -12); else if (e.clientY > vh - edge) window.scrollBy(0, 12);
});
function dragEnd(apply){
  if (!drag) return;
  var d = drag; drag = null;
  d.ghost.remove(); d.row.classList.remove('is-dragging'); dragPaint(null);
  document.documentElement.classList.remove('is-drag');
  if (!apply || !d.tg) return;
  var t = d.t, it = d.it, tg = d.tg;
  if (tg.day !== it.day) {
    it.day = tg.day;
    if (!it.start) { var keys = t.items.filter(function(x){ return x.day === tg.day && x !== it; }).map(sortKey); it.slot = (keys.length ? Math.max.apply(null, keys) : 0) + 1; }
    commit(); focusAfter = '#item-' + it.id; render();
    toast('「' + it.title + '」を ' + tg.day + NB + '日目に移しました。' + (it.start ? '時刻（' + tm(it.start) + '）はそのままです。' : ''), {action:'元に戻す', onAction:function(){ histGo(-1); }});
    return;
  }
  var list = sortItems(t.items.filter(function(x){ return x.day === it.day; }));
  var from = list.indexOf(it), to = tg.before ? list.indexOf(t.items.filter(function(x){ return x.id === tg.before.querySelector('[data-drag]').dataset.drag; })[0]) : list.length;
  if (to > from) to -= 1;
  if (to === from || from < 0) return;
  var dir = to > from ? 1 : -1, n = Math.abs(to - from);
  for (var i = 0; i < n; i++) if (!moveItemCore(t, it, dir)) break;
  commit(); focusAfter = '#mv-up-' + it.id; render();
  if (!$(focusAfter) || $(focusAfter).disabled) { var o = $('#mv-down-' + it.id); if (o) o.focus(); }
}
document.addEventListener('pointerup', function(e){ if (drag && e.pointerId === drag.id) dragEnd(true); });
document.addEventListener('pointercancel', function(){ dragEnd(false); });
document.addEventListener('keydown', function(e){ if (drag && e.key === 'Escape') { e.preventDefault(); dragEnd(false); } });
