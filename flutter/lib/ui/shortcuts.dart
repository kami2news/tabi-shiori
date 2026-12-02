// 元に戻す（Ctrl+Z / ⌘Z）・やり直す（Ctrl+Shift+Z / ⌘⇧Z）
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../state/store.dart';
import 'common.dart';

class UndoShortcuts extends ConsumerWidget {
  const UndoShortcuts({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final store = ref.read(storeProvider.notifier);
    void undo() {
      if (!store.undo()) toast(context, '元に戻せる変更はありません。');
    }

    void redo() {
      if (!store.redo()) toast(context, 'やり直せる変更はありません。');
    }

    return CallbackShortcuts(
      bindings: {
        const SingleActivator(LogicalKeyboardKey.keyZ, control: true): undo,
        const SingleActivator(LogicalKeyboardKey.keyZ, meta: true): undo,
        const SingleActivator(LogicalKeyboardKey.keyZ, control: true, shift: true): redo,
        const SingleActivator(LogicalKeyboardKey.keyZ, meta: true, shift: true): redo,
      },
      child: Focus(autofocus: true, child: child),
    );
  }
}

/// 上のバーに置く「元に戻す」「やり直す」
class UndoButtons extends ConsumerWidget {
  const UndoButtons({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final st = ref.watch(storeProvider);
    final store = ref.read(storeProvider.notifier);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        IconButton(tooltip: '元に戻す', onPressed: () => st.canUndo ? store.undo() : toast(context, '元に戻せる変更はありません。'), icon: const Km1BIcon(Km1BIconName.undo)),
        IconButton(tooltip: 'やり直す', onPressed: () => st.canRedo ? store.redo() : toast(context, 'やり直せる変更はありません。'), icon: const Km1BIcon(Km1BIconName.redo)),
      ],
    );
  }
}
