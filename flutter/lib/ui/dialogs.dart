// 旅の中の項目を足す・直すダイアログ
import 'package:flutter/material.dart';

import '../data/trip.dart';
import '../state/store.dart';
import 'common.dart';
import 'form.dart';

/// 一覧から消して「元に戻す」を出す
void removeWithUndo(BuildContext context, TripStore store, String tripId, String key, J rec, String label) {
  final t = store.current.trip(tripId);
  if (t == null) return;
  final snap = [for (final x in listOf(t, key)) cloneJ(x)];
  store.editTrip(tripId, (t) => listOf(t, key).removeWhere((x) => x['id'] == rec['id']));
  toast(context, '「$label」を削除しました。', action: '元に戻す', onAction: () => store.editTrip(tripId, (t) => t[key] = snap));
}

List<(String, String)> dayOptions(J t, {int? atLeast}) {
  final maxDay = [tripDays(t), atLeast ?? 1].reduce((a, b) => a > b ? a : b);
  return [for (var d = 1; d <= maxDay; d++) ('$d', '${dayLabel(t, d)}${d > tripDays(t) ? '（日程の外）' : ''}')];
}

Future<void> itemDialog(BuildContext context, TripStore store, J t, {J? it, int day = 1, J? prefill, void Function(J rec)? onAdded}) async {
  final isNew = it == null;
  final v = it ?? <String, dynamic>{'cat': 'sight', 'day': day, 'costUnit': 'person', ...?prefill};
  final value = isNew ? null : v;
  final tid = str(t['id']);
  final hint = switch (v['source']) {
    'claude' => 'Claude の提案から入れた予定です。公式の情報で確かめてから印を付けます。',
    'wikipedia' => 'Wikipedia の候補から入れた予定です。営業日・時刻・料金は公式サイトで確かめてから印を付けます。',
    _ => '確かめた予定には「確認済み」の印が付きます。',
  };
  // 新しい予定の初期値は、dialog の def で渡す
  F d(F f) => F(f.name, f.label, type: f.type, hint: f.hint, required: f.required, options: f.options, def: isNew ? (v[f.name] ?? f.def) : f.def, half: f.half);
  final fields = [
    F('title', '予定の名前', required: true, hint: '例：兼六園を散歩'),
    F('cat', '種類', type: FType.select, options: [for (final c in kCats) (c.id, c.label)], half: true),
    F(
      'day',
      '日',
      type: FType.select,
      options: dayOptions(t, atLeast: intOf(v['day'], 1)),
      half: true,
    ),
    const F('start', '開始', type: FType.time, half: true),
    const F('end', '終了', type: FType.time, half: true),
    F('mode', '移動の手段（移動のとき）', type: FType.select, options: [('', '選ばない'), ...kModes]),
    const F('from', '出発（移動のとき）', half: true),
    const F('to', '到着（移動のとき）', half: true),
    const F('service', '便名・列車名', hint: '例：かがやき 501 号、JL 123 便', half: true),
    const F('seat', '座席', hint: '例：7 号車 5〜7 番 A 席', half: true),
    const F('place', '場所', hint: '例：石川県金沢市兼六町'),
    const F('cost', '費用（円）', type: FType.number, hint: '空なら費用なし', half: true),
    const F('costUnit', '費用の数え方', type: FType.select, options: [('person', '1人あたり'), ('total', '全員でこの額')], half: true),
    const F('url', 'リンク', type: FType.url, hint: '予約ページや地図のリンク。https:// から始まるもの'),
    const F('memo', 'メモ', type: FType.multiline),
    const F('verified', '営業日・時刻・料金・予約を確かめた', type: FType.check),
    F('hours', '確かめた営業時間・定休日', hint: '例：9:00〜17:00（入館 16:30 まで）、月曜休み。$hint'),
    const F('feeNote', '確かめた料金', hint: '例：大人 320円、65 歳以上 無料'),
    F('book', '予約', type: FType.select, options: kBookStatus),
    const F('bookSite', '予約したサイト・会社', half: true),
    const F('bookNo', '予約番号', half: true),
  ].map(d).toList();
  await formDialog(
    context,
    title: isNew ? '予定を追加' : '予定を編集',
    fields: fields,
    value: value,
    validate: (o) {
      final s = minutesOf(o['start']), e = minutesOf(o['end']);
      if (s != null && e != null && e < s) return 'end|終了は開始より後の時刻にしてください。';
      if (str(o['end']).isNotEmpty && s == null) return 'start|終了を入れるときは、開始も入れてください。';
      return null;
    },
    onSave: (rec, isNew) {
      rec['day'] = intOf(rec['day'], 1);
      if (rec['cat'] == 'move' && str(rec['from']).isEmpty) rec['from'] = placeBefore(t, rec['day'] as int, str(rec['start']), str(rec['id']));
      if (rec['verified'] == true && str(rec['verifiedAt']).isEmpty) rec['verifiedAt'] = iso(today());
      if (rec['verified'] != true) rec['verifiedAt'] = '';
      if (isNew) {
        for (final k in ['source']) {
          if (prefill?[k] != null) rec[k] = prefill![k];
        }
      }
      store.editTrip(tid, (t) {
        if (isNew) listOf(t, 'items').add(rec);
      });
      if (isNew) onAdded?.call(rec);
    },
    deleteLabel: 'この予定を削除',
    onDelete: () => removeWithUndo(context, store, tid, 'items', v, str(v['title'])),
    extraLabel: 'この予定を複製',
    onExtra: () {
      final c = cloneJ(v)..['id'] = uid();
      store.editTrip(tid, (t) => listOf(t, 'items').add(c));
      toast(context, '「${v['title']}」を複製しました。日や時刻を直します。');
    },
  );
}

