// 画面で共通に使う部品。KM1 の部品に、このアプリの決まり（分類の色と模様、入力欄の形）を足したもの。
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../data/trip.dart';
import '../km1/km1_icons_b.dart';
import '../km1/km1_theme.dart';
import '../km1/km1_widgets.dart';

export '../km1/km1_icons_b.dart';
export '../km1/km1_theme.dart';
export '../km1/km1_widgets.dart';

const kNbsp = ' ';

Color catColor(String name) => switch (name) {
  'blue' => Km1Category.blue,
  'marigold' => Km1Category.marigold,
  'teal' => Km1Category.teal,
  'pumpkin' => Km1Category.pumpkin,
  'grape' => Km1Category.grape,
  'lime' => Km1Category.lime,
  'cranberry' => Km1Category.cranberry,
  'cyan' => Km1Category.cyan,
  'brown' => Km1Category.brown,
  'pink' => Km1Category.pink,
  'green' => Km1Category.green,
  'berry' => Km1Category.berry,
  _ => Km1Category.gray,
};

Km1Pattern patternOf(String name) => Km1Pattern.values.firstWhere((p) => p.name == name, orElse: () => Km1Pattern.solid);

/// 予定の種類の印（色と模様の両方で見分ける。KM1-COL-001）
class CatMark extends StatelessWidget {
  const CatMark(this.catId, {super.key, this.label = false});
  final dynamic catId;
  final bool label;
  @override
  Widget build(BuildContext context) {
    final c = catOf(catId);
    return Km1CategoryMark(color: catColor(c.color), pattern: patternOf(c.pattern), label: label ? c.label : null);
  }
}

Widget catLegend(Iterable<String> ids) {
  final cs = [for (final id in ids) catOf(id)];
  return Km1CategoryLegend(
    label: '予定の種類の見分け方',
    entries: [for (final c in cs) Km1LegendEntry(c.label, color: catColor(c.color), pattern: patternOf(c.pattern))],
  );
}

Color coverColor(BuildContext context, dynamic id) => switch (str(id)) {
  'teal' => Km1Category.teal,
  'pumpkin' => Km1Category.darkOrange,
  'grape' => Km1Category.grape,
  'cranberry' => Km1Category.cranberry,
  'green' => Km1Category.green,
  _ => context.km1.brandBand,
};

/// まとまりの見出し（太い罫つき）と右端の操作
class SecHead extends StatelessWidget {
  const SecHead(this.title, {super.key, this.count, this.actions = const [], this.sub});
  final String title;
  final String? count, sub;
  final List<Widget> actions;
  @override
  Widget build(BuildContext context) {
    final c = context.km1;
    return Semantics(
      header: true,
      child: Container(
        decoration: BoxDecoration(
          border: Border(
            bottom: BorderSide(color: c.ink, width: Km1Size.strokeThick),
          ),
        ),
        padding: const EdgeInsets.only(bottom: Km1Space.smNudge, top: Km1Space.sm),
        child: Wrap(
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: Km1Space.sm,
          runSpacing: Km1Space.xs,
          children: [
            Text(title, style: Km1Text.subtitle1.copyWith(color: c.ink)),
            if (count != null)
              Text(
                count!,
                style: Km1Text.body1Strong.copyWith(color: c.inkSecondary, fontFeatures: const [FontFeature.tabularFigures()]),
              ),
            if (sub != null) Text(sub!, style: Km1Text.caption1.copyWith(color: c.inkSecondary)),
            ...actions,
          ],
        ),
      ),
    );
  }
}

/// まとまり（見出し＋中身）。まとまりの間は 32
class Sec extends StatelessWidget {
  const Sec({super.key, required this.head, required this.children});
  final Widget head;
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: Km1Space.xxxl),
    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [head, ...children]),
  );
}

/// 一覧の行の間の細い罫
class Divided extends StatelessWidget {
  const Divided(this.children, {super.key});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) {
    final c = context.km1;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var i = 0; i < children.length; i++)
          DecoratedBox(
            decoration: BoxDecoration(
              border: i == children.length - 1 ? null : Border(bottom: BorderSide(color: c.strokeSubtle)),
            ),
            child: children[i],
          ),
      ],
    );
  }
}

class EmptyRow extends StatelessWidget {
  const EmptyRow(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: Km1Space.md),
    child: Text(text, style: Km1Text.body1Para.copyWith(color: context.km1.inkSecondary)),
  );
}

class Note extends StatelessWidget {
  const Note(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: Km1Space.sm),
    child: Text(text, style: Km1Text.caption1.copyWith(color: context.km1.inkSecondary)),
  );
}

