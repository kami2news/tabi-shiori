// 見本の旅を 1 件入れたデータを出す（画面の確認用）
import 'dart:convert';

import 'package:tabi_shiori/data/trip.dart';

void main() {
  final d = blankDoc();
  listOf(d, 'trips').add(sampleTrip());
  // ignore: avoid_print
  print(jsonEncode({'baseRev': 0, 'savedAt': 0, 'dirty': true, 'data': d}));
}
