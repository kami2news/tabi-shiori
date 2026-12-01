/* ---------- 編集の画面（タブの中身） ---------- */
function secHead(title, opt){
  opt = opt || {};
  return '<div class="sec-head"><h2 class="sec-title"' + (opt.id ? ' id="' + opt.id + '"' : '') + '>' + title + '</h2>' +
    (opt.sub ? '<span class="sec-sub">' + opt.sub + '</span>' : '') +
    (opt.count != null ? '<span class="sec-count">' + opt.count + '</span>' : '') +
    (opt.end ? '<span class="sec-head__end">' + opt.end + '</span>' : '') + '</div>';
}
function addBtn(act, label, id, extra){
  return '<button type="button" class="km1-btn km1-btn--sm" data-act="' + act + '"' + (id ? ' id="' + id + '"' : '') + (extra || '') + '>' + icon('add') + '<span>' + label + '</span></button>';
}
/* 押すと編集のダイアログが開く一覧の行 */
function editRow(o){
  return '<li class="km1-li' + (o.cls ? ' ' + o.cls : '') + '"><button type="button" class="km1-li__primary" data-act="' + o.act + '" data-id="' + esc(o.id) + '" id="' + o.domId + '">' +
    (o.time != null ? '<span class="km1-li__time num">' + o.time + '</span>' : '') +
    (o.lead ? '<span class="km1-li__lead">' + o.lead + '</span>' : '') +
    '<span class="km1-li__text"><span class="km1-li__title">' + (o.mark || '') + '<span>' + o.title + '</span>' + (o.badges || '') + '</span>' +
    (o.desc ? '<span class="km1-li__desc">' + o.desc + '</span>' : '') + '</span>' +
    (o.meta ? '<span class="km1-li__meta num">' + o.meta + '</span>' : '') + '</button></li>';
}
function badge(text, kind){ return '<span class="km1-badge ' + (kind ? 'km1-badge--' + kind : 'km1-badge--outline') + ' row-badge">' + text + '</span>'; }
function emptyRow(text){ return '<p class="empty-row">' + text + '</p>'; }

