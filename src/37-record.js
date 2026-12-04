/* ---------- 旅の記録・アルバム ----------
   日ごとに天気・日記・写真を残し、しおりの「旅の記録」のページに刷り込む。
   写真はこの端末のブラウザの中（IndexedDB）だけに置く。読み込むときに長い辺 1600 px の JPEG に作り直すので、
   撮影場所などの写真の情報（Exif）は残らない。書き出し・共有リンクには写真を入れない。 */
var REC_WX = [['', '書かない'], ['sunny', '晴れ'], ['cloudy', 'くもり'], ['rain', '雨'], ['snow', '雪']];
var REC_WX_ICON = {sunny:'weather-sunny', cloudy:'weather-cloudy', rain:'weather-rain', snow:'weather-snow'};
function recDay(t, d){ var k = String(d); if (!t.record.days[k]) t.record.days[k] = {weather:'', text:'', photos:[]}; return t.record.days[k]; }
function recHas(t){ return !!(t.record.review || t.record.next) || Object.keys(t.record.days).some(function(k){ var r = t.record.days[k]; return +k <= t.days && (r.text || r.weather || r.photos.length); }); }

/* 写真の置き場所 */
var photoDbP = null, photoUrls = {};
function photoDb(){
  if (!photoDbP) photoDbP = new Promise(function(ok, ng){
    try {
      var r = indexedDB.open('tabi-shiori-photos', 1);
      r.onupgradeneeded = function(){ r.result.createObjectStore('photos'); };
      r.onsuccess = function(){ ok(r.result); };
      r.onerror = function(){ ng(r.error); };
    } catch(e){ ng(e); }
  });
  return photoDbP;
}
function photoTx(mode, fn){
  return photoDb().then(function(db){ return new Promise(function(ok, ng){
    var tx = db.transaction('photos', mode), st = tx.objectStore('photos'), out = fn(st);
    tx.oncomplete = function(){ ok(out && 'result' in out ? out.result : undefined); };
    tx.onerror = tx.onabort = function(){ ng(tx.error); };
  }); });
}
function photoPut(id, blob){ return photoTx('readwrite', function(st){ st.put(blob, id); }); }
function photoGet(id){ return photoTx('readonly', function(st){ return st.get(id); }); }
/* どの旅にも使われていない写真を消す（起動のときに 1 回。元に戻すの履歴は起動のたびに空になるので、ここで消しても困らない） */
function photoSweep(){
  var used = {};
  data.trips.forEach(function(t){ Object.keys(t.record.days).forEach(function(k){ t.record.days[k].photos.forEach(function(p){ used[p.id] = 1; }); }); });
  photoDb().then(function(db){
    var tx = db.transaction('photos', 'readwrite'), st = tx.objectStore('photos'), req = st.openKeyCursor ? st.openKeyCursor() : st.openCursor();
    req.onsuccess = function(){ var c = req.result; if (!c) return; if (!used[c.key]) st.delete(c.key); c.continue(); };
  }).catch(function(){});
}
function hydratePhotos(root){
  $$('img[data-photo]', root).forEach(function(img){
    var id = img.dataset.photo;
    if (photoUrls[id]) { img.src = photoUrls[id]; return; }
    photoGet(id).then(function(b){
      if (b) { photoUrls[id] = photoUrls[id] || URL.createObjectURL(b); img.src = photoUrls[id]; }
      else { var box = img.closest('[data-photo-box]'); if (box) box.classList.add('is-missing'); img.alt = 'この端末にない写真'; }
    }).catch(function(){});
  });
}
/* 長い辺 1600 px の JPEG に作り直す（Exif は落ちる） */
function shrinkPhoto(file){
  var load = window.createImageBitmap ? createImageBitmap(file, {imageOrientation:'from-image'}).catch(function(){ return createImageBitmap(file); }) :
    new Promise(function(ok, ng){ var u = URL.createObjectURL(file), im = new Image(); im.onload = function(){ ok(im); }; im.onerror = ng; im.src = u; });
  return load.then(function(bm){
    var w = bm.width, h = bm.height, s = Math.min(1, 1600 / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.round(w * s); c.height = Math.round(h * s);
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    return new Promise(function(ok, ng){ c.toBlob(function(b){ b ? ok({blob:b, w:c.width, h:c.height}) : ng(new Error('blob')); }, 'image/jpeg', 0.82); });
  });
}
function addPhotos(t, d, files){
  files = Array.prototype.slice.call(files || []).filter(function(f){ return /^image\//.test(f.type); });
  if (!files.length) return;
  var day = recDay(t, d), room = 24 - day.photos.length;
  if (room <= 0) { toast('1 日に入れられる写真は 24 枚までです。', {kind:'warning'}); return; }
  if (files.length > room) { toast('1 日 24 枚までなので、はじめの ' + room + NB + '枚を入れます。', {kind:'warning'}); files = files.slice(0, room); }
  photoDb().then(function(){ addPhotosGo(t, d, day, files); }, function(){
    toast('この画面では写真を保存できません（ブラウザの保存領域が使えません）。https://kami2news.github.io/tabi-shiori/ で開くと入れられます。', {kind:'danger'});
  });
}
function addPhotosGo(t, d, day, files){
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function(){});
  ui.recBusy = {day:d, n:files.length, i:0}; refreshRecord();
  var added = 0, i = 0;
  var next = function(){
    if (i >= files.length) {
      ui.recBusy = null; histBreak(); commit(); render();
      var b = document.getElementById('rec-add-' + d); if (b) b.focus();
      toast(added ? d + NB + '日目に写真を ' + added + NB + '枚入れました。' + (added < files.length ? '読み込めなかった写真がありました。' : '') : '写真を読み込めませんでした。JPEG か PNG を選びます。', {kind:added ? 'success' : 'danger'});
      return;
    }
    var f = files[i++];
    shrinkPhoto(f).then(function(r){
      var id = 'ph' + uid();
      return photoPut(id, r.blob).then(function(){ photoUrls[id] = URL.createObjectURL(r.blob); day.photos.push({id:id, cap:'', w:r.w, h:r.h}); added++; });
    }).catch(function(){}).then(function(){ ui.recBusy.i = i; refreshRecord(); next(); });
  };
  next();
}
function refreshRecord(){
  var el = document.getElementById('rec-busy'), b = ui.recBusy;
  if (el) el.innerHTML = b ? candBusy(b.day + NB + '日目の写真を入れています（' + b.i + ' / ' + b.n + '）', '小さくして、写真の情報（撮影場所など）を外してから、この端末に保存します。1 枚 1 秒ほどです。') : '';
}

function panelRecord(t){
  var h = '<section class="sec">' + secHead('旅の記録', {sub:'行ったところ・天気・写真を日ごとに残す'}) +
    '<div class="km1-alert km1-alert--info"><span class="km1-alert__icon">' + icon('status-info') + '</span><div class="km1-alert__body"><p class="km1-alert__text">' +
    '写真は、この端末のブラウザの中だけに保存します（撮影場所などの情報は外し、小さくして保存）。書き出したファイルや共有リンクには写真は入りません。しおりの「旅の記録」のページに、日記と写真が刷り込まれます。</p></div></div>' +
    '<div id="rec-busy" aria-live="polite"></div></section>';
  for (var d = 1; d <= t.days; d++) {
    var r = recDay(t, d), dt = dayDate(t, d), wx = REC_WX.filter(function(x){ return x[0] === r.weather; })[0];
    h += '<section class="sec rec-day" aria-labelledby="rec-h-' + d + '">' + secHead(d + NB + '日目', {id:'rec-h-' + d, sub:dt ? md(dt) : '', count:r.photos.length ? r.photos.length + NB + '枚' : null,
      end:(store.readOnly ? '' : '<button type="button" class="km1-btn km1-btn--sm" data-act="rec-edit" data-day="' + d + '" id="rec-edit-' + d + '">' + icon('edit') + (r.text || r.weather ? '日記を直す' : '日記を書く') + '<span class="sr">（' + d + NB + '日目）</span></button>' +
        '<button type="button" class="km1-btn km1-btn--sm" data-act="rec-add" data-day="' + d + '" id="rec-add-' + d + '">' + icon('image') + '写真を入れる<span class="sr">（' + d + NB + '日目）</span></button>')});
    if (r.weather || r.text) h += '<div class="rec-text">' + (r.weather ? '<p class="rec-wx">' + icon(REC_WX_ICON[r.weather]) + esc(wx ? wx[1] : '') + '</p>' : '') + (r.text ? '<p class="rec-body">' + esc(r.text) + '</p>' : '') + '</div>';
    if (r.photos.length) h += '<ul class="rec-photos" aria-label="' + d + NB + '日目の写真">' + r.photos.map(function(p, i){
      return '<li class="rec-ph" data-photo-box><button type="button" class="rec-ph__btn" data-act="rec-photo" data-day="' + d + '" data-id="' + esc(p.id) + '" id="rec-ph-' + esc(p.id) + '"><img data-photo="' + esc(p.id) + '" alt="' + esc(p.cap || d + NB + '日目の写真 ' + (i + 1)) + '" width="' + (p.w || 4) + '" height="' + (p.h || 3) + '"><span class="sr">（説明を書く・外す）</span></button>' +
        (p.cap ? '<p class="rec-ph__cap">' + esc(p.cap) + '</p>' : '') + '</li>';
    }).join('') + '</ul>';
    if (!r.weather && !r.text && !r.photos.length) h += emptyRow('旅のあとに、行ったところやよかったこと、写真を残せます。');
    h += '</section>';
  }
  h += '<section class="sec">' + secHead('残す・引き継ぐ') + '<div class="rec-tools"><a class="km1-btn" href="#photobook-' + esc(t.id) + '">' + icon('book') + 'フォトブックにして印刷</a>' +
    (store.readOnly ? '' : '<button type="button" class="km1-btn" data-act="carry" id="carry">' + icon('copy') + '次の旅のひな形にする</button>') + '</div>' +
    '<p class="sec-note">フォトブックは、写真を大きく並べた A5・A4 のページです。ひな形は、参加する人・持ち物・きまりなどを引き継いだ新しい旅をつくります。</p></section>';
  h += '<section class="sec">' + secHead('ふりかえり', {end:store.readOnly ? '' : '<button type="button" class="km1-btn km1-btn--sm" data-act="rec-review" id="rec-review">' + icon('edit') + (t.record.review || t.record.next ? '直す' : '書く') + '</button>'});
  h += t.record.review || t.record.next ? '<dl class="rec-review">' + (t.record.review ? '<dt>いちばんよかったこと</dt><dd>' + esc(t.record.review) + '</dd>' : '') + (t.record.next ? '<dt>次の旅に生かすこと</dt><dd>' + esc(t.record.next) + '</dd>' : '') + '</dl>' : emptyRow('旅全体の感想と、次の旅に生かすこと（持って行けばよかった物、もっと時間がほしかった所など）を残します。');
  return h + '</section><input type="file" accept="image/*" multiple class="sr" id="rec-file" tabindex="-1" aria-hidden="true">';
}
function recDayDialog(t, d){
  var r = recDay(t, d);
  formDialog({value:r, editTitle:d + NB + '日目の日記', fields:[
    {name:'weather', label:'天気', type:'select', options:REC_WX},
    {name:'text', label:'行ったところ・よかったこと', type:'textarea', rows:8, hint:'しおりの「旅の記録」のページに載ります。'}],
    onSave:function(){}, focusOf:function(){ return '#rec-edit-' + d; }});
}
function recReviewDialog(t){
  formDialog({value:t.record, editTitle:'旅のふりかえり', fields:[
    {name:'review', label:'いちばんよかったこと', type:'textarea', rows:4}, {name:'next', label:'次の旅に生かすこと', type:'textarea', rows:4, hint:'例：雨具は折りたたみ傘より上着がよかった。兼六園は朝いちばんが空いていた'}],
    onSave:function(){}, focusOf:function(){ return '#rec-review'; }});
}
function recPhotoDialog(t, d, id){
  var day = recDay(t, d), p = find(day.photos, id); if (!p) return;
  var idx = day.photos.indexOf(p);
  formDialog({value:p, editTitle:d + NB + '日目の写真', deleteLabel:'この写真を外す',
    intro:'<figure class="rec-dlg-ph" data-photo-box><img data-photo="' + esc(p.id) + '" alt=""></figure>',
    fields:[{name:'cap', label:'写真の説明', hint:'例：ひがし茶屋街の朝。読み上げにも使われます'}],
    onSave:function(){}, focusOf:function(){ return '#rec-ph-' + p.id; },
    onDelete:function(){
      day.photos.splice(idx, 1); commit(); render(); focusFirst('#rec-add-' + d);
      toast('写真を外しました。', {action:'元に戻す', onAction:function(){ day.photos.splice(idx, 0, p); commit(); render(); }});
    }});
  setTimeout(function(){ hydratePhotos(document); }, 0);
}
/* しおり：記録があればそれを刷り込み、なければ書き込み欄 */
function bkRecordDay(t, k, P){
  var r = t.record.days[String(k)], kd = dayDate(t, k);
  if (!r || (!r.text && !r.weather && !r.photos.length)) return null;
  var ph = r.photos.slice(0, 4), tall = ph.length > 0;
  var wxs = REC_WX.slice(1).map(function(x){ return (x[0] === r.weather ? '■ ' : '□ ') + x[1]; }).join('　');
  return '<div class="bk-diary bk-diary--done" style="height:' + (tall ? P.fill - 2 : P.half) + 'mm">' + bkH3(k + NB + '日目の記録', kd ? md(kd) : '') +
    '<p class="bk-diary__weather">天気　' + wxs + '</p>' +
    (r.text ? '<p class="bk-pre bk-diary__text">' + esc(r.text) + '</p>' : '') +
    (ph.length ? '<div class="bk-photos bk-photos--' + ph.length + '">' + ph.map(function(p){ return '<figure data-photo-box><img data-photo="' + esc(p.id) + '" alt="' + esc(p.cap || '') + '">' + (p.cap ? '<figcaption>' + esc(p.cap) + '</figcaption>' : '') + '</figure>'; }).join('') + '</div>' : '') +
    (r.photos.length > 4 ? '<p class="bk-note-line">ほかに ' + (r.photos.length - 4) + NB + '枚（しおりには 4 枚まで載せます）</p>' : '') + '</div>';
}
