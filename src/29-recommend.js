/* ---------- おすすめ ---------- */
/* 1. 日程の見直し（この旅の中身から出す。どの画面でも使える） */
function tripText(t){
  return normText([t.title, t.destination, t.theme].concat(t.items.map(function(x){ return [x.title, x.place, x.memo].join(' '); }),
    t.notes.map(function(n){ return n.title + ' ' + n.body; }), t.stays.map(function(s){ return s.name + ' ' + s.memo; })).join(' '));
}
function scheduleChecks(t){
  var out = [];
  if (!t.meet.time && !t.meet.place) out.push({kind:'info', text:'集合の時刻と場所が決まっていません。', act:'goto-info', label:'集合を決める'});
  for (var d = 1; d <= t.days; d++) {
    var its = sortItems(t.items.filter(function(x){ return x.day === d && x.start; }));
    if (!its.length) { out.push({kind:'info', text:dayLabel(t, d) + 'の予定がまだありません。', act:'add-item-at', day:d, start:'', label:'予定を足す'}); continue; }
    var first = minutesOf(its[0].start), last = minutesOf(its[its.length - 1].end || its[its.length - 1].start);
    var food = function(lo, hi){ return t.items.some(function(x){ var m = minutesOf(x.start); return x.day === d && x.cat === 'food' && m != null && m >= lo && m < hi; }); };
    if (first <= 690 && last >= 840 && !food(630, 900)) out.push({kind:'warn', text:dayLabel(t, d) + 'に昼ごはんの予定がありません。', act:'add-item-at', day:d, start:'12:00', cat:'food', title:'昼食', label:'昼ごはんを足す'});
    var st = stayForNight(t, d);
    if (last >= 1080 && !food(1020, 1320) && !(st && st.dinner) && d < t.days) out.push({kind:'warn', text:dayLabel(t, d) + 'に夜ごはんの予定がありません。', act:'add-item-at', day:d, start:'18:30', cat:'food', title:'夕食', label:'夜ごはんを足す'});
    for (var i = 1; i < its.length; i++) {
      var a = its[i - 1], b = its[i];
      if (!a.end) continue;
      var gap = minutesOf(b.start) - minutesOf(a.end);
      if (gap >= 120) out.push({kind:'idea', text:dayLabel(t, d) + ' ' + tm(a.end) + '〜' + tm(b.start) + ' に ' + duration(a.end, b.start) + 'の空きがあります。', act:'fill-gap', day:d, start:a.end, label:'行きたい所から入れる'});
    }
    its.forEach(function(x){ if (x.cat === 'move' && !x.end) out.push({kind:'info', text:'「' + x.title + '」の到着の時刻が入っていません。乗り換えや次の予定に間に合うかを確かめられます。', act:'edit-item', id:x.id, label:'時刻を入れる'}); });
  }
  for (var d2 = 1; d2 <= t.days; d2++) {
    var L = dayLoad(t, d2); if (!L) continue;
    L.tight.forEach(function(x){ out.push({kind:'warn', text:dayLabel(t, d2) + '「' + x.a.title + '」から「' + x.b.title + '」まで ' + x.gap + ' 分しかありません。場所が変わるので、移動の時間が足りないかもしれません。', act:'edit-item', id:x.b.id, label:'時刻を直す'}); });
    if (L.level === 'tight') out.push({kind:'warn', text:dayLabel(t, d2) + 'は空きが ' + Math.round(L.ratio * 100) + '% しかなく、詰まり気味です。遅れや混雑に備えて、予定を 1 つ減らすか「行きたい所」に移すと安心です。', act:'open-day', day:d2, label:'この日を見る'});
  }
  var unv = t.items.filter(function(x){ return (x.source === 'claude' || x.source === 'wikipedia' || x.source === 'osm') && !x.verified; });
  if (unv.length) out.push({kind:'warn', text:'Claude の提案や Wikipedia から入れた予定が ' + unv.length + ' 件、まだ確かめていません（' + unv.slice(0, 3).map(function(x){ return '「' + x.title + '」'; }).join('') + (unv.length > 3 ? 'など' : '') + '）。営業日や時刻を公式の情報で確かめます。', act:'edit-item', id:unv[0].id, label:'確かめる'});
  if (t.days > 1 && !t.items.some(function(x){ return x.day === t.days && x.cat === 'move'; })) out.push({kind:'info', text:'最終日に帰りの移動が入っていません。', act:'add-item-at', day:t.days, start:'', cat:'move', title:'帰りの移動', label:'帰りの移動を足す'});
  var us = unregisteredStays(t);
  us.forEach(function(x){ out.push({kind:'info', text:dayLabel(t, x.day) + 'の「' + x.title + '」は、宿としてはまだ入っていません。宿として入れると、行程表の「宿泊」やしおりの「宿」のページに載ります。', act:'item-to-stay', id:x.id, label:'宿として入れる'}); });
  if (t.days > 1) for (var n = 1; n < t.days; n++) if (!stayForNight(t, n) && !t.items.some(function(x){ return x.day === n && (x.cat === 'stay' || us.indexOf(x) >= 0); })) { out.push({kind:'info', text:dayLabel(t, n) + 'の夜に泊まる宿が決まっていません。', act:'goto-stay', label:'宿を足す'}); break; }
  var needs = t.stays.filter(function(s){ return s.book === 'need'; }).concat(sortByDay(t.items).filter(function(x){ return x.book === 'need'; }));
  needs.forEach(function(r){ out.push({kind:'warn', text:'「' + (r.name || r.title) + '」の予約がまだです。', act:'book', id:r.id, label:'予約サイトを開く'}); });
  return out.concat(crowdChecks(t), seasonChecks(t), eventChecks(t));
}