Future<void> memberDialog(BuildContext context, TripStore store, J t, [J? m]) => formDialog(
  context,
  title: m == null ? '参加する人を追加' : '参加する人を編集',
  value: m,
  fields: const [
    F('name', '名前', required: true, hint: 'ニックネームでもかまいません'),
    F('role', '役割', hint: '例：幹事、会計、写真係'),
    F('note', 'ひとこと', hint: 'しおりに載ります。例：寝坊しないこと'),
  ],
  onSave: (r, isNew) => store.editTrip(str(t['id']), (t) {
    if (isNew) listOf(t, 'members').add(r);
  }),
  deleteLabel: 'この人を外す',
  onDelete: m == null ? null : () => removeWithUndo(context, store, str(t['id']), 'members', m, str(m['name'])),
);

Future<void> stayDialog(BuildContext context, TripStore store, J t, [J? s]) {
  final days = [for (var d = 1; d <= tripDays(t); d++) ('$d', '${dayLabel(t, d)}の夜')];
  return formDialog(
    context,
    title: s == null ? '宿を追加' : '宿を編集',
    value: s,
    fields: [
      const F('name', '宿の名前', required: true, hint: '例：ホテル金沢駅前'),
      F('day', '泊まり始める日', type: FType.select, options: days, def: '1', half: true),
      F('nights', '泊まる数', type: FType.select, options: [for (var n = 1; n <= 7; n++) ('$n', '$n 泊')], def: '1', half: true),
      const F('checkin', 'チェックイン', type: FType.time, half: true),
      const F('checkout', 'チェックアウト', type: FType.time, half: true),
      const F('address', '住所'),
      const F('phone', '電話番号', type: FType.tel),
      const F('breakfast', '朝食つき（次の日の朝）', type: FType.check),
      const F('dinner', '夕食つき', type: FType.check),
      const F('book', '予約', type: FType.select, options: kBookStatus, def: 'done'),
      const F('bookSite', '予約したサイト・会社', half: true),
      const F('bookNo', '予約番号', half: true),
      const F('rooms', '部屋割り', type: FType.multiline, hint: '例：301 号室　あや・みお'),
      const F('memo', 'メモ', type: FType.multiline, hint: '例：朝食は 7:00〜9:00、大浴場は 23:00 まで'),
    ],
    onSave: (r, isNew) {
      r['day'] = intOf(r['day'], 1);
      r['nights'] = intOf(r['nights'], 1);
      store.editTrip(str(t['id']), (t) {
        if (isNew) listOf(t, 'stays').add(r);
      });
    },
    deleteLabel: 'この宿を削除',
    onDelete: s == null ? null : () => removeWithUndo(context, store, str(t['id']), 'stays', s, str(s['name'])),
  );
}

