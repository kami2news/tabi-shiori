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
/* Shift_JIS の予約サイトは、フォームを送って開く（ダイアログの中からも） */
document.addEventListener('click', function(e){
  var b = e.target.closest('[data-act="book-open"]'); if (!b) return;
  var x = (BOOK_CACHE[b.dataset.ref] || [])[parseInt(b.dataset.i, 10)];
  if (x) { e.stopPropagation(); openSjis(x); }
}, true);
document.addEventListener('click', function(e){
  var el = e.target.closest('[data-act],[data-tab]');
  if (!el || dlg.contains(el)) return;
  var t = trip(), act = el.dataset.act;
  if (el.dataset.tab) { focusAfter = '#tab-' + el.dataset.tab; go('#trip-' + t.id + '-' + el.dataset.tab); return; }
  switch (act) {
    case 'save': save(); break;
    case 'new-trip': newTripDialog(); break;
    case 'carry': carryDialog(t); break;
    case 'pb-paper': ui.pbPaper = el.dataset.paper; focusAfter = '[data-act=pb-paper][data-paper="' + ui.pbPaper + '"]'; render(); break;
    case 'pb-print': pbPrint(); break;
    case 'quick-pay': quickPayDialog(t); break;
    case 'mail-import': mailDialog(t); break;
    case 'prep-add': prepDialog(t); break;
    case 'prep-edit': prepDialog(t, find(prepState(t).custom, el.dataset.id)); break;
    case 'prep-ics': saveFile('旅のしおり_' + String(t.title || '旅').replace(/[\\/:*?"<>|]/g, '_') + '_やること.ics', prepIcs(t), 'text/calendar').then(function(){ toast('.ics ファイルを保存しました。カレンダーのアプリで開くと、やることが入ります。', {kind:'success'}); }, function(){ toast('ファイルを保存できませんでした。', {kind:'danger'}); }); break;
    case 'poll-add-date': pollDateDialog(t); break;
    case 'poll-link': pollLink(t); break;
    case 'poll-paste': pollPasteDialog(t); break;
    case 'poll-del-date': { var P0 = pollState(t), snapD = clone(P0.dates); P0.dates = P0.dates.filter(function(x){ return x.id !== el.dataset.id; }); commit(); focusAfter = '#poll-add-date'; render(); toast('候補日を外しました。', {action:'元に戻す', onAction:function(){ P0.dates = snapD; commit(); render(); }}); break; }
    case 'poll-use': { var px = find(pollState(t).dates, el.dataset.id); if (!px) break; var o0 = {start:t.start, days:t.days}; t.start = px.s; t.days = px.n; commit(); focusAfter = '#info-start'; render(); toast('旅の日にちを ' + pollDateLabel(px) + ' にしました。', {kind:'success', action:'元に戻す', onAction:function(){ t.start = o0.start; t.days = o0.days; commit(); render(); }}); break; }
    case 'find-cal': findCalPick(parseInt(el.dataset.m, 10), parseInt(el.dataset.i, 10)); break;
    case 'find-mode': ui.findMode = el.dataset.mode; focusAfter = '[data-act=find-mode][data-mode="' + el.dataset.mode + '"]'; render(); break;
    case 'rain-plan': rainDialog(t, parseInt(el.dataset.day, 10)); break;
    case 'est-limit': { var E = estimate(t); t.budgetLimit = Math.ceil(E.total / 1000) * 1000; commit(); focusAfter = '#limit'; render(); toast('予算の上限を ' + yen(t.budgetLimit) + '（1 人あたり）にしました。見積もりは目安です。', {kind:'success'}); break; }
    case 'find-pick': findPick(parseInt(el.dataset.i, 10)); break;
    case 'find-more': findState().shown += 12; focusAfter = '.fgrid > li:nth-child(' + (findState().shown - 11) + ') [data-act=find-pick]'; render(); break;
    case 'sample': var s = sampleTrip(); data.trips.push(s); commit(); go('#trip-' + s.id + '-schedule'); toast('見本の旅を入れました。自由に書き換えたり、削除したりできます。', {kind:'success'}); break;
    case 'export': exportDialog(); break;
    case 'import': importDialog(); break;
    case 'add-item': itemDialog(t, null, parseInt(el.dataset.day, 10)); break;
    case 'edit-item': itemDialog(t, find(t.items, el.dataset.id)); break;
    case 'route': { var ri = find(t.items, el.dataset.id); if (ri) routeDialog(t, ri); break; }
    case 'item-to-stay': { var si = find(t.items, el.dataset.id); if (si) itemToStay(t, si); break; }
    case 'add-exp': expDialog(t); break;
    case 'edit-exp': expDialog(t, find(t.expenses, el.dataset.id)); break;
    case 'add-note': noteDialog(t); break;
    case 'edit-note': noteDialog(t, find(t.notes, el.dataset.id)); break;
    case 'add-contact': contactDialog(t); break;
    case 'go-today': e.preventDefault(); ui.scrollToday = true; ui.schedView = 'day'; go('#trip-' + el.dataset.id + '-schedule'); break;
    case 'reorder': var rd = parseInt(el.dataset.day, 10); ui.reorderDay = ui.reorderDay === rd ? null : rd; focusAfter = '#reorder-' + rd; render(); break;
    case 'mv': moveItem(t, find(t.items, el.dataset.id), parseInt(el.dataset.dir, 10)); break;
    case 'rec-edit': recDayDialog(t, +el.dataset.day); break;
    case 'rec-review': recReviewDialog(t); break;
    case 'rec-photo': recPhotoDialog(t, +el.dataset.day, el.dataset.id); break;
    case 'rec-add': ui.recDay = +el.dataset.day; var rf = document.getElementById('rec-file'); if (rf) rf.click(); break;
    case 'cover-photo': var fi = document.getElementById('cover-file'); if (fi) fi.click(); break;
    case 'cover-photo-del': var snapP = t.coverPhoto; delete t.coverPhoto; commit(); focusAfter = '[data-act="cover-photo"]'; render(); toast('表紙の写真を外しました。', {action:'元に戻す', onAction:function(){ t.coverPhoto = snapP; commit(); render(); }}); break;
    case 'open-ref': openRef(el.dataset.trip, el.dataset.kind, el.dataset.id); break;
    case 'cand-wish':
      var sp = cand.spots.list.filter(function(x){ return x.name === el.dataset.name; })[0]; if (!sp) break;
      var had = t.wishes.filter(function(w){ return w.name === sp.name && !w.day; })[0];
      focusAfter = '#' + el.id;
      if (had) { t.wishes.splice(t.wishes.indexOf(had), 1); commit(); render(); toast('「' + sp.name + '」を気になる所から外しました。'); break; }
      if (t.wishes.some(function(w){ return w.name === sp.name; })) { toast('「' + sp.name + '」はもう日程に入っています。'); break; }
      t.wishes.push({id:uid(), name:sp.name, place:sp.name, note:[sp.desc].concat(sp.heritage || []).filter(Boolean).join('・'), url:sp.web || sp.url || '', rainy:sp.indoor, source:sp.wiki ? 'wikipedia' : 'osm', refs:{wiki:sp.wiki ? sp.url : '', osm:sp.osmUrl || '', official:sp.web || ''}, lat:sp.lat, lng:sp.lng, cat:'sight',
        photo:sp.img && sp.credit ? {src:sp.img, credit:sp.credit} : null, likes:{}});
      commit(); render(); toast('「' + sp.name + '」を気になる所に入れました。', {kind:'success'}); break;
    case 'wish-like':
      var wl = find(t.wishes, el.dataset.id); if (!wl) break;
      wl.likes = wl.likes || {}; wl.likes[el.dataset.m] = !wl.likes[el.dataset.m]; if (!wl.likes[el.dataset.m]) delete wl.likes[el.dataset.m];
      commit(); focusAfter = '[data-act="wish-like"][data-id="' + wl.id + '"][data-m="' + el.dataset.m + '"]'; render(); break;
    case 'wish-pick': ui.pickWish = ui.pickWish === el.dataset.id ? null : el.dataset.id; focusAfter = ui.pickWish ? '#wcard-' + el.dataset.id + ' .wpick__day' : '#wish-pick-' + el.dataset.id; render(); break;
    case 'wish-to-day': var wd = find(t.wishes, el.dataset.id); if (wd) wishToDay(t, wd, +el.dataset.day); break;
    case 'spot-more': ui.spotMore = true; refreshCand(); break;
    case 'spots-retry': loadSpots(t, true); break;
    case 'hotels-retry': loadHotels(t, true); break;
    case 'osm-hotels-retry': loadOsmHotels(t, true); break;
    case 'osm-hotels-go': loadOsmHotels(t); break;
    case 'wx-retry': loadWeather(t, true); break;
    case 'events-retry': loadEvents(t, true); break;
    case 'events-all': ev.all = !ev.all; refreshEvents(); break;
    case 'ev-wish':
      var ew = ev.list[parseInt(el.dataset.i, 10)]; if (!ew) break;
      t.wishes.push({id:uid(), cat:'sight', likes:{}, name:ew.name, place:t.destination || '', note:evWhenText(ew) + '。今年の日程は公式で確かめる', url:ew.web || ew.url, rainy:false, source:'wikipedia', refs:{wiki:ew.url, official:ew.web || ''}, lat:ew.lat, lng:ew.lng});
      commit(); render(); toast('「' + ew.name + '」を行きたい所に入れました。', {kind:'success'}); break;
    case 'map-day': mapSt.day = +el.dataset.day; mapSt.refit = true; focusAfter = '[data-act="map-day"][data-day="' + el.dataset.day + '"]'; render(); break;
    case 'map-zoom': mapZoom(+el.dataset.dz); break;
    case 'map-fit': mapSt.refit = true; focusAfter = '[data-act="map-fit"]'; render(); break;
    case 'map-pin': mapSt.sel = el.dataset.id; drawMap(t); var ms = document.getElementById('map-sel'); if (ms) ms.innerHTML = mapSelCard(t); var pb = $('.tpin[data-id="' + el.dataset.id + '"]'); if (pb) pb.focus(); break;
    case 'map-locate': mapLocateAll(t); break;
    case 'draft': draftDialog(t); break;
    case 'prog-next': progNext(t, el.dataset.step); break;
    case 'locate': locateDay(t, parseInt(el.dataset.day, 10)); break;
    case 'foods-go': loadFoods(t); break;
    case 'foods-retry': loadFoods(t, true); break;
    case 'food-more': ui.foodMore = true; refreshFoods(); break;
    case 'food-wish':
      var fd = foods.list[parseInt(el.dataset.i, 10)]; if (!fd) break;
      t.wishes.push({id:uid(), cat:'food', likes:{}, name:fd.name, place:fd.name, note:FOOD_KINDS.filter(function(k){ return k.id === fd.kind; })[0].label, url:fd.web || '', rainy:true, source:'osm', lat:fd.lat, lng:fd.lng});
      commit(); render(); toast('「' + fd.name + '」を行きたい所に入れました。', {kind:'success'}); break;
    case 'hotel-more': ui.hotelMore = true; refreshCand(); break;
    case 'osm-stay':
      var oh = osmHotels.list[parseInt(el.dataset.i, 10)]; if (!oh) break;
      t.stays.push({id:uid(), name:oh.name, day:1, nights:Math.max(1, t.days - 1), checkin:'', checkout:'', address:oh.address, phone:oh.tel, rooms:'', memo:oh.web || '', breakfast:false, dinner:false, book:'need', lat:oh.lat, lng:oh.lng});
      commit(); render(); toast('「' + oh.name + '」を宿に入れました。料金と空室を確かめて予約したら「予約済み」に直します。', {kind:'success'}); break;
    case 'cand-stay':
      var ho = cand.hotels.list[parseInt(el.dataset.i, 10)]; if (!ho) break;
      t.stays.push({id:uid(), name:ho.name, day:1, nights:Math.max(1, t.days - 1), checkin:'', checkout:'', address:ho.address, phone:ho.tel, rooms:'', memo:[ho.access, ho.url].filter(Boolean).join('\n'), breakfast:/朝食/.test(ho.meals), dinner:/夕食/.test(ho.meals), book:'need'});
      commit(); render(); toast('「' + ho.name + '」を宿に入れました。予約したら「予約済み」に直します。', {kind:'success'}); break;
    case 'undo': if (histGo(-1)) toast('元に戻しました。'); break;
    case 'redo': if (histGo(1)) toast('やり直しました。'); break;
    case 'book':
      var isSt = el.dataset.stay === '1', br = (isSt ? t.stays : t.items).filter(function(x){ return x.id === el.dataset.id; })[0];
      if (br) bookDialog(t, br, isSt); break;
    case 'rec-check': recCheck(t, scheduleChecks(t)[parseInt(el.dataset.i, 10)]); break;
    case 'rec-pack': var ps = packSuggestions(t)[parseInt(el.dataset.i, 10)]; if (ps) { t.packing.push({id:uid(), group:ps.group, name:ps.name, done:false}); commit(); focusAfter = '#rec-pack-' + el.dataset.i; render(); if (!$(focusAfter)) focusFirst('[data-act=rec-pack]', '[data-act=rec-pack-all]'); toast('「' + ps.name + '」を持ち物に足しました。', {kind:'success'}); } break;
    case 'rec-pack-all': var all2 = packSuggestions(t); all2.forEach(function(x){ t.packing.push({id:uid(), group:x.group, name:x.name, done:false}); }); commit(); render(); toast('持ち物を ' + all2.length + NB + '個足しました。いらないものは「持ち物」で削除します。', {kind:'success'}); break;
    case 'ask-stop': if (ask.ctl) ask.ctl.abort(); break;
    case 'ask-add-pack': var ap = ask.results && ask.results.items[parseInt(el.dataset.i, 10)]; if (ap) { t.packing.push({id:uid(), group:PACK_GROUPS.indexOf(ap.group) >= 0 ? ap.group : 'その他', name:String(ap.name).slice(0, 60), done:false}); commit(); focusAfter = '#ask-go'; render(); toast('「' + ap.name + '」を持ち物に足しました。', {kind:'success'}); } break;
    case 'ask-add-wish': var aw = ask.results && ask.results.items[parseInt(el.dataset.i, 10)]; if (aw) { t.wishes.push({id:uid(), name:String(aw.name).slice(0, 80), place:String(aw.area || '').slice(0, 80), note:String(aw.why || '').slice(0, 120), rainy:aw.rainy === true, source:'claude'}); commit(); focusAfter = '#ask-go'; render(); toast('「' + aw.name + '」を行きたい所に足しました。日程に入れるときは「行きたい所」から開きます。', {kind:'success'}); } break;
    case 'share-open': shareDialog(t); break;
    case 'shared-import':
      if (!ui.shared || !ui.shared.trip) break;
      var sc = clone(ui.shared.trip); if (find(data.trips, sc.id)) sc.id = uid();
      data.trips.push(normalizeTrip(sc)); commit(); ui.shared = null;
      focusAfter = '#tab-schedule'; go('#trip-' + sc.id + '-schedule');
      toast('「' + (sc.title || '名前のない旅') + '」を一覧に入れました。', {kind:'success'});
      break;
    case 'sched-view': ui.schedView = el.dataset.view; focusAfter = '[data-view="' + el.dataset.view + '"]'; render(); break;
    case 'open-day': ui.schedView = 'day'; focusAfter = '#add-day-' + el.dataset.day; render(); var sec = document.getElementById('day-' + el.dataset.day); if (sec) sec.scrollIntoView({block:'start'}); break;
    case 'add-pay': payDialog(t); break;
    case 'edit-pay': payDialog(t, find(t.payments, el.dataset.id)); break;
    case 'pack-copy': packCopyDialog(t); break;
    case 'pack-who': ui.packWho = el.dataset.id; focusAfter = '[data-act=pack-who][aria-checked=true]'; render(); break;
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
      PACK_GROUPS.forEach(function(g){ PACK_PRESET[g].forEach(function(name){ if (!have[name]) { t.packing.push({id:uid(), group:g, name:name, done:false, share:/救急|常備薬|モバイルバッテリー|延長コード|ガイドブック|ゴミ袋|レジャーシート/.test(name), doneBy:{}}); n++; } }); });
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
      data = staleDraft.data; data.trips.forEach(normalizeTrip); staleDraft = null; commit(); histReset(); route();
      toast('残っていた変更を開きました。よければ「保存」を押してください。', {kind:'success'});
      break;
    case 'draft-drop': staleDraft = null; lsDel(); renderBanner(); toast('残っていた変更を削除しました。'); break;
  }
});
function find(arr, id){ for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i]; return null; }
function confirmDeleteTrip(t){
  openDialog({
    title: '「' + (t.title || '名前のない旅') + '」を削除しますか？', submitLabel: 'この旅を削除', cancelLabel: '削除しない', danger: true,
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
  if (el.dataset.act === 'pack-person') { var pp = find(t.packing, el.dataset.id); pp.doneBy[el.dataset.m] = el.checked; commit(); focusAfter = '#' + el.id; render(); return; }
  if (el.dataset.act === 'pack-toggle') { var p = find(t.packing, el.dataset.id); p.done = el.checked; commit(); focusAfter = '#pack-' + p.id; render(); return; }
  if (el.dataset.act === 'prep-toggle') { var P1 = prepState(t), k1 = el.dataset.key; if (/^c-/.test(k1)) { var cc = find(P1.custom, k1.slice(2)); if (cc) cc.done = el.checked; } else if (el.checked) P1.done[k1] = true; else delete P1.done[k1]; commit(); focusAfter = '#' + el.id; render(); return; }
  if (el.dataset.act === 'bk-opt') { t.booklet[el.dataset.key] = el.checked; commit(); layoutBooklet(); return; }
  if (el.dataset.bind) bindChange(el, true);
});
document.addEventListener('change', function(e){
  var f = e.target.form; if (!f || ['spot-filter', 'hotel-filter', 'osm-hotel-filter', 'food-filter'].indexOf(f.dataset.form) < 0) return;
  var t = trip(); if (!t) return;
  if (f.dataset.form === 'food-filter') {
    var fk = ff.base + '|' + ff.radius;
    ff = {kinds:$$('input[name=kind]:checked', f).map(function(x){ return x.value; }), base:f.elements.base.value, radius:f.elements.radius.value, lunch:f.elements.lunch.checked, dinner:f.elements.dinner.checked};
    ui.foodMore = false;
    if (fk !== ff.base + '|' + ff.radius && foods.status !== 'idle') loadFoods(t); else refreshFoods();
    return;
  }
  if (f.dataset.form === 'osm-hotel-filter') {
    var r1 = ohf.radius;
    ohf = {kinds:$$('input[name=kind]:checked', f).map(function(x){ return x.value; }), tier:f.elements.tier.value, radius:f.elements.radius.value, sort:f.elements.sort.value};
    ui.hotelMore = false;
    if (r1 !== ohf.radius && osmHotels.status !== 'idle') loadOsmHotels(t); else refreshCand();
    return;
  }
  if (f.dataset.form === 'spot-filter') {
    var r0 = cand.sf.radius;
    cand.sf = {types:$$('input[name=type]:checked', f).map(function(x){ return x.value; }), rainy:f.elements.rainy.checked, official:f.elements.official.checked, radius:+f.elements.radius.value, sort:f.elements.sort.value};
    ui.spotMore = false;
    if (r0 !== cand.sf.radius) loadSpots(t, true); else refreshCand();
  } else {
    cand.hf = {max:f.elements.max.value, min:f.elements.min.value, rooms:f.elements.rooms.value, radius:f.elements.radius.value, sort:f.elements.sort.value, cond:$$('input[name=cond]:checked', f).map(function(x){ return x.value; })};
    loadHotels(t);
  }
});
document.addEventListener('input', function(e){
  if (e.target.id === 'search-q') { ui.q = e.target.value; var sq = document.getElementById('side-q'); if (sq) sq.value = ui.q; var rs = document.getElementById('search-results'); if (rs) rs.innerHTML = searchResultsHtml(ui.q); return; }
  if (e.target.id === 'ask-cond') { ask.cond = e.target.value; return; }
  if (e.target.classList.contains('quick__input')) { e.target.removeAttribute('aria-invalid'); var pv = document.getElementById(e.target.getAttribute('aria-describedby')); if (pv) pv.innerHTML = quickPreview(parseQuick(e.target.value)); return; }
  if (e.target.name === 'askKind') { ask.kind = e.target.value; return; }
if (e.target.dataset && e.target.dataset.bind && e.target.type !== 'radio' && e.target.type !== 'date') bindChange(e.target, false); });
function setFieldError(el, msg){
  var hint = $('#' + el.id + '-hint');
  if (msg) { el.setAttribute('aria-invalid', 'true'); if (hint) { if (hint.dataset.orig == null) hint.dataset.orig = hint.textContent; hint.textContent = msg; hint.classList.add('km1-hint--error'); } }
  else { el.removeAttribute('aria-invalid'); if (hint && hint.dataset.orig != null) { hint.textContent = hint.dataset.orig; hint.classList.remove('km1-hint--error'); } }
}
function bindChange(el, final){
  var t = trip(); if (!t) return;
  var k = el.dataset.bind, v = el.value;
  if (k === 'title' || k === 'destination' || k === 'theme') {
    var changed = t[k] !== v.trim(); t[k] = v.trim(); commit(); if (final) refreshHead();
    if (k === 'destination' && final && t.destination && (changed || el.dataset.kicked !== t.destination)) { el.dataset.kicked = t.destination; candNotice(t); }
    if (k === 'destination' && final) { var abs = document.getElementById('abroad-sec'); if (abs) abs.outerHTML = abroadSection(t); }
    return;
  }
  if (/^(meet|disband)\.(time|place)$/.test(k)) { var kk = k.split('.'); t[kk[0]][kk[1]] = v.trim(); commit(); return; }
  if (k === 'cover') { t.cover = v; commit(); return; }
  if (k === 'coverStyle') { t.coverStyle = v; commit(); return; }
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
  if (f.dataset.form === 'side-search') { e.preventDefault(); ui.q = f.elements.q.value; focusAfter = '#search-q'; go('#search'); return; }
  if (f.dataset.form === 'search') { e.preventDefault(); var r0 = document.getElementById('search-results'); if (r0) r0.innerHTML = searchResultsHtml(ui.q || ''); return; }
  if (f.dataset.form === 'ask') { e.preventDefault(); var ck = f.querySelector('input[name=askKind]:checked'); if (ck) ask.kind = ck.value; ask.cond = f.elements.cond.value.trim(); runAsk(trip()); return; }
  if (f.dataset.form === 'quick') {
    e.preventDefault();
    var tq = trip(), dq = parseInt(f.dataset.day, 10), inp = f.elements.q, text = inp.value.trim();
    if (!text) { inp.focus(); return; }
    var added = quickAdd(tq, dq, text);
    if (!added) { inp.setAttribute('aria-invalid', 'true'); $('#quick-pv-' + dq).innerHTML = '<span class="quick__err">' + icon('status-error') + '予定の名前を入れてください。時刻や費用だけでは追加できません。</span>'; inp.focus(); return; }
    commit(); focusAfter = '#quick-' + dq; render();
    toast('「' + added.title + '」を' + dq + NB + '日目に追加しました。', {kind:'success', action:'詳しく直す', onAction:function(){ itemDialog(tq, added); }});
    return;
  }
  if (f.dataset.form !== 'pack-add') return;
  e.preventDefault();
  var t = trip(), name = f.elements.name.value.trim();
  if (!name) { setFieldError(f.elements.name, '持ち物の名前を入力してください。'); f.elements.name.focus(); return; }
  t.packing.push({id:uid(), group:f.elements.group.value, name:name, done:false, share:false, doneBy:{}});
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

/* 元に戻す・やり直す：Ctrl+Z / ⌘Z と Ctrl+Shift+Z / Ctrl+Y。入力欄の中では文字の取り消しに任せる */
document.addEventListener('keydown', function(e){
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  var k = e.key.toLowerCase(); if (k !== 'z' && k !== 'y') return;
  var el = document.activeElement;
  if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
  if ($('.dlg[open], dialog[open]')) return;
  var redo = k === 'y' || e.shiftKey;
  if (histGo(redo ? 1 : -1)) { e.preventDefault(); toast(redo ? 'やり直しました。' : '元に戻しました。'); }
});
document.addEventListener('focusout', function(){ histBreak(); });
window.addEventListener('hashchange', route);
document.addEventListener('toggle', function(e){ if (e.target.classList && e.target.classList.contains('bk-parts')) ui.partsOpen = e.target.open; }, true);

/* ---------- 起動 ---------- */
var sprite = document.createElement('div');
sprite.innerHTML = SPRITE;
var svg = sprite.firstChild; svg.setAttribute('class', 'icon-sprite'); svg.setAttribute('aria-hidden', 'true'); svg.removeAttribute('style');
document.body.insertBefore(svg, document.body.firstChild);

histReset();
setTimeout(photoSweep, 3000);
route();
if (ssGet(SS_KEY)) { ssDel(SS_KEY); toast('保存しました。共有したリンクにも新しい内容が出ます。', {kind:'success'}); }

(function connect(tries){
  if (window.claude && typeof window.claude.use === 'function') {
    Promise.resolve().then(function(){ return window.claude.use('artifact'); }).then(function(api){
      store.api = api || null; store.checked = true; renderBar();
    }, function(){ store.checked = true; renderBar(); });
    Promise.resolve().then(function(){ return window.claude.use('sample'); }).then(function(api){
      store.sample = api || null; if (api && ui.view === 'trip' && ui.tab === 'recommend') render();
    }, function(){});
    Promise.resolve().then(function(){ return window.claude.use('downloads'); }).then(function(api){
      store.downloads = api || null; if (api && ui.view === 'booklet') render();
    }, function(){});
  } else if (tries < 20) setTimeout(function(){ connect(tries + 1); }, 500);
  else { store.checked = true; }
})(0);

/* 並べ替え: 上下の予定と入れ替える */
function addMin(s, d){ var m = minutesOf(s); if (m == null) return s; m = Math.max(0, Math.min(1439, m + d)); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function moveItem(t, x, dir){
  if (!x || !moveItemCore(t, x, dir)) return;
  commit(); focusAfter = '#mv-' + (dir < 0 ? 'up' : 'down') + '-' + x.id;
  render();
  if (!$(focusAfter)) { var other = $('#mv-' + (dir < 0 ? 'down' : 'up') + '-' + x.id); if (other) other.focus(); }
}
function moveItemCore(t, x, dir){
  if (!x) return false;
  var list = sortItems(t.items.filter(function(it){ return it.day === x.day; }));
  var i = list.indexOf(x), j = i + dir; if (j < 0 || j >= list.length) return false;
  var y = list[j], keys = list.map(sortKey);
  if (x.start && y.start) {
    // 時刻のある予定どうし: 前にある方の開始時刻から、入れ替えた順に並べ直す（それぞれの長さは変えない）
    var first = dir < 0 ? y : x, second = dir < 0 ? x : y;
    var s0 = first.start, gap = Math.max(0, minutesOf(second.start) - minutesOf(first.end || first.start));
    var len2 = second.end ? minutesOf(second.end) - minutesOf(second.start) : null, len1 = first.end ? minutesOf(first.end) - minutesOf(first.start) : null;
    second.start = s0; if (len2 != null) second.end = addMin(s0, len2);
    first.start = addMin(s0, (len2 != null ? len2 : 0) + gap); if (len1 != null) first.end = addMin(first.start, len1);
  } else {
    // 時刻のない予定を動かす（時刻のある予定と入れ替えるときは、時刻のない方を動かす）
    var mover = x.start ? y : x, k = list.indexOf(mover), d2 = x.start ? -dir : dir;
    var a = keys[k + d2], b = keys[k + 2 * d2];
    var lo = d2 < 0 ? (b != null ? b : a - 2) : a, hi = d2 < 0 ? a : (b != null ? b : a + 2);
    mover.slot = (lo + hi) / 2;
  }
  return true;
}
/* 表紙の写真: 長い辺 1600 px の JPEG に縮めて入れる */
document.addEventListener('change', function(e){
  if (e.target.id !== 'rec-file') return;
  var t = trip(); if (!t || !ui.recDay) return;
  var fs = e.target.files; addPhotos(t, ui.recDay, fs); e.target.value = '';
});
document.addEventListener('change', function(e){
  if (e.target.id !== 'cover-file') return;
  var f = e.target.files && e.target.files[0], t = trip(); if (!f || !t) return;
  if (!/^image\//.test(f.type)) { toast('画像のファイルを選んでください。', {kind:'warning'}); return; }
  var img = new Image(), url = URL.createObjectURL(f);
  img.onload = function(){
    var k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    t.coverPhoto = c.toDataURL('image/jpeg', 0.82); commit(); focusAfter = '[data-act="cover-photo"]'; render();
    toast('表紙に写真を入れました。', {kind:'success'});
  };
  img.onerror = function(){ URL.revokeObjectURL(url); toast('この画像は読み込めませんでした。JPEG か PNG を選んでください。', {kind:'danger'}); };
  img.src = url;
});

function focusFirst(){ for (var i = 0; i < arguments.length; i++) { var el = $(arguments[i]); if (el) { el.focus(); return; } } }
/* 日程の見直しの「足す」「決める」 */
function recCheck(t, c){
  if (!c) return;
  if (c.act === 'goto-info') { focusAfter = '#meet-time'; go('#trip-' + t.id + '-info'); return; }
  if (c.act === 'goto-stay') { go('#trip-' + t.id + '-stay'); stayDialog(t); return; }
  if (c.act === 'goto-events') { go('#trip-' + t.id + '-wish'); var es = document.getElementById('cand-events-title'); if (es) { es.tabIndex = -1; es.scrollIntoView({block:'start'}); es.focus(); } return; }
  if (c.act === 'edit-item') { itemDialog(t, find(t.items, c.id)); return; }
  if (c.act === 'goto-tab') { go('#trip-' + t.id + '-' + c.tab); return; }
  if (c.act === 'season-web') { window.open('https://www.google.com/search?q=' + encodeURIComponent(c.q), '_blank', 'noopener'); return; }
  if (c.act === 'rain-plan') { rainDialog(t, c.day); return; }
  if (c.act === 'item-to-stay') { var si = find(t.items, c.id); if (si) itemToStay(t, si); return; }
  if (c.act === 'book') { var bi = find(t.items, c.id); bookDialog(t, bi || find(t.stays, c.id), !bi); return; }
  if (c.act === 'open-day') { ui.schedView = 'day'; focusAfter = '#add-day-' + c.day; go('#trip-' + t.id + '-schedule'); var sec = document.getElementById('sec-day-' + c.day); if (sec) sec.scrollIntoView({block:'start'}); return; }
  if (c.act === 'add-item-at') { itemDialog(t, null, c.day, {start:c.start || '', cat:c.cat || 'sight', title:c.title || ''}); return; }
  if (c.act === 'fill-gap') {
    var open = t.wishes.filter(function(w){ return !w.day; });
    if (!open.length) { itemDialog(t, null, c.day, {start:c.start}); toast('行きたい所がまだないので、空いた時間に予定を足します。', {kind:'info'}); return; }
    openDialog({title:c.day + NB + '日目 ' + tm(c.start) + ' からの空き時間', submitLabel:'日程に入れる',
      body:field('g-wish', '入れる行きたい所', '<select class="km1-select" id="g-wish" name="wish">' + open.map(function(w){ return '<option value="' + esc(w.id) + '">' + esc(w.name + (w.rainy ? '（雨の日も行ける）' : '')) + '</option>'; }).join('') + '</select>', '次の画面で時刻を直せます。'),
      onSubmit:function(f){
        var w = find(t.wishes, val(f, 'wish')); if (!w) return false;
        dlgState.focusSel = null;
        setTimeout(function(){ itemDialog(t, null, c.day, {title:w.name, place:w.place, memo:w.note, url:w.url, cat:'sight', start:c.start, source:w.source || ''}, function(rec){ w.day = rec.day; }); }, 0);
        return true;
      }});
  }
}

/* 電波がなくても開けるように（GitHub Pages で直接開いたときだけ） */
if (!inFrame && 'serviceWorker' in navigator && /github\.io$/.test(location.hostname)) {
  try { navigator.serviceWorker.register('sw.js').then(function(){ store.offline = true; if (ui.view === 'list' || !ui.view) render(); }, function(){}); } catch(e){}
}

window.addEventListener('resize', function(){ if (document.getElementById('tmap')) { var t = trip(); if (t) drawMap(t); } });
