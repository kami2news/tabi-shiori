/* ---------- 項目を足す・直すダイアログ（共通の形）---------- */
/* fields: [{name, label, type:'text'|'time'|'tel'|'url'|'number'|'textarea'|'select'|'check', hint, required, options:[[value,label]], wide}] */
function formDialog(o){
  var v = o.value || {}, isNew = !o.value;
  var ctl = function(f){
    var id = 'g-' + f.name, cur = v[f.name] == null ? (f.def == null ? '' : f.def) : v[f.name];
    var desc = ' aria-describedby="' + id + '-hint"';
    if (f.type === 'textarea') return '<textarea class="km1-input km1-textarea" id="' + id + '" name="' + f.name + '" rows="' + (f.rows || 4) + '"' + desc + '>' + esc(cur) + '</textarea>';
    if (f.type === 'select') return '<select class="km1-select" id="' + id + '" name="' + f.name + '">' + f.options.map(function(op){ return '<option value="' + esc(op[0]) + '"' + (String(cur) === String(op[0]) ? ' selected' : '') + '>' + esc(op[1]) + '</option>'; }).join('') + '</select>';
    var type = f.type === 'number' ? 'text" inputmode="numeric' : (f.type || 'text');
    return '<input type="' + type + '" class="km1-input' + (f.type === 'number' ? ' num' : '') + '" id="' + id + '" name="' + f.name + '" value="' + esc(cur) + '"' + desc + '>';
  };
  var body = '', row = [];
  var flush = function(){ if (row.length) { body += '<div class="frow">' + row.join('') + '</div>'; row = []; } };
  o.fields.forEach(function(f){
    if (f.type === 'check') { flush(); body += '<label class="km1-check"><input type="checkbox" class="km1-check__box" name="' + f.name + '"' + (v[f.name] ? ' checked' : '') + '><span>' + f.label + '</span></label>'; return; }
    var html = field('g-' + f.name, f.label, ctl(f), f.hint || '', null, f.required);
    if (f.half) row.push(html); else { flush(); body += html; }
  });
  flush();
  openDialog({
    title: (isNew ? o.addTitle : o.editTitle), submitLabel: isNew ? '追加' : '保存', deleteLabel: o.deleteLabel,
    focusSel: isNew ? o.addFocus : (o.editFocus || null), body: body, extra: o.extra && !isNew ? o.extra : null,
    onDelete: isNew || !o.onDelete ? null : o.onDelete,
    onSubmit: function(f, fail){
      var out = {}, bad = false;
      o.fields.forEach(function(fd){
        var el = f.elements[fd.name]; if (!el) return;
        if (fd.type === 'check') { out[fd.name] = el.checked; return; }
        var x = fd.type === 'textarea' ? el.value.replace(/\s+$/, '') : String(el.value || '').trim();
        if (fd.type === 'number') { var n = parseAmount(x); if (isNaN(n)) { fail(fd.name, fd.label + 'は数字だけで入力してください。'); bad = true; return; } x = n; }
        if (fd.required && !x) { fail(fd.name, fd.label + 'を入力してください。'); bad = true; return; }
        out[fd.name] = x;
      });
      if (bad) return false;
      if (o.validate) { var m = o.validate(out); if (m) { fail(m[0], m[1]); return false; } }
      var rec = isNew ? {id:uid()} : o.value;
      Object.assign(rec, out);
      o.onSave(rec, isNew);
      commit(); render();
      return o.focusOf ? o.focusOf(rec) : null;
    }
  });
}
/* 一覧から消して「元に戻す」を出す */
function removeWithUndo(t, key, rec, label, focusSel){
  var snap = clone(t[key]);
  t[key] = t[key].filter(function(x){ return x.id !== rec.id; });
  commit(); focusAfter = focusSel; render();
  toast('「' + label + '」を削除しました。', {action:'元に戻す', onAction:function(){ t[key] = snap; commit(); render(); }});
}

