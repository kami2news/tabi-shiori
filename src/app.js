(function(){
'use strict';

/* ---------- 基本の道具 ---------- */
var NB = ' ';
function $(s, r){ return (r||document).querySelector(s); }
function $$(s, r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function uid(){ return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function icon(name, opt){
  opt = opt || {};
  var size = opt.size || 20;
  var a = opt.label ? 'role="img" aria-label="' + esc(opt.label) + '"' : 'aria-hidden="true" focusable="false"';
  return '<svg class="km1-icon km1-icon--b" width="' + size + '" height="' + size + '" viewBox="0 0 20 20" ' + a + '><use href="#km1-' + name + '-' + (opt.filled ? 'filled' : 'regular') + '"/></svg>';
}
function yen(n){
  n = Math.round(Number(n) || 0);
  return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('ja-JP') + NB + '円';
}
function toHalf(s){ return String(s || '').replace(/[０-９]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }); }
function parseAmount(s){
  s = toHalf(s).replace(/[,，\s円]/g, '');
  if (s === '') return 0;
  if (!/^\d+$/.test(s)) return NaN;
  return parseInt(s, 10);
}
function safeUrl(u){ return /^https:\/\/[^\s]+$/i.test(String(u || '').trim()) ? String(u).trim() : ''; }

/* 日付: 'YYYY-MM-DD' を手元の日付として扱う */
var WD = ['日','月','火','水','木','金','土'];
function pd(s){ var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2]-1, +m[3]) : null; }
function iso(d){ return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
function addDays(d, n){ var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; }
function md(d){ return (d.getMonth()+1) + '/' + d.getDate() + '（' + WD[d.getDay()] + '）'; }
function ymd(d){ return d.getFullYear() + '/' + md(d); }
function today(){ var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
function diffDays(a, b){ return Math.round((b - a) / 86400000); }
function tm(s){ var m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m ? (+m[1]) + ':' + m[2] : ''; }
function nightsLabel(days){ return days <= 1 ? '日帰り' : (days - 1) + '泊' + days + '日'; }
function dayDate(trip, n){ var s = pd(trip.start); return s ? addDays(s, n - 1) : null; }
function tripRange(trip, withYear){
  var s = pd(trip.start); if (!s) return '';
  var e = addDays(s, trip.days - 1);
  var a = withYear ? ymd(s) : md(s);
  if (trip.days <= 1) return a;
  return a + '〜' + (withYear && e.getFullYear() !== s.getFullYear() ? ymd(e) : md(e));
}
function countdown(trip){
  var s = pd(trip.start); if (!s) return null;
  var t = today(); var d = diffDays(t, s); var e = d + trip.days - 1;
  if (d > 1) return {kind:'future', text:'出発まであと' + NB + d + NB + '日', n:d};
  if (d === 1) return {kind:'future', text:'明日 出発', n:1};
  if (d === 0) return {kind:'now', text:'今日 出発', n:0};
  if (e >= 0) return {kind:'now', text:'旅行中（' + (1 - d) + '日目）', n:0};
  return {kind:'past', text:'終了', n:0};
}

/* ---------- 分類（色と模様を両方使う） ---------- */
var CAT_ORDER = ['blue','marigold','teal','pumpkin','grape','lime','cranberry','cyan','brown','pink','green','berry'];
var PATTERNS = ['solid','horizontal','vertical','diagonal','grid','crosshatch','dots','checker'];
var PATTERN_JA = {solid:'塗り',horizontal:'横線',vertical:'縦線',diagonal:'斜線',grid:'格子',crosshatch:'斜め格子',dots:'点',checker:'市松'};
var CATS = [
  {id:'move', label:'移動'}, {id:'sight', label:'観光'}, {id:'food', label:'食事'}, {id:'stay', label:'宿泊'},
  {id:'activity', label:'体験'}, {id:'shop', label:'買い物'}, {id:'other', label:'その他'}
];
CATS.forEach(function(c, i){ c.color = CAT_ORDER[i]; c.pattern = PATTERNS[i]; });
function cat(id){ for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i]; return CATS[CATS.length - 1]; }
function catMark(id, cls){
  var c = cat(id);
  return '<span class="km1-catmark km1-pat ' + (cls || '') + '" data-pattern="' + c.pattern + '" style="--km1-cat:var(--cat-' + c.color + ')" aria-hidden="true"></span>';
}
function catLegend(ids){
  return '<ul class="km1-catlegend" aria-label="予定の種類の見分け方">' + ids.map(function(id){
    var c = cat(id);
    return '<li class="km1-catlegend__item">' + catMark(id) + '<span>' + esc(c.label) + '<span class="sr">（' + PATTERN_JA[c.pattern] + '）</span></span></li>';
  }).join('') + '</ul>';
}
var MODES = [
  {id:'shinkansen', label:'新幹線'}, {id:'train', label:'電車'}, {id:'bus', label:'バス'}, {id:'car', label:'車'}, {id:'plane', label:'飛行機'},
  {id:'ship', label:'船'}, {id:'walk', label:'徒歩'}, {id:'bike', label:'自転車'}, {id:'other', label:'その他'}
];
function modeLabel(id){ for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i].label; return ''; }
var COVERS = [
  {id:'brand', label:'紺', css:'var(--brand)'}, {id:'teal', label:'青緑', css:'var(--cat-teal)'},
  {id:'pumpkin', label:'かぼちゃ', css:'var(--cat-pumpkin)'}, {id:'grape', label:'ぶどう', css:'var(--cat-grape)'},
  {id:'cranberry', label:'こけもも', css:'var(--cat-cranberry)'}, {id:'green', label:'緑', css:'var(--cat-green)'}
];
function coverCss(id){ for (var i = 0; i < COVERS.length; i++) if (COVERS[i].id === id) return COVERS[i].css; return COVERS[0].css; }
var PACK_GROUPS = ['貴重品','電子機器','衣類','洗面・衛生','その他'];
var PACK_PRESET = {
  '貴重品':['財布','身分証明書','健康保険証','交通系 IC カード','予約の控え'],
  '電子機器':['スマートフォン','充電器','モバイルバッテリー'],
  '衣類':['着替え','下着・靴下','上着','寝間着'],
  '洗面・衛生':['歯ブラシ','タオル','常備薬','マスク','ティッシュ'],
  'その他':['折りたたみ傘','エコバッグ','ビニール袋']
};
var TABS = [
  {id:'schedule', label:'日程', icon:'calendar'}, {id:'packing', label:'持ち物', icon:'task-list'},
  {id:'budget', label:'予算', icon:'wallet'}, {id:'notes', label:'メモ', icon:'note'}, {id:'info', label:'基本情報', icon:'settings'}
];

/* ---------- データと保存 ---------- */
var STYLE_TEXT = (document.getElementById('app-style') || {}).textContent || '';
var CODE_TEXT = (document.getElementById('app-code') || {}).textContent || '';
var DATA_EL = document.getElementById('trip-data');
function blankData(){ return {app:'tabi-shiori', version:1, rev:0, savedAt:null, trips:[]}; }
var embedded;
try { embedded = JSON.parse(DATA_EL ? DATA_EL.textContent : ''); } catch(e){ embedded = null; }
if (!embedded || !Array.isArray(embedded.trips)) embedded = blankData();
var data = clone(embedded);
var LS_KEY = 'tabi-shiori:draft';
var SS_KEY = 'tabi-shiori:saved';
function lsGet(){ try { return JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch(e){ return null; } }
function lsSet(v){ try { localStorage.setItem(LS_KEY, JSON.stringify(v)); return true; } catch(e){ return false; } }
function lsDel(){ try { localStorage.removeItem(LS_KEY); } catch(e){} }
function ssGet(k){ try { return sessionStorage.getItem(k); } catch(e){ return null; } }
function ssSet(k, v){ try { sessionStorage.setItem(k, v); } catch(e){} }
function ssDel(k){ try { sessionStorage.removeItem(k); } catch(e){} }

var dirty = false, staleDraft = null, lsOk = true;
(function(){
  var d = lsGet();
  if (d && d.data && Array.isArray(d.data.trips)) {
    if (d.baseRev === embedded.rev) { data = d.data; dirty = !!d.dirty; }
    else if (d.dirty) staleDraft = d;
    else lsDel();
  }
})();
data.trips.forEach(normalizeTrip);

var store = {api:null, downloads:null, checked:false, readOnly:false, saving:false};

function okId(id){ return typeof id === 'string' && /^[a-z0-9]{4,32}$/i.test(id); }
function normalizeTrip(t){
  if (!okId(t.id)) t.id = uid();
  ['items','packing','expenses','contacts','notes'].forEach(function(k){ (t[k] || []).forEach(function(x){ if (!okId(x.id)) x.id = uid(); }); });
  t.items = t.items || []; t.packing = t.packing || []; t.expenses = t.expenses || [];
  t.contacts = t.contacts || []; t.notes = t.notes || []; t.members = t.members || [];
  t.days = Math.max(1, Math.min(60, t.days | 0 || 1));
  t.booklet = Object.assign({paper:'A5', cover:true, schedule:true, packing:true, budget:true, notes:true}, t.booklet || {});
  return t;
}
function commit(){
  dirty = true;
  lsOk = lsSet({baseRev:embedded.rev, savedAt:Date.now(), dirty:true, data:data});
  renderBar();
}

function buildDoc(d){
  var json = JSON.stringify(d).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  var E = '</' + 'script>';
  return '<!DOCTYPE html>\n<html lang="ja">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>旅のしおり</title>\n<style id="app-style">' + STYLE_TEXT + '</' + 'style>\n</head>\n<body>\n<div id="app"></div>\n<script id="trip-data" type="application/json">' + json + E + '\n<script id="app-code">' + CODE_TEXT + E + '\n</body>\n</html>\n';
}

function errCode(e){
  if (!e) return '';
  if (typeof e === 'string') return e;
  return [e.code, e.error, e.reason, e.message].filter(Boolean).join(' ');
}
function save(){
  if (!store.api || store.saving) return;
  var next = clone(data); next.rev = (embedded.rev || 0) + 1; next.savedAt = new Date().toISOString();
  store.saving = true; renderBar();
  // 保存が通ると画面は新しい版で読み直される。読み直したあとに下書きが「別の版」と判断されないよう、先に版を合わせておく
  lsSet({baseRev:next.rev, savedAt:Date.now(), dirty:false, data:next});
  ssSet(SS_KEY, '1');
  var p;
  try { p = Promise.resolve(store.api.publish(buildDoc(next))); } catch(e){ p = Promise.reject(e); }
  p.then(function(r){
    if (r && (r.ok === false || r.error)) throw r;
    store.saving = false; embedded = next; data = clone(next); dirty = false; ssDel(SS_KEY);
    render(); toast('保存しました。共有したリンクにも新しい内容が出ます。', {kind:'success'});
  }).catch(function(e){
    store.saving = false; ssDel(SS_KEY);
    lsSet({baseRev:embedded.rev, savedAt:Date.now(), dirty:true, data:data});
    var c = errCode(e);
    if (/not_granted|not_writer/.test(c)) {
      store.readOnly = true; renderBar();
      toast('このしおりを書き換える権限がありません。変更はこのブラウザにだけ残ります。', {kind:'warning'});
    } else if (/conflict/.test(c)) {
      toast('別の画面で先に保存されました。最新の内容を読み込み直します。', {kind:'warning'});
    } else {
      renderBar();
      toast('保存できませんでした。通信を確かめて、もう一度「保存」を押してください。', {kind:'danger'});
    }
  });
}

/* ---------- 画面の状態 ---------- */
var ui = {view:'list', tripId:null, tab:'schedule'};
var focusAfter = null;
function trip(){ for (var i = 0; i < data.trips.length; i++) if (data.trips[i].id === ui.tripId) return data.trips[i]; return null; }
function route(){
  var h = decodeURIComponent((location.hash || '').replace(/^#/, ''));
  var p = h.split('-');
  if ((p[0] === 'trip' || p[0] === 'shiori') && p[1]) {
    ui.tripId = p[1];
    if (!trip()) { ui.view = 'list'; ui.tripId = null; }
    else if (p[0] === 'shiori') ui.view = 'booklet';
    else { ui.view = 'trip'; ui.tab = TABS.some(function(t){ return t.id === p[2]; }) ? p[2] : 'schedule'; }
  } else { ui.view = 'list'; ui.tripId = null; }
  render();
}
function go(h){ if (location.hash === h) route(); else location.hash = h; }

/* ---------- 描画 ---------- */
var root = document.getElementById('app');
function render(){
  var t = trip();
  document.title = t ? (t.title || '名前のない旅') + ' | 旅のしおり' : '旅のしおり';
  root.innerHTML =
    '<div class="app" data-view="' + ui.view + '">' +
      '<header class="bar" id="bar"></header>' +
      '<div id="banner"></div>' +
      '<div class="layout">' +
        '<aside class="side" aria-label="旅の一覧">' + renderSide() + '</aside>' +
        '<main class="main" id="main">' + renderMain() + '</main>' +
      '</div>' +
    '</div>';
  renderBar(); renderBanner();
  if (ui.view === 'booklet') applyPaper();
  if (focusAfter) {
    var el = $(focusAfter); focusAfter = null;
    if (el) el.focus();
  }
}

function renderBar(){
  var bar = $('#bar'); if (!bar) return;
  var status, btn = '';
  if (store.saving) status = icon('sync') + '<span>保存しています</span>';
  else if (store.api && !store.readOnly) {
    status = dirty ? icon('status-warning') + '<span>保存していない変更があります</span>' : icon('check') + '<span>保存済み</span>';
    btn = '<button type="button" class="bar__btn' + (dirty ? ' bar__btn--attn' : '') + '" data-act="save"' + (dirty ? '' : ' disabled aria-disabled="true"') + '>' + icon('save') + '保存</button>';
  } else if (!lsOk) status = icon('status-warning') + '<span>このブラウザでは保存できません。「書き出す」で控えを取ってください</span>';
  else status = icon('check') + '<span>' + (store.readOnly ? '閲覧のみ。変更はこのブラウザにだけ残ります' : '変更はこのブラウザに自動で残ります') + '</span>';
  bar.classList.toggle('bar--has-btn', !!btn);
  bar.innerHTML = '<a class="bar__brand" href="#">' + icon('book') + '旅のしおり</a>' +
    '<span class="bar__status" role="status">' + status + '</span>' + btn;
}

function renderBanner(){
  var el = $('#banner'); if (!el) return;
  if (!staleDraft) { el.innerHTML = ''; return; }
  var when = new Date(staleDraft.savedAt || Date.now());
  el.innerHTML = '<div class="km1-alert km1-alert--warning banner" role="alert"><span class="km1-alert__icon">' + icon('status-warning') + '</span><div class="km1-alert__body">' +
    '<p class="km1-alert__title">保存していない変更がこのブラウザに残っています（' + md(when) + ' ' + when.getHours() + ':' + String(when.getMinutes()).padStart(2,'0') + '）</p>' +
    '<div class="km1-alert__text">しおりがあとから別の画面で保存されたため、いまの内容とは別に残しています。' +
    '<button type="button" class="km1-btn km1-btn--sm" data-act="draft-load">残っている変更を開く</button>' +
    '<button type="button" class="km1-btn km1-btn--sm km1-btn--subtle" data-act="draft-drop">残っている変更を削除</button></div></div></div>';
}

/* 一覧 */
function sortedTrips(){
  var t0 = today();
  return data.trips.slice().sort(function(a, b){
    var sa = pd(a.start), sb = pd(b.start);
    var pa = sa && diffDays(t0, addDays(sa, a.days - 1)) < 0, pb = sb && diffDays(t0, addDays(sb, b.days - 1)) < 0;
    if (pa !== pb) return pa ? 1 : -1;
    var c = (a.start || '').localeCompare(b.start || '');
    return pa ? -c : c;
  });
}
function renderSide(){
  var list = sortedTrips();
  var h = '<div class="sec-head"><h1 class="sec-title">旅の一覧</h1><span class="sec-count">' + list.length + '</span>' +
    '<span class="sec-head__end"><button type="button" class="km1-btn' + (ui.view === 'list' ? ' km1-btn--primary' : '') + '" data-act="new-trip" id="new-trip">' + icon('add') + '旅を追加</button></span></div>';
  if (!list.length) {
    h += '<div class="km1-empty"><span class="km1-empty__icon">' + icon('map', {size:24}) + '</span><p class="km1-empty__title">旅はまだありません</p>' +
      '<p class="km1-empty__body">「旅を追加」で名前と日にちを決めると、日ごとの予定・持ち物・予算をまとめて、しおりとして印刷できます。</p>' +
      '<div class="km1-empty__actions"><button type="button" class="km1-btn" data-act="sample">見本の旅（金沢 2泊3日）を入れる</button></div></div>';
  } else {
    h += '<ul class="km1-list km1-list--dividers">' + list.map(function(t){
      var s = pd(t.start), cd = countdown(t);
      var sel = t.id === ui.tripId;
      return '<li class="km1-li trip-li' + (sel ? ' km1-li--selected' : '') + '"><a class="km1-li__primary" href="#trip-' + esc(t.id) + '"' + (sel ? ' aria-current="page"' : '') + ' id="trip-link-' + esc(t.id) + '">' +
        '<span class="km1-li__time">' + (s ? (s.getMonth()+1) + '/' + s.getDate() + '<small>' + s.getFullYear() + '</small>' : '—') + '</span>' +
        '<span class="km1-li__text"><span class="km1-li__title">' + esc(t.title || '名前のない旅') + '</span>' +
        '<span class="km1-li__desc">' + esc([t.destination, nightsLabel(t.days)].filter(Boolean).join(' · ')) + '</span>' +
        (cd ? '<span class="km1-li__desc trip-li__cd">' + esc(cd.text) + '</span>' : '') + '</span></a></li>';
    }).join('') + '</ul>';
  }
  h += '<div class="tools"><button type="button" class="km1-btn km1-btn--sm" data-act="export">' + icon('download') + 'データを書き出す</button>' +
    '<button type="button" class="km1-btn km1-btn--sm" data-act="import">' + icon('upload') + 'データを読み込む</button></div>' +
    '<p class="hint-block">書き出したデータは、別の端末で「データを読み込む」に貼り付けると同じ旅を開けます。</p>';
  return h;
}

function renderMain(){
  var t = trip();
  if (ui.view === 'booklet' && t) return renderBooklet(t);
  if (!t && !data.trips.length) {
    var rows = [['calendar','日ごとの予定','時刻・種類・場所・費用を入れると、日ごとに時刻の順で並びます。'],['task-list','持ち物','チェックを付けながら準備を進められます。'],['wallet','予算','予定の費用から、合計と 1 人あたりを出します。'],['print','しおり','表紙・日程・持ち物・予算・メモを A5 か A4 で印刷、PDF にできます。']];
    return '<div class="main__inner"><div class="sec-head"><h2 class="sec-title">このサイトでできること</h2></div><ul class="km1-list km1-list--dividers">' + rows.map(function(r){
      return '<li class="km1-li"><div class="km1-li__primary km1-li__primary--static"><span class="km1-li__lead">' + icon(r[0], {size:24}) + '</span><span class="km1-li__text"><span class="km1-li__title">' + r[1] + '</span><span class="km1-li__desc">' + r[2] + '</span></span></div></li>';
    }).join('') + '</ul></div>';
  }
  if (!t) {
    return '<div class="main__inner"><div class="km1-empty"><span class="km1-empty__icon">' + icon('book', {size:24}) + '</span>' +
      '<p class="km1-empty__title">旅を選んでください</p><p class="km1-empty__body">左の一覧から旅を選ぶと、日程・持ち物・予算・メモを編集できます。新しい旅は「旅を追加」から作ります。</p></div></div>';
  }
  var cd = countdown(t);
  var h = '<div class="main__inner">' +
    '<a class="km1-btn km1-btn--subtle back" href="#">' + icon('chevron-left') + '旅の一覧</a>' +
    '<div class="trip-head"><p class="trip-head__dates">' + esc(tripRange(t, true)) + NB + NB + esc(nightsLabel(t.days)) +
      '</p>' + (cd ? '<p class="trip-head__count">' + esc(cd.text) + '</p>' : '') +
    '<div class="trip-head__row"><div><h1 class="trip-head__title">' + esc(t.title || '名前のない旅') + '</h1>' +
      '<p class="trip-head__sub">' + esc([t.destination, t.members.length ? t.members.length + NB + '人（' + t.members.join('、') + '）' : ''].filter(Boolean).join(' · ') || '行き先と参加する人は「基本情報」で入れられます') + '</p></div>' +
      '<a class="km1-btn km1-btn--primary" href="#shiori-' + esc(t.id) + '">' + icon('book') + 'しおりを表示</a></div></div>' +
    '<div class="km1-tablist" role="tablist" aria-label="旅の中身">' + TABS.map(function(x){
      var on = x.id === ui.tab;
      return '<button type="button" role="tab" class="km1-tab" id="tab-' + x.id + '" aria-selected="' + on + '" aria-controls="panel" tabindex="' + (on ? 0 : -1) + '" data-tab="' + x.id + '">' + x.label + '</button>';
    }).join('') + '</div>' +
    '<div role="tabpanel" id="panel" aria-labelledby="tab-' + ui.tab + '">';
  if (ui.tab === 'schedule') h += panelSchedule(t);
  else if (ui.tab === 'packing') h += panelPacking(t);
  else if (ui.tab === 'budget') h += panelBudget(t);
  else if (ui.tab === 'notes') h += panelNotes(t);
  else h += panelInfo(t);
  return h + '</div></div>';
}

/* 日程 */
function sortItems(items){
  return items.slice().sort(function(a, b){
    if (!a.start && !b.start) return 0;
    if (!a.start) return 1; if (!b.start) return -1;
    return a.start.localeCompare(b.start);
  });
}
function itemCostTotal(t, it){ var c = Number(it.cost) || 0; return it.costUnit === 'total' ? c : c * Math.max(1, t.members.length); }
function costLabel(t, amount, unit){
  if (!amount) return '';
  return yen(amount) + (unit === 'total' ? '' : '/人');
}
function itemDesc(it){
  var parts = [cat(it.cat).label];
  if (it.cat === 'move') {
    if (it.mode) parts.push(modeLabel(it.mode));
    if (it.from || it.to) parts.push((it.from || '?') + ' → ' + (it.to || '?'));
  }
  if (it.place) parts.push(it.place);
  return parts.join(' · ');
}
function itemRow(t, it){
  return '<li class="km1-li"><button type="button" class="km1-li__primary" data-act="edit-item" data-id="' + esc(it.id) + '" id="item-' + esc(it.id) + '">' +
    '<span class="km1-li__time num">' + (it.start ? tm(it.start) : '<span class="muted">—</span><span class="sr">時刻なし</span>') + (it.end ? '<small>〜' + tm(it.end) + '</small>' : '') + '</span>' +
    '<span class="km1-li__text"><span class="km1-li__title">' + catMark(it.cat) + '<span>' + esc(it.title) + '</span></span>' +
    '<span class="km1-li__desc">' + esc(itemDesc(it)) + (it.memo ? ' · メモあり' : '') + '</span></span>' +
    (it.cost ? '<span class="km1-li__meta num">' + esc(costLabel(t, it.cost, it.costUnit)) + '</span>' : '') +
    '</button></li>';
}
function panelSchedule(t){
  var h = '';
  var used = {}; t.items.forEach(function(it){ used[it.cat] = 1; });
  for (var d = 1; d <= t.days; d++) {
    var items = sortItems(t.items.filter(function(it){ return it.day === d; }));
    var dt = dayDate(t, d);
    h += '<section class="sec" aria-labelledby="day-' + d + '"><div class="sec-head"><h2 class="sec-title" id="day-' + d + '"><span class="num">' + d + '</span>日目</h2>' +
      (dt ? '<span class="sec-sub">' + md(dt) + '</span>' : '') + '<span class="sec-count">' + items.length + NB + '件</span>' +
      '<span class="sec-head__end"><button type="button" class="km1-btn km1-btn--sm" data-act="add-item" data-day="' + d + '" id="add-day-' + d + '">' + icon('add') + '<span>予定を追加<span class="sr">（' + d + '日目）</span></span></button></span></div>';
    if (items.length) h += '<ul class="km1-list km1-list--dividers">' + items.map(function(it){ return itemRow(t, it); }).join('') + '</ul>';
    else h += '<p class="empty-row">この日の予定はまだありません。「予定を追加」から入れます。</p>';
    h += '</section>';
  }
  var out = t.items.filter(function(it){ return it.day > t.days || it.day < 1; });
  if (out.length) {
    h += '<section class="sec"><div class="km1-alert km1-alert--warning"><span class="km1-alert__icon">' + icon('status-warning') + '</span><div class="km1-alert__body"><p class="km1-alert__title">どの日にも入っていない予定が ' + out.length + NB + '件あります</p>' +
      '<p class="km1-alert__text">旅の日数を短くしたためです。予定を開いて日を選び直すと、日程に戻ります。</p></div></div>' +
      '<ul class="km1-list km1-list--dividers">' + sortItems(out).map(function(it){ return itemRow(t, it); }).join('') + '</ul></section>';
  }
  var ids = CATS.filter(function(c){ return used[c.id]; }).map(function(c){ return c.id; });
  if (ids.length) h += '<section class="sec"><div class="sec-head"><h2 class="sec-title">種類の見分け方</h2></div><div style="margin-top:12px">' + catLegend(ids) + '</div></section>';
  return h;
}

/* 持ち物 */
function packGroups(t){
  var g = PACK_GROUPS.slice();
  t.packing.forEach(function(p){ if (g.indexOf(p.group) < 0) g.push(p.group); });
  return g;
}
function panelPacking(t){
  var done = t.packing.filter(function(p){ return p.done; }).length, all = t.packing.length;
  var pct = all ? Math.round(done / all * 100) : 0;
  var h = '<section class="sec"><div class="sec-head"><h2 class="sec-title">持ち物</h2><span class="sec-count">' + done + ' / ' + all + '</span>' +
    '<span class="sec-head__end"><button type="button" class="km1-btn km1-btn--sm" data-act="pack-preset">' + icon('task-list') + 'よく使う持ち物をまとめて追加</button></span></div>';
  if (all) h += '<div class="km1-progress' + (done === all ? ' km1-progress--success' : '') + '" style="margin-top:12px"><div class="km1-progress__head"><span class="km1-progress__label">準備できた持ち物</span><span class="km1-progress__value num">' + (done === all ? 'すべて準備済み' : done + ' / ' + all + NB + '個') + '</span></div>' +
    '<div class="km1-progress__track" role="progressbar" aria-label="準備できた持ち物" aria-valuemin="0" aria-valuemax="' + all + '" aria-valuenow="' + done + '"><div class="km1-progress__bar" style="width:' + pct + '%"></div></div></div>';
  h += '<form class="pack-add" data-form="pack-add" novalidate>' +
    '<div class="km1-field"><label class="km1-label" for="pack-name">持ち物の名前</label><input class="km1-input" id="pack-name" name="name" autocomplete="off" aria-describedby="pack-hint"></div>' +
    '<div class="km1-field"><label class="km1-label" for="pack-group">分類</label><select class="km1-select" id="pack-group" name="group">' +
      PACK_GROUPS.map(function(g){ return '<option>' + esc(g) + '</option>'; }).join('') + '</select></div>' +
    '<button type="submit" class="km1-btn">' + icon('add') + '持ち物を追加</button></form>' +
    '<p class="km1-hint" id="pack-hint">例：カメラ、御朱印帳。Enter キーでも追加できます。</p>';
  if (!all) h += '<p class="empty-row">持ち物はまだありません。上の欄から足すか、「よく使う持ち物をまとめて追加」を押します。</p>';
  packGroups(t).forEach(function(g){
    var list = t.packing.filter(function(p){ return p.group === g; });
    if (!list.length) return;
    h += '<h3 class="sub-title">' + esc(g) + ' <span class="sec-count">' + list.filter(function(p){ return p.done; }).length + ' / ' + list.length + '</span></h3><ul class="km1-list km1-list--dividers">' +
      list.map(function(p){
        return '<li class="km1-li' + (p.done ? ' pack-done' : '') + '"><div class="row-check"><label class="km1-check"><input type="checkbox" class="km1-check__box" data-act="pack-toggle" data-id="' + esc(p.id) + '" id="pack-' + esc(p.id) + '"' + (p.done ? ' checked' : '') + '><span>' + esc(p.name) + '</span></label></div>' +
          '<span class="km1-li__trail"><button type="button" class="km1-btn km1-btn--subtle km1-btn--icon" data-act="pack-del" data-id="' + esc(p.id) + '" aria-label="' + esc(p.name) + 'を削除">' + icon('delete') + '</button></span></li>';
      }).join('') + '</ul>';
  });
  return h + '</section>';
}

/* 予算 */
function budget(t){
  var n = Math.max(1, t.members.length), byCat = {}, total = 0;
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

  h += '<section class="sec"><div class="sec-head"><h2 class="sec-title">種類ごとの費用</h2></div>';
  if (!b.total) h += '<p class="empty-row">費用はまだありません。予定に費用を入れるか、下の「費用を追加」から入れます。</p>';
  else h += '<ul class="bud-rows">' + CATS.filter(function(c){ return b.byCat[c.id]; }).map(function(c){
      var v = b.byCat[c.id];
      return '<li class="bud-row"><span class="bud-row__label">' + catMark(c.id) + esc(c.label) + '</span>' +
        '<span class="bud-row__bar" aria-hidden="true"><span class="km1-pat km1-pat--lg" data-pattern="' + c.pattern + '" style="--km1-cat:var(--cat-' + c.color + ');width:' + (v / max * 100).toFixed(1) + '%"></span></span>' +
        '<span class="bud-row__amt">' + esc(yen(v)) + '</span></li>';
    }).join('') + '</ul>';
  h += '</section>';

  var withCost = sortByDay(t.items.filter(function(it){ return it.cost; }));
  h += '<section class="sec"><div class="sec-head"><h2 class="sec-title">予定に入れた費用</h2><span class="sec-count">' + withCost.length + NB + '件</span></div>';
  if (withCost.length) h += '<ul class="km1-list km1-list--dividers">' + withCost.map(function(it){
    return '<li class="km1-li"><button type="button" class="km1-li__primary" data-act="edit-item" data-id="' + esc(it.id) + '" id="item-' + esc(it.id) + '"><span class="km1-li__text"><span class="km1-li__title">' + catMark(it.cat) + '<span>' + esc(it.title) + '</span></span>' +
      '<span class="km1-li__desc">' + it.day + '日目' + (it.start ? ' ' + tm(it.start) : '') + ' · ' + esc(costLabel(t, it.cost, it.costUnit)) + '</span></span><span class="km1-li__meta num">' + esc(yen(itemCostTotal(t, it))) + '</span></button></li>';
  }).join('') + '</ul>';
  else h += '<p class="empty-row">費用を入れた予定はまだありません。</p>';
  h += '</section>';

  h += '<section class="sec"><div class="sec-head"><h2 class="sec-title">そのほかの費用</h2><span class="sec-count">' + t.expenses.length + NB + '件</span>' +
    '<span class="sec-head__end"><button type="button" class="km1-btn km1-btn--sm" data-act="add-exp" id="add-exp">' + icon('add') + '費用を追加</button></span></div>';
  if (t.expenses.length) h += '<ul class="km1-list km1-list--dividers">' + t.expenses.map(function(x){
    return '<li class="km1-li"><button type="button" class="km1-li__primary" data-act="edit-exp" data-id="' + esc(x.id) + '" id="exp-' + esc(x.id) + '"><span class="km1-li__text"><span class="km1-li__title">' + catMark(x.cat) + '<span>' + esc(x.name) + '</span></span>' +
      '<span class="km1-li__desc">' + esc(cat(x.cat).label) + ' · ' + esc(costLabel(t, x.amount, x.unit)) + '</span></span><span class="km1-li__meta num">' + esc(yen((Number(x.amount) || 0) * (x.unit === 'total' ? 1 : b.n))) + '</span></button></li>';
  }).join('') + '</ul>';
  else h += '<p class="empty-row">お土産代や現地での交通費など、予定に入らない費用をここに入れます。</p>';
  return h + '</section>';
}
function sortByDay(items){ return items.slice().sort(function(a, b){ return (a.day - b.day) || (a.start || '99').localeCompare(b.start || '99'); }); }

/* メモ */
function panelNotes(t){
  var h = '<section class="sec"><div class="sec-head"><h2 class="sec-title">メモ</h2><span class="sec-count">' + t.notes.length + NB + '件</span>' +
    '<span class="sec-head__end"><button type="button" class="km1-btn km1-btn--sm" data-act="add-note" id="add-note">' + icon('add') + 'メモを追加</button></span></div>';
  if (t.notes.length) h += '<ul class="km1-list km1-list--dividers">' + t.notes.map(function(n){
    return '<li class="km1-li"><button type="button" class="km1-li__primary" data-act="edit-note" data-id="' + esc(n.id) + '" id="note-' + esc(n.id) + '"><span class="km1-li__lead">' + icon('note') + '</span><span class="km1-li__text"><span class="km1-li__title">' + esc(n.title || '見出しなし') + '</span>' +
      '<span class="km1-li__desc">' + esc((n.body || '').split('\n')[0].slice(0, 80)) + '</span></span></button></li>';
  }).join('') + '</ul>';
  else h += '<p class="empty-row">集合場所、雨の日の予定、宿のチェックイン時刻など、しおりに載せたいことを書きます。</p>';
  h += '</section><section class="sec"><div class="sec-head"><h2 class="sec-title">連絡先</h2><span class="sec-count">' + t.contacts.length + NB + '件</span>' +
    '<span class="sec-head__end"><button type="button" class="km1-btn km1-btn--sm" data-act="add-contact" id="add-contact">' + icon('add') + '連絡先を追加</button></span></div>';
  if (t.contacts.length) h += '<ul class="km1-list km1-list--dividers">' + t.contacts.map(function(c){
    return '<li class="km1-li"><button type="button" class="km1-li__primary" data-act="edit-contact" data-id="' + esc(c.id) + '" id="contact-' + esc(c.id) + '"><span class="km1-li__lead">' + icon('phone') + '</span><span class="km1-li__text"><span class="km1-li__title">' + esc(c.name) + '</span>' +
      '<span class="km1-li__desc">' + esc([c.phone, c.note].filter(Boolean).join(' · ')) + '</span></span></button></li>';
  }).join('') + '</ul>';
  else h += '<p class="empty-row">宿や家族の連絡先を入れておくと、しおりの最後に一覧で載ります。</p>';
  return h + '</section>';
}

/* 基本情報 */
function panelInfo(t){
  var s = pd(t.start), e = s ? iso(addDays(s, t.days - 1)) : '';
  var h = '<section class="sec"><div class="sec-head"><h2 class="sec-title">基本情報</h2></div>' +
    '<div class="form-body" style="margin-top:16px;max-width:560px">' +
    field('info-title', '旅の名前', '<input class="km1-input" id="info-title" data-bind="title" value="' + esc(t.title) + '" aria-describedby="info-title-hint">', '例：金沢 2泊3日') +
    field('info-dest', '行き先', '<input class="km1-input" id="info-dest" data-bind="destination" value="' + esc(t.destination) + '">') +
    '<div class="frow">' +
      field('info-start', '出発日', '<input type="date" class="km1-input" id="info-start" data-bind="start" value="' + esc(t.start) + '">') +
      field('info-end', '最終日', '<input type="date" class="km1-input" id="info-end" data-bind="end" value="' + esc(e) + '" aria-describedby="info-end-hint">', '', 'info-end-hint') +
    '</div>' +
    field('info-members', '参加する人', '<input class="km1-input" id="info-members" data-bind="members" value="' + esc(t.members.join('、')) + '" aria-describedby="info-members-hint">', '「、」で区切ります。人数は予算の 1 人あたりの計算に使います。') +
    field('info-slogan', 'しおりの表紙のひとこと', '<input class="km1-input" id="info-slogan" data-bind="slogan" value="' + esc(t.slogan || '') + '" aria-describedby="info-slogan-hint">', '例：冬の北陸でおいしいものを食べる旅') +
    '<fieldset class="cat-pick"><legend>表紙の色</legend><div class="cat-pick__opts">' + COVERS.map(function(c){
      return '<label class="cat-pick__opt"><input type="radio" name="cover" value="' + c.id + '" data-bind="cover"' + ((t.cover || 'brand') === c.id ? ' checked' : '') + '><span class="swatch" style="--sw:' + c.css + '"></span>' + c.label + '</label>';
    }).join('') + '</div></fieldset>' +
    '</div></section>' +
    '<section class="sec"><div class="sec-head"><h2 class="sec-title">この旅をまるごと扱う</h2></div>' +
    '<div class="danger-zone"><button type="button" class="km1-btn" data-act="dup-trip">' + icon('copy') + 'この旅を複製</button>' +
    '<button type="button" class="km1-btn km1-btn--danger" data-act="del-trip">' + icon('delete') + 'この旅を削除</button></div>' +
    '<p class="sec-note">複製すると、日程・持ち物・メモをそのまま写した新しい旅ができます。持ち物の準備の印は外れます。</p></section>';
  return h;
}
function field(id, label, control, hint, hintId, required){
  return '<div class="km1-field">' + '<label class="km1-label" for="' + id + '">' + label + (required ? '<span class="req" aria-hidden="true">必須</span>' : '') + '</label>' + control +
    '<span class="km1-hint" id="' + (hintId || id + '-hint') + '">' + (hint || '') + '</span></div>';
}

/* ---------- しおり ---------- */
function renderBooklet(t){
  var b = t.booklet;
  var opt = function(k, label){ return '<label class="km1-check"><input type="checkbox" class="km1-check__box" data-act="bk-opt" data-key="' + k + '"' + (b[k] ? ' checked' : '') + '><span>' + label + '</span></label>'; };
  var h = '<div class="bk-toolbar"><a class="km1-btn" href="#trip-' + esc(t.id) + '">' + icon('chevron-left') + '編集に戻る</a>' +
    '<div class="bk-toolbar__group"><span class="bk-toolbar__label" id="paper-label">用紙</span><div class="km1-seg" role="radiogroup" aria-labelledby="paper-label">' +
      ['A5','A4'].map(function(p){ var on = b.paper === p; return '<button type="button" role="radio" aria-checked="' + on + '" class="km1-seg__opt' + (on ? ' km1-seg__opt--on' : '') + '" data-act="bk-paper" data-paper="' + p + '" tabindex="' + (on ? 0 : -1) + '">' + p + '</button>'; }).join('') +
    '</div></div>' +
    '<div class="bk-toolbar__group" role="group" aria-label="しおりに載せる内容"><span class="bk-toolbar__label">載せる内容</span>' + opt('cover','表紙') + opt('schedule','日程') + opt('packing','持ち物') + opt('budget','予算') + opt('notes','メモ・連絡先') + '</div>' +
    printControl() + '</div>' +
    '<div class="bk-wrap"><p class="bk-hint">' + printHint() + '</p>' +
    '<div class="bk" data-paper="' + b.paper + '">';
  var sections = [];
  if (b.schedule) sections.push(['日程', bkSchedule(t)]);
  if (b.packing) sections.push(['持ち物', bkPacking(t)]);
  if (b.budget) sections.push(['予算', bkBudget(t)]);
  if (b.notes) sections.push(['メモ・連絡先', bkNotes(t)]);
  if (b.cover) h += bkCover(t, sections.map(function(s){ return s[0]; }));
  sections.forEach(function(s, i){ h += '<article class="sheet" aria-label="' + s[0] + '"><h2 class="bk-h"><span class="num">' + (i + 1) + '</span>' + s[0] + '</h2>' + s[1] + '</article>'; });
  if (!b.cover && !sections.length) h += '<div class="sheet"><p>載せる内容が選ばれていません。上の「載せる内容」で選んでください。</p></div>';
  return h + '</div></div>';
}
function bkCover(t, toc){
  return '<article class="sheet sheet--cover" aria-label="表紙"><div class="cover-band" style="--cover:' + coverCss(t.cover) + '"></div>' +
    '<p class="cover-kicker">旅のしおり</p><h1 class="cover-title">' + esc(t.title || '名前のない旅') + '</h1>' +
    (t.slogan ? '<p class="cover-slogan">' + esc(t.slogan) + '</p>' : '') +
    '<dl class="cover-meta">' +
      (t.destination ? '<dt>行き先</dt><dd>' + esc(t.destination) + '</dd>' : '') +
      '<dt>日にち</dt><dd><span class="num">' + esc(tripRange(t, true)) + '</span>' + NB + NB + esc(nightsLabel(t.days)) + '</dd>' +
      (t.members.length ? '<dt>参加する人</dt><dd>' + esc(t.members.join('、')) + '（' + t.members.length + NB + '人）</dd>' : '') +
    '</dl>' +
    (toc.length ? '<ol class="cover-toc" aria-label="もくじ">' + toc.map(function(x, i){ return '<li><span class="num">' + (i + 1) + '</span><span>' + esc(x) + '</span></li>'; }).join('') + '</ol>' : '') +
    '<div class="cover-memo"><p>メモ</p><div></div></div>' +
    '<p class="cover-foot">designed with KM1</p></article>';
}
function bkSchedule(t){
  var used = {}; t.items.forEach(function(it){ used[it.cat] = 1; });
  var ids = CATS.filter(function(c){ return used[c.id]; }).map(function(c){ return c.id; });
  var h = ids.length ? '<div class="bk-legend">' + catLegend(ids) + '</div>' : '';
  for (var d = 1; d <= t.days; d++) {
    var items = sortItems(t.items.filter(function(it){ return it.day === d; }));
    var dt = dayDate(t, d);
    h += '<section class="bk-day"><h3 class="bk-day__h"><span>' + d + '日目</span>' + (dt ? '<span class="num">' + md(dt) + '</span>' : '') + '</h3>';
    if (!items.length) h += '<p class="bk-empty">予定なし</p>';
    else h += '<ol class="bk-items">' + items.map(function(it){
      var url = safeUrl(it.url);
      return '<li class="bk-item"><span class="bk-item__time">' + (it.start ? tm(it.start) : '') + (it.end ? '<small>〜' + tm(it.end) + '</small>' : '') + '</span>' + catMark(it.cat) +
        '<div><p class="bk-item__title">' + esc(it.title) + '</p><p class="bk-item__desc">' + esc(itemDesc(it)) + '</p>' +
        (it.memo ? '<p class="bk-item__memo">' + esc(it.memo) + '</p>' : '') +
        (url ? '<p class="bk-item__desc">' + esc(url.replace(/^https:\/\//, '').slice(0, 60)) + '</p>' : '') + '</div>' +
        '<span class="bk-item__cost">' + esc(costLabel(t, it.cost, it.costUnit)) + '</span></li>';
    }).join('') + '</ol>';
    h += '</section>';
  }
  return h;
}
function bkPacking(t){
  var h = '<div class="bk-pack">';
  packGroups(t).forEach(function(g){
    var list = t.packing.filter(function(p){ return p.group === g; });
    if (!list.length) return;
    h += '<section><h3>' + esc(g) + '</h3><ul>' + list.map(function(p){
      return '<li><span class="bk-box" aria-hidden="true">' + (p.done ? '✓' : '') + '</span><span>' + esc(p.name) + (p.done ? '<span class="sr">（準備済み）</span>' : '') + '</span></li>';
    }).join('') + '</ul></section>';
  });
  h += '<section><h3>書き足す</h3><ul>' + [1,2,3,4].map(function(){ return '<li><span class="bk-box" aria-hidden="true"></span><span></span></li>'; }).join('') + '</ul></section>';
  return h + '</div>';
}
function bkBudget(t){
  var b = budget(t);
  var h = '<table class="bk-table"><thead><tr><th>種類</th><th class="r">全員分</th><th class="r">1人あたり</th></tr></thead><tbody>' +
    CATS.filter(function(c){ return b.byCat[c.id]; }).map(function(c){
      return '<tr><td><span class="lab">' + catMark(c.id) + esc(c.label) + '</span></td><td class="r">' + esc(yen(b.byCat[c.id])) + '</td><td class="r">' + esc(yen(b.byCat[c.id] / b.n)) + '</td></tr>';
    }).join('') + '</tbody><tfoot><tr><td>合計（' + b.n + NB + '人）</td><td class="r">' + esc(yen(b.total)) + '</td><td class="r">' + esc(yen(b.per)) + '</td></tr></tfoot></table>';
  if (Number(t.budgetLimit)) h += '<p style="margin:2mm 0 0">予算の上限は 1 人あたり <span class="num">' + esc(yen(t.budgetLimit)) + '</span>' + (b.per > t.budgetLimit ? '（<span class="num">' + esc(yen(b.per - t.budgetLimit)) + '</span> こえています）' : '（残り <span class="num">' + esc(yen(t.budgetLimit - b.per)) + '</span>）') + '</p>';
  var rows = sortByDay(t.items.filter(function(it){ return it.cost; })).map(function(it){
    return '<tr><td class="num">' + it.day + '日目</td><td><span class="lab">' + catMark(it.cat) + esc(it.title) + '</span></td><td class="r">' + esc(costLabel(t, it.cost, it.costUnit)) + '</td><td class="r">' + esc(yen(itemCostTotal(t, it))) + '</td></tr>';
  }).concat(t.expenses.map(function(x){
    return '<tr><td>ほか</td><td><span class="lab">' + catMark(x.cat) + esc(x.name) + '</span></td><td class="r">' + esc(costLabel(t, x.amount, x.unit)) + '</td><td class="r">' + esc(yen((Number(x.amount) || 0) * (x.unit === 'total' ? 1 : b.n))) + '</td></tr>';
  }));
  if (rows.length) h += '<h3 class="bk-sub">内訳</h3><table class="bk-table"><thead><tr><th>日</th><th>内容</th><th class="r">入力した額</th><th class="r">全員分</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>';
  return h;
}
function bkNotes(t){
  var h = '';
  if (t.notes.length) h += t.notes.map(function(n){ return '<div class="bk-note"><h4>' + esc(n.title || 'メモ') + '</h4>' + (n.body ? '<p>' + esc(n.body) + '</p>' : '') + '</div>'; }).join('');
  if (t.contacts.length) h += '<h3 class="bk-sub">連絡先</h3><table class="bk-table"><thead><tr><th>名前</th><th>電話番号</th><th>メモ</th></tr></thead><tbody>' +
    t.contacts.map(function(c){ return '<tr><td>' + esc(c.name) + '</td><td class="num" style="white-space:nowrap">' + esc(c.phone) + '</td><td>' + esc(c.note) + '</td></tr>'; }).join('') + '</tbody></table>';
  h += '<h3 class="bk-sub">自由メモ</h3><div class="bk-lines"></div>';
  return h;
}
var inFrame = (function(){ try { return window.self !== window.top; } catch(e){ return true; } })();
function printControl(){
  if (!inFrame) return '<button type="button" class="km1-btn km1-btn--primary push" data-act="print">' + icon('print') + '印刷・PDF で保存</button>';
  if (store.downloads) return '<button type="button" class="km1-btn km1-btn--primary push" data-act="bk-save">' + icon('download') + 'しおりをファイルに保存</button>';
  return '';
}
function printHint(){
  if (!inFrame) return '印刷画面の送り先で「PDF に保存」を選ぶと PDF になります。用紙の大きさは上の「用紙」に合わせて出ます。';
  if (store.downloads) return '「しおりをファイルに保存」で HTML ファイルを保存し、ブラウザで開いて「印刷・PDF で保存」を押すと、印刷や PDF への保存ができます。';
  return 'この画面からは印刷できません。印刷するときは、このしおりを「ファイルに保存」できる画面（Claude のアプリやブラウザ）で開いてください。';
}
function bookletFile(t){
  var b = t.booklet, a4 = b.paper === 'A4';
  var inner = $('.bk') ? $('.bk').outerHTML : '';
  var E = '</' + 'script>';
  return '<!DOCTYPE html>\n<html lang="ja" data-theme="light">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + esc(t.title || '旅のしおり') + '｜旅のしおり</title>\n' +
    '<style>' + STYLE_TEXT + '</' + 'style>\n<style>@page{size:' + (a4 ? 'A4' : 'A5') + ' portrait;margin:' + (a4 ? '16mm' : '12mm') + '}@media print{.sheet--cover{height:' + (a4 ? '262mm' : '183mm') + ';overflow:hidden}}.bk-toolbar{top:0}</' + 'style>\n</head>\n<body>\n' +
    '<div class="bk-toolbar"><span class="bk-toolbar__label">' + esc(t.title || '旅のしおり') + '（' + b.paper + '）</span><button type="button" class="km1-btn km1-btn--primary push" onclick="window.print()">印刷・PDF で保存</button></div>\n' +
    '<div class="bk-wrap"><p class="bk-hint">印刷画面の送り先で「PDF に保存」を選ぶと PDF になります。用紙は ' + b.paper + ' で出ます。</p>' + inner + '</div>\n</body>\n</html>\n';
}
function saveBooklet(t){
  var name = String(t.title || '旅のしおり').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_').slice(0, 60) || '旅のしおり';
  Promise.resolve().then(function(){ return store.downloads.save({filename:'旅のしおり_' + name + '.html', data:bookletFile(t)}); }).then(function(r){
    toast('しおりのファイルを渡しました。開いて「印刷・PDF で保存」を押します。', {kind:'success'});
  }, function(e){
    var c = (e && e.code) || '';
    if (c === 'declined') return;
    if (c === 'rate_limited') toast('保存の確認がすでに開いています。そちらで答えてください。', {kind:'warning'});
    else if (c === 'host_unavailable') toast('このアプリではファイルを保存できません。ブラウザかパソコンで開いて保存してください。', {kind:'warning'});
    else toast('しおりのファイルを保存できませんでした。時間をおいてもう一度押してください。', {kind:'danger'});
  });
}
function applyPaper(){
  var t = trip(); if (!t) return;
  var a4 = t.booklet.paper === 'A4';
  var el = document.getElementById('page-style');
  if (!el) { el = document.createElement('style'); el.id = 'page-style'; document.head.appendChild(el); }
  el.textContent = '@page{size:' + (a4 ? 'A4' : 'A5') + ' portrait;margin:' + (a4 ? '16mm' : '12mm') + '}' +
    '@media print{.sheet--cover{height:' + (a4 ? '262mm' : '183mm') + ';overflow:hidden}}';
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

/* ---------- ダイアログ ---------- */
var dlg = document.createElement('dialog');
dlg.className = 'km1-dialog dlg';
document.body.appendChild(dlg);
var dlgState = null;
function openDialog(o){
  dlgState = {opener: document.activeElement, focusSel: o.focusSel, onSubmit: o.onSubmit, onDelete: o.onDelete};
  dlg.setAttribute('aria-labelledby', 'dlg-title');
  dlg.innerHTML = '<form class="dlg-form" novalidate><h2 class="km1-dialog__title" id="dlg-title">' + esc(o.title) + '</h2>' +
    '<div class="km1-dialog__body form-body">' + o.body + '</div>' +
    '<div class="dlg-actions">' + (o.onDelete ? '<button type="button" class="km1-btn km1-btn--danger push" data-dlg="delete">' + icon('delete') + esc(o.deleteLabel || '削除') + '</button>' : '') +
    '<button type="button" class="km1-btn" data-dlg="cancel">' + esc(o.cancelLabel || 'キャンセル') + '</button>' +
    (o.submitLabel !== null ? '<button type="submit" class="km1-btn ' + (o.danger ? 'km1-btn--primary' : 'km1-btn--primary') + '">' + esc(o.submitLabel || '保存') + '</button>' : '') + '</div></form>';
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
function itemDialog(t, it, day){
  var isNew = !it;
  it = it || {cat:'sight', day:day || 1, costUnit:'person'};
  var days = '';
  var maxDay = Math.max(t.days, it.day || 1);
  for (var d = 1; d <= maxDay; d++) { var dt = dayDate(t, d); days += '<option value="' + d + '"' + (d === it.day ? ' selected' : '') + '>' + d + '日目' + (dt ? ' ' + md(dt) : '') + (d > t.days ? '（日程の外）' : '') + '</option>'; }
  var body =
    field('f-title', '予定の名前', '<input class="km1-input" id="f-title" name="title" value="' + esc(it.title || '') + '" required aria-describedby="f-title-hint">', '例：兼六園を散歩', null, true) +
    '<fieldset class="cat-pick"><legend>種類</legend><div class="cat-pick__opts">' + CATS.map(function(c){
      return '<label class="cat-pick__opt"><input type="radio" name="cat" value="' + c.id + '"' + (it.cat === c.id ? ' checked' : '') + '>' + catMark(c.id) + c.label + '</label>';
    }).join('') + '</div></fieldset>' +
    '<div class="frow">' +
      field('f-day', '日', '<select class="km1-select" id="f-day" name="day">' + days + '</select>') +
      field('f-start', '開始', '<input type="time" class="km1-input" id="f-start" name="start" value="' + esc(it.start || '') + '">') +
      field('f-end', '終了', '<input type="time" class="km1-input" id="f-end" name="end" value="' + esc(it.end || '') + '" aria-describedby="f-end-hint">') +
    '</div>' +
    '<div class="cond" id="f-move"' + (it.cat === 'move' ? '' : ' hidden') + '><div class="form-body"><div class="frow">' +
      field('f-mode', '移動の手段', '<select class="km1-select" id="f-mode" name="mode"><option value="">選ばない</option>' + MODES.map(function(m){ return '<option value="' + m.id + '"' + (it.mode === m.id ? ' selected' : '') + '>' + m.label + '</option>'; }).join('') + '</select>') +
      field('f-from', '出発', '<input class="km1-input" id="f-from" name="from" value="' + esc(it.from || '') + '">') +
      field('f-to', '到着', '<input class="km1-input" id="f-to" name="to" value="' + esc(it.to || '') + '">') +
    '</div></div></div>' +
    field('f-place', '場所', '<input class="km1-input" id="f-place" name="place" value="' + esc(it.place || '') + '" aria-describedby="f-place-hint">', '例：石川県金沢市兼六町') +
    '<div class="frow frow--cost">' +
      field('f-cost', '費用（円）', '<input class="km1-input num" id="f-cost" name="cost" inputmode="numeric" value="' + (it.cost || '') + '" aria-describedby="f-cost-hint">', '空なら費用なし') +
      field('f-unit', '費用の数え方', '<select class="km1-select" id="f-unit" name="costUnit"><option value="person"' + (it.costUnit !== 'total' ? ' selected' : '') + '>1人あたり</option><option value="total"' + (it.costUnit === 'total' ? ' selected' : '') + '>全員でこの額</option></select>') +
    '</div>' +
    field('f-url', 'リンク', '<input type="url" class="km1-input" id="f-url" name="url" value="' + esc(it.url || '') + '" aria-describedby="f-url-hint">', '予約ページや地図のリンク。https:// から始まるもの') +
    '<div class="km1-field"><label class="km1-label" for="f-memo">メモ</label><textarea class="km1-input km1-textarea" id="f-memo" name="memo" rows="3">' + esc(it.memo || '') + '</textarea></div>';
  openDialog({
    title: isNew ? '予定を追加' : '予定を編集',
    body: body,
    submitLabel: isNew ? '追加' : '保存',
    deleteLabel: 'この予定を削除',
    focusSel: isNew ? '#add-day-' + (day || 1) : '#item-' + it.id,
    onOpen: function(d){
      $$('input[name=cat]', d).forEach(function(r){ r.addEventListener('change', function(){ $('#f-move', d).hidden = r.value !== 'move' || !r.checked; }); });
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
        place:val(f, 'place'), cost:cost, costUnit:val(f, 'costUnit'), url:url, memo:f.elements.memo.value.trim()});
      if (isNew) t.items.push(rec);
      commit(); render();
      toast(isNew ? '「' + title + '」を' + rec.day + '日目に追加しました。' : '予定を保存しました。', {kind:'success'});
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
      '<div class="frow frow--cost">' + field('e-amount', '金額（円）', '<input class="km1-input num" id="e-amount" name="amount" inputmode="numeric" value="' + (x.amount || '') + '" aria-describedby="e-amount-hint">', '', null, true) +
      field('e-unit', '数え方', '<select class="km1-select" id="e-unit" name="unit"><option value="person"' + (x.unit !== 'total' ? ' selected' : '') + '>1人あたり</option><option value="total"' + (x.unit === 'total' ? ' selected' : '') + '>全員でこの額</option></select>') + '</div>',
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
      Object.assign(rec, {name:name, cat:val(f, 'cat'), amount:amt, unit:val(f, 'unit')});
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
function newTripDialog(){
  openDialog({
    title: '旅を追加', submitLabel: '旅を追加',
    body: field('t-title', '旅の名前', '<input class="km1-input" id="t-title" name="title" aria-describedby="t-title-hint">', '例：金沢 2泊3日', null, true) +
      field('t-dest', '行き先', '<input class="km1-input" id="t-dest" name="destination" aria-describedby="t-dest-hint">', '例：石川県金沢市') +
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
        members:splitMembers(val(f, 'members')), cover:'brand', createdAt:Date.now()});
      data.trips.push(t); commit();
      dlgState.focusSel = null;
      setTimeout(function(){ focusAfter = '#tab-schedule'; go('#trip-' + t.id + '-schedule'); toast('「' + title + '」を作りました。日ごとに予定を足していきます。', {kind:'success'}); }, 0);
      return true;
    }
  });
}
function splitMembers(s){ return String(s || '').split(/[、,，\n]/).map(function(x){ return x.trim(); }).filter(Boolean); }

/* 書き出しと読み込み */
function exportDialog(){
  var json = JSON.stringify({app:'tabi-shiori', version:1, trips:data.trips}, null, 1);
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
      var list = obj && Array.isArray(obj.trips) ? obj.trips : (obj && obj.title ? [obj] : null);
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

/* 見本 */
function sampleTrip(){
  var t0 = today(), s = addDays(t0, 21);
  while (s.getDay() !== 5) s = addDays(s, 1);
  var I = function(day, start, end, c, title, extra){ return Object.assign({id:uid(), day:day, start:start, end:end, cat:c, title:title, place:'', cost:0, costUnit:'person', url:'', memo:''}, extra || {}); };
  var P = function(g, n, d){ return {id:uid(), group:g, name:n, done:!!d}; };
  return normalizeTrip({
    id:uid(), title:'金沢 2泊3日', destination:'石川県金沢市', start:iso(s), days:3, members:['あや','けい','みお'],
    slogan:'冬の北陸で、おいしいものと古い町並みを歩く', cover:'brand', budgetLimit:80000, createdAt:Date.now(),
    items:[
      I(1,'07:30','','other','東京駅に集合',{place:'東京駅 新幹線の改札前', memo:'遅れるときはグループに連絡'}),
      I(1,'08:00','10:40','move','北陸新幹線で金沢へ',{mode:'shinkansen', from:'東京', to:'金沢', cost:14500, memo:'金額は目安。予約したら直す'}),
      I(1,'11:00','12:00','food','近江町市場で海鮮丼',{place:'近江町市場', cost:3000}),
      I(1,'13:00','15:00','sight','兼六園を散歩',{place:'兼六園'}),
      I(1,'15:30','17:00','sight','金沢21世紀美術館',{place:'金沢21世紀美術館'}),
      I(1,'18:00','','stay','ホテルにチェックイン',{place:'金沢駅の近く', cost:9000, memo:'2泊分の 1 泊目'}),
      I(1,'19:00','','food','夕食：金沢おでん',{cost:4000}),
      I(2,'09:00','10:30','sight','ひがし茶屋街を歩く',{place:'ひがし茶屋街'}),
      I(2,'11:00','12:00','activity','金箔貼り体験',{cost:1500}),
      I(2,'12:30','','food','昼食',{cost:1500}),
      I(2,'14:00','15:30','sight','長町武家屋敷跡',{place:'長町武家屋敷跡'}),
      I(2,'16:00','','shop','香林坊でお土産を探す',{place:'香林坊'}),
      I(2,'18:30','','food','夕食',{cost:4000}),
      I(2,'21:00','','stay','ホテル（2 泊目）',{cost:9000}),
      I(3,'10:00','','stay','チェックアウト'),
      I(3,'10:30','12:00','sight','鈴木大拙館',{place:'鈴木大拙館'}),
      I(3,'13:00','','shop','金沢駅でお土産',{place:'金沢駅 あんと', cost:3000}),
      I(3,'15:00','17:40','move','北陸新幹線で東京へ',{mode:'shinkansen', from:'金沢', to:'東京', cost:14500})
    ],
    packing:[P('貴重品','財布',1), P('貴重品','健康保険証'), P('貴重品','新幹線のきっぷ'), P('電子機器','スマートフォン',1), P('電子機器','充電器'), P('電子機器','モバイルバッテリー'),
      P('衣類','着替え 2 日分'), P('衣類','厚手の上着'), P('衣類','歩きやすい靴'), P('洗面・衛生','歯ブラシ'), P('洗面・衛生','常備薬'), P('その他','折りたたみ傘',1)],
    expenses:[{id:uid(), name:'市内のバス', cat:'move', amount:1200, unit:'person'}, {id:uid(), name:'お土産代', cat:'shop', amount:5000, unit:'person'}],
    contacts:[{id:uid(), name:'宿泊先のホテル', phone:'', note:'チェックインは 15:00 から'}],
    notes:[{id:uid(), title:'集合', body:'1日目 7:30 東京駅の新幹線の改札前。\nきっぷは各自で受け取っておく。'}, {id:uid(), title:'雨の日の予定', body:'兼六園は短めにして、21世紀美術館と鈴木大拙館を長めにする。'}]
  });
}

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
      ['items','expenses','contacts','notes'].forEach(function(k){ c[k].forEach(function(x){ x.id = uid(); }); });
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
  if (el.dataset.act === 'pack-toggle') { var p = find(t.packing, el.dataset.id); p.done = el.checked; commit(); focusAfter = '#pack-' + p.id; render(); return; }
  if (el.dataset.act === 'bk-opt') { t.booklet[el.dataset.key] = el.checked; commit(); focusAfter = '[data-key="' + el.dataset.key + '"]'; render(); return; }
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
  if (k === 'title' || k === 'destination' || k === 'slogan') { t[k] = v.trim(); commit(); if (final) refreshHead(); return; }
  if (k === 'members') { t.members = splitMembers(v); commit(); if (final) refreshHead(); return; }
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
  var s = $('.trip-head__sub'); if (s) s.textContent = [t.destination, t.members.length ? t.members.length + NB + '人（' + t.members.join('、') + '）' : ''].filter(Boolean).join(' · ');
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
})();
