/* ---------- 同行者の日程調整と投票（サーバーなし） ----------
   1. 幹事が候補日と行きたい所から「投票のリンク」を作って送る（#vote=…。中身はリンクの中だけ）。
   2. 受け取った人はリンクを開いて、名前・候補日ごとの ○△×・行きたい所の ♡ を選び、「答えのリンク」を作って幹事に送り返す（#ans=…）。
   3. 幹事は答えのリンクを開くか貼ると、旅に集計される。同じ名前の答えは新しいもので置きかえる。 */
var VOTE_MARK = {o:'○', t:'△', x:'×'}, VOTE_WORD = {o:'行ける', t:'たぶん', x:'行けない'};
function pollState(t){ t.poll = t.poll || {id:'', dates:[], answers:[]}; t.poll.dates = t.poll.dates || []; t.poll.answers = t.poll.answers || []; if (!t.poll.id) t.poll.id = uid(); return t.poll; }
function pollDateLabel(x){ var s = pd(x.s); return s ? md(s) + (x.n > 1 ? '〜' + md(addDays(s, x.n - 1)) : '') + '（' + nightsLabel(x.n) + '）' : '—'; }
function pollTally(t){
  var P = pollState(t);
  var dates = P.dates.map(function(x){
    var c = {o:[], t:[], x:[]};
    P.answers.forEach(function(a){ var v = a.d && a.d[x.id]; if (c[v]) c[v].push(a.name); });
    return {x:x, c:c, score:c.o.length * 2 + c.t.length - c.x.length * 3};
  });
  var best = dates.slice().sort(function(a, b){ return (a.c.x.length - b.c.x.length) || (b.score - a.score); })[0];
  return {dates:dates, best:P.answers.length && best ? best.x.id : ''};
}
function pollSection(t){
  var P = pollState(t), T = pollTally(t), ro = store.readOnly;
  var h = '<section class="sec" id="poll-sec">' + secHead('日にちと行きたい所を決める（投票）', {count:P.answers.length + NB + '人が答えた', end:ro ? '' : addBtn('poll-add-date', '候補日を追加', 'poll-add-date')});
  if (!P.dates.length) h += emptyRow('候補日を入れて「投票のリンクを作る」を押すと、一緒に行く人に ○△× と、行きたい所（ハートの印）を聞けます。答えは「答えのリンク」で返ってきます。アカウントもサーバーも使いません。');
  else h += '<div class="poll-wrap"><table class="poll-table"><thead><tr><th scope="col">候補日</th><th scope="col">○</th><th scope="col">△</th><th scope="col">×</th><th scope="col">だれが</th><th scope="col"><span class="sr">操作</span></th></tr></thead><tbody>' + T.dates.map(function(r){
    var best = T.best === r.x.id;
    return '<tr' + (best ? ' class="is-best"' : '') + '><th scope="row">' + esc(pollDateLabel(r.x)) + (best ? badge('いちばん集まりやすい', 'brand') : '') + '</th><td class="num">' + r.c.o.length + '</td><td class="num">' + r.c.t.length + '</td><td class="num">' + r.c.x.length + '</td>' +
      '<td class="poll-who">' + ['o', 't', 'x'].map(function(k){ return r.c[k].length ? '<span>' + VOTE_MARK[k] + ' ' + esc(r.c[k].join('、')) + '</span>' : ''; }).join('') + '</td>' +
      '<td class="poll-acts">' + (ro ? '' : '<button type="button" class="km1-btn km1-btn--sm" data-act="poll-use" data-id="' + esc(r.x.id) + '">この日にする<span class="sr">（' + esc(pollDateLabel(r.x)) + '）</span></button><button type="button" class="km1-btn km1-btn--sm km1-btn--subtle km1-btn--icon" data-act="poll-del-date" data-id="' + esc(r.x.id) + '" aria-label="候補日 ' + esc(pollDateLabel(r.x)) + ' を外す">' + icon('delete') + '</button>') + '</td></tr>';
  }).join('') + '</tbody></table></div>';
  var liked = t.wishes.filter(function(w){ return Object.keys(w.likes || {}).some(function(k){ return /^v:/.test(k); }); });
  if (P.answers.length && liked.length) h += '<p class="sec-note">答えのハートは「行きたい所」のハートに入れています（' + liked.map(function(w){ return esc(w.name) + ' ' + likeCount(w); }).join('、') + '）。</p>';
  if (!ro) h += '<div class="poll-btns">' + (P.dates.length ? '<button type="button" class="km1-btn km1-btn--primary" data-act="poll-link" id="poll-link">' + icon('share') + '投票のリンクを作る</button>' : '') +
    '<button type="button" class="km1-btn" data-act="poll-paste" id="poll-paste">' + icon('add') + '答えのリンクを貼る</button></div>';
  return h + '<p class="sec-note">リンクに入るのは、旅の名前・行き先・候補日・行きたい所の名前だけです。費用・連絡先・予約番号は入りません。</p></section>';
}
function pollPayload(t){
  var P = pollState(t);
  return {app:'tabi-shiori', vote:1, p:{id:P.id, trip:t.id, title:t.title || '', dest:t.destination || '', dates:P.dates.map(function(x){ return {id:x.id, s:x.s, n:x.n}; }), wishes:t.wishes.slice(0, 30).map(function(w){ return {id:w.id, n:w.name}; })}};
}
function linkDialog(title, lead, url, shareTitle){
  openDialog({title:title, submitLabel:null, cancelLabel:'閉じる', initialFocus:'[data-share="copy"]',
    body:'<p style="margin:0">' + lead + '</p><div class="km1-field"><label class="km1-label" for="link-url">リンク</label><textarea class="km1-input km1-textarea share-url" id="link-url" rows="3" readonly>' + esc(url) + '</textarea></div>' +
      '<div class="danger-zone" style="margin-top:0"><button type="button" class="km1-btn km1-btn--primary" data-share="copy">' + icon('copy') + 'リンクをコピー</button>' + (!inFrame && navigator.share ? '<button type="button" class="km1-btn" data-share="send">' + icon('share') + 'ほかのアプリで送る</button>' : '') + '</div>',
    onOpen:function(d){
      d.querySelector('[data-share="copy"]').addEventListener('click', function(){
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function(){ toast('リンクをコピーしました。', {kind:'success'}); }, function(){ $('#link-url', d).select(); });
        else $('#link-url', d).select();
      });
      var sb = d.querySelector('[data-share="send"]'); if (sb) sb.addEventListener('click', function(){ navigator.share({title:shareTitle, url:url}).catch(function(){}); });
    }});
}
function pollLink(t){
  packShare(pollPayload(t)).then(function(s){
    linkDialog('投票のリンク', '一緒に行く人に送ります。開くと、候補日ごとに ○△× と、行きたい所（ハートの印）を選べます。答えは「答えのリンク」で返ってくるので、それを開くか「答えのリンクを貼る」に貼ります。', shareBase() + '#vote=' + s, (t.title || '旅') + 'の日にち決め');
  });
}
function pollDateDialog(t){
  var P = pollState(t);
  openDialog({title:'候補日を追加', submitLabel:'追加', focusSel:'#poll-add-date',
    body:'<div class="frow">' + field('pd-s', '出発日', '<input type="date" class="km1-input" id="pd-s" name="s" required>', '', null, true) + field('pd-n', '日数', '<select class="km1-select" id="pd-n" name="n">' + [1,2,3,4,5,6,7].map(function(n){ return '<option value="' + n + '"' + (n === t.days ? ' selected' : '') + '>' + nightsLabel(n) + '</option>'; }).join('') + '</select>') + '</div>',
    onSubmit:function(f, fail){
      var s = pd(val(f, 's')); if (!s) { fail('s', '出発日を選んでください。'); return false; }
      P.dates.push({id:uid(), s:iso(s), n:parseInt(val(f, 'n'), 10) || 1}); P.dates.sort(function(a, b){ return a.s < b.s ? -1 : 1; });
      commit(); render(); return '#poll-add-date';
    }});
}
function pollMerge(t, a){
  var P = pollState(t), name = String(a.name || '').trim().slice(0, 30); if (!name) return false;
  P.answers = P.answers.filter(function(x){ return x.name !== name; });
  P.answers.push({name:name, at:a.at || Date.now(), d:a.d || {}, note:String(a.note || '').slice(0, 200)});
  var m = t.members.filter(function(x){ return x.name === name; })[0], key = m ? m.id : 'v:' + name;
  t.wishes.forEach(function(w){ var on = (a.w || []).indexOf(w.id) >= 0; w.likes = w.likes || {}; if (on) w.likes[key] = true; else delete w.likes[key]; });
  return true;
}
function pollPasteDialog(t){
  openDialog({title:'答えのリンクを貼る', submitLabel:'集計に入れる', focusSel:'#poll-paste',
    body:field('pa-url', '返ってきた答えのリンク（いくつでも。1 行に 1 つ）', '<textarea class="km1-input km1-textarea" id="pa-url" name="url" rows="5" aria-describedby="pa-url-hint"></textarea>', '「#ans=」が入ったリンクです'),
    onSubmit:function(f, fail){
      var codes = (f.elements.url.value.match(/#ans=([A-Za-z0-9_\-]+)/g) || []).map(function(x){ return x.slice(5); });
      if (!codes.length) { fail('url', '答えのリンクが見つかりませんでした。「#ans=」が入ったリンクを貼ってください。'); return false; }
      Promise.all(codes.map(function(c){ return unpackShare(c).catch(function(){ return null; }); })).then(function(list){
        var P = pollState(t), n = 0, other = 0;
        list.forEach(function(o){ if (!o || !o.ans) return; if (o.ans.poll !== P.id) { other++; return; } if (pollMerge(t, o.ans)) n++; });
        commit(); render();
        toast(n ? n + NB + '人の答えを集計に入れました。' + (other ? 'ほかの旅の答えが ' + other + NB + '件ありました。' : '') : 'この旅の答えはありませんでした。', {kind:n ? 'success' : 'warning'});
      });
      return true;
    }});
}
/* 受け取った側：投票の画面 */
function openVote(code){
  ui.view = 'vote'; ui.tripId = null; ui.vote = null; render();
  unpackShare(code).then(function(o){ if (!o || !o.p || !Array.isArray(o.p.dates)) throw new Error('bad'); ui.vote = {p:o.p, ans:null}; })
    .catch(function(){ ui.vote = {error:true}; }).then(function(){ if (ui.view === 'vote') render(); });
}
function renderVote(){
  var v = ui.vote;
  if (!v) return '<div class="main__inner"><p class="empty-row">投票を読み込んでいます…</p></div>';
  if (v.error) return '<div class="main__inner"><div class="km1-alert km1-alert--danger" role="alert"><span class="km1-alert__icon">' + icon('status-error') + '</span><div class="km1-alert__body"><p class="km1-alert__title">投票のリンクを読み込めませんでした</p><p class="km1-alert__text">リンクが途中で切れているかもしれません。送ってくれた人に、もう一度送ってもらいます。</p></div></div></div>';
  var p = v.p, mine = null; try { mine = JSON.parse(localStorage.getItem('tabi-shiori-vote-' + p.id) || 'null'); } catch(e){}
  mine = mine || {name:'', d:{}, w:[], note:''};
  var h = '<div class="main__inner vote"><p class="trip-head__dates">日にちと行きたい所の投票</p><h1 class="vote__title">' + esc(p.title || '旅') + '</h1>' + (p.dest ? '<p class="vote__dest">' + icon('location') + esc(p.dest) + '</p>' : '') +
    '<form class="vote__form" data-form="vote" novalidate>' + field('v-name', 'あなたの名前', '<input class="km1-input" id="v-name" name="name" value="' + esc(mine.name) + '" required aria-describedby="v-name-hint">', 'しおりの参加する人と同じ名前にすると、♡ がその人の印になります', null, true) +
    '<fieldset class="vote__dates"><legend>行ける日</legend>' + p.dates.map(function(x){
      var cur = mine.d[x.id] || '';
      return '<div class="vote__row" role="radiogroup" aria-label="' + esc(pollDateLabel(x)) + '"><span class="vote__date">' + esc(pollDateLabel(x)) + '</span><span class="vote__opts">' + ['o', 't', 'x'].map(function(k){
        return '<label class="vote__opt vote__opt--' + k + '"><input type="radio" name="d_' + esc(x.id) + '" value="' + k + '"' + (cur === k ? ' checked' : '') + '><span>' + VOTE_MARK[k] + ' ' + VOTE_WORD[k] + '</span></label>'; }).join('') + '</span></div>';
    }).join('') + '</fieldset>' +
    (p.wishes && p.wishes.length ? '<fieldset class="vote__wishes"><legend>行きたい所（いくつでも選べます）</legend><div class="find__chips">' + p.wishes.map(function(w){
      return '<label class="fpick"><input type="checkbox" name="w" value="' + esc(w.id) + '"' + (mine.w.indexOf(w.id) >= 0 ? ' checked' : '') + '><span>' + heartIc() + esc(w.n) + '</span></label>'; }).join('') + '</div></fieldset>' : '') +
    field('v-note', 'ひとこと（なくてもよい）', '<input class="km1-input" id="v-note" name="note" value="' + esc(mine.note || '') + '">') +
    '<div class="vote__acts"><button type="submit" class="km1-btn km1-btn--primary">' + icon('share') + '答えのリンクを作る</button></div></form>' +
    '<p class="sec-note">答えはリンクの中に入れて、送ってくれた人に返します。このサイトのサーバーには送りません。この端末には、次に開いたとき用に答えを覚えておきます。</p></div>';
  return h;
}
document.addEventListener('submit', function(e){
  var f = e.target; if (!f.dataset || f.dataset.form !== 'vote') return;
  e.preventDefault();
  var p = ui.vote && ui.vote.p; if (!p) return;
  var name = String(f.elements.name.value || '').trim();
  if (!name) { f.elements.name.setAttribute('aria-invalid', 'true'); $('#v-name-hint').textContent = '名前を入れてください。'; f.elements.name.focus(); return; }
  var d = {}; p.dates.forEach(function(x){ var c = f.querySelector('input[name="d_' + x.id + '"]:checked'); if (c) d[x.id] = c.value; });
  var ans = {poll:p.id, trip:p.trip, name:name.slice(0, 30), at:Date.now(), d:d, w:$$('input[name=w]:checked', f).map(function(x){ return x.value; }), note:String(f.elements.note.value || '').trim().slice(0, 200)};
  try { localStorage.setItem('tabi-shiori-vote-' + p.id, JSON.stringify({name:ans.name, d:d, w:ans.w, note:ans.note})); } catch(err){}
  packShare({app:'tabi-shiori', ans:ans}).then(function(s){
    linkDialog('答えのリンク', 'このリンクを、投票を送ってくれた人に送り返します。開くと、その人の旅に答えが入ります。', shareBase() + '#ans=' + s, '日にちの答え（' + ans.name + '）');
  });
});
/* 幹事が答えのリンクを開いたとき */
function openAnswer(code){
  unpackShare(code).then(function(o){
    var a = o && o.ans; if (!a) throw new Error('bad');
    var t = data.trips.filter(function(x){ return x.poll && x.poll.id === a.poll; })[0];
    if (!t) { toast('この答えの投票を作った旅が、この端末にありません。投票を作った端末で開いてください。', {kind:'warning'}); go('#'); return; }
    pollMerge(t, a); commit(); focusAfter = '#poll-sec'; go('#trip-' + t.id + '-info');
    toast('「' + a.name + '」さんの答えを集計に入れました。', {kind:'success'});
  }).catch(function(){ toast('答えのリンクを読み込めませんでした。', {kind:'danger'}); go('#'); });
}