/* 日程 */
function sortItems(items){
  return items.slice().sort(function(a, b){
    if (!a.start && !b.start) return 0;
    if (!a.start) return 1; if (!b.start) return -1;
    return a.start.localeCompare(b.start);
  });
}
function sortByDay(items){ return items.slice().sort(function(a, b){ return (a.day - b.day) || (a.start || '99').localeCompare(b.start || '99'); }); }
function itemCostTotal(t, it){ var c = Number(it.cost) || 0; return it.costUnit === 'total' ? c : c * memberCount(t); }
function costLabel(t, amount, unit){ return amount ? yen(amount) + (unit === 'total' ? '' : '/人') : ''; }
function itemDesc(it){
  var parts = [cat(it.cat).label];
  if (it.cat === 'move') {
    var m = [modeLabel(it.mode), it.service].filter(Boolean).join(' ');
    if (m) parts.push(m);
    if (it.from || it.to) parts.push((it.from || '?') + ' → ' + (it.to || '?'));
    if (it.seat) parts.push(it.seat);
  }
  if (it.place) parts.push(it.place);
  return parts.join(' · ');
}
function itemRow(t, it){
  return editRow({act:'edit-item', id:it.id, domId:'item-' + it.id,
    time:(it.start ? tm(it.start) : '<span class="muted">—</span><span class="sr">時刻なし</span>') + (it.end ? '<small>〜' + tm(it.end) + '</small>' : ''),
    mark:catMark(it.cat), title:esc(it.title), desc:esc(itemDesc(it)) + (it.memo ? ' · メモあり' : ''),
    meta:it.cost ? esc(costLabel(t, it.cost, it.costUnit)) : ''});
}
function dayLabel(t, d){ var dt = dayDate(t, d); return d + '日目' + (dt ? ' ' + md(dt) : ''); }
function panelSchedule(t){
  var h = '';
  if (t.meet.time || t.meet.place) h += '<p class="meet-line">' + icon('people') + '<span><b>集合</b> ' + esc([tm(t.meet.time), t.meet.place].filter(Boolean).join(' ')) + '</span></p>';
  var used = {}; t.items.forEach(function(it){ used[it.cat] = 1; });
  for (var d = 1; d <= t.days; d++) {
    var items = sortItems(t.items.filter(function(it){ return it.day === d; }));
    var dt = dayDate(t, d), title = t.dayTitles[d] || '';
    h += '<section class="sec" aria-labelledby="day-' + d + '">' +
      secHead('<span class="num">' + d + '</span>日目', {id:'day-' + d, sub:(dt ? md(dt) : '') + (title ? '<span class="day-title">' + esc(title) + '</span>' : ''), count:items.length + NB + '件',
        end:'<button type="button" class="km1-btn km1-btn--sm km1-btn--subtle" data-act="day-title" data-day="' + d + '" id="day-title-' + d + '">' + icon('edit') + '<span>' + (title ? '題名を直す' : '題名を付ける') + '<span class="sr">（' + d + '日目）</span></span></button>' +
          addBtn('add-item', '予定を追加<span class="sr">（' + d + '日目）</span>', 'add-day-' + d, ' data-day="' + d + '"')});
    if (items.length) h += '<ul class="km1-list km1-list--dividers">' + items.map(function(it){ return itemRow(t, it); }).join('') + '</ul>';
    else h += emptyRow('この日の予定はまだありません。「予定を追加」から入れるか、「行きたい所」から日程に入れます。');
    h += '</section>';
  }
  if (t.disband.time || t.disband.place) h += '<p class="meet-line">' + icon('flag') + '<span><b>解散</b> ' + esc([tm(t.disband.time), t.disband.place].filter(Boolean).join(' ')) + '</span></p>';
  var out = t.items.filter(function(it){ return it.day > t.days || it.day < 1; });
  if (out.length) {
    h += '<section class="sec"><div class="km1-alert km1-alert--warning"><span class="km1-alert__icon">' + icon('status-warning') + '</span><div class="km1-alert__body"><p class="km1-alert__title">どの日にも入っていない予定が ' + out.length + NB + '件あります</p>' +
      '<p class="km1-alert__text">旅の日数を短くしたためです。予定を開いて日を選び直すと、日程に戻ります。</p></div></div>' +
      '<ul class="km1-list km1-list--dividers">' + sortItems(out).map(function(it){ return itemRow(t, it); }).join('') + '</ul></section>';
  }
  var ids = CATS.filter(function(c){ return used[c.id]; }).map(function(c){ return c.id; });
  if (ids.length) h += '<section class="sec">' + secHead('種類の見分け方') + '<div style="margin-top:12px">' + catLegend(ids) + '</div></section>';
  return h;
}

/* 行きたい所 */
function panelWish(t){
  var open = t.wishes.filter(function(w){ return !w.day; }), done = t.wishes.filter(function(w){ return w.day; });
  var row = function(w){
    return editRow({act:'edit-wish', id:w.id, domId:'wish-' + w.id, lead:icon('location'), title:esc(w.name),
      badges:(w.rainy ? badge('雨の日も行ける') : '') + (w.day ? badge(w.day + '日目に入れた', 'success') : ''),
      desc:esc([w.place, w.note].filter(Boolean).join(' · '))});
  };
  var h = '<section class="sec">' + secHead('行きたい所', {count:open.length + NB + '件', end:addBtn('add-wish', '行きたい所を追加', 'add-wish')}) +
    '<p class="sec-note">時間があれば寄りたい所や、雨の日の代わりの候補を残しておきます。開いて「日程に入れる」を押すと、予定として足せます。</p>';
  h += open.length ? '<ul class="km1-list km1-list--dividers">' + open.map(row).join('') + '</ul>' : emptyRow('行きたい所はまだありません。');
  h += '</section>';
  if (done.length) h += '<section class="sec">' + secHead('日程に入れた所', {count:done.length + NB + '件'}) + '<ul class="km1-list km1-list--dividers">' + done.map(row).join('') + '</ul></section>';
  return h;
}

