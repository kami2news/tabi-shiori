// 旅のデータ。HTML 版（index.html）と同じ JSON の形（版 2）をそのまま持つ。
// HTML 版が書いた項目（位置・天気の控えなど、この版でまだ使わないもの）も消さずに読み書きするため、
// 型つきのクラスに写さず Map のまま持ち、読み書きはこのファイルの関数を通す。
import 'dart:math';

typedef J = Map<String, dynamic>;

const int kSchema = 2;
const String kApp = 'tabi-shiori';

final _rnd = Random();
String uid() {
  const s = 'abcdefghijklmnopqrstuvwxyz0123456789';
  final a = List.generate(7, (_) => s[_rnd.nextInt(s.length)]).join();
  final b = DateTime.now().millisecondsSinceEpoch.toRadixString(36);
  return a + b.substring(max(0, b.length - 4));
}

J cloneJ(J o) => _deep(o) as J;
dynamic _deep(dynamic v) {
  if (v is Map) return <String, dynamic>{for (final e in v.entries) e.key.toString(): _deep(e.value)};
  if (v is List) return [for (final x in v) _deep(x)];
  return v;
}

List<J> listOf(J t, String k) {
  final v = t[k];
  if (v is List) {
    final out = <J>[];
    for (final x in v) {
      if (x is Map) out.add(x is J ? x : Map<String, dynamic>.from(x));
    }
    t[k] = out;
    return out;
  }
  final out = <J>[];
  t[k] = out;
  return out;
}

String str(dynamic v) => v == null ? '' : v.toString();
int intOf(dynamic v, [int def = 0]) {
  if (v is int) return v;
  if (v is num) return v.round();
  return int.tryParse(str(v)) ?? def;
}

num numOf(dynamic v) {
  if (v is num) return v;
  return num.tryParse(str(v)) ?? 0;
}

bool boolOf(dynamic v) => v == true;

// ---------- 版の読み替え ----------
final Map<int, void Function(J)> _migrations = {
  // 1 → 2：持ち物に「みんなで 1 つ」（share）と人ごとの準備（doneBy）
  1: (d) {
    for (final t in listOf(d, 'trips')) {
      for (final p in listOf(t, 'packing')) {
        p['share'] ??= str(p['owner']).isNotEmpty;
        if (p['doneBy'] is! Map) p['doneBy'] = <String, dynamic>{};
      }
    }
  },
};

/// 版を今の形に直す。新しすぎる版は tooNew を付けて返す（壊さないよう読み込まない）
J migrateDoc(J d) {
  if (d['trips'] is! List) return d;
  // 型の付いた Map（Map<String, String> など）が混じっていても書き込めるよう、中身を作り直す
  d.updateAll((k, v) => _deep(v));
  var v = intOf(d['version'], 1);
  if (v < 1) v = 1;
  if (v > kSchema) {
    d['tooNew'] = true;
    return d;
  }
  for (; v < kSchema; v++) {
    _migrations[v]!(d);
  }
  d['version'] = kSchema;
  return d;
}

J blankDoc() => {'app': kApp, 'version': kSchema, 'rev': 0, 'savedAt': null, 'trips': <J>[]};

bool okId(dynamic id) => id is String && RegExp(r'^[a-z0-9]{4,32}$', caseSensitive: false).hasMatch(id);

const kListKeys = ['items', 'packing', 'expenses', 'contacts', 'notes', 'stays', 'wishes', 'souvenirs', 'rules', 'troubles', 'payments'];

const kBookletParts = <(String, String)>[
  ('cover', '表紙'),
  ('overview', 'もくじ・旅の概要'),
  ('schedule', '日程'),
  ('stays', '宿'),
  ('packing', '持ち物・お土産'),
  ('budget', '予算'),
  ('rules', 'きまり・困ったとき・連絡先'),
  ('wishes', '行きたい所'),
  ('notes', 'メモ'),
  ('diary', '旅の記録（日ごと）'),
  ('yosegaki', '寄せ書き'),
  ('grid', '方眼（地図を書き込む）'),
  ('back', '裏表紙'),
];

