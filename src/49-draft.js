/* ---------- おまかせで下書き ----------
   予定の少ない日に、気になる所（行きたい人の多い順）と、まわりの観光地の候補（よく知られた順）を、近い所どうしでまとめて割り付けた叩き台を作る。
   1. 日ごとの「核」を、よく知られた所から、ほかの日の核となるべく離れるように選ぶ
   2. 残りを、いちばん近い核の日へ（1 日 3〜4 か所まで）
   3. 日の中は、宿（なければ核）から近い順にたどり、移動の目安をはさんで時刻を付ける。12 時と 18 時半ごろに食事の枠を入れる
   作るのは下書き。見せてから、選んだ日だけ日程に入れる（元に戻すつき）。営業日・料金は確かめていないので「未確認」と出る。 */
var DRAFT_MIN = {sight:75, museum:90, history:75, shrine:45, park:75, view:45, spa:120, nature:90, town:90};
function draftPool(t){
  var used = {}; t.items.forEach(function(x){ used[x.title] = 1; });
  var pool = [];
  t.wishes.filter(function(w){ return !w.day && w.lat != null && !used[w.name]; }).sort(function(a, b){ return likeCount(b) - likeCount(a); })
    .forEach(function(w){ pool.push({name:w.name, lat:w.lat, lng:w.lng, mins:wishCat(w) === 'food' ? 60 : 90, cat:wishCat(w), wish:w, src:w.source || '', photo:w.photo || null, refs:w.refs || null, url:w.url || '', note:w.note || '', liked:likeCount(w)}); });
  var have = {}; pool.forEach(function(p){ have[p.name] = 1; }); t.wishes.forEach(function(w){ have[w.name] = 1; });
  if (cand.spots.status === 'ok') cand.spots.list.forEach(function(s){
    if (have[s.name] || used[s.name] || s.type === 'event' || s.lat == null) return;
    pool.push({name:s.name, lat:s.lat, lng:s.lng, mins:DRAFT_MIN[s.type] || 75, cat:'sight', spot:s, src:s.wiki === false ? 'osm' : 'wikipedia', photo:s.img && s.credit ? {src:s.img, credit:s.credit} : null, refs:{wiki:s.wiki === false ? '' : s.url, osm:s.osmUrl || '', official:s.web || ''}, url:s.web || s.url || '', note:s.desc || '', liked:0});
  });
  return pool;
}
function draftDays(t){
  var out = [];
  for (var d = 1; d <= t.days; d++) if (t.items.filter(function(x){ return x.day === d && x.cat !== 'move' && x.cat !== 'stay'; }).length < 2) out.push(d);
  return out;
}
/* 日の使える時間：移動の予定があれば、着いたあと〜出る前に絞る */
function draftWindow(t, d){
  var from = 570, to = 1140;
  t.items.filter(function(x){ return x.day === d && x.start; }).forEach(function(x){
    var a = minutesOf(x.start), b = x.end ? minutesOf(x.end) : a + 60;
    if (x.cat === 'move') { if (a < 720) from = Math.max(from, b + 30); else to = Math.min(to, a - 45); }
  });
  return {from:Math.ceil(from / 15) * 15, to:to};
}
function makeDraft(t){
  var days = draftDays(t), pool = draftPool(t); if (!days.length || !pool.length) return null;
  var near = function(a, b){ return distKm(a.lat, a.lng, b.lat, b.lng); };
  var cap = {}; days.forEach(function(d){ var w = draftWindow(t, d); cap[d] = Math.max(0, Math.min(4, Math.floor((w.to - w.from - 150) / 120))); });
  days = days.filter(function(d){ return cap[d] > 0; }); if (!days.length) return null;
  /* 1. 核：♡ の付いた所とよく知られた所から、ほかの核と離れている所 */
  var seeds = {}, left = pool.slice();
  days.forEach(function(d, i){
    var best = null, bs = -1;
    left.slice(0, 12).forEach(function(p, k){
      var far = Object.keys(seeds).length ? Math.min.apply(null, Object.keys(seeds).map(function(x){ return near(p, seeds[x]); })) : 1;
      var sc = (p.liked ? 3 : 0) + (12 - k) / 12 + Math.min(far, 3);
      if (sc > bs) { bs = sc; best = p; }
    });
    if (best) { seeds[d] = best; left.splice(left.indexOf(best), 1); }
  });
  var plan = {}; days.forEach(function(d){ plan[d] = seeds[d] ? [seeds[d]] : []; });
  /* 2. 残りをいちばん近い日へ（核から 4 km まで） */
  left.forEach(function(p){
    var bd = null, bk = 1e9;
    days.forEach(function(d){ if (!seeds[d] || plan[d].length >= cap[d]) return; var k = near(p, seeds[d]); if (k < bk) { bk = k; bd = d; } });
    if (bd != null && (bk < 4 || p.liked)) plan[bd].push(p);
  });
  /* 3. 日の中の順番と時刻 */
  var stay = t.stays.filter(function(s){ return s.lat != null; })[0];
  var out = [];
  days.forEach(function(d){
    var ps = plan[d]; if (!ps.length) return;
    var cur = stay ? {lat:+stay.lat, lng:+stay.lng} : ps[0], order = [], rest = ps.slice();
    while (rest.length) { rest.sort(function(a, b){ return near(cur, a) - near(cur, b); }); cur = rest.shift(); order.push(cur); }
    var w = draftWindow(t, d), m = w.from, prev = null, rows = [], lunch = false, dinner = t.items.some(function(x){ return x.day === d && x.cat === 'food' && minutesOf(x.start) >= 1050; });
    var hasLunch = t.items.some(function(x){ return x.day === d && x.cat === 'food' && minutesOf(x.start) >= 660 && minutesOf(x.start) < 840; });
    order.forEach(function(p){
      if (prev) m += Math.ceil(hop(prev, p).min / 15) * 15;
      if (!lunch && !hasLunch && m >= 690) { rows.push({lunch:true, start:Math.max(m, 690), mins:60}); m = Math.max(m, 690) + 60; lunch = true; }
      if (m + p.mins > w.to) return;
      rows.push({p:p, start:m, mins:p.mins}); m += p.mins; prev = p;
    });
    if (!lunch && !hasLunch && w.from <= 720 && w.to >= 780) rows.push({lunch:true, start:Math.max(m, 720), mins:60});
    if (!dinner && w.to >= 1140 && t.days > 1 && d < t.days) rows.push({dinner:true, start:1110, mins:90});
    rows.sort(function(a, b){ return a.start - b.start; });
    if (rows.some(function(r){ return r.p; })) out.push({day:d, rows:rows, on:true});
  });
  return out.length ? out : null;
}
function draftDialog(t){
  var dest = (t.destination || '').trim();
  if (!dest) { toast('「基本情報」で行き先を入れると、おまかせで下書きを作れます。', {kind:'warning'}); return; }
  if (!draftDays(t).length) { toast('どの日にも予定が入っています。下書きは予定の少ない日に作ります。'); return; }
  var open = function(){
    var dr = makeDraft(t);
    if (!dr) { toast('下書きにできる場所が見つかりませんでした。「行きたい所」の候補の範囲を広げるか、気になる所を足します。', {kind:'warning'}); return; }
    var raw = function(m){ return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, hhmm = function(m){ return tm(raw(m)); };
    var body = '<p class="sec-note" style="margin-top:0">予定の少ない日に、気になる所（♡ の多い順）とまわりの観光地（よく知られた順）を、近い所どうしでまとめました。時刻は直線距離からの目安です。入れたい日を選んで「日程に入れる」を押します。あとから自由に直せます。</p>' +
      dr.map(function(g, gi){
        var st = dayStyle(g.day), dt = dayDate(t, g.day);
        return '<fieldset class="draft-day" style="--day-c:' + st.v + '"><legend><label class="km1-check"><input type="checkbox" class="km1-check__box" name="dd" value="' + g.day + '" checked><span><b>' + g.day + NB + '日目</b>' + (dt ? ' ' + md(dt) : '') + '</span></label></legend><ol class="draft-rows">' +
          g.rows.map(function(r){ return '<li><span class="num">' + hhmm(r.start) + '</span>' + catMark(r.p ? r.p.cat : 'food') + '<span>' + (r.p ? esc(r.p.name) + (r.p.liked ? ' <span class="draft-like">' + icon('heart') + r.p.liked + '</span>' : '') : r.lunch ? '昼食（近くで探す）' : '夕食（近くで探す）') + '</span></li>'; }).join('') + '</ol></fieldset>';
      }).join('');
    openDialog({title:'おまかせの下書き', body:body, submitLabel:'日程に入れる', cancelLabel:'入れずに閉じる',
      onSubmit:function(d){
        var days = $$('input[name=dd]:checked', d).map(function(x){ return +x.value; }), n = 0;
        dr.forEach(function(g){
          if (days.indexOf(g.day) < 0) return;
          g.rows.forEach(function(r){
            var it = {id:uid(), day:g.day, start:raw(r.start), end:raw(r.start + r.mins), cost:'', costUnit:'person', memo:'', url:''};
            if (r.p) {
              Object.assign(it, {title:r.p.name, place:r.p.name, cat:r.p.cat, source:r.p.src, url:r.p.url, memo:r.p.note, lat:r.p.lat, lng:r.p.lng});
              if (r.p.photo) it.photo = r.p.photo; if (r.p.refs) it.refs = r.p.refs; if (r.p.liked) it.likes = r.p.liked;
              it.geoQ = geoQuery(t, it);
              if (r.p.wish) r.p.wish.day = g.day;
            } else Object.assign(it, {title:r.lunch ? '昼食' : '夕食', cat:'food', place:''});
            t.items.push(it); n++;
          });
        });
        if (!n) return;
        histBreak(); commit(); dlgState.focusSel = '#prog-title';
        setTimeout(function(){ ui.schedView = 'day'; go('#trip-' + t.id + '-schedule'); render();
          toast(days.length + NB + '日分の下書き（' + n + NB + '件）を日程に入れました。営業日・料金は「未確認」です。', {kind:'success', action:'元に戻す', onAction:function(){ histGo(-1); }}); }, 0);
      }});
  };
  if (cand.spots.status === 'ok' && cand.spots.key.indexOf(dest + '|') === 0) { open(); return; }
  loadSpots(t);
  toast('まわりの観光地を集めています。数秒で下書きを出します。');
  var tries = 0, wait = setInterval(function(){
    tries++;
    if (cand.spots.status === 'ok') { clearInterval(wait); open(); }
    else if (cand.spots.status === 'error' || tries > 40) { clearInterval(wait); open(); }
  }, 400);
}
