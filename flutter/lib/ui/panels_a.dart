// タブの中身（日程・行きたい所・おすすめ・持ち物）
import 'package:flutter/material.dart';

import '../data/quick.dart';
import '../data/recommend.dart';
import '../data/trip.dart';
import '../state/store.dart';
import 'common.dart';
import 'dialogs.dart';

// ---------------------------------------------------------------------------
// 日程
// ---------------------------------------------------------------------------

class SchedulePanel extends StatefulWidget {
  const SchedulePanel({super.key, required this.t, required this.store, this.focusId});
  final J t;
  final TripStore store;
  final String? focusId;
  @override
  State<SchedulePanel> createState() => _SchedulePanelState();
}

class _SchedulePanelState extends State<SchedulePanel> {
  String view = 'day';
  bool reorder = false;
  bool _opened = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // 検索から来たときは、その予定を開く
    if (!_opened && widget.focusId != null) {
      _opened = true;
      final it = findById(listOf(widget.t, 'items'), widget.focusId);
      if (it != null) WidgetsBinding.instance.addPostFrameCallback((_) => itemDialog(context, widget.store, widget.t, it: it));
    }
  }

  /// 並べ替え：時刻のある予定どうしは長さを保ったまま開始時刻を入れ替え、時刻のない予定は位置（slot）を入れ替える
  void move(J it, int dir) {
    final tid = str(widget.t['id']);
    widget.store.editTrip(tid, (t) {
      final list = itemsOfDay(t, intOf(it['day'], 1));
      final i = list.indexWhere((x) => x['id'] == it['id']);
      final j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      final a = list[i], b = list[j];
      final sa = minutesOf(a['start']), sb = minutesOf(b['start']);
      if (sa != null && sb != null) {
        final da = minutesOf(a['end']) == null ? null : minutesOf(a['end'])! - sa;
        final db = minutesOf(b['end']) == null ? null : minutesOf(b['end'])! - sb;
        String hm(int m) => '${(m ~/ 60).toString().padLeft(2, '0')}:${(m % 60).toString().padLeft(2, '0')}';
        // 上へ動かすときは、動かす予定が前の予定の開始から始まり、前の予定はその後に続く
        final first = dir < 0 ? a : b, second = dir < 0 ? b : a;
        final start = sa < sb ? sa : sb;
        final dFirst = first == a ? da : db;
        first['start'] = hm(start);
        if (dFirst != null) first['end'] = hm(start + dFirst);
        final s2 = start + (dFirst ?? 0);
        final dSecond = second == a ? da : db;
        second['start'] = hm(s2 < 24 * 60 ? s2 : start);
        if (dSecond != null) second['end'] = hm(minutesOf(second['start'])! + dSecond);
      } else {
        for (var k = 0; k < list.length; k++) {
          list[k]['slot'] = minutesOf(list[k]['start']) ?? (k * 10 + 5);
        }
        if (sa == null && sb == null) {
          final s = a['slot'];
          a['slot'] = b['slot'];
          b['slot'] = s;
        } else {
          // 時刻のある予定と時刻のない予定のあいだは、時刻のない予定の位置を相手の前後に置く
          final untimed = sa == null ? a : b, timed = sa == null ? b : a;
          final base = minutesOf(timed['start'])!;
          untimed['slot'] = (untimed == a) == (dir > 0) ? base + 1 : base - 1;
        }
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.t;
    final days = tripDays(t);
    final now = todayDay(t);
    return PageBody(
      children: [
        Wrap(
          spacing: Km1Space.sm,
          runSpacing: Km1Space.sm,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Km1Segmented<String>(label: '日程の見せ方', options: const [Km1SegmentOption('day', '日ごと'), Km1SegmentOption('table', '行程表')], value: view, onChanged: (v) => setState(() => view = v)),
            if (view == 'day')
              OutlinedButton.icon(
                onPressed: () => setState(() => reorder = !reorder),
                icon: Km1BIcon(reorder ? Km1BIconName.check : Km1BIconName.sort, size: Km1Size.iconSm),
                label: Text(reorder ? '並べ替えを終える' : '並べ替え'),
              ),
          ],
        ),
        const SizedBox(height: Km1Space.xxl),
        if (view == 'table')
          ItineraryTable(t: t)
        else ...[
          if (now != null)
            Padding(
              padding: const EdgeInsets.only(bottom: Km1Space.xxl),
              child: Alert(kind: AlertKind.info, title: '旅行中です（$now日目）', text: '今日の予定は「${dayLabel(t, now)}」にあります。'),
            ),
          for (var d = 1; d <= days; d++) _day(context, d, d == now),
          if (listOf(t, 'items').any((x) => intOf(x['day'], 1) > days)) _outside(context),
          if (listOf(t, 'items').isNotEmpty) catLegend(kCats.map((c) => c.id)),
        ],
      ],
    );
  }

  Widget _outside(BuildContext context) {
    final t = widget.t;
    final out = sortByDay(listOf(t, 'items').where((x) => intOf(x['day'], 1) > tripDays(t)).toList());
    return Sec(
      head: SecHead('日程の外の予定', count: '${out.length}$kNbsp件'),
      children: [
        const Note('旅の日数を減らしたので、日にちの外に出た予定です。開いて日を選び直します。'),
        Divided([for (final it in out) _row(context, it, null)]),
      ],
    );
  }

  Widget _day(BuildContext context, int d, bool isToday) {
    final t = widget.t, store = widget.store;
    final c = context.km1;
    final items = itemsOfDay(t, d);
    final title = str((t['dayTitles'] as Map)['$d']);
    final load = dayLoad(t, d);
    final ov = overlaps(items);
    final rows = <Widget>[];
    for (var i = 0; i < items.length; i++) {
      final it = items[i];
      rows.add(_row(context, it, reorder ? items : null));
      if (i + 1 < items.length) {
        final next = items[i + 1];
        final e = minutesOf(it['end']), s = minutesOf(next['start']);
        if (ov.any((p) => (p.$1 == it && p.$2 == next) || (p.$1 == next && p.$2 == it))) {
          rows.add(_gap(context, '時間が重なっています（「${it['title']}」と「${next['title']}」）', warn: true));
        } else if (e != null && s != null && s - e >= 60) {
          rows.add(_gap(context, '空き時間 ${minLabel(s - e)}（${tm(it['end'])}〜${tm(next['start'])}）'));
        } else if (load != null) {
          final tight = load.tight.where((x) => x.a == it && x.b == next);
          if (tight.isNotEmpty) rows.add(_gap(context, '移動の時間が足りないかも（あいだ ${tight.first.gap} 分で場所が変わります）', warn: true));
        }
      }
    }
    return Sec(
      head: SecHead(dayLabel(t, d), sub: isToday ? '今日' : null, count: '${items.length}$kNbsp件'),
      children: [
        InkWell(
          onTap: () => dayTitleDialog(context, store, t, d),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: Km1Space.sm),
            child: Row(
              children: [
                Expanded(
                  child: Text(title.isEmpty ? '題名を付ける' : title, style: (title.isEmpty ? Km1Text.body1 : Km1Text.body1Strong).copyWith(color: title.isEmpty ? c.brandInk : c.ink)),
                ),
                Km1BIcon(Km1BIconName.edit, size: Km1Size.iconSm, color: c.inkSecondary),
              ],
            ),
          ),
        ),
        if (load != null && load.level != 'none')
          Padding(
            padding: const EdgeInsets.only(bottom: Km1Space.sm),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'ゆとり：${kYutoriLabel[load.level]}　空き ${minLabel(load.free)}・予定 ${minLabel(load.busy)}・移動 ${minLabel(load.move)}',
                  style: Km1Text.caption1.copyWith(color: load.level == 'tight' ? c.warningInk : c.inkSecondary),
                ),
                const SizedBox(height: Km1Space.xs),
                Km1Meter(
                  label: 'ゆとり（${kYutoriLabel[load.level]}）',
                  value: load.free.toDouble(),
                  max: load.span.toDouble(),
                  valueText: '空き ${minLabel(load.free)} / ${minLabel(load.span)}（予定 ${minLabel(load.busy)}・移動 ${minLabel(load.move)}）',
                  compact: true,
                ),
              ],
            ),
          ),
        if (items.isEmpty) const EmptyRow('この日の予定はまだありません。下の欄に 1 行で書くか、「予定を追加」から入れます。') else Divided(rows),
        const SizedBox(height: Km1Space.md),
        QuickAddField(t: t, store: store, day: d),
        const SizedBox(height: Km1Space.sm),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: OutlinedButton.icon(
            onPressed: () => itemDialog(context, store, t, day: d),
            icon: const Km1BIcon(Km1BIconName.add, size: Km1Size.iconSm),
            label: const Text('予定を追加'),
          ),
        ),
      ],
    );
  }

  Widget _gap(BuildContext context, String text, {bool warn = false}) {
    final c = context.km1;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: Km1Space.lg, vertical: Km1Space.xs),
      child: Row(
        children: [
          Km1BIcon(warn ? Km1BIconName.statusWarning : Km1BIconName.clock, size: Km1Size.iconSm, color: warn ? c.warningInk : c.inkSecondary),
          const SizedBox(width: Km1Space.sm),
          Expanded(
            child: Text(text, style: Km1Text.caption1.copyWith(color: warn ? c.warningInk : c.inkSecondary)),
          ),
        ],
      ),
    );
  }

  Widget _row(BuildContext context, J it, List<J>? list) {
    final t = widget.t;
    final c = context.km1;
    final cat = catOf(it['cat']);
    final v = verifyLabel(it);
    final desc = [
      itemDesc(it),
      if (str(it['end']).isNotEmpty) '〜${tm(it['end'])}${duration(it['start'], it['end']).isEmpty ? '' : '（${duration(it['start'], it['end'])}）'}',
      if (v.isNotEmpty) v,
      if (it['book'] == 'need') '予約まだ',
      if (it['book'] == 'done') '予約済み',
      if (str(it['hours']).isNotEmpty) '営業 ${it['hours']}',
      if (str(it['memo']).isNotEmpty) 'メモあり',
    ].join(' · ');
    final map = itemMapUrl(t, it);
    final i = list?.indexOf(it) ?? -1;
    return Km1ListItem(
      time: str(it['start']).isEmpty ? '—' : tm(it['start']),
      category: catColor(cat.color),
      title: str(it['title']),
      description: desc,
      meta: numOf(it['cost']) == 0 ? null : costLabel(numOf(it['cost']), it['costUnit']),
      onTap: () => itemDialog(context, widget.store, t, it: it),
      trailing: list != null
          ? Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                IconButton(tooltip: '「${it['title']}」を上へ', onPressed: i <= 0 ? null : () => move(it, -1), icon: const Km1BIcon(Km1BIconName.arrowUp)),
                IconButton(tooltip: '「${it['title']}」を下へ', onPressed: i >= list.length - 1 ? null : () => move(it, 1), icon: const Km1BIcon(Km1BIconName.arrowDown)),
              ],
            )
          : map == null
          ? null
          : IconButton(
              tooltip: it['cat'] == 'move' ? '「${it['title']}」の経路を地図で開く' : '「${it['title']}」の場所を地図で開く',
              onPressed: () => openUrl(context, map),
              icon: Km1BIcon(Km1BIconName.map, color: c.inkSecondary),
            ),
    );
  }
}

