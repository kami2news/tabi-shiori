/* ---------- このサイトについて：取引の相手、データの出どころ、外部への送信 ----------
   観光庁「オンライン旅行取引の表示等に関するガイドライン」は、メタサーチや場貸しサイトにも、
   自らが契約の当事者にならないことを旅行者が容易に認識できるよう表示することを求めている。
   電気通信事業法の外部送信規律に合わせて、ブラウザがどこへ何を送るかも一覧にする。 */
var EXT_SENDS = [
  {to:'Google Fonts（Google LLC）', what:'このページを開いた端末の IP アドレス、ブラウザの種類、開いたページの URL', why:'日本語の書体を表示するため', when:'ページを開いたとき'},
  {to:'OpenStreetMap Foundation（Nominatim）', what:'行き先の文字、予定の場所の名前、IP アドレス、開いたページの URL（リファラ）', why:'行き先と予定の場所の位置を調べるため。宿・お店の候補を集めるときは、まわりの範囲と種類も送る', when:'行き先を決めたとき、「場所の位置を調べる」「宿を集める」「お店を集める」を押したとき'},
  {to:'Wikimedia Foundation（Wikipedia・Wikidata と Wikidata Query Service・Wikimedia Commons）', what:'行き先の緯度・経度、行き先の都道府県と市町村の名前、IP アドレス、開いたページの URL', why:'まわりの観光地と、その公式サイト・文化財の指定・写真の作者、その都道府県の祭り・行事を調べるため', when:'行き先を決めたとき、「行きたい所」「おすすめ」タブを開いたとき、「行き先から探す」を開いたとき（候補の記事の名前だけを送り、選んだ条件や出発地は送らない）'},
  {to:'Overpass API（OpenStreetMap のデータの公開サーバー：overpass-api.de、VK の maps.mail.ru、kumi.systems、private.coffee のうち返事のあったところ）', what:'行き先のまわりの範囲（緯度・経度の四隅）、IP アドレス、開いたページの URL（リファラ）', why:'Wikipedia に記事がない所も含めて、まわりの観光地と営業時間の目安・公式サイトを地図データから集めるため', when:'行き先を決めて「行きたい所」を開いたとき（同じ範囲は 7 日間端末に覚えた結果を使う）'},
  {to:'OpenStreetMap Foundation（地図のタイル）', what:'表示している範囲のタイルの番号（場所と縮尺が分かる）、IP アドレス、開いたページの URL（リファラ）', why:'「日程」の「地図」で、旅の道のりの下に地図を描くため', when:'「地図」を開いたとき、地図を動かしたとき'},
  {to:'気象庁', what:'IP アドレス、開いたページの URL（送るのは地域の番号だけで、行き先の文字や日程は送らない）', why:'旅の日が 7 日以内のとき週間天気予報を、今日のモード・もしものときに警報・注意報を表示するため', when:'「日程」「おすすめ」タブ、今日のモード、もしものときを開いたとき'},
  {to:'Frankfurter（為替）', what:'通貨の記号（USD など）、IP アドレス、開いたページの URL', why:'海外の旅で、現地の通貨が何円かを出すため', when:'海外の旅の「基本情報」を開いたとき（6 時間に 1 回まで）'},
  {to:'外務省（海外安全情報オープンデータ）', what:'国の番号、IP アドレス、開いたページの URL（行き先の文字や日程は送らない）', why:'海外の旅で、危険レベルと最新の注意喚起を出すため', when:'海外の旅の「基本情報」「今日のモード」を開いたとき（1 時間に 1 回まで）'},
  {to:'Open-Meteo', what:'行き先の緯度・経度、IP アドレス、開いたページの URL', why:'その時期の過去 10 年の気温と雨の実績を出すため', when:'「日程」「おすすめ」タブを開いたとき（30 日間は端末に覚えた結果を使う）'},
  {to:'楽天グループ（楽天ウェブサービス）', what:'行き先の緯度・経度、旅の日程と人数、絞り込みの条件、IP アドレス、開いたページの URL', why:'空いている宿と料金を調べるため', when:'楽天のキーが入っていて、「予約・宿」タブを開いたとき（いまは使っていない）'},
  {to:'Anthropic（Claude）', what:'旅の中身（行き先・日程・予定・条件）', why:'「Claude に聞く」で提案を受けるため', when:'claude.ai の中で開き、「Claude に聞く」を押したとき'}
];
var DATA_SOURCES = [
  ['観光地の候補', 'Wikipedia（記事の短い説明・記事へのリンク・日本語版の閲覧数）と Wikidata（位置・記事のある言語の数・何であるか・文化財の指定・公式サイト。CC0）', 'https://ja.wikipedia.org/'],
  ['観光地の候補（地図データ）', 'OpenStreetMap（観光地・文化財の印、名前、位置、営業時間の目安、公式サイト。© OpenStreetMap contributors、ODbL）。Wikipedia の候補と照らし合わせ、記事がない所も足す', 'https://www.openstreetmap.org/copyright'],
  ['行き先から探す', 'このサイトで用意した約 60 か所の一覧（見どころ・例年の時期・テーマ）と、Wikipedia の記事の代表写真（Wikimedia Commons。自由に使えるものだけ、作者つき）。並びは選んだ条件に合う数と近さだけで決める', 'https://ja.wikipedia.org/'],
  ['祭り・行事の例年の時期', 'Wikipedia の「〇〇県の祭り」の分類にある記事の冒頭から、このサイトが読み取った目安（記事の文は載せない）', 'https://ja.wikipedia.org/'],
  ['公式サイト・文化財の指定', 'Wikidata（CC0）', 'https://www.wikidata.org/'],
  ['観光地の写真', 'Wikimedia Commons。写真ごとに作者とライセンスを表示し、表示できない写真は出さない', 'https://commons.wikimedia.org/'],
  ['地図（日程の「地図」）', 'OpenStreetMap のタイル（© OpenStreetMap contributors、ODbL）', 'https://www.openstreetmap.org/copyright'],
  ['位置・宿とお店の一覧', 'OpenStreetMap（© OpenStreetMap contributors、ODbL）', 'https://www.openstreetmap.org/copyright'],
  ['気象警報・注意報', '気象庁ホームページの警報・注意報（発表をそのまま表示。名前と段階の変わった大雨などは、気象庁のページで確かめる形にしている）', 'https://www.jma.go.jp/bosai/warning/'],
  ['祝日', '「国民の祝日に関する法律」に沿って、この端末で計算（春分・秋分は近似式。内閣府の発表で確かめる）', 'https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html'],
  ['天気予報', '気象庁ホームページの週間天気予報。旅のしおりが日付ごとに並べ替えて表示（編集の責任は旅のしおり）', 'https://www.jma.go.jp/bosai/forecast/'],
  ['過去の気候（予報ではない）', 'Open-Meteo（CC BY 4.0。非営利の利用は無料）', 'https://open-meteo.com/'],
  ['為替のレート（海外の旅）', 'Frankfurter（中央銀行などが公表する参考値）', 'https://frankfurter.dev/'],
  ['海外の安全情報', '外務省 海外安全情報オープンデータを加工して作成', 'https://www.ezairyu.mofa.go.jp/html/opendata/'],
  ['コンセントの形と電圧（海外の旅）', 'IEC World Plugs', 'https://www.iec.ch/world-plugs'],
  ['入国の手続き（海外の旅）', '各国政府・外務省・在外公館の案内（2026-12-04 に確認。必ず公式のサイトで確かめる）', 'https://www.anzen.mofa.go.jp/'],
  ['宿の空室と料金（キーがあるときだけ）', '楽天ウェブサービス', 'https://webservice.rakuten.co.jp/']
];
function renderAbout(){
  var row = function(a, b){ return '<tr><th scope="row">' + a + '</th><td>' + b + '</td></tr>'; };
  return '<div class="main__inner about"><h1 class="about__title">このサイトについて</h1>' +
    '<section class="sec" aria-labelledby="ab-deal"><div class="sec-head"><h2 class="sec-title" id="ab-deal">予約と契約の相手</h2></div>' +
    '<p>「旅のしおり」は、旅行の計画を立て、しおりを作るための道具です。<b>旅行業者ではなく、宿・乗り物・お店・体験の予約や販売、代金の受け取りはしていません。</b></p>' +
    '<p>予約サイトのボタンは、行き先・日にち・人数を入れた各社の検索ページを開くだけです。<b>予約の契約は、あなたとリンク先の会社（宿・交通事業者・予約サイト）との間で結ばれます。</b>料金・空き・取消の条件・個人情報の扱いは、リンク先の会社の決まりに従います。このサイトはリンク先の会社と契約や提携をしておらず、紹介の報酬も受け取っていません。</p>' +
    '<p>候補として出す場所や宿は、公開データから機械的に集めたもので、このサイトがすすめたり、質を保証したりするものではありません。価格帯は宿の種類からの目安で、実際の料金ではありません。</p></section>' +
    '<section class="sec" aria-labelledby="ab-data"><div class="sec-head"><h2 class="sec-title" id="ab-data">旅のデータの置き場所</h2></div>' +
    '<p>入れた旅のデータは、あなたの端末のブラウザの中だけに置きます。このサイトのサーバーには送りません（そもそもサーバーを持っていません）。共有リンクは、旅のデータをリンクの「#」より後ろに縮めて入れたもので、リンクを開いても「#」より後ろはどこにも送られません。claude.ai の中で開いたときは、「保存」を押すと、claude.ai 上のこのページ自体に旅のデータが書き込まれます。</p><p>「アルバム」に入れた写真は、この端末のブラウザの中（IndexedDB）だけに置きます。読み込むときに小さく作り直すので、撮影場所などの写真の情報は残りません。書き出したファイル・共有リンク・claude.ai への保存には写真は入りません。</p></section>' +
    '<section class="sec" aria-labelledby="ab-send"><div class="sec-head"><h2 class="sec-title" id="ab-send">外部に送られる情報</h2></div>' +
    '<p>候補や書体を表示するため、ブラウザが次の会社・団体に情報を送ります。どれも、このサイトの運営者は受け取りません。</p>' +
    '<div class="about__table-wrap"><table class="about__table"><thead><tr><th scope="col">送り先</th><th scope="col">送る情報</th><th scope="col">目的</th><th scope="col">いつ</th></tr></thead><tbody>' +
    EXT_SENDS.map(function(x){ return '<tr><th scope="row">' + esc(x.to) + '</th><td>' + esc(x.what) + '</td><td>' + esc(x.why) + '</td><td>' + esc(x.when) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
    '<p class="sec-note">予約サイトや地図のボタンを押したときは、そのサイトを開くので、開いた先の決まりで情報が扱われます。</p></section>' +
    '<section class="sec" aria-labelledby="ab-src"><div class="sec-head"><h2 class="sec-title" id="ab-src">データの出どころとライセンス</h2></div>' +
    '<table class="about__table about__table--2"><tbody>' + DATA_SOURCES.map(function(x){ return row(esc(x[0]), esc(x[1]) + ' <a class="km1-link" href="' + esc(x[2]) + '" target="_blank" rel="noopener">' + esc(x[2].replace(/^https:\/\//, '').replace(/\/$/, '')) + '</a>'); }).join('') + '</tbody></table>' +
    '<p class="sec-note">Wikipedia は候補を探す入口として使い、営業日・料金などは公式サイトで確かめる前提にしています。候補から日程に入れた予定は、確かめて印を付けるまで「未確認」と出ます。</p></section>' +
    '<section class="sec" aria-labelledby="ab-op"><div class="sec-head"><h2 class="sec-title" id="ab-op">運営と問い合わせ</h2></div>' +
    '<table class="about__table about__table--2"><tbody>' + row('運営', '個人（無料・広告なし。営利の事業としては運営していません）') +
    row('問い合わせ', '<a class="km1-link" href="https://github.com/kami2news/tabi-shiori/issues" target="_blank" rel="noopener">GitHub の Issues</a>（返事は数日かかることがあります）') +
    row('ソースコード', '<a class="km1-link" href="https://github.com/kami2news/tabi-shiori" target="_blank" rel="noopener">github.com/kami2news/tabi-shiori</a>（MIT ライセンス）') + '</tbody></table></section>' +
    '<p><a class="km1-btn" href="#">' + icon('chevron-left') + '旅の一覧に戻る</a></p></div>';
}
