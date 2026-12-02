// おすすめ：日程の見直し・持ち物のおすすめ・地図で探す（HTML 版 29-recommend.js と同じ判断）
import 'dart:math';

import 'trip.dart';

/// 探すための文字の正規化：全角→半角、小文字、カタカナ→ひらがな
String normText(dynamic s) {
  final b = StringBuffer();
  for (final r in str(s).toLowerCase().runes) {
    if (r >= 0xFF01 && r <= 0xFF5E) {
      b.writeCharCode(r - 0xFEE0);
    } else if (r == 0x3000) {
      b.write(' ');
    } else if (r >= 0x30A1 && r <= 0x30F6) {
      b.writeCharCode(r - 0x60);
    } else {
      b.writeCharCode(r);
    }
  }
  return b.toString().toLowerCase();
}

String tripText(J t) => normText(
  [
    t['title'],
    t['destination'],
    t['theme'],
    for (final x in listOf(t, 'items')) '${str(x['title'])} ${str(x['place'])} ${str(x['memo'])}',
    for (final n in listOf(t, 'notes')) '${str(n['title'])} ${str(n['body'])}',
    for (final s in listOf(t, 'stays')) '${str(s['name'])} ${str(s['memo'])}',
  ].map(str).join(' '),
);

enum CheckKind { info, warn, idea }

enum CheckAct { gotoInfo, addItemAt, fillGap, editItem, openDay, gotoStay, book }

class Check {
  Check(this.kind, this.text, this.act, this.label, {this.day, this.start = '', this.cat, this.title, this.id});
  final CheckKind kind;
  final String text, label, start;
  final CheckAct act;
  final int? day;
  final String? cat, title, id;
}