/* 2. 持ち物のおすすめ（季節・日数・乗り物・行き先や予定の言葉から） */
var PACK_RULES = [
  {test:function(c){ return c.wx.cold; }, why:'天気の目安で最低気温が 3℃ 以下なので', items:[['衣類','厚手の上着'],['衣類','手袋'],['その他','カイロ']]},
  {test:function(c){ return c.wx.rain; }, why:'天気の目安で雨が多そうなので', items:[['その他','折りたたみ傘'],['衣類','防水の靴'],['その他','タオル（小）']]},
  {test:function(c){ return c.wx.snow; }, why:'天気の目安で雪が降りそうなので', items:[['衣類','滑りにくい靴'],['衣類','防水の靴']]},
  {test:function(c){ return c.wx.hot; }, why:'天気の目安で最高気温が 30℃ 以上なので', items:[['洗面・衛生','日焼け止め'],['衣類','帽子'],['その他','水筒']]},
  {test:function(c){ return c.winter; }, why:'冬の旅なので', items:[['衣類','手袋'],['衣類','マフラー'],['その他','カイロ'],['衣類','滑りにくい靴']]},
  {test:function(c){ return c.summer; }, why:'夏の旅なので', items:[['洗面・衛生','日焼け止め'],['衣類','帽子'],['その他','水筒']]},
  {test:function(c){ return c.rainy; }, why:function(c){ return c.june ? '梅雨の時期なので' : '雨の話が出ているので'; }, items:[['その他','折りたたみ傘'],['衣類','防水の靴'],['その他','タオル（小）']]},
  {test:function(c){ return c.nights >= 1; }, why:'泊まりの旅なので', items:[['洗面・衛生','歯ブラシ'],['衣類','寝間着'],['電子機器','充電器'],['洗面・衛生','常備薬']]},
  {test:function(c){ return c.nights >= 3; }, why:'3 泊以上なので', items:[['その他','洗濯ネット'],['その他','洗濯物を入れる袋']]},
  {test:function(c){ return c.plane; }, why:'飛行機に乗るので', items:[['その他','液体を入れる透明な袋'],['貴重品','搭乗券（予約の控え）']]},
  {test:function(c){ return c.rail; }, why:'新幹線や特急に乗るので', items:[['貴重品','きっぷ（予約の控え）']]},
  {test:function(c){ return c.has(/温泉|旅館|大浴場|露天/); }, why:'温泉に入る予定があるので', items:[['洗面・衛生','タオル'],['洗面・衛生','ヘアゴム'],['衣類','着替えの下着']]},
  {test:function(c){ return c.has(/海水浴|ビーチ|海で泳|シュノーケ|ダイビング|プール|マリンスポーツ/); }, why:'海やプールの予定があるので', items:[['衣類','水着'],['衣類','ラッシュガード'],['衣類','ビーチサンダル'],['その他','防水のスマートフォンケース']]},
  {test:function(c){ return c.has(/登山|ハイキング|トレッキング|山登り|ハイク/); }, why:'山を歩く予定があるので', items:[['衣類','登山靴'],['衣類','雨具'],['その他','行動食'],['その他','水筒']]},
  {test:function(c){ return c.has(/スキー|スノーボード|スノボ|雪遊び/); }, why:'雪の遊びの予定があるので', items:[['衣類','ゴーグル'],['衣類','スキー用の手袋'],['衣類','ネックウォーマー']]},
  {test:function(c){ return c.has(/海外|パスポート|ハワイ|台湾|台北|韓国|ソウル|タイ|バンコク|シンガポール|グアム|香港|アメリカ|ヨーロッパ/); }, why:'海外の旅なので', items:[['貴重品','パスポート'],['電子機器','変換プラグ'],['貴重品','現地のお金'],['貴重品','海外旅行保険の控え']]},
  {test:function(c){ return c.has(/写真|カメラ|撮影/) || c.photo; }, why:'写真を撮る予定があるので', items:[['電子機器','カメラ'],['電子機器','予備のバッテリー'],['電子機器','メモリーカード']]},
  {test:function(c){ return c.has(/キャンプ|バーベキュー|bbq/); }, why:'キャンプやバーベキューの予定があるので', items:[['その他','虫よけ'],['その他','軍手'],['その他','ゴミ袋']]}
];
function packSuggestions(t){
  var s = pd(t.start), m = s ? s.getMonth() + 1 : 0, txt = tripText(t);
  var c = {
    winter: m === 12 || m <= 2 || /北海道|雪|スキー/.test(normText(t.destination)), summer: m >= 7 && m <= 8, rainy: m === 6 || /雨/.test(txt), june: m === 6,
    nights: t.days - 1, plane: t.items.some(function(x){ return x.mode === 'plane'; }), rail: t.items.some(function(x){ return x.mode === 'shinkansen'; }),
    photo: t.members.some(function(x){ return /写真|カメラ/.test(x.role || ''); }), has:function(re){ return re.test(txt); }, wx:wxFacts(t)
  };
  var have = t.packing.map(function(p){ return normText(p.name); }), out = [], seen = {};
  PACK_RULES.forEach(function(r){
    if (!r.test(c)) return;
    r.items.forEach(function(it){
      var n = normText(it[1]).replace(/[（(].*?[）)]/g, '');
      if (seen[n] || have.some(function(h){ return h.indexOf(n) >= 0 || n.indexOf(h.replace(/[（(].*?[）)]/g, '')) >= 0 && h.length > 1; })) return;
      seen[n] = 1; out.push({group:it[0], name:it[1], why:typeof r.why === 'function' ? r.why(c) : r.why});
    });
  });
  return out;
}

