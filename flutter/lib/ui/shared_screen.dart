// 共有リンクで受け取った旅
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../data/share.dart';
import '../data/trip.dart';
import '../state/store.dart';
import 'common.dart';
import 'panels_a.dart';

class SharedScreen extends ConsumerWidget {
  const SharedScreen({super.key, required this.code});
  final String code;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.km1;
    J? t;
    try {
      t = readShared(code);
    } catch (_) {}
    final st = ref.watch(storeProvider);
    final store = ref.read(storeProvider.notifier);
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(tooltip: '旅の一覧へ', onPressed: () => context.go('/'), icon: const Km1BIcon(Km1BIconName.chevronLeft)),
        title: const Text('共有された旅'),
      ),
      body: SafeArea(
        child: t == null
            ? PageBody(
                children: [
                  Alert(
                    kind: AlertKind.danger,
                    title: '共有リンクを読み込めませんでした',
                    text: 'リンクが途中で切れているかもしれません。送った人に、もう一度リンクを送ってもらってください。',
                    actions: [OutlinedButton(onPressed: () => context.go('/'), child: const Text('旅の一覧へ'))],
                  ),
                ],
              )
            : PageBody(
                children: [
                  Text('${tripRange(t, withYear: true)}　${nightsLabel(tripDays(t))}', style: Km1Text.body1.copyWith(color: c.inkSecondary)),
                  Text(str(t['title']).isEmpty ? '名前のない旅' : str(t['title']), style: Km1Text.title.copyWith(color: c.ink)),
                  Text(
                    [str(t['destination']), if (memberNames(t).isNotEmpty) '${memberNames(t).length}$kNbsp人（${memberNames(t).join('、')}）'].where((s) => s.isNotEmpty).join(' · '),
                    style: Km1Text.body1.copyWith(color: c.inkSecondary),
                  ),
                  const SizedBox(height: Km1Space.xl),
                  Alert(
                    kind: AlertKind.info,
                    title: 'まだ自分の一覧には入っていません',
                    text:
                        '入れると、日程・持ち物・しおりまで、ふつうの旅と同じように使えます。'
                        '${st.trip(str(t['id'])) != null ? '同じ旅がすでに一覧にあります。入れると、別の旅として足します（いまの旅は書き換えません）。' : ''}',
                    actions: [
                      FilledButton(
                        onPressed: () {
                          final x = cloneJ(t!);
                          if (st.trip(str(x['id'])) != null) x['id'] = uid();
                          store.addTrip(x);
                          context.go('/trip/${x['id']}');
                        },
                        child: Text(st.trip(str(t['id'])) != null ? '新しい旅として一覧に入れる' : '自分の一覧に入れて開く'),
                      ),
                      OutlinedButton(onPressed: () => context.go('/'), child: const Text('入れずに一覧へ戻る')),
                    ],
                  ),
                  const SizedBox(height: Km1Space.xxxl),
                  ItineraryTable(t: t),
                ],
              ),
      ),
    );
  }
}