/// 1 行で追加：読み取った中身を、追加の前に見せる
class QuickAddField extends StatefulWidget {
  const QuickAddField({super.key, required this.t, required this.store, required this.day});
  final J t;
  final TripStore store;
  final int day;
  @override
  State<QuickAddField> createState() => _QuickAddFieldState();
}

class _QuickAddFieldState extends State<QuickAddField> {
  final ctl = TextEditingController();
  final focus = FocusNode();
  Quick q = parseQuick('');

  @override
  void dispose() {
    ctl.dispose();
    focus.dispose();
    super.dispose();
  }

  void _add() {
    if (q.title.isEmpty) {
      toast(context, '予定の名前を書いてから追加します。例：13:00-15:00 兼六園を散歩 @兼六園');
      return;
    }
    J? added;
    widget.store.editTrip(str(widget.t['id']), (t) => added = quickAdd(t, widget.day, ctl.text));
    ctl.clear();
    setState(() => q = parseQuick(''));
    focus.requestFocus();
    if (added != null) toast(context, '「${added!['title']}」を${widget.day}日目に入れました。');
  }

  @override
  Widget build(BuildContext context) {
    final c = context.km1;
    final bits = <String>[
      if (q.title.isNotEmpty) ...[
        catOf(q.cat).label + (q.guessed ? '（種類は追加のあとで直せます）' : ''),
        q.start.isNotEmpty ? '${tm(q.start)}${q.end.isNotEmpty ? '〜${tm(q.end)}' : ''}' : '時刻なし',
        if (q.cat == 'move' && (q.from.isNotEmpty || q.to.isNotEmpty)) '${q.from.isEmpty ? '？' : q.from} → ${q.to.isEmpty ? '？' : q.to}${q.mode.isNotEmpty ? '・${modeLabel(q.mode)}' : ''}',
        if (q.place.isNotEmpty) '場所 ${q.place}',
        if (q.cost != 0) '${yen(q.cost)}${q.costUnit == 'total' ? '（全員で）' : '/人'}',
      ],
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: ctl,
                focusNode: focus,
                textInputAction: TextInputAction.done,
                decoration: InputDecoration(
                  hintText: '1 行で追加：時刻・名前・@場所・費用',
                  prefixIcon: const Padding(
                    padding: EdgeInsets.all(Km1Space.mdNudge),
                    child: Km1BIcon(Km1BIconName.add, size: Km1Size.iconSm),
                  ),
                  semanticCounterText: '${widget.day}日目に 1 行で予定を追加',
                ),
                onChanged: (s) => setState(() => q = parseQuick(s)),
                onSubmitted: (_) => _add(),
              ),
            ),
            const SizedBox(width: Km1Space.sm),
            OutlinedButton(onPressed: _add, child: const Text('追加')),
          ],
        ),
        Padding(
          padding: const EdgeInsets.only(top: Km1Space.xs),
          child: Semantics(
            liveRegion: true,
            child: q.title.isEmpty
                ? Text('例：13:00-15:00 兼六園を散歩 @兼六園 500円　／　8:00 東京→金沢 新幹線', style: Km1Text.caption1.copyWith(color: c.inkSecondary))
                : Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(padding: const EdgeInsets.only(top: 1), child: CatMark(q.cat)),
                      const SizedBox(width: Km1Space.sm),
                      Expanded(
                        child: Text('「${q.title}」 ${bits.join(' · ')}', style: Km1Text.caption1.copyWith(color: c.ink)),
                      ),
                    ],
                  ),
          ),
        ),
      ],
    );
  }
}

