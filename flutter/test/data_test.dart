// データの読み書きと計算が HTML 版と同じになるかの確認
import 'package:flutter_test/flutter_test.dart';
import 'package:tabi_shiori/data/quick.dart';
import 'package:tabi_shiori/data/recommend.dart';
import 'package:tabi_shiori/data/share.dart';
import 'package:tabi_shiori/data/trip.dart';

// HTML 版と同じ方法（CompressionStream('deflate-raw')）で作った共有リンクの # 以降（Node の zlib.deflateRawSync で作成）
const htmlShareCode =
    'zTZFBS8MwHMW_irxzBmk3RfI59KLskK1xC7NJaeJExg6dwkDmQQSHooiCeJVNWPd5Sjv3LSSt04Vc_o-Xl99LBuBRBAbLW7JmulLHEgSmy2MB5hH0wXwCbsHgU3-v5vk16h1Qysp9BAIbywhsABmAgbfagefXG06X9lSAYT2-LWZvO34xv64X03cQBMJYqbiVWoFh9TLPF8-rp0llzNORA7A83r7Td4kBvzBgdYJQhC0RG7BjZMkoG12hSSCtCJ30SyItdcurzpVdNqF0n1EKAqGc0aOs4aZ2WTLUfbEFn0-m64e0uP_Ml8vV4jFLPirKLElBEOrAmUxXqh5XRigXo40F8xq7lFbDoZIuOBKx0QrDJkHE2z2pOv-sUe-PtRPrM_cf37Ov9fgmv0tAoHgoSuk1Ty9dH60E2Ak_NYJAnysRg20eYtgcDn8A';

void main() {
  group('1 行で追加（parseQuick）', () {
    test('時刻の範囲・場所・費用', () {
      final q = parseQuick('13:00-15:00 兼六園を散歩 @兼六園 500円');
      expect(q.start, '13:00');
      expect(q.end, '15:00');
      expect(q.place, '兼六園');
      expect(q.cost, 500);
      expect(q.costUnit, 'person');
      expect(q.title, '兼六園を散歩');
      expect(q.cat, 'sight');
      expect(q.guessed, isTrue);
    });
    test('移動：A→B と手段', () {
      final q = parseQuick('8:00 東京→金沢 新幹線 14500円');
      expect(q.start, '08:00');
      expect(q.cat, 'move');
      expect(q.mode, 'shinkansen');
      expect(q.from, '東京');
      expect(q.to, '金沢');
      expect(q.title, '新幹線で金沢へ');
      expect(q.cost, 14500);
    });
    test('「時半」と食事、全員で', () {
      final q = parseQuick('１２時半 近江町市場で海鮮丼 全員で12000円');
      expect(q.start, '12:30');
      expect(q.cat, 'food');
      expect(q.cost, 12000);
      expect(q.costUnit, 'total');
    });
    test('終わりが始まりより前なら終わりを捨てる', () {
      expect(parseQuick('15:00-13:00 散歩').end, '');
    });
  });

  group('精算（settle）', () {
    test('3 人で 2 件の立て替え', () {
      final t = normalizeTrip({
        'members': [
          {'id': 'aaaa', 'name': 'あや'},
          {'id': 'bbbb', 'name': 'けい'},
          {'id': 'cccc', 'name': 'みお'},
        ],
        'payments': [
          {'id': 'p001', 'amount': 54000, 'payer': 'bbbb', 'among': []},
          {'id': 'p002', 'amount': 12000, 'payer': 'aaaa', 'among': []},
        ],
      });
      final r = settle(t);
      // 1 人 22000 円の負担。けいは 32000 円、あやは −10000 円を受け取る側
      expect(r.moves.fold<int>(0, (s, m) => s + m.v), 32000);
      expect(r.moves.every((m) => m.to == 'bbbb'), isTrue);
      expect(r.bal['cccc']!.round(), -22000);
    });
  });

  group('データの版', () {
    test('版 1 を版 2 に直す（持ち物の share と doneBy）', () {
      final d = migrateDoc({
        'version': 1,
        'trips': [
          {
            'packing': [
              {'name': '財布', 'owner': 'けい'},
              {'name': '傘'},
            ],
          },
        ],
      });
      expect(d['version'], 2);
      final p = listOf(listOf(d, 'trips').first, 'packing');
      expect(p[0]['share'], isTrue);
      expect(p[1]['share'], isFalse);
      expect(p[0]['doneBy'], isA<Map>());
    });
    test('新しすぎる版は読み込まない', () {
      expect(migrateDoc({'version': 99, 'trips': []})['tooNew'], isTrue);
    });
    test('知らない項目も消さずに残す', () {
      final t = normalizeTrip({
        'title': 'x',
        'items': [
          {'id': 'it01abcd', 'lat': 36.5, 'geoQ': '兼六園'},
        ],
        'wx': {'k': 1},
      });
      expect(t['wx'], {'k': 1});
      expect(listOf(t, 'items').first['lat'], 36.5);
    });
  });

  group('共有リンク', () {
    test('HTML 版が作ったリンクを読める', () {
      final t = readShared('https://kami2news.github.io/tabi-shiori/#share=$htmlShareCode');
      expect(t['title'], '金沢 2泊3日');
      expect(listOf(t, 'members').first['name'], 'あや');
      expect(listOf(t, 'items').first['mode'], 'shinkansen');
      expect(listOf(t, 'packing').first['share'], isTrue);
    });
    test('作ったリンクを読み戻せる（費用なし・電話なし）', () {
      final t = sampleTrip();
      final o = ShareOptions()..money = false;
      final back = readShared(shareUrl(t, o));
      expect(back['title'], t['title']);
      expect(listOf(back, 'items').every((x) => x['cost'] == 0), isTrue);
      expect(listOf(back, 'payments'), isEmpty);
    });
  });

  group('おすすめ', () {
    test('見本の旅：予約がまだのもの', () {
      final c = scheduleChecks(sampleTrip());
      expect(c.where((k) => k.act == CheckAct.book).length, 3);
    });
    test('検索はカタカナとひらがなを区別しない', () {
      final hits = searchTrips([sampleTrip()], 'ほてる');
      expect(hits.any((h) => h.title.contains('ホテル')), isTrue);
    });
  });

  test('金額の表示', () {
    expect(yen(14500), '14,500 円');
    expect(yen(-1200), '−1,200 円');
    expect(parseAmount('３，０００円'), 3000);
    expect(parseAmount('abc'), isNull);
  });
}
