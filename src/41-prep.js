/* ---------- 旅の前を便利に：出発前にやること（.ics）、予約メールの読み取り ---------- */

/* ===== 出発前にやること ===== */
function prepState(t){ t.prep = t.prep || {done:{}, custom:[]}; t.prep.done = t.prep.done || {}; t.prep.custom = t.prep.custom || []; return t.prep; }
function prepAuto(t){
  var s = pd(t.start); if (!s) return [];
  var L = [], at = function(n){ return addDays(s, -n); };
  sortByDay(t.items).concat(t.stays).forEach(function(r){
    var name = r.name || r.title, isStay = !!r.name && !r.title;
    if (r.book === 'need') L.push({key:'book-' + r.id, title:'「' + name + '」を予約する', due:diffDays(today(), at(30)) < 0 ? today() : at(30), why:isStay || r.cat === 'stay' ? 'まだ予約していません。連休や人気の宿は早く埋まります' : 'まだ予約していません。連休や混む時期は、指定席が早く埋まります', act:'book', id:r.id});
    if (r.book === 'done' && (isStay || r.cat === 'stay')) L.push({key:'cancel-' + r.id, title:'「' + name + '」のキャンセル料がかかり始める日を確かめる', due:at(14), why:'予約の控えやメールに書いてあります。宿によって 30 日前・7 日前・前日などさまざまです'});
  });
  sortByDay(t.items).forEach(function(it){
    if (it.cat !== 'move' || it.book !== 'done') return;
    if (it.mode === 'plane') L.push({key:'air-' + it.id, title:'「' + it.title + '」の搭乗の手続きと、空港に着く時刻を確かめる', due:at(1), why:'手続きの始まりと締め切りの時刻は、航空会社の案内で確かめます'});
    else if (it.mode === 'shinkansen' || it.mode === 'train' || it.mode === 'bus') L.push({key:'ticket-' + it.id, title:'「' + it.title + '」のきっぷを受け取るか、乗り方を確かめる', due:at(1), why:'紙のきっぷは駅の券売機で受け取ります。スマートフォンで乗れるものもあります'});
  });
  if (t.packing.length && t.packing.some(function(p){ return !p.done; })) L.push({key:'pack', title:'持ち物をそろえる', due:at(2), why:'持ち物リストのうち、まだ用意していない物があります', act:'goto-tab', tab:'packing'});
  var abroad = isAbroad(t);
  L.push({key:'wx', title:'天気予報を確かめる', due:at(1), why:abroad ? '現地の気象機関の予報で確かめます。このサイトでは、海外は過去の実績（例年の目安）だけを出します' : '気象庁の週間天気予報は 7 日先までです', act:'goto-tab', tab:abroad ? 'info' : 'recommend', url:abroad ? 'https://worldweather.wmo.int/en/home.html' : ''});
  L = L.concat(abroadPrep(t, at));
  if (t.members.length > 1) L.push({key:'share', title:'しおりを印刷するか、共有リンクを送る', due:at(3), why:'集合の場所と時刻を、みんなが持っているようにします'});
  if (t.days > 1 || t.items.some(function(x){ return x.cat === 'move' && x.mode === 'plane'; })) L.push({key:'charge', title:'スマートフォンの充電器・モバイルバッテリーを用意する', due:at(1), why:'地図や電子のきっぷに使うので、旅の途中で切れないように'});
  return L;
}
function prepAll(t){
  var P = prepState(t);
  return prepAuto(t).concat(P.custom.map(function(c){ return {key:'c-' + c.id, title:c.title, due:pd(c.due), why:c.note || '', custom:c}; }))
    .sort(function(a, b){ return (a.due ? a.due.getTime() : 9e15) - (b.due ? b.due.getTime() : 9e15); });
}
function dueLabel(d){
  if (!d) return '期日なし';
  var n = diffDays(today(), d);
  return md(d) + 'まで' + (n < 0 ? '（' + (-n) + NB + '日過ぎています）' : n === 0 ? '（今日）' : '（あと ' + n + NB + '日）');
}
function prepSection(t){
  if (!pd(t.start)) return '';
  var P = prepState(t), L = prepAll(t), left = L.filter(function(x){ return !P.done[x.key] && !(x.custom && x.custom.done); }).length;
  var s = pd(t.start); if (diffDays(today(), s) < -t.days) return '';
  var h = '<section class="sec" id="prep-sec">' + secHead('出発前にやること', {count:left + NB + '件のこり', end:(store.readOnly ? '' : addBtn('prep-add', 'やることを追加', 'prep-add')) + '<button type="button" class="km1-btn km1-btn--sm" data-act="prep-ics" id="prep-ics">' + icon('calendar') + 'カレンダーに入れる（.ics）</button>'});
  h += '<ul class="prep-list">' + L.map(function(x){
    var done = x.custom ? !!x.custom.done : !!P.done[x.key], late = !done && x.due && diffDays(today(), x.due) < 0;
    var id = 'prep-' + x.key.replace(/[^a-z0-9-]/gi, '');
    return '<li class="prep-row' + (done ? ' is-done' : '') + (late ? ' is-late' : '') + '"><label class="km1-check prep-row__check"><input type="checkbox" class="km1-check__box" id="' + id + '" data-act="prep-toggle" data-key="' + esc(x.key) + '"' + (done ? ' checked' : '') + (store.readOnly ? ' disabled' : '') + '><span class="prep-row__title">' + esc(x.title) + '</span></label>' +
      '<span class="prep-row__due' + (late ? ' prep-row__due--late' : '') + '">' + (late ? icon('status-warning') : icon('calendar')) + esc(dueLabel(x.due)) + '</span>' +
      (x.why ? '<span class="prep-row__why">' + esc(x.why) + '</span>' : '') + (x.url ? '<a class="km1-link prep-row__link" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.url.replace(/^https:\/\//, '').replace(/\/$/, '')) + '</a>' : '') +
      (x.custom && !store.readOnly ? '<button type="button" class="km1-btn km1-btn--sm km1-btn--subtle prep-row__edit" data-act="prep-edit" data-id="' + esc(x.custom.id) + '">' + icon('edit') + '<span>直す<span class="sr">（' + esc(x.title) + '）</span></span></button>' : '') + '</li>';
  }).join('') + '</ul><p class="sec-note">予定・宿・持ち物から自動で出しています。「カレンダーに入れる」で、期日の前の日の朝 9 時に知らせる .ics ファイルを保存でき、スマートフォンや PC のカレンダーに読み込めます。ファイルはこの端末で作り、どこにも送りません。</p></section>';
  return h;
}
function prepDialog(t, c){
  var P = prepState(t), s = pd(t.start);
  formDialog({value:c, prefill:c ? null : {due:s ? iso(addDays(s, -7)) : ''}, addTitle:'やることを追加', editTitle:'やることを直す', deleteLabel:'このやることを削除', addFocus:'#prep-add',
    fields:[{name:'title', label:'やること', required:true, hint:'例：荷物を宿に送る、両替する、ペットを預ける'}, {name:'due', label:'期日', type:'date'}, {name:'note', label:'メモ'}],
    onSave:function(r, isNew){ if (isNew) P.custom.push(r); }, focusOf:function(){ return '#prep-sec'; },
    onDelete:function(){ var snap = clone(P.custom); P.custom = P.custom.filter(function(x){ return x !== c; }); commit(); focusAfter = '#prep-add'; render(); toast('「' + c.title + '」を削除しました。', {action:'元に戻す', onAction:function(){ P.custom = snap; commit(); render(); }}); }});
}
function icsEsc(s){ return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function icsDate(d){ return iso(d).replace(/-/g, ''); }
function icsFold(line){ var out = [], b = ''; Array.from(line).forEach(function(ch){ if (new TextEncoder().encode(b + ch).length > 73) { out.push(b); b = ' ' + ch; } else b += ch; }); out.push(b); return out.join('\r\n'); }
function prepIcs(t){
  var P = prepState(t), stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''), s = pd(t.start);
  var ev = function(uidp, d0, d1, sum, desc, alarm){
    return ['BEGIN:VEVENT', 'UID:' + uidp + '@tabi-shiori', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + icsDate(d0), 'DTEND;VALUE=DATE:' + icsDate(d1), 'SUMMARY:' + icsEsc(sum), desc ? 'DESCRIPTION:' + icsEsc(desc) : '',
      alarm ? 'BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:' + icsEsc(sum) + '\r\nTRIGGER:-PT15H\r\nEND:VALARM' : '', 'END:VEVENT'].filter(Boolean).join('\r\n');
  };
  var evs = prepAll(t).filter(function(x){ return x.due && !(x.custom ? x.custom.done : P.done[x.key]); }).map(function(x){ return ev(t.id + '-' + x.key, x.due, addDays(x.due, 1), '【' + (t.title || '旅') + '】' + x.title, x.why, true); });
  if (s) evs.push(ev(t.id + '-trip', s, addDays(s, t.days), t.title || '旅', [t.destination, tripRange(t, true)].filter(Boolean).join(' '), false));
  var body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tabi-shiori//JA', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:' + icsEsc(t.title || '旅のしおり')].concat(evs, ['END:VCALENDAR']).join('\r\n');
  return body.split('\r\n').map(icsFold).join('\r\n') + '\r\n';
}
function saveFile(name, text, mime){
  if (inFrame && store.downloads) return Promise.resolve().then(function(){ return store.downloads.save({filename:name, data:text}); });
  var a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], {type:mime}));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); }, 2000);
  return Promise.resolve();
}

