/* ---------- 天気と気候の目安 ----------
   ・旅の日が気象庁の週間天気予報（今日から 7 日分）に入っていれば、その予報をそのまま見せる。
     気象業務法：気象庁の予報内容をそのまま伝えるのは予報業務にあたらない。独自の予報は出さない。
     気象庁の利用規約：出典（気象庁ホームページ）と、日付ごとに並べ替えて表示した編集の責任を書く。
   ・それより先の日は、過去 10 年の同じ時期の実績（Open-Meteo の過去の気象データ）。予報ではないことを書く。 */

var JMA_WX = {100:'晴れ',101:'晴れ時々くもり',102:'晴れ一時雨',103:'晴れ時々雨',104:'晴れ一時雪',105:'晴れ時々雪',110:'晴れのち時々くもり',111:'晴れのちくもり',112:'晴れのち一時雨',113:'晴れのち時々雨',114:'晴れのち雨',115:'晴れのち一時雪',116:'晴れのち時々雪',117:'晴れのち雪',
  200:'くもり',201:'くもり時々晴れ',202:'くもり一時雨',203:'くもり時々雨',204:'くもり一時雪',205:'くもり時々雪',210:'くもりのち時々晴れ',211:'くもりのち晴れ',212:'くもりのち一時雨',213:'くもりのち時々雨',214:'くもりのち雨',215:'くもりのち一時雪',216:'くもりのち時々雪',217:'くもりのち雪',
  300:'雨',301:'雨時々晴れ',302:'雨時々止む',303:'雨時々雪',308:'大雨',311:'雨のち晴れ',313:'雨のちくもり',314:'雨のち時々雪',315:'雨のち雪',
  400:'雪',401:'雪時々晴れ',402:'雪時々止む',403:'雪時々雨',406:'大雪',411:'雪のち晴れ',413:'雪のちくもり',414:'雪のち雨'};
function wxLabel(code){ code = +code; return JMA_WX[code] || ['', '晴れ', 'くもり', '雨', '雪'][Math.floor(code / 100)] || '—'; }
function wxIcon(code){ return ['weather-cloudy', 'weather-sunny', 'weather-cloudy', 'weather-rain', 'weather-snow'][Math.floor(+code / 100)] || 'weather-cloudy'; }

