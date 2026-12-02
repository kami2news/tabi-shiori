// すべての旅から探す（ひらがなとカタカナ、全角と半角は区別しない）
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../data/recommend.dart';
import '../state/store.dart';
import 'common.dart';

class SearchScreen extends ConsumerStatefulWidget {
  const SearchScreen({super.key});
  @override
  ConsumerState<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends ConsumerState<SearchScreen> {
  String q = '';
  @override
  Widget build(BuildContext context) {
    final st = ref.watch(storeProvider);
    final hits = searchTrips(st.trips, q);
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(tooltip: '戻る', onPressed: () => context.canPop() ? context.pop() : context.go('/'), icon: const Km1BIcon(Km1BIconName.chevronLeft)),
        title: const Text('すべての旅から探す'),
      ),
      body: SafeArea(
        child: PageBody(
          children: [
            TextField(
              autofocus: true,
              decoration: const InputDecoration(
                hintText: '予定・場所・持ち物・宿・メモなど',
                prefixIcon: Padding(
                  padding: EdgeInsets.all(Km1Space.mdNudge),
                  child: Km1BIcon(Km1BIconName.search, size: Km1Size.iconSm),
                ),
              ),
              onChanged: (s) => setState(() => q = s),
            ),
            const SizedBox(height: Km1Space.xl),
            if (q.trim().isEmpty)
              const EmptyRow('探す言葉を入れると、すべての旅の予定・場所・持ち物・お土産・宿・連絡先・メモ・きまり・参加する人から探します。')
            else if (hits.isEmpty)
              EmptyRow('「$q」は見つかりませんでした。言葉を短くすると見つかることがあります。')
            else ...[
              Km1ListSectionHeader(title: '見つかったもの', count: hits.length),
              Divided([
                for (final h in hits)
                  Km1ListItem(
                    title: h.title.isEmpty ? '（名前なし）' : h.title,
                    description: '${h.kind} · ${h.sub}',
                    onTap: () => context.push(Uri(path: '/trip/${h.trip['id']}', queryParameters: {'tab': h.tab, if (h.kind == '予定' && h.id != null) 'item': h.id}).toString()),
                  ),
              ]),
            ],
          ],
        ),
      ),
    );
  }
}