/* 持ち物とお土産 */
function packGroups(t){
  var g = PACK_GROUPS.slice();
  t.packing.forEach(function(p){ if (g.indexOf(p.group) < 0) g.push(p.group); });
  return g;
}
function panelPacking(t){
  var done = t.packing.filter(function(p){ return p.done; }).length, all = t.packing.length;
  var pct = all ? Math.round(done / all * 100) : 0;
  var h = '<section class="sec">' + secHead('持ち物', {count:done + ' / ' + all, end:'<button type="button" class="km1-btn km1-btn--sm" data-act="pack-preset">' + icon('task-list') + 'よく使う持ち物をまとめて追加</button>'});
  if (all) h += '<div class="km1-progress' + (done === all ? ' km1-progress--success' : '') + '" style="margin-top:12px"><div class="km1-progress__head"><span class="km1-progress__label">準備できた持ち物</span><span class="km1-progress__value num">' + (done === all ? 'すべて準備済み' : done + ' / ' + all + NB + '個') + '</span></div>' +
    '<div class="km1-progress__track" role="progressbar" aria-label="準備できた持ち物" aria-valuemin="0" aria-valuemax="' + all + '" aria-valuenow="' + done + '"><div class="km1-progress__bar" style="width:' + pct + '%"></div></div></div>';
  h += '<form class="pack-add" data-form="pack-add" novalidate>' +
    '<div class="km1-field"><label class="km1-label" for="pack-name">持ち物の名前</label><input class="km1-input" id="pack-name" name="name" autocomplete="off" aria-describedby="pack-name-hint"></div>' +
    '<div class="km1-field"><label class="km1-label" for="pack-group">分類</label><select class="km1-select" id="pack-group" name="group">' +
      PACK_GROUPS.map(function(g){ return '<option>' + esc(g) + '</option>'; }).join('') + '</select></div>' +
    '<button type="submit" class="km1-btn">' + icon('add') + '持ち物を追加</button></form>' +
    '<p class="km1-hint" id="pack-name-hint">例：カメラ。Enter キーでも追加できます。「必ず持つもの」の印や、みんなで使う物の担当は、行の「編集」から付けます。</p>';
  if (!all) h += emptyRow('持ち物はまだありません。上の欄から足すか、「よく使う持ち物をまとめて追加」を押します。');
  packGroups(t).forEach(function(g){
    var list = t.packing.filter(function(p){ return p.group === g; });
    if (!list.length) return;
    list.sort(function(a, b){ return (b.must ? 1 : 0) - (a.must ? 1 : 0); });
    h += '<h3 class="sub-title">' + esc(g) + ' <span class="sec-count">' + list.filter(function(p){ return p.done; }).length + ' / ' + list.length + '</span></h3><ul class="km1-list km1-list--dividers">' +
      list.map(function(p){
        return '<li class="km1-li' + (p.done ? ' pack-done' : '') + '"><div class="row-check"><label class="km1-check"><input type="checkbox" class="km1-check__box" data-act="pack-toggle" data-id="' + esc(p.id) + '" id="pack-' + esc(p.id) + '"' + (p.done ? ' checked' : '') + '><span class="pack-name">' + esc(p.name) + '</span>' +
          (p.must ? badge('必ず持つ', 'brand') : '') + (p.owner ? '<span class="pack-owner">担当 ' + esc(p.owner) + '</span>' : '') + '</label></div>' +
          '<span class="km1-li__trail"><button type="button" class="km1-btn km1-btn--subtle km1-btn--icon" data-act="pack-edit" data-id="' + esc(p.id) + '" id="pack-edit-' + esc(p.id) + '" aria-label="' + esc(p.name) + 'を編集">' + icon('edit') + '</button>' +
          '<button type="button" class="km1-btn km1-btn--subtle km1-btn--icon" data-act="pack-del" data-id="' + esc(p.id) + '" aria-label="' + esc(p.name) + 'を削除">' + icon('delete') + '</button></span></li>';
      }).join('') + '</ul>';
  });
  h += '</section>';
  var sum = t.souvenirs.reduce(function(a, x){ return a + (Number(x.budget) || 0); }, 0);
  h += '<section class="sec">' + secHead('お土産リスト', {count:t.souvenirs.filter(function(x){ return x.done; }).length + ' / ' + t.souvenirs.length, end:addBtn('add-souv', 'お土産を追加', 'add-souv')});
  h += t.souvenirs.length ? '<ul class="km1-list km1-list--dividers">' + t.souvenirs.map(function(x){
      return '<li class="km1-li' + (x.done ? ' pack-done' : '') + '"><div class="row-check"><label class="km1-check"><input type="checkbox" class="km1-check__box" data-act="souv-toggle" data-id="' + esc(x.id) + '" id="souv-' + esc(x.id) + '"' + (x.done ? ' checked' : '') + '><span class="pack-name">' + esc((x.to ? x.to + '：' : '') + (x.what || '')) + '</span>' +
        (x.budget ? '<span class="pack-owner num">' + esc(yen(x.budget)) + '</span>' : '') + '</label></div>' +
        '<span class="km1-li__trail"><button type="button" class="km1-btn km1-btn--subtle km1-btn--icon" data-act="edit-souv" data-id="' + esc(x.id) + '" id="souv-edit-' + esc(x.id) + '" aria-label="' + esc(x.to || x.what) + 'へのお土産を編集">' + icon('edit') + '</button></span></li>';
    }).join('') + '</ul>' + (sum ? '<p class="sec-note">お土産の予算の合計 <span class="num">' + esc(yen(sum)) + '</span>。予算のページには入りません。入れるときは「そのほかの費用」に足します。</p>' : '')
    : emptyRow('誰に何を買うかを残しておくと、買い忘れを防げます。');
  return h + '</section>';
}