Future<void> wishDialog(BuildContext context, TripStore store, J t, [J? w]) => formDialog(
  context,
  title: w == null ? '行きたい所を追加' : '行きたい所を編集',
  value: w,
  fields: const [
    F('name', '場所の名前', required: true, hint: '例：金沢港クルーズターミナル'),
    F('place', 'あたり・住所', hint: '例：金沢駅からバスで 20 分'),
    F('note', 'メモ', hint: '例：夕方がきれい。休館日は月曜'),
    F('url', 'リンク', type: FType.url, hint: 'https:// から始まるもの'),
    F('rainy', '雨の日も行ける（屋内など）', type: FType.check),
  ],
  onSave: (r, isNew) => store.editTrip(str(t['id']), (t) {
    if (isNew) listOf(t, 'wishes').add(r);
  }),
  deleteLabel: 'この場所を削除',
  onDelete: w == null ? null : () => removeWithUndo(context, store, str(t['id']), 'wishes', w, str(w['name'])),
  extraLabel: '日程に入れる',
  onExtra: w == null
      ? null
      : () => itemDialog(
          context,
          store,
          t,
          prefill: {'title': w['name'], 'place': w['place'], 'memo': w['note'], 'url': w['url'], 'cat': 'sight', 'source': w['source'] ?? ''},
          onAdded: (rec) => store.editTrip(str(t['id']), (t) {
            final x = findById(listOf(t, 'wishes'), w['id']);
            if (x != null) x['day'] = rec['day'];
            if (w['lat'] != null) {
              rec['lat'] = w['lat'];
              rec['lng'] = w['lng'];
            }
          }),
        ),
);

Future<void> souvDialog(BuildContext context, TripStore store, J t, [J? x]) => formDialog(
  context,
  title: x == null ? 'お土産を追加' : 'お土産を編集',
  value: x,
  fields: const [
    F('to', '誰に', hint: '例：家族、バイト先'),
    F('what', '何を', required: true, hint: '例：きんつば'),
    F('budget', '予算（円）', type: FType.number),
    F('done', '買った', type: FType.check),
  ],
  onSave: (r, isNew) => store.editTrip(str(t['id']), (t) {
    if (isNew) listOf(t, 'souvenirs').add(r);
  }),
  deleteLabel: 'このお土産を削除',
  onDelete: x == null ? null : () => removeWithUndo(context, store, str(t['id']), 'souvenirs', x, '${str(x['to']).isEmpty ? '' : '${x['to']}：'}${x['what']}'),
);

Future<void> packDialog(BuildContext context, TripStore store, J t, J p) {
  final per = packPer(t);
  return formDialog(
    context,
    title: '持ち物を編集',
    value: {...p, 'share': '${p['share'] == true}'},
    fields: [
      const F('name', '持ち物の名前', required: true),
      F('group', '分類', type: FType.select, options: [for (final g in packGroups(t)) (g, g)]),
      F('share', '持ち方', type: FType.select, options: const [('false', '各自で持つ（人ごとに準備の印を付ける）'), ('true', 'みんなで 1 つ（担当が持つ）')], show: per),
      per ? F('owner', '担当', type: FType.select, options: [('', '決めていない'), for (final n in memberNames(t)) (n, n)], hint: '「みんなで 1 つ」の物を誰が持つか') : const F('owner', '担当', hint: 'みんなで使う物を誰が持つか。例：けい'),
      const F('must', '必ず持つもの（しおりで ★ が付きます）', type: FType.check),
      F('done', per ? '準備した（「みんなで 1 つ」の物）' : '準備した', type: FType.check),
    ],
    onSave: (r, _) => store.editTrip(str(t['id']), (t) {
      final x = findById(listOf(t, 'packing'), p['id']);
      if (x == null) return;
      final share = r['share'] == 'true';
      x
        ..['name'] = r['name']
        ..['group'] = r['group']
        ..['owner'] = (!share && per) ? '' : r['owner']
        ..['must'] = r['must']
        ..['done'] = r['done']
        ..['share'] = per ? share : x['share'];
    }),
    deleteLabel: 'この持ち物を削除',
    onDelete: () => removeWithUndo(context, store, str(t['id']), 'packing', p, str(p['name'])),
  );
}

