// ログインなしの共有リンク（HTML 版 47-share.js と同じ形）
// 旅のデータを縮めてリンクの # 以降に入れる。# 以降はサーバーに送られない。
//   'z' + base64url(deflate-raw(JSON))、圧縮できない環境では 'j' + base64url(JSON)
import 'dart:convert';
import 'dart:typed_data';

import 'package:archive/archive.dart';

import 'trip.dart';

const kShareBase = 'https://kami2news.github.io/tabi-shiori/';

String _b64url(List<int> b) => base64Url.encode(b).replaceAll('=', '');
Uint8List _unb64url(String s) {
  var x = s.replaceAll('-', '+').replaceAll('_', '/');
  while (x.length % 4 != 0) {
    x += '=';
  }
  return base64.decode(x);
}

String packShare(J obj) {
  final raw = utf8.encode(jsonEncode(obj));
  final z = Deflate(raw).getBytes();
  return 'z${_b64url(z)}';
}

J unpackShare(String s) {
  if (s.isEmpty) throw const FormatException('empty');
  final body = _unb64url(s.substring(1));
  final List<int> bytes;
  if (s[0] == 'z') {
    bytes = Inflate(body).getBytes();
  } else if (s[0] == 'j') {
    bytes = body;
  } else {
    throw const FormatException('bad');
  }
  final v = jsonDecode(utf8.decode(bytes));
  if (v is! Map) throw const FormatException('bad');
  return Map<String, dynamic>.from(v);
}

class ShareOptions {
  bool money = true, phones = false, bookno = false, photo = false;
}

/// 共有に入れる写し。選ばなかった中身は消し、持ち物の準備の印は外す
J shareCopy(J t, ShareOptions o) {
  final c = cloneJ(t);
  if (!o.photo) c.remove('coverPhoto');
  if (!o.money) {
    c['payments'] = <J>[];
    c['expenses'] = <J>[];
    c['budgetLimit'] = 0;
    for (final x in listOf(c, 'items')) {
      x['cost'] = 0;
    }
    for (final x in listOf(c, 'souvenirs')) {
      x['budget'] = 0;
    }
  }
  if (!o.bookno) {
    for (final x in [...listOf(c, 'items'), ...listOf(c, 'stays')]) {
      x['bookNo'] = '';
    }
  }
  if (!o.phones) {
    for (final x in [...listOf(c, 'contacts'), ...listOf(c, 'stays')]) {
      x['phone'] = '';
    }
  }
  for (final x in listOf(c, 'packing')) {
    x['done'] = false;
  }
  return {'app': kApp, 'share': 1, 'v': kSchema, 'at': DateTime.now().toUtc().toIso8601String(), 'trip': c};
}

String shareUrl(J t, ShareOptions o) => '$kShareBase#share=${packShare(shareCopy(t, o))}';

/// 共有リンク（または # 以降だけ）から旅を取り出す。読めなければ例外
J readShared(String linkOrCode) {
  var code = linkOrCode.trim();
  final i = code.indexOf('share=');
  if (i >= 0) code = code.substring(i + 6);
  code = Uri.decodeComponent(code);
  final obj = unpackShare(code);
  final trip = obj['trip'];
  if (trip is! Map || (trip['title'] == null && trip['items'] == null)) throw const FormatException('bad');
  final doc = migrateDoc({
    'version': obj['v'] ?? 1,
    'trips': [Map<String, dynamic>.from(trip)],
  });
  if (doc['tooNew'] == true) throw const FormatException('new');
  return normalizeTrip(listOf(doc, 'trips').first);
}
