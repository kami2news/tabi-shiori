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
/* ハートと星は絵文字ではなく KM1 のアイコンで出す（読み上げには言葉を付ける） */
function heartIc(label){ return icon('heart', label ? {size:16, label:label} : {size:16}); }
function starIc(label){ return icon('star', label ? {size:16, label:label, filled:true} : {size:16, filled:true}); }
function yen(n){
  n = Math.round(Number(n) || 0);
  return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('ja-JP') + NB + '円';
}
function toHalf(s){ return String(s || '').replace(/[０-９]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }); }
function parseAmount(s){
  s = toHalf(s).replace(/[,，\s円]/g, '');
  if (s === '') return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;   // 海外の通貨は小数 2 けたまで（12.50 ドルなど）
  return parseFloat(s);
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
function nightsLabel(days){ return days <= 1 ? '日帰り' : (days - 1) + NB + '泊' + NB + days + NB + '日'; }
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
  if (e >= 0) return {kind:'now', text:'旅行中（' + (1 - d) + NB + '日目）', n:0};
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
  {id:'schedule', label:'日程'}, {id:'wish', label:'行きたい所'}, {id:'recommend', label:'おすすめ'}, {id:'packing', label:'持ち物'},
  {id:'budget', label:'予算'}, {id:'stay', label:'予約・宿'}, {id:'notes', label:'きまり・メモ'}, {id:'record', label:'アルバム'}, {id:'info', label:'基本情報'}
];
var RULE_PRESET = ['集合時刻の 5 分前に集まる', '遅れるときは、わかった時点ですぐに連絡する', '貴重品は自分で持ち歩く', '乗り物や宿では、ほかの人の迷惑にならないようにする', '立て替えたお金は、その日のうちに記録する'];
var TROUBLE_PRESET = ['遅れそうなとき', 'はぐれたとき', '体調が悪くなったとき', '忘れ物・落とし物をしたとき'];
var BOOKLET_PARTS = [
  {k:'cover', label:'表紙'}, {k:'overview', label:'もくじ・旅の概要'}, {k:'schedule', label:'日程'}, {k:'map', label:'旅の地図'}, {k:'photos', label:'写真（表紙・予定・行きたい所）'}, {k:'stays', label:'宿'},
  {k:'packing', label:'持ち物・お土産'}, {k:'budget', label:'予算'}, {k:'rules', label:'きまり・困ったとき・連絡先'},
  {k:'wishes', label:'行きたい所'}, {k:'notes', label:'メモ'}, {k:'diary', label:'旅の記録（日ごと）'},
  {k:'yosegaki', label:'寄せ書き'}, {k:'grid', label:'方眼（地図を書き込む）'}, {k:'back', label:'裏表紙'}
];
function memberNames(t){ return t.members.map(function(m){ return m.name; }).filter(Boolean); }
function memberCount(t){ return Math.max(1, t.members.length); }

/* ---------- データと保存 ---------- */
var STYLE_TEXT = (document.getElementById('app-style') || {}).textContent || '';
var CODE_TEXT = (document.getElementById('app-code') || {}).textContent || '';
var DATA_EL = document.getElementById('trip-data');
/* データの版：形を変えるたびに SCHEMA を上げ、MIGRATIONS[古い版] に読み替えを足す。
   読み込むときは、保存・下書き・書き出し・共有リンクのどれでも migrateDoc を通す。
   この画面より新しい版のデータは、壊さないよう読み込まない。 */
var SCHEMA = 2;
var MIGRATIONS = {
  // 1 → 2：持ち物に「みんなで 1 つ」（share）と人ごとの準備（doneBy）
  1: function(d){ d.trips.forEach(function(t){ (t.packing || []).forEach(function(p){ if (p.share == null) p.share = !!p.owner; if (!p.doneBy) p.doneBy = {}; }); }); }
};
function migrateDoc(d){
  if (!d || !Array.isArray(d.trips)) return d;
  var v = parseInt(d.version, 10) || 1;
  if (v > SCHEMA) { d.tooNew = true; return d; }
  for (; v < SCHEMA; v++) MIGRATIONS[v](d);
  d.version = SCHEMA;
  return d;
}
function blankData(){ return {app:'tabi-shiori', version:SCHEMA, rev:0, savedAt:null, trips:[]}; }
var embedded;
try { embedded = JSON.parse(DATA_EL ? DATA_EL.textContent : ''); } catch(e){ embedded = null; }
if (!embedded || !Array.isArray(embedded.trips)) embedded = blankData();
migrateDoc(embedded);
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
    migrateDoc(d.data);
    if (d.data.tooNew) return;
    if (d.baseRev === embedded.rev) { data = d.data; dirty = !!d.dirty; }
    else if (d.dirty) staleDraft = d;
    else lsDel();
  }
})();
data.trips.forEach(normalizeTrip);

var store = {api:null, downloads:null, sample:null, sampleDenied:false, checked:false, readOnly:false, saving:false};

