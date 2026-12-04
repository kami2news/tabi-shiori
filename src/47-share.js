/* ---------- ログインなしの共有リンク ---------- */
/* 旅のデータを縮めてリンクの # 以降に入れる。# 以降はサーバーに送られないので、データはリンクを持つ人の手元だけに渡る */
var SHARE_BASE = 'https://kami2news.github.io/tabi-shiori/';
function b64url(bytes){ var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64url(str){ str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; var s = atob(str), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
function streamBytes(bytes, stream){
  var out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Response(out).arrayBuffer().then(function(b){ return new Uint8Array(b); });
}
function packShare(obj){
  var raw = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream === 'function') return streamBytes(raw, new CompressionStream('deflate-raw')).then(function(b){ return 'z' + b64url(b); });
  return Promise.resolve('j' + b64url(raw));
}
function unpackShare(s){
  try {
    if (s[0] === 'z') {
      if (typeof DecompressionStream !== 'function') return Promise.reject(new Error('old'));
      return streamBytes(unb64url(s.slice(1)), new DecompressionStream('deflate-raw')).then(function(b){ return JSON.parse(new TextDecoder().decode(b)); });
    }
    if (s[0] === 'j') return Promise.resolve(JSON.parse(new TextDecoder().decode(unb64url(s.slice(1)))));
  } catch(e){ return Promise.reject(e); }
  return Promise.reject(new Error('bad'));
}
function shareCopy(t, o){
  var c = clone(t);
  if (!o.photo) delete c.coverPhoto;
  if (!o.money) { c.payments = []; c.expenses = []; c.budgetLimit = 0; c.items.forEach(function(x){ x.cost = 0; }); c.souvenirs.forEach(function(x){ x.budget = 0; }); }
  if (!o.bookno) { c.items.concat(c.stays).forEach(function(x){ x.bookNo = ''; }); }
  if (!o.phones) { c.contacts.forEach(function(x){ x.phone = ''; }); c.stays.forEach(function(x){ x.phone = ''; }); }
  c.packing.forEach(function(x){ x.done = false; });
  delete c.poll; delete c.prep; delete c.ppExp;
  if (!o.record) c.record = {days:{}, review:'', next:''};
  Object.keys((c.record || {}).days || {}).forEach(function(k){ c.record.days[k].photos = []; });
  return {app:'tabi-shiori', share:1, v:SCHEMA, at:new Date().toISOString(), trip:c};
}
function shareBase(){ return !inFrame && /^https:/.test(location.protocol) && /github\.io$/.test(location.hostname) ? location.origin + location.pathname : SHARE_BASE; }
function shareDialog(t){
  var opt = {money:true, phones:false, bookno:false, photo:false, record:false};
  var body = '<p style="margin:0">リンクを開いた人は、ログインもアプリもなしで、この旅をそのまま見て、自分の一覧に入れられます。旅のデータはリンクの中に入るので、どこのサーバーにも残りません。</p>' +
    '<fieldset class="cat-pick"><legend>リンクに入れるもの</legend><div class="share-opts">' +
      '<label class="km1-check"><input type="checkbox" class="km1-check__box" name="money" checked><span>費用・予算・立て替え</span></label>' +
      '<label class="km1-check"><input type="checkbox" class="km1-check__box" name="phones"><span>連絡先と宿の電話番号</span></label>' +
      '<label class="km1-check"><input type="checkbox" class="km1-check__box" name="bookno"><span>予約番号（番号だけで予約を変えられるサイトもあるので、ふつうは入れません）</span></label>' +
      (recHas(t) ? '<label class="km1-check"><input type="checkbox" class="km1-check__box" name="record"><span>旅の記録の文（日記とふりかえり。写真は入りません）</span></label>' : '') +
      (t.coverPhoto ? '<label class="km1-check"><input type="checkbox" class="km1-check__box" name="photo"><span>表紙の写真（リンクがとても長くなります）</span></label>' : '') +
    '</div></fieldset>' +
    '<div class="km1-field"><label class="km1-label" for="share-url">共有リンク</label><textarea class="km1-input km1-textarea share-url" id="share-url" rows="3" readonly aria-describedby="share-url-hint">作っています…</textarea>' +
    '<span class="km1-hint" id="share-url-hint"></span></div>' +
    '<div class="danger-zone" style="margin-top:0"><button type="button" class="km1-btn km1-btn--primary" data-share="copy">' + icon('copy') + 'リンクをコピー</button>' +
    (!inFrame && navigator.share ? '<button type="button" class="km1-btn" data-share="send">' + icon('share') + 'ほかのアプリで送る</button>' : '') + '</div>' +
    '<p class="sec-note" style="margin:0">あとで旅を直したときは、もう一度リンクを作って送ります。受け取った人の手元の旅は、自動では新しくなりません。</p>';
  var url = '';
  openDialog({title:'「' + (t.title || '名前のない旅') + '」を共有', body:body, submitLabel:null, cancelLabel:'閉じる', initialFocus:'[data-share="copy"]',
    onOpen:function(d){
      var make = function(){
        opt.money = d.querySelector('[name=money]').checked; opt.phones = d.querySelector('[name=phones]').checked; opt.bookno = d.querySelector('[name=bookno]').checked;
        var ph = d.querySelector('[name=photo]'); opt.photo = !!(ph && ph.checked);
        var rc = d.querySelector('[name=record]'); opt.record = !!(rc && rc.checked);
        packShare(shareCopy(t, opt)).then(function(s){
          url = shareBase() + '#share=' + s;
          $('#share-url', d).value = url;
          $('#share-url-hint', d).textContent = 'リンクの長さ ' + url.length.toLocaleString('ja-JP') + NB + '文字。' + (url.length > 8000 ? 'とても長いので、SMS では途中で切れることがあります。LINE やメールで送ります。' : 'LINE やメールに貼り付けて送れます。');
        }, function(){ $('#share-url', d).value = ''; $('#share-url-hint', d).textContent = 'リンクを作れませんでした。'; });
      };
      $$('input[type=checkbox]', d).forEach(function(c){ c.addEventListener('change', make); });
      d.querySelector('[data-share="copy"]').addEventListener('click', function(){
        if (!url) return;
        var ta = $('#share-url', d);
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function(){ toast('共有リンクをコピーしました。', {kind:'success'}); }, function(){ ta.select(); toast('自動でコピーできませんでした。選択したリンクを手でコピーしてください。', {kind:'warning'}); });
        else { ta.select(); toast('選択したリンクを手でコピーしてください。', {kind:'warning'}); }
      });
      var sb = d.querySelector('[data-share="send"]');
      if (sb) sb.addEventListener('click', function(){ if (url) navigator.share({title:t.title || '旅のしおり', url:url}).catch(function(){}); });
      make();
    }});
}
/* 受け取った側 */
function renderShared(){
  var s = ui.shared;
  if (!s) return '<div class="main__inner"><p class="empty-row">共有された旅を読み込んでいます…</p></div>';
  if (s.error) return '<div class="main__inner"><div class="km1-alert km1-alert--danger" role="alert"><span class="km1-alert__icon">' + icon('status-error') + '</span><div class="km1-alert__body"><p class="km1-alert__title">共有リンクを読み込めませんでした</p><p class="km1-alert__text">リンクが途中で切れているかもしれません。送った人に、もう一度リンクを送ってもらってください。</p></div></div><p style="margin-top:16px"><a class="km1-btn" href="#">' + icon('chevron-left') + '旅の一覧へ</a></p></div>';
  var t = s.trip, it = itineraryTable(t), names = memberNames(t);
  var same = find(data.trips, t.id);
  return '<div class="main__inner"><div class="trip-head"><p class="trip-head__dates">共有された旅 · ' + esc(tripRange(t, true)) + NB + NB + esc(nightsLabel(t.days)) + '</p>' +
    '<div class="trip-head__row"><div><h1 class="trip-head__title">' + esc(t.title || '名前のない旅') + '</h1><p class="trip-head__sub">' + esc([t.destination, names.length ? names.length + NB + '人（' + names.join('、') + '）' : ''].filter(Boolean).join(' · ')) + '</p></div></div></div>' +
    '<div class="km1-alert km1-alert--info"><span class="km1-alert__icon">' + icon('status-info') + '</span><div class="km1-alert__body"><p class="km1-alert__text">まだ自分の一覧には入っていません。入れると、日程・持ち物・しおりの印刷まで、ふつうの旅と同じように使えます。</p>' +
      '<div class="danger-zone"><button type="button" class="km1-btn km1-btn--primary" data-act="shared-import">' + icon('add') + (same ? '新しい旅として一覧に入れる' : '自分の一覧に入れて開く') + '</button><a class="km1-btn" href="#">入れずに一覧へ戻る</a></div>' +
      (same ? '<p class="km1-alert__text" style="margin-top:8px">同じ旅がすでに一覧にあります。入れると、別の旅として足します（いまの旅は書き換えません）。</p>' : '') + '</div></div>' +
    '<section class="sec">' + secHead('行程表', {count:t.days + NB + '日'}) + '<div class="rt-screen">' + it.head + it.rows.join('') + '</div>' + lineLegend(usedLines(t)) + '</section></div>';
}
function openShared(code){
  ui.view = 'shared'; ui.tripId = null; ui.shared = null; render();
  unpackShare(code).then(function(obj){
    if (!obj || !obj.trip || !obj.trip.title && !obj.trip.items) throw new Error('bad');
    var doc = migrateDoc({version:obj.v || 1, trips:[obj.trip]});
    if (doc.tooNew) throw new Error('new');
    ui.shared = {trip:normalizeTrip(doc.trips[0])};
  }).catch(function(){ ui.shared = {error:true}; }).then(function(){ if (ui.view === 'shared') render(); });
}
