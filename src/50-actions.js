/* ---------- トースト ---------- */
var toastRegion = document.createElement('div');
toastRegion.className = 'km1-toast-region';
toastRegion.setAttribute('aria-live', 'polite');
document.body.appendChild(toastRegion);
var toastTimer = null;
function toast(msg, o){
  o = o || {};
  var kind = o.kind || 'info';
  var ic = {info:'status-info', success:'status-success', warning:'status-warning', danger:'status-error'}[kind];
  toastRegion.innerHTML = '<div class="km1-toast' + (kind !== 'info' ? ' km1-toast--' + kind : '') + '" role="' + (kind === 'danger' ? 'alert' : 'status') + '">' +
    '<span class="km1-toast__icon toast-icon">' + icon(ic) + '</span><span class="km1-toast__text">' + esc(msg) + '</span>' +
    (o.action ? '<button type="button" class="km1-toast__action" data-toast="action">' + esc(o.action) + '</button>' : '') +
    '<button type="button" class="km1-btn km1-btn--subtle km1-btn--icon km1-toast__close" data-toast="close" aria-label="お知らせを閉じる">' + icon('dismiss') + '</button></div>';
  var a = $('[data-toast="action"]', toastRegion);
  if (a) a.addEventListener('click', function(){ toastRegion.innerHTML = ''; o.onAction(); });
  $('[data-toast="close"]', toastRegion).addEventListener('click', function(){ toastRegion.innerHTML = ''; });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ if (!toastRegion.contains(document.activeElement)) toastRegion.innerHTML = ''; }, o.action ? 10000 : 6000);
}

