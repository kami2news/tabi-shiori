/* ---------- しおり（決まった大きさのページに割り付けて印刷する冊子）---------- */
/* 用紙: A5・A4 は 1 枚に 1 ページ。book は A5 のページを A4 横の両面に 2 面ずつ並べる中綴じ冊子 */
var PAPERS = {
  A5:   {w:148,   h:210, pad:[11, 11, 9, 11], size:'A5 portrait',  cls:'pg--a5', fill:162, half:84},
  A4:   {w:210,   h:297, pad:[16, 16, 13, 16], size:'A4 portrait', cls:'pg--a4', fill:238, half:122},
  book: {w:148.5, h:210, pad:[11, 12, 9, 12], size:'A4 landscape', cls:'pg--a5', fill:162, half:84}
};
var PAPER_LABEL = {A5:'A5', A4:'A4', book:'冊子（A4 に 2 面）'};

function renderBooklet(t){
  var b = t.booklet; loadDestImg(t);
  var h = '<div class="bk-toolbar"><a class="km1-btn" href="#trip-' + esc(t.id) + '">' + icon('chevron-left') + '編集に戻る</a>' +
    '<div class="bk-toolbar__group"><span class="bk-toolbar__label" id="paper-label">印刷の形</span><div class="km1-seg" role="radiogroup" aria-labelledby="paper-label">' +
      ['A5','A4','book'].map(function(p){ var on = b.paper === p; return '<button type="button" role="radio" aria-checked="' + on + '" class="km1-seg__opt' + (on ? ' km1-seg__opt--on' : '') + '" data-act="bk-paper" data-paper="' + p + '" tabindex="' + (on ? 0 : -1) + '">' + PAPER_LABEL[p] + '</button>'; }).join('') +
    '</div></div>' +
    '<details class="bk-parts"' + (ui.partsOpen ? ' open' : '') + '><summary class="km1-btn">' + icon('list') + '載せる内容</summary><div class="bk-parts__body" role="group" aria-label="しおりに載せる内容">' +
      BOOKLET_PARTS.map(function(p){ return '<label class="km1-check"><input type="checkbox" class="km1-check__box" data-act="bk-opt" data-key="' + p.k + '"' + (b[p.k] ? ' checked' : '') + '><span>' + p.label + '</span></label>'; }).join('') +
      '<label class="km1-check bk-parts__wide"><input type="checkbox" class="km1-check__box" data-act="bk-opt" data-key="phones"' + (b.phones ? ' checked' : '') + '><span>連絡先の電話番号を載せる（宿の番号は外しても載ります）</span></label>' +
      '<label class="km1-check bk-parts__wide"><input type="checkbox" class="km1-check__box" data-act="bk-opt" data-key="bookno"' + (b.bookno ? ' checked' : '') + '><span>予約番号を載せる（窓口やフロントで見せられます）</span></label>' +
    '</div></details>' +
    '<span class="bk-count" id="bk-count" role="status"></span>' +
    printControl() + '</div>' +
    '<div class="bk-wrap" id="bk-wrap"><div class="bk-hint">' + printHint(b.paper) + '</div>' +
    '<div class="bk" id="bk" data-paper="' + b.paper + '"></div></div>';
  return h;
}

/* 1 つの塊: html・見出しか（次と離さない）・新しいページから始めるか・ページをまたいだときに先頭に置く見出し */
function blk(html, o){ o = o || {}; return {html:html, kwn:!!o.kwn, newPage:!!o.newPage, cont:o.cont || null, sec:o.sec || null}; }
function bkH2(text, sub){ return '<h2 class="bk-h">' + text + (sub ? '<span class="bk-h__sub">' + sub + '</span>' : '') + '</h2>'; }
function bkH3(text, sub){ return '<h3 class="bk-h3">' + text + (sub ? '<span class="bk-h3__sub">' + sub + '</span>' : '') + '</h3>'; }
function lines(n){ var s = ''; for (var i = 0; i < n; i++) s += '<span class="bk-line"></span>'; return '<span class="bk-lines">' + s + '</span>'; }

