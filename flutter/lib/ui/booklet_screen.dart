// しおり：旅の中身を、配る冊子の順に並べて読む画面
// 表紙 → 旅の概要 → 日程 → 宿 → 持ち物・お土産 → 予算 → きまり・困ったとき・連絡先 → 行きたい所 → メモ
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../data/trip.dart';
import '../state/store.dart';
import 'common.dart';

class BookletScreen extends ConsumerWidget {
  const BookletScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final st = ref.watch(storeProvider);
    final t = st.trip(id);
    final back = IconButton(tooltip: '旅の画面へ戻る', onPressed: () => context.canPop() ? context.pop() : context.go('/trip/$id'), icon: const Km1BIcon(Km1BIconName.chevronLeft));
    if (t == null) {
      return Scaffold(
        appBar: AppBar(leading: back),
        body: const PageBody(children: [Km1EmptyState(title: 'この旅は一覧にありません')]),
      );
    }
    final bk = t['booklet'] as Map;
    bool on(String k) => bk[k] != false;
    return Scaffold(
      appBar: AppBar(leading: back, title: const Text('しおり')),
      body: SafeArea(
        child: PageBody(
          children: [
            if (on('cover')) _Cover(t: t),
            if (on('overview')) _overview(context, t),
            if (on('schedule'))
              for (var d = 1; d <= tripDays(t); d++) _day(context, t, d),
            if (on('stays') && listOf(t, 'stays').isNotEmpty) _stays(context, t),
            if (on('packing')) _packing(context, t),
            if (on('budget')) _budget(context, t),
            if (on('rules')) _rules(context, t),
            if (on('wishes') && listOf(t, 'wishes').isNotEmpty) _wishes(context, t),
            if (on('notes') && listOf(t, 'notes').isNotEmpty) _notes(context, t),
            const Note('印刷と PDF は HTML 版の「しおりを印刷」でできます（Flutter 版は次の段階で対応）。'),
          ],
        ),
      ),
    );
  }

  Widget _p(BuildContext context, String s, {bool strong = false, bool sub = false}) => Padding(
    padding: const EdgeInsets.only(bottom: Km1Space.xs),
    child: Text(s, style: (strong ? Km1Text.body1Strong : Km1Text.body1Para).copyWith(color: sub ? context.km1.inkSecondary : context.km1.ink)),
  );

  Widget _overview(BuildContext context, J t) {
    final meet = t['meet'] as Map, dis = t['disband'] as Map;
    final members = listOf(t, 'members');
    return Sec(
      head: const SecHead('旅の概要'),
      children: [
        const SizedBox(height: Km1Space.sm),
        _p(context, '日にち　${tripRange(t, withYear: true)}（${nightsLabel(tripDays(t))}）'),
        if (str(t['destination']).isNotEmpty) _p(context, '行き先　${t['destination']}'),
        _p(context, '集合　${[tm(meet['time']), str(meet['place'])].where((s) => s.isNotEmpty).join('　').isEmpty ? '未定' : [tm(meet['time']), str(meet['place'])].where((s) => s.isNotEmpty).join('　')}'),
        _p(context, '解散　${[tm(dis['time']), str(dis['place'])].where((s) => s.isNotEmpty).join('　').isEmpty ? '未定' : [tm(dis['time']), str(dis['place'])].where((s) => s.isNotEmpty).join('　')}'),
        if (members.isNotEmpty) ...[
          const SizedBox(height: Km1Space.sm),
          _p(context, '参加する人', strong: true),
          for (final m in members) _p(context, '${m['name']}${str(m['role']).isEmpty ? '' : '（${m['role']}）'}${str(m['note']).isEmpty ? '' : '　${m['note']}'}'),
        ],
      ],
    );
  }

  Widget _day(BuildContext context, J t, int d) {
    final c = context.km1;
    final items = itemsOfDay(t, d);
    final title = str((t['dayTitles'] as Map)['$d']);
    final m = meals(t, d);
    final st = stayForNight(t, d);
    final bk = t['booklet'] as Map;
    return Sec(
      head: SecHead(dayLabel(t, d), sub: title.isEmpty ? null : title),
      children: [
        if (items.isEmpty) const EmptyRow('予定なし'),
        for (final it in items)
          Container(
            decoration: BoxDecoration(
              border: Border(bottom: BorderSide(color: c.strokeSubtle)),
            ),
            padding: const EdgeInsets.symmetric(vertical: Km1Space.sm),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(
                  width: 64,
                  child: Text(
                    '${str(it['start']).isEmpty ? '' : tm(it['start'])}${str(it['end']).isEmpty ? '' : '\n〜${tm(it['end'])}'}',
                    style: Km1Text.body1Strong.copyWith(color: c.ink, fontFeatures: const [FontFeature.tabularFigures()]),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.only(top: 3, right: Km1Space.sm),
                  child: CatMark(it['cat'], label: true),
                ),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(str(it['title']), style: Km1Text.body1Strong.copyWith(color: c.ink)),
                      Text(
                        [
                          itemDesc(it),
                          if (str(it['hours']).isNotEmpty) '営業 ${it['hours']}${str(it['verifiedAt']).isEmpty ? '' : '（${it['verifiedAt']} 確認）'}',
                          if (str(it['feeNote']).isNotEmpty) '料金 ${it['feeNote']}',
                          if (bk['bookno'] != false && str(it['bookNo']).isNotEmpty) '予約 ${str(it['bookSite'])} ${it['bookNo']}',
                          if (str(it['memo']).isNotEmpty) str(it['memo']),
                        ].join(' · '),
                        style: Km1Text.caption1.copyWith(color: c.inkSecondary),
                      ),
                    ],
                  ),
                ),
                if (numOf(it['cost']) != 0) Text(costLabel(numOf(it['cost']), it['costUnit']), style: Km1Text.caption1.copyWith(color: c.ink)),
              ],
            ),
          ),
        Note('食事 朝${m.breakfast}・昼${m.lunch}・夕${m.dinner}　宿 ${st == null ? '－' : st['name']}'),
      ],
    );
  }

  Widget _stays(BuildContext context, J t) {
    final bk = t['booklet'] as Map;
    return Sec(
      head: const SecHead('宿'),
      children: [
        for (final s in listOf(t, 'stays')) ...[
          const SizedBox(height: Km1Space.sm),
          _p(context, str(s['name']), strong: true),
          _p(context, [stayNights(s), if (str(s['checkin']).isNotEmpty) 'チェックイン ${tm(s['checkin'])}', if (str(s['checkout']).isNotEmpty) 'チェックアウト ${tm(s['checkout'])}'].join('　')),
          if (str(s['address']).isNotEmpty) _p(context, '住所　${s['address']}'),
          if (bk['phones'] != false && str(s['phone']).isNotEmpty) _p(context, '電話　${s['phone']}'),
          if (str(s['rooms']).isNotEmpty) _p(context, '部屋割り　${s['rooms']}'),
          if (bk['bookno'] != false && str(s['bookNo']).isNotEmpty) _p(context, '予約　${str(s['bookSite'])} ${s['bookNo']}'),
          if (str(s['memo']).isNotEmpty) _p(context, str(s['memo']), sub: true),
        ],
      ],
    );
  }

  Widget _packing(BuildContext context, J t) {
    final ps = listOf(t, 'packing');
    final sv = listOf(t, 'souvenirs');
    return Sec(
      head: const SecHead('持ち物・お土産'),
      children: [
        for (final g in packGroups(t))
          if (ps.any((p) => p['group'] == g)) ...[
            const SizedBox(height: Km1Space.sm),
            _p(context, g, strong: true),
            for (final p in ps.where((p) => p['group'] == g)) _p(context, '□ ${boolOf(p['must']) ? '★' : ''}${p['name']}${str(p['owner']).isEmpty ? '' : '（${p['owner']}）'}'),
          ],
        if (sv.isNotEmpty) ...[
          const SizedBox(height: Km1Space.sm),
          _p(context, 'お土産', strong: true),
          for (final x in sv) _p(context, '□ ${str(x['to']).isEmpty ? '' : '${x['to']}：'}${x['what']}${numOf(x['budget']) == 0 ? '' : '（${yen(numOf(x['budget']))}）'}'),
        ],
        const Note('★ は必ず持つもの'),
      ],
    );
  }

  Widget _budget(BuildContext context, J t) {
    final b = budget(t);
    if (b.total == 0) return const SizedBox.shrink();
    return Sec(
      head: const SecHead('予算'),
      children: [
        const SizedBox(height: Km1Space.sm),
        for (final k in kCats.where((k) => (b.byCat[k.id] ?? 0) != 0)) _p(context, '${k.label}　${yen(b.byCat[k.id]!)}'),
        _p(context, '合計（${b.n}$kNbsp人分）　${yen(b.total)}　1人あたり ${yen(b.per)}', strong: true),
      ],
    );
  }

  Widget _rules(BuildContext context, J t) {
    final bk = t['booklet'] as Map;
    final rules = listOf(t, 'rules'), tr = listOf(t, 'troubles'), cs = listOf(t, 'contacts');
    if (rules.isEmpty && tr.isEmpty && cs.isEmpty) return const SizedBox.shrink();
    return Sec(
      head: const SecHead('きまり・困ったとき・連絡先'),
      children: [
        if (rules.isNotEmpty) ...[const SizedBox(height: Km1Space.sm), _p(context, '旅のきまり', strong: true), for (var i = 0; i < rules.length; i++) _p(context, '${i + 1}. ${rules[i]['text']}')],
        if (tr.isNotEmpty) ...[const SizedBox(height: Km1Space.sm), _p(context, '困ったとき', strong: true), for (final x in tr) _p(context, '${x['case']}　${str(x['action']).isEmpty ? '' : x['action']}')],
        if (cs.isNotEmpty) ...[
          const SizedBox(height: Km1Space.sm),
          _p(context, '連絡先', strong: true),
          for (final x in cs) _p(context, '${x['name']}　${bk['phones'] != false ? str(x['phone']) : ''}${str(x['note']).isEmpty ? '' : '　${x['note']}'}'),
        ],
      ],
    );
  }

  Widget _wishes(BuildContext context, J t) => Sec(
    head: const SecHead('行きたい所'),
    children: [
      const SizedBox(height: Km1Space.sm),
      for (final w in listOf(t, 'wishes'))
        _p(context, '${w['name']}${str(w['place']).isEmpty ? '' : '（${w['place']}）'}${boolOf(w['rainy']) ? '　雨の日も行ける' : ''}${str(w['note']).isEmpty ? '' : '　${w['note']}'}'),
    ],
  );

  Widget _notes(BuildContext context, J t) => Sec(
    head: const SecHead('メモ'),
    children: [
      for (final n in listOf(t, 'notes')) ...[const SizedBox(height: Km1Space.sm), _p(context, str(n['title']), strong: true), _p(context, str(n['body']))],
    ],
  );
}

