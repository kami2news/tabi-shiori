// 共有リンクを作る（HTML 版と同じリンク。受け取った人は HTML 版でも Flutter 版でも開ける）
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../data/share.dart';
import '../data/trip.dart';
import 'common.dart';

Future<void> shareDialog(BuildContext context, J t) => showDialog(
  context: context,
  builder: (_) => _ShareDialog(t: t),
);

class _ShareDialog extends StatefulWidget {
  const _ShareDialog({required this.t});
  final J t;
  @override
  State<_ShareDialog> createState() => _ShareDialogState();
}

class _ShareDialogState extends State<_ShareDialog> {
  final o = ShareOptions();
  late String url = shareUrl(widget.t, o);

  void _remake() => setState(() => url = shareUrl(widget.t, o));

  Widget _opt(String label, bool v, void Function(bool) set) => CheckboxListTile(
    contentPadding: EdgeInsets.zero,
    controlAffinity: ListTileControlAffinity.leading,
    value: v,
    title: Text(label),
    onChanged: (x) {
      set(x ?? false);
      _remake();
    },
  );

  @override
  Widget build(BuildContext context) {
    final c = context.km1;
    final len = url.length;
    return AlertDialog(
      title: Text('「${str(widget.t['title']).isEmpty ? '名前のない旅' : widget.t['title']}」を共有'),
      content: SizedBox(
        width: Km1Size.dialogWidth,
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('リンクを開いた人は、ログインもアプリもなしで、この旅をそのまま見て、自分の一覧に入れられます。旅のデータはリンクの中に入るので、どこのサーバーにも残りません。'),
              const SizedBox(height: Km1Space.md),
              Text('リンクに入れるもの', style: Km1Text.body1Strong.copyWith(color: c.ink)),
              _opt('費用・予算・立て替え', o.money, (v) => o.money = v),
              _opt('連絡先と宿の電話番号', o.phones, (v) => o.phones = v),
              _opt('予約番号（番号だけで予約を変えられるサイトもあるので、ふつうは入れません）', o.bookno, (v) => o.bookno = v),
              if (widget.t['coverPhoto'] != null) _opt('表紙の写真（リンクがとても長くなります）', o.photo, (v) => o.photo = v),
              const SizedBox(height: Km1Space.sm),
              TextField(controller: TextEditingController(text: url), readOnly: true, maxLines: 3, minLines: 2),
              Note(
                'リンクの長さ ${len.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',')}$kNbsp文字。${len > 8000 ? 'とても長いので、SMS では途中で切れることがあります。LINE やメールで送ります。' : 'LINE やメールに貼り付けて送れます。'}',
              ),
              const Note('あとで旅を直したときは、もう一度リンクを作って送ります。受け取った人の手元の旅は、自動では新しくなりません。'),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('閉じる')),
        FilledButton.icon(
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: url));
            if (context.mounted) {
              Navigator.pop(context);
              toast(context, '共有リンクをコピーしました。');
            }
          },
          icon: const Km1BIcon(Km1BIconName.copy, size: Km1Size.iconSm),
          label: const Text('リンクをコピー'),
        ),
      ],
    );
  }
}
