// 項目を足す・直すダイアログ（共通の形）。HTML 版 formDialog と同じ考え方：
// ラベルは欄の上、入力例は欄の説明に、エラーは欄の下に「何が起きたか＋どうするか」。
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../data/trip.dart';
import 'common.dart';

enum FType { text, multiline, time, number, tel, url, select, check }

class F {
  const F(this.name, this.label, {this.type = FType.text, this.hint, this.required = false, this.options = const [], this.def, this.half = false, this.show = true});
  final String name, label;
  final FType type;
  final String? hint;
  final bool required, half, show;
  final List<(String, String)> options;
  final dynamic def;
}

enum FormResult { saved, deleted, extra }

/// 開いて、保存なら rec（新しいときは id つきの新しい Map）を onSave に渡す
Future<FormResult?> formDialog(
  BuildContext context, {
  required String title,
  required List<F> fields,
  J? value,
  required void Function(J rec, bool isNew) onSave,
  String? Function(J out)? validate, // エラーなら「欄の名前|文」
  String? deleteLabel,
  VoidCallback? onDelete,
  String? extraLabel,
  VoidCallback? onExtra,
  Widget? intro,
}) {
  return showDialog<FormResult>(
    context: context,
    builder: (_) => _FormDialog(
      title: title,
      fields: fields,
      value: value,
      onSave: onSave,
      validate: validate,
      deleteLabel: deleteLabel,
      onDelete: onDelete,
      extraLabel: extraLabel,
      onExtra: onExtra,
      intro: intro,
    ),
  );
}

class _FormDialog extends StatefulWidget {
  const _FormDialog({required this.title, required this.fields, this.value, required this.onSave, this.validate, this.deleteLabel, this.onDelete, this.extraLabel, this.onExtra, this.intro});
  final String title;
  final List<F> fields;
  final J? value;
  final void Function(J, bool) onSave;
  final String? Function(J)? validate;
  final String? deleteLabel, extraLabel;
  final VoidCallback? onDelete, onExtra;
  final Widget? intro;
  @override
  State<_FormDialog> createState() => _FormDialogState();
}

class _FormDialogState extends State<_FormDialog> {
  final ctl = <String, TextEditingController>{};
  final sel = <String, String>{};
  final chk = <String, bool>{};
  final err = <String, String>{};
  final focus = <String, FocusNode>{};

  bool get isNew => widget.value == null;

  @override
  void initState() {
    super.initState();
    final v = widget.value ?? const {};
    for (final f in widget.fields) {
      final cur = v[f.name] ?? f.def;
      focus[f.name] = FocusNode();
      switch (f.type) {
        case FType.check:
          chk[f.name] = cur == true;
        case FType.select:
          final s = str(cur);
          sel[f.name] = f.options.any((o) => o.$1 == s) ? s : (f.options.isEmpty ? '' : f.options.first.$1);
        case FType.number:
          ctl[f.name] = TextEditingController(text: cur == null || cur == 0 || cur == '' ? '' : str(cur));
        default:
          ctl[f.name] = TextEditingController(text: str(cur));
      }
    }
  }

  @override
  void dispose() {
    for (final c in ctl.values) {
      c.dispose();
    }
    for (final f in focus.values) {
      f.dispose();
    }
    super.dispose();
  }

  void _submit() {
    final out = <String, dynamic>{};
    err.clear();
    String? firstBad;
    for (final f in widget.fields) {
      if (!f.show) continue;
      switch (f.type) {
        case FType.check:
          out[f.name] = chk[f.name] ?? false;
          continue;
        case FType.select:
          out[f.name] = sel[f.name] ?? '';
          continue;
        default:
      }
      var x = ctl[f.name]!.text;
      x = f.type == FType.multiline ? x.trimRight() : x.trim();
      if (f.type == FType.number) {
        final n = parseAmount(x);
        if (n == null) {
          err[f.name] = '${f.label}は数字だけで入力してください。';
          firstBad ??= f.name;
          continue;
        }
        out[f.name] = n;
        continue;
      }
      if (f.type == FType.time && x.isNotEmpty) {
        final m = RegExp(r'^(\d{1,2})[:：時]?(\d{2})?分?$').firstMatch(toHalf(x));
        final h = m == null ? null : int.parse(m[1]!);
        final mi = m == null ? null : int.parse(m[2] ?? '0');
        if (h == null || h > 23 || mi! > 59) {
          err[f.name] = '${f.label}は「13:30」の形で入力してください。';
          firstBad ??= f.name;
          continue;
        }
        x = '${h.toString().padLeft(2, '0')}:${mi.toString().padLeft(2, '0')}';
      }
      if (f.type == FType.url && x.isNotEmpty && safeUrl(x).isEmpty) {
        err[f.name] = 'https:// から始まるリンクを入力してください。';
        firstBad ??= f.name;
        continue;
      }
      if (f.required && x.isEmpty) {
        err[f.name] = '${f.label}を入力してください。';
        firstBad ??= f.name;
        continue;
      }
      out[f.name] = x;
    }
    if (firstBad == null && widget.validate != null) {
      final m = widget.validate!(out);
      if (m != null) {
        final i = m.indexOf('|');
        err[m.substring(0, i)] = m.substring(i + 1);
        firstBad = m.substring(0, i);
      }
    }
    if (firstBad != null) {
      setState(() {});
      focus[firstBad]?.requestFocus();
      return;
    }
    final rec = isNew ? <String, dynamic>{'id': uid()} : widget.value!;
    rec.addAll(out);
    widget.onSave(rec, isNew);
    Navigator.of(context).pop(FormResult.saved);
  }