J normalizeTrip(J t) {
  t.updateAll((k, v) => _deep(v));
  if (!okId(t['id'])) t['id'] = uid();
  final mem = t['members'] is List ? t['members'] as List : [];
  t['members'] = [
    for (final m in mem)
      if (m is String) <String, dynamic>{'id': uid(), 'name': m, 'role': '', 'note': ''} else if (m is Map) Map<String, dynamic>.from(m),
  ];
  for (final k in kListKeys) {
    for (final x in listOf(t, k)) {
      if (!okId(x['id'])) x['id'] = uid();
    }
  }
  for (final x in listOf(t, 'members')) {
    if (!okId(x['id'])) x['id'] = uid();
  }
  for (final p in listOf(t, 'packing')) {
    p['share'] ??= str(p['owner']).isNotEmpty;
    if (p['doneBy'] is! Map) p['doneBy'] = <String, dynamic>{};
  }
  t['days'] = intOf(t['days'], 1).clamp(1, 60);
  if (t['theme'] == null) t['theme'] = str(t['slogan']);
  t.remove('slogan');
  t['meet'] = {'time': '', 'place': '', ...?(t['meet'] as Map?)?.cast<String, dynamic>()};
  t['disband'] = {'time': '', 'place': '', ...?(t['disband'] as Map?)?.cast<String, dynamic>()};
  if (t['dayTitles'] is! Map) t['dayTitles'] = <String, dynamic>{};
  t['dayTitles'] = Map<String, dynamic>.from(t['dayTitles'] as Map);
  final bk = <String, dynamic>{'paper': 'A5', 'phones': true, 'bookno': true, ...?(t['booklet'] as Map?)?.cast<String, dynamic>()};
  for (final p in kBookletParts) {
    bk[p.$1] ??= p.$1 != 'grid';
  }
  if (!['A5', 'A4', 'book'].contains(bk['paper'])) bk['paper'] = 'A5';
  t['booklet'] = bk;
  t['title'] ??= '';
  t['destination'] ??= '';
  t['start'] ??= '';
  return t;
}

// ---------- 日付 ----------
const kWd = ['日', '月', '火', '水', '木', '金', '土'];
DateTime? pd(dynamic s) {
  final m = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(str(s));
  return m == null ? null : DateTime(int.parse(m[1]!), int.parse(m[2]!), int.parse(m[3]!));
}

String iso(DateTime d) => '${d.year}-${_p2(d.month)}-${_p2(d.day)}';
String _p2(int n) => n.toString().padLeft(2, '0');
DateTime addDays(DateTime d, int n) => DateTime(d.year, d.month, d.day + n);
String wdOf(DateTime d) => kWd[d.weekday % 7];
String md(DateTime d) => '${d.month}/${d.day}（${wdOf(d)}）';
String ymd(DateTime d) => '${d.year}/${md(d)}';
DateTime today() {
  final n = DateTime.now();
  return DateTime(n.year, n.month, n.day);
}

int diffDays(DateTime a, DateTime b) => (DateTime.utc(b.year, b.month, b.day).difference(DateTime.utc(a.year, a.month, a.day)).inHours / 24).round();

/// '13:05' → '13:05'、'09:00' → '9:00'
String tm(dynamic s) {
  final m = RegExp(r'^(\d{1,2}):(\d{2})').firstMatch(str(s));
  return m == null ? '' : '${int.parse(m[1]!)}:${m[2]}';
}

int? minutesOf(dynamic s) {
  final m = RegExp(r'^(\d{1,2}):(\d{2})').firstMatch(str(s));
  return m == null ? null : int.parse(m[1]!) * 60 + int.parse(m[2]!);
}

String duration(dynamic a, dynamic b) {
  final x = minutesOf(a), y = minutesOf(b);
  if (x == null || y == null || y <= x) return '';
  final d = y - x, h = d ~/ 60, m = d % 60;
  return '${h > 0 ? '$h時間' : ''}${m > 0 ? '$m分' : ''}';
}

String nightsLabel(int days) => days <= 1 ? '日帰り' : '${days - 1}泊$days日';
int tripDays(J t) => intOf(t['days'], 1);
DateTime? dayDate(J t, int n) {
  final s = pd(t['start']);
  return s == null ? null : addDays(s, n - 1);
}

String dayLabel(J t, int d) {
  final dt = dayDate(t, d);
  return '$d日目${dt != null ? ' ${md(dt)}' : ''}';
}

String tripRange(J t, {bool withYear = false}) {
  final s = pd(t['start']);
  if (s == null) return '';
  final days = tripDays(t);
  final e = addDays(s, days - 1);
  final a = withYear ? ymd(s) : md(s);
  if (days <= 1) return a;
  return '$a〜${withYear && e.year != s.year ? ymd(e) : md(e)}';
}

enum CountKind { future, now, past }

