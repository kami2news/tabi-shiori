// 旅の一覧
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../data/share.dart';
import '../data/trip.dart';
import '../state/store.dart';
import 'common.dart';
import 'form.dart';
import 'shortcuts.dart';

class ListScreen extends ConsumerWidget {
  const ListScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final st = ref.watch(storeProvider);
    final store = ref.read(storeProvider.notifier);
    final c = context.km1;
    final trips = sortedTrips(st.trips);
    final now = today();
    final traveling = trips.where((t) => countdown(t, now)?.kind == CountKind.now).toList();
    final upcoming = trips.where((t) => countdown(t, now)?.kind != CountKind.now && countdown(t, now)?.kind != CountKind.past).toList();
    final past = trips.where((t) => countdown(t, now)?.kind == CountKind.past).toList();

    Widget row(J t) {
      final cd = countdown(t, now);
      final sub = [tripRange(t), if (pd(t['start']) != null) nightsLabel(tripDays(t)), str(t['destination'])].where((s) => s.isNotEmpty).join(' · ');
      return Km1ListItem(
        title: str(t['title']).isEmpty ? '名前のない旅' : str(t['title']),
        description: sub.isEmpty ? '日にち未定' : sub,
        category: coverColor(context, t['cover']),
        metaWidget: cd == null
            ? null
            : Km1Badge(
                cd.text,
                appearance: switch (cd.kind) {
                  CountKind.now => Km1BadgeAppearance.brand,
                  CountKind.future => cd.n <= 7 ? Km1BadgeAppearance.warning : Km1BadgeAppearance.neutral,
                  CountKind.past => Km1BadgeAppearance.neutral,
                },
              ),
        onTap: () => context.push('/trip/${t['id']}'),
      );
    }

    return UndoShortcuts(
      child: Scaffold(
        body: SafeArea(
          child: !st.loaded
              ? const PageBody(children: [Km1Skeleton(lines: 4)])
              : PageBody(
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Semantics(
                                header: true,
                                child: Text('旅のしおり', style: Km1Text.title.copyWith(color: c.ink)),
                              ),
                              Text('旅 ${trips.length}$kNbsp件', style: Km1Text.body1.copyWith(color: c.inkSecondary)),
                            ],
                          ),
                        ),
                        IconButton(tooltip: 'すべての旅から探す', onPressed: () => context.push('/search'), icon: const Km1BIcon(Km1BIconName.search)),
                        _Menu(store: store),
                        const SizedBox(width: Km1Space.xs),
                        FilledButton(onPressed: () => newTripDialog(context, store), child: const Text('新しい旅')),
                      ],
                    ),
                    const SizedBox(height: Km1Space.xxl),
                    if (st.saveFailed)
                      const Padding(
                        padding: EdgeInsets.only(bottom: Km1Space.lg),
                        child: Alert(kind: AlertKind.warning, title: 'この端末に保存できませんでした', text: '端末の空きを確かめてください。メニューの「データを書き出す」で写しを残せます。'),
                      ),
                    if (trips.isEmpty)
                      Km1EmptyState(
                        title: 'まだ旅がありません',
                        body: '「新しい旅」から行き先と日にちを入れると、日ごとの予定を組み立てられます。見本の旅（金沢 2泊3日）で使い方を見ることもできます。',
                        action: OutlinedButton(
                          onPressed: () {
                            final t = sampleTrip();
                            store.addTrip(t);
                            context.push('/trip/${t['id']}');
                          },
                          child: const Text('見本の旅を入れる'),
                        ),
                      )
                    else ...[
                      if (traveling.isNotEmpty) ...[
                        const Km1ListSectionHeader(title: '旅行中'),
                        Divided([for (final t in traveling) row(t)]),
                        const SizedBox(height: Km1Space.xxxl),
                      ],
                      if (upcoming.isNotEmpty) ...[
                        Km1ListSectionHeader(title: 'これからの旅', count: upcoming.length),
                        Divided([for (final t in upcoming) row(t)]),
                        const SizedBox(height: Km1Space.xxxl),
                      ],
                      if (past.isNotEmpty) ...[
                        Km1ListSectionHeader(title: '終わった旅', count: past.length),
                        Divided([for (final t in past) row(t)]),
                      ],
                    ],
                    const SizedBox(height: Km1Space.xxxl),
                    Text('designed by KM1', style: Km1Text.caption1.copyWith(color: c.inkSecondary)),
                  ],
                ),
        ),
      ),
    );
  }
}

class _Menu extends StatelessWidget {
  const _Menu({required this.store});
  final TripStore store;
  @override
  Widget build(BuildContext context) => MenuAnchor(
    menuChildren: [
      MenuItemButton(
        onPressed: () {
          final t = sampleTrip();
          store.addTrip(t);
          context.push('/trip/${t['id']}');
        },
        child: const Text('見本の旅を入れる'),
      ),
      MenuItemButton(onPressed: () => openSharedLinkDialog(context), child: const Text('共有リンクを開く')),
      MenuItemButton(onPressed: () => exportDialog(context, store), child: const Text('データを書き出す')),
      MenuItemButton(onPressed: () => importDialog(context, store), child: const Text('データを読み込む')),
    ],
    builder: (context, ctl, _) => IconButton(tooltip: 'そのほかの操作', onPressed: () => ctl.isOpen ? ctl.close() : ctl.open(), icon: const Km1BIcon(Km1BIconName.more)),
  );
}

