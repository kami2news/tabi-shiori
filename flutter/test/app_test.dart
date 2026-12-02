// 画面の通し確認：見本の旅を入れて、各タブとしおりが組み立てられること
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tabi_shiori/main.dart';
import 'package:tabi_shiori/state/store.dart';

class MemStorage implements DocStorage {
  String? v;
  @override
  Future<String?> read() async => v;
  @override
  Future<bool> write(String json) async {
    v = json;
    return true;
  }
}

void main() {
  testWidgets('一覧 → 見本の旅 → 各タブ → しおり', (tester) async {
    tester.view.physicalSize = const Size(1280, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final mem = MemStorage();
    await tester.pumpWidget(ProviderScope(overrides: [storageProvider.overrideWithValue(mem)], child: const TabiApp()));
    await tester.pumpAndSettle();
    expect(find.text('まだ旅がありません'), findsOneWidget);
    await tester.tap(find.text('見本の旅を入れる'));
    await tester.pumpAndSettle();
    expect(find.text('金沢 2泊3日'), findsWidgets);
    expect(find.text('北陸新幹線で金沢へ'), findsOneWidget);
    for (final tab in ['行きたい所', 'おすすめ', '持ち物・お土産', '予算', '予約・宿', 'きまり・メモ', '基本情報', '日程']) {
      await tester.tap(find.widgetWithText(Tab, tab));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: tab);
    }
    // 1 行で追加
    await tester.enterText(find.byType(TextField).first, '16:00 金沢城公園を歩く');
    await tester.pump();
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(find.text('金沢城公園を歩く'), findsOneWidget);
    // 元に戻す
    await tester.tap(find.byTooltip('元に戻す'));
    await tester.pumpAndSettle();
    expect(find.text('金沢城公園を歩く'), findsNothing);
    await tester.tap(find.text('しおりを見る'));
    await tester.pumpAndSettle();
    expect(find.text('旅の概要'), findsOneWidget);
    await tester.pump(const Duration(seconds: 1));
    expect(mem.v, contains('金沢 2泊3日'));
  });
}
