/* ---------- ダイアログ ---------- */
var dlg = document.createElement('dialog');
dlg.className = 'km1-dialog dlg';
document.body.appendChild(dlg);
var dlgState = null;
function openDialog(o){
  dlgState = {opener: document.activeElement, focusSel: o.focusSel, onSubmit: o.onSubmit, onDelete: o.onDelete, extra: o.extra};
  dlg.setAttribute('aria-labelledby', 'dlg-title');
  dlg.innerHTML = '<form class="dlg-form" novalidate><h2 class="km1-dialog__title" id="dlg-title">' + esc(o.title) + '</h2>' +
    '<div class="km1-dialog__body form-body">' + o.body + '</div>' +
    '<div class="dlg-actions">' + (o.extra ? '<button type="button" class="km1-btn' + (o.onDelete ? '' : ' push') + '" data-dlg="extra">' + (o.extra.icon ? icon(o.extra.icon) : '') + esc(o.extra.label) + '</button>' : '') + (o.onDelete ? '<button type="button" class="km1-btn km1-btn--danger push" data-dlg="delete">' + icon('delete') + esc(o.deleteLabel || '削除') + '</button>' : '') +
    '<button type="button" class="km1-btn" data-dlg="cancel">' + esc(o.cancelLabel || 'キャンセル') + '</button>' +
    (o.submitLabel !== null ? '<button type="submit" class="km1-btn ' + (o.danger ? 'km1-btn--danger-fill km1-btn--primary' : 'km1-btn--primary') + '">' + esc(o.submitLabel || '保存') + '</button>' : '') + '</div></form>';
  if (o.onOpen) o.onOpen(dlg);
  if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  var first = $(o.initialFocus || 'input:not([type=radio]):not([type=checkbox]),textarea,select', dlg) || $('[data-dlg="cancel"]', dlg);
  if (first) first.focus();
}
function closeDialog(){
  if (dlg.open && typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open');
  var st = dlgState; dlgState = null;
  if (st) {
    var target = (st.focusSel && $(st.focusSel)) || (st.opener && document.contains(st.opener) ? st.opener : null);
    if (target) target.focus();
  }
}
dlg.addEventListener('cancel', function(e){ e.preventDefault(); closeDialog(); });
dlg.addEventListener('click', function(e){
  var b = e.target.closest('[data-dlg]'); if (!b) return;
  if (b.dataset.dlg === 'cancel') closeDialog();
  else if (b.dataset.dlg === 'delete' && dlgState && dlgState.onDelete) { var f = dlgState.onDelete; closeDialog(); f(); }
  else if (b.dataset.dlg === 'extra' && dlgState && dlgState.extra) { var g = dlgState.extra.fn; dlgState.focusSel = null; closeDialog(); g(); }
});
dlg.addEventListener('submit', function(e){
  e.preventDefault();
  if (!dlgState || !dlgState.onSubmit) return;
  var f = e.target;
  $$('[aria-invalid="true"]', f).forEach(function(el){ el.removeAttribute('aria-invalid'); });
  $$('.km1-hint--error', f).forEach(function(el){ el.classList.remove('km1-hint--error'); if (el.dataset.orig != null) el.textContent = el.dataset.orig; });
  var errs = [];
  var fail = function(name, msg){
    var el = f.elements[name]; if (!el) return;
    el.setAttribute('aria-invalid', 'true');
    var hint = $('#' + el.id + '-hint', f);
    if (hint) { if (hint.dataset.orig == null) hint.dataset.orig = hint.textContent; hint.textContent = msg; hint.classList.add('km1-hint--error'); }
    errs.push(el);
  };
  var ok = dlgState.onSubmit(f, fail);
  if (errs.length) { errs[0].focus(); return; }
  if (ok !== false) {
    var focus = typeof ok === 'string' ? ok : null;
    if (focus) dlgState.focusSel = focus;
    closeDialog();
  }
});
function val(f, n){ var el = f.elements[n]; return el ? String(el.value || '').trim() : ''; }

/* 予定 */
function itemDialog(t, it, day, prefill, onAdded){
  var isNew = !it;
  it = it || Object.assign({cat:'sight', day:day || 1, costUnit:'person'}, prefill || {});
  var days = '';
  var maxDay = Math.max(t.days, it.day || 1);
  for (var d = 1; d <= maxDay; d++) { var dt = dayDate(t, d); days += '<option value="' + d + '"' + (d === it.day ? ' selected' : '') + '>' + d + NB + '日目' + (dt ? ' ' + md(dt) : '') + (d > t.days ? '（日程の外）' : '') + '</option>'; }
  var body =
    field('f-title', '予定の名前', '<input class="km1-input" id="f-title" name="title" value="' + esc(it.title || '') + '" required aria-describedby="f-title-hint">', '例：兼六園を散歩', null, true) +
    '<fieldset class="cat-pick"><legend>種類</legend><div class="cat-pick__opts">' + CATS.map(function(c){
      return '<label class="cat-pick__opt"><input type="radio" name="cat" value="' + c.id + '"' + (it.cat === c.id ? ' checked' : '') + '>' + catMark(c.id) + c.label + '</label>';
    }).join('') + '</div></fieldset>' +
    '<div class="frow frow--when">' +
      field('f-day', '日', '<select class="km1-select" id="f-day" name="day">' + days + '</select>') +
      field('f-start', '開始', '<input type="time" class="km1-input" id="f-start" name="start" value="' + esc(it.start || '') + '">') +
      field('f-end', '終了', '<input type="time" class="km1-input" id="f-end" name="end" value="' + esc(it.end || '') + '" aria-describedby="f-end-hint">') +
    '</div>' +
    '<div class="cond" id="f-move"' + (it.cat === 'move' ? '' : ' hidden') + '><div class="form-body"><div class="frow">' +
      field('f-mode', '移動の手段', '<select class="km1-select" id="f-mode" name="mode"><option value="">選ばない</option>' + MODES.map(function(m){ return '<option value="' + m.id + '"' + (it.mode === m.id ? ' selected' : '') + '>' + m.label + '</option>'; }).join('') + '</select>') +
      field('f-from', '出発', '<input class="km1-input" id="f-from" name="from" value="' + esc(it.from || '') + '">') +
      field('f-to', '到着', '<input class="km1-input" id="f-to" name="to" value="' + esc(it.to || '') + '">') +
    '</div><div class="frow">' +
      field('f-service', '便名・列車名', '<input class="km1-input" id="f-service" name="service" value="' + esc(it.service || '') + '" aria-describedby="f-service-hint">', '例：かがやき 501 号、JL 123 便') +
      field('f-seat', '座席', '<input class="km1-input" id="f-seat" name="seat" value="' + esc(it.seat || '') + '" aria-describedby="f-seat-hint">', '例：7 号車 5〜7 番 A 席') +
    '</div></div></div>' +
    field('f-place', '場所', '<div class="input-with-btn"><input class="km1-input" id="f-place" name="place" value="' + esc(it.place || '') + '" aria-describedby="f-place-hint"><button type="button" class="km1-btn" data-map-check>' + icon('map') + '地図で確かめる</button></div>', '例：石川県金沢市兼六町。移動のときは、出発と到着の経路を地図で開きます。') +
    '<div class="frow frow--cost">' +
      field('f-cost', curOptions(t, it.cur) ? '費用' : '費用（円）', '<input class="km1-input num" id="f-cost" name="cost" inputmode="decimal" value="' + (it.cost || '') + '" aria-describedby="f-cost-hint">', '空なら費用なし') +
      (curOptions(t, it.cur) ? field('f-cur', '通貨', '<select class="km1-select" id="f-cur" name="cur">' + curOptions(t, it.cur) + '</select>') : '') +
      field('f-unit', '費用の数え方', '<select class="km1-select" id="f-unit" name="costUnit"><option value="person"' + (it.costUnit !== 'total' ? ' selected' : '') + '>1\u00a0人あたり</option><option value="total"' + (it.costUnit === 'total' ? ' selected' : '') + '>全員でこの額</option></select>') +
    '</div>' +
    field('f-url', 'リンク', '<input type="url" class="km1-input" id="f-url" name="url" value="' + esc(it.url || '') + '" aria-describedby="f-url-hint">', '予約ページや地図のリンク。https:// から始まるもの') +
    '<div class="km1-field"><label class="km1-label" for="f-memo">メモ</label><textarea class="km1-input km1-textarea" id="f-memo" name="memo" rows="3">' + esc(it.memo || '') + '</textarea></div>' +
    '<div class="km1-field"><label class="km1-check"><input type="checkbox" class="km1-check__box" name="verified" aria-describedby="f-verified-hint"' + (it.verified ? ' checked' : '') + '><span>営業日・時刻・料金・予約を確かめた</span></label>' +
    '<span class="km1-hint" id="f-verified-hint">' + (it.source === 'claude' ? 'Claude の提案から入れた予定です。閉まっていたり営業時間が変わっていたりすることがあるので、公式の情報で確かめてから印を付けます。' : it.source === 'wikipedia' ? 'Wikipedia の候補から入れた予定です。Wikipedia は入口なので、営業日・時刻・料金はリンクの公式サイトで確かめてから印を付けます。' : it.source === 'osm' ? '地図データ（OpenStreetMap）の候補から入れた予定です。営業時間は地図を作る人たちが書いた目安なので、公式の情報で確かめてから印を付けます。' : '確かめた予定には「確認済み」の印が付きます。') + '</span></div>' +
    '<div class="frow">' + field('f-hours', '確かめた営業時間・定休日', '<input class="km1-input" id="f-hours" name="hours" value="' + esc(it.hours || '') + '" aria-describedby="f-hours-hint">', '例：9:00〜17:00（入館 16:30 まで）、月曜休み') +
    field('f-fee', '確かめた料金', '<input class="km1-input" id="f-fee" name="feeNote" value="' + esc(it.feeNote || '') + '" aria-describedby="f-fee-hint">', '例：大人 320円、65 歳以上 無料') + '</div>' +
    '<details class="book-box"' + (it.book ? ' open' : '') + '><summary>' + icon('ticket') + '予約' + (it.book ? '：' + bookLabel(it.book) : '') + '</summary><div class="book-box__body">' +
      '<div class="frow">' + field('f-book', '予約', '<select class="km1-select" id="f-book" name="book">' + BOOK_STATUS.map(function(o){ return '<option value="' + o[0] + '"' + ((it.book || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>') +
      field('f-bookSite', '予約したサイト・会社', '<input class="km1-input" id="f-bookSite" name="bookSite" value="' + esc(it.bookSite || '') + '">') +
      field('f-bookNo', '予約番号', '<input class="km1-input" id="f-bookNo" name="bookNo" value="' + esc(it.bookNo || '') + '">') + '</div>' +
      (isNew ? '<p class="sec-note">追加したあと、予定を開き直すと、日にち・時刻・人数を入れた予約サイトを開けます。</p>' : bookLinksHtml(bookCtx(t, it), 'dlg')) + '</div></details>';
  openDialog({
    title: isNew ? '予定を追加' : '予定を編集',
    body: body,
    submitLabel: isNew ? '追加' : '保存',
    deleteLabel: 'この予定を削除',
    focusSel: isNew ? '#add-day-' + (day || 1) : '#item-' + it.id,
    extra: isNew ? null : {label:'この予定を複製', icon:'copy', fn:function(){
      var c = clone(it); c.id = uid(); t.items.push(c); commit(); render();
      toast('「' + it.title + '」を複製しました。日や時刻を直します。', {kind:'success'});
      itemDialog(t, c);
    }},
    onOpen: function(d){
      // 移動の出発地は、その日の直前の場所（前の移動の到着地、集合場所、前の夜の宿）で埋めておく
      var guessFrom = function(){
        var dd = parseInt($('#f-day', d).value, 10) || 1, st = $('#f-start', d).value || '99:99', place = '';
        sortItems(t.items.filter(function(x){ return x.day === dd && x.id !== it.id && x.start && x.start <= st; })).forEach(function(x){ if (x.cat === 'move' && x.to) place = x.to; else if (x.place) place = x.place; });
        if (!place && dd === 1) place = t.meet.place;
        if (!place) { var s0 = stayForNight(t, dd - 1); if (s0) place = s0.name; }
        return place;
      };
      var lastGuess = null;
      var fill = function(){
        var from = $('#f-from', d), isMove = ($('input[name=cat]:checked', d) || {}).value === 'move';
        if (isMove && (!from.value || from.value === lastGuess)) { lastGuess = guessFrom(); from.value = lastGuess; }
      };
      $$('input[name=cat]', d).forEach(function(r){ r.addEventListener('change', function(){
        $('#f-move', d).hidden = r.value !== 'move' || !r.checked; fill();
      }); });
      $('#f-start', d).addEventListener('change', fill); $('#f-day', d).addEventListener('change', fill);
      $('[data-map-check]', d).addEventListener('click', function(){
        var isMove = ($('input[name=cat]:checked', d) || {}).value === 'move';
        var url = isMove ? mapRouteUrl($('#f-from', d).value.trim(), $('#f-to', d).value.trim(), $('#f-mode', d).value)
          : mapSearchUrl(($('#f-place', d).value.trim() || $('#f-title', d).value.trim()) + (t.destination && $('#f-place', d).value.indexOf(t.destination) < 0 ? ' ' + t.destination : ''));
        if (!url) { toast(isMove ? '出発と到着を入れると、経路を地図で開けます。' : '場所か予定の名前を入れると、地図で開けます。', {kind:'warning'}); return; }
        var a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      });
    },
    onDelete: isNew ? null : function(){
      var snap = clone(t.items), title = it.title;
      t.items = t.items.filter(function(x){ return x.id !== it.id; });
      commit(); focusAfter = '#add-day-' + Math.min(it.day, t.days); render();
      toast('「' + title + '」を削除しました。', {action:'元に戻す', onAction:function(){ t.items = snap; commit(); render(); toast('予定を元に戻しました。', {kind:'success'}); }});
    },
    onSubmit: function(f, fail){
      var title = val(f, 'title'), start = val(f, 'start'), end = val(f, 'end'), cost = parseAmount(val(f, 'cost')), url = val(f, 'url');
      if (!title) fail('title', '予定の名前を入力してください。');
      if (start && end && end < start) fail('end', '終了は開始より後の時刻にしてください。');
      if (isNaN(cost)) fail('cost', '費用は数字だけで入力してください（例：3000）。');
      if (url && !safeUrl(url)) fail('url', 'https:// から始まるリンクを入力してください。');
      if (!title || (start && end && end < start) || isNaN(cost) || (url && !safeUrl(url))) return false;
      var c = (f.querySelector('input[name=cat]:checked') || {}).value || 'other';
      var rec = isNew ? {id:uid()} : it;
      Object.assign(rec, {title:title, cat:c, day:parseInt(val(f, 'day'), 10) || 1, start:start, end:end,
        mode: c === 'move' ? val(f, 'mode') : '', from: c === 'move' ? val(f, 'from') : '', to: c === 'move' ? val(f, 'to') : '',
        service: c === 'move' ? val(f, 'service') : '', seat: c === 'move' ? val(f, 'seat') : '',
        place:val(f, 'place'), cost:cost, costUnit:val(f, 'costUnit'), cur:f.elements.cur ? val(f, 'cur') : (it.cur || ''), url:url, memo:f.elements.memo.value.trim(),
        book:val(f, 'book'), bookSite:val(f, 'bookSite'), bookNo:val(f, 'bookNo'),
        hours:val(f, 'hours'), feeNote:val(f, 'feeNote'),
        verified:f.elements.verified.checked, verifiedAt:f.elements.verified.checked ? ((it.verified && it.verifiedAt) || iso(today())) : '', source:it.source || ''});
      if (rec.lat != null && rec.geoQ !== geoQuery(t, rec)) { delete rec.lat; delete rec.lng; delete rec.geoQ; }
      if (isNew) t.items.push(rec);
      if (isNew && onAdded) onAdded(rec);
      commit(); render();
      toast(isNew ? '「' + title + '」を' + rec.day + NB + '日目に追加しました。' : '予定を保存しました。', {kind:'success'});
      return '#item-' + rec.id;
    }
  });
}

/* そのほかの費用 */
function expDialog(t, x){
  var isNew = !x; x = x || {cat:'shop', unit:'person'};
  openDialog({
    title: isNew ? '費用を追加' : '費用を編集',
    submitLabel: isNew ? '追加' : '保存', deleteLabel: 'この費用を削除',
    focusSel: isNew ? '#add-exp' : '#exp-' + x.id,
    body: field('e-name', '費用の名前', '<input class="km1-input" id="e-name" name="name" value="' + esc(x.name || '') + '" aria-describedby="e-name-hint">', '例：お土産代', null, true) +
      field('e-cat', '種類', '<select class="km1-select" id="e-cat" name="cat">' + CATS.map(function(c){ return '<option value="' + c.id + '"' + (x.cat === c.id ? ' selected' : '') + '>' + c.label + '</option>'; }).join('') + '</select>') +
      '<div class="frow frow--cost">' + field('e-amount', curOptions(t, x.cur) ? '金額' : '金額（円）', '<input class="km1-input num" id="e-amount" name="amount" inputmode="decimal" value="' + (x.amount || '') + '" aria-describedby="e-amount-hint">', '', null, true) +
      (curOptions(t, x.cur) ? field('e-cur', '通貨', '<select class="km1-select" id="e-cur" name="cur">' + curOptions(t, x.cur) + '</select>') : '') +
      field('e-unit', '数え方', '<select class="km1-select" id="e-unit" name="unit"><option value="person"' + (x.unit !== 'total' ? ' selected' : '') + '>1\u00a0人あたり</option><option value="total"' + (x.unit === 'total' ? ' selected' : '') + '>全員でこの額</option></select>') + '</div>',
    onDelete: isNew ? null : function(){
      var snap = clone(t.expenses); t.expenses = t.expenses.filter(function(y){ return y.id !== x.id; });
      commit(); focusAfter = '#add-exp'; render();
      toast('「' + x.name + '」を削除しました。', {action:'元に戻す', onAction:function(){ t.expenses = snap; commit(); render(); }});
    },
    onSubmit: function(f, fail){
      var name = val(f, 'name'), amt = parseAmount(val(f, 'amount'));
      if (!name) fail('name', '費用の名前を入力してください。');
      if (isNaN(amt) || !amt) fail('amount', '金額を数字で入力してください（例：5000）。');
      if (!name || isNaN(amt) || !amt) return false;
      var rec = isNew ? {id:uid()} : x;
      Object.assign(rec, {name:name, cat:val(f, 'cat'), amount:amt, unit:val(f, 'unit'), cur:f.elements.cur ? val(f, 'cur') : (x.cur || '')});
      if (isNew) t.expenses.push(rec);
      commit(); render(); return '#exp-' + rec.id;
    }
  });
}

/* メモと連絡先 */
function noteDialog(t, n){
  var isNew = !n; n = n || {};
  openDialog({
    title: isNew ? 'メモを追加' : 'メモを編集', submitLabel: isNew ? '追加' : '保存', deleteLabel: 'このメモを削除',
    focusSel: isNew ? '#add-note' : '#note-' + n.id,
    body: field('n-title', '見出し', '<input class="km1-input" id="n-title" name="title" value="' + esc(n.title || '') + '" aria-describedby="n-title-hint">', '例：集合場所', null, true) +
      '<div class="km1-field"><label class="km1-label" for="n-body">本文</label><textarea class="km1-input km1-textarea" id="n-body" name="body" rows="6">' + esc(n.body || '') + '</textarea></div>',
    onDelete: isNew ? null : function(){
      var snap = clone(t.notes); t.notes = t.notes.filter(function(y){ return y.id !== n.id; });
      commit(); focusAfter = '#add-note'; render();
      toast('メモを削除しました。', {action:'元に戻す', onAction:function(){ t.notes = snap; commit(); render(); }});
    },
    onSubmit: function(f, fail){
      var title = val(f, 'title');
      if (!title) { fail('title', '見出しを入力してください。'); return false; }
      var rec = isNew ? {id:uid()} : n;
      rec.title = title; rec.body = f.elements.body.value.replace(/\s+$/, '');
      if (isNew) t.notes.push(rec);
      commit(); render(); return '#note-' + rec.id;
    }
  });
}
function contactDialog(t, c){
  var isNew = !c; c = c || {};
  openDialog({
    title: isNew ? '連絡先を追加' : '連絡先を編集', submitLabel: isNew ? '追加' : '保存', deleteLabel: 'この連絡先を削除',
    focusSel: isNew ? '#add-contact' : '#contact-' + c.id,
    body: field('c-name', '名前', '<input class="km1-input" id="c-name" name="name" value="' + esc(c.name || '') + '" aria-describedby="c-name-hint">', '例：宿泊先のホテル', null, true) +
      field('c-phone', '電話番号', '<input type="tel" class="km1-input num" id="c-phone" name="phone" value="' + esc(c.phone || '') + '">') +
      field('c-note', 'メモ', '<input class="km1-input" id="c-note" name="note" value="' + esc(c.note || '') + '" aria-describedby="c-note-hint">', '例：チェックインは 15:00 から'),
    onDelete: isNew ? null : function(){
      var snap = clone(t.contacts); t.contacts = t.contacts.filter(function(y){ return y.id !== c.id; });
      commit(); focusAfter = '#add-contact'; render();
      toast('連絡先を削除しました。', {action:'元に戻す', onAction:function(){ t.contacts = snap; commit(); render(); }});
    },
    onSubmit: function(f, fail){
      var name = val(f, 'name');
      if (!name) { fail('name', '名前を入力してください。'); return false; }
      var rec = isNew ? {id:uid()} : c;
      Object.assign(rec, {name:name, phone:val(f, 'phone'), note:val(f, 'note')});
      if (isNew) t.contacts.push(rec);
      commit(); render(); return '#contact-' + rec.id;
    }
  });
}

/* 旅を追加 */
function newTripDialog(pre){
  pre = pre || {};
  openDialog({
    title: '旅を追加', submitLabel: '旅を追加',
    body: field('t-title', '旅の名前', '<input class="km1-input" id="t-title" name="title" value="' + esc(pre.title || '') + '" aria-describedby="t-title-hint">', '例：金沢 2\u00a0泊\u00a03\u00a0日', null, true) +
      field('t-dest', '行き先', '<input class="km1-input" id="t-dest" name="destination" value="' + esc(pre.destination || '') + '" aria-describedby="t-dest-hint">', '例：石川県金沢市。決まっていなければ<a class="km1-link" href="#find">行き先から探す</a>') +
      '<div class="frow">' + field('t-start', '出発日', '<input type="date" class="km1-input" id="t-start" name="start" aria-describedby="t-start-hint">', '', null, true) +
      field('t-end', '最終日', '<input type="date" class="km1-input" id="t-end" name="end" aria-describedby="t-end-hint">', '日帰りなら出発日と同じ日', null, true) + '</div>' +
      field('t-members', '参加する人', '<input class="km1-input" id="t-members" name="members" aria-describedby="t-members-hint">', '「、」で区切ります。例：あや、けい、みお'),
    onOpen: function(d){
      var s = $('#t-start', d), e = $('#t-end', d);
      s.addEventListener('change', function(){ if (s.value && (!e.value || e.value < s.value)) e.value = s.value; });
    },
    onSubmit: function(f, fail){
      var title = val(f, 'title'), s = pd(val(f, 'start')), e = pd(val(f, 'end'));
      if (!title) fail('title', '旅の名前を入力してください。');
      if (!s) fail('start', '出発日を選んでください。');
      if (!e) fail('end', '最終日を選んでください。');
      else if (s && e < s) fail('end', '最終日は出発日と同じか、それより後の日にしてください。');
      else if (s && diffDays(s, e) > 59) fail('end', '60 日までの旅にしてください。');
      if (!title || !s || !e || e < s || diffDays(s, e) > 59) return false;
      var t = normalizeTrip({id:uid(), title:title, destination:val(f, 'destination'), start:iso(s), days:diffDays(s, e) + 1,
        members:splitMembers(val(f, 'members')).map(function(n){ return {id:uid(), name:n, role:'', note:''}; }), cover:'brand', createdAt:Date.now()});
      data.trips.push(t); commit();
      dlgState.focusSel = null;
      setTimeout(function(){ focusAfter = '#tab-schedule'; go('#trip-' + t.id + '-schedule'); if (t.destination) candNotice(t); else toast('「' + title + '」を作りました。日ごとに予定を足していきます。', {kind:'success'}); }, 0);
      return true;
    }
  });
}
function splitMembers(s){ return String(s || '').split(/[、,，\n]/).map(function(x){ return x.trim(); }).filter(Boolean); }

/* 書き出しと読み込み */
function exportDialog(){
  var json = JSON.stringify({app:'tabi-shiori', version:SCHEMA, trips:data.trips}, null, 1);
  openDialog({
    title: 'データを書き出す', submitLabel: null, cancelLabel: '閉じる',
    initialFocus: '[data-copy]',
    body: '<p style="margin:0">次の文字をまるごとコピーして、メモアプリなどに残しておきます。別の端末では「データを読み込む」に貼り付けます。</p>' +
      '<div class="km1-field"><label class="km1-label" for="x-json">旅 ' + data.trips.length + NB + '件のデータ</label><textarea class="km1-input km1-textarea num" id="x-json" rows="8" readonly>' + esc(json) + '</textarea></div>' +
      '<div><button type="button" class="km1-btn" data-copy>' + icon('copy') + 'コピー</button></div>',
    onOpen: function(d){
      $('[data-copy]', d).addEventListener('click', function(){
        var ta = $('#x-json', d);
        var done = function(){ toast('データをコピーしました。', {kind:'success'}); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(done, function(){ ta.select(); toast('自動でコピーできませんでした。選択した文字を手でコピーしてください。', {kind:'warning'}); });
        else { ta.select(); toast('選択した文字を手でコピーしてください。', {kind:'warning'}); }
      });
    }
  });
}
function importDialog(){
  openDialog({
    title: 'データを読み込む', submitLabel: '読み込む',
    body: '<div class="km1-field"><label class="km1-label" for="i-json">書き出したデータ</label><textarea class="km1-input km1-textarea" id="i-json" name="json" rows="8" aria-describedby="i-json-hint"></textarea><span class="km1-hint" id="i-json-hint">「データを書き出す」でコピーした文字を貼り付けます。同じ旅がすでにあるときは、新しい旅として足します。</span></div>',
    onSubmit: function(f, fail){
      var obj;
      try { obj = JSON.parse(f.elements.json.value); } catch(e){ fail('json', '読み込めませんでした。書き出した文字を最初から最後までそのまま貼り付けてください。'); return false; }
      if (obj && obj.title && !obj.trips) obj = {version:1, trips:[obj]};
      migrateDoc(obj);
      if (obj && obj.tooNew) { fail('json', 'このデータは、この画面より新しい版の「旅のしおり」で書き出されています。ページを読み込み直して（最新にして）から、もう一度読み込みます。'); return false; }
      var list = obj && Array.isArray(obj.trips) ? obj.trips : null;
      if (!list || !list.length) { fail('json', '旅のデータが見つかりませんでした。「データを書き出す」でコピーした文字か確かめてください。'); return false; }
      var ids = {}; data.trips.forEach(function(t){ ids[t.id] = 1; });
      list.forEach(function(t){
        t = normalizeTrip(clone(t));
        if (!t.id || ids[t.id]) t.id = uid();
        data.trips.push(t);
      });
      commit(); render();
      toast('旅を ' + list.length + NB + '件読み込みました。', {kind:'success'});
      return true;
    }
  });
}