class Countdown {
  const Countdown(this.kind, this.text, this.n);
  final CountKind kind;
  final String text;
  final int n;
}

Countdown? countdown(J t, [DateTime? now]) {
  final s = pd(t['start']);
  if (s == null) return null;
  final d = diffDays(now ?? today(), s);
  final e = d + tripDays(t) - 1;
  if (d > 1) return Countdown(CountKind.future, '出発まであと $d 日', d);
  if (d == 1) return const Countdown(CountKind.future, '明日 出発', 1);
  if (d == 0) return const Countdown(CountKind.now, '今日 出発', 0);
  if (e >= 0) return Countdown(CountKind.now, '旅行中（${1 - d}日目）', 0);
  return const Countdown(CountKind.past, '終了', 0);
}

/// 旅行中なら今日が何日目か
int? todayDay(J t, [DateTime? now]) {
  final s = pd(t['start']);
  if (s == null) return null;
  final d = diffDays(s, now ?? today()) + 1;
  return d >= 1 && d <= tripDays(t) ? d : null;
}

// ---------- お金 ----------
String yen(num n) {
  final r = n.round();
  final s = r.abs().toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');
  return '${r < 0 ? '−' : ''}$s 円';
}

String toHalf(String s) => s.replaceAllMapped(RegExp('[０-９]'), (m) => String.fromCharCode(m[0]!.codeUnitAt(0) - 0xFEE0));

/// 金額の入力を読む。空なら 0、数字でなければ null
int? parseAmount(String s) {
  s = toHalf(s).replaceAll(RegExp(r'[,，\s円]'), '');
  if (s.isEmpty) return 0;
  if (!RegExp(r'^\d+$').hasMatch(s)) return null;
  return int.parse(s);
}

String safeUrl(dynamic u) {
  final s = str(u).trim();
  return RegExp(r'^https://[^\s]+$', caseSensitive: false).hasMatch(s) ? s : '';
}

// ---------- 分類 ----------
class Cat {
  const Cat(this.id, this.label, this.color, this.pattern);
  final String id, label, color, pattern;
}

const kCats = [
  Cat('move', '移動', 'blue', 'solid'),
  Cat('sight', '観光', 'marigold', 'horizontal'),
  Cat('food', '食事', 'teal', 'vertical'),
  Cat('stay', '宿泊', 'pumpkin', 'diagonal'),
  Cat('activity', '体験', 'grape', 'grid'),
  Cat('shop', '買い物', 'lime', 'crosshatch'),
  Cat('other', 'その他', 'cranberry', 'dots'),
];
Cat catOf(dynamic id) => kCats.firstWhere((c) => c.id == id, orElse: () => kCats.last);

const kModes = <(String, String)>[('shinkansen', '新幹線'), ('train', '電車'), ('bus', 'バス'), ('car', '車'), ('plane', '飛行機'), ('ship', '船'), ('walk', '徒歩'), ('bike', '自転車'), ('other', 'その他')];
String modeLabel(dynamic id) => kModes.firstWhere((m) => m.$1 == id, orElse: () => ('', '')).$2;

const kLineKind = {'shinkansen': 'rail', 'train': 'rail', 'bus': 'bus', 'car': 'car', 'plane': 'plane', 'ship': 'ship', 'walk': 'walk', 'bike': 'bike', 'other': 'plain', '': 'plain'};
const kLineLabel = {'rail': '鉄道', 'bus': 'バス', 'car': '車・タクシー', 'plane': '飛行機', 'ship': '船', 'walk': '徒歩', 'bike': '自転車', 'plain': 'そのほかの移動'};
String lineKind(dynamic mode) => kLineKind[str(mode)] ?? 'plain';

const kCovers = <(String, String)>[('brand', '紺'), ('teal', '青緑'), ('pumpkin', 'かぼちゃ'), ('grape', 'ぶどう'), ('cranberry', 'こけもも'), ('green', '緑')];

