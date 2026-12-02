// すばやく入力：1 行の文から予定を作る（HTML 版 24-quick.js と同じ読み取り）
//   例：「13:00-15:00 兼六園を散歩 @兼六園 500円」
//       「8:00 金沢→東京 新幹線 14500円」
//       「12時半 近江町市場で海鮮丼 3000円」
import 'trip.dart';

final _modeWords = <(String, RegExp)>[
  ('shinkansen', RegExp('新幹線|のぞみ|ひかり|こだま|はやぶさ|かがやき|はくたか|つばさ|こまち|みずほ|さくら号')),
  ('plane', RegExp(r'飛行機|空路|[A-Z]{2}\s?\d{2,4}便|JAL|ANA|ピーチ|ジェットスター|スカイマーク|フライト', caseSensitive: false)),
  ('ship', RegExp('フェリー|船|高速艇|ジェットフォイル')),
  ('bus', RegExp('バス')),
  ('car', RegExp('レンタカー|車で|ドライブ|マイカー|タクシー')),
  ('bike', RegExp('自転車|サイクリング|レンタサイクル')),
  ('walk', RegExp('徒歩|歩いて')),
  ('train', RegExp('電車|JR|私鉄|地下鉄|在来線|特急|快速|普通列車|ライン|鉄道|線で')),
];
final _catWords = <(String, RegExp)>[
  ('stay', RegExp('ホテル|旅館|民宿|ペンション|ゲストハウス|宿|チェックイン|チェックアウト|泊')),
  ('food', RegExp('朝食|昼食|夕食|朝ごはん|昼ごはん|晩ごはん|夜ごはん|ご飯|ごはん|ランチ|ディナー|モーニング|食べ|カフェ|喫茶|寿司|すし|ラーメン|そば|うどん|丼|定食|居酒屋|レストラン|食堂|焼肉|おでん|スイーツ|ビュッフェ|バイキング')),
  ('shop', RegExp('買い物|買う|お土産|土産|ショッピング|アウトレット|物産')),
  ('activity', RegExp('体験|温泉|スキー|スノボ|ハイキング|登山|釣り|ライブ|観戦|コンサート|プール|海水浴|ダイビング|カヌー|ラフティング|遊園地|テーマパーク|工房')),
  ('move', RegExp('移動|出発|到着|空港へ|駅へ')),
];

class Quick {
  String title = '', cat = '', start = '', end = '', costUnit = 'person', place = '', mode = '', from = '', to = '';
  int cost = 0;
  bool guessed = false;
}

String _quickTime(String? h, String? m, bool half) {
  var hh = int.tryParse(h ?? '');
  final mm = half ? 30 : int.tryParse(m ?? '0') ?? 0;
  if (hh == null || hh > 29 || mm > 59) return '';
  if (hh >= 24) hh -= 24;
  return '${hh.toString().padLeft(2, '0')}:${mm.toString().padLeft(2, '0')}';
}

/// NFKC の代わり：全角の英数・記号と全角空白を半角にする（この読み取りで使う範囲）
String _nfkc(String s) {
  final b = StringBuffer();
  for (final r in s.runes) {
    if (r >= 0xFF01 && r <= 0xFF5E) {
      b.writeCharCode(r - 0xFEE0);
    } else if (r == 0x3000) {
      b.write(' ');
    } else {
      b.writeCharCode(r);
    }
  }
  return b.toString();
}

String _cut(String s, int start, int end) => '${s.substring(0, start)} ${s.substring(end)}'.trim();