  Widget _field(F f) {
    final c = context.km1;
    if (f.type == FType.check) {
      return CheckboxListTile(
        contentPadding: EdgeInsets.zero,
        controlAffinity: ListTileControlAffinity.leading,
        value: chk[f.name],
        onChanged: (v) => setState(() => chk[f.name] = v ?? false),
        title: Text(f.label, style: Km1Text.body1.copyWith(color: c.ink)),
        focusNode: focus[f.name],
      );
    }
    final Widget input;
    if (f.type == FType.select) {
      input = DropdownButtonFormField<String>(
        icon: const Km1BIcon(Km1BIconName.chevronDown, size: Km1Size.iconSm),
        initialValue: sel[f.name],
        focusNode: focus[f.name],
        isExpanded: true,
        items: [
          for (final o in f.options)
            DropdownMenuItem(
              value: o.$1,
              child: Text(o.$2, overflow: TextOverflow.ellipsis),
            ),
        ],
        onChanged: (v) => setState(() => sel[f.name] = v ?? ''),
      );
    } else {
      input = TextField(
        controller: ctl[f.name],
        focusNode: focus[f.name],
        maxLines: f.type == FType.multiline ? 4 : 1,
        minLines: f.type == FType.multiline ? 3 : 1,
        keyboardType: switch (f.type) {
          FType.number => TextInputType.number,
          FType.tel => TextInputType.phone,
          FType.url => TextInputType.url,
          FType.time => TextInputType.datetime,
          FType.multiline => TextInputType.multiline,
          _ => TextInputType.text,
        },
        inputFormatters: f.type == FType.number ? [FilteringTextInputFormatter.allow(RegExp(r'[0-9０-９,，]'))] : null,
        decoration: InputDecoration(errorText: err[f.name], hintText: f.type == FType.time ? '13:30' : null),
        onSubmitted: f.type == FType.multiline ? null : (_) => _submit(),
      );
    }
    return LabeledField(label: f.label, hint: f.hint, required: f.required, child: input);
  }

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    final pending = <Widget>[];
    void flush() {
      if (pending.isEmpty) return;
      rows.add(
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var i = 0; i < pending.length; i++) ...[if (i > 0) const SizedBox(width: Km1Space.md), Expanded(child: pending[i])],
          ],
        ),
      );
      pending.clear();
    }

    final narrow = MediaQuery.sizeOf(context).width < 400;
    for (final f in widget.fields) {
      if (!f.show) continue;
      final w = _field(f);
      if (f.half && !narrow) {
        pending.add(w);
        if (pending.length == 2) flush();
      } else {
        flush();
        rows.add(w);
      }
    }
    flush();
    return AlertDialog(
      title: Text(widget.title),
      content: SizedBox(
        width: Km1Size.dialogWidth,
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              if (widget.intro != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: Km1Space.md),
                  child: widget.intro!,
                ),
              for (final r in rows)
                Padding(
                  padding: const EdgeInsets.only(bottom: Km1Space.md),
                  child: r,
                ),
              if (!isNew && (widget.onDelete != null || widget.onExtra != null))
                Wrap(
                  spacing: Km1Space.sm,
                  runSpacing: Km1Space.sm,
                  children: [
                    if (widget.onExtra != null)
                      OutlinedButton(
                        onPressed: () {
                          Navigator.of(context).pop(FormResult.extra);
                          widget.onExtra!();
                        },
                        child: Text(widget.extraLabel ?? ''),
                      ),
                    if (widget.onDelete != null)
                      TextButton(
                        style: TextButton.styleFrom(foregroundColor: context.km1.dangerInk),
                        onPressed: () {
                          Navigator.of(context).pop(FormResult.deleted);
                          widget.onDelete!();
                        },
                        child: Text(widget.deleteLabel ?? '削除'),
                      ),
                  ],
                ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('キャンセル')),
        FilledButton(onPressed: _submit, child: Text(isNew ? '追加' : '保存')),
      ],
    );
  }
}

/// ラベル（上）・説明（ラベルの下）・入力欄
class LabeledField extends StatelessWidget {
  const LabeledField({super.key, required this.label, required this.child, this.hint, this.required = false});
  final String label;
  final String? hint;
  final bool required;
  final Widget child;
  @override
  Widget build(BuildContext context) {
    final c = context.km1;
    return Semantics(
      label: label,
      hint: hint,
      container: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text.rich(
            TextSpan(
              children: [
                TextSpan(text: label),
                if (required)
                  TextSpan(
                    text: ' ※必須',
                    style: TextStyle(color: c.dangerInk, fontWeight: FontWeight.w400),
                  ),
              ],
            ),
            style: Km1Text.body1Strong.copyWith(color: c.ink),
          ),
          if (hint != null)
            Padding(
              padding: const EdgeInsets.only(top: Km1Space.xxs),
              child: Text(hint!, style: Km1Text.caption1.copyWith(color: c.inkSecondary)),
            ),
          const SizedBox(height: Km1Space.xs),
          child,
        ],
      ),
    );
  }
}

Future<bool> confirmDialog(BuildContext context, {required String title, required String body, required String ok, bool danger = false}) async {
  final r = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(title),
      content: SizedBox(width: Km1Size.dialogWidth, child: Text(body)),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('キャンセル')),
        FilledButton(
          style: danger ? FilledButton.styleFrom(backgroundColor: ctx.km1.danger, foregroundColor: ctx.km1.onBrand) : null,
          onPressed: () => Navigator.pop(ctx, true),
          child: Text(ok),
        ),
      ],
    ),
  );
  return r == true;
}