/* ---------- 操作 ---------- */
document.addEventListener('click', function(e){
  var el = e.target.closest('[data-act],[data-tab]');
  if (!el || dlg.contains(el)) return;
  var t = trip(), act = el.dataset.act;
  if (el.dataset.tab) { focusAfter = '#tab-' + el.dataset.tab; go('#trip-' + t.id + '-' + el.dataset.tab); return; }
  switch (act) {
    case 'save': save(); break;
    case 'new-trip': newTripDialog(); break;
    case 'sample': var s = sampleTrip(); data.trips.push(s); commit(); go('#trip-' + s.id + '-schedule'); toast('見本の旅を入れました。自由に書き換えたり、削除したりできます。', {kind:'success'}); break;
    case 'export': exportDialog(); break;
    case 'import': importDialog(); break;
    case 'add-item': itemDialog(t, null, parseInt(el.dataset.day, 10)); break;
    case 'edit-item': itemDialog(t, find(t.items, el.dataset.id)); break;
    case 'add-exp': expDialog(t); break;
    case 'edit-exp': expDialog(t, find(t.expenses, el.dataset.id)); break;
    case 'add-note': noteDialog(t); break;
    case 'edit-note': noteDialog(t, find(t.notes, el.dataset.id)); break;
    case 'add-contact': contactDialog(t); break;
    case 'go-today': e.preventDefault(); ui.scrollToday = true; ui.schedView = 'day'; go('#trip-' + el.dataset.id + '-schedule'); break;
    case 'sched-view': ui.schedView = el.dataset.view; focusAfter = '[data-view="' + el.dataset.view + '"]'; render(); break;
    case 'open-day': ui.schedView = 'day'; focusAfter = '#add-day-' + el.dataset.day; render(); var sec = document.getElementById('day-' + el.dataset.day); if (sec) sec.scrollIntoView({block:'start'}); break;
    case 'add-pay': payDialog(t); break;
    case 'edit-pay': payDialog(t, find(t.payments, el.dataset.id)); break;
    case 'pack-copy': packCopyDialog(t); break;
    case 'day-title': dayTitleDialog(t, parseInt(el.dataset.day, 10)); break;
    case 'add-member': memberDialog(t); break;
    case 'edit-member': memberDialog(t, find(t.members, el.dataset.id)); break;
    case 'add-stay': stayDialog(t); break;
    case 'edit-stay': stayDialog(t, find(t.stays, el.dataset.id)); break;
    case 'add-wish': wishDialog(t); break;
    case 'edit-wish': wishDialog(t, find(t.wishes, el.dataset.id)); break;
    case 'add-souv': souvDialog(t); break;
    case 'edit-souv': souvDialog(t, find(t.souvenirs, el.dataset.id)); break;
    case 'pack-edit': packDialog(t, find(t.packing, el.dataset.id)); break;
    case 'add-rule': ruleDialog(t); break;
    case 'edit-rule': ruleDialog(t, find(t.rules, el.dataset.id)); break;
    case 'add-trouble': troubleDialog(t); break;
    case 'edit-trouble': troubleDialog(t, find(t.troubles, el.dataset.id)); break;
    case 'rule-preset': t.rules = t.rules.concat(RULE_PRESET.map(function(x){ return {id:uid(), text:x}; })); commit(); focusAfter = '#add-rule'; render(); toast('よくあるきまりを ' + RULE_PRESET.length + NB + '件入れました。合わないものは開いて削除します。', {kind:'success'}); break;
    case 'trouble-preset': t.troubles = t.troubles.concat(TROUBLE_PRESET.map(function(x){ return {id:uid(), case:x, action:''}; })); commit(); focusAfter = '#add-trouble'; render(); toast('よくある場面を入れました。開いて「どうするか」を書きます。', {kind:'success'}); break;
    case 'edit-contact': contactDialog(t, find(t.contacts, el.dataset.id)); break;
    case 'pack-del':
      var p = find(t.packing, el.dataset.id), snap = clone(t.packing);
      t.packing = t.packing.filter(function(x){ return x.id !== p.id; }); commit(); focusAfter = '#pack-name'; render();
      toast('「' + p.name + '」を削除しました。', {action:'元に戻す', onAction:function(){ t.packing = snap; commit(); render(); }});
      break;
    case 'pack-preset':
      var have = {}, n = 0; t.packing.forEach(function(x){ have[x.name] = 1; });
      PACK_GROUPS.forEach(function(g){ PACK_PRESET[g].forEach(function(name){ if (!have[name]) { t.packing.push({id:uid(), group:g, name:name, done:false}); n++; } }); });
      commit(); render();
      toast(n ? '持ち物を ' + n + NB + '個足しました。いらないものは削除してください。' : 'よく使う持ち物はすべて入っています。', {kind: n ? 'success' : 'info'});
      break;
    case 'dup-trip':
      var c = normalizeTrip(clone(t)); c.id = uid(); c.title = (t.title || '名前のない旅') + '（コピー）';
      c.packing.forEach(function(x){ x.done = false; x.id = uid(); });
      ['items','expenses','contacts','notes','stays','wishes','souvenirs','rules','troubles','members'].forEach(function(k){ c[k].forEach(function(x){ x.id = uid(); }); });
      c.souvenirs.forEach(function(x){ x.done = false; });
      c.payments = [];
      data.trips.push(c); commit(); focusAfter = '#tab-info'; go('#trip-' + c.id + '-info');
      toast('「' + c.title + '」を作りました。名前と日にちを直してください。', {kind:'success'});
      break;
    case 'del-trip': confirmDeleteTrip(t); break;
    case 'bk-paper': t.booklet.paper = el.dataset.paper; commit(); focusAfter = '[data-paper="' + el.dataset.paper + '"]'; render(); break;
    case 'bk-save': saveBooklet(t); break;
    case 'print': applyPaper(); try { window.print(); } catch(err){ toast('印刷画面を開けませんでした。このページを新しいタブで開いてから押してください。', {kind:'warning'}); } break;
    case 'draft-load':
      data = staleDraft.data; data.trips.forEach(normalizeTrip); staleDraft = null; commit(); route();
      toast('残っていた変更を開きました。よければ「保存」を押してください。', {kind:'success'});
      break;
    case 'draft-drop': staleDraft = null; lsDel(); renderBanner(); toast('残っていた変更を削除しました。'); break;
  }
});
function find(arr, id){ for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i]; return null; }
function confirmDeleteTrip(t){
  openDialog({
    title: '「' + (t.title || '名前のない旅') + '」を削除しますか？', submitLabel: '削除',
    body: '<p style="margin:0">日程 ' + t.items.length + NB + '件、持ち物 ' + t.packing.length + NB + '個、メモと連絡先もいっしょに消えます。</p>',
    initialFocus: '[data-dlg="cancel"]',
    onSubmit: function(){
      var idx = data.trips.indexOf(t), snap = clone(t);
      data.trips.splice(idx, 1); commit();
      dlgState.focusSel = null;
      setTimeout(function(){
        focusAfter = '#new-trip'; go('#');
        toast('「' + (snap.title || '名前のない旅') + '」を削除しました。', {action:'元に戻す', onAction:function(){ data.trips.splice(idx, 0, normalizeTrip(snap)); commit(); go('#trip-' + snap.id + '-info'); }});
      }, 0);
      return true;
    }
  });
}