/// 表紙（主役の帯：1 画面に 1 つ）
class _Cover extends StatelessWidget {
  const _Cover({required this.t});
  final J t;
  @override
  Widget build(BuildContext context) {
    final c = context.km1;
    return Padding(
      padding: const EdgeInsets.only(bottom: Km1Space.xxxl),
      child: Container(
        padding: const EdgeInsets.all(Km1Space.xxl),
        decoration: BoxDecoration(color: coverColor(context, t['cover']), borderRadius: BorderRadius.circular(Km1Radius.md)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '旅のしおり',
              style: Km1Text.caption1.copyWith(color: c.onBrand, fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: Km1Space.sm),
            Text(str(t['title']).isEmpty ? '名前のない旅' : str(t['title']), style: Km1Text.largeTitle.copyWith(color: c.onBrand)),
            if (str(t['theme']).isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: Km1Space.sm),
                child: Text(
                  str(t['theme']),
                  style: Km1Text.subtitle1.copyWith(color: c.onBrand, fontWeight: FontWeight.w400),
                ),
              ),
            const SizedBox(height: Km1Space.lg),
            Container(height: 1, color: c.onBrandSubtle),
            const SizedBox(height: Km1Space.sm),
            Text(
              [tripRange(t, withYear: true), if (pd(t['start']) != null) nightsLabel(tripDays(t)), str(t['destination'])].where((s) => s.isNotEmpty).join('　'),
              style: Km1Text.body1.copyWith(color: c.onBrand, fontFeatures: const [FontFeature.tabularFigures()]),
            ),
          ],
        ),
      ),
    );
  }
}