const kPackGroups = ['貴重品', '電子機器', '衣類', '洗面・衛生', 'その他'];
const kPackPreset = {
  '貴重品': ['財布', '身分証明書', '健康保険証', '交通系 IC カード', '予約の控え'],
  '電子機器': ['スマートフォン', '充電器', 'モバイルバッテリー'],
  '衣類': ['着替え', '下着・靴下', '上着', '寝間着'],
  '洗面・衛生': ['歯ブラシ', 'タオル', '常備薬', 'マスク', 'ティッシュ'],
  'その他': ['折りたたみ傘', 'エコバッグ', 'ビニール袋'],
};
const kRulePreset = ['集合時刻の 5 分前に集まる', '遅れるときは、わかった時点ですぐに連絡する', '貴重品は自分で持ち歩く', '乗り物や宿では、ほかの人の迷惑にならないようにする', '立て替えたお金は、その日のうちに記録する'];
const kTroublePreset = ['遅れそうなとき', 'はぐれたとき', '体調が悪くなったとき', '忘れ物・落とし物をしたとき'];
const kBookStatus = <(String, String)>[('', '予約は要らない'), ('need', '予約が要る（まだ）'), ('done', '予約した')];
String bookLabel(dynamic s) => kBookStatus.firstWhere((b) => b.$1 == str(s), orElse: () => kBookStatus.first).$2;

List<String> memberNames(J t) => [for (final m in listOf(t, 'members')) str(m['name'])].where((s) => s.isNotEmpty).toList();
int memberCount(J t) => max(1, listOf(t, 'members').length);
J? findById(List<J> list, dynamic id) {
  for (final x in list) {
    if (x['id'] == id) return x;
  }
  return null;
}

String memberName(J t, dynamic id) => str(findById(listOf(t, 'members'), id)?['name']).isEmpty ? '（外れた人）' : str(findById(listOf(t, 'members'), id)!['name']);

// ---------- 日程 ----------
/// 並び: 時刻のある予定は時刻の順。時刻のない予定は slot（並べ替えで決めた位置）、なければ最後
List<J> sortItems(List<J> items) {
  final rows = [for (var i = 0; i < items.length; i++) (it: items[i], k: minutesOf(items[i]['start']) ?? (items[i]['slot'] is num ? (items[i]['slot'] as num).toInt() : 100000 + i), i: i)];
  rows.sort((a, b) {
    final c = a.k.compareTo(b.k);
    if (c != 0) return c;
    final ta = str(a.it['start']).isNotEmpty ? 0 : 1, tb = str(b.it['start']).isNotEmpty ? 0 : 1;
    if (ta != tb) return ta - tb;
    return a.i - b.i;
  });
  return [for (final r in rows) r.it];
}

List<J> itemsOfDay(J t, int d) => sortItems(listOf(t, 'items').where((x) => intOf(x['day'], 1) == d).toList());

List<J> sortByDay(List<J> items) {
  final l = [...items];
  l.sort((a, b) {
    final c = intOf(a['day'], 1) - intOf(b['day'], 1);
    if (c != 0) return c;
    return (str(a['start']).isEmpty ? '99' : str(a['start'])).compareTo(str(b['start']).isEmpty ? '99' : str(b['start']));
  });
  return l;
}

num itemCostTotal(J t, J it) {
  final c = numOf(it['cost']);
  return it['costUnit'] == 'total' ? c : c * memberCount(t);
}

String costLabel(num amount, dynamic unit) => amount == 0 ? '' : '${yen(amount)}${unit == 'total' ? '' : '/人'}';

String itemDesc(J it) {
  final parts = <String>[catOf(it['cat']).label];
  if (it['cat'] == 'move') {
    final m = [modeLabel(it['mode']), str(it['service'])].where((s) => s.isNotEmpty).join(' ');
    if (m.isNotEmpty) parts.add(m);
    if (str(it['from']).isNotEmpty || str(it['to']).isNotEmpty) parts.add('${str(it['from']).isEmpty ? '?' : it['from']} → ${str(it['to']).isEmpty ? '?' : it['to']}');
    if (str(it['seat']).isNotEmpty) parts.add(str(it['seat']));
  }
  if (str(it['place']).isNotEmpty) parts.add(str(it['place']));
  return parts.join(' · ');
}

String verifyLabel(J it) {
  if (boolOf(it['verified'])) return '確認済み';
  switch (it['source']) {
    case 'claude':
      return '未確認（Claude の提案）';
    case 'wikipedia':
      return '未確認（Wikipedia から）';
    case 'osm':
      return '未確認（地図データから）';
  }
  return '';
}

bool samePlace(dynamic a, dynamic b) {
  final x = str(a).replaceAll(RegExp(r'\s'), ''), y = str(b).replaceAll(RegExp(r'\s'), '');
  return x.isNotEmpty && y.isNotEmpty && (x.startsWith(y) || y.startsWith(x));
}

J? stayForNight(J t, int d) {
  for (final s in listOf(t, 'stays')) {
    final a = intOf(s['day'], 1), n = max(1, intOf(s['nights'], 1));
    if (d >= a && d < a + n) return s;
  }
  return null;
}