/* 予算 */
function budget(t){
  var n = memberCount(t), byCat = {}, total = 0;
  t.items.forEach(function(it){ var v = itemCostTotal(t, it); if (v) { byCat[it.cat] = (byCat[it.cat] || 0) + v; total += v; } });
  t.expenses.forEach(function(x){ var v = (Number(x.amount) || 0) * (x.unit === 'total' ? 1 : n); if (v) { byCat[x.cat] = (byCat[x.cat] || 0) + v; total += v; } });
  return {n:n, total:total, per:total / n, byCat:byCat};
}
function panelBudget(t){
  var b = budget(t), max = 0;
  CATS.forEach(function(c){ max = Math.max(max, b.byCat[c.id] || 0); });
  var h = '<section class="sec"><div class="total"><div><p class="total__label">費用の合計（' + b.n + NB + '人分）</p><p class="total__big">' + Math.round(b.total).toLocaleString('ja-JP') + '<span class="unit">円</span></p></div>' +
    '<div><p class="total__label">1人あたり</p><p class="total__mid">' + Math.round(b.per).toLocaleString('ja-JP') + '<span class="unit">円</span></p></div></div>';
  if (!t.members.length) h += '<p class="sec-note">参加する人が入っていないため、1 人として計算しています。人数は「基本情報」で入れます。</p>';
  var lim = Number(t.budgetLimit) || 0;
  h += '<div class="limit"><div class="km1-field"><label class="km1-label" for="limit">予算の上限（1人あたり・円）</label><input class="km1-input num" id="limit" inputmode="numeric" data-bind="budgetLimit" value="' + (lim || '') + '" aria-describedby="limit-hint"></div>';
  if (lim) {
    var over = b.per > lim, w = Math.min(100, b.per / lim * 100);
    h += '<div class="km1-meter"><div class="km1-meter__row"><span class="km1-meter__label">上限に対する費用（1人あたり）</span><span class="km1-meter__value">' + esc(yen(b.per)) + ' / ' + esc(yen(lim)) + '</span></div>' +
      '<div class="km1-meter__track" role="meter" aria-label="上限に対する費用" aria-valuemin="0" aria-valuemax="' + lim + '" aria-valuenow="' + Math.round(b.per) + '"><div class="km1-meter__bar ' + (over ? 'km1-meter__bar--danger' : 'km1-meter__bar--brand') + '" style="left:0;width:' + w + '%"></div></div>' +
      '<span class="km1-hint' + (over ? ' km1-hint--error' : '') + '">' + (over ? '上限を ' + esc(yen(b.per - lim)) + ' こえています' : 'あと ' + esc(yen(lim - b.per)) + ' 使えます') + '</span></div>';
  }
  h += '</div><p class="km1-hint" id="limit-hint">空にすると上限なしになります。</p></section>';
  h += '<section class="sec">' + secHead('種類ごとの費用');
  if (!b.total) h += emptyRow('費用はまだありません。予定に費用を入れるか、下の「費用を追加」から入れます。');
  else h += '<ul class="bud-rows">' + CATS.filter(function(c){ return b.byCat[c.id]; }).map(function(c){
      var v = b.byCat[c.id];
      return '<li class="bud-row"><span class="bud-row__label">' + catMark(c.id) + esc(c.label) + '</span>' +
        '<span class="bud-row__bar" aria-hidden="true"><span class="km1-pat km1-pat--lg" data-pattern="' + c.pattern + '" style="--km1-cat:var(--cat-' + c.color + ');width:' + (v / max * 100).toFixed(1) + '%"></span></span>' +
        '<span class="bud-row__amt">' + esc(yen(v)) + '</span></li>';
    }).join('') + '</ul>';
  h += '</section>';
  var withCost = sortByDay(t.items.filter(function(it){ return it.cost; }));
  h += '<section class="sec">' + secHead('予定に入れた費用', {count:withCost.length + NB + '件'});
  h += withCost.length ? '<ul class="km1-list km1-list--dividers">' + withCost.map(function(it){
    return editRow({act:'edit-item', id:it.id, domId:'item-' + it.id, mark:catMark(it.cat), title:esc(it.title),
      desc:it.day + '日目' + (it.start ? ' ' + tm(it.start) : '') + ' · ' + esc(costLabel(t, it.cost, it.costUnit)), meta:esc(yen(itemCostTotal(t, it)))});
  }).join('') + '</ul>' : emptyRow('費用を入れた予定はまだありません。');
  h += '</section><section class="sec">' + secHead('そのほかの費用', {count:t.expenses.length + NB + '件', end:addBtn('add-exp', '費用を追加', 'add-exp')});
  h += t.expenses.length ? '<ul class="km1-list km1-list--dividers">' + t.expenses.map(function(x){
    return editRow({act:'edit-exp', id:x.id, domId:'exp-' + x.id, mark:catMark(x.cat), title:esc(x.name),
      desc:esc(cat(x.cat).label) + ' · ' + esc(costLabel(t, x.amount, x.unit)), meta:esc(yen((Number(x.amount) || 0) * (x.unit === 'total' ? 1 : b.n)))});
  }).join('') + '</ul>' : emptyRow('現地での交通費やお土産代など、予定に入らない費用をここに入れます。');
  return h + '</section>';
}

