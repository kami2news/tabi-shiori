// 旅の画面：上に旅の名前と日にち、下にタブ（日程・行きたい所・おすすめ・持ち物・予算・予約と宿・きまりとメモ・基本情報）
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../data/trip.dart';
import '../state/store.dart';
import 'common.dart';
import 'panels_a.dart';
import 'panels_b.dart';
import 'share_dialog.dart';
import 'shortcuts.dart';

const kTabs = <(String, String)>[('schedule', '日程'), ('wish', '行きたい所'), ('recommend', 'おすすめ'), ('packing', '持ち物・お土産'), ('budget', '予算'), ('stay', '予約・宿'), ('notes', 'きまり・メモ'), ('info', '基本情報')];

class TripScreen extends ConsumerStatefulWidget {
  const TripScreen({super.key, required this.id, this.tab = 'schedule', this.focusId});
  final String id, tab;
  final String? focusId;
  @override
  ConsumerState<TripScreen> createState() => _TripScreenState();
}

class _TripScreenState extends ConsumerState<TripScreen> with SingleTickerProviderStateMixin {
  late final TabController tabs = TabController(length: kTabs.length, vsync: this, initialIndex: _indexOf(widget.tab));

  int _indexOf(String id) => kTabs.indexWhere((t) => t.$1 == id).clamp(0, kTabs.length - 1);

  void goTab(String id) => tabs.animateTo(_indexOf(id));

  @override
  void didUpdateWidget(TripScreen old) {
    super.didUpdateWidget(old);
    if (old.tab != widget.tab) goTab(widget.tab);
  }

  @override
  void dispose() {
    tabs.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final st = ref.watch(storeProvider);
    final store = ref.read(storeProvider.notifier);
    final c = context.km1;
    final t = st.trip(widget.id);
    if (!st.loaded) {
      return const Scaffold(
        body: SafeArea(child: PageBody(children: [Km1Skeleton(lines: 5)])),
      );
    }
    if (t == null) {
      return Scaffold(
        appBar: AppBar(),
        body: PageBody(
          children: [
            Km1EmptyState(
              title: 'この旅は一覧にありません',
              body: '削除したか、別の端末で作った旅です。別の端末の旅は「データを書き出す」と「データを読み込む」で移せます。',
              action: OutlinedButton(onPressed: () => context.go('/'), child: const Text('旅の一覧へ')),
            ),
          ],
        ),
      );
    }
    final names = memberNames(t);
    final cd = countdown(t);
    final narrow = MediaQuery.sizeOf(context).width < Km1Breakpoint.lg;
    final head = [tripRange(t, withYear: true), if (pd(t['start']) != null) nightsLabel(tripDays(t)), if (cd != null) cd.text].where((s) => s.isNotEmpty).join(' · ');
    final sub = [str(t['destination']), if (names.isNotEmpty) '${names.length}$kNbsp人（${names.join('、')}）'].where((s) => s.isNotEmpty).join(' · ');
    return UndoShortcuts(
      child: Scaffold(
        appBar: AppBar(
          leading: IconButton(tooltip: '旅の一覧へ', onPressed: () => context.canPop() ? context.pop() : context.go('/'), icon: const Km1BIcon(Km1BIconName.chevronLeft)),
          titleSpacing: 0,
          title: Text(str(t['title']).isEmpty ? '名前のない旅' : str(t['title']), overflow: TextOverflow.ellipsis),
          actions: [
            const UndoButtons(),
            if (!narrow) ...[
              OutlinedButton.icon(
                onPressed: () => shareDialog(context, t),
                icon: const Km1BIcon(Km1BIconName.share, size: Km1Size.iconSm),
                label: const Text('共有'),
              ),
              const SizedBox(width: Km1Space.sm),
              FilledButton.icon(
                onPressed: () => context.push('/shiori/${t['id']}'),
                icon: const Km1BIcon(Km1BIconName.book, size: Km1Size.iconSm),
                label: const Text('しおりを見る'),
              ),
            ] else
              MenuAnchor(
                menuChildren: [
                  MenuItemButton(onPressed: () => context.push('/shiori/${t['id']}'), child: const Text('しおりを見る')),
                  MenuItemButton(onPressed: () => shareDialog(context, t), child: const Text('共有リンクを作る')),
                ],
                builder: (_, ctl, _) => IconButton(tooltip: 'しおり・共有', onPressed: () => ctl.isOpen ? ctl.close() : ctl.open(), icon: const Km1BIcon(Km1BIconName.more)),
              ),
            const SizedBox(width: Km1Space.sm),
          ],
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(76),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(Km1Space.lg, 0, Km1Space.lg, Km1Space.xs),
                  child: Text(
                    [head, sub].where((s) => s.isNotEmpty).join('　'),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: Km1Text.caption1.copyWith(color: c.inkSecondary),
                  ),
                ),
                TabBar(
                  controller: tabs,
                  isScrollable: true,
                  tabAlignment: TabAlignment.start,
                  tabs: [for (final x in kTabs) Tab(text: x.$2)],
                ),
              ],
            ),
          ),
        ),
        body: SafeArea(
          top: false,
          child: TabBarView(
            controller: tabs,
            children: [
              SchedulePanel(t: t, store: store, focusId: widget.focusId),
              WishPanel(t: t, store: store),
              RecommendPanel(t: t, store: store, goTab: goTab),
              PackingPanel(t: t, store: store),
              BudgetPanel(t: t, store: store),
              StayPanel(t: t, store: store),
              NotesPanel(t: t, store: store),
              InfoPanel(t: t, store: store),
            ],
          ),
        ),
      ),
    );
  }
}
