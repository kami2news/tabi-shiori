// 旅のしおり（Flutter 版）
//
// 設計メモ（KM1 AGENTS.md 2.3）
//   主役:        旅の一覧では「次の旅まであと何日か」、旅の画面では日ごとの予定
//   主役の見せ方: 一覧の先頭（数のない画面）。予算のタブだけ計器（Readout）
//   次の一歩:     一覧は「新しい旅」、日程は「予定を追加」（1 行で追加も）
//   画面の型:     一覧 → 追加 / 一覧・詳細
//   まとまり:     日ごと、行きたい所、持ち物、予算、予約・宿、きまり・メモ、基本情報
//   使う部品:     Km1ListItem・Km1ListSectionHeader・Km1Readout・Km1Badge・Km1EmptyState・Km1CategoryMark
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'km1/km1_theme.dart';
import 'ui/booklet_screen.dart';
import 'ui/list_screen.dart';
import 'ui/search_screen.dart';
import 'ui/shared_screen.dart';
import 'ui/trip_screen.dart';

void main() {
  // Web で HTML 版の共有リンク（…/#share=…）を開いたときは、その旅を見せる
  String? share;
  if (kIsWeb) {
    final f = Uri.base.fragment;
    final i = f.indexOf('share=');
    if (i >= 0) share = f.substring(i + 6);
  }
  runApp(ProviderScope(child: TabiApp(initialShare: share)));
}

GoRouter buildRouter({String? initialShare}) => GoRouter(
  initialLocation: initialShare != null ? '/shared' : '/',
  routes: [
    GoRoute(path: '/', builder: (_, _) => const ListScreen()),
    GoRoute(path: '/search', builder: (_, _) => const SearchScreen()),
    GoRoute(
      path: '/shared',
      builder: (_, s) => SharedScreen(code: s.uri.queryParameters['code'] ?? initialShare ?? ''),
    ),
    GoRoute(
      path: '/trip/:id',
      builder: (_, s) => TripScreen(id: s.pathParameters['id']!, tab: s.uri.queryParameters['tab'] ?? 'schedule', focusId: s.uri.queryParameters['item']),
    ),
    GoRoute(
      path: '/shiori/:id',
      builder: (_, s) => BookletScreen(id: s.pathParameters['id']!),
    ),
  ],
);

class TabiApp extends StatefulWidget {
  const TabiApp({super.key, this.initialShare});
  final String? initialShare;
  @override
  State<TabiApp> createState() => _TabiAppState();
}

class _TabiAppState extends State<TabiApp> {
  late final router = buildRouter(initialShare: widget.initialShare);
  @override
  Widget build(BuildContext context) => MaterialApp.router(
    title: '旅のしおり',
    debugShowCheckedModeBanner: false,
    theme: Km1Theme.light(),
    darkTheme: Km1Theme.dark(),
    themeMode: ThemeMode.system,
    locale: const Locale('ja', 'JP'),
    supportedLocales: const [Locale('ja', 'JP')],
    localizationsDelegates: GlobalMaterialLocalizations.delegates,
    routerConfig: router,
  );
}
