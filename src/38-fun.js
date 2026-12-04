/* ---------- 旅程づくりを楽しく ----------
   ・旅の進み具合（しおりが育っていく段階）と「次にやること」をひとつだけ出す
   ・日ごとの色と線の模様（日程の見出し・地図で同じものを使う。色だけに頼らず線の模様でも見分ける：KM1-COL-001） */
var DAY_STYLE = [
  {c:'#10218B', dash:'', name:'実線'}, {c:'#C4314B', dash:'10 5', name:'破線'}, {c:'#0F7B6C', dash:'2 5', name:'点線'},
  {c:'#B35C00', dash:'12 4 2 4', name:'一点鎖線'}, {c:'#6B3FA0', dash:'5 5', name:'短い破線'}, {c:'#2F6F9F', dash:'16 6', name:'長い破線'}, {c:'#6B6400', dash:'1 4', name:'細かい点線'}
];
function dayStyle(d){ return DAY_STYLE[(d - 1) % DAY_STYLE.length]; }

/* 進み具合：段階ごとに「できた」を判定する */
function tripSteps(t){
  var nonMove = t.items.filter(function(x){ return x.cat !== 'move'; });
  var filled = 0; for (var d = 1; d <= t.days; d++) if (nonMove.filter(function(x){ return x.day === d; }).length >= 2) filled++;
  var nights = t.days - 1;
  return [
    {id:'basic', label:'行き先', done:!!(t.destination && t.start), act:'goto-tab', tab:'info', next:'行き先と日にちを決める'},
    {id:'wish', label:'行きたい所', done:t.wishes.length + nonMove.length >= 3, act:'goto-tab', tab:'wish', next:'行きたい所を見つける', n:t.wishes.length},
    {id:'days', label:'日程', done:filled === t.days, act:'goto-day', next:filled ? (filled + 1) + '日目の予定を考える' : '1日目の予定を考える', n:filled + '/' + t.days + NB + '日'},
    {id:'stay', label:nights ? '宿と移動' : '移動', done:(nights ? t.stays.length > 0 : true) && !t.items.concat(t.stays).some(function(x){ return x.book === 'need'; }), act:'goto-tab', tab:'stay', next:nights && !t.stays.length ? '泊まる宿を決める' : '予約を済ませる'},
    {id:'pack', label:'持ち物', done:t.packing.length >= 5, act:'goto-tab', tab:'packing', next:'持ち物を用意する'}
  ];
}
function progressStrip(t){
  if (store.readOnly) return '';
  var st = tripSteps(t), done = st.filter(function(s){ return s.done; }).length, next = st.filter(function(s){ return !s.done; })[0];
  var h = '<section class="prog" aria-labelledby="prog-title"><div class="prog__head"><h2 class="prog__title" id="prog-title" tabindex="-1">' + (next ? 'しおりができるまで' : 'しおりの準備ができました') + '</h2>' +
    '<span class="prog__count num">' + done + ' / ' + st.length + '</span></div>' +
    '<ol class="prog__steps">' + st.map(function(s, i){
      return '<li class="prog__step' + (s.done ? ' is-done' : '') + (s === next ? ' is-next' : '') + '"><span class="prog__dot" aria-hidden="true">' + (s.done ? icon('check') : (i + 1)) + '</span><span class="prog__label">' + esc(s.label) + (s.n != null && !s.done ? '<small class="num">' + esc(String(s.n)) + '</small>' : '') + '</span><span class="sr">' + (s.done ? '（できた）' : '（まだ）') + '</span></li>';
    }).join('') + '</ol>';
  var canDraft = t.destination && draftDays(t).length;
  if (next) h += '<p class="prog__next"><span>次は</span><button type="button" class="km1-btn km1-btn--sm km1-btn--primary" data-act="prog-next" data-step="' + next.id + '" id="prog-next">' + esc(next.next) + icon('chevron-right') + '</button>' +
    (canDraft && (next.id === 'wish' || next.id === 'days') ? '<span>または</span><button type="button" class="km1-btn km1-btn--sm" data-act="draft" id="draft-open">' + icon('sparkle') + 'おまかせで下書き</button>' : '') + '</p>';
  else h += '<p class="prog__next"><span>印刷したり、リンクで配ったりできます。</span><a class="km1-btn km1-btn--sm km1-btn--primary" href="#shiori-' + esc(t.id) + '">' + icon('book') + 'しおりを見る</a></p>';
  return h + '</section>';
}
function progNext(t, id){
  var s = tripSteps(t).filter(function(x){ return x.id === id; })[0]; if (!s) return;
  if (s.act === 'goto-tab') { go('#trip-' + t.id + '-' + s.tab); return; }
  for (var d = 1; d <= t.days; d++) if (t.items.filter(function(x){ return x.day === d && x.cat !== 'move'; }).length < 2) break;
  d = Math.min(d, t.days); ui.schedView = 'day'; render();
  var q = document.getElementById('quick-' + d), sec = document.getElementById('sec-day-' + d);
  if (sec) sec.scrollIntoView({block:'start'}); if (q) q.focus();
}
/* ゆとりは 1 行の細い帯に（詰め込みすぎの日だけ、内訳と注意を出す） */
function yutoriLine(t, d){
  var L = dayLoad(t, d); if (!L || L.span < 60) return '';
  var p = function(v){ return (v / L.span * 100).toFixed(1); };
  var txt = 'ゆとり ' + Math.round(L.ratio * 100) + '%（' + YUTORI_LABEL[L.level] + '）';
  var detail = tm(String(Math.floor(L.start / 60)).padStart(2, '0') + ':' + String(L.start % 60).padStart(2, '0')) + '〜' + tm(String(Math.floor(L.end / 60)).padStart(2, '0') + ':' + String(L.end % 60).padStart(2, '0')) +
    ' のうち、予定 ' + minLabel(L.busy) + '・移動 ' + minLabel(L.move) + '・空き ' + minLabel(L.free);
  return '<div class="yline yline--' + L.level + '"><span class="yline__bar" role="img" aria-label="' + esc(txt + '。' + detail) + '" title="' + esc(detail) + '">' +
      '<span class="yutori__seg yutori__seg--busy" style="width:' + p(L.busy) + '%"></span><span class="yutori__seg yutori__seg--move ln" data-line="rail" style="width:' + p(L.move) + '%"></span></span>' +
    '<span class="yline__label">' + (L.level === 'tight' ? icon('status-warning') : '') + esc(txt) + '</span>' +
    (L.level === 'tight' ? '<span class="yline__detail">' + esc(detail) + '。予定を減らすか、別の日に移すと楽になります。</span>' : '') + '</div>';
}