List<Check> scheduleChecks(J t) {
  final out = <Check>[];
  final meet = t['meet'] as Map;
  final days = tripDays(t);
  final items = listOf(t, 'items');
  if (str(meet['time']).isEmpty && str(meet['place']).isEmpty) out.add(Check(CheckKind.info, '集合の時刻と場所が決まっていません。', CheckAct.gotoInfo, '集合を決める'));
  for (var d = 1; d <= days; d++) {
    final its = sortItems(items.where((x) => intOf(x['day'], 1) == d && str(x['start']).isNotEmpty).toList());
    if (its.isEmpty) {
      out.add(Check(CheckKind.info, '${dayLabel(t, d)}の予定がまだありません。', CheckAct.addItemAt, '予定を足す', day: d));
      continue;
    }
    final first = minutesOf(its.first['start'])!;
    final last = minutesOf(str(its.last['end']).isEmpty ? its.last['start'] : its.last['end']) ?? first;
    bool food(int lo, int hi) => items.any((x) {
      final m = minutesOf(x['start']);
      return intOf(x['day'], 1) == d && x['cat'] == 'food' && m != null && m >= lo && m < hi;
    });
    if (first <= 690 && last >= 840 && !food(630, 900)) {
      out.add(Check(CheckKind.warn, '${dayLabel(t, d)}に昼ごはんの予定がありません。', CheckAct.addItemAt, '昼ごはんを足す', day: d, start: '12:00', cat: 'food', title: '昼食'));
    }
    final st = stayForNight(t, d);
    if (last >= 1080 && !food(1020, 1320) && !(st != null && boolOf(st['dinner'])) && d < days) {
      out.add(Check(CheckKind.warn, '${dayLabel(t, d)}に夜ごはんの予定がありません。', CheckAct.addItemAt, '夜ごはんを足す', day: d, start: '18:30', cat: 'food', title: '夕食'));
    }
    for (var i = 1; i < its.length; i++) {
      final a = its[i - 1], b = its[i];
      if (str(a['end']).isEmpty) continue;
      final gap = minutesOf(b['start'])! - minutesOf(a['end'])!;
      if (gap >= 120) {
        out.add(
          Check(CheckKind.idea, '${dayLabel(t, d)} ${tm(a['end'])}〜${tm(b['start'])} に ${duration(a['end'], b['start'])}の空きがあります。', CheckAct.fillGap, '行きたい所から入れる', day: d, start: str(a['end'])),
        );
      }
    }
    for (final x in its) {
      if (x['cat'] == 'move' && str(x['end']).isEmpty) {
        out.add(Check(CheckKind.info, '「${x['title']}」の到着の時刻が入っていません。乗り換えや次の予定に間に合うかを確かめられます。', CheckAct.editItem, '時刻を入れる', id: str(x['id'])));
      }
    }
  }
  for (var d = 1; d <= days; d++) {
    final l = dayLoad(t, d);
    if (l == null) continue;
    for (final x in l.tight) {
      out.add(Check(CheckKind.warn, '${dayLabel(t, d)}「${x.a['title']}」から「${x.b['title']}」まで ${x.gap} 分しかありません。場所が変わるので、移動の時間が足りないかもしれません。', CheckAct.editItem, '時刻を直す', id: str(x.b['id'])));
    }
    if (l.level == 'tight') {
      final pct = l.span > 0 ? (l.free / l.span * 100).round() : 0;
      out.add(Check(CheckKind.warn, '${dayLabel(t, d)}は空きが $pct% しかなく、詰まり気味です。遅れや混雑に備えて、予定を 1 つ減らすか「行きたい所」に移すと安心です。', CheckAct.openDay, 'この日を見る', day: d));
    }
  }
  final unv = items.where((x) => ['claude', 'wikipedia', 'osm'].contains(x['source']) && !boolOf(x['verified'])).toList();
  if (unv.isNotEmpty) {
    out.add(
      Check(
        CheckKind.warn,
        'Claude の提案や Wikipedia から入れた予定が ${unv.length} 件、まだ確かめていません（${unv.take(3).map((x) => '「${x['title']}」').join()}${unv.length > 3 ? 'など' : ''}）。営業日や時刻を公式の情報で確かめます。',
        CheckAct.editItem,
        '確かめる',
        id: str(unv.first['id']),
      ),
    );
  }
  if (days > 1 && !items.any((x) => intOf(x['day'], 1) == days && x['cat'] == 'move')) {
    out.add(Check(CheckKind.info, '最終日に帰りの移動が入っていません。', CheckAct.addItemAt, '帰りの移動を足す', day: days, cat: 'move', title: '帰りの移動'));
  }
  for (var n = 1; n < days; n++) {
    if (stayForNight(t, n) == null && !items.any((x) => intOf(x['day'], 1) == n && x['cat'] == 'stay')) {
      out.add(Check(CheckKind.info, '${dayLabel(t, n)}の夜に泊まる宿が決まっていません。', CheckAct.gotoStay, '宿を足す'));
      break;
    }
  }
  final needs = [...listOf(t, 'stays').where((s) => s['book'] == 'need'), ...sortByDay(items).where((x) => x['book'] == 'need')];
  for (final r in needs) {
    out.add(Check(CheckKind.warn, '「${str(r['name']).isEmpty ? r['title'] : r['name']}」の予約がまだです。', CheckAct.book, '予約を確かめる', id: str(r['id'])));
  }
  return out;
}

class PackSuggestion {
  PackSuggestion(this.group, this.name, this.why);
  final String group, name, why;
}

class _Ctx {
  _Ctx(this.t) {
    final s = pd(t['start']);
    final m = s?.month ?? 0;
    txt = tripText(t);
    winter = m == 12 || (m >= 1 && m <= 2) || RegExp('北海道|雪|スキー').hasMatch(normText(t['destination']));
    summer = m >= 7 && m <= 8;
    june = m == 6;
    rainy = june || txt.contains('雨');
    nights = tripDays(t) - 1;
    plane = listOf(t, 'items').any((x) => x['mode'] == 'plane');
    rail = listOf(t, 'items').any((x) => x['mode'] == 'shinkansen');
    photo = listOf(t, 'members').any((x) => RegExp('写真|カメラ').hasMatch(str(x['role'])));
  }
  final J t;
  late final String txt;
  late final bool winter, summer, june, rainy, plane, rail, photo;
  late final int nights;
  bool has(String re) => RegExp(re).hasMatch(txt);
}