String stayNights(J s) {
  final from = intOf(s['day'], 1), n = max(1, intOf(s['nights'], 1)), to = from + n - 1;
  return '${n > 1 ? '$from〜$to日目の夜' : '$from日目の夜'}（$n泊）';
}

/// 食事: 予定の食事の時刻と、宿の朝食・夕食つきから出す
({String breakfast, String lunch, String dinner}) meals(J t, int d) {
  final food = listOf(t, 'items').where((it) => intOf(it['day'], 1) == d && it['cat'] == 'food');
  bool at(int lo, int hi) => food.any((it) {
    final m = minutesOf(it['start']);
    return m != null && m >= lo && m < hi;
  });
  final prev = stayForNight(t, d - 1), cur = stayForNight(t, d);
  return (
    breakfast: at(0, 630) ? '○' : (prev != null && boolOf(prev['breakfast']) ? '宿' : '－'),
    lunch: at(630, 900) ? '○' : '－',
    dinner: at(900, 1440) ? '○' : (cur != null && boolOf(cur['dinner']) ? '宿' : '－'),
  );
}

/// その日のその時刻より前にいた場所（移動の出発地に使う）
String placeBefore(J t, int d, String start, [String? exceptId]) {
  var place = '';
  final st = start.isEmpty ? '99:99' : start;
  for (final x in sortItems(listOf(t, 'items').where((x) => intOf(x['day'], 1) == d && x['id'] != exceptId && str(x['start']).isNotEmpty && str(x['start']).compareTo(st) <= 0).toList())) {
    if (x['cat'] == 'move' && str(x['to']).isNotEmpty) {
      place = str(x['to']);
    } else if (str(x['place']).isNotEmpty) {
      place = str(x['place']);
    }
  }
  if (place.isEmpty && d == 1) place = str((t['meet'] as Map)['place']);
  if (place.isEmpty) {
    final s0 = stayForNight(t, d - 1);
    if (s0 != null) place = str(s0['name']);
  }
  return place;
}

// ---------- ゆとり ----------
const kTightMin = 15;

class DayLoad {
  DayLoad({required this.span, required this.busy, required this.move, required this.free, required this.unknown, required this.tight, required this.level});
  final int span, busy, move, free, unknown;
  final List<({J a, J b, int gap})> tight;
  final String level; // none / tight / normal / easy
}

DayLoad? dayLoad(J t, int d) {
  final its = sortItems(listOf(t, 'items').where((x) => intOf(x['day'], 1) == d && str(x['start']).isNotEmpty).toList());
  if (its.isEmpty) return null;
  final start = minutesOf(its.first['start'])!;
  var end = start;
  for (final x in its) {
    end = max(end, minutesOf(str(x['end']).isEmpty ? x['start'] : x['end']) ?? start);
  }
  final span = end - start;
  var busy = 0, move = 0, unknown = 0;
  final tight = <({J a, J b, int gap})>[];
  for (var i = 0; i < its.length; i++) {
    final x = its[i];
    final s = minutesOf(x['start'])!;
    final e = minutesOf(x['end']);
    if (e != null && e > s) {
      if (x['cat'] == 'move') {
        move += e - s;
      } else {
        busy += e - s;
      }
    } else if (i < its.length - 1) {
      unknown++;
    }
    if (i + 1 >= its.length) continue;
    final y = its[i + 1];
    final gap = minutesOf(y['start'])! - (e ?? s);
    final fromPlace = x['cat'] == 'move' ? x['to'] : x['place'], toPlace = y['cat'] == 'move' ? y['from'] : y['place'];
    final placeChange = str(fromPlace).isNotEmpty && str(toPlace).isNotEmpty && !samePlace(fromPlace, toPlace);
    if (e != null && gap >= 0 && gap < kTightMin && (placeChange || x['cat'] == 'move' && y['cat'] != 'move' && str(y['place']).isNotEmpty && !samePlace(x['to'], y['place']))) {
      tight.add((a: x, b: y, gap: gap));
    }
  }
  final free = max(0, span - busy - move);
  final ratio = span > 0 ? free / span : 1.0;
  final level = span < 60 ? 'none' : (ratio < 0.1 ? 'tight' : (ratio < 0.25 ? 'normal' : 'easy'));
  return DayLoad(span: span, busy: busy, move: move, free: free, unknown: unknown, tight: tight, level: level);
}

