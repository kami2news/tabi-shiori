// タブの中身（予算・予約と宿・きまりとメモ・基本情報）
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../data/trip.dart';
import '../state/store.dart';
import 'common.dart';
import 'dialogs.dart';
import 'form.dart';

// ---------------------------------------------------------------------------
// 予算
// ---------------------------------------------------------------------------

class BudgetPanel extends StatelessWidget {
  const BudgetPanel({super.key, required this.t, required this.store});
  final J t;
  final TripStore store;

  @override
  Widget build(BuildContext context) {
    final c = context.km1;
    final b = budget(t);
    final lim = numOf(t['budgetLimit']);
    num maxCat = 0;
    for (final v in b.byCat.values) {
      if (v > maxCat) maxCat = v;
    }
    final withCost = sortByDay(listOf(t, 'items').where((it) => numOf(it['cost']) != 0).toList());
    final ex = listOf(t, 'expenses');
    return PageBody(
      children: [
        Padding(
          padding: const EdgeInsets.only(bottom: Km1Space.xxxl),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (lim > 0)
                Km1Readout(
                  label: '1人あたりの費用',
                  value: b.per.toDouble(),
                  unit: '円',
                  max: lim.toDouble(),
                  limitText: '上限 ${yen(lim)}',
                  valueText: '${yen(b.per)} / ${yen(lim)}',
                  items: [
                    Km1ReadoutItem('全員分（${b.n}$kNbsp人）', yen(b.total)),
                    Km1ReadoutItem(b.per > lim ? '超過' : '残り', yen((lim - b.per).abs()), danger: b.per > lim),
                  ],
                )
              else
                Row(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Expanded(
                      child: Km1FigLike(label: '費用の合計（${b.n}$kNbsp人分）', value: b.total, big: true),
                    ),
                    Expanded(
                      child: Km1FigLike(label: '1人あたり', value: b.per),
                    ),
                  ],
                ),
              if (listOf(t, 'members').isEmpty) const Note('参加する人が入っていないため、1 人として計算しています。人数は「基本情報」で入れます。'),
              const SizedBox(height: Km1Space.lg),
              Row(
                children: [
                  Expanded(
                    child: Text(lim > 0 ? '予算の上限：1人あたり ${yen(lim)}' : '予算の上限は決めていません', style: Km1Text.body1.copyWith(color: c.ink)),
                  ),
                  OutlinedButton(
                    onPressed: () => formDialog(
                      context,
                      title: '予算の上限',
                      value: {'budgetLimit': lim},
                      fields: const [F('budgetLimit', '予算の上限（1人あたり・円）', type: FType.number, hint: '上限を入れると、1 人あたりの費用を目盛りで見られます。空にすると上限なしになります。')],
                      onSave: (r, _) => store.editTrip(str(t['id']), (t) => t['budgetLimit'] = r['budgetLimit']),
                    ),
                    child: Text(lim > 0 ? '上限を変える' : '上限を決める'),
                  ),
                ],
              ),
            ],
          ),
        ),
        Sec(
          head: const SecHead('種類ごとの費用'),
          children: [
            if (b.total == 0)
              const EmptyRow('費用はまだありません。予定に費用を入れるか、下の「費用を追加」から入れます。')
            else
              for (final k in kCats.where((k) => (b.byCat[k.id] ?? 0) != 0))
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: Km1Space.xs),
                  child: Row(
                    children: [
                      SizedBox(
                        width: 96,
                        child: Row(
                          children: [
                            CatMark(k.id),
                            const SizedBox(width: Km1Space.sm),
                            Text(k.label, style: Km1Text.body1.copyWith(color: c.ink)),
                          ],
                        ),
                      ),
                      Expanded(
                        child: LayoutBuilder(
                          builder: (_, cs) => Align(
                            alignment: AlignmentDirectional.centerStart,
                            child: SizedBox(
                              width: cs.maxWidth * (b.byCat[k.id]! / (maxCat == 0 ? 1 : maxCat)),
                              height: 12,
                              child: CustomPaint(
                                painter: Km1PatternPainter(color: catColor(k.color), pattern: patternOf(k.pattern), background: c.surface),
                              ),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: Km1Space.sm),
                      SizedBox(
                        width: 96,
                        child: Text(
                          yen(b.byCat[k.id]!),
                          textAlign: TextAlign.end,
                          style: Km1Text.body1.copyWith(color: c.ink, fontFeatures: const [FontFeature.tabularFigures()]),
                        ),
                      ),
                    ],
                  ),
                ),
          ],
        ),
        Sec(
          head: SecHead('予定に入れた費用', count: '${withCost.length}$kNbsp件'),
          children: [
            if (withCost.isEmpty)
              const EmptyRow('費用を入れた予定はまだありません。')
            else
              Divided([
                for (final it in withCost)
                  Km1ListItem(
                    category: catColor(catOf(it['cat']).color),
                    title: str(it['title']),
                    description: '${intOf(it['day'], 1)}日目${str(it['start']).isEmpty ? '' : ' ${tm(it['start'])}'} · ${costLabel(numOf(it['cost']), it['costUnit'])}',
                    meta: yen(itemCostTotal(t, it)),
                    onTap: () => itemDialog(context, store, t, it: it),
                  ),
              ]),
          ],
        ),
        Sec(
          head: SecHead('そのほかの費用', count: '${ex.length}$kNbsp件', actions: [addButton('費用を追加', () => expenseDialog(context, store, t))]),
          children: [
            if (ex.isEmpty)
              const EmptyRow('現地での交通費やお土産代など、予定に入らない費用をここに入れます。')
            else
              Divided([
                for (final x in ex)
                  Km1ListItem(
                    category: catColor(catOf(x['cat']).color),
                    title: str(x['name']),
                    description: '${catOf(x['cat']).label} · ${costLabel(numOf(x['amount']), x['unit'])}',
                    meta: yen(numOf(x['amount']) * (x['unit'] == 'total' ? 1 : b.n)),
                    onTap: () => expenseDialog(context, store, t, x),
                  ),
              ]),
          ],
        ),
        _settleSection(context),
      ],
    );
  }

  Widget _settleSection(BuildContext context) {
    final c = context.km1;
    final members = listOf(t, 'members');
    final pays = listOf(t, 'payments');
    final children = <Widget>[];
    if (members.length < 2) {
      children.add(const EmptyRow('参加する人が 2 人以上いると、誰が誰にいくら渡せばよいかを出せます。人は「基本情報」で足します。'));
    } else if (pays.isEmpty) {
      children.add(const EmptyRow('宿代やごはん代を誰かがまとめて払ったら、ここに記録します。旅の最後に、誰が誰にいくら渡せば精算できるかを出します。'));
    } else {
      final r = settle(t);
      children.add(
        Divided([
          for (final p in pays)
            Km1ListItem(
              leading: const Km1BIcon(Km1BIconName.wallet),
              title: str(p['title']).isEmpty ? '立て替え' : str(p['title']),
              description:
                  '${memberName(t, p['payer'])}が払った · ${(p['among'] is List && (p['among'] as List).isNotEmpty && (p['among'] as List).length < members.length) ? '${(p['among'] as List).map((id) => memberName(t, id)).join('、')}で割る' : '全員で割る'}',
              meta: yen(numOf(p['amount'])),
              onTap: () => payDialog(context, store, t, p),
            ),
        ]),
      );
      children.add(
        Padding(
          padding: const EdgeInsets.only(top: Km1Space.lg, bottom: Km1Space.xs),
          child: Text('精算のしかた', style: Km1Text.body1Strong.copyWith(color: c.ink)),
        ),
      );
      if (r.moves.isEmpty) {
        children.add(const Note('いまは精算の必要はありません。'));
      } else {
        for (final m in r.moves) {
          children.add(
            Padding(
              padding: const EdgeInsets.symmetric(vertical: Km1Space.xs),
              child: Row(
                children: [
                  Text(memberName(t, m.from), style: Km1Text.body1Strong.copyWith(color: c.ink)),
                  const Padding(
                    padding: EdgeInsets.symmetric(horizontal: Km1Space.sm),
                    child: Km1BIcon(Km1BIconName.arrowRight, size: Km1Size.iconSm),
                  ),
                  Text(memberName(t, m.to), style: Km1Text.body1Strong.copyWith(color: c.ink)),
                  const Spacer(),
                  Text(
                    yen(m.v),
                    style: Km1Text.body1.copyWith(color: c.ink, fontFeatures: const [FontFeature.tabularFigures()]),
                  ),
                ],
              ),
            ),
          );
        }
      }
      children.add(
        Padding(
          padding: const EdgeInsets.only(top: Km1Space.lg, bottom: Km1Space.xs),
          child: Text('一人ずつの内訳', style: Km1Text.body1Strong.copyWith(color: c.ink)),
        ),
      );
      children.add(
        Km1Table<J>(
          caption: '一人ずつの内訳',
          minWidth: 360,
          rows: members,
          columns: [
            Km1Column(label: '名前', cell: (m) => Text(str(m['name']))),
            Km1Column(label: '払った', numeric: true, cell: (m) => Text(yen(r.paid[str(m['id'])] ?? 0))),
            Km1Column(label: '負担', numeric: true, cell: (m) => Text(yen(r.owe[str(m['id'])] ?? 0))),
            Km1Column(
              label: '差',
              numeric: true,
              cell: (m) {
                final b = (r.bal[str(m['id'])] ?? 0).round();
                return Text(
                  b > 0
                      ? '受け取る ${yen(b)}'
                      : b < 0
                      ? '渡す ${yen(-b)}'
                      : yen(0),
                );
              },
            ),
          ],
        ),
      );
      children.add(const Note('1 円未満は四捨五入しています。立て替えの記録は、しおりには載りません。'));
    }
    return Sec(
      head: SecHead('立て替えと精算', count: '${pays.length}$kNbsp件', actions: [if (members.length >= 2) addButton('立て替えを記録', () => payDialog(context, store, t))]),
      children: children,
    );
  }
}