/* ===== 予約メールの読み取り（この端末の中だけで読む。送らない・残さない） ===== */
var MAIL_TRAIN = /(のぞみ|ひかり|こだま|かがやき|はくたか|つるぎ|あさま|はやぶさ|はやて|やまびこ|なすの|こまち|つばさ|とき|たにがわ|みずほ|さくら|つばめ|かもめ|サンダーバード|しらさぎ|ひだ|しなの|あずさ|かいじ|ひたち|ときわ|踊り子|サフィール踊り子|成田エクスプレス|はるか|くろしお|やくも|南風|しおかぜ|ソニック|いなほ|スーパーおおぞら|北斗|ライラック|カムイ|すずらん|富士回遊|はちおうじ|おうめ|湘南|わかしお|さざなみ|しおさい|鎌倉|あかぎ|草津・四万|信州|スーパーつがる|つがる|宗谷|オホーツク|イブニングウェイ|スペーシアX|けごん|きぬがわ|ロマンスカー|スカイライナー|ひのとり|アーバンライナー|しまかぜ|ラピート|はるか|うずしお|いしづち|あしずり|しまんと|ゆふいんの森|ハウステンボス|リレーかもめ|きりしま|にちりん|やくも|やまぐち)\s*(\d{1,4})\s*号/g;
var MAIL_FLIGHT = /\b(JAL|JL|ANA|NH|SKY|BC|ADO|HD|SNA|6J|SFJ|7G|IBX|FW|APJ|MM|JJP|GK|SJO|IJ)\s*0*(\d{1,4})\s*便?/gi;
var MAIL_SITE = [['えきねっと', /えきねっと|eki-net/i], ['スマートEX', /スマートEX|EX予約|エクスプレス予約/i], ['e5489', /e5489|JRおでかけネット/i], ['JAL', /\bJAL\b|日本航空/], ['ANA', /\bANA\b|全日空|全日本空輸/], ['楽天トラベル', /楽天トラベル/], ['じゃらん', /じゃらん/], ['一休.com', /一休/], ['Booking.com', /Booking\.com/i], ['エクスペディア', /エクスペディア|Expedia/i], ['るるぶトラベル', /るるぶトラベル/], ['Yahoo!トラベル', /Yahoo!?トラベル/i]];
var JP_WORD = '[一-龥ぁ-んァ-ヶー々]+';
function mailDate(s, t){
  var m = /(?:(\d{4})\s*[年\/.\-]\s*)?(\d{1,2})\s*[月\/.\-]\s*(\d{1,2})\s*日?/.exec(s); if (!m) return null;
  var y = m[1] ? +m[1] : (pd(t.start) || today()).getFullYear(), d = new Date(y, +m[2] - 1, +m[3]);
  return d.getMonth() === +m[2] - 1 ? d : null;
}
function mailNo(s){ var m = /(?:予約番号|お問い?合わ?せ番号|予約確認番号|確認番号|予約ID|予約記号|購入番号|予約コード)\s*[：:]?\s*([A-Za-z0-9][A-Za-z0-9\-]{3,24})/.exec(s); return m ? m[1] : ''; }
function mailSite(s){ for (var i = 0; i < MAIL_SITE.length; i++) if (MAIL_SITE[i][1].test(s)) return MAIL_SITE[i][0]; return ''; }
function mailDayOf(t, d){ var s = pd(t.start); if (!s || !d) return 1; var n = diffDays(s, d) + 1; return n >= 1 && n <= t.days ? n : 0; }
function mailSegments(text, re){
  var out = [], m, idx = []; re.lastIndex = 0;
  while ((m = re.exec(text))) idx.push({i:m.index, m:m});
  var ls = function(i){ return text.lastIndexOf('\n', i - 1) + 1; };
  idx.forEach(function(x, k){
    var a = k ? ls(x.i) : 0, b = k + 1 < idx.length ? ls(idx[k + 1].i) : text.length;
    if (k + 1 < idx.length && b <= ls(x.i)) { a = x.i; b = idx[k + 1].i; }
    out.push({m:x.m, seg:text.slice(a, b)});
  });
  return out;
}
function mailTimes(seg){
  var dep = new RegExp('(' + JP_WORD + ')(?:駅|空港)?\\s*[（(]?\\s*(\\d{1,2})[:：時](\\d{2})\\s*分?\\s*[)）]?\\s*発').exec(seg);
  var arr = new RegExp('(' + JP_WORD + ')(?:駅|空港)?\\s*[（(]?\\s*(\\d{1,2})[:：時](\\d{2})\\s*分?\\s*[)）]?\\s*着').exec(seg);
  var from = dep ? dep[1] : '', to = arr ? arr[1] : '';
  if (!from || !to) {
    var pt = new RegExp('(' + JP_WORD + ')(?:駅|空港)?\\s*[（(]\\s*(\\d{1,2}[:：]\\d{2})\\s*[)）]\\s*(?:→|⇒|➡|－|―|〜|～|-)\\s*(' + JP_WORD + ')(?:駅|空港)?\\s*[（(]\\s*(\\d{1,2}[:：]\\d{2})').exec(seg);
    if (pt) { from = from || pt[1]; to = to || pt[3]; }
  }
  if (!from || !to) {
    var r = new RegExp('(' + JP_WORD + ')(?:駅|空港)?\\s*(?:→|⇒|➡|－|―|〜|～|-|から)\\s*(' + JP_WORD + ')').exec(seg);
    if (r) { from = from || r[1]; to = to || r[2].replace(/まで$/, ''); }
    var a = /(?:乗車駅|出発地?|出発空港)\s*[：:]\s*(\S+?)(?:駅|空港)?(?:\s|$)/.exec(seg), b = /(?:降車駅|到着地?|到着空港)\s*[：:]\s*(\S+?)(?:駅|空港)?(?:\s|$)/.exec(seg);
    if (a) from = a[1]; if (b) to = b[1];
  }
  var times = (seg.match(/\d{1,2}[:：]\d{2}/g) || []).map(function(x){ return x.replace('：', ':').padStart(5, '0'); });
  var cl = function(x){ return String(x || '').replace(/(駅|空港)$/, '').replace(/^(乗車区間|区間|乗車駅|降車駅|出発地|到着地|出発|到着|発|着|行き|帰り|往路|復路)/, ''); };
  return {from:cl(from), to:cl(to), start:dep ? dep[2].padStart(2, '0') + ':' + dep[3] : times[0] || '', end:arr ? arr[2].padStart(2, '0') + ':' + arr[3] : times[1] || ''};
}
function parseMail(t, text){
  text = String(text || '').replace(/\r/g, '').replace(/[０-９Ａ-Ｚａ-ｚ：／]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
  var site = mailSite(text), out = [];
  mailSegments(text, MAIL_TRAIN).forEach(function(x){
    var tt = mailTimes(x.seg), seat = /(\d{1,2})\s*号車\s*(\d{1,2})\s*番?\s*([A-E])\s*席?/.exec(x.seg), d = mailDate(x.seg, t) || mailDate(text, t);
    var shin = /のぞみ|ひかり|こだま|かがやき|はくたか|つるぎ|あさま|はやぶさ|はやて|やまびこ|なすの|こまち|つばさ|とき|たにがわ|みずほ|さくら|つばめ|かもめ/.test(x.m[1]);
    out.push({kind:'move', mode:shin ? 'shinkansen' : 'train', service:x.m[1] + ' ' + x.m[2] + ' 号', title:(x.m[1] + ' ' + x.m[2] + ' 号') + (tt.to ? 'で' + tt.to + 'へ' : ''), from:tt.from, to:tt.to, start:tt.start, end:tt.end,
      seat:seat ? seat[1] + ' 号車 ' + seat[2] + ' 番 ' + seat[3] + ' 席' : '', date:d, bookNo:mailNo(x.seg) || mailNo(text), bookSite:site});
  });
  mailSegments(text, MAIL_FLIGHT).forEach(function(x){
    var tt = mailTimes(x.seg), d = mailDate(x.seg, t) || mailDate(text, t), code = x.m[1].toUpperCase();
    code = {JAL:'JL', ANA:'NH'}[code] || code;
    out.push({kind:'move', mode:'plane', service:code + ' ' + x.m[2] + ' 便', title:'飛行機' + (tt.to ? 'で' + tt.to + 'へ' : '') + '（' + code + ' ' + x.m[2] + ' 便）', from:tt.from, to:tt.to, start:tt.start, end:tt.end, date:d, bookNo:mailNo(x.seg) || mailNo(text), bookSite:site});
  });
  if (!out.length) {
    var nm = /(?:宿泊施設名?|施設名|ホテル名|宿名|宿泊先|お宿|ご宿泊施設)\s*[：:]\s*(.+)/.exec(text);
    if (nm || /チェックイン|ご宿泊|宿泊日/.test(text)) {
      var ci = /(?:チェックイン日|宿泊日|ご宿泊日|到着日|チェックイン)\s*[：:]?\s*((?:\d{4}\s*[年\/.\-]\s*)?\d{1,2}\s*[月\/.\-]\s*\d{1,2}\s*日?)/.exec(text);
      var nights = /泊数\s*[：:]?\s*(\d{1,2})/.exec(text) || /(\d{1,2})\s*泊(?!\s*[0-9０-９]*\s*(?:朝食|夕食|食|2食|二食))/.exec(text), cit = /チェックイン(?:時刻|予定時刻|時間|予定)?\s*[：:]?\s*(\d{1,2}:\d{2})/.exec(text);
      var co = /(?:チェックアウト日|出発日)\s*[：:]?\s*((?:\d{4}\s*[年\/.\-]\s*)?\d{1,2}\s*[月\/.\-]\s*\d{1,2}\s*日?)/.exec(text);
      var d0 = ci ? mailDate(ci[1], t) : mailDate(text, t), d1 = co ? mailDate(co[1], t) : null;
      var addr = /(?:住所|所在地)\s*[：:]\s*(.+)/.exec(text), tel = /(?:電話番号|TEL|電話)\s*[：:]?\s*(0\d{1,4}-?\d{1,4}-?\d{3,4})/i.exec(text);
      out.push({kind:'stay', name:nm ? nm[1].trim().slice(0, 60) : '', date:d0, nights:d0 && d1 && diffDays(d0, d1) > 0 ? diffDays(d0, d1) : nights ? +nights[1] : 1, checkin:cit ? cit[1].padStart(5, '0') : '',
        address:addr ? addr[1].trim().slice(0, 100) : '', phone:tel ? tel[1] : '', breakfast:/朝食(つき|付き|付|あり)|1泊朝食|2食付|二食付/.test(text), dinner:/夕食(つき|付き|付|あり)|2食付|二食付/.test(text), bookNo:mailNo(text), bookSite:site});
    }
  }
  return out;
}
function mailDialog(t){
  openDialog({title:'予約メールから入れる', submitLabel:'読み取る',
    body:'<p class="sec-note">' + icon('status-info') + '新幹線・飛行機・宿の予約確認メールの文を貼ると、日時・便名や列車名・区間・座席・予約番号を読み取って、予定や宿に入れます。<b>読み取りはこの端末の中だけで行い、文はどこにも送らず、残しもしません。</b>入れる前に、読み取った中身を確かめられます。</p>' +
      field('mail-text', '予約確認メールの文', '<textarea class="km1-input km1-textarea" id="mail-text" name="mail" rows="10" aria-describedby="mail-text-hint"></textarea>', 'クレジットカードの番号などは貼らないでください。読み取るのは日時・列車名や便名・区間・座席・宿の名前・予約番号だけです'),
    onSubmit:function(f, fail){
      var rs = parseMail(t, f.elements.mail.value);
      if (!rs.length) { fail('mail', '列車名（例：かがやき 505 号）、便名（例：JAL 123 便）、宿の名前やチェックインの日が見つかりませんでした。メールの本文をそのまま貼ってください。'); return false; }
      dlgState.focusSel = null;
      setTimeout(function(){ mailApply(t, rs); }, 0);
      return true;
    }});
}
function mailApply(t, rs){
  if (rs.length === 1) {
    var r = rs[0], day = mailDayOf(t, r.date) || 1;
    if (r.kind === 'stay') stayDialog(t, null, {name:r.name, day:day, nights:r.nights, checkin:r.checkin, address:r.address, phone:r.phone, breakfast:r.breakfast, dinner:r.dinner, book:'done', bookSite:r.bookSite, bookNo:r.bookNo,
      intro:'<p class="sec-note">' + icon('status-info') + 'メールから読み取りました' + (r.date && !mailDayOf(t, r.date) ? '（' + md(r.date) + 'は旅の日程の外なので、泊まり始める日を選び直してください）' : '') + '。違うところを直して「追加」を押します。</p>'});
    else itemDialog(t, null, day, {cat:'move', mode:r.mode, title:r.title, from:r.from, to:r.to, start:r.start, end:r.end, service:r.service, seat:r.seat || '', book:'done', bookSite:r.bookSite, bookNo:r.bookNo});
    if (r.kind !== 'stay') toast('メールから読み取りました。違うところを直して「追加」を押します。', {kind:'info'});
    return;
  }
  openDialog({title:'読み取った ' + rs.length + NB + '件', submitLabel:'選んだものを入れる',
    body:'<p class="sec-note">往復など、いくつかの予約が見つかりました。入れるものを選びます。入れたあと、それぞれ開いて直せます。</p><ul class="mail-list">' + rs.map(function(r, i){
      var day = mailDayOf(t, r.date);
      return '<li><label class="km1-check"><input type="checkbox" class="km1-check__box" name="m' + i + '" checked><span><b>' + esc(r.title || r.name) + '</b><br><small>' + esc([r.date ? md(r.date) + (day ? '（' + day + NB + '日目）' : '（日程の外 → 1日目に入れます）') : '日にち不明（1日目に入れます）', r.from && r.to ? r.from + ' → ' + r.to : '', r.start ? tm(r.start) + ' 発' : '', r.end ? tm(r.end) + ' 着' : '', r.seat, r.bookNo ? '予約番号あり' : ''].filter(Boolean).join(' · ')) + '</small></span></label></li>';
    }).join('') + '</ul>',
    onSubmit:function(f){
      var snap = clone(t.items), n = 0;
      rs.forEach(function(r, i){
        if (!f.elements['m' + i].checked || r.kind === 'stay') return;
        t.items.push({id:uid(), day:mailDayOf(t, r.date) || 1, cat:'move', mode:r.mode, title:r.title, from:r.from, to:r.to, start:r.start, end:r.end, service:r.service, seat:r.seat || '', book:'done', bookSite:r.bookSite, bookNo:r.bookNo, costUnit:'person'}); n++;
      });
      commit(); render();
      if (n) toast(n + NB + '件の移動を入れました。', {kind:'success', action:'元に戻す', onAction:function(){ t.items = snap; commit(); render(); }});
      return true;
    }});
}