/* 宿と連絡先 */
function stayNights(t, s){
  var from = s.day || 1, n = Math.max(1, s.nights || 1), to = from + n - 1;
  return (n > 1 ? from + '〜' + to + '日目の夜' : from + '日目の夜') + '（' + n + '泊）';
}
function panelStay(t){
  var h = '<section class="sec">' + secHead('宿', {count:t.stays.length + NB + '件', end:addBtn('add-stay', '宿を追加', 'add-stay')});
  h += t.stays.length ? '<ul class="km1-list km1-list--dividers">' + t.stays.slice().sort(function(a, b){ return (a.day || 1) - (b.day || 1); }).map(function(s){
    return editRow({act:'edit-stay', id:s.id, domId:'stay-' + s.id, lead:icon('building'), title:esc(s.name),
      desc:esc([stayNights(t, s), s.checkin ? 'チェックイン ' + tm(s.checkin) : '', s.checkout ? 'チェックアウト ' + tm(s.checkout) : '', s.address].filter(Boolean).join(' · ')) + (s.rooms ? ' · 部屋割りあり' : '')});
  }).join('') + '</ul>' : emptyRow('泊まる宿の名前・住所・電話番号・チェックインの時刻・部屋割りを入れておくと、しおりに宿のページができます。');
  h += '</section><section class="sec">' + secHead('連絡先', {count:t.contacts.length + NB + '件', end:addBtn('add-contact', '連絡先を追加', 'add-contact')});
  h += t.contacts.length ? '<ul class="km1-list km1-list--dividers">' + t.contacts.map(function(c){
    return editRow({act:'edit-contact', id:c.id, domId:'contact-' + c.id, lead:icon('phone'), title:esc(c.name), desc:esc([c.phone, c.note].filter(Boolean).join(' · '))});
  }).join('') + '</ul>' : emptyRow('幹事や宿、家族の連絡先を入れておくと、しおりの「困ったとき」のページと裏表紙に載ります。');
  return h + '<p class="sec-note">しおりを落としたときのために、個人の電話番号を載せない形でも印刷できます（しおりの画面の「載せる内容」）。</p></section>';
}

