/* ---------- すばやく入力：1 行の文から予定を作る ----------
   例：「13:00-15:00 兼六園を散歩 @兼六園 500円」
       「8:00 金沢→東京 新幹線 14500円」
       「12時半 近江町市場で海鮮丼 3000円」 */

var QUICK_MODE_WORDS = [
  ['shinkansen', /新幹線|のぞみ|ひかり|こだま|はやぶさ|かがやき|はくたか|つばさ|こまち|みずほ|さくら号/],
  ['plane', /飛行機|空路|[A-Z]{2}\s?\d{2,4}便|JAL|ANA|ピーチ|ジェットスター|スカイマーク|フライト/i],
  ['ship', /フェリー|船|高速艇|ジェットフォイル/],
  ['bus', /バス/],
  ['car', /レンタカー|車で|ドライブ|マイカー|タクシー/],
  ['bike', /自転車|サイクリング|レンタサイクル/],
  ['walk', /徒歩|歩いて/],
  ['train', /電車|JR|私鉄|地下鉄|在来線|特急|快速|普通列車|ライン|鉄道|線で/]
];
var QUICK_CAT_WORDS = [
  ['stay', /ホテル|旅館|民宿|ペンション|ゲストハウス|宿|チェックイン|チェックアウト|泊/],
  ['food', /朝食|昼食|夕食|朝ごはん|昼ごはん|晩ごはん|夜ごはん|ご飯|ごはん|ランチ|ディナー|モーニング|食べ|カフェ|喫茶|寿司|すし|ラーメン|そば|うどん|丼|定食|居酒屋|レストラン|食堂|焼肉|おでん|スイーツ|ビュッフェ|バイキング/],
  ['shop', /買い物|買う|お土産|土産|ショッピング|アウトレット|物産/],
  ['activity', /体験|温泉|スキー|スノボ|ハイキング|登山|釣り|ライブ|観戦|コンサート|プール|海水浴|ダイビング|カヌー|ラフティング|遊園地|テーマパーク|工房/],
  ['move', /移動|出発|到着|空港へ|駅へ/]
];