var wx = {key:'', status:'idle', fc:null, clim:null, error:''};
var jmaAreas = null;
function jmaOffice(label){
  return (jmaAreas ? Promise.resolve(jmaAreas) : fetch('https://www.jma.go.jp/bosai/common/const/area.json').then(function(r){ return r.json(); }).then(function(a){ jmaAreas = a; return a; }))
    .then(function(a){
      var m = /(北海道|東京都|大阪府|京都府|[^\s,、]{2,3}県)/.exec(label || ''); if (!m) return null;
      var pref = m[1], offs = Object.keys(a.offices).filter(function(k){ return a.offices[k].name.indexOf(pref.replace(/[都府県]$/, '')) === 0; });
      return offs.length ? {code:offs[0], name:a.offices[offs[0]].name} : null;
    });
}
function loadWeather(t, force){
  var dest = (t.destination || '').trim(), d0 = pd(t.start); if (!dest || !d0) return;
  var key = dest + '|' + t.start + '|' + t.days;
  if (!force && wx.key === key && wx.status !== 'idle') return;
  wx = {key:key, status:'busy', fc:null, clim:null, error:''};
  refreshWx();
  geoFor(dest, function(g){
    if (wx.key !== key) return;
    var dEnd = addDays(d0, t.days - 1), tday = today();
    var needFc = diffDays(tday, dEnd) >= 0 && diffDays(tday, d0) <= 7;
    var jobs = [];
    if (needFc) jobs.push(jmaOffice(g.label).then(function(o){
      if (!o) return;
      return fetch('https://www.jma.go.jp/bosai/forecast/data/forecast/' + o.code + '.json').then(function(r){ return r.json(); }).then(function(f){
        var wk = f[1] || f[0], ts = wk.timeSeries, a0 = ts[0].areas[0], a1 = ts[1] && ts[1].areas[0], days = {};
        ts[0].timeDefines.forEach(function(s, i){
          var k = s.slice(0, 10);
          days[k] = {code:a0.weatherCodes[i], pop:a0.pops ? a0.pops[i] : '', rel:a0.reliabilities ? a0.reliabilities[i] : '', min:a1 && a1.tempsMin ? a1.tempsMin[i] : '', max:a1 && a1.tempsMax ? a1.tempsMax[i] : ''};
        });
        // 今日・明日は短期予報の気温で埋める
        var sh = f[0].timeSeries, tsT = sh[2];
        if (tsT && tsT.areas[0]) tsT.timeDefines.forEach(function(s, i){ var k = s.slice(0, 10); if (days[k] && !days[k].max && /T09|T00/.test(s)) days[k].max = tsT.areas[0].temps[i]; });
        wx.fc = {office:o.name, area:a0.area.name, point:a1 ? a1.area.name : '', at:wk.reportDatetime || f[0].reportDatetime, days:days};
      });
    }).catch(function(){}));
    jobs.push(loadClimate(g, d0, t.days).then(function(c){ wx.clim = c; }).catch(function(){}));
    Promise.all(jobs).then(function(){
      if (wx.key !== key) return;
      wx.status = wx.fc || wx.clim ? 'ok' : 'error';
      if (!wx.fc && !wx.clim) wx.error = netMsg();
      refreshWx();
    });
  }, function(msg){ if (wx.key !== key) return; wx.status = 'error'; wx.error = msg; refreshWx(); });
}
/* 過去 10 年の同じ時期（旅の日の前後 3 日）の実績。結果は端末に 30 日覚えておく */
var CLIM_LS = 'tabi-shiori-climate';
function loadClimate(g, d0, days){
  var k = g.lat.toFixed(2) + ',' + g.lng.toFixed(2) + '|' + (d0.getMonth() + 1) + '-' + d0.getDate() + '|' + days;
  try { var c = JSON.parse(localStorage.getItem(CLIM_LS) || '{}'); if (c[k] && Date.now() - c[k].at < 30 * 864e5) return Promise.resolve(c[k].v); } catch(e){}
  var y1 = today().getFullYear() - 1, y0 = y1 - 9;
  var url = 'https://archive-api.open-meteo.com/v1/archive?latitude=' + g.lat.toFixed(3) + '&longitude=' + g.lng.toFixed(3) + '&start_date=' + y0 + '-01-01&end_date=' + y1 + '-12-31&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum&timezone=Asia%2FTokyo';
  return fetch(url).then(function(r){ if (!r.ok) throw new Error('http'); return r.json(); }).then(function(j){
    var dl = j.daily, byMd = {};
    dl.time.forEach(function(s, i){ var md0 = s.slice(5); (byMd[md0] = byMd[md0] || []).push(i); });
    var out = [];
    for (var n = 0; n < days; n++) {
      var d = addDays(d0, n), idx = [];
      for (var w = -3; w <= 3; w++) { var x = addDays(d, w), key2 = String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); idx = idx.concat(byMd[key2] || []); }
      var mx = [], mn = [], wet = 0, snow = 0, cnt = 0;
      idx.forEach(function(i){ if (dl.temperature_2m_max[i] == null) return; cnt++; mx.push(dl.temperature_2m_max[i]); mn.push(dl.temperature_2m_min[i]); if (dl.precipitation_sum[i] >= 1) wet++; if (dl.snowfall_sum && dl.snowfall_sum[i] >= 1) snow++; });
      var avg = function(a){ return a.length ? a.reduce(function(p, q){ return p + q; }, 0) / a.length : null; };
      out.push({max:avg(mx), min:avg(mn), wet:cnt ? wet / cnt : null, snow:cnt ? snow / cnt : null, lowMin:mn.length ? Math.min.apply(null, mn) : null, highMax:mx.length ? Math.max.apply(null, mx) : null});
    }
    var v = {years:y0 + '〜' + y1, days:out};
    try { var c2 = JSON.parse(localStorage.getItem(CLIM_LS) || '{}'); c2[k] = {at:Date.now(), v:v}; localStorage.setItem(CLIM_LS, JSON.stringify(c2)); } catch(e){}
    return v;
  });
}
function refreshWx(){
  var t = trip(); if (!t || (ui.view !== 'trip' && ui.view !== 'today')) return;
  if (ui.tab === 'schedule' || ui.view === 'today') { $$('[data-wx-day]').forEach(function(el){ el.innerHTML = wxChip(t, +el.dataset.wxDay); }); $$('[data-rain-day]').forEach(function(el){ el.innerHTML = rainBtn(t, +el.dataset.rainDay); }); }
  var s = document.getElementById('wx-sec'); if (s) s.outerHTML = weatherSection(t);
  if (ui.tab === 'recommend' && wx.status === 'ok' && !wx.rendered) { wx.rendered = true; render(); }
}
/* 過去の実績からの言葉（予報ではない）。雨の日・雪の日の割合だけから決める */
function climText(c){
  if (c.snow > .5) return '雪の日が多い';
  if (c.snow > .25) return c.wet > .6 ? '雨や雪の日が多い' : '雪の日もある';
  if (c.wet > .6) return '雨の日が多い';
  if (c.wet > .45) return '雨がち';
  return c.wet < .25 ? '雨は少なめ' : 'ときどき雨';
}
function climIcon(c){ return c.snow > .25 ? 'weather-snow' : c.wet > .45 ? 'weather-rain' : c.wet < .25 ? 'weather-sunny' : 'weather-cloudy'; }
function r0(n){ return n == null ? '—' : String(Math.round(n)); }
/* 日ごとの見出しの横に出す 1 行 */
function wxDay(t, d){
  var dt = dayDate(t, d); if (!dt) return null;
  var k = iso(dt), f = wx.fc && wx.fc.days[k];
  if (f && f.code) return {kind:'fc', icon:wxIcon(f.code), text:wxLabel(f.code), temp:(f.max || f.min ? r0(f.max === '' ? null : +f.max) + '℃ / ' + r0(f.min === '' ? null : +f.min) + '℃' : ''), pop:f.pop !== '' && f.pop != null ? f.pop + '%' : '', rel:f.rel};
  var c = wx.clim && wx.clim.days[d - 1];
  if (c && c.max != null) return {kind:'clim', icon:climIcon(c), text:climText(c), temp:r0(c.max) + '℃ / ' + r0(c.min) + '℃', pop:'雨の日 ' + Math.round(c.wet * 100) + '%'};
  return null;
}
function wxChip(t, d){
  var w = wxDay(t, d); if (!w) return wx.status === 'busy' ? '<span class="wx-chip wx-chip--busy">天気を調べています</span>' : '';
  return '<span class="wx-chip wx-chip--' + w.kind + '" title="' + (w.kind === 'fc' ? '気象庁の週間天気予報' : '過去 10 年の同じ時期の実績（予報ではありません）') + '">' + icon(w.icon) + '<span>' + esc(w.kind === 'clim' ? '例年 ' + w.text : w.text) + '</span>' +
    (w.temp ? '<span class="num">' + esc(w.temp) + '</span>' : '') + (w.pop ? '<span class="num">' + (w.kind === 'fc' ? '降水 ' : '') + esc(w.pop) + '</span>' : '') + '</span>';
}
function weatherSection(t){
  var h = '<section class="sec" id="wx-sec" aria-labelledby="wx-title">' + secHead('天気と気候の目安', {id:'wx-title'});
  if (!t.destination || !pd(t.start)) return h + emptyRow('「基本情報」で行き先と出発の日を入れると、天気予報か、その時期の気候の目安が出ます。') + '</section>';
  if (wx.status === 'busy') return h + candBusy('天気を調べています', '行き先の位置 → 気象庁の週間天気予報（旅が 7 日以内のとき）→ 過去 10 年の同じ時期の実績。ふつうは 2〜5 秒です。') + '</section>';
  if (wx.status === 'error') return h + candError(wx.error, 'wx-retry') + '</section>';
  if (wx.status !== 'ok') return h + '</section>';
  h += '<div class="wx-table-wrap"><table class="wx-table"><thead><tr><th scope="col">日</th><th scope="col">天気</th><th scope="col">最高 / 最低</th><th scope="col">雨</th><th scope="col">出どころ</th></tr></thead><tbody>';
  for (var d = 1; d <= t.days; d++) {
    var w = wxDay(t, d), c = wx.clim && wx.clim.days[d - 1];
    h += '<tr><th scope="row">' + d + NB + '日目' + (dayDate(t, d) ? '<small>' + md(dayDate(t, d)) + '</small>' : '') + '</th>';
    if (!w) { h += '<td colspan="4" class="muted">分かりません</td></tr>'; continue; }
    h += '<td><span class="wx-cell">' + icon(w.icon) + esc(w.text) + (w.kind === 'clim' ? '<span class="wx-src-m">（例年）</span>' : '') + '</span></td><td class="num">' + esc(w.temp || '—') + '</td><td class="num">' + esc(w.pop || '—') + '</td>' +
      '<td>' + (w.kind === 'fc' ? '気象庁の予報' + (w.rel ? '（信頼度 ' + esc(w.rel) + '）' : '') : '過去の実績' + (c && c.snow > .1 ? '・雪の日 ' + Math.round(c.snow * 100) + '%' : '')) + '</td></tr>';
  }
  h += '</tbody></table></div>';
  var notes = [];
  if (wx.fc) notes.push('予報：<a class="km1-link" href="https://www.jma.go.jp/bosai/forecast/" target="_blank" rel="noopener">気象庁ホームページ</a>の週間天気予報（' + esc(wx.fc.office) + '・' + esc(wx.fc.area) + (wx.fc.point ? '、気温は' + esc(wx.fc.point) : '') + '、' + esc(String(wx.fc.at).slice(5, 16).replace('T', ' ').replace('-', '/')) + ' 発表）をもとに、旅のしおりが日付ごとに並べ替えて表示しています（編集の責任は旅のしおりにあります）。予報は変わるので、出発の前にもう一度確かめます。');
  var anyClim = false; for (var d2 = 1; d2 <= t.days; d2++) { var w2 = wxDay(t, d2); if (w2 && w2.kind === 'clim') anyClim = true; }
  if (wx.clim && anyClim) notes.push('「過去の実績」：' + esc(wx.clim.years) + ' 年の同じ時期（各日の前後 3 日）の平均です。<b>予報ではありません。</b>データは <a class="km1-link" href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>（ERA5 などの再解析データ、CC BY 4.0）。「雨の日」は 1 日に 1 mm 以上降った日の割合です。');
  return h + notes.map(function(n){ return '<p class="sec-note">' + n + '</p>'; }).join('') + '</section>';
}
/* 持ち物の提案に使う：気温と雨の目安 */
function wxFacts(t){
  var out = {cold:false, hot:false, rain:false, snow:false};
  for (var d = 1; d <= t.days; d++) {
    var dt = dayDate(t, d), f = dt && wx.fc && wx.fc.days[iso(dt)], c = wx.clim && wx.clim.days[d - 1];
    var mn = f && f.min !== '' && f.min != null ? +f.min : c ? c.min : null, mx = f && f.max !== '' && f.max != null ? +f.max : c ? c.max : null;
    if (mn != null && mn <= 3) out.cold = true;
    if (mx != null && mx >= 30) out.hot = true;
    if (f && (+f.pop >= 50 || Math.floor(+f.code / 100) === 3)) out.rain = true; else if (!f && c && c.wet >= .45) out.rain = true;
    if (f && Math.floor(+f.code / 100) === 4) out.snow = true; else if (!f && c && c.snow >= .25) out.snow = true;
  }
  return out;
}