document.addEventListener('change', function(e){
  var el = e.target, t = trip();
  if (el.dataset.act === 'souv-toggle') { var sv = find(t.souvenirs, el.dataset.id); sv.done = el.checked; commit(); focusAfter = '#souv-' + sv.id; render(); return; }
  if (el.dataset.act === 'pack-toggle') { var p = find(t.packing, el.dataset.id); p.done = el.checked; commit(); focusAfter = '#pack-' + p.id; render(); return; }
  if (el.dataset.act === 'bk-opt') { t.booklet[el.dataset.key] = el.checked; commit(); layoutBooklet(); return; }
  if (el.dataset.bind) bindChange(el, true);
});
document.addEventListener('input', function(e){ if (e.target.dataset && e.target.dataset.bind && e.target.type !== 'radio' && e.target.type !== 'date') bindChange(e.target, false); });
function setFieldError(el, msg){
  var hint = $('#' + el.id + '-hint');
  if (msg) { el.setAttribute('aria-invalid', 'true'); if (hint) { if (hint.dataset.orig == null) hint.dataset.orig = hint.textContent; hint.textContent = msg; hint.classList.add('km1-hint--error'); } }
  else { el.removeAttribute('aria-invalid'); if (hint && hint.dataset.orig != null) { hint.textContent = hint.dataset.orig; hint.classList.remove('km1-hint--error'); } }
}
function bindChange(el, final){
  var t = trip(); if (!t) return;
  var k = el.dataset.bind, v = el.value;
  if (k === 'title' || k === 'destination' || k === 'theme') { t[k] = v.trim(); commit(); if (final) refreshHead(); return; }
  if (/^(meet|disband)\.(time|place)$/.test(k)) { var kk = k.split('.'); t[kk[0]][kk[1]] = v.trim(); commit(); return; }
  if (k === 'cover') { t.cover = v; commit(); return; }
  if (k === 'budgetLimit') {
    var n = parseAmount(v);
    if (isNaN(n)) { setFieldError(el, '数字だけで入力してください（例：50000）。'); return; }
    setFieldError(el, ''); t.budgetLimit = n; commit();
    if (final) { focusAfter = '#limit'; render(); }
    return;
  }
  if (k === 'start' || k === 'end') {
    if (!final) return;
    var sEl = $('#info-start'), eEl = $('#info-end'), s = pd(sEl.value), en = pd(eEl.value);
    if (k === 'start' && s) {
      // 出発日を動かしたら、日数はそのままで最終日もいっしょに動かす
      t.start = iso(s); commit(); focusAfter = '#info-start'; render(); return;
    }
    if (!s || !en) { setFieldError(eEl, '日にちを選んでください。'); return; }
    if (en < s) { setFieldError(eEl, '最終日は出発日と同じか、それより後の日にしてください。'); return; }
    if (diffDays(s, en) > 59) { setFieldError(eEl, '60 日までの旅にしてください。'); return; }
    setFieldError(eEl, ''); t.days = diffDays(s, en) + 1; commit(); focusAfter = '#info-end'; render();
  }
}
function refreshHead(){
  var t = trip(); if (!t) return;
  var a = $('.trip-head__title'); if (a) a.textContent = t.title || '名前のない旅';
  var s = $('.trip-head__sub'); if (s) s.textContent = [t.destination, t.members.length ? t.members.length + NB + '人（' + memberNames(t).join('、') + '）' : ''].filter(Boolean).join(' · ');
  var side = $('.side'); if (side) { var f = document.activeElement && document.activeElement.id; side.innerHTML = renderSide(); if (f) { var x = document.getElementById(f); if (x) x.focus(); } }
}

document.addEventListener('submit', function(e){
  var f = e.target;
  if (f.dataset.form !== 'pack-add') return;
  e.preventDefault();
  var t = trip(), name = f.elements.name.value.trim();
  if (!name) { setFieldError(f.elements.name, '持ち物の名前を入力してください。'); f.elements.name.focus(); return; }
  t.packing.push({id:uid(), group:f.elements.group.value, name:name, done:false});
  var g = f.elements.group.value;
  commit(); focusAfter = '#pack-name'; render();
  $('#pack-group').value = g;
});

/* タブと切り替えボタンの矢印キー */
document.addEventListener('keydown', function(e){
  var el = e.target;
  if (!el.matches || !(el.matches('[role=tab]') || el.matches('.km1-seg__opt'))) return;
  if (['ArrowLeft','ArrowRight','Home','End'].indexOf(e.key) < 0) return;
  var group = $$(el.matches('[role=tab]') ? '[role=tab]' : '.km1-seg__opt', el.parentNode);
  var i = group.indexOf(el);
  var j = e.key === 'Home' ? 0 : e.key === 'End' ? group.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + group.length) % group.length;
  e.preventDefault(); group[j].click();
});

window.addEventListener('hashchange', route);
document.addEventListener('toggle', function(e){ if (e.target.classList && e.target.classList.contains('bk-parts')) ui.partsOpen = e.target.open; }, true);

/* ---------- 起動 ---------- */
var sprite = document.createElement('div');
sprite.innerHTML = SPRITE;
var svg = sprite.firstChild; svg.setAttribute('class', 'icon-sprite'); svg.setAttribute('aria-hidden', 'true'); svg.removeAttribute('style');
document.body.insertBefore(svg, document.body.firstChild);

route();
if (ssGet(SS_KEY)) { ssDel(SS_KEY); toast('保存しました。共有したリンクにも新しい内容が出ます。', {kind:'success'}); }

(function connect(tries){
  if (window.claude && typeof window.claude.use === 'function') {
    Promise.resolve().then(function(){ return window.claude.use('artifact'); }).then(function(api){
      store.api = api || null; store.checked = true; renderBar();
    }, function(){ store.checked = true; renderBar(); });
    Promise.resolve().then(function(){ return window.claude.use('downloads'); }).then(function(api){
      store.downloads = api || null; if (api && ui.view === 'booklet') render();
    }, function(){});
  } else if (tries < 20) setTimeout(function(){ connect(tries + 1); }, 500);
  else { store.checked = true; }
})(0);