function memberDialog(t, m){
  formDialog({value:m, addTitle:'参加する人を追加', editTitle:'参加する人を編集', deleteLabel:'この人を外す', addFocus:'#add-member',
    fields:[{name:'name', label:'名前', required:true, hint:'ニックネームでもかまいません'}, {name:'role', label:'役割', hint:'例：幹事、会計、写真係'}, {name:'note', label:'ひとこと', hint:'しおりに載ります。例：寝坊しないこと'}],
    onSave:function(r, isNew){ if (isNew) t.members.push(r); }, focusOf:function(r){ return '#member-' + r.id; },
    onDelete:function(){ removeWithUndo(t, 'members', m, m.name, '#add-member'); }});
}
function stayDialog(t, s){
  var dayOpts = []; for (var d = 1; d <= Math.max(1, t.days); d++) dayOpts.push([d, dayLabel(t, d) + 'の夜']);
  formDialog({value:s, addTitle:'宿を追加', editTitle:'宿を編集', deleteLabel:'この宿を削除', addFocus:'#add-stay',
    fields:[{name:'name', label:'宿の名前', required:true, hint:'例：ホテル金沢駅前'},
      {name:'day', label:'泊まり始める日', type:'select', options:dayOpts, def:1, half:true}, {name:'nights', label:'泊まる数', type:'select', options:[1,2,3,4,5,6,7].map(function(n){ return [n, n + ' 泊']; }), def:1, half:true},
      {name:'checkin', label:'チェックイン', type:'time', half:true}, {name:'checkout', label:'チェックアウト', type:'time', half:true},
      {name:'address', label:'住所'}, {name:'phone', label:'電話番号', type:'tel'},
      {name:'breakfast', label:'朝食つき（次の日の朝）', type:'check'}, {name:'dinner', label:'夕食つき', type:'check'},
      {name:'rooms', label:'部屋割り', type:'textarea', rows:3, hint:'例：301 号室　あや・みお'}, {name:'memo', label:'メモ', type:'textarea', rows:3, hint:'例：朝食は 7:00〜9:00、大浴場は 23:00 まで'}],
    onSave:function(r, isNew){ r.day = parseInt(r.day, 10) || 1; r.nights = parseInt(r.nights, 10) || 1; if (isNew) t.stays.push(r); }, focusOf:function(r){ return '#stay-' + r.id; },
    onDelete:function(){ removeWithUndo(t, 'stays', s, s.name, '#add-stay'); }});
}
function wishDialog(t, w){
  formDialog({value:w, addTitle:'行きたい所を追加', editTitle:'行きたい所を編集', deleteLabel:'この場所を削除', addFocus:'#add-wish',
    fields:[{name:'name', label:'場所の名前', required:true, hint:'例：金沢港クルーズターミナル'}, {name:'place', label:'あたり・住所', hint:'例：金沢駅からバスで 20 分'},
      {name:'note', label:'メモ', hint:'例：夕方がきれい。休館日は月曜'}, {name:'url', label:'リンク', type:'url', hint:'https:// から始まるもの'}, {name:'rainy', label:'雨の日も行ける（屋内など）', type:'check'}],
    validate:function(r){ return r.url && !safeUrl(r.url) ? ['url', 'https:// から始まるリンクを入力してください。'] : null; },
    extra: w ? {label:'日程に入れる', icon:'calendar', fn:function(){
      itemDialog(t, null, 1, {title:w.name, place:w.place, memo:w.note, url:w.url, cat:'sight'}, function(rec){ w.day = rec.day; });
    }} : null,
    onSave:function(r, isNew){ if (isNew) t.wishes.push(r); }, focusOf:function(r){ return '#wish-' + r.id; },
    onDelete:function(){ removeWithUndo(t, 'wishes', w, w.name, '#add-wish'); }});
}
function souvDialog(t, x){
  formDialog({value:x, addTitle:'お土産を追加', editTitle:'お土産を編集', deleteLabel:'このお土産を削除', addFocus:'#add-souv',
    fields:[{name:'to', label:'誰に', hint:'例：家族、バイト先'}, {name:'what', label:'何を', required:true, hint:'例：きんつば'}, {name:'budget', label:'予算（円）', type:'number'}, {name:'done', label:'買った', type:'check'}],
    onSave:function(r, isNew){ if (isNew) t.souvenirs.push(r); }, focusOf:function(r){ return '#souv-' + r.id; },
    onDelete:function(){ removeWithUndo(t, 'souvenirs', x, (x.to ? x.to + '：' : '') + x.what, '#add-souv'); }});
}
function packDialog(t, p){
  formDialog({value:p, editTitle:'持ち物を編集', deleteLabel:'この持ち物を削除',
    fields:[{name:'name', label:'持ち物の名前', required:true}, {name:'group', label:'分類', type:'select', options:packGroups(t).map(function(g){ return [g, g]; })},
      {name:'owner', label:'担当', hint:'みんなで使う物を誰が持つか。例：けい'}, {name:'must', label:'必ず持つもの（しおりで ★ が付きます）', type:'check'}, {name:'done', label:'準備した', type:'check'}],
    onSave:function(){}, focusOf:function(r){ return '#pack-' + r.id; },
    onDelete:function(){ removeWithUndo(t, 'packing', p, p.name, '#pack-name'); }});
}
function ruleDialog(t, r){
  formDialog({value:r, addTitle:'きまりを追加', editTitle:'きまりを編集', deleteLabel:'このきまりを削除', addFocus:'#add-rule',
    fields:[{name:'text', label:'きまり', required:true, hint:'例：集合時刻の 5 分前に集まる'}],
    onSave:function(x, isNew){ if (isNew) t.rules.push(x); }, focusOf:function(x){ return '#rule-' + x.id; },
    onDelete:function(){ removeWithUndo(t, 'rules', r, r.text, '#add-rule'); }});
}
function troubleDialog(t, x){
  formDialog({value:x, addTitle:'困ったときの場面を追加', editTitle:'困ったときの場面を編集', deleteLabel:'この場面を削除', addFocus:'#add-trouble',
    fields:[{name:'case', label:'場面', required:true, hint:'例：はぐれたとき'}, {name:'action', label:'どうするか', type:'textarea', rows:3, hint:'例：最後にいた場所から動かず、グループに連絡する。つながらなければ 17:00 に金沢駅の鼓門の下へ'}],
    onSave:function(r, isNew){ if (isNew) t.troubles.push(r); }, focusOf:function(r){ return '#trouble-' + r.id; },
    onDelete:function(){ removeWithUndo(t, 'troubles', x, x.case, '#add-trouble'); }});
}
function dayTitleDialog(t, d){
  openDialog({title:d + '日目の題名', submitLabel:'保存', focusSel:'#day-title-' + d,
    body:field('g-dtitle', '題名', '<input class="km1-input" id="g-dtitle" name="dtitle" value="' + esc(t.dayTitles[d] || '') + '" aria-describedby="g-dtitle-hint">', '例：金沢の街を歩く。空にすると題名なしになります。しおりの「日ごとの流れ」にも載ります。'),
    onSubmit:function(f){ var v = val(f, 'dtitle'); if (v) t.dayTitles[d] = v; else delete t.dayTitles[d]; commit(); render(); return '#day-title-' + d; }});
}