/// 塗らない大きな数（km1-fig）
class Km1FigLike extends StatelessWidget {
  const Km1FigLike({super.key, required this.label, required this.value, this.big = false});
  final String label;
  final num value;
  final bool big;
  @override
  Widget build(BuildContext context) {
    final c = context.km1;
    final s = yen(value).replaceAll(' 円', '');
    return Semantics(
      label: '$label ${yen(value)}',
      excludeSemantics: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: Km1Text.caption1.copyWith(color: c.inkSecondary, fontWeight: FontWeight.w600),
          ),
          Text.rich(
            TextSpan(
              children: [
                TextSpan(
                  text: s,
                  style: (big ? Km1Text.largeTitle : Km1Text.title).copyWith(color: c.ink, fontFeatures: const [FontFeature.tabularFigures()]),
                ),
                TextSpan(
                  text: ' 円',
                  style: Km1Text.subtitle1.copyWith(color: c.ink),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// 予約・宿
// ---------------------------------------------------------------------------

class StayPanel extends StatelessWidget {
  const StayPanel({super.key, required this.t, required this.store});
  final J t;
  final TripStore store;
  @override
  Widget build(BuildContext context) {
    final stays = [...listOf(t, 'stays')]..sort((a, b) => intOf(a['day'], 1) - intOf(b['day'], 1));
    final books = [...stays.where((s) => str(s['book']).isNotEmpty), ...sortByDay(listOf(t, 'items')).where((x) => str(x['book']).isNotEmpty)];
    final notYet = books.where((b) => b['book'] == 'need').length;
    final contacts = listOf(t, 'contacts');
    return PageBody(
      children: [
        Sec(
          head: SecHead('予約', count: notYet > 0 ? 'まだ $notYet$kNbsp件' : '${books.length}$kNbsp件'),
          children: [
            if (books.isEmpty)
              const EmptyRow('予約の要る予定や宿はまだありません。予定や宿を開いて「予約」を選ぶと、ここに並びます。')
            else
              Divided([
                for (final r in books)
                  Km1ListItem(
                    title: str(r['name'] ?? r['title']),
                    description: [
                      if (r['name'] != null) '宿 · ${stayNights(r)}' else dayLabel(t, intOf(r['day'], 1)),
                      if (str(r['bookSite']).isNotEmpty) str(r['bookSite']),
                      if (str(r['bookNo']).isNotEmpty) '予約番号 ${r['bookNo']}',
                    ].join(' · '),
                    metaWidget: Km1Badge(r['book'] == 'done' ? '予約済み' : '予約まだ', appearance: r['book'] == 'done' ? Km1BadgeAppearance.success : Km1BadgeAppearance.warning),
                    onTap: () => r['name'] != null ? stayDialog(context, store, t, r) : itemDialog(context, store, t, it: r),
                  ),
              ]),
          ],
        ),
        Sec(
          head: SecHead('宿', count: '${stays.length}$kNbsp件', actions: [addButton('宿を追加', () => stayDialog(context, store, t))]),
          children: [
            if (stays.isEmpty)
              const EmptyRow('泊まる宿を入れると、行程表としおりの宿のページに載ります。')
            else
              Divided([
                for (final s in stays)
                  Km1ListItem(
                    title: str(s['name']),
                    description: [
                      stayNights(s),
                      if (str(s['checkin']).isNotEmpty || str(s['checkout']).isNotEmpty)
                        'IN ${tm(s['checkin']).isEmpty ? '－' : tm(s['checkin'])} / OUT ${tm(s['checkout']).isEmpty ? '－' : tm(s['checkout'])}',
                      if (boolOf(s['breakfast'])) '朝食つき',
                      if (boolOf(s['dinner'])) '夕食つき',
                      if (str(s['address']).isNotEmpty) str(s['address']),
                    ].join(' · '),
                    onTap: () => stayDialog(context, store, t, s),
                    trailing: IconButton(
                      tooltip: '「${s['name']}」を地図で開く',
                      onPressed: () => openUrl(context, mapSearchUrl(str(s['address']).isNotEmpty ? str(s['address']) : '${s['name']} ${t['destination']}')),
                      icon: const Km1BIcon(Km1BIconName.map),
                    ),
                  ),
              ]),
          ],
        ),
        Sec(
          head: SecHead('連絡先', count: '${contacts.length}$kNbsp件', actions: [addButton('連絡先を追加', () => contactDialog(context, store, t))]),
          children: [
            if (contacts.isEmpty)
              const EmptyRow('宿や交通会社、家族の連絡先を入れておくと、しおりの「困ったとき」のページに載ります。')
            else
              Divided([
                for (final x in contacts)
                  Km1ListItem(
                    title: str(x['name']),
                    description: [str(x['phone']), str(x['note'])].where((s) => s.isNotEmpty).join(' · '),
                    onTap: () => contactDialog(context, store, t, x),
                    trailing: str(x['phone']).isEmpty
                        ? null
                        : IconButton(
                            tooltip: '${x['name']}に電話する',
                            onPressed: () => openUrl(context, 'tel:${str(x['phone']).replaceAll(RegExp(r'[^\d+]'), '')}'),
                            icon: const Km1BIcon(Km1BIconName.phone),
                          ),
                  ),
              ]),
          ],
        ),
      ],
    );
  }
}

// ---------------------------------------------------------------------------
// きまり・メモ
// ---------------------------------------------------------------------------

class NotesPanel extends StatelessWidget {
  const NotesPanel({super.key, required this.t, required this.store});
  final J t;
  final TripStore store;
  @override
  Widget build(BuildContext context) {
    final rules = listOf(t, 'rules'), troubles = listOf(t, 'troubles'), notes = listOf(t, 'notes');
    return PageBody(
      children: [
        Sec(
          head: SecHead(
            '旅のきまり',
            count: '${rules.length}$kNbsp件',
            actions: [
              addButton('きまりを追加', () => ruleDialog(context, store, t)),
              if (rules.isEmpty)
                OutlinedButton(
                  onPressed: () => store.editTrip(
                    str(t['id']),
                    (t) => listOf(t, 'rules').addAll([
                      for (final x in kRulePreset) {'id': uid(), 'text': x},
                    ]),
                  ),
                  child: const Text('よくあるきまりを入れる'),
                ),
            ],
          ),
          children: [
            if (rules.isEmpty) const EmptyRow('集合や連絡のきまりを書いておくと、しおりに載ります。') else Divided([for (final r in rules) Km1ListItem(title: str(r['text']), onTap: () => ruleDialog(context, store, t, r))]),
          ],
        ),
        Sec(
          head: SecHead(
            '困ったとき',
            count: '${troubles.length}$kNbsp件',
            actions: [
              addButton('場面を追加', () => troubleDialog(context, store, t)),
              if (troubles.isEmpty)
                OutlinedButton(
                  onPressed: () => store.editTrip(
                    str(t['id']),
                    (t) => listOf(t, 'troubles').addAll([
                      for (final x in kTroublePreset) {'id': uid(), 'case': x, 'action': ''},
                    ]),
                  ),
                  child: const Text('よくある場面を入れる'),
                ),
            ],
          ),
          children: [
            if (troubles.isEmpty)
              const EmptyRow('遅れる・はぐれる・体調が悪くなったときにどうするかを決めておきます。')
            else
              Divided([
                for (final x in troubles)
                  Km1ListItem(title: str(x['case']), description: str(x['action']).isEmpty ? 'どうするかはまだ決めていません' : str(x['action']), onTap: () => troubleDialog(context, store, t, x)),
              ]),
          ],
        ),
        Sec(
          head: SecHead('メモ', count: '${notes.length}$kNbsp件', actions: [addButton('メモを追加', () => noteDialog(context, store, t))]),
          children: [
            if (notes.isEmpty)
              const EmptyRow('服装の目安や雨の日の予定など、自由に書けます。')
            else
              Divided([for (final n in notes) Km1ListItem(title: str(n['title']), description: str(n['body']), onTap: () => noteDialog(context, store, t, n))]),
          ],
        ),
      ],
    );
  }
}

// ---------------------------------------------------------------------------
// 基本情報
// ---------------------------------------------------------------------------

class InfoPanel extends StatelessWidget {
  const InfoPanel({super.key, required this.t, required this.store});
  final J t;
  final TripStore store;

  Future<void> _editBasic(BuildContext context) {
    final s = pd(t['start']);
    final end = s == null ? '' : iso(addDays(s, tripDays(t) - 1));
    return formDialog(
      context,
      title: '旅の名前と日にち',
      value: {'title': t['title'], 'theme': t['theme'], 'destination': t['destination'], 'start': t['start'], 'end': end},
      fields: const [
        F('title', '旅の名前', required: true, hint: '例：金沢 2泊3日'),
        F('theme', 'テーマ', hint: 'しおりの表紙に載ります。例：冬の北陸で、おいしいものと古い町並みを歩く'),
        F('destination', '行き先', hint: '例：石川県金沢市'),
        F('start', '出発日', required: true, hint: '例：2026-12-24', half: true),
        F('end', '最終日', required: true, half: true),
      ],
      validate: (o) {
        final a = pd(_norm(str(o['start']))), b = pd(_norm(str(o['end'])));
        if (a == null) return 'start|出発日を「2026-12-24」の形で入力してください。';
        if (b == null) return 'end|最終日を「2026-12-26」の形で入力してください。';
        if (b.isBefore(a)) return 'end|最終日は出発日と同じか、それより後の日にしてください。';
        if (diffDays(a, b) > 59) return 'end|60 日までの旅にしてください。';
        return null;
      },
      onSave: (r, _) {
        final a = pd(_norm(str(r['start'])))!, b = pd(_norm(str(r['end'])))!;
        store.editTrip(str(t['id']), (t) {
          t['title'] = r['title'];
          t['theme'] = r['theme'];
          t['destination'] = r['destination'];
          t['start'] = iso(a);
          t['days'] = diffDays(a, b) + 1;
        });
      },
    );
  }

  Future<void> _editMeet(BuildContext context) => formDialog(
    context,
    title: '集合と解散',
    value: {'mt': (t['meet'] as Map)['time'], 'mp': (t['meet'] as Map)['place'], 'dt': (t['disband'] as Map)['time'], 'dp': (t['disband'] as Map)['place']},
    fields: const [
      F('mt', '集合の時刻（1日目）', type: FType.time, half: true),
      F('mp', '集合の場所', hint: '例：東京駅 北陸新幹線の改札前', half: true),
      F('dt', '解散の時刻（最終日）', type: FType.time, half: true),
      F('dp', '解散の場所', half: true),
    ],
    onSave: (r, _) => store.editTrip(str(t['id']), (t) {
      t['meet'] = {...(t['meet'] as Map), 'time': r['mt'], 'place': r['mp']};
      t['disband'] = {...(t['disband'] as Map), 'time': r['dt'], 'place': r['dp']};
    }),
  );

  @override
  Widget build(BuildContext context) {
    final c = context.km1;
    final meet = t['meet'] as Map, dis = t['disband'] as Map;
    final members = listOf(t, 'members');
    return PageBody(
      children: [
        Sec(
          head: SecHead(
            '旅の名前と日にち',
            actions: [OutlinedButton(onPressed: () => _editBasic(context), child: const Text('編集'))],
          ),
          children: [
            _kv(context, '旅の名前', str(t['title']).isEmpty ? '名前のない旅' : str(t['title'])),
            _kv(context, 'テーマ', str(t['theme']).isEmpty ? '－' : str(t['theme'])),
            _kv(context, '行き先', str(t['destination']).isEmpty ? '－' : str(t['destination'])),
            _kv(context, '日にち', pd(t['start']) == null ? '未定' : '${tripRange(t, withYear: true)}（${nightsLabel(tripDays(t))}）'),
          ],
        ),
        Sec(
          head: SecHead(
            '集合と解散',
            actions: [OutlinedButton(onPressed: () => _editMeet(context), child: const Text('編集'))],
          ),
          children: [
            _kv(context, '集合', [tm(meet['time']), str(meet['place'])].where((s) => s.isNotEmpty).join('　').ifEmpty('未定')),
            _kv(context, '解散', [tm(dis['time']), str(dis['place'])].where((s) => s.isNotEmpty).join('　').ifEmpty('未定')),
          ],
        ),
        Sec(
          head: SecHead('参加する人', count: '${members.length}$kNbsp人', actions: [addButton('人を追加', () => memberDialog(context, store, t))]),
          children: [
            if (members.isEmpty)
              const EmptyRow('参加する人を入れると、予算を人数で割り、持ち物の準備を人ごとに付けられます。')
            else
              Divided([
                for (final m in members)
                  Km1ListItem(
                    leading: Km1Avatar(name: str(m['name']), decorative: true),
                    title: str(m['name']),
                    description: [str(m['role']), str(m['note'])].where((s) => s.isNotEmpty).join(' · '),
                    onTap: () => memberDialog(context, store, t, m),
                  ),
              ]),
          ],
        ),
        Sec(
          head: const SecHead('しおりの表紙'),
          children: [
            const SizedBox(height: Km1Space.sm),
            Text('表紙の色', style: Km1Text.body1Strong.copyWith(color: c.ink)),
            const SizedBox(height: Km1Space.xs),
            Wrap(
              spacing: Km1Space.sm,
              runSpacing: Km1Space.sm,
              children: [
                for (final cv in kCovers)
                  ChoiceChip(
                    selected: str(t['cover']).ifEmpty('brand') == cv.$1,
                    onSelected: (_) => store.editTrip(str(t['id']), (t) => t['cover'] = cv.$1),
                    avatar: Container(
                      width: 16,
                      height: 16,
                      decoration: BoxDecoration(color: coverColor(context, cv.$1), borderRadius: BorderRadius.circular(Km1Radius.sm)),
                    ),
                    label: Text(cv.$2),
                  ),
              ],
            ),
            const SizedBox(height: Km1Space.md),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton(onPressed: () => context.push('/shiori/${t['id']}'), child: const Text('しおりを見る')),
            ),
          ],
        ),
        Sec(
          head: const SecHead('この旅を削除'),
          children: [
            const Note('削除すると、この旅の予定・持ち物・予算などがすべて消えます。すぐあとなら「元に戻す」で戻せます。'),
            const SizedBox(height: Km1Space.sm),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(foregroundColor: c.dangerInk),
                onPressed: () async {
                  final ok = await confirmDialog(context, title: '「${str(t['title']).ifEmpty('名前のない旅')}」を削除しますか', body: '予定・持ち物・予算などがすべて消えます。', ok: '旅を削除', danger: true);
                  if (!ok || !context.mounted) return;
                  store.removeTrip(str(t['id']));
                  context.go('/');
                  toast(context, '旅を削除しました。', action: '元に戻す', onAction: store.undo);
                },
                child: const Text('この旅を削除'),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _kv(BuildContext context, String k, String v) {
    final c = context.km1;
    return Container(
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: c.strokeSubtle)),
      ),
      padding: const EdgeInsets.symmetric(vertical: Km1Space.md),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 96,
            child: Text(k, style: Km1Text.body1.copyWith(color: c.inkSecondary)),
          ),
          Expanded(
            child: Text(v, style: Km1Text.body1.copyWith(color: c.ink)),
          ),
        ],
      ),
    );
  }
}

String _norm(String s) {
  s = toHalf(s).trim();
  final m = RegExp(r'^(\d{4})[-/年.]?(\d{1,2})[-/月.]?(\d{1,2})日?$').firstMatch(s);
  if (m == null) return s;
  return '${m[1]}-${m[2]!.padLeft(2, '0')}-${m[3]!.padLeft(2, '0')}';
}

extension on String {
  String ifEmpty(String d) => isEmpty ? d : this;
}