function quickTime(h, m, half){
  h = parseInt(h, 10); m = half ? 30 : parseInt(m || '0', 10);
  if (isNaN(h) || h > 29 || m > 59) return '';
  if (h >= 24) h -= 24;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

function parseQuick(src){
  var s = String(src || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  var r = {title:'', cat:'', start:'', end:'', cost:0, costUnit:'person', place:'', mode:'', from:'', to:'', guessed:false};
  if (!s) return r;
  // 時刻：13:00 / 13時 / 13時30分 / 13時半、範囲は - ~ 〜 から
  var T = '(\\d{1,2})(?:[:：](\\d{2})|時(?:(\\d{1,2})分|(半))?)';
  var re = new RegExp('(?:^|\\s)' + T + '(?:\\s*[-~〜～ー]\\s*' + T + ')?(?:\\s*[-~〜～])?(?:\\s*(?:から|発))?(?=\\s|$|[^\\d])');
  var m = s.match(re);
  if (m) {
    r.start = quickTime(m[1], m[2] || m[3], !!m[4]);
    if (m[5]) r.end = quickTime(m[5], m[6] || m[7], !!m[8]);
    if (r.end && r.start && r.end < r.start) r.end = '';
    s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).trim();
  }
  // 費用：3000円 / 3,000円 / ¥3000、「全員で」「合計」なら全員の額
  var mc = s.match(/(?:¥\s?([\d,]+)|([\d,]+)\s?円)(?:\s*[\/／]?\s*(1人|一人|ひとり|人|全員|合計|みんなで))?/);
  if (mc) {
    r.cost = parseInt((mc[1] || mc[2]).replace(/,/g, ''), 10) || 0;
    if (/全員|合計|みんな/.test(mc[3] || '') || /全員で|合計/.test(s)) r.costUnit = 'total';
    s = (s.slice(0, mc.index) + ' ' + s.slice(mc.index + mc[0].length)).replace(/\s*(全員で|合計)\s*/, ' ').trim();
  }
  // 場所：@ のあと
  var mp = s.match(/[@＠]\s?(\S+(?:\s(?![@＠])\S+)*)$/) || s.match(/[@＠]\s?(\S+)/);
  if (mp) { r.place = mp[1].trim(); s = (s.slice(0, mp.index) + ' ' + s.slice(mp.index + mp[0].length)).trim(); }
  // 移動：A→B、A から B へ
  QUICK_MODE_WORDS.some(function(w){ if (w[1].test(s)) { r.mode = w[0]; return true; } return false; });
  var ma = s.match(/(\S+?)\s?(?:→|->|⇒|〜>)\s?(\S+)/);
  if (ma) { r.from = ma[1].replace(/^.*[でを]/, ''); r.to = ma[2].replace(/(へ|まで)$/, ''); r.cat = 'move'; }
  else {
    var mt = s.match(/(?:で|から)\s?([^\sでから]+?)(?:へ|まで)(?:\s|$)/) || s.match(/^([^\s]+?)(?:へ|まで)(?:\s|$)/);
    if (r.mode && mt) { r.to = mt[1]; r.cat = 'move'; }
    var mf = s.match(/([^\s]+?)から\s?([^\s]+?)(?:へ|まで)/);
    if (mf && (r.mode || /駅|空港|港/.test(mf[1] + mf[2]))) { r.from = mf[1].replace(/^.*[でを]/, ''); r.to = mf[2]; r.cat = 'move'; }
  }
  if (!r.cat && r.mode) r.cat = 'move';
  if (!r.cat) QUICK_CAT_WORDS.some(function(w){ if (w[1].test(s)) { r.cat = w[0]; return true; } return false; });
  if (!r.cat) { r.cat = 'sight'; r.guessed = true; }
  r.title = s.replace(/\s+/g, ' ').trim();
  // 「東京→金沢 新幹線」のように経路と手段だけなら「新幹線で金沢へ」と読みやすく直す
  if (r.cat === 'move' && ma && r.to) {
    var rest = r.title.replace(ma[0], '');
    QUICK_MODE_WORDS.forEach(function(w){ rest = rest.replace(w[1], ''); });
    if (!rest.replace(/[\sでへ]/g, '')) r.title = (r.mode ? modeLabel(r.mode) + 'で' : '') + r.to + 'へ';
  }
  if (!r.title && r.cat === 'move' && r.to) r.title = r.to + 'へ';
  return r;
}

/* 読み取った結果を、追加の前に見せる */
function quickPreview(r){
  if (!r.title) return '<span class="quick__hint">例：<span class="num">13:00-15:00</span> 兼六園を散歩 @兼六園 <span class="num">500</span>円　／　<span class="num">8:00</span> 東京→金沢 新幹線</span>';
  var bits = [catMark(r.cat) + '<b>' + cat(r.cat).label + '</b>' + (r.guessed ? '<span class="quick__weak">（種類は追加のあとで直せます）</span>' : '')];
  if (r.start) bits.push(icon('clock') + '<span class="num">' + tm(r.start) + (r.end ? '〜' + tm(r.end) : '') + '</span>');
  else bits.push(icon('clock') + '時刻なし');
  if (r.cat === 'move' && (r.from || r.to)) bits.push(esc((r.from || '？') + ' → ' + (r.to || '？')) + (r.mode ? '・' + modeLabel(r.mode) : ''));
  if (r.place) bits.push(icon('map') + esc(r.place));
  if (r.cost) bits.push('<span class="num">' + yen(r.cost) + '</span>' + (r.costUnit === 'total' ? '（全員で）' : '/人'));
  return '<span class="quick__title">「' + esc(r.title) + '」</span>' + bits.map(function(b){ return '<span class="quick__bit">' + b + '</span>'; }).join('');
}

function quickForm(d){
  return '<form class="quick" data-form="quick" data-day="' + d + '" novalidate>' +
    '<label class="sr" for="quick-' + d + '">' + d + '日目に 1 行で予定を追加</label>' +
    '<div class="quick__row"><span class="quick__icon" aria-hidden="true">' + icon('add') + '</span>' +
    '<input class="km1-input quick__input" id="quick-' + d + '" name="q" autocomplete="off" enterkeyhint="done" placeholder="例：13:00 兼六園 500円" aria-describedby="quick-pv-' + d + '">' +
    '<button type="submit" class="km1-btn">追加</button></div>' +
    '<p class="quick__pv" id="quick-pv-' + d + '">' + (d === 1 ? quickPreview(parseQuick('')) : '') + '</p></form>';
}

/* その日のその時刻より前にいた場所（移動の出発地に使う） */
function placeBefore(t, d, start, exceptId){
  var place = '', st = start || '99:99';
  sortItems(t.items.filter(function(x){ return x.day === d && x.id !== exceptId && x.start && x.start <= st; })).forEach(function(x){ if (x.cat === 'move' && x.to) place = x.to; else if (x.place) place = x.place; });
  if (!place && d === 1) place = t.meet.place;
  if (!place) { var s0 = stayForNight(t, d - 1); if (s0) place = s0.name; }
  return place;
}

function quickAdd(t, d, text){
  var r = parseQuick(text);
  if (!r.title) return null;
  var it = {id:uid(), title:r.title, cat:r.cat, day:d, start:r.start, end:r.end, mode:'', from:'', to:'', service:'', seat:'',
    place:r.place, cost:r.cost, costUnit:r.costUnit, url:'', memo:'', verified:false, verifiedAt:'', source:''};
  if (r.cat === 'move') { it.mode = r.mode; it.to = r.to; it.from = r.from || placeBefore(t, d, r.start); }
  t.items.push(it);
  return it;
}