const kYutoriLabel = {'tight': '詰まり気味', 'normal': 'ふつう', 'easy': 'ゆったり', 'none': '予定が少ない'};

String minLabel(int m) {
  final h = m ~/ 60, r = m % 60;
  if (h == 0) return '$r分';
  return '$h時間${r > 0 ? '$r分' : ''}';
}

/// 同じ日の予定で時間が重なる組
List<(J, J)> overlaps(List<J> dayItems) {
  final out = <(J, J)>[];
  final timed = dayItems.where((x) => minutesOf(x['start']) != null && minutesOf(x['end']) != null).toList();
  for (var i = 0; i < timed.length; i++) {
    for (var j = i + 1; j < timed.length; j++) {
      final a = timed[i], b = timed[j];
      if (minutesOf(b['start'])! < minutesOf(a['end'])! && minutesOf(a['start'])! < minutesOf(b['end'])!) out.add((a, b));
    }
  }
  return out;
}

// ---------- 予算と精算 ----------
({int n, num total, num per, Map<String, num> byCat}) budget(J t) {
  final n = memberCount(t);
  final byCat = <String, num>{};
  num total = 0;
  for (final it in listOf(t, 'items')) {
    final v = itemCostTotal(t, it);
    if (v != 0) {
      byCat[str(it['cat'])] = (byCat[str(it['cat'])] ?? 0) + v;
      total += v;
    }
  }
  for (final x in listOf(t, 'expenses')) {
    final v = numOf(x['amount']) * (x['unit'] == 'total' ? 1 : n);
    if (v != 0) {
      byCat[str(x['cat'])] = (byCat[str(x['cat'])] ?? 0) + v;
      total += v;
    }
  }
  return (n: n, total: total, per: total / n, byCat: byCat);
}

class Settle {
  Settle(this.paid, this.owe, this.bal, this.moves);
  final Map<String, num> paid, owe, bal;
  final List<({String from, String to, int v})> moves;
}

/// 立て替えと精算: 誰がいくら払ったかから、誰が誰にいくら渡せばよいかを出す
Settle settle(J t) {
  final bal = <String, num>{}, paid = <String, num>{}, owe = <String, num>{};
  final members = listOf(t, 'members');
  for (final m in members) {
    bal[str(m['id'])] = 0;
    paid[str(m['id'])] = 0;
    owe[str(m['id'])] = 0;
  }
  for (final p in listOf(t, 'payments')) {
    final am = p['among'] is List && (p['among'] as List).isNotEmpty ? [for (final x in p['among'] as List) str(x)] : [for (final m in members) str(m['id'])];
    final among = am.where(bal.containsKey).toList();
    final payer = str(p['payer']);
    if (!bal.containsKey(payer) || among.isEmpty) continue;
    final amt = numOf(p['amount']);
    paid[payer] = paid[payer]! + amt;
    bal[payer] = bal[payer]! + amt;
    for (final id in among) {
      owe[id] = owe[id]! + amt / among.length;
      bal[id] = bal[id]! - amt / among.length;
    }
  }
  final cred = <({String id, int v})>[], debt = <({String id, int v})>[];
  bal.forEach((id, b) {
    final v = b.round();
    if (v > 0) cred.add((id: id, v: v));
    if (v < 0) debt.add((id: id, v: -v));
  });
  cred.sort((a, b) => b.v - a.v);
  debt.sort((a, b) => b.v - a.v);
  final dv = [for (final d in debt) d.v], cv = [for (final c in cred) c.v];
  final moves = <({String from, String to, int v})>[];
  var i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    final x = min(dv[i], cv[j]);
    if (x > 0) moves.add((from: debt[i].id, to: cred[j].id, v: x));
    dv[i] -= x;
    cv[j] -= x;
    if (dv[i] <= 0) i++;
    if (cv[j] <= 0) j++;
  }
  return Settle(paid, owe, bal, moves);
}

// ---------- 持ち物 ----------
List<String> packGroups(J t) {
  final g = [...kPackGroups];
  for (final p in listOf(t, 'packing')) {
    final x = str(p['group']);
    if (x.isNotEmpty && !g.contains(x)) g.add(x);
  }
  return g;
}

/// 人ごとの準備を使うか（参加する人が 2 人以上）
bool packPer(J t) => listOf(t, 'members').length >= 2;

bool packIsDone(J t, J p, String? memberId) {
  if (!packPer(t) || boolOf(p['share']) || memberId == null) return boolOf(p['done']);
  return boolOf((p['doneBy'] as Map?)?[memberId]);
}