/// 行程表（1 日 1 行）
class ItineraryTable extends StatelessWidget {
  const ItineraryTable({super.key, required this.t});
  final J t;
  @override
  Widget build(BuildContext context) {
    final c = context.km1;
    final rows = <Widget>[];
    for (var d = 1; d <= tripDays(t); d++) {
      final items = itemsOfDay(t, d);
      final route = <String>[];
      for (final it in items) {
        if (it['cat'] == 'move') {
          final seg = '${str(it['from']).isEmpty ? '' : '${it['from']} '}→${modeLabel(it['mode']).isEmpty ? '' : '（${modeLabel(it['mode'])}）'}${str(it['to']).isEmpty ? '' : ' ${it['to']}'}';
          route.add(seg);
        } else {
          route.add(str(it['place']).isNotEmpty ? str(it['place']) : str(it['title']));
        }
      }
      final m = meals(t, d);
      final st = stayForNight(t, d);
      rows.add(
        Padding(
          padding: const EdgeInsets.symmetric(vertical: Km1Space.md),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 88,
                child: Text(
                  dayLabel(t, d),
                  style: Km1Text.body1Strong.copyWith(color: c.ink, fontFeatures: const [FontFeature.tabularFigures()]),
                ),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (str((t['dayTitles'] as Map)['$d']).isNotEmpty) Text(str((t['dayTitles'] as Map)['$d']), style: Km1Text.body1Strong.copyWith(color: c.ink)),
                    Text(route.isEmpty ? '予定なし' : route.join('・'), style: Km1Text.body1Para.copyWith(color: c.ink)),
                    Text('食事 朝${m.breakfast} 昼${m.lunch} 夕${m.dinner}　宿 ${st == null ? (d == tripDays(t) ? '－' : '未定') : st['name']}', style: Km1Text.caption1.copyWith(color: c.inkSecondary)),
                  ],
                ),
              ),
            ],
          ),
        ),
      );
    }
    return Sec(
      head: SecHead('行程表', count: '${tripDays(t)}$kNbsp日'),
      children: [Divided(rows), const Note('食事の ○ は予定に入れた食事、「宿」は宿の朝食・夕食つき、－ はなし。')],
    );
  }
}