Future<void> simpleListDialog(
  BuildContext context,
  TripStore store,
  J t,
  String key, {
  J? x,
  required String addTitle,
  required String editTitle,
  required List<F> fields,
  required String deleteLabel,
  required String Function(J) labelOf,
}) => formDialog(
  context,
  title: x == null ? addTitle : editTitle,
  value: x,
  fields: fields,
  onSave: (r, isNew) => store.editTrip(str(t['id']), (t) {
    if (isNew) listOf(t, key).add(r);
  }),
  deleteLabel: deleteLabel,
  onDelete: x == null ? null : () => removeWithUndo(context, store, str(t['id']), key, x, labelOf(x)),
);

Future<void> ruleDialog(BuildContext c, TripStore s, J t, [J? x]) => simpleListDialog(
  c,
  s,
  t,
  'rules',
  x: x,
  addTitle: 'きまりを追加',
  editTitle: 'きまりを編集',
  deleteLabel: 'このきまりを削除',
  labelOf: (x) => str(x['text']),
  fields: const [F('text', 'きまり', required: true, hint: '例：集合時刻の 5 分前に集まる')],
);

Future<void> troubleDialog(BuildContext c, TripStore s, J t, [J? x]) => simpleListDialog(
  c,
  s,
  t,
  'troubles',
  x: x,
  addTitle: '困ったときの場面を追加',
  editTitle: '困ったときの場面を編集',
  deleteLabel: 'この場面を削除',
  labelOf: (x) => str(x['case']),
  fields: const [
    F('case', '場面', required: true, hint: '例：はぐれたとき'),
    F('action', 'どうするか', type: FType.multiline, hint: '例：最後にいた場所から動かず、グループに連絡する'),
  ],
);

Future<void> contactDialog(BuildContext c, TripStore s, J t, [J? x]) => simpleListDialog(
  c,
  s,
  t,
  'contacts',
  x: x,
  addTitle: '連絡先を追加',
  editTitle: '連絡先を編集',
  deleteLabel: 'この連絡先を削除',
  labelOf: (x) => str(x['name']),
  fields: const [
    F('name', '名前', required: true, hint: '例：宿泊先のホテル、緊急のとき（家族）'),
    F('phone', '電話番号', type: FType.tel),
    F('note', 'メモ', hint: '例：チェックインは 15:00 から'),
  ],
);

Future<void> noteDialog(BuildContext c, TripStore s, J t, [J? x]) => simpleListDialog(
  c,
  s,
  t,
  'notes',
  x: x,
  addTitle: 'メモを追加',
  editTitle: 'メモを編集',
  deleteLabel: 'このメモを削除',
  labelOf: (x) => str(x['title']),
  fields: const [
    F('title', '題名', required: true, hint: '例：服装の目安'),
    F('body', '中身', type: FType.multiline),
  ],
);

Future<void> expenseDialog(BuildContext c, TripStore s, J t, [J? x]) => simpleListDialog(
  c,
  s,
  t,
  'expenses',
  x: x,
  addTitle: '費用を追加',
  editTitle: '費用を編集',
  deleteLabel: 'この費用を削除',
  labelOf: (x) => str(x['name']),
  fields: [
    const F('name', '内容', required: true, hint: '例：市内のバス、お土産代'),
    F('cat', '種類', type: FType.select, options: [for (final c in kCats) (c.id, c.label)], def: 'other', half: true),
    const F('amount', '金額（円）', type: FType.number, required: true, half: true),
    const F('unit', '数え方', type: FType.select, options: [('person', '1人あたり'), ('total', '全員でこの額')]),
  ],
);

Future<void> dayTitleDialog(BuildContext context, TripStore store, J t, int d) => formDialog(
  context,
  title: '$d日目の題名',
  value: {'dtitle': str((t['dayTitles'] as Map)['$d'])},
  fields: const [F('dtitle', '題名', hint: '例：金沢の街を歩く。空にすると題名なしになります。しおりの「日ごとの流れ」にも載ります。')],
  onSave: (r, _) => store.editTrip(str(t['id']), (t) {
    final m = t['dayTitles'] as Map;
    if (str(r['dtitle']).isEmpty) {
      m.remove('$d');
    } else {
      m['$d'] = r['dtitle'];
    }
  }),
);