// ---------- 見本 ----------
J sampleTrip() {
  var s = addDays(today(), 21);
  while (s.weekday != DateTime.friday) {
    s = addDays(s, 1);
  }
  J item(int day, String start, String end, String c, String title, [J extra = const {}]) => {
    'id': uid(),
    'day': day,
    'start': start,
    'end': end,
    'cat': c,
    'title': title,
    'place': '',
    'cost': 0,
    'costUnit': 'person',
    'url': '',
    'memo': '',
    ...extra,
  };
  J pack(String g, String n, [J o = const {}]) => {'id': uid(), 'group': g, 'name': n, 'done': false, ...o};
  J mem(String n, String r, String note) => {'id': uid(), 'name': n, 'role': r, 'note': note};
  final m = [mem('あや', '幹事', '時間の管理はまかせて'), mem('けい', '会計', '立て替えはその日のうちに精算'), mem('みお', '写真係', '朝が弱いので起こしてください')];
  return normalizeTrip({
    'id': uid(),
    'title': '金沢 2泊3日',
    'destination': '石川県金沢市',
    'start': iso(s),
    'days': 3,
    'members': m,
    'payments': [
      {'id': uid(), 'title': '宿代（2 泊分）', 'amount': 54000, 'payer': m[1]['id'], 'among': []},
      {'id': uid(), 'title': '金沢おでん', 'amount': 12000, 'payer': m[0]['id'], 'among': []},
    ],
    'theme': '冬の北陸で、おいしいものと古い町並みを歩く',
    'cover': 'brand',
    'budgetLimit': 80000,
    'createdAt': DateTime.now().millisecondsSinceEpoch,
    'meet': {'time': '07:30', 'place': '東京駅 北陸新幹線の改札前'},
    'disband': {'time': '17:40', 'place': '東京駅'},
    'dayTitles': {'1': '金沢へ。兼六園と美術館', '2': '茶屋街と武家屋敷を歩く', '3': 'お土産を買って帰る'},
    'items': [
      item(1, '08:00', '10:40', 'move', '北陸新幹線で金沢へ', {
        'mode': 'shinkansen',
        'service': 'かがやき',
        'seat': '指定席（号車は予約後に記入）',
        'from': '東京',
        'to': '金沢',
        'cost': 14500,
        'memo': '金額は目安。予約したら直す',
        'book': 'need',
      }),
      item(1, '11:00', '12:00', 'food', '近江町市場で海鮮丼', {'place': '近江町市場', 'cost': 3000}),
      item(1, '13:00', '15:00', 'sight', '兼六園を散歩', {'place': '兼六園'}),
      item(1, '15:30', '17:00', 'sight', '金沢21世紀美術館', {'place': '金沢21世紀美術館'}),
      item(1, '18:00', '', 'stay', 'ホテルにチェックイン', {'place': '金沢駅の近く', 'cost': 9000}),
      item(1, '19:00', '', 'food', '夕食：金沢おでん', {'cost': 4000}),
      item(2, '09:00', '10:30', 'sight', 'ひがし茶屋街を歩く', {'place': 'ひがし茶屋街'}),
      item(2, '11:00', '12:00', 'activity', '金箔貼り体験', {'cost': 1500}),
      item(2, '12:30', '', 'food', '昼食', {'cost': 1500}),
      item(2, '14:00', '15:30', 'sight', '長町武家屋敷跡', {'place': '長町武家屋敷跡'}),
      item(2, '16:00', '', 'shop', '香林坊でお土産を探す', {'place': '香林坊'}),
      item(2, '18:30', '', 'food', '夕食', {'cost': 4000}),
      item(2, '21:00', '', 'stay', 'ホテル（2 泊目）', {'cost': 9000}),
      item(3, '10:00', '', 'stay', 'チェックアウト'),
      item(3, '10:30', '12:00', 'sight', '鈴木大拙館', {'place': '鈴木大拙館'}),
      item(3, '13:00', '', 'shop', '金沢駅でお土産', {'place': '金沢駅', 'cost': 3000}),
      item(3, '15:00', '17:40', 'move', '北陸新幹線で東京へ', {'mode': 'shinkansen', 'service': 'かがやき', 'from': '金沢', 'to': '東京', 'cost': 14500, 'book': 'need'}),
    ],
    'stays': [
      {
        'id': uid(),
        'name': '金沢駅近くのホテル',
        'day': 1,
        'nights': 2,
        'checkin': '15:00',
        'checkout': '10:00',
        'address': '',
        'phone': '',
        'rooms': '和室 1 部屋（3 人）',
        'memo': '大浴場あり',
        'breakfast': true,
        'book': 'need',
      },
    ],
    'wishes': [
      {'id': uid(), 'name': '金沢港クルーズターミナル', 'place': '金沢駅からバス', 'note': '夕方の海がきれい', 'rainy': true},
      {'id': uid(), 'name': '石川県立図書館', 'place': '小立野', 'note': '建物を見に行きたい', 'rainy': true},
      {'id': uid(), 'name': '主計町茶屋街', 'place': '浅野川沿い', 'note': '夜の景色'},
    ],
    'packing': [
      pack('貴重品', '財布', {'done': true, 'must': true}),
      pack('貴重品', '健康保険証', {'must': true}),
      pack('貴重品', '新幹線のきっぷ', {'must': true}),
      pack('電子機器', 'スマートフォン', {'done': true, 'must': true}),
      pack('電子機器', '充電器'),
      pack('電子機器', 'モバイルバッテリー', {'owner': 'けい'}),
      pack('衣類', '着替え 2 日分'),
      pack('衣類', '厚手の上着'),
      pack('衣類', '歩きやすい靴'),
      pack('洗面・衛生', '歯ブラシ'),
      pack('洗面・衛生', '常備薬'),
      pack('その他', '折りたたみ傘', {'done': true}),
      pack('その他', 'カメラ', {'owner': 'みお'}),
    ],
    'souvenirs': [
      {'id': uid(), 'to': '家族', 'what': 'きんつば', 'budget': 1500, 'done': false},
      {'id': uid(), 'to': 'バイト先', 'what': '個包装のお菓子', 'budget': 2000, 'done': false},
    ],
    'expenses': [
      {'id': uid(), 'name': '市内のバス', 'cat': 'move', 'amount': 1200, 'unit': 'person'},
      {'id': uid(), 'name': 'お土産代', 'cat': 'shop', 'amount': 5000, 'unit': 'person'},
    ],
    'rules': [
      for (final x in kRulePreset) {'id': uid(), 'text': x},
    ],
    'troubles': [
      {'id': uid(), 'case': '遅れそうなとき', 'action': 'わかった時点でグループに連絡する。新幹線に間に合わないときは次の列車で追いかける'},
      {'id': uid(), 'case': 'はぐれたとき', 'action': 'その場から動かずにグループに連絡する'},
      {'id': uid(), 'case': '体調が悪くなったとき', 'action': 'がまんせずに幹事に言う'},
      {'id': uid(), 'case': '忘れ物・落とし物をしたとき', 'action': ''},
    ],
    'contacts': [
      {'id': uid(), 'name': '宿泊先のホテル', 'phone': '', 'note': 'チェックインは 15:00 から'},
    ],
    'notes': [
      {'id': uid(), 'title': '服装の目安', 'body': '12 月の金沢は雨や雪の日が多い。防水の靴と厚手の上着。'},
      {'id': uid(), 'title': '雨の日の予定', 'body': '兼六園は短めにして、21世紀美術館と鈴木大拙館を長めにする。'},
    ],
  });
}

J newTrip({required String title, String destination = '', String start = '', int days = 1, List<String> members = const []}) => normalizeTrip({
  'id': uid(),
  'title': title,
  'destination': destination,
  'start': start,
  'days': days,
  'members': [
    for (final n in members) {'id': uid(), 'name': n, 'role': '', 'note': ''},
  ],
  'cover': 'brand',
  'createdAt': DateTime.now().millisecondsSinceEpoch,
});

List<String> splitMembers(String s) => s.split(RegExp(r'[、,，\n]')).map((x) => x.trim()).where((x) => x.isNotEmpty).toList();

/// 旅の一覧の並び（出発日の近い順、終わった旅は後ろ）
List<J> sortedTrips(List<J> trips) {
  final t0 = today();
  int rank(J t) {
    final c = countdown(t, t0);
    if (c == null) return 1;
    return c.kind == CountKind.past ? 2 : 0;
  }

  final l = [...trips];
  l.sort((a, b) {
    final r = rank(a) - rank(b);
    if (r != 0) return r;
    final sa = str(a['start']), sb = str(b['start']);
    if (rank(a) == 2) return sb.compareTo(sa);
    return sa.compareTo(sb);
  });
  return l;
}