/* 見本 */
function sampleTrip(){
  var t0 = today(), s = addDays(t0, 21);
  while (s.getDay() !== 5) s = addDays(s, 1);
  var I = function(day, start, end, c, title, extra){ return Object.assign({id:uid(), day:day, start:start, end:end, cat:c, title:title, place:'', cost:0, costUnit:'person', url:'', memo:''}, extra || {}); };
  var P = function(g, n, o){ return Object.assign({id:uid(), group:g, name:n, done:false}, o || {}); };
  var M = function(n, r, note){ return {id:uid(), name:n, role:r, note:note}; };
  return normalizeTrip({
    id:uid(), title:'金沢 2泊3日', destination:'石川県金沢市', start:iso(s), days:3,
    members:[M('あや', '幹事', '時間の管理はまかせて'), M('けい', '会計', '立て替えはその日のうちに精算'), M('みお', '写真係', '朝が弱いので起こしてください')],
    theme:'冬の北陸で、おいしいものと古い町並みを歩く', cover:'brand', budgetLimit:80000, createdAt:Date.now(),
    meet:{time:'07:30', place:'東京駅 北陸新幹線の改札前'}, disband:{time:'17:40', place:'東京駅'},
    dayTitles:{1:'金沢へ。兼六園と美術館', 2:'茶屋街と武家屋敷を歩く', 3:'お土産を買って帰る'},
    items:[
      I(1,'08:00','10:40','move','北陸新幹線で金沢へ',{mode:'shinkansen', service:'かがやき', seat:'指定席（号車は予約後に記入）', from:'東京', to:'金沢', cost:14500, memo:'金額は目安。予約したら直す'}),
      I(1,'11:00','12:00','food','近江町市場で海鮮丼',{place:'近江町市場', cost:3000}),
      I(1,'13:00','15:00','sight','兼六園を散歩',{place:'兼六園'}),
      I(1,'15:30','17:00','sight','金沢21世紀美術館',{place:'金沢21世紀美術館'}),
      I(1,'18:00','','stay','ホテルにチェックイン',{place:'金沢駅の近く', cost:9000}),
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
      I(3,'13:00','','shop','金沢駅でお土産',{place:'金沢駅', cost:3000}),
      I(3,'15:00','17:40','move','北陸新幹線で東京へ',{mode:'shinkansen', service:'かがやき', from:'金沢', to:'東京', cost:14500})
    ],
    stays:[{id:uid(), name:'金沢駅近くのホテル', day:1, nights:2, checkin:'15:00', checkout:'10:00', address:'', phone:'', rooms:'和室 1 部屋（3 人）', memo:'大浴場あり', breakfast:true}],
    wishes:[{id:uid(), name:'金沢港クルーズターミナル', place:'金沢駅からバス', note:'夕方の海がきれい', rainy:true}, {id:uid(), name:'石川県立図書館', place:'小立野', note:'建物を見に行きたい', rainy:true}, {id:uid(), name:'主計町茶屋街', place:'浅野川沿い', note:'夜の景色'}],
    packing:[P('貴重品','財布',{done:true, must:true}), P('貴重品','健康保険証',{must:true}), P('貴重品','新幹線のきっぷ',{must:true}), P('電子機器','スマートフォン',{done:true, must:true}), P('電子機器','充電器'), P('電子機器','モバイルバッテリー',{owner:'けい'}),
      P('衣類','着替え 2 日分'), P('衣類','厚手の上着'), P('衣類','歩きやすい靴'), P('洗面・衛生','歯ブラシ'), P('洗面・衛生','常備薬'), P('その他','折りたたみ傘',{done:true}), P('その他','カメラ',{owner:'みお'})],
    souvenirs:[{id:uid(), to:'家族', what:'きんつば', budget:1500, done:false}, {id:uid(), to:'バイト先', what:'個包装のお菓子', budget:2000, done:false}],
    expenses:[{id:uid(), name:'市内のバス', cat:'move', amount:1200, unit:'person'}, {id:uid(), name:'お土産代', cat:'shop', amount:5000, unit:'person'}],
    rules:RULE_PRESET.map(function(x){ return {id:uid(), text:x}; }),
    troubles:[{id:uid(), case:'遅れそうなとき', action:'わかった時点でグループに連絡する。新幹線に間に合わないときは次の列車で追いかける'}, {id:uid(), case:'はぐれたとき', action:'その場から動かずにグループに連絡する'}, {id:uid(), case:'体調が悪くなったとき', action:'がまんせずに幹事に言う'}, {id:uid(), case:'忘れ物・落とし物をしたとき', action:''}],
    contacts:[{id:uid(), name:'宿泊先のホテル', phone:'', note:'チェックインは 15:00 から'}],
    notes:[{id:uid(), title:'服装の目安', body:'12 月の金沢は雨や雪の日が多い。防水の靴と厚手の上着。'}, {id:uid(), title:'雨の日の予定', body:'兼六園は短めにして、21世紀美術館と鈴木大拙館を長めにする。'}]
  });
}