/* きまり・困ったとき・メモ */
function panelNotes(t){
  var h = '<section class="sec">' + secHead('旅のきまり', {count:t.rules.length + NB + '件', end:(t.rules.length ? '' : '<button type="button" class="km1-btn km1-btn--sm" data-act="rule-preset">' + icon('task-list') + 'よくあるきまりを入れる</button>') + addBtn('add-rule', 'きまりを追加', 'add-rule')});
  h += t.rules.length ? '<ol class="km1-list km1-list--dividers rule-list">' + t.rules.map(function(r, i){
    return '<li class="km1-li"><button type="button" class="km1-li__primary" data-act="edit-rule" data-id="' + esc(r.id) + '" id="rule-' + esc(r.id) + '"><span class="km1-li__time num">' + (i + 1) + '</span><span class="km1-li__text"><span class="km1-li__title">' + esc(r.text) + '</span></span></button></li>';
  }).join('') + '</ol>' : emptyRow('みんなで守ることを書きます。大人数の旅ほど役に立ちます。');
  h += '</section><section class="sec">' + secHead('困ったとき', {count:t.troubles.length + NB + '件', end:(t.troubles.length ? '' : '<button type="button" class="km1-btn km1-btn--sm" data-act="trouble-preset">' + icon('task-list') + 'よくある場面を入れる</button>') + addBtn('add-trouble', '場面を追加', 'add-trouble')});
  h += t.troubles.length ? '<ul class="km1-list km1-list--dividers">' + t.troubles.map(function(x){
    return editRow({act:'edit-trouble', id:x.id, domId:'trouble-' + x.id, lead:icon('status-warning'), title:esc(x.case), desc:x.action ? esc(x.action) : '<span class="muted">どうするかは未記入（しおりには書き込み欄が出ます）</span>'});
  }).join('') + '</ul>' : emptyRow('はぐれたときの集合場所や、遅れるときの連絡先など、困ったときにどうするかを決めておきます。');
  h += '</section><section class="sec">' + secHead('メモ', {count:t.notes.length + NB + '件', end:addBtn('add-note', 'メモを追加', 'add-note')});
  h += t.notes.length ? '<ul class="km1-list km1-list--dividers">' + t.notes.map(function(n){
    return editRow({act:'edit-note', id:n.id, domId:'note-' + n.id, lead:icon('note'), title:esc(n.title || '見出しなし'), desc:esc((n.body || '').split('\n')[0].slice(0, 80))});
  }).join('') + '</ul>' : emptyRow('服装の目安や、宿のまわりのお店など、しおりに載せたいことを書きます。');
  return h + '</section>';
}

