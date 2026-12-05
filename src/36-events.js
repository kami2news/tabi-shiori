/* ---------- 祭り・行事と旅の日程の照らし合わせ ----------
   Wikipedia の「〇〇県の祭り」の分類から記事を集め、記事の冒頭の書き方（毎年 5 月 15 日、8 月第 1 土曜日、6 月上旬など）から
   例年の時期を読み取って、旅の日程と重なるかを見る。読み取りは目安なので、今年の日程は必ず公式で確かめてもらう。
   公式サイトは Wikidata（P856）からたどる。 */
var ev = {key:'', status:'idle', list:[], error:'', all:false};
var EV_WD = '日月火水木金土';
function zen2han(s){ return String(s || '').replace(/[０-９]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/～/g, '〜'); }
function nthWeekday(y, m, n, wd){ var d = new Date(y, m - 1, 1), off = (wd - d.getDay() + 7) % 7; var r = new Date(y, m - 1, 1 + off + (n - 1) * 7); return r.getMonth() === m - 1 ? r : null; }
function lastDay(y, m){ return new Date(y, m, 0).getDate(); }
/* 記事の文から、例年の時期を読み取る。返すのは [{from, to, label, rough}]（year 年の日付） */
function festDates(text, year){
  var out = [], s = zen2han(text).replace(/\s+/g, '');
  var sents = s.split(/。/).filter(function(x){ return /毎年|例年|開催|行われ|行なわ|催され|執り行|開か|実施/.test(x) && !/かつて|以前は|当初は|までは|かつては/.test(x); });
  sents.forEach(function(x){
    var used = x;
    var push = function(m, from, to, rough){ if (from && to && to >= from) out.push({from:from, to:to, label:m.replace(/[（(].*$/, ''), rough:!!rough}); used = used.replace(m, '■'.repeat(m.length)); };
    /* 5月の第2金曜日から日曜日／7月第1金曜日および土曜日 */
    x.replace(/(\d{1,2})月の?第(\d)([日月火水木金土])曜日?(?:(?:から|〜|-|・|および|と|及び)(?:第(\d))?([日月火水木金土])曜日?)?/g, function(m, mo, n, w1, n2, w2){
      var a = nthWeekday(year, +mo, +n, EV_WD.indexOf(w1)); if (!a) return m;
      var b = a;
      if (w2) { b = n2 ? nthWeekday(year, +mo, +n2, EV_WD.indexOf(w2)) : addDays(a, (EV_WD.indexOf(w2) - a.getDay() + 7) % 7 || 7); }
      push(m, a, b || a); return m;
    });
    /* 7月最終土曜日 */
    used.replace(/(\d{1,2})月の?最終([日月火水木金土])曜日?/g, function(m, mo, w){
      var last = new Date(year, +mo - 1, lastDay(year, +mo)), a = addDays(last, -((last.getDay() - EV_WD.indexOf(w) + 7) % 7));
      push(m, a, a); return m;
    });
    /* 5月15日〜17日／8月1日から3日／7月31日・8月1日（年の付いた日付と旧暦は除く） */
    used.replace(/(?<!\d年)(?<![\d暦■])(\d{1,2})月(\d{1,2})日(?:(?:から|〜|-|・|と|及び|および)(?:(\d{1,2})月)?(\d{1,2})日)?/g, function(m, mo, d1, mo2, d2){
      if (+mo > 12 || +d1 > 31) return m;
      var a = new Date(year, +mo - 1, +d1), b = d2 ? new Date(year + (mo2 && +mo2 < +mo ? 1 : 0), (mo2 ? +mo2 : +mo) - 1, +d2) : a;
      push(m, a, b); return m;
    });
    /* 6月上旬・中旬・下旬 */
    used.replace(/(?<!\d年)(?<![\d暦■])(\d{1,2})月(上旬|初旬|中旬|下旬)/g, function(m, mo, p){
      var r = p === '中旬' ? [11, 20] : p === '下旬' ? [21, lastDay(year, +mo)] : [1, 10];
      push(m, new Date(year, +mo - 1, r[0]), new Date(year, +mo - 1, r[1]), true); return m;
    });
    /* 毎年8月に／12月と翌年2月に（月だけ） */
    if (/毎年|例年/.test(x)) used.replace(/(?<!\d年)(?<![\d暦■])(\d{1,2})月(?![\d■第の上初中下])/g, function(m, mo){
      if (+mo > 12) return m;
      push(m, new Date(year, +mo - 1, 1), new Date(year, +mo - 1, lastDay(year, +mo)), true); return m;
    });
    if (/ゴールデンウィーク/.test(used)) push('ゴールデンウィーク', new Date(year, 3, 29), new Date(year, 4, 5), true);
    if (/お盆|盂蘭盆/.test(used) && !out.length) push('お盆', new Date(year, 7, 13), new Date(year, 7, 16), true);
  });
  return out;
}
/* 祭りを探す都道府県：選んだもの → 行き先の文字（「石川県金沢市」「沖縄」「京都・奈良」など）→ 大きな駅・都市の名前 → 地図データの住所 */
function evPref(t, g){
  // 選んだ都道府県は、選んだときの行き先のままのときだけ使う（行き先を変えたら選び直し）
  if (t.evPref && PREF_POS[t.evPref] && (t.evPrefFor === undefined || t.evPrefFor === String(t.destination || '').trim())) return t.evPref;
  var d = String(t.destination || '').trim(), p = prefOf(d);
  return (p && PREF_POS[p] ? p : '') || prefInText(d) || prefFromPlace(d) || (g && g.label ? prefInText(g.label) : '');
}
/* 文の中でいちばん前に出てくる都道府県（「県」などが付いていなくても見つける） */
function prefInText(s){
  s = String(s || ''); var best = '', at = 1e9;
  Object.keys(PREF_POS).forEach(function(p){ [p, p.replace(/[都府県]$/, '')].forEach(function(w){ var i = s.indexOf(w); if (i >= 0 && i < at) { at = i; best = p; } }); });
  return best;
}
function evKey(t){ return (t.destination || '').trim() + '|' + t.start + '|' + t.days + '|' + evPref(t); }
function evPrefSelect(t, cur){
  return '<label class="ev-pref" for="ev-pref"><span>探す都道府県</span><select class="km1-select" id="ev-pref" data-ev-pref>' + (cur ? '' : '<option value="">選ぶ</option>') +
    Object.keys(PREF_POS).map(function(p){ return '<option value="' + p + '"' + (p === cur ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></label>';
}
function evCity(t){ return cityOf(t.destination).replace(/(市|区|町|村)$/, ''); }
function evTrip(t){ var s = pd(t.start); return s ? {from:s, to:addDays(s, t.days - 1)} : null; }
/* 旅の日程との関係：on 重なる・near 前後 14 日・off */
function evRel(t, e){
  var tr = evTrip(t); if (!tr || !e.when.length) return '';
  var best = 'off';
  e.when.forEach(function(w){
    if (w.from <= tr.to && w.to >= tr.from) best = 'on';
    else if (best !== 'on' && w.from <= addDays(tr.to, 14) && w.to >= addDays(tr.from, -14)) best = 'near';
  });
  return best;
}
function loadEvents(t, force){
  var dest = (t.destination || '').trim(); if (!dest) return;
  var key = evKey(t);
  if (!force && ev.key === key && ev.status !== 'idle') return;
  // 海外の旅は、日本の祭り・行事（Wikipedia の都道府県の分類）を集めない
  if (typeof isAbroad === 'function' && isAbroad(t)) { ev = {key:key, status:'abroad', list:[], error:'', all:ev.all}; refreshEvents(); return; }
  ev = {key:key, status:'busy', step:'都道府県を調べています', list:[], error:'', all:ev.all};
  refreshEvents();
  var go = function(g){
    var pref = evPref(t, g);
    if (!pref) { ev.status = 'nopref'; refreshEvents(); return; }
    ev.step = pref + 'の祭り・行事を集めています'; refreshEvents();
    var city = evCity(t), year = (evTrip(t) || {from:today()}).from.getFullYear();
    var search = function(q){
      return fetch('https://ja.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&list=search&srlimit=50&srprop=&srsearch=' + encodeURIComponent(q), {headers:{'Api-User-Agent':WIKI_UA}})
        .then(function(r){ if (!r.ok) throw new Error('http'); return r.json(); }).then(function(j){ return ((j.query && j.query.search) || []).map(function(x){ return x.title; }); });
    };
    Promise.all([search('incategory:' + pref + 'の祭り ' + city), search('incategory:' + pref + 'の祭り')]).then(function(rs){
      if (ev.key !== key) return;
      var seen = {}, titles = [];
      rs[0].concat(rs[1]).forEach(function(x){ if (!seen[x]) { seen[x] = 1; titles.push(x); } });
      titles = titles.slice(0, 60);
      var chunks = []; for (var i = 0; i < titles.length; i += 20) chunks.push(titles.slice(i, i + 20));
      ev.step = '記事から例年の時期を読み取っています'; refreshEvents();
      return Promise.all(chunks.map(function(ch){
        return fetch('https://ja.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=extracts|description|pageprops|coordinates&exintro=1&explaintext=1&exlimit=20&ppprop=wikibase_item&titles=' + ch.map(encodeURIComponent).join('|'), {headers:{'Api-User-Agent':WIKI_UA}})
          .then(function(r){ return r.json(); });
      })).then(function(js){
        if (ev.key !== key) return;
        var list = [];
        js.forEach(function(j){ ((j.query && j.query.pages) || []).forEach(function(p){
          var ex = p.extract || '', c = (p.coordinates || [])[0];
          var when = festDates(ex, year);
          list.push({name:p.title.replace(/ \(.*\)$/, ''), when:when, local:!!city && (ex.indexOf(city) >= 0 || p.title.indexOf(city) >= 0),
            km:c && g ? distKm(g.lat, g.lng, c.lat, c.lon) : null, lat:c ? c.lat : null, lng:c ? c.lon : null,
            url:'https://ja.wikipedia.org/wiki/' + encodeURIComponent(p.title.replace(/ /g, '_')), qid:(p.pageprops && p.pageprops.wikibase_item) || '', web:'', order:titles.indexOf(p.title)});
        }); });
        list.forEach(function(e){ e.rel = evRel(t, e); });
        var rank = {on:0, near:1, off:2, '':2};
        list.sort(function(a, b){ return rank[a.rel] - rank[b.rel] || (b.local - a.local) || ((a.km == null ? 999 : a.km) - (b.km == null ? 999 : b.km)) || a.order - b.order; });
        ev.status = 'ok'; ev.list = list; refreshEvents();
        evOfficial(list.filter(function(e){ return e.qid && (e.rel === 'on' || e.rel === 'near' || e.local); }).slice(0, 40), key);
      });
    }).catch(function(){ if (ev.key !== key) return; ev.status = 'error'; ev.error = netMsg(); refreshEvents(); });
  };
  // 地図データ（距離を出すのに使う）が読めなくても、都道府県が文字から分かれば探す
  geoFor(dest, go, function(msg){ if (ev.key !== key) return; if (evPref(t)) go(null); else { ev.status = 'nopref'; ev.error = msg; refreshEvents(); } });
}
function evOfficial(list, key){
  if (!list.length) return;
  fetch('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=claims&ids=' + list.map(function(e){ return e.qid; }).join('|'), {headers:{'Api-User-Agent':WIKI_UA}})
    .then(function(r){ return r.json(); })
    .then(function(j){
      if (ev.key !== key) return;
      list.forEach(function(e){ var en = j.entities && j.entities[e.qid]; if (en && en.claims) e.web = safeUrl(pickWeb(en.claims)); });
      refreshEvents();
    }).catch(function(){});
}
function refreshEvents(){
  var t = trip(); if (!t || ui.view !== 'trip') return;
  if (ui.tab === 'recommend') { if (ev.status === 'ok' && !ev.shownRec) { ev.shownRec = true; render(); } return; }
  if (ui.tab !== 'wish') return;
  var el = document.getElementById('cand-events'); if (!el) return;
  var a = document.activeElement, keep = a && el.contains(a) ? (a.id || (a.dataset && a.dataset.act)) : null;
  el.outerHTML = eventSection(t);
  if (keep) { var x = document.getElementById(keep) || $('#cand-events [data-act="' + keep + '"]'); if (x) x.focus(); }
}
function evWhenText(e){
  if (!e.when.length) return '時期は記事から読み取れませんでした';
  var seen = {};
  return '例年 ' + e.when.filter(function(w){ if (seen[w.label]) return false; seen[w.label] = 1; return true; }).slice(0, 3).map(function(w){ return w.label; }).join('・');
}
function eventSection(t){
  var h = '<section class="sec cand" id="cand-events" aria-labelledby="cand-events-title">' + secHead('祭り・行事と旅の日程', {id:'cand-events-title', sub:evTrip(t) ? md(evTrip(t).from) + (t.days > 1 ? '〜' + md(evTrip(t).to) : '') + 'と照らし合わせ' : ''});
  if (!t.destination) return h + emptyRow('「基本情報」で行き先を入れると、その都道府県の祭り・行事を、旅の日程と照らし合わせて出します。') + '</section>';
  if (ev.status === 'busy') return h + candBusy(ev.step, '都道府県を調べる → 祭り・行事の記事を集める → 例年の時期を読み取る。ふつうは 2〜4 秒です。') + '</section>';
  if (ev.status === 'abroad') return h + emptyRow('海外の旅なので、日本の祭り・行事は集めていません。現地の行事や祝日は、その国の観光局の公式サイトで確かめます。') + '</section>';
  if (ev.status === 'nopref') return h + '<p class="sec-note">「' + esc(t.destination) + '」がどの都道府県か分かりませんでした。探す都道府県を選びます。</p>' + evPrefSelect(t, '') + '</section>';
  if (ev.status === 'error') return h + candError(ev.error, 'events-retry') + '</section>';
  if (ev.status !== 'ok') return h + '</section>';
  var tr = evTrip(t), hit = ev.list.filter(function(e){ return e.rel === 'on' || e.rel === 'near'; });
  var shown = tr && !ev.all ? hit : ev.list.filter(function(e){ return e.when.length || e.local; }).slice(0, 30);
  var have = {}; t.wishes.forEach(function(w){ have[w.name] = 1; });
  if (tr && !ev.all) h += '<p class="cand-count" role="status">' + (hit.length ? '旅の日程と重なる・近いもの ' + hit.length + NB + '件' : '旅の日程と重なる祭り・行事は見つかりませんでした（' + ev.list.length + NB + '件を照らし合わせ）') + '</p>';
  if (!tr) h += '<p class="cand-count" role="status">「基本情報」で出発日を入れると、旅の日程と重なるかを出します。</p>';
  if (shown.length) h += '<ul class="km1-list km1-list--dividers cand-list">' + shown.map(function(e, i){
    var b = e.rel === 'on' ? badge('旅の日程と重なる', 'warning') : e.rel === 'near' ? badge('旅の前後 2 週間') : '';
    var rough = e.when.length && e.when.every(function(w){ return w.rough; });
    var info = [evWhenText(e) + (rough ? '（ころ）' : ''), e.local ? evCity(t) + 'の記事' : '', e.km != null ? kmLabel(e.km) : ''].filter(Boolean).join(' · ');
    return '<li class="km1-li cand-row"><span class="cand-row__img cand-row__img--none" aria-hidden="true">' + icon('flag') + '</span>' +
      '<span class="cand-row__text"><span class="cand-row__name">' + esc(e.name) + b + '</span><span class="cand-row__info">' + esc(info) + '</span>' +
      '<span class="cand-src">出典：<a class="km1-link" href="' + esc(e.url) + '" target="_blank" rel="noopener">Wikipedia</a>' + (e.web ? ' → <a class="km1-link" href="' + esc(e.web) + '" target="_blank" rel="noopener">公式サイト<span class="sr">（' + esc(e.name) + '）</span></a>' : '') + '</span></span>' +
      '<span class="cand-row__acts">' + (have[e.name] ? '<span class="km1-badge km1-badge--success row-badge">行きたい所に入れた</span>' : '<button type="button" class="km1-btn km1-btn--sm" data-act="ev-wish" data-i="' + ev.list.indexOf(e) + '" id="ev-wish-' + i + '">' + icon('add') + '<span>行きたい所に入れる<span class="sr">（' + esc(e.name) + '）</span></span></button>') + '</span></li>';
  }).join('') + '</ul>';
  if (tr) h += '<p class="cand-go"><button type="button" class="km1-btn km1-btn--sm km1-btn--subtle" data-act="events-all" id="events-all">' + (ev.all ? '旅の日程に近いものだけにする' : 'ほかの時期の祭り・行事も見る') + '</button></p>';
  h += evPrefSelect(t, evPref(t));
  return h + '<p class="sec-note">' + esc(evPref(t) || '都道府県') + 'の祭りの記事（Wikipedia の分類）を集め、記事の冒頭の書き方から例年の時期を読み取っています。日にちは年によって変わり、中止や変更もあるので、行く前に公式サイトや観光協会で今年の日程を確かめます。祭りの日は混み合い、宿も取りにくくなります。</p></section>';
}
/* おすすめの見直しに出す */
function eventChecks(t){
  if (ev.status !== 'ok' || ev.key !== evKey(t)) return [];
  var on = ev.list.filter(function(e){ return e.rel === 'on' && (e.local || (e.km != null && e.km < 20)); }).slice(0, 2);
  return on.map(function(e){ return {kind:'info', text:'旅の日程に「' + e.name + '」（' + evWhenText(e) + '）が重なりそうです。混み合ったり宿が取りにくかったりするので、今年の日程を確かめます。', act:'goto-events', label:'祭り・行事を見る'}; });
}

/* 探す都道府県を選んだら、その都道府県で集め直す */
document.addEventListener('change', function(e){
  var el = e.target; if (!el.dataset || el.dataset.evPref === undefined) return;
  var t = trip(); if (!t || !el.value || store.readOnly) return;
  t.evPref = el.value; t.evPrefFor = String(t.destination || '').trim(); commit(); loadEvents(t, true);
});