final _packRules = <(bool Function(_Ctx), String Function(_Ctx), List<(String, String)>)>[
  ((c) => c.winter, (_) => '冬の旅なので', [('衣類', '手袋'), ('衣類', 'マフラー'), ('その他', 'カイロ'), ('衣類', '滑りにくい靴')]),
  ((c) => c.summer, (_) => '夏の旅なので', [('洗面・衛生', '日焼け止め'), ('衣類', '帽子'), ('その他', '水筒')]),
  ((c) => c.rainy, (c) => c.june ? '梅雨の時期なので' : '雨の話が出ているので', [('その他', '折りたたみ傘'), ('衣類', '防水の靴'), ('その他', 'タオル（小）')]),
  ((c) => c.nights >= 1, (_) => '泊まりの旅なので', [('洗面・衛生', '歯ブラシ'), ('衣類', '寝間着'), ('電子機器', '充電器'), ('洗面・衛生', '常備薬')]),
  ((c) => c.nights >= 3, (_) => '3 泊以上なので', [('その他', '洗濯ネット'), ('その他', '洗濯物を入れる袋')]),
  ((c) => c.plane, (_) => '飛行機に乗るので', [('その他', '液体を入れる透明な袋'), ('貴重品', '搭乗券（予約の控え）')]),
  ((c) => c.rail, (_) => '新幹線や特急に乗るので', [('貴重品', 'きっぷ（予約の控え）')]),
  ((c) => c.has('温泉|旅館|大浴場|露天'), (_) => '温泉に入る予定があるので', [('洗面・衛生', 'タオル'), ('洗面・衛生', 'ヘアゴム'), ('衣類', '着替えの下着')]),
  ((c) => c.has('海水浴|びーち|海で泳|しゅのーけ|だいびんぐ|ぷーる|まりんすぽーつ'), (_) => '海やプールの予定があるので', [('衣類', '水着'), ('衣類', 'ラッシュガード'), ('衣類', 'ビーチサンダル'), ('その他', '防水のスマートフォンケース')]),
  ((c) => c.has('登山|はいきんぐ|とれっきんぐ|山登り|はいく'), (_) => '山を歩く予定があるので', [('衣類', '登山靴'), ('衣類', '雨具'), ('その他', '行動食'), ('その他', '水筒')]),
  ((c) => c.has('すきー|すのーぼーど|すのぼ|雪遊び'), (_) => '雪の遊びの予定があるので', [('衣類', 'ゴーグル'), ('衣類', 'スキー用の手袋'), ('衣類', 'ネックウォーマー')]),
  ((c) => c.has('海外|ぱすぽーと|はわい|台湾|台北|韓国|そうる|ばんこく|しんがぽーる|ぐあむ|香港|あめりか|よーろっぱ'), (_) => '海外の旅なので', [('貴重品', 'パスポート'), ('電子機器', '変換プラグ'), ('貴重品', '現地のお金'), ('貴重品', '海外旅行保険の控え')]),
  ((c) => c.has('写真|かめら|撮影') || c.photo, (_) => '写真を撮る予定があるので', [('電子機器', 'カメラ'), ('電子機器', '予備のバッテリー'), ('電子機器', 'メモリーカード')]),
  ((c) => c.has('きゃんぷ|ばーべきゅー|bbq'), (_) => 'キャンプやバーベキューの予定があるので', [('その他', '虫よけ'), ('その他', '軍手'), ('その他', 'ゴミ袋')]),
];

List<PackSuggestion> packSuggestions(J t) {
  final c = _Ctx(t);
  String bare(String s) => s.replaceAll(RegExp('（.*?）'), '');
  final have = [for (final p in listOf(t, 'packing')) normText(p['name'])];
  final out = <PackSuggestion>[];
  final seen = <String>{};
  for (final r in _packRules) {
    if (!r.$1(c)) continue;
    for (final it in r.$3) {
      final n = bare(normText(it.$2));
      if (seen.contains(n) || have.any((h) => h.contains(n) || (n.contains(bare(h)) && h.length > 1))) continue;
      seen.add(n);
      out.add(PackSuggestion(it.$1, it.$2, r.$2(c)));
    }
  }
  return out;
}