/* 3. 地図で探す（Google マップの検索を開く） */
function exploreLinks(t){
  var dest = (t.destination || '').trim(); if (!dest) return [];
  var list = [['観光スポット', dest + ' 観光スポット'], ['ランチ', dest + ' ランチ'], ['カフェ', dest + ' カフェ'], ['雨の日に行ける所', dest + ' 屋内 観光'], ['お土産', dest + ' お土産']];
  t.stays.forEach(function(s){ if (s.address || s.name) list.push(['「' + s.name + '」の近くのごはん', (s.address || s.name) + ' 周辺 ごはん']); });
  return list.map(function(x){ return {label:x[0], url:mapSearchUrl(x[1])}; });
}

/* 4. Claude に聞く（claude.ai の中で開いたときだけ） */
var ASK_KINDS = [
  {id:'spots', label:'観光・体験', ask:'観光地や体験'},
  {id:'food', label:'ごはん', ask:'その土地らしい食べ物や、食事をする店・場所'},
  {id:'rainy', label:'雨の日', ask:'雨の日でも楽しめる屋内の観光地や体験'},
  {id:'packing', label:'持ち物', ask:'持ち物'}
];
function tripSummaryForAsk(t){
  var s = pd(t.start), lines = [];
  lines.push('旅の名前: ' + (t.title || ''));
  lines.push('行き先: ' + (t.destination || '未定'));
  if (s) lines.push('日にち: ' + ymd(s) + ' から ' + t.days + ' 日間（' + nightsLabel(t.days) + '）');
  lines.push('人数: ' + memberCount(t) + ' 人');
  if (t.theme) lines.push('テーマ: ' + t.theme);
  for (var d = 1; d <= t.days; d++) {
    var its = sortItems(t.items.filter(function(x){ return x.day === d; }));
    lines.push(d + NB + '日目: ' + (its.map(function(x){ return (x.start ? tm(x.start) + ' ' : '') + x.title + (x.place && x.place !== x.title ? '（' + x.place + '）' : ''); }).join(' / ') || 'まだ予定なし'));
  }
  if (t.wishes.length) lines.push('すでに行きたい所に入っている所: ' + t.wishes.map(function(w){ return w.name; }).join('、'));
  return lines.join('\n');
}
function askPrompt(t, kind, cond){
  var k = null; ASK_KINDS.forEach(function(x){ if (x.id === kind) k = x; });
  var head = 'あなたは旅行の計画を手伝う人です。次の旅に合う' + k.ask + 'を提案してください。\n\n' + tripSummaryForAsk(t) + '\n' + (cond ? '\n希望・条件: ' + cond + '\n' : '');
  if (kind === 'packing') return head + '\nすでに持ち物リストにある物: ' + (t.packing.map(function(p){ return p.name; }).join('、') || 'なし') +
    '\n\nリストにない物だけを、旅の季節・日数・予定・行き先に合わせて最大 10 個挙げてください。' +
    '\n答えは JSON の配列だけにしてください。各要素は {"name": 持ち物の名前, "group": "貴重品"・"電子機器"・"衣類"・"洗面・衛生"・"その他" のどれか, "why": 必要な理由を 25 字以内} です。' +
    '\n例: [{"name":"手袋","group":"衣類","why":"12 月の北陸は冷えるため"}]';
  return head + '\nすでに日程や行きたい所に入っている所は除いてください。実在する場所だけを挙げ、確かでないものは入れないでください。営業時間や料金は書かないでください。最大 8 件にしてください。' +
    '\n答えは JSON の配列だけにしてください。各要素は {"name": 場所の名前, "area": どのあたりか（例: 金沢駅から徒歩 10 分、ひがし茶屋街の近く）, "why": おすすめの理由を 40 字以内, "minutes": 目安の滞在時間（分）, "rainy": 雨の日でも楽しめるなら true, "cat": "sight"・"food"・"activity"・"shop" のどれか} です。' +
    '\n例: [{"name":"兼六園","area":"金沢駅からバスで 15 分","why":"日本三名園の一つで、冬は雪吊りが見られる","minutes":90,"rainy":false,"cat":"sight"}]';
}
var ask = {kind:'spots', cond:'', busy:false, ctl:null, results:null, error:'', forTrip:null, started:0};
function askAvailable(){ return !!store.sample && !store.sampleDenied; }
function runAsk(t){
  if (ask.busy || !askAvailable()) return;
  ask.busy = true; ask.error = ''; ask.results = null; ask.forTrip = t.id; ask.started = Date.now();
  ask.ctl = new AbortController();
  var kind = ask.kind;
  render();
  var tick = setInterval(function(){ var el = $('#ask-elapsed'); if (el && ask.busy) el.textContent = Math.round((Date.now() - ask.started) / 1000) + NB + '秒'; else clearInterval(tick); }, 1000);
  Promise.resolve().then(function(){ return store.sample.json(askPrompt(t, kind, ask.cond), {signal:ask.ctl.signal, cache:false}); }).then(function(v){
    var list = Array.isArray(v) ? v : [];
    ask.results = {kind:kind, items:list.filter(function(x){ return x && typeof x.name === 'string' && x.name.trim(); }).slice(0, 10)};
    if (!ask.results.items.length) ask.error = '提案を受け取れませんでした。条件を変えて、もう一度聞いてください。';
  }, function(e){
    var c = (e && e.code) || '';
    if (c === 'cancelled') ask.error = '';
    else if (c === 'not_granted' || c === 'sampling_disabled' || c === 'not_declared' || c === 'capability_disabled' || c === 'capability_removed') { store.sampleDenied = true; ask.error = ''; }
    else if (c === 'rate_limited') ask.error = 'いまは Claude に聞ける回数の上限に達しています。しばらくしてから聞いてください。';
    else if (c === 'refused') ask.error = 'この条件では提案を受け取れませんでした。条件を変えてください。';
    else if (c === 'invalid_json') ask.error = '答えの形が崩れていて読み取れませんでした。もう一度聞いてください。';
    else ask.error = 'Claude とのやりとりが途中で切れました。もう一度聞いてください。';
  }).then(function(){ ask.busy = false; clearInterval(tick); if (ui.view === 'trip' && ui.tab === 'recommend') { focusAfter = '#ask-go'; render(); } });
}

