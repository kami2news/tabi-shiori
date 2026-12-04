/* ---------- 検索: すべての旅の中身を横断して探す ---------- */
/* ひらがなとカタカナ、全角と半角、大文字と小文字を同じとみなす */
function normText(s){
  return String(s == null ? '' : s).normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0x60); });
}
/* 一致した部分に印を付けて返す（文字はすべてエスケープする） */
function markHit(text, q){
  text = String(text || ''); if (!q) return esc(text);
  var nt = normText(text), parts = [], pos = 0;
  if (nt.length !== text.length) { var i0 = nt.indexOf(q); return i0 < 0 ? esc(text) : '<mark>' + esc(text) + '</mark>'; }
  for (var i = nt.indexOf(q); i >= 0; i = nt.indexOf(q, pos)) {
    parts.push(esc(text.slice(pos, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>');
    pos = i + q.length;
  }
  parts.push(esc(text.slice(pos)));
  return parts.join('');
}
var SEARCH_KINDS = [
  {key:'items', label:'予定', tab:'schedule', act:'edit-item', icon:'calendar', fields:['title','place','memo','service','from','to','seat'],
    title:function(x){ return x.title; }, sub:function(t, x){ return dayLabel(t, x.day) + (x.start ? ' ' + tm(x.start) : '') + (x.place ? ' · ' + x.place : ''); }},
  {key:'wishes', label:'行きたい所', tab:'wish', act:'edit-wish', icon:'location', fields:['name','place','note'], title:function(x){ return x.name; }, sub:function(t, x){ return [x.place, x.note].filter(Boolean).join(' · '); }},
  {key:'packing', label:'持ち物', tab:'packing', act:'pack-edit', icon:'task-list', fields:['name','group','owner'], title:function(x){ return x.name; }, sub:function(t, x){ return x.group + (x.done ? ' · 準備済み' : ' · まだ'); }},
  {key:'souvenirs', label:'お土産', tab:'packing', act:'edit-souv', icon:'cart', fields:['to','what'], title:function(x){ return (x.to ? x.to + '：' : '') + x.what; }, sub:function(t, x){ return x.done ? '買った' : 'まだ'; }},
  {key:'stays', label:'宿', tab:'stay', act:'edit-stay', icon:'building', fields:['name','address','rooms','memo'], title:function(x){ return x.name; }, sub:function(t, x){ return [stayNights(t, x), x.address].filter(Boolean).join(' · '); }},
  {key:'contacts', label:'連絡先', tab:'stay', act:'edit-contact', icon:'phone', fields:['name','phone','note'], title:function(x){ return x.name; }, sub:function(t, x){ return [x.phone, x.note].filter(Boolean).join(' · '); }},
  {key:'notes', label:'メモ', tab:'notes', act:'edit-note', icon:'note', fields:['title','body'], title:function(x){ return x.title || 'メモ'; }, sub:function(t, x){ return (x.body || '').split('\n')[0]; }},
  {key:'rules', label:'きまり', tab:'notes', act:'edit-rule', icon:'task-list', fields:['text'], title:function(x){ return x.text; }, sub:function(){ return ''; }},
  {key:'troubles', label:'困ったとき', tab:'notes', act:'edit-trouble', icon:'status-warning', fields:['case','action'], title:function(x){ return x.case; }, sub:function(t, x){ return x.action || ''; }},
  {key:'members', label:'参加する人', tab:'info', act:'edit-member', icon:'person', fields:['name','role','note'], title:function(x){ return x.name; }, sub:function(t, x){ return [x.role, x.note].filter(Boolean).join(' · '); }}
];
function runSearch(qRaw){
  var words = normText(qRaw).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  var out = [];
  data.trips.forEach(function(t){
    var tripText = normText([t.title, t.destination, t.theme].join(' '));
    if (words.every(function(w){ return tripText.indexOf(w) >= 0; })) out.push({trip:t, kind:null, rec:null});
    SEARCH_KINDS.forEach(function(k){
      (t[k.key] || []).forEach(function(x){
        var txt = normText(k.fields.map(function(f){ return x[f] || ''; }).join(' '));
        if (words.every(function(w){ return txt.indexOf(w) >= 0; })) out.push({trip:t, kind:k, rec:x});
      });
    });
  });
  return out;
}
function searchResultsHtml(q){
  var res = runSearch(q), w = normText(q).split(/\s+/).filter(Boolean)[0] || '';
  if (!q.trim()) return '<p class="empty-row">予定の名前、場所、持ち物、メモ、連絡先などを、すべての旅から探します。ひらがなとカタカナは区別しません。空白で区切ると、すべての言葉を含むものを探します。</p>';
  if (!res.length) return '<p class="empty-row">「' + esc(q) + '」に当てはまるものは見つかりませんでした。言葉を短くするか、別の言い方で探してください。</p>';
  var byTrip = [], seen = {};
  res.forEach(function(r){ if (!seen[r.trip.id]) { seen[r.trip.id] = []; byTrip.push(r.trip); } seen[r.trip.id].push(r); });
  return '<p class="sec-note" role="status">' + res.length + NB + '件 見つかりました</p>' + byTrip.map(function(t){
    return '<section class="sec">' + secHead(esc(t.title || '名前のない旅'), {sub:esc(tripRange(t)), count:seen[t.id].length + NB + '件'}) +
      '<ul class="km1-list km1-list--dividers">' + seen[t.id].map(function(r){
        if (!r.kind) return '<li class="km1-li"><a class="km1-li__primary" href="#trip-' + esc(t.id) + '"><span class="km1-li__lead">' + icon('map') + '</span><span class="km1-li__text"><span class="km1-li__title">' + markHit(t.title || '名前のない旅', w) + badge('旅') + '</span><span class="km1-li__desc">' + markHit([t.destination, t.theme].filter(Boolean).join(' · '), w) + '</span></span></a></li>';
        return '<li class="km1-li"><button type="button" class="km1-li__primary" data-act="open-ref" data-trip="' + esc(t.id) + '" data-kind="' + r.kind.key + '" data-id="' + esc(r.rec.id) + '">' +
          '<span class="km1-li__lead">' + icon(r.kind.icon) + '</span><span class="km1-li__text"><span class="km1-li__title"><span>' + markHit(r.kind.title(r.rec), w) + '</span>' + badge(r.kind.label) + '</span>' +
          '<span class="km1-li__desc">' + markHit(r.kind.sub(t, r.rec), w) + '</span></span></button></li>';
      }).join('') + '</ul></section>';
  }).join('');
}
function renderSearch(){
  return '<div class="main__inner"><a class="km1-btn km1-btn--subtle back" href="#">' + icon('chevron-left') + '旅の一覧</a>' +
    '<div class="trip-head"><h1 class="trip-head__title">検索</h1></div>' +
    '<form class="search-box" role="search" data-form="search"><label class="sr" for="search-q">すべての旅から探す</label>' + icon('search') +
    '<input type="search" class="km1-input" id="search-q" value="' + esc(ui.q || '') + '" aria-describedby="search-hint" autocomplete="off" enterkeyhint="search"></form>' +
    '<p class="field-hint" id="search-hint">例：新幹線、カメラ、ホテル</p>' +
    '<div id="search-results">' + searchResultsHtml(ui.q || '') + '</div></div>';
}
/* 結果から開く: その旅のタブへ移り、項目の編集を開く */
function openRef(tripId, kindKey, id){
  var k = null; SEARCH_KINDS.forEach(function(x){ if (x.key === kindKey) k = x; });
  var t = find(data.trips, tripId); if (!k || !t) return;
  var rec = find(t[kindKey], id); if (!rec) return;
  if (kindKey === 'items') { ui.schedView = 'day'; ui.reorderDay = null; }
  go('#trip-' + t.id + '-' + k.tab);
  setTimeout(function(){
    var el = document.querySelector('[data-act="' + k.act + '"][data-id="' + id + '"]');
    if (el) { el.scrollIntoView({block:'center'}); el.focus(); el.click(); }
  }, 0);
}