function bkSections(t, paper){
  var b = t.booklet, P = PAPERS[paper], out = [];
  /* 短くなりやすい項目は、前の項目のページに余りがあれば続けて載せる（白いページを減らす） */
  var FLOW = {stays:1, rules:1, wishes:1, notes:1};
  var add = function(key, label, blocks){ if (!blocks.length) return; blocks[0].newPage = !FLOW[key]; blocks[0].secStart = true; blocks.forEach(function(x){ x.sec = x.sec || label; }); out.push({key:key, label:label, blocks:blocks}); };

  if (b.overview) {
    var ov = [];
    ov.push(blk(bkH2('もくじ'), {kwn:true}));
    ov.push(blk('<ol class="bk-toc" id="bk-toc"></ol>'));
    if (t.meet.time || t.meet.place || t.disband.time || t.disband.place) {
      var mrow = function(label, d, x){ return '<div class="bk-meet__row"><span class="bk-meet__label">' + label + '</span><span class="bk-meet__when"><span class="bk-meet__time num">' + (tm(x.time) || '—') + '</span><span class="num">' + esc(d) + '</span></span><span class="bk-meet__place">' + esc(x.place || '場所は未定') + '</span></div>'; };
      var s0 = dayDate(t, 1), s1 = dayDate(t, t.days);
      ov.push(blk(bkH2('集合と解散'), {kwn:true}));
      ov.push(blk('<div class="bk-meet">' + mrow('集合', s0 ? md(s0) : '1\u00a0日目', t.meet) + mrow('解散', s1 ? md(s1) : t.days + NB + '日目', t.disband) + '</div>'));
    }
    var abk = abroadBooklet(t);
    if (abk) { ov.push(blk(bkH2('海外の旅のメモ', esc(countryOf(t).c.n)), {kwn:true})); ov.push(blk(abk)); }
    if (b.photos) { var pc = pointCards(t, true); if (pc) { ov.push(blk(bkH2('旅のポイント'), {kwn:true})); ov.push(blk(pc)); } }
    var lg = '<div class="itc-legend">' + lineLegend(usedLines(t)) + markLegend() + '</div>';
    ov.push(blk(bkH2('行程表') + lg, {kwn:true}));
    itinCards(t).forEach(function(r){ ov.push(blk(r, {cont:bkH2('行程表', 'つづき')})); });
    if (t.members.length) {
      ov.push(blk(bkH2('参加する人', t.members.length + NB + '人'), {kwn:true}));
      t.members.forEach(function(m){
        ov.push(blk('<div class="bk-member"><span class="bk-member__name">' + esc(m.name) + '</span><span class="bk-member__role">' + esc(m.role || '') + '</span><span class="bk-member__note">' + esc(m.note || '') + '</span></div>'));
      });
    }
    add('overview', 'もくじ・旅の概要', ov);
  }

  if (b.schedule) {
    var sc = [];
    var used = {}; t.items.forEach(function(it){ if (it.cat !== 'move') used[it.cat] = 1; });
    var ids = CATS.filter(function(c){ return used[c.id]; }).map(function(c){ return c.id; });
    sc.push(blk(bkH2('日程') + '<div class="bk-legend">' + (ids.length ? catLegend(ids) : '') + lineLegend(usedLines(t)) + '</div>', {kwn:true}));
    for (var dd = 1; dd <= t.days; dd++) {
      var dt = dayDate(t, dd), title = t.dayTitles[dd] || '';
      var head = '<h3 class="bk-day__h" style="--day-c:' + dayStyle(dd).v + '"><span class="bk-day__no"><b class="num">' + dd + '</b>&nbsp;日目</span>' + (dt ? '<span class="num bk-day__date">' + md(dt) + '</span>' : '') + (title ? '<span class="bk-day__title">' + esc(title) + '</span>' : '');
      sc.push(blk(head + '</h3>', {kwn:true}));
      if (b.photos) { var dph = bkPhotoStrip(t.items.filter(function(x){ return x.day === dd && x.photo && x.photo.src && x.photo.credit; }).slice(0, 3).map(function(x){ return {src:x.photo.src, credit:x.photo.credit, name:x.title}; })); if (dph) sc.push(blk(dph, {kwn:true})); }
      var cont = head + '<span class="bk-day__cont">つづき</span></h3>';
      dayTimeline(t, dd).forEach(function(r){ sc.push(blk(r, {cont:cont})); });
    }
    add('schedule', '日程', sc);
  }

  /* 旅の地図：位置の分かる予定を日ごとの線でつなぐ（OpenStreetMap のタイル） */
  if (b.map) {
    var mw = Math.round((P.w - P.pad[1] - P.pad[3]) * 3.7795), mh = Math.round(Math.min(P.fill * 0.62, (P.w - P.pad[1] - P.pad[3]) * 0.85) * 3.7795), sm = staticMap(t, mw, mh);
    if (sm) {
      var days = []; for (var md0 = 1; md0 <= t.days; md0++) if (mapPoints(t).some(function(p){ return p.d === md0; })) days.push(md0);
      var mapLg = '<ul class="bk-map__legend">' + days.map(function(d){ var st = dayStyle(d); return '<li><svg width="26" height="8" aria-hidden="true"><line x1="1" y1="4" x2="25" y2="4" stroke="' + st.c + '" stroke-width="3" stroke-linecap="round" stroke-dasharray="' + st.dash + '"/></svg>' + d + NB + '日目（' + st.name + '）</li>'; }).join('') + '</ul>';
      var pl = '<ol class="bk-map__list">' + days.map(function(d){ return '<li><b>' + d + NB + '日目</b> ' + mapPoints(t).filter(function(p){ return p.d === d; }).map(function(p, i){ return '<span class="num">' + (i + 1) + '</span> ' + esc(p.title); }).join('　') + '</li>'; }).join('') + '</ol>';
      add('map', '旅の地図', [blk(bkH2('旅の地図', '番号は日程の順。線は直線でつないだ目安'), {kwn:true}), blk(sm + mapLg), blk(pl)]);
    }
  }

  if (b.stays && t.stays.length) {
    var st = [blk(bkH2('宿'), {kwn:true})];
    t.stays.slice().sort(function(a, c){ return (a.day || 1) - (c.day || 1); }).forEach(function(s){
      var rows = [['泊まる日', stayNights(t, s)], ['住所', s.address], ['電話', s.phone], ['チェックイン', tm(s.checkin)], ['チェックアウト', tm(s.checkout)], ['予約', bookLine(s, t.booklet)]].filter(function(r){ return r[1]; });
      st.push(blk('<div class="bk-stay">' + bkH3(esc(s.name)) + '<dl class="bk-dl">' + rows.map(function(r){ return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' +
        (s.rooms ? '<p class="bk-sub-label">部屋割り</p><p class="bk-pre">' + esc(s.rooms) + '</p>' : '') +
        (s.memo ? '<p class="bk-sub-label">メモ</p><p class="bk-pre">' + esc(s.memo) + '</p>' : '') + '</div>'));
    });
    add('stays', '宿', st);
  }

  if (b.packing) {
    var pk = [blk(bkH2('持ち物', t.packing.some(function(p){ return p.must; }) ? '星の印は必ず持つもの' : ''), {kwn:true})];
    packGroups(t).forEach(function(g){
      var list = t.packing.filter(function(p){ return p.group === g; });
      if (!list.length) return;
      list.sort(function(a, c){ return (c.must ? 1 : 0) - (a.must ? 1 : 0); });
      var per = packPer(t) && packPeople(t).length <= 6, ps = packPeople(t);
      /* 1 つの分類が長いときは 12 個ずつに分けて、ページをまたげるようにする */
      var whole = list;
      for (var ci = 0; ci < whole.length; ci += 12) { list = whole.slice(ci, ci + 12); var gh = bkH3(esc(g) + (ci ? '（つづき）' : ''));
      if (per) {
        pk.push(blk(gh + '<table class="bk-pack"><thead><tr><th scope="col">持ち物</th>' + ps.map(function(m){ return '<th scope="col">' + esc(m.name.slice(0, 4)) + '</th>'; }).join('') + '</tr></thead><tbody>' + list.map(function(p){
          return '<tr><th scope="row">' + (p.must ? '<b class="bk-must">' + starIc('必ず持つ') + '</b>' : '') + esc(p.name) + (p.share ? '<span class="bk-owner">（1 つ' + (p.owner ? '・' + esc(p.owner) : '') + '）</span>' : '') + '</th>' +
            ps.map(function(m){ var on = p.share ? (p.owner === m.name) : true; return '<td>' + (on ? '<span class="bk-box" aria-hidden="true">' + ((p.share ? p.done : p.doneBy[m.id]) ? '✓' : '') + '</span>' : '<span class="bk-na" aria-hidden="true">—</span>') + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody></table>'));
        continue;
      }
      pk.push(blk(gh + '<ul class="bk-checks">' + list.map(function(p){
        return '<li><span class="bk-box" aria-hidden="true">' + (p.done ? '✓' : '') + '</span><span>' + (p.must ? '<b class="bk-must">' + starIc('必ず持つ') + '</b>' : '') + esc(p.name) + (p.owner ? '<span class="bk-owner">（' + esc(p.owner) + '）</span>' : '') + '</span></li>';
      }).join('') + '</ul>'));
      }
    });
    pk.push(blk(bkH3('書き足す') + '<ul class="bk-checks">' + [1,2,3,4].map(function(){ return '<li><span class="bk-box" aria-hidden="true"></span><span class="bk-blank"></span></li>'; }).join('') + '</ul>'));
    pk.push(blk(bkH2('お土産リスト'), {kwn:true}));
    var sv = t.souvenirs.map(function(x){
      return '<li><span class="bk-box" aria-hidden="true">' + (x.done ? '✓' : '') + '</span><span>' + esc((x.to ? x.to + '：' : '') + (x.what || '')) + '</span><span class="num bk-owner">' + (x.budget ? esc(yen(x.budget)) : '') + '</span></li>';
    }).join('') + [1,2,3].map(function(){ return '<li><span class="bk-box" aria-hidden="true"></span><span class="bk-blank"></span><span></span></li>'; }).join('');
    pk.push(blk('<ul class="bk-checks bk-checks--one">' + sv + '</ul>'));
    add('packing', '持ち物・お土産', pk);
  }

  if (b.budget) {
    var bg = budget(t), bd = [blk(bkH2('予算'), {kwn:true})];
    bd.push(blk('<div class="bk-total"><div><span class="bk-total__label">合計（' + bg.n + NB + '人分）</span><span class="bk-total__big num">' + esc(yen(bg.total)) + '</span></div><div><span class="bk-total__label">1\u00a0人あたり</span><span class="bk-total__big num">' + esc(yen(bg.per)) + '</span></div></div>' +
      (Number(t.budgetLimit) ? '<p class="bk-note-line">予算の上限は 1 人あたり <span class="num">' + esc(yen(t.budgetLimit)) + '</span>' + (bg.per > t.budgetLimit ? '。<span class="num">' + esc(yen(bg.per - t.budgetLimit)) + '</span> こえています。' : '。残りは <span class="num">' + esc(yen(t.budgetLimit - bg.per)) + '</span> です。') + '</p>' : '')));
    if (bg.total) bd.push(blk('<div class="bk-rows">' + CATS.filter(function(c){ return bg.byCat[c.id]; }).map(function(c){
      return '<div class="bk-row bk-row--3"><span class="lab">' + catMark(c.id) + esc(c.label) + '</span><span class="r">' + esc(yen(bg.byCat[c.id])) + '</span><span class="r">' + esc(yen(bg.byCat[c.id] / bg.n)) + '/人</span></div>';
    }).join('') + '</div>'));
    var rows = sortByDay(t.items.filter(function(it){ return it.cost; })).map(function(it){ return [it.day + NB + '日目', it.cat, it.title, costLabel(t, it.cost, it.costUnit, it.cur), yen(itemCostTotal(t, it))]; })
      .concat(t.expenses.map(function(x){ return ['ほか', x.cat, x.name, costLabel(t, x.amount, x.unit, x.cur), yen(expTotal(t, x, bg.n))]; }));
    if (rows.length) {
      var hd = '<div class="bk-row bk-row--4 bk-row--head"><span>日</span><span>内容</span><span class="r">入れた額</span><span class="r">全員分</span></div>';
      bd.push(blk(bkH3('内訳') + hd, {kwn:true}));
      rows.forEach(function(r){ bd.push(blk('<div class="bk-row bk-row--4"><span class="num">' + esc(r[0]) + '</span><span class="lab">' + catMark(r[1]) + esc(r[2]) + '</span><span class="r">' + esc(r[3]) + '</span><span class="r">' + esc(r[4]) + '</span></div>', {cont:bkH3('内訳', 'つづき') + hd})); });
    }
    add('budget', '予算', bd);
  }

  if (b.rules) {
    var rl = [];
    if (t.rules.length) {
      rl.push(blk(bkH2('旅のきまり'), {kwn:true}));
      t.rules.forEach(function(r, i){ rl.push(blk('<div class="bk-rule"><span class="num">' + (i + 1) + '</span><span>' + esc(r.text) + '</span></div>')); });
    }
    rl.push(blk(bkH2('困ったとき'), {kwn:true}));
    var tr = t.troubles.length ? t.troubles : TROUBLE_PRESET.map(function(c){ return {case:c, action:''}; });
    tr.forEach(function(x){ rl.push(blk('<div class="bk-trouble"><p class="bk-trouble__case">' + esc(x.case) + '</p>' + (x.action ? '<p class="bk-pre">' + esc(x.action) + '</p>' : lines(2)) + '</div>')); });
    rl.push(blk(bkH2('連絡先'), {kwn:true}));
    var cs = t.contacts.map(function(c){ return '<div class="bk-row bk-row--3"><span>' + esc(c.name) + '</span><span class="num">' + (b.phones ? esc(c.phone) : '') + '</span><span>' + esc(c.note) + '</span></div>'; });
    if (!b.phones) cs.push('<p class="bk-note-line">電話番号はこのしおりに載せていません。各自のスマートフォンに登録しておきます。</p>');
    cs.push('<div class="bk-row bk-row--3 bk-row--blank"><span></span><span></span><span></span></div><div class="bk-row bk-row--3 bk-row--blank"><span></span><span></span><span></span></div>');
    rl.push(blk('<div class="bk-rows">' + cs.join('') + '</div>'));
    add('rules', 'きまり・困ったとき', rl);
  }

  var openWish = t.wishes.filter(function(w){ return !w.day; });
  if (b.wishes && openWish.length) {
    var wl = [blk(bkH2('行きたい所', '時間があれば・雨の日に'), {kwn:true})];
    openWish.forEach(function(w){ wl.push(blk('<div class="bk-wish"><span class="bk-box" aria-hidden="true"></span>' + (b.photos && w.photo && w.photo.src && w.photo.credit ? '<img class="bk-wish__img" src="' + esc(bigThumb(w.photo.src).replace('/500px-', '/250px-')) + '" alt="">' : '') + '<div><p class="bk-item__title">' + esc(w.name) + (w.rainy ? '<span class="bk-tag">雨の日も行ける</span>' : '') + '</p>' + (w.place || w.note ? '<p class="bk-item__desc">' + esc([w.place, w.note].filter(Boolean).join(' · ')) + '</p>' : '') + (b.photos && w.photo && w.photo.credit ? '<p class="bk-credit">写真：' + esc(String(w.photo.credit.artist).slice(0, 30)) + '（' + esc(w.photo.credit.license) + '）</p>' : '') + '</div></div>')); });
    add('wishes', '行きたい所', wl);
  }

  if (b.notes && t.notes.length) {
    var nl = [blk(bkH2('メモ'), {kwn:true})];
    /* 長いメモは 8 行ずつに分けて、ページをまたげるようにする（1 行がとても長いときは 160 文字で区切る） */
    t.notes.forEach(function(n){
      var lines = [], cut = [];
      String(n.body || '').split('\n').forEach(function(l){ while (l.length > 160) { lines.push(l.slice(0, 160)); l = l.slice(160); } lines.push(l); });
      for (var li = 0; li < lines.length; li += 8) cut.push(lines.slice(li, li + 8).join('\n'));
      if (!cut.length || !n.body) cut = [''];
      cut.forEach(function(c, ci){ nl.push(blk('<div class="bk-note">' + (ci ? '' : bkH3(esc(n.title || 'メモ'))) + (c ? '<p class="bk-pre">' + esc(c) + '</p>' : '') + '</div>')); });
    });
    add('notes', 'メモ', nl);
  }

  if (b.diary) {
    var dl = [];
    for (var k = 1; k <= t.days; k++) {
      var kd = dayDate(t, k);
      var done = bkRecordDay(t, k, P);
      if (done) { dl.push(blk(done, {newPage:k === 1 || /bk-photos/.test(done)})); continue; }
      dl.push(blk('<div class="bk-diary" style="height:' + P.half + 'mm">' + bkH3(k + NB + '日目の記録', kd ? md(kd) : '') +
        '<p class="bk-diary__weather">天気　□ 晴れ　□ くもり　□ 雨　□ 雪</p>' +
        '<p class="bk-sub-label">行ったところ・よかったこと</p><div class="bk-ruled"></div></div>', {newPage:k === 1}));
    }
    if (t.record.review || t.record.next) dl.push(blk(bkH3('ふりかえり') + (t.record.review ? '<p class="bk-sub-label">いちばんよかったこと</p><p class="bk-pre">' + esc(t.record.review) + '</p>' : '') + (t.record.next ? '<p class="bk-sub-label">次の旅に生かすこと</p><p class="bk-pre">' + esc(t.record.next) + '</p>' : '')));
    add('diary', '旅の記録', dl);
  }
  if (b.yosegaki) add('yosegaki', '寄せ書き', [blk(bkH2('寄せ書き') + '<div class="bk-free" style="height:' + (P.fill - 12) + 'mm"></div>')]);
  if (b.grid) add('grid', '方眼', [blk(bkH2('地図・メモ', '方眼 5 mm') + '<div class="bk-grid" style="height:' + (P.fill - 12) + 'mm"></div>')]);
  return out;
}
var COVER_STYLES = [
  {id:'band', label:'帯', desc:'上に色の帯。いちばん落ち着いた形'},
  {id:'ticket', label:'きっぷ', desc:'乗車券のように「出発 → 行き先」と日付を大きく'},
  {id:'route', label:'路線図', desc:'日ごとの題名を駅に見立てて 1 本の線でつなぐ'},
  {id:'date', label:'日付', desc:'出発の日付を大きな数字で'}
];
function coverRoute(t){
  var mv = sortItems(t.items.filter(function(it){ return it.day === 1 && it.cat === 'move'; }))[0];
  var from = (mv && mv.from) || t.meet.place || '', to = (mv && mv.to) || t.destination || '';
  return {from:from.replace(/\s.*$/, ''), to:to};
}
function bkCover(t){
  var names = memberNames(t), st = t.coverStyle || 'band', col = coverCss(t.cover);
  var di = getDestImg(t.destination);
  var photo = t.coverPhoto && /^data:image\//.test(t.coverPhoto) ? '<div class="cover-photo"><img src="' + esc(t.coverPhoto) + '" alt=""></div>'
    : t.booklet.photos && di && di.status === 'ok' ? '<div class="cover-photo"><img src="' + esc(di.src) + '" alt=""></div><p class="cover-credit">写真：' + esc(String(di.credit.artist).slice(0, 40)) + '（' + esc(di.credit.license) + '、Wikimedia Commons）</p>' : '';
  var meta = '<dl class="cover-meta">' +
      '<dt>日にち</dt><dd><span class="num">' + esc(tripRange(t, true)) + '</span>' + NB + NB + esc(nightsLabel(t.days)) + '</dd>' +
      (t.destination ? '<dt>行き先</dt><dd>' + esc(t.destination) + '</dd>' : '') +
      (names.length ? '<dt>参加する人</dt><dd>' + esc(names.join('、')) + '</dd>' : '') +
    '</dl>';
  var owner = '<p class="cover-owner"><span>このしおりの持ち主</span><span class="cover-owner__line"></span></p>';
  var title = '<h1 class="cover-title">' + esc(t.title || '名前のない旅') + '</h1>' + (t.theme ? '<p class="cover-theme">' + esc(t.theme) + '</p>' : '');
  var s0 = pd(t.start), s1 = s0 ? addDays(s0, t.days - 1) : null;
  if (st === 'ticket') {
    var r = coverRoute(t);
    return '<div class="cv-ticket" style="--cover:' + col + '"><p class="cv-ticket__kind">旅のしおり<span>' + esc(nightsLabel(t.days)) + '</span></p>' +
      '<p class="cv-ticket__route"><span>' + esc(r.from || '出発') + '</span><span class="cv-ticket__arrow" aria-hidden="true"></span><span>' + esc(r.to || '行き先') + '</span></p>' +
      '<div class="cv-ticket__fields"><div><span>出発</span><b class="num">' + (s0 ? md(s0) : '—') + '</b></div>' +
      '<div><span>帰着</span><b class="num">' + (s1 ? md(s1) : '—') + '</b></div>' +
      '<div><span>人数</span><b class="num">' + (names.length || 1) + NB + '名</b></div></div></div>' +
      photo + title + (names.length ? '<p class="cover-names">' + esc(names.join('、')) + '</p>' : '') + owner;
  }
  if (st === 'route') {
    var stops = '';
    for (var d = 1; d <= t.days; d++) {
      var dt = dayDate(t, d);
      stops += '<li><span class="cv-route__dot" aria-hidden="true"></span><span class="cv-route__day"><b>' + d + NB + '日目</b><span class="num">' + (dt ? md(dt) : '') + '</span></span><span class="cv-route__name">' + esc(t.dayTitles[d] || (d === 1 ? '出発' : d === t.days ? '帰る' : '')) + '</span></li>';
    }
    return '<div class="cover-band" style="--cover:' + col + '"></div><p class="cover-kicker">旅のしおり</p>' + title + photo +
      '<ol class="cv-route" style="--cover:' + col + '">' + stops + '</ol>' + meta + owner;
  }
  if (st === 'date') {
    return '<p class="cover-kicker">旅のしおり</p><div class="cv-date" style="--cover:' + col + '">' +
      (s0 ? '<span class="cv-date__y num">' + s0.getFullYear() + '</span><span class="cv-date__md num">' + (s0.getMonth() + 1) + '.' + s0.getDate() + '</span>' +
        (t.days > 1 ? '<span class="cv-date__to num">— ' + (s1.getMonth() !== s0.getMonth() ? (s1.getMonth() + 1) + '.' : '') + s1.getDate() + '</span>' : '') : '') +
      '</div>' + title + photo + meta + owner;
  }
  return '<div class="cover-band" style="--cover:' + col + '"></div><p class="cover-kicker">旅のしおり</p>' + title + photo + meta + owner;
}
function bkBack(t){
  var b = t.booklet;
  var cs = t.contacts.slice(0, 4).map(function(c){ return '<div class="bk-row bk-row--2"><span>' + esc(c.name) + '</span><span class="num">' + (b.phones ? esc(c.phone) : '') + '</span></div>'; }).join('');
  return '<div class="bk-back">' + (cs ? '<p class="bk-sub-label">困ったときの連絡先</p><div class="bk-rows">' + cs + '</div>' : '') +
    (t.meet.place ? '<p class="bk-sub-label">集合</p><p>' + esc([tm(t.meet.time), t.meet.place].filter(Boolean).join(' ')) + '</p>' : '') +
    '<p class="bk-back__title">' + esc(t.title || '旅のしおり') + '</p><p class="cover-foot">designed with KM1</p></div>';
}

/* 割り付け: 塊を順に入れ、あふれたら次のページへ。見出しは次の塊といっしょに送る */
function newPg(t, P, sec, plain){
  var pg = document.createElement('section');
  pg.className = 'pg ' + P.cls + (plain ? ' pg--plain' : '');
  pg.style.width = P.w + 'mm'; pg.style.height = P.h + 'mm';
  pg.style.padding = P.pad.map(function(x){ return x + 'mm'; }).join(' ');
  pg.innerHTML = plain ? '<div class="pg__body"></div>' :
    '<header class="pg__head"><span>旅のしおり｜' + esc(t.title || '') + '</span><span>' + esc(sec || '') + '</span></header><div class="pg__body"></div><footer class="pg__foot num"></footer>';
  return pg;
}
function overflows(body){ return body.scrollHeight > body.clientHeight + 1; }
function toEl(html){ var d = document.createElement('div'); d.className = 'blk'; d.innerHTML = html; return d; }
function layoutBooklet(){
  var t = trip(), box = $('#bk'); if (!t || !box) return;
  var b = t.booklet, P = PAPERS[b.paper];
  box.style.zoom = ''; box.innerHTML = ''; box.setAttribute('data-paper', b.paper);
  applyPaper();
  var pages = [], tocMap = {};
  var stage = document.createElement('div'); stage.className = 'bk-stage'; box.appendChild(stage);
  if (b.cover) { var cv = newPg(t, P, '', true); cv.classList.add('pg--cover'); cv.firstChild.innerHTML = bkCover(t); stage.appendChild(cv); pages.push(cv); }
  var secs = bkSections(t, b.paper);
  // もくじは割り付けの前に項目だけ入れておく（あとで入れると高さが変わり、あふれるため）
  var tocHtml = '<ol class="bk-toc" id="bk-toc">' + secs.filter(function(s){ return s.key !== 'overview'; }).map(function(s){
    return '<li><span>' + esc(s.label) + '</span><span class="bk-toc__dots" aria-hidden="true"></span><span class="num" data-toc="' + s.key + '">0</span></li>';
  }).join('') + '</ol>';
  secs.forEach(function(s){ s.blocks.forEach(function(bl){ bl.html = bl.html.replace('<ol class="bk-toc" id="bk-toc"></ol>', tocHtml); }); });
  var pg = null, body = null;
  secs.forEach(function(sec){
    var start = function(label){ pg = newPg(t, P, label); stage.appendChild(pg); pages.push(pg); body = pg.querySelector('.pg__body'); };
    sec.blocks.forEach(function(bl, i){
      if (!pg || bl.newPage) start(sec.label);
      var el = toEl(bl.html); if (bl.kwn) el.dataset.kwn = '1';
      if (i === 0) { el.dataset.secStart = sec.key; el.dataset.secLabel = sec.label; if (body.children.length) el.classList.add('blk--gap'); }
      body.appendChild(el);
      if (!overflows(body)) return;
      body.removeChild(el);
      var moved = [];
      while (body.lastChild && body.lastChild.dataset.kwn) moved.unshift(body.removeChild(body.lastChild));
      if (!body.children.length) { moved.forEach(function(m){ body.appendChild(m); }); body.appendChild(el); el.classList.add('blk--tall'); return; }
      start(sec.label);
      if (bl.cont && !moved.length) body.appendChild(toEl(bl.cont));
      moved.forEach(function(m){ body.appendChild(m); });
      body.appendChild(el);
      if (overflows(body)) el.classList.add('blk--tall');
    });
  });
  var back = null;
  if (b.back) { back = newPg(t, P, '', true); back.classList.add('pg--back'); back.firstChild.innerHTML = bkBack(t); }
  if (b.paper === 'book') {
    while ((pages.length + (back ? 1 : 0)) % 4) {
      var m = newPg(t, P, 'メモ'); m.querySelector('.pg__body').innerHTML = '<div class="blk">' + bkH2('メモ') + '<div class="bk-ruled" style="height:' + (P.fill - 12) + 'mm"></div></div>';
      stage.appendChild(m); pages.push(m);
    }
  }
  if (back) { stage.appendChild(back); pages.push(back); }
  pages.forEach(function(p, i){ var f = p.querySelector('.pg__foot'); if (f) f.textContent = i + 1; });
  /* もくじのページ番号と、ページの上の見出し（2 つの項目が同じページに載るときは「宿・きまり」のように） */
  pages.forEach(function(p, pi){
    var bd = p.querySelector('.pg__body'), hd = p.querySelector('.pg__head span:last-child'); if (!bd) return;
    var starts = $$('[data-sec-start]', bd); if (!starts.length) return;
    starts.forEach(function(s){ if (!tocMap[s.dataset.secStart]) tocMap[s.dataset.secStart] = pi + 1; });
    if (hd) { var names = bd.firstElementChild && bd.firstElementChild.dataset.secStart ? [] : [hd.textContent]; starts.forEach(function(s){ names.push(s.dataset.secLabel); }); hd.textContent = names.filter(function(x, k){ return x && names.indexOf(x) === k; }).join('・'); }
  });
  $$('[data-toc]', box).forEach(function(el){ el.textContent = tocMap[el.dataset.toc] || ''; });
  // 中綴じ: 外側の紙から順に、おもて［最後, 1］・うら［2, 最後−1］…と並べる
  if (b.paper === 'book') {
    var n = pages.length, sheets = n / 4, frag = document.createDocumentFragment();
    for (var s = 0; s < sheets; s++) {
      [[n - 1 - 2 * s, 2 * s, 'おもて'], [2 * s + 1, n - 2 - 2 * s, 'うら']].forEach(function(side){
        var lab = document.createElement('p'); lab.className = 'side-label';
        lab.textContent = (s + 1) + ' 枚目の' + side[2] + '（左 ' + (side[0] + 1) + ' ページ・右 ' + (side[1] + 1) + ' ページ）';
        var sh = document.createElement('div'); sh.className = 'sheet-side';
        sh.appendChild(pages[side[0]]); sh.appendChild(pages[side[1]]);
        frag.appendChild(lab); frag.appendChild(sh);
      });
    }
    box.removeChild(stage); box.appendChild(frag);
    $('#bk-count').textContent = '全 ' + n + ' ページ・A4 ' + sheets + ' 枚（両面）';
  } else {
    while (stage.firstChild) box.appendChild(stage.firstChild);
    box.removeChild(stage);
    $('#bk-count').textContent = '全 ' + pages.length + ' ページ（' + b.paper + '）';
  }
  fitBooklet();
}
function fitBooklet(){
  var box = $('#bk'), wrap = $('#bk-wrap'); if (!box || !wrap) return;
  box.style.zoom = '';
  var first = box.querySelector('.sheet-side,.pg'); if (!first) return;
  var k = Math.min(1, (wrap.clientWidth - 32) / first.offsetWidth);
  if (k < 1) box.style.zoom = k.toFixed(3);
}
window.addEventListener('resize', function(){ if (ui.view === 'booklet') fitBooklet(); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ if (ui.view === 'booklet') layoutBooklet(); });

var inFrame = (function(){ try { return window.self !== window.top; } catch(e){ return true; } })();
function printControl(){
  if (!inFrame) return '<button type="button" class="km1-btn km1-btn--primary push" data-act="print">' + icon('print') + '印刷・PDF で保存</button>';
  if (store.downloads) return '<button type="button" class="km1-btn km1-btn--primary push" data-act="bk-save">' + icon('download') + 'しおりをファイルに保存</button>';
  return '';
}
function printSteps(paper){
  if (paper === 'book') return '<ol class="bk-steps"><li>印刷画面で、用紙を A4・横、倍率を「実際のサイズ（100%）」、両面印刷を「短辺で綴じる」にして印刷します。</li><li>刷り上がった紙を、1 枚目が一番外側になるように重ねたまま、真ん中で半分に折ります。</li><li>折り目の外側からホチキスで 2 か所留めると、A5 の冊子になります。</li></ol>';
  return '<ol class="bk-steps"><li>印刷画面で、用紙を ' + paper + '、倍率を「実際のサイズ（100%）」にして印刷します。PDF にするときは送り先で「PDF に保存」を選びます。</li><li>両面で刷って左側をホチキスで留めるか、穴を開けてひもで綴じます。</li></ol>';
}
function printHint(paper){
  var lead = '';
  if (inFrame) lead = store.downloads ? '<p>この画面からは印刷できないため、「しおりをファイルに保存」で HTML ファイルを保存し、ブラウザで開いて「印刷・PDF で保存」を押します。</p>'
    : '<p>この画面からは印刷できません。GitHub Pages 版（kami2news.github.io/tabi-shiori）など、ブラウザで直接開いた画面から印刷します。</p>';
  return lead + printSteps(paper);
}
function bookletFile(t){
  var b = t.booklet, P = PAPERS[b.paper];
  var box = $('#bk'); var z = box.style.zoom; box.style.zoom = '';
  var inner = box.innerHTML; box.style.zoom = z;
  return '<!DOCTYPE html>\n<html lang="ja" data-theme="light">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + esc(t.title || '旅のしおり') + '｜旅のしおり</title>\n' +
    '<style>' + STYLE_TEXT + '</' + 'style>\n<style>' + pageCss(P) + '.bk-toolbar{top:0}</' + 'style>\n</head>\n<body>\n' +
    '<div class="bk-toolbar"><span class="bk-toolbar__label">' + esc(t.title || '旅のしおり') + '（' + PAPER_LABEL[b.paper] + '）</span><button type="button" class="km1-btn km1-btn--primary push" onclick="window.print()">印刷・PDF で保存</button></div>\n' +
    '<div class="bk-wrap"><div class="bk-hint">' + printSteps(b.paper) + '</div><div class="bk" data-paper="' + b.paper + '">' + inner + '</div></div>\n</body>\n</html>\n';
}
function saveBooklet(t){
  var name = String(t.title || '旅のしおり').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_').slice(0, 60) || '旅のしおり';
  Promise.resolve().then(function(){ return store.downloads.save({filename:'旅のしおり_' + name + '.html', data:bookletFile(t)}); }).then(function(){
    toast('しおりのファイルを渡しました。開いて「印刷・PDF で保存」を押します。', {kind:'success'});
  }, function(e){
    var c = (e && e.code) || '';
    if (c === 'declined') return;
    if (c === 'rate_limited') toast('保存の確認がすでに開いています。そちらで答えてください。', {kind:'warning'});
    else if (c === 'host_unavailable') toast('このアプリではファイルを保存できません。ブラウザかパソコンで開いて保存してください。', {kind:'warning'});
    else toast('しおりのファイルを保存できませんでした。時間をおいてもう一度押してください。', {kind:'danger'});
  });
}
function pageCss(P){ return '@page{size:' + P.size + ';margin:0}'; }
function applyPaper(){
  var t = trip(); if (!t) return;
  var el = document.getElementById('page-style');
  if (!el) { el = document.createElement('style'); el.id = 'page-style'; document.head.appendChild(el); }
  el.textContent = pageCss(PAPERS[t.booklet.paper]);
}
var themeBeforePrint = null;
window.addEventListener('beforeprint', function(){
  themeBeforePrint = document.documentElement.getAttribute('data-theme');
  document.documentElement.setAttribute('data-theme', 'light');
});
window.addEventListener('afterprint', function(){
  if (themeBeforePrint) document.documentElement.setAttribute('data-theme', themeBeforePrint);
  else document.documentElement.removeAttribute('data-theme');
});

/* 予定の写真を 3 枚まで横に並べる（作者とライセンスを下に） */
function bkPhotoStrip(ph){
  if (!ph.length) return '';
  return '<div class="bk-photos-strip bk-photos-strip--' + ph.length + '">' + ph.map(function(p){ return '<figure><img src="' + esc(bigThumb(p.src)) + '" alt=""><figcaption><b>' + esc(p.name) + '</b> 写真：' + esc(String(p.credit.artist).slice(0, 24)) + '（' + esc(p.credit.license) + '）</figcaption></figure>'; }).join('') + '</div>';
}