function okId(id){ return typeof id === 'string' && /^[a-z0-9]{4,32}$/i.test(id); }
function normalizeTrip(t){
  if (!okId(t.id)) t.id = uid();
  t.members = (t.members || []).map(function(m){ return typeof m === 'string' ? {id:uid(), name:m, role:'', note:''} : m; });
  ['items','packing','expenses','contacts','notes','stays','wishes','souvenirs','rules','troubles','payments'].forEach(function(k){
    t[k] = t[k] || []; t[k].forEach(function(x){ if (!okId(x.id)) x.id = uid(); });
  });
  t.members.forEach(function(x){ if (!okId(x.id)) x.id = uid(); });
  t.packing.forEach(function(p){ if (p.share == null) p.share = !!p.owner; if (!p.doneBy || typeof p.doneBy !== 'object') p.doneBy = {}; });
  t.days = Math.max(1, Math.min(60, t.days | 0 || 1));
  if (t.theme == null) t.theme = t.slogan || '';
  delete t.slogan;
  t.meet = Object.assign({time:'', place:''}, t.meet || {});
  t.disband = Object.assign({time:'', place:''}, t.disband || {});
  t.dayTitles = t.dayTitles || {};
  t.record = Object.assign({days:{}, review:'', next:''}, t.record || {});
  Object.keys(t.record.days).forEach(function(k){ var r = t.record.days[k]; t.record.days[k] = {weather:r.weather || '', text:r.text || '', photos:(r.photos || []).filter(function(p){ return p && /^ph[\w-]+$/.test(p.id); })}; });
  var bk = Object.assign({paper:'A5', phones:true, bookno:true}, t.booklet || {});
  BOOKLET_PARTS.forEach(function(p){ if (bk[p.k] == null) bk[p.k] = p.k !== 'grid'; });
  if (['A5','A4','book'].indexOf(bk.paper) < 0) bk.paper = 'A5';
  t.booklet = bk;
  return t;
}
/* 元に戻す・やり直す：変更のたびに、変更前の全体を履歴に積む。
   続けて打つ文字（1 秒以内の変更）は 1 回分にまとめる。最大 60 回。 */
var hist = {undo:[], redo:[], last:null, at:0};
function histReset(){ hist = {undo:[], redo:[], last:JSON.stringify(data), at:0}; }
function histPush(){
  var now = JSON.stringify(data);
  if (hist.last === null) hist.last = now;
  if (now === hist.last) return;
  var t = Date.now();
  if (!(hist.undo.length && t - hist.at < 1000 && hist.merge)) { hist.undo.push(hist.last); if (hist.undo.length > 60) hist.undo.shift(); }
  hist.redo = []; hist.last = now; hist.at = t; hist.merge = true;
}
function histBreak(){ hist.merge = false; }
function histGo(dir){
  var from = dir < 0 ? hist.undo : hist.redo, to = dir < 0 ? hist.redo : hist.undo;
  if (!from.length || store.readOnly) return false;
  to.push(JSON.stringify(data));
  data = JSON.parse(from.pop()); data.trips.forEach(normalizeTrip);
  hist.last = JSON.stringify(data); hist.merge = false;
  dirty = true; lsOk = lsSet({baseRev:embedded.rev, savedAt:Date.now(), dirty:true, data:data});
  if (ui.tripId && !trip()) go('#');
  render();
  return true;
}
function commit(){
  histPush();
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
    store.saving = false; embedded = next; data = clone(next); dirty = false; ssDel(SS_KEY); hist.last = JSON.stringify(data);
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
  $$('dialog[open]').forEach(function(d){ try { d.close(); } catch(e){} });
  var h = decodeURIComponent((location.hash || '').replace(/^#/, ''));
  if (h.indexOf('share=') === 0) { openShared(h.slice(6)); return; }
  if (h.indexOf('vote=') === 0) { openVote(h.slice(5)); return; }
  if (h.indexOf('ans=') === 0) { openAnswer(h.slice(4)); return; }
  var p = h.split('-');
  if ((p[0] === 'trip' || p[0] === 'shiori') && p[1]) {
    ui.tripId = p[1];
    if (!trip()) { ui.view = 'list'; ui.tripId = null; }
    else if (p[0] === 'shiori') ui.view = 'booklet';
    else {
      var prevTrip = ui.lastTrip; ui.view = 'trip'; ui.tab = TABS.some(function(t){ return t.id === p[2]; }) ? p[2] : 'schedule';
      if (prevTrip !== ui.tripId && ui.tab === 'schedule' && todayDay(trip())) { ui.scrollToday = true; ui.schedView = 'day'; }
      ui.lastTrip = ui.tripId;
    }
  } else if (p[0] === 'photobook' && p[1] && find(data.trips, p[1])) { ui.view = 'photobook'; ui.tripId = p[1];
  } else if (p[0] === 'visited') { ui.view = 'visited'; ui.tripId = null;
  } else if ((p[0] === 'today' || p[0] === 'sos') && p[1] && find(data.trips, p[1])) {
    ui.view = p[0]; ui.tripId = p[1]; ui.todayDay = parseInt(p[2], 10) || 0;
  } else if (p[0] === 'search') { ui.view = 'search'; ui.tripId = null; }
  else if (p[0] === 'about') { ui.view = 'about'; ui.tripId = null; }
  else if (p[0] === 'find') { ui.view = 'find'; ui.tripId = null; ui.findTrip = p[1] || null; if (ui.findTrip && find(data.trips, ui.findTrip)) findFromTrip(find(data.trips, ui.findTrip)); else ui.findTrip = null; }
  else { ui.view = 'list'; ui.tripId = null; }
  render();
}
function go(h){ if (location.hash === h) route(); else location.hash = h; }
