# 旅のしおり — Flutter 版 / Flutter app

旅のしおりの Flutter 版。スマートフォン（Android・iOS）を主な対象にし、同じコードで Web・Windows・macOS にも出す。デザインは [KM1](https://github.com/kami2news/km1-design-system)（`lib/km1/` に KM1 の `km1_theme.dart`・`km1_widgets.dart`・アイコンを写して使う）。

HTML 版（リポジトリの直下の `index.html`）と **同じデータの形（版 2）** を読み書きする。

- 共有リンク（`https://kami2news.github.io/tabi-shiori/#share=…`）は HTML 版と Flutter 版のどちらで作っても、どちらでも開ける。
- 「データを書き出す」の文字は、そのままもう片方の「データを読み込む」に貼り付けられる。
- HTML 版だけが使う項目（位置・天気の控えなど）も消さずに残す。そのため旅のデータは型つきのクラスに写さず、`Map` のまま `lib/data/trip.dart` の関数で読み書きする（KM1 の Flutter 標準の freezed を使わない理由）。

## 動かし方 / Run

```powershell
cd flutter
flutter pub get
flutter run                 # つないだ端末・エミュレーターで
flutter run -d chrome       # Web で
flutter test                # データの計算（1 行で追加・精算・版の読み替え・共有リンク）と画面の通し確認
```

## 中身 / Layout

```
lib/
  data/trip.dart        データの形・版の読み替え・日付と金額・日程・ゆとり・予算・精算・持ち物・見本の旅
  data/quick.dart       1 行で追加（「13:00-15:00 兼六園を散歩 @兼六園 500円」を読み取る）
  data/share.dart       共有リンク（deflate-raw + base64url。HTML 版と同じ）
  data/recommend.dart   日程の見直し・持ち物のおすすめ・地図で探す・すべての旅から探す
  state/store.dart      状態（Riverpod）。元に戻す・やり直す（60 回）と端末への保存
  ui/                   画面（一覧・旅のタブ 8 つ・しおり・共有・検索）
  km1/                  KM1 の写し（MIT）
```

## HTML 版からの移行の進み具合 / Status

| 機能 | Flutter 版 |
|---|---|
| 旅の一覧・新しい旅・見本の旅・書き出しと読み込み | ○ |
| 日程（日ごと・行程表・1 行で追加・並べ替え・空き時間と重なり・ゆとり・地図で開く） | ○ |
| 行きたい所・持ち物（人ごとの準備）・お土産・予算（計器）・立て替えと精算 | ○ |
| 予約・宿・連絡先・きまり・困ったとき・メモ・基本情報・参加する人 | ○ |
| おすすめ（日程の見直し・持ち物のおすすめ・Google マップで探す） | ○ |
| 共有リンク（作る・開く）・すべての旅から探す・元に戻す／やり直す | ○ |
| しおり（画面で読む） | ○ |
| しおりの印刷・PDF（A5・A4・中綴じ冊子） | 次の段階 |
| まわりの観光地の候補（Wikipedia・Wikidata）、お店と宿の候補（OpenStreetMap）、楽天トラベル | 次の段階 |
| 天気の目安（気象庁の週間予報・過去 10 年の実績）、移動時間の目安 | 次の段階 |
| 予約サイトへ条件を入れて開く | 次の段階 |
| Claude に聞く | Flutter 版では使えない（claude.ai の中でだけ動く機能のため） |