Quick parseQuick(String src) {
  var s = _nfkc(src).replaceAll(RegExp(r'\s+'), ' ').trim();
  final r = Quick();
  if (s.isEmpty) return r;
  // 時刻：13:00 / 13時 / 13時30分 / 13時半、範囲は - ~ 〜 から
  const t = r'(\d{1,2})(?:[:：](\d{2})|時(?:(\d{1,2})分|(半))?)';
  final re = RegExp('(?:^|\\s)$t(?:\\s*[-~〜～ー]\\s*$t)?(?:\\s*[-~〜～])?(?:\\s*(?:から|発))?(?=\\s|\$|[^\\d])');
  final m = re.firstMatch(s);
  if (m != null) {
    r.start = _quickTime(m[1], m[2] ?? m[3], m[4] != null);
    if (m[5] != null) r.end = _quickTime(m[5], m[6] ?? m[7], m[8] != null);
    if (r.end.isNotEmpty && r.start.isNotEmpty && r.end.compareTo(r.start) < 0) r.end = '';
    s = _cut(s, m.start, m.end);
  }
  // 費用：3000円 / 3,000円 / ¥3000、「全員で」「合計」なら全員の額
  final mc = RegExp(r'(?:¥\s?([\d,]+)|([\d,]+)\s?円)(?:\s*[/／]?\s*(1人|一人|ひとり|人|全員|合計|みんなで))?').firstMatch(s);
  if (mc != null) {
    r.cost = int.tryParse((mc[1] ?? mc[2]!).replaceAll(',', '')) ?? 0;
    if (RegExp('全員|合計|みんな').hasMatch(mc[3] ?? '') || RegExp('全員で|合計').hasMatch(s)) r.costUnit = 'total';
    s = _cut(s, mc.start, mc.end).replaceFirst(RegExp(r'\s*(全員で|合計)\s*'), ' ').trim();
  }
  // 場所：@ のあと
  final mp = RegExp(r'[@＠]\s?(\S+(?:\s(?![@＠])\S+)*)$').firstMatch(s) ?? RegExp(r'[@＠]\s?(\S+)').firstMatch(s);
  if (mp != null) {
    r.place = mp[1]!.trim();
    s = _cut(s, mp.start, mp.end);
  }
  // 移動：A→B、A から B へ
  for (final w in _modeWords) {
    if (w.$2.hasMatch(s)) {
      r.mode = w.$1;
      break;
    }
  }
  final ma = RegExp(r'(\S+?)\s?(?:→|->|⇒|〜>)\s?(\S+)').firstMatch(s);
  if (ma != null) {
    r.from = ma[1]!.replaceFirst(RegExp(r'^.*[でを]'), '');
    r.to = ma[2]!.replaceFirst(RegExp(r'(へ|まで)$'), '');
    r.cat = 'move';
  } else {
    final mt = RegExp(r'(?:で|から)\s?([^\sでから]+?)(?:へ|まで)(?:\s|$)').firstMatch(s) ?? RegExp(r'^([^\s]+?)(?:へ|まで)(?:\s|$)').firstMatch(s);
    if (r.mode.isNotEmpty && mt != null) {
      r.to = mt[1]!;
      r.cat = 'move';
    }
    final mf = RegExp(r'([^\s]+?)から\s?([^\s]+?)(?:へ|まで)').firstMatch(s);
    if (mf != null && (r.mode.isNotEmpty || RegExp('駅|空港|港').hasMatch(mf[1]! + mf[2]!))) {
      r.from = mf[1]!.replaceFirst(RegExp(r'^.*[でを]'), '');
      r.to = mf[2]!;
      r.cat = 'move';
    }
  }
  if (r.cat.isEmpty && r.mode.isNotEmpty) r.cat = 'move';
  if (r.cat.isEmpty) {
    for (final w in _catWords) {
      if (w.$2.hasMatch(s)) {
        r.cat = w.$1;
        break;
      }
    }
  }
  if (r.cat.isEmpty) {
    r.cat = 'sight';
    r.guessed = true;
  }
  r.title = s.replaceAll(RegExp(r'\s+'), ' ').trim();
  // 「東京→金沢 新幹線」のように経路と手段だけなら「新幹線で金沢へ」と読みやすく直す
  if (r.cat == 'move' && ma != null && r.to.isNotEmpty) {
    var rest = r.title.replaceFirst(ma[0]!, '');
    for (final w in _modeWords) {
      rest = rest.replaceFirst(w.$2, '');
    }
    if (rest.replaceAll(RegExp(r'[\sでへ]'), '').isEmpty) r.title = '${r.mode.isNotEmpty ? '${modeLabel(r.mode)}で' : ''}${r.to}へ';
  }
  if (r.title.isEmpty && r.cat == 'move' && r.to.isNotEmpty) r.title = '${r.to}へ';
  return r;
}

/// 1 行の文から予定を作って旅に足す。読み取れなければ null
J? quickAdd(J t, int d, String text) {
  final r = parseQuick(text);
  if (r.title.isEmpty) return null;
  final it = <String, dynamic>{
    'id': uid(),
    'title': r.title,
    'cat': r.cat,
    'day': d,
    'start': r.start,
    'end': r.end,
    'mode': '',
    'from': '',
    'to': '',
    'service': '',
    'seat': '',
    'place': r.place,
    'cost': r.cost,
    'costUnit': r.costUnit,
    'url': '',
    'memo': '',
    'verified': false,
    'verifiedAt': '',
    'source': '',
  };
  if (r.cat == 'move') {
    it['mode'] = r.mode;
    it['to'] = r.to;
    it['from'] = r.from.isNotEmpty ? r.from : placeBefore(t, d, r.start);
  }
  listOf(t, 'items').add(it);
  return it;
}
