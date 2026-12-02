// 旅の一覧の状態。変更は edit() を通し、元に戻す・やり直すの履歴と端末への保存をまとめて行う。
import 'dart:async';
import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/trip.dart';

const kStoreKey = 'tabi-shiori:draft';

class AppState {
  const AppState({required this.doc, required this.rev, this.canUndo = false, this.canRedo = false, this.loaded = false, this.saveFailed = false});
  final J doc;
  final int rev;
  final bool canUndo, canRedo, loaded, saveFailed;
  List<J> get trips => listOf(doc, 'trips');
  J? trip(String? id) => id == null ? null : findById(trips, id);
}

/// 端末に保存する先。テストでは差し替える
abstract class DocStorage {
  Future<String?> read();
  Future<bool> write(String json);
}

class PrefsStorage implements DocStorage {
  @override
  Future<String?> read() async => (await SharedPreferences.getInstance()).getString(kStoreKey);
  @override
  Future<bool> write(String json) async => (await SharedPreferences.getInstance()).setString(kStoreKey, json);
}

final storageProvider = Provider<DocStorage>((ref) => PrefsStorage());

class TripStore extends Notifier<AppState> {
  final List<String> _undo = [], _redo = [];
  String? _last;
  DateTime _at = DateTime.fromMillisecondsSinceEpoch(0);
  bool _merge = false;
  Timer? _saveTimer;

  /// 画面の外（ダイアログなど）から今の状態を読む
  AppState get current => state;

  @override
  AppState build() {
    ref.onDispose(() => _saveTimer?.cancel());
    Future.microtask(_load);
    return AppState(doc: blankDoc(), rev: 0);
  }

  Future<void> _load() async {
    J doc = blankDoc();
    try {
      final raw = await ref.read(storageProvider).read();
      if (raw != null) {
        final v = jsonDecode(raw);
        // HTML 版の下書きと同じ形（{baseRev, savedAt, dirty, data}）。data だけの形も読む
        final d = v is Map && v['data'] is Map ? v['data'] : v;
        if (d is Map && d['trips'] is List) {
          final m = migrateDoc(Map<String, dynamic>.from(d));
          if (m['tooNew'] != true) doc = m;
        }
      }
    } catch (_) {}
    for (final t in listOf(doc, 'trips')) {
      normalizeTrip(t);
    }
    _last = jsonEncode(doc);
    state = AppState(doc: doc, rev: state.rev + 1, loaded: true);
  }

  /// 変更する。fn の中で doc を直接書き換える。typing は続けて打つ文字（1 秒以内）を 1 回分にまとめる
  void edit(void Function(J doc) fn, {bool typing = false}) {
    final doc = state.doc;
    _last ??= jsonEncode(doc);
    fn(doc);
    final now = jsonEncode(doc);
    if (now == _last) return;
    final t = DateTime.now();
    if (!(typing && _merge && _undo.isNotEmpty && t.difference(_at).inMilliseconds < 1000)) {
      _undo.add(_last!);
      if (_undo.length > 60) _undo.removeAt(0);
    }
    _redo.clear();
    _last = now;
    _at = t;
    _merge = typing;
    _emit();
  }

  /// 1 つの旅を変更する
  void editTrip(String id, void Function(J t) fn, {bool typing = false}) => edit((d) {
    final t = findById(listOf(d, 'trips'), id);
    if (t != null) fn(t);
  }, typing: typing);

  bool undo() => _go(_undo, _redo);
  bool redo() => _go(_redo, _undo);
  bool _go(List<String> from, List<String> to) {
    if (from.isEmpty) return false;
    to.add(jsonEncode(state.doc));
    final d = Map<String, dynamic>.from(jsonDecode(from.removeLast()) as Map);
    for (final t in listOf(d, 'trips')) {
      normalizeTrip(t);
    }
    _last = jsonEncode(d);
    _merge = false;
    state = AppState(doc: d, rev: state.rev + 1, canUndo: _undo.isNotEmpty, canRedo: _redo.isNotEmpty, loaded: true);
    _scheduleSave();
    return true;
  }

  void _emit() {
    state = AppState(doc: state.doc, rev: state.rev + 1, canUndo: _undo.isNotEmpty, canRedo: _redo.isNotEmpty, loaded: state.loaded, saveFailed: state.saveFailed);
    _scheduleSave();
  }

  void _scheduleSave() {
    _saveTimer?.cancel();
    _saveTimer = Timer(const Duration(milliseconds: 300), saveNow);
  }

  Future<void> saveNow() async {
    _saveTimer?.cancel();
    final doc = state.doc;
    final body = jsonEncode({'baseRev': intOf(doc['rev']), 'savedAt': DateTime.now().millisecondsSinceEpoch, 'dirty': true, 'data': doc});
    var ok = false;
    try {
      ok = await ref.read(storageProvider).write(body);
    } catch (_) {}
    if (ok == state.saveFailed) {
      state = AppState(doc: state.doc, rev: state.rev + 1, canUndo: state.canUndo, canRedo: state.canRedo, loaded: state.loaded, saveFailed: !ok);
    }
  }

  // ---------- 旅の出し入れ ----------
  void addTrip(J t) => edit((d) => listOf(d, 'trips').add(t));
  void removeTrip(String id) => edit((d) => listOf(d, 'trips').removeWhere((t) => t['id'] == id));

  /// 書き出し（HTML 版の「データを書き出す」と同じ形）
  String exportJson() => const JsonEncoder.withIndent(' ').convert({'app': kApp, 'version': kSchema, 'trips': state.trips});

  /// 読み込み。足した旅の数を返す。読めなければ例外（FormatException）
  int importJson(String text) {
    final v = jsonDecode(text);
    if (v is! Map || v['trips'] is! List) throw const FormatException('旅のデータの形ではありません');
    final d = migrateDoc(Map<String, dynamic>.from(v));
    if (d['tooNew'] == true) throw const FormatException('このアプリより新しい版のデータです');
    final incoming = [for (final t in listOf(d, 'trips')) normalizeTrip(t)];
    edit((doc) {
      final trips = listOf(doc, 'trips');
      for (final t in incoming) {
        final i = trips.indexWhere((x) => x['id'] == t['id']);
        if (i >= 0) {
          trips[i] = t;
        } else {
          trips.add(t);
        }
      }
    });
    return incoming.length;
  }
}

final storeProvider = NotifierProvider<TripStore, AppState>(TripStore.new);