/// 地図で探す（Google マップの検索）
List<(String, String)> exploreQueries(J t) {
  final dest = str(t['destination']).trim();
  if (dest.isEmpty) return [];
  return [
    ('観光スポット', '$dest 観光スポット'),
    ('ランチ', '$dest ランチ'),
    ('カフェ', '$dest カフェ'),
    ('雨の日に行ける所', '$dest 屋内 観光'),
    ('お土産', '$dest お土産'),
    for (final s in listOf(t, 'stays'))
      if (str(s['address']).isNotEmpty || str(s['name']).isNotEmpty) ('「${s['name']}」の近くのごはん', '${str(s['address']).isNotEmpty ? s['address'] : s['name']} 周辺 ごはん'),
  ];
}

/// 検索：すべての旅から探す
class Hit {
  Hit(this.trip, this.kind, this.tab, this.id, this.title, this.sub);
  final J trip;
  final String kind, tab, title, sub;
  final String? id;
}

List<Hit> searchTrips(List<J> trips, String q) {
  final n = normText(q).trim();
  if (n.isEmpty) return [];
  final words = n.split(RegExp(r'\s+'));
  bool hit(List<dynamic> parts) {
    final s = normText(parts.map(str).join(' '));
    return words.every(s.contains);
  }

  final out = <Hit>[];
  for (final t in trips) {
    final tn = str(t['title']).isEmpty ? '名前のない旅' : str(t['title']);
    if (hit([t['title'], t['destination'], t['theme']])) out.add(Hit(t, '旅', 'info', null, tn, tripRange(t)));
    for (final x in listOf(t, 'items')) {
      if (hit([x['title'], x['place'], x['memo'], x['from'], x['to'], x['service']])) {
        out.add(Hit(t, '予定', 'schedule', str(x['id']), str(x['title']), '$tn · ${dayLabel(t, intOf(x['day'], 1))}${str(x['start']).isEmpty ? '' : ' ${tm(x['start'])}'}'));
      }
    }
    for (final x in listOf(t, 'packing')) {
      if (hit([x['name'], x['group'], x['owner']])) out.add(Hit(t, '持ち物', 'packing', str(x['id']), str(x['name']), '$tn · ${x['group']}'));
    }
    for (final x in listOf(t, 'souvenirs')) {
      if (hit([x['to'], x['what']])) out.add(Hit(t, 'お土産', 'packing', str(x['id']), str(x['what']), tn));
    }
    for (final x in listOf(t, 'wishes')) {
      if (hit([x['name'], x['place'], x['note']])) out.add(Hit(t, '行きたい所', 'wish', str(x['id']), str(x['name']), tn));
    }
    for (final x in listOf(t, 'stays')) {
      if (hit([x['name'], x['address'], x['memo'], x['rooms']])) out.add(Hit(t, '宿', 'stay', str(x['id']), str(x['name']), tn));
    }
    for (final x in listOf(t, 'contacts')) {
      if (hit([x['name'], x['phone'], x['note']])) out.add(Hit(t, '連絡先', 'stay', str(x['id']), str(x['name']), tn));
    }
    for (final x in listOf(t, 'notes')) {
      if (hit([x['title'], x['body']])) out.add(Hit(t, 'メモ', 'notes', str(x['id']), str(x['title']), tn));
    }
    for (final x in listOf(t, 'rules')) {
      if (hit([x['text']])) out.add(Hit(t, 'きまり', 'notes', str(x['id']), str(x['text']), tn));
    }
    for (final x in listOf(t, 'members')) {
      if (hit([x['name'], x['role'], x['note']])) out.add(Hit(t, '参加する人', 'info', str(x['id']), str(x['name']), tn));
    }
  }
  return out.sublist(0, min(out.length, 200));
}