/// 立て替え: 払った人と、割る人を選ぶ
Future<void> payDialog(BuildContext context, TripStore store, J t, [J? p]) => showDialog(
  context: context,
  builder: (_) => _PayDialog(store: store, t: t, p: p),
);

class _PayDialog extends StatefulWidget {
  const _PayDialog({required this.store, required this.t, this.p});
  final TripStore store;
  final J t;
  final J? p;
  @override
  State<_PayDialog> createState() => _PayDialogState();
}

class _PayDialogState extends State<_PayDialog> {
  late final title = TextEditingController(text: str(widget.p?['title']));
  late final amount = TextEditingController(text: widget.p == null ? '' : str(widget.p!['amount']));
  late String payer = str(widget.p?['payer'] ?? (listOf(widget.t, 'members').firstOrNull?['id']));
  late final Set<String> among = {
    if (widget.p == null || (widget.p!['among'] as List? ?? []).isEmpty)
      for (final m in listOf(widget.t, 'members')) str(m['id'])
    else
      for (final x in widget.p!['among'] as List) str(x),
  };
  String? eTitle, eAmount, eAmong;

  void _save() {
    final a = parseAmount(amount.text);
    setState(() {
      eTitle = title.text.trim().isEmpty ? '内容を入力してください。' : null;
      eAmount = (a == null || a == 0) ? '金額を数字で入力してください（例：27000）。' : null;
      eAmong = among.isEmpty ? '割る人を 1 人以上選んでください。' : null;
    });
    if (eTitle != null || eAmount != null || eAmong != null) return;
    final members = listOf(widget.t, 'members');
    final rec = widget.p ?? <String, dynamic>{'id': uid()};
    rec.addAll({'title': title.text.trim(), 'amount': a, 'payer': payer, 'among': among.length == members.length ? <String>[] : among.toList()});
    widget.store.editTrip(str(widget.t['id']), (t) {
      if (widget.p == null) listOf(t, 'payments').add(rec);
    });
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final members = listOf(widget.t, 'members');
    return AlertDialog(
      title: Text(widget.p == null ? '立て替えを記録' : '立て替えを編集'),
      content: SizedBox(
        width: Km1Size.dialogWidth,
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              LabeledField(
                label: '内容',
                hint: '例：宿代（2 泊分）',
                required: true,
                child: TextField(
                  controller: title,
                  decoration: InputDecoration(errorText: eTitle),
                ),
              ),
              const SizedBox(height: Km1Space.md),
              LabeledField(
                label: '金額（円）',
                required: true,
                child: TextField(
                  controller: amount,
                  keyboardType: TextInputType.number,
                  decoration: InputDecoration(errorText: eAmount),
                ),
              ),
              const SizedBox(height: Km1Space.md),
              LabeledField(
                label: '払った人',
                child: DropdownButtonFormField<String>(
                  icon: const Km1BIcon(Km1BIconName.chevronDown, size: Km1Size.iconSm),
                  initialValue: payer,
                  items: [for (final m in members) DropdownMenuItem(value: str(m['id']), child: Text(str(m['name'])))],
                  onChanged: (v) => setState(() => payer = v ?? payer),
                ),
              ),
              const SizedBox(height: Km1Space.md),
              LabeledField(
                label: '割る人',
                hint: eAmong ?? '払った人も、割る人に入れるとその分を負担します。',
                child: Wrap(
                  children: [
                    for (final m in members)
                      SizedBox(
                        width: 160,
                        child: CheckboxListTile(
                          contentPadding: EdgeInsets.zero,
                          controlAffinity: ListTileControlAffinity.leading,
                          value: among.contains(str(m['id'])),
                          title: Text(str(m['name'])),
                          onChanged: (v) => setState(() => v == true ? among.add(str(m['id'])) : among.remove(str(m['id']))),
                        ),
                      ),
                  ],
                ),
              ),
              if (widget.p != null)
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: TextButton(
                    style: TextButton.styleFrom(foregroundColor: context.km1.dangerInk),
                    onPressed: () {
                      Navigator.pop(context);
                      removeWithUndo(context, widget.store, str(widget.t['id']), 'payments', widget.p!, str(widget.p!['title']));
                    },
                    child: const Text('この記録を削除'),
                  ),
                ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('キャンセル')),
        FilledButton(onPressed: _save, child: Text(widget.p == null ? '記録' : '保存')),
      ],
    );
  }
}