/// 小さい追加ボタン（見出しの右）
Widget addButton(String label, VoidCallback onPressed, {Km1BIconName icon = Km1BIconName.add}) => OutlinedButton.icon(
  onPressed: onPressed,
  icon: Km1BIcon(icon, size: Km1Size.iconSm),
  label: Text(label),
);

/// お知らせ（種類の言葉を必ず付ける）
enum AlertKind { info, warning, danger, success }

class Alert extends StatelessWidget {
  const Alert({super.key, required this.kind, required this.title, this.text, this.actions = const []});
  final AlertKind kind;
  final String title;
  final String? text;
  final List<Widget> actions;
  @override
  Widget build(BuildContext context) {
    final c = context.km1;
    final (Color ink, Color tint, Km1BIconName icon, String word) = switch (kind) {
      AlertKind.info => (c.infoInk, c.infoTint, Km1BIconName.statusInfo, '情報：'),
      AlertKind.warning => (c.warningInk, c.warningTint, Km1BIconName.statusWarning, '注意：'),
      AlertKind.danger => (c.dangerInk, c.dangerTint, Km1BIconName.statusError, 'エラー：'),
      AlertKind.success => (c.successInk, c.successTint, Km1BIconName.statusSuccess, '成功：'),
    };
    return Container(
      padding: const EdgeInsets.all(Km1Space.md),
      decoration: BoxDecoration(
        color: tint,
        borderRadius: BorderRadius.circular(Km1Radius.lg),
        border: Border(
          left: BorderSide(color: ink, width: Km1Size.strokeAccent),
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Km1BIcon(icon, color: ink),
          const SizedBox(width: Km1Space.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(
                        text: word,
                        style: TextStyle(color: ink),
                      ),
                      TextSpan(text: title),
                    ],
                  ),
                  style: Km1Text.body1Strong.copyWith(color: c.ink),
                ),
                if (text != null)
                  Padding(
                    padding: const EdgeInsets.only(top: Km1Space.xs),
                    child: Text(text!, style: Km1Text.body1Para.copyWith(color: c.ink)),
                  ),
                if (actions.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: Km1Space.sm),
                    child: Wrap(spacing: Km1Space.sm, runSpacing: Km1Space.sm, children: actions),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// 画面の中身の幅（720 で左寄せ）
class PageBody extends StatelessWidget {
  const PageBody({super.key, required this.children, this.padding});
  final List<Widget> children;
  final EdgeInsets? padding;
  @override
  Widget build(BuildContext context) {
    final w = MediaQuery.sizeOf(context).width;
    final side = w < Km1Breakpoint.md ? Km1Space.lg : Km1Space.xxl;
    return ListView(
      padding: padding ?? EdgeInsets.fromLTRB(side, Km1Space.xl, side, Km1Space.xxxl * 2),
      children: [
        Align(
          alignment: AlignmentDirectional.topStart,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: Km1Size.contentWidth),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
          ),
        ),
      ],
    );
  }
}

void toast(BuildContext context, String text, {String? action, VoidCallback? onAction}) {
  final m = ScaffoldMessenger.of(context);
  m.hideCurrentSnackBar();
  m.showSnackBar(
    SnackBar(
      content: Text(text),
      action: action == null ? null : SnackBarAction(label: action, onPressed: onAction ?? () {}),
      duration: Duration(seconds: action == null ? 4 : 8),
    ),
  );
}

Future<void> openUrl(BuildContext context, String url) async {
  final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  if (!ok && context.mounted) toast(context, 'リンクを開けませんでした。');
}

String mapSearchUrl(String q) => 'https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent(q)}';
String mapRouteUrl(String from, String to, String mode) {
  final tm = switch (mode) {
    'walk' => 'walking',
    'bike' => 'bicycling',
    'car' => 'driving',
    _ => 'transit',
  };
  return 'https://www.google.com/maps/dir/?api=1&origin=${Uri.encodeComponent(from)}&destination=${Uri.encodeComponent(to)}&travelmode=$tm';
}

/// 予定の地図のリンク（場所があれば場所、移動なら経路）
String? itemMapUrl(J t, J it) {
  final dest = str(t['destination']);
  if (it['cat'] == 'move') {
    if (str(it['from']).isEmpty || str(it['to']).isEmpty) return null;
    return mapRouteUrl(str(it['from']), str(it['to']), str(it['mode']));
  }
  if (str(it['place']).isEmpty) return null;
  final p = str(it['place']);
  return mapSearchUrl(dest.isNotEmpty && !p.contains(dest) ? '$p $dest' : p);
}
