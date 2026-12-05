/* ---------- 気になる所のボード ----------
   行きたい所を写真つきのカードで並べ、ハート（だれが行きたいか）で相談し、「日程へ」で日を選ぶとその日に入る。
   写真は候補から入れたときだけ付く（Wikimedia Commons の写真で、作者とライセンスが分かるものだけ。カードにも作者を出す）。
   写真がない所は、種類の模様（KM1 の分類の模様）を大きく敷いて、空白の箱にしない。 */
function bigThumb(src){ return String(src || '').replace(/\/(\d{2,3})px-/, '/500px-'); }
function wishCat(w){ return w.cat && CATS.some(function(c){ return c.id === w.cat; }) ? w.cat : 'sight'; }
function wishArt(w, cls){
  var c = cat(wishCat(w));
  if (w.photo && w.photo.src && w.photo.credit) return '<span class="' + cls + ' has-photo"><img src="' + esc(bigThumb(w.photo.src)) + '" alt="" loading="lazy" decoding="async"></span>';
  return '<span class="' + cls + ' km1-pat" data-pattern="' + c.pattern + '" style="--km1-cat:var(--cat-' + c.color + ')" aria-hidden="true"><span class="wcard__ico">' + icon(w.rainy ? 'building' : 'location') + '</span></span>';
}
function likeCount(w){ return Object.keys(w.likes || {}).filter(function(k){ return w.likes[k]; }).length; }
function likesRow(t, w){
  var ps = packPeople(t);
  if (store.readOnly) return likeCount(w) ? '<span class="wcard__likes-n">' + icon('heart') + likeCount(w) + '</span>' : '';
  if (ps.length < 2) {
    var on = !!(w.likes && w.likes.me);
    return '<button type="button" class="wlike' + (on ? ' is-on' : '') + '" data-act="wish-like" data-id="' + esc(w.id) + '" data-m="me" aria-pressed="' + on + '">' + icon('heart') + '<span class="sr">「' + esc(w.name) + '」に</span>行きたい</button>';
  }
  return '<span class="wlikes" role="group" aria-label="「' + esc(w.name) + '」にだれが行きたいか">' + ps.map(function(m){
    var on = !!(w.likes && w.likes[m.id]);
    return '<button type="button" class="wlike wlike--m' + (on ? ' is-on' : '') + '" data-act="wish-like" data-id="' + esc(w.id) + '" data-m="' + esc(m.id) + '" aria-pressed="' + on + '" title="' + esc(m.name) + '">' + (on ? icon('heart') : '') + '<span>' + esc(m.name.slice(0, 3)) + '</span><span class="sr">が行きたい</span></button>';
  }).join('') + '</span>';
}
function dayPicker(t, w){
  var h = '<div class="wpick" role="group" aria-label="「' + esc(w.name) + '」を入れる日">';
  for (var d = 1; d <= t.days; d++) {
    var n = t.items.filter(function(x){ return x.day === d && x.cat !== 'move'; }).length, dt = dayDate(t, d);
    h += '<button type="button" class="wpick__day" data-act="wish-to-day" data-id="' + esc(w.id) + '" data-day="' + d + '" style="--day-c:' + dayStyle(d).v + '"><b>' + d + NB + '日目</b><span>' + (dt ? md(dt) : '') + ' · ' + n + NB + '件</span></button>';
  }
  return h + '</div>';
}
function wishCard(t, w){
  var c = cat(wishCat(w)), n = likeCount(w), pick = ui.pickWish === w.id;
  var meta = [c.label, w.rainy ? '雨の日も行ける' : '', w.place && w.place !== w.name ? w.place : ''].filter(Boolean).join(' · ');
  return '<li class="wcard' + (n ? ' is-liked' : '') + '" id="wcard-' + esc(w.id) + '">' + wishArt(w, 'wcard__art') +
    (n && packPeople(t).length >= 2 ? '<span class="wcard__badge">' + icon('heart') + n + '</span>' : '') +
    '<div class="wcard__body"><button type="button" class="wcard__name" data-act="edit-wish" data-id="' + esc(w.id) + '" id="wish-' + esc(w.id) + '">' + esc(w.name) + '<span class="sr">（開いて直す）</span></button>' +
    (meta ? '<p class="wcard__meta">' + esc(meta) + '</p>' : '') + (w.note ? '<p class="wcard__note">' + esc(w.note) + '</p>' : '') +
    (w.photo && w.photo.credit ? '<p class="wcard__credit">写真：<a href="' + esc(w.photo.credit.page) + '" target="_blank" rel="noopener">' + esc(String(w.photo.credit.artist).slice(0, 30)) + '</a>（' + esc(w.photo.credit.license) + '）</p>' : '') +
    '<div class="wcard__foot">' + likesRow(t, w) + (store.readOnly ? '' : '<button type="button" class="km1-btn km1-btn--sm' + (pick ? ' km1-btn--primary' : '') + ' wcard__go" data-act="wish-pick" data-id="' + esc(w.id) + '" aria-expanded="' + pick + '" id="wish-pick-' + esc(w.id) + '">' + icon('calendar') + '日程へ<span class="sr">（「' + esc(w.name) + '」）</span></button>') + '</div>' +
    (pick ? dayPicker(t, w) : '') + '</div></li>';
}
function boardSection(t){
  var open = t.wishes.filter(function(w){ return !w.day; });
  open.sort(function(a, b){ return likeCount(b) - likeCount(a); });
  var h = '<section class="sec" aria-labelledby="board-title">' + secHead('気になる所', {id:'board-title', count:open.length + NB + '件', end:store.readOnly ? '' : (t.destination && draftDays(t).length ? '<button type="button" class="km1-btn km1-btn--sm" data-act="draft">' + icon('sparkle') + 'おまかせで下書き</button>' : '') + addBtn('add-wish', '自分で足す', 'add-wish')});
  h += '<p class="sec-note">' + (packPeople(t).length >= 2 ? '名前を押すと「行きたい」の ' + heartIc() + ' が付きます。' + heartIc() + ' の多い順に並びます。' : '' + heartIc() + ' で印を付けておくと、上に並びます。') + '「日程へ」で日を選ぶと、その日の空いている時間に入ります。下の「見つける」から集めることもできます。</p>';
  h += open.length ? '<ul class="wboard">' + open.map(function(w){ return wishCard(t, w); }).join('') + '</ul>'
    : '<div class="wboard-empty">' + icon('sparkle') + '<p>まだありません。下の「見つける」で写真を見ながら ' + heartIc() + ' を押すと、ここに集まります。</p></div>';
  return h + '</section>';
}
/* 候補のカード（見つける） */
/* 地図データの営業時間（opening_hours の書き方）を、読める日本語に直す。細かい書き方はそのまま残す */
function hoursJa(h){
  var D = {Mo:'月', Tu:'火', We:'水', Th:'木', Fr:'金', Sa:'土', Su:'日', PH:'祝'};
  var out = String(h || '').replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, function(m){ return D[m]; }).replace(/\boff\b|\bclosed\b/gi, '休み')
    .replace(/24\/7/, '24 時間').replace(/\s*;\s*/g, '、').replace(/\s*,\s*/g, '・').replace(/([月火水木金土日祝])-([月火水木金土日祝])/g, '$1〜$2').replace(/(\d{2}:\d{2})-(\d{2}:\d{2})/g, '$1〜$2');
  return out.length > 60 ? out.slice(0, 58) + '…' : out;
}
function spotCard(t, s, i){
  var c = cat('sight'), type = SPOT_TYPES.filter(function(x){ return x.id === s.type; })[0].label;
  var art = s.img && s.credit ? '<span class="wcard__art has-photo"><img src="' + esc(bigThumb(s.img)) + '" alt="" loading="lazy" decoding="async"></span>'
    : '<span class="wcard__art km1-pat" data-pattern="' + c.pattern + '" style="--km1-cat:var(--cat-' + c.color + ')" aria-hidden="true"><span class="wcard__ico">' + icon(s.indoor ? 'building' : 'location') + '</span></span>';
  return '<li class="wcard wcard--cand' + (s.have ? ' is-liked' : '') + '">' + art +
    '<button type="button" class="wheart' + (s.have ? ' is-on' : '') + '" data-act="cand-wish" data-name="' + esc(s.name) + '" id="cand-wish-' + i + '" aria-pressed="' + !!s.have + '">' + icon('heart') + '<span class="sr">「' + esc(s.name) + '」を気になる所に' + (s.have ? '入れています（押すと外す）' : '入れる') + '</span></button>' +
    '<div class="wcard__body"><p class="wcard__title">' + esc(s.name) + '</p>' +
    '<p class="wcard__meta">' + esc([type, kmLabel(s.km), s.indoor ? '屋内' : ''].filter(Boolean).join(' · ')) + '</p>' +
    ((s.heritage || []).length ? '<p class="wcard__tags">' + s.heritage.slice(0, 2).map(function(x){ return '<span class="km1-badge km1-badge--outline">' + esc(x) + '</span>'; }).join('') + '</p>' : '') +
    (s.desc ? '<p class="wcard__note">' + esc(s.desc) + '</p>' : '') +
    (s.hours ? '<p class="wcard__hours">' + icon('clock') + '<span><span class="sr">営業時間の目安：</span>' + esc(hoursJa(s.hours)) + '<span class="wcard__hint">（地図データ。公式で確かめる）</span></span></p>' : '') +
    '<p class="wcard__credit">' + [s.wiki ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">Wikipedia</a>' : '', s.osmUrl ? '<a href="' + esc(s.osmUrl) + '" target="_blank" rel="noopener">地図データ<span class="sr">（OpenStreetMap の「' + esc(s.name) + '」）</span></a>' : '',
      s.web ? '<a href="' + esc(s.web) + '" target="_blank" rel="noopener">公式サイト<span class="sr">（' + esc(s.name) + '）</span></a>' : ''].filter(Boolean).join(' · ') +
    (s.credit ? ' · 写真：<a href="' + esc(s.credit.page) + '" target="_blank" rel="noopener">' + esc(s.credit.artist.slice(0, 24)) + '</a>（' + esc(s.credit.license) + '）' : '') + '</p></div></li>';
}
/* 気になる所を日程の日に入れる。9 時〜20 時のうち、入る長さの空きがいちばん早い所に 30 分単位で入れる（なければ時刻なし） */
function freeSlot(t, d, dur){
  var busy = t.items.filter(function(x){ return x.day === d && x.start; }).map(function(x){ var a = minutesOf(x.start); return [a, x.end ? minutesOf(x.end) : a + 60]; }).sort(function(a, b){ return a[0] - b[0]; });
  for (var st = 540; st + dur <= 1200; st += 30) {
    if (!busy.some(function(b){ return st < b[1] && st + dur > b[0]; })) return st;
  }
  return null;
}
function wishToDay(t, w, d){
  var cid = wishCat(w), dur = cid === 'food' ? 60 : 90, st = freeSlot(t, d, dur);
  var hhmm = function(m){ return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  var it = {id:uid(), day:d, title:w.name, place:w.place || w.name, cat:cid, memo:w.note || '', url:w.url || '', source:w.source || '', cost:'', costUnit:'person'};
  if (st != null) { it.start = hhmm(st); it.end = hhmm(st + dur); }
  if (w.lat != null) { it.lat = w.lat; it.lng = w.lng; it.geoQ = geoQuery(t, it); }
  if (w.photo) it.photo = w.photo;
  if (likeCount(w)) it.likes = likeCount(w);
  if (w.refs) it.refs = w.refs;
  t.items.push(it);
  w.day = d; ui.pickWish = null;
  histBreak(); commit(); render();
  var c = document.getElementById('board-title'); if (c) { c.tabIndex = -1; c.focus(); }
  toast('「' + w.name + '」を ' + d + NB + '日目' + (it.start ? 'の ' + tm(it.start) : '') + 'に入れました。', {kind:'success', action:'元に戻す', onAction:function(){ histGo(-1); }});
}
/* その日の顔：写真のある予定を 3 つまで、見出しに小さく並べる */
function dayFaces(t, d){
  var ph = t.items.filter(function(x){ return x.day === d && x.photo && x.photo.src && x.photo.credit; }).slice(0, 3);
  return ph.length ? '<span class="day-faces" aria-hidden="true">' + ph.map(function(x){ return '<img src="' + esc(x.photo.src) + '" alt="" loading="lazy">'; }).join('') + '</span>' : '';
}