function panelRecommend(t){
  var h = weatherSection(t);
  /* 日程の見直し */
  var checks = scheduleChecks(t);
  h += '<section class="sec">' + secHead('日程の見直し', {count:checks.length + NB + '件'});
  h += checks.length ? '<ul class="km1-list km1-list--dividers">' + checks.map(function(c, i){
    var ic = c.kind === 'warn' ? 'status-warning' : c.kind === 'idea' ? 'sparkle' : 'status-info';
    return '<li class="km1-li rec-row rec-row--check"><span class="rec-row__icon rec-row__icon--' + c.kind + '">' + icon(ic) + '</span><span class="rec-row__text">' + esc(c.text) + '</span>' +
      '<button type="button" class="km1-btn km1-btn--sm" data-act="rec-check" data-i="' + i + '" id="rec-check-' + i + '">' + esc(c.label) + '</button></li>';
  }).join('') + '</ul>' : emptyRow('いまの日程で気になるところはありません。');
  h += '</section>';
  /* 持ち物 */
  var ps = packSuggestions(t);
  h += '<section class="sec">' + secHead('この旅に合いそうな持ち物', {count:ps.length + NB + '個', end:ps.length > 1 ? '<button type="button" class="km1-btn km1-btn--sm" data-act="rec-pack-all">' + icon('add') + 'すべて持ち物に足す</button>' : ''});
  h += ps.length ? '<ul class="km1-list km1-list--dividers">' + ps.map(function(p, i){
    return '<li class="km1-li rec-row"><span class="rec-row__icon">' + icon('task-list') + '</span><span class="rec-row__text"><b>' + esc(p.name) + '</b><span class="rec-row__why">' + esc(p.group) + ' · ' + esc(p.why) + '</span></span>' +
      '<button type="button" class="km1-btn km1-btn--sm" data-act="rec-pack" data-i="' + i + '" id="rec-pack-' + i + '">' + icon('add') + '<span>足す<span class="sr">（' + esc(p.name) + '）</span></span></button></li>';
  }).join('') + '</ul>' : emptyRow('季節や行き先から思いつく持ち物は、すべてリストに入っています。');
  h += '<p class="sec-note">季節（出発の月）、泊まる数、乗り物、予定や行き先の言葉（温泉・海水浴・登山・海外など）から出しています。</p></section>';
  /* Claude に聞く */
  if (askAvailable()) h += askSection(t);
  /* 地図で探す */
  var ex = exploreLinks(t);
  h += '<section class="sec">' + secHead('地図で探す') + (ex.length ? '<div class="explore">' + ex.map(function(x){
    return '<a class="km1-btn" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + icon('map') + esc(x.label) + '</a>';
  }).join('') + '</div><p class="sec-note">Google マップで「' + esc(t.destination) + '」のまわりを検索します。気になった所は「行きたい所」に足しておくと、あとで日程に入れられます。</p>'
    : emptyRow('「基本情報」で行き先を入れると、そのまわりの観光スポットやごはんを地図で探せます。')) + '</section>';
  return h;
}
function askSection(t){
  var res = ask.forTrip === t.id ? ask.results : null;
  var h = '<section class="sec">' + secHead('Claude に聞く') +
    '<form class="ask-form" data-form="ask" novalidate><fieldset class="cat-pick"><legend>聞くこと</legend><div class="cat-pick__opts">' + ASK_KINDS.map(function(k){
      return '<label class="cat-pick__opt"><input type="radio" name="askKind" value="' + k.id + '"' + (ask.kind === k.id ? ' checked' : '') + (ask.busy ? ' disabled' : '') + '>' + k.label + '</label>';
    }).join('') + '</div></fieldset>' +
    field('ask-cond', '希望・条件（なくてもよい）', '<input class="km1-input" id="ask-cond" name="cond" value="' + esc(ask.cond) + '"' + (ask.busy ? ' disabled' : '') + ' aria-describedby="ask-cond-hint">', '例：歩く距離は少なめ、地元の人が行く店、夜に行ける所') +
    '<div class="ask-actions">' + (ask.busy ? '<button type="button" class="km1-btn" data-act="ask-stop" id="ask-stop">' + icon('dismiss') + '聞くのを止める</button>' : '<button type="submit" class="km1-btn km1-btn--primary" id="ask-go">' + icon('sparkle') + 'Claude に聞く</button>') + '</div></form>';
  if (ask.busy && ask.forTrip === t.id) h += '<div class="ask-progress" role="status"><span class="km1-spinner" aria-hidden="true"><span class="km1-spinner__ring"></span></span><div><p class="ask-progress__title">Claude が考えています（<span id="ask-elapsed">0' + NB + '秒</span>）</p><p class="ask-progress__steps">旅の中身を送る → 考える → 提案を受け取る。ふつうは 10〜60 秒かかります。初めてのときは、Claude を使ってよいかの確認が出ます。</p></div></div>';
  if (ask.error && ask.forTrip === t.id) h += '<div class="km1-alert km1-alert--warning" role="alert" style="margin-top:12px"><span class="km1-alert__icon">' + icon('status-warning') + '</span><div class="km1-alert__body"><p class="km1-alert__text">' + esc(ask.error) + '</p></div></div>';
  if (res && res.items.length) {
    var isPack = res.kind === 'packing';
    h += '<ul class="km1-list km1-list--dividers ask-results">' + res.items.map(function(x, i){
      var why = String(x.why || ''), area = String(x.area || '');
      var added = isPack ? t.packing.some(function(p){ return normText(p.name) === normText(x.name); }) : t.wishes.some(function(w){ return normText(w.name) === normText(x.name); }) || t.items.some(function(it){ return normText(it.title) === normText(x.name); });
      return '<li class="km1-li rec-row"><span class="rec-row__icon">' + (isPack ? icon('task-list') : catMark(['sight','food','activity','shop'].indexOf(x.cat) >= 0 ? x.cat : 'sight')) + '</span>' +
        '<span class="rec-row__text"><b>' + esc(x.name) + '</b>' + (x.rainy === true ? badge('雨の日も行ける') : '') +
        '<span class="rec-row__why">' + esc([isPack ? x.group : area, why, !isPack && x.minutes ? '目安 ' + Math.round(Number(x.minutes) || 0) + ' 分' : ''].filter(Boolean).join(' · ')) + '</span></span>' +
        (added ? '<span class="rec-row__done">' + icon('check') + '足しました</span>' :
          (isPack ? '<button type="button" class="km1-btn km1-btn--sm" data-act="ask-add-pack" data-i="' + i + '" id="ask-add-' + i + '">' + icon('add') + '<span>持ち物に足す<span class="sr">（' + esc(x.name) + '）</span></span></button>'
            : '<span class="rec-row__btns"><button type="button" class="km1-btn km1-btn--sm" data-act="ask-add-wish" data-i="' + i + '" id="ask-add-' + i + '">' + icon('add') + '<span>行きたい所に足す<span class="sr">（' + esc(x.name) + '）</span></span></button>' +
              mapLink(mapSearchUrl(x.name + ' ' + (t.destination || '')), '「' + x.name + '」を地図で開く') + '</span>')) + '</li>';
    }).join('') + '</ul><p class="sec-note">Claude の提案です。閉まっていたり、営業時間や料金が変わっていたりすることがあるので、行く前に公式の情報で確かめてください。</p>';
  }
  return h + '</section>';
}
