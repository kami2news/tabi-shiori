# 旅のしおり / Tabi Shiori

旅行の計画を日ごとに組み立てて、そのまま「旅のしおり」として印刷・PDF にできる Web アプリ。1 つの HTML ファイルで動く。デザインは [KM1](https://github.com/kami2news/km1-design-system)（Microsoft Fluent 2 を土台にしたデザイン標準）に従う。

**使う / Open:** https://kami2news.github.io/tabi-shiori/

*A single-file web app for planning a trip day by day and printing it as a travel booklet ("tabi no shiori"). Styled with the KM1 design system.*

![日程の画面 / Schedule view](docs/schedule.png)

## できること / Features

| 画面 | 中身 |
|---|---|
| 旅の一覧 | 旅をいくつでも作れる。出発日の近い順に並び、「出発まであと ○ 日」を出す。見本の旅（金沢 2泊3日）も入れられる |
| 日程 | 日ごとの予定（時刻・種類・場所・費用・リンク・メモ）。移動は手段と出発・到着も入れられる。時刻の順に自動で並ぶ。種類は色と模様の両方で見分ける（KM1-COL-001） |
| 持ち物 | 分類ごとのチェックリスト。よく使う持ち物をまとめて追加できる |
| 予算 | 予定とそのほかの費用から、全員分の合計と 1 人あたりを出す。1 人あたりの上限を入れると残りを `Meter` で出す |
| メモ | 集合場所などのメモと、連絡先の一覧 |
| しおり | 表紙・日程・持ち物・予算・メモを冊子の形に組む。用紙は A5 か A4 |

削除した項目は、お知らせの「元に戻す」で戻せる。

![しおりの画面 / Booklet view](docs/booklet.png)

## 保存のしかた / Saving

- **claude.ai のアーティファクトとして開いたとき:** 上のバーの「保存」で、ページ自体を新しい内容で公開し直す（`artifact` 機能）。共有したリンクを開いた人には、最後に保存した内容が見える。保存前の変更はブラウザの `localStorage` に下書きとして残る。
- **ファイルとして開いたとき:** 変更はそのブラウザの `localStorage` に自動で残る。
- **別の端末へ移す:** 一覧の「データを書き出す」でコピーした文字を、移した先の「データを読み込む」に貼り付ける。

データはページの中の `<script id="trip-data" type="application/json">` に入る。保存のたびに、`app-style`・`app-code` の中身はそのままで、この部分だけを書き換えた HTML を組み直す。

## 印刷のしかた / Printing

- ファイルとして開いたときは、しおりの画面の「印刷・PDF で保存」でそのまま印刷できる。
- claude.ai の中ではブラウザの印刷が使えないため、「しおりをファイルに保存」（`downloads` 機能）で冊子だけの HTML を保存し、それを開いて印刷する。

## 作り方 / Build

```
src/app.css   アプリの CSS（KM1 の tokens.css・bundle.css の上に重ねる）
src/app.js    アプリの本体（React などは使わない）
index.html    できあがったページ（GitHub Pages でそのまま公開）
build.py      KM1 の CSS・アイコンと合わせて index.html を作る
check.py      Playwright で画面を撮り、保存と読み直し・しおりのファイル保存を確かめる
```

```bash
git clone https://github.com/kami2news/km1-design-system ../km1-design-system
python3 build.py ../km1-design-system      # index.html ができる
pip install playwright && python3 check.py  # 画面を shots/ に撮る（任意）
```

アイコンは KM1 の `icons/sprite-20.svg` から、使うものだけを取り出して埋め込む。

## 表記とライセンス / License

MIT License（`LICENSE`）。KM1 の CSS とアイコンを含む。アイコンのもとにした絵のライセンスは `LICENSE-Fluent.txt`。

designed with KM1