/* 基本情報 */
function panelInfo(t){
  var s = pd(t.start), e = s ? iso(addDays(s, t.days - 1)) : '';
  var h = '<section class="sec">' + secHead('旅の名前と日にち') +
    '<div class="form-body info-form">' +
    field('info-title', '旅の名前', '<input class="km1-input" id="info-title" data-bind="title" value="' + esc(t.title) + '" aria-describedby="info-title-hint">', '例：金沢 2泊3日') +
    field('info-theme', '旅のテーマ', '<input class="km1-input" id="info-theme" data-bind="theme" value="' + esc(t.theme || '') + '" aria-describedby="info-theme-hint">', 'しおりの表紙に載ります。例：冬の北陸でおいしいものを食べる旅') +
    field('info-dest', '行き先', '<input class="km1-input" id="info-dest" data-bind="destination" value="' + esc(t.destination) + '">') +
    '<div class="frow">' +
      field('info-start', '出発日', '<input type="date" class="km1-input" id="info-start" data-bind="start" value="' + esc(t.start) + '">') +
      field('info-end', '最終日', '<input type="date" class="km1-input" id="info-end" data-bind="end" value="' + esc(e) + '" aria-describedby="info-end-hint">') +
    '</div></div></section>' +
    '<section class="sec">' + secHead('集合と解散') + '<div class="form-body info-form">' +
    '<div class="frow frow--meet">' + field('meet-time', '集合の時刻（1日目）', '<input type="time" class="km1-input" id="meet-time" data-bind="meet.time" value="' + esc(t.meet.time) + '">') +
      field('meet-place', '集合の場所', '<input class="km1-input" id="meet-place" data-bind="meet.place" value="' + esc(t.meet.place) + '" aria-describedby="meet-place-hint">', '例：東京駅 丸の内中央口') + '</div>' +
    '<div class="frow frow--meet">' + field('dis-time', '解散の時刻（最終日）', '<input type="time" class="km1-input" id="dis-time" data-bind="disband.time" value="' + esc(t.disband.time) + '">') +
      field('dis-place', '解散の場所', '<input class="km1-input" id="dis-place" data-bind="disband.place" value="' + esc(t.disband.place) + '">') + '</div>' +
    '</div></section>' +
    '<section class="sec">' + secHead('参加する人', {count:t.members.length + NB + '人', end:addBtn('add-member', '人を追加', 'add-member')});
  h += t.members.length ? '<ul class="km1-list km1-list--dividers">' + t.members.map(function(m){
    return editRow({act:'edit-member', id:m.id, domId:'member-' + m.id, lead:icon('person'), title:esc(m.name), badges:m.role ? badge(esc(m.role)) : '', desc:esc(m.note || '')});
  }).join('') + '</ul>' : emptyRow('人数は予算の 1 人あたりの計算に使います。幹事・会計などの役割や、ひとことも付けられます。');
  h += '</section><section class="sec">' + secHead('表紙の色') + '<fieldset class="cat-pick" style="margin-top:12px"><legend class="sr">表紙の色</legend><div class="cat-pick__opts">' + COVERS.map(function(c){
      return '<label class="cat-pick__opt"><input type="radio" name="cover" value="' + c.id + '" data-bind="cover"' + ((t.cover || 'brand') === c.id ? ' checked' : '') + '><span class="swatch" style="--sw:' + c.css + '"></span>' + c.label + '</label>';
    }).join('') + '</div></fieldset></section>' +
    '<section class="sec">' + secHead('この旅をまるごと扱う') +
    '<div class="danger-zone"><button type="button" class="km1-btn" data-act="dup-trip">' + icon('copy') + 'この旅を複製</button>' +
    '<button type="button" class="km1-btn km1-btn--danger" data-act="del-trip">' + icon('delete') + 'この旅を削除</button></div>' +
    '<p class="sec-note">複製すると、日程・持ち物・メモをそのまま写した新しい旅ができます。持ち物の準備の印は外れます。</p></section>';
  return h;
}
function field(id, label, control, hint, hintId, required){
  return '<div class="km1-field">' + '<label class="km1-label" for="' + id + '">' + label + (required ? '<span class="req" aria-hidden="true">必須</span>' : '') + '</label>' + control +
    '<span class="km1-hint" id="' + (hintId || id + '-hint') + '">' + (hint || '') + '</span></div>';
}