// ---------------------------------------------------------------------------
// 行きたい所
// ---------------------------------------------------------------------------

class WishPanel extends StatelessWidget {
  const WishPanel({super.key, required this.t, required this.store});
  final J t;
  final TripStore store;
  @override
  Widget build(BuildContext context) {
    final ws = listOf(t, 'wishes');
    return PageBody(
      children: [
        Sec(
          head: SecHead('行きたい所', count: '${ws.length}$kNbsp件', actions: [addButton('行きたい所を追加', () => wishDialog(context, store, t))]),
          children: [
            const Note('時間があれば寄りたい所や、雨の日の候補。開いて「日程に入れる」で予定にできます。'),
            if (ws.isEmpty)
              const EmptyRow('まだありません。気になる場所を足しておくと、空き時間に入れられます。')
            else
              Divided([
                for (final w in ws)
                  Km1ListItem(
                    title: str(w['name']),
                    description: [str(w['place']), str(w['note']), if (boolOf(w['rainy'])) '雨の日も行ける', if (w['day'] != null) '${w['day']}日目に入れた'].where((s) => s.isNotEmpty).join(' · '),
                    onTap: () => wishDialog(context, store, t, w),
                    trailing: IconButton(
                      tooltip: '「${w['name']}」を地図で開く',
                      onPressed: () => openUrl(context, mapSearchUrl('${w['name']} ${str(w['place']).isEmpty ? str(t['destination']) : w['place']}')),
                      icon: const Km1BIcon(Km1BIconName.map),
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
// おすすめ
// ---------------------------------------------------------------------------

class RecommendPanel extends StatelessWidget {
  const RecommendPanel({super.key, required this.t, required this.store, required this.goTab});
  final J t;
  final TripStore store;
  final void Function(String) goTab;

  void _act(BuildContext context, Check k) {
    switch (k.act) {
      case CheckAct.gotoInfo:
        goTab('info');
      case CheckAct.gotoStay:
        goTab('stay');
      case CheckAct.openDay:
        goTab('schedule');
      case CheckAct.addItemAt:
        itemDialog(context, store, t, day: k.day ?? 1, prefill: {'start': k.start, if (k.cat != null) 'cat': k.cat, if (k.title != null) 'title': k.title});
      case CheckAct.fillGap:
        final ws = listOf(t, 'wishes').where((w) => w['day'] == null).toList();
        if (ws.isEmpty) {
          itemDialog(context, store, t, day: k.day ?? 1, prefill: {'start': k.start});
        } else {
          final w = ws.first;
          itemDialog(context, store, t, day: k.day ?? 1, prefill: {'start': k.start, 'title': w['name'], 'place': w['place'], 'memo': w['note'], 'url': w['url'], 'cat': 'sight'});
        }
      case CheckAct.editItem:
      case CheckAct.book:
        final it = findById(listOf(t, 'items'), k.id);
        if (it != null) {
          itemDialog(context, store, t, it: it);
        } else {
          final s = findById(listOf(t, 'stays'), k.id);
          if (s != null) stayDialog(context, store, t, s);
        }
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.km1;
    final checks = scheduleChecks(t);
    final packs = packSuggestions(t);
    final links = exploreQueries(t);
    return PageBody(
      children: [
        Sec(
          head: SecHead('日程の見直し', count: '${checks.length}$kNbsp件'),
          children: [
            if (checks.isEmpty)
              const EmptyRow('いまは見直す所はありません。')
            else
              Divided([
                for (final k in checks)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: Km1Space.sm),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Km1BIcon(
                          switch (k.kind) {
                            CheckKind.warn => Km1BIconName.statusWarning,
                            CheckKind.idea => Km1BIconName.sparkle,
                            CheckKind.info => Km1BIconName.statusInfo,
                          },
                          size: Km1Size.iconMd,
                          color: k.kind == CheckKind.warn ? c.warningInk : c.inkSecondary,
                        ),
                        const SizedBox(width: Km1Space.sm),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${switch (k.kind) {
                                  CheckKind.warn => '注意：',
                                  CheckKind.idea => '提案：',
                                  CheckKind.info => '情報：',
                                }}${k.text}',
                                style: Km1Text.body1Para.copyWith(color: c.ink),
                              ),
                              TextButton(
                                style: TextButton.styleFrom(padding: EdgeInsets.zero),
                                onPressed: () => _act(context, k),
                                child: Text(k.label),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
              ]),
          ],
        ),
        Sec(
          head: SecHead('持ち物のおすすめ', count: '${packs.length}$kNbsp個'),
          children: [
            if (packs.isEmpty)
              const EmptyRow('いまの持ち物で足りています。')
            else ...[
              Divided([
                for (final p in packs)
                  Km1ListItem(
                    title: p.name,
                    description: '${p.group} · ${p.why}',
                    trailing: TextButton(
                      onPressed: () {
                        store.editTrip(str(t['id']), (t) => listOf(t, 'packing').add({'id': uid(), 'group': p.group, 'name': p.name, 'done': false, 'share': false, 'doneBy': <String, dynamic>{}}));
                        toast(context, '「${p.name}」を持ち物に入れました。');
                      },
                      child: const Text('持ち物に入れる'),
                    ),
                  ),
              ]),
              const SizedBox(height: Km1Space.sm),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: OutlinedButton(
                  onPressed: () {
                    store.editTrip(str(t['id']), (t) {
                      for (final p in packs) {
                        listOf(t, 'packing').add({'id': uid(), 'group': p.group, 'name': p.name, 'done': false, 'share': false, 'doneBy': <String, dynamic>{}});
                      }
                    });
                    toast(context, '${packs.length}$kNbsp個を持ち物に入れました。');
                  },
                  child: const Text('おすすめをまとめて入れる'),
                ),
              ),
            ],
            const Note('季節・泊まる数・乗り物・予定や行き先の言葉から出しています。'),
          ],
        ),
        Sec(
          head: const SecHead('地図で探す'),
          children: [
            if (links.isEmpty)
              const EmptyRow('行き先を「基本情報」に入れると、まわりの観光スポットやごはんを Google マップで探せます。')
            else
              Wrap(
                spacing: Km1Space.sm,
                runSpacing: Km1Space.sm,
                children: [
                  for (final l in links)
                    OutlinedButton.icon(
                      onPressed: () => openUrl(context, mapSearchUrl(l.$2)),
                      icon: const Km1BIcon(Km1BIconName.map, size: Km1Size.iconSm),
                      label: Text(l.$1),
                    ),
                ],
              ),
          ],
        ),
      ],
    );
  }
}

// ---------------------------------------------------------------------------
// 持ち物・お土産
// ---------------------------------------------------------------------------

class PackingPanel extends StatefulWidget {
  const PackingPanel({super.key, required this.t, required this.store});
  final J t;
  final TripStore store;
  @override
  State<PackingPanel> createState() => _PackingPanelState();
}

class _PackingPanelState extends State<PackingPanel> {
  String? who; // 人ごとの準備を見る人（null は全体）
  final ctl = TextEditingController();
  String group = kPackGroups.first;

  @override
  void dispose() {
    ctl.dispose();
    super.dispose();
  }

  void _add() {
    final n = ctl.text.trim();
    if (n.isEmpty) return;
    widget.store.editTrip(str(widget.t['id']), (t) => listOf(t, 'packing').add({'id': uid(), 'group': group, 'name': n, 'done': false, 'share': false, 'doneBy': <String, dynamic>{}}));
    ctl.clear();
  }

  void _toggle(J p, bool v) {
    widget.store.editTrip(str(widget.t['id']), (t) {
      final x = findById(listOf(t, 'packing'), p['id']);
      if (x == null) return;
      if (packPer(t) && !boolOf(x['share']) && who != null) {
        (x['doneBy'] as Map)[who!] = v;
      } else {
        x['done'] = v;
      }
    });
  }

  void _preset() {
    var n = 0;
    widget.store.editTrip(str(widget.t['id']), (t) {
      final have = {for (final p in listOf(t, 'packing')) str(p['name'])};
      for (final g in kPackGroups) {
        for (final name in kPackPreset[g]!) {
          if (have.contains(name)) continue;
          listOf(t, 'packing').add({'id': uid(), 'group': g, 'name': name, 'done': false, 'share': RegExp('救急|常備薬|モバイルバッテリー|延長コード|ガイドブック|ゴミ袋|レジャーシート').hasMatch(name), 'doneBy': <String, dynamic>{}});
          n++;
        }
      }
    });
    toast(context, n == 0 ? 'よく使う持ち物はすべて入っています。' : 'よく使う持ち物を $n$kNbsp個入れました。');
  }

  void _copyFrom() async {
    final others = widget.store.current.trips.where((x) => x['id'] != widget.t['id'] && listOf(x, 'packing').isNotEmpty).toList();
    final src = await showDialog<J>(
      context: context,
      builder: (ctx) => SimpleDialog(
        title: const Text('ほかの旅から持ち物を写す'),
        children: [
          for (final o in others) SimpleDialogOption(onPressed: () => Navigator.pop(ctx, o), child: Text('${str(o['title']).isEmpty ? '名前のない旅' : o['title']}（${listOf(o, 'packing').length}$kNbsp個）')),
        ],
      ),
    );
    if (src == null) return;
    var n = 0;
    widget.store.editTrip(str(widget.t['id']), (t) {
      final have = {for (final x in listOf(t, 'packing')) str(x['name'])};
      for (final x in listOf(src, 'packing')) {
        if (have.contains(str(x['name']))) continue;
        listOf(
          t,
          'packing',
        ).add({'id': uid(), 'group': x['group'], 'name': x['name'], 'must': boolOf(x['must']), 'owner': '', 'done': false, 'share': boolOf(x['share']), 'doneBy': <String, dynamic>{}});
        n++;
      }
    });
    if (mounted) toast(context, n > 0 ? '持ち物を $n$kNbsp個写しました。' : '写す持ち物はありませんでした（すべて入っています）。');
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.t, store = widget.store;
    final c = context.km1;
    final ps = listOf(t, 'packing');
    final per = packPer(t);
    final members = listOf(t, 'members');
    if (who != null && findById(members, who) == null) who = null;
    final done = ps.where((p) => packIsDone(t, p, who)).length;
    final others = store.current.trips.where((x) => x['id'] != t['id'] && listOf(x, 'packing').isNotEmpty).isNotEmpty;
    final sv = listOf(t, 'souvenirs');
    return PageBody(
      children: [
        Sec(
          head: SecHead(
            '持ち物',
            count: '$done / ${ps.length}$kNbsp個',
            actions: [
              OutlinedButton.icon(
                onPressed: _preset,
                icon: const Km1BIcon(Km1BIconName.taskList, size: Km1Size.iconSm),
                label: const Text('よく使う持ち物をまとめて追加'),
              ),
              if (others)
                OutlinedButton.icon(
                  onPressed: _copyFrom,
                  icon: const Km1BIcon(Km1BIconName.copy, size: Km1Size.iconSm),
                  label: const Text('ほかの旅から写す'),
                ),
            ],
          ),
          children: [
            if (per) ...[
              const SizedBox(height: Km1Space.md),
              LabeledFieldRow(
                label: 'だれの準備を見るか',
                child: DropdownButton<String?>(
                  icon: const Km1BIcon(Km1BIconName.chevronDown, size: Km1Size.iconSm),
                  value: who,
                  items: [
                    const DropdownMenuItem(value: null, child: Text('全体（みんなで 1 つの物と全体の印）')),
                    for (final m in members) DropdownMenuItem(value: str(m['id']), child: Text(str(m['name']))),
                  ],
                  onChanged: (v) => setState(() => who = v),
                ),
              ),
            ],
            if (ps.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: Km1Space.md),
                child: Km1Meter(label: '準備できた持ち物', value: done.toDouble(), max: ps.length.toDouble(), valueText: '$done / ${ps.length}$kNbsp個', compact: true, tone: Km1MeterTone.brand),
              ),
            for (final g in packGroups(t))
              if (ps.any((p) => p['group'] == g)) ...[
                Padding(
                  padding: const EdgeInsets.only(top: Km1Space.lg, bottom: Km1Space.xs),
                  child: Text(g, style: Km1Text.body1Strong.copyWith(color: c.ink)),
                ),
                Divided([
                  for (final p in ps.where((p) => p['group'] == g))
                    Row(
                      children: [
                        Checkbox(value: packIsDone(t, p, who), onChanged: (v) => _toggle(p, v ?? false), semanticLabel: '${p['name']}を準備した'),
                        Expanded(
                          child: InkWell(
                            onTap: () => packDialog(context, store, t, p),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(vertical: Km1Space.sm),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text('${boolOf(p['must']) ? '★ ' : ''}${p['name']}', style: Km1Text.body1.copyWith(color: c.ink)),
                                  if (boolOf(p['share']) || str(p['owner']).isNotEmpty)
                                    Text([if (boolOf(p['share'])) 'みんなで 1 つ', if (str(p['owner']).isNotEmpty) '担当 ${p['owner']}'].join(' · '), style: Km1Text.caption1.copyWith(color: c.inkSecondary)),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                ]),
              ],
            if (ps.isEmpty) const EmptyRow('持ち物はまだありません。「よく使う持ち物をまとめて追加」で一通り入れて、要らない物を消すのが早いです。'),
            const SizedBox(height: Km1Space.lg),
            Row(
              children: [
                DropdownButton<String>(
                  icon: const Km1BIcon(Km1BIconName.chevronDown, size: Km1Size.iconSm),
                  value: packGroups(t).contains(group) ? group : kPackGroups.first,
                  items: [for (final g in packGroups(t)) DropdownMenuItem(value: g, child: Text(g))],
                  onChanged: (v) => setState(() => group = v ?? group),
                ),
                const SizedBox(width: Km1Space.sm),
                Expanded(
                  child: TextField(
                    controller: ctl,
                    decoration: const InputDecoration(hintText: '持ち物の名前'),
                    onSubmitted: (_) => _add(),
                  ),
                ),
                const SizedBox(width: Km1Space.sm),
                OutlinedButton(onPressed: _add, child: const Text('追加')),
              ],
            ),
            if (per) const Note('「各自で持つ」物は人ごとに準備の印を付けます。「みんなで 1 つ」の物は担当の人が持ちます。開いて持ち方を変えられます。'),
          ],
        ),
        Sec(
          head: SecHead('お土産', count: '${sv.length}$kNbsp件', actions: [addButton('お土産を追加', () => souvDialog(context, store, t))]),
          children: [
            if (sv.isEmpty)
              const EmptyRow('誰に何を買うかを入れておくと、買い忘れを防げます。')
            else
              Divided([
                for (final x in sv)
                  Km1ListItem(
                    title: str(x['what']),
                    description: [if (str(x['to']).isNotEmpty) '${x['to']}へ', if (numOf(x['budget']) != 0) '予算 ${yen(numOf(x['budget']))}'].join(' · '),
                    metaWidget: boolOf(x['done']) ? const Km1Badge('買った', appearance: Km1BadgeAppearance.success) : null,
                    onTap: () => souvDialog(context, store, t, x),
                  ),
              ]),
          ],
        ),
      ],
    );
  }
}

class LabeledFieldRow extends StatelessWidget {
  const LabeledFieldRow({super.key, required this.label, required this.child});
  final String label;
  final Widget child;
  @override
  Widget build(BuildContext context) => Wrap(
    crossAxisAlignment: WrapCrossAlignment.center,
    spacing: Km1Space.md,
    children: [
      Text(label, style: Km1Text.body1Strong.copyWith(color: context.km1.ink)),
      child,
    ],
  );
}