Future<void> newTripDialog(BuildContext context, TripStore store) async {
  String? newId;
  await formDialog(
    context,
    title: '新しい旅',
    fields: const [
      F('title', '旅の名前', required: true, hint: '例：金沢 2泊3日'),
      F('destination', '行き先', hint: '例：石川県金沢市'),
      F('start', '出発日', required: true, hint: '例：2026-12-24', half: true),
      F('end', '最終日', required: true, hint: '日帰りなら出発日と同じ日', half: true),
      F('members', '参加する人', hint: '「、」で区切ります。例：あや、けい、みお。あとからでも足せます'),
    ],
    validate: (o) {
      final s = pd(_normDate(str(o['start']))), e = pd(_normDate(str(o['end'])));
      if (s == null) return 'start|出発日を「2026-12-24」の形で入力してください。';
      if (e == null) return 'end|最終日を「2026-12-26」の形で入力してください。';
      if (e.isBefore(s)) return 'end|最終日は出発日と同じか、それより後の日にしてください。';
      if (diffDays(s, e) > 59) return 'end|60 日までの旅にしてください。';
      return null;
    },
    onSave: (r, _) {
      final s = pd(_normDate(str(r['start'])))!, e = pd(_normDate(str(r['end'])))!;
      final t = newTrip(title: str(r['title']), destination: str(r['destination']), start: iso(s), days: diffDays(s, e) + 1, members: splitMembers(str(r['members'])));
      store.addTrip(t);
      newId = str(t['id']);
    },
  );
  if (newId != null && context.mounted) {
    context.push('/trip/$newId');
    toast(context, '旅を作りました。日ごとに予定を足していきます。');
  }
}

/// 2026/12/24・2026-12-24・20261224 を 2026-12-24 に
String _normDate(String s) {
  s = toHalf(s).trim();
  final m = RegExp(r'^(\d{4})[-/年.]?(\d{1,2})[-/月.]?(\d{1,2})日?$').firstMatch(s);
  if (m == null) return s;
  return '${m[1]}-${m[2]!.padLeft(2, '0')}-${m[3]!.padLeft(2, '0')}';
}

Future<void> exportDialog(BuildContext context, TripStore store) {
  final json = store.exportJson();
  return showDialog(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('データを書き出す'),
      content: SizedBox(
        width: Km1Size.dialogWidth,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('次の文字をまるごとコピーして、メモアプリなどに残しておきます。別の端末では「データを読み込む」に貼り付けます。HTML 版の旅のしおりとも同じ形です。'),
            const SizedBox(height: Km1Space.md),
            LabeledField(
              label: '旅 ${store.current.trips.length}$kNbsp件のデータ',
              child: TextField(controller: TextEditingController(text: json), readOnly: true, maxLines: 8, minLines: 4),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('閉じる')),
        FilledButton(
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: json));
            if (ctx.mounted) {
              Navigator.pop(ctx);
              toast(context, 'データをコピーしました。');
            }
          },
          child: const Text('コピー'),
        ),
      ],
    ),
  );
}

Future<void> importDialog(BuildContext context, TripStore store) => formDialog(
  context,
  title: 'データを読み込む',
  intro: const Text('「データを書き出す」でコピーした文字を貼り付けます。同じ旅があれば、読み込んだ内容で置き換えます。'),
  fields: const [F('json', '書き出したデータ', type: FType.multiline, required: true)],
  validate: (o) {
    try {
      store.importJson(str(o['json']));
      return null;
    } on FormatException catch (e) {
      return 'json|読み込めませんでした（${e.message}）。書き出した文字をまるごと貼り付けてください。';
    } catch (_) {
      return 'json|読み込めませんでした。書き出した文字をまるごと貼り付けてください。';
    }
  },
  onSave: (_, _) => toast(context, 'データを読み込みました。'),
);

Future<void> openSharedLinkDialog(BuildContext context) => formDialog(
  context,
  title: '共有リンクを開く',
  intro: const Text('受け取った共有リンク（https://kami2news.github.io/tabi-shiori/#share=… の形）を貼り付けます。'),
  fields: const [F('url', '共有リンク', type: FType.multiline, required: true)],
  validate: (o) {
    try {
      readShared(str(o['url']));
      return null;
    } catch (_) {
      return 'url|共有リンクを読めませんでした。リンクが途中で切れていないか確かめてください。';
    }
  },
  onSave: (r, _) {
    final s = str(r['url']);
    final i = s.indexOf('share=');
    context.push(Uri(path: '/shared', queryParameters: {'code': i >= 0 ? s.substring(i + 6) : s}).toString());
  },
);
