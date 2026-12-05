/* ---------- 海外の旅 ----------
   行き先の国を見分けて、時差・通貨と換算・コンセントと電圧・緊急の電話番号・入国の手続き・外務省の海外安全情報を出す。
   データの元（2026-12-04 に確認）：
   ・コンセントの形と電圧：IEC World Plugs（Wikipedia「Mains electricity by country」の IEC 2020 の注記と照らし合わせた）
   ・緊急の電話番号：Wikipedia「List of emergency telephone numbers」。外務省の国別ページでも確かめるよう書く
   ・入国の手続き：各国政府・外務省・在外公館の案内。変わりやすいので、確かめた日を出し、必ず公式へつなぐ
   ・為替：Frankfurter（中央銀行などが公表する参考値。無料・鍵なし。https://frankfurter.dev/）
   ・海外安全情報：外務省 海外安全情報オープンデータ（政府標準利用規約 2.0。出典と、加工した旨を書く） */

var ABROAD_CHECKED = '2026-12-05';
var MOFA_LEVEL = ['', '十分注意してください', '不要不急の渡航は止めてください', '渡航は止めてください（渡航中止勧告）', '退避してください。渡航は止めてください（退避勧告）'];

/* 入国の手続き：日本のパスポートで、観光の短い旅のとき。until は免除などの期限（その日までの入国が対象） */
var ENT = {
  esta:{t:'ESTA（電子渡航認証）を申請する', d:'ビザなしで空路・海路から入るときに要ります。許可まで時間がかかることがあるので、早めに申請します。申請は米国政府のサイトだけで行います（よく似た有料の代行サイトに注意）。', u:'https://esta.cbp.dhs.gov/', due:21},
  gcnmi:{t:'G-CNMI ETA か ESTA を申請する', d:'グアム・北マリアナ諸島に 45 日以内の観光で行くときは、無料の G-CNMI ETA で入れます（ESTA があれば不要）。搭乗の 7 日前までの申請が勧められています。', u:'https://g-cnmi-eta.cbp.dhs.gov/', due:10},
  eta_ca:{t:'eTA（電子渡航認証）を申請する', d:'空路でカナダに入るときに要ります。申請はカナダ政府のサイトで行います。', u:'https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/eta.html', due:21},
  eta_uk:{t:'ETA（電子渡航認証）を申請する', d:'2025 年 1 月 8 日から、日本のパスポートでも英国に入る（乗り継ぎを含む）ときに要ります。申請は英国政府のサイトか公式アプリで行います。', u:'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', due:21},
  eta_au:{t:'ETA（サブクラス 601）を申請する', d:'オーストラリアに観光で入るときに要ります。申請は豪州政府の公式アプリ（AustralianETA）で行います。', u:'https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/electronic-travel-authority-601', due:21},
  nzeta:{t:'NZeTA を申請する', d:'ニュージーランドに入るときに要ります。申請はニュージーランド政府のサイトか公式アプリで行います。', u:'https://www.immigration.govt.nz/new-zealand-visas/visas/visa/nzeta', due:21},
  kr:{t:'電子入国申告（e-Arrival Card）を出す', d:'日本のパスポートは K-ETA の申請が 2027 年 12 月 31 日まで免除されています（2026 年 11 月 23 日に韓国法務部が延長を発表）。免除で入るときは、到着前に電子入国申告を出します。', u:'https://e-arrivalcard.go.kr/', due:3, until:'2027-12-31',
    after:'K-ETA の免除は 2027 年 12 月 31 日まで（2026 年 12 月 5 日の時点で、2028 年からの扱いは発表されていません）。出発前に K-ETA の公式サイトで確かめます。', afterU:'https://www.k-eta.go.kr/'},
  cn:{t:'ビザが要らない条件を確かめる', d:'日本のパスポートで 30 日以内の観光などは、2028 年 12 月 31 日までの入国はビザが要りません（2026 年 12 月 1 日に中国外交部が延長を発表）。', u:'https://www.mofa.go.jp/mofaj/toko/visa/index.html', due:30, until:'2028-12-31',
    after:'中国のビザ免除は 2028 年 12 月 31 日の入国まで（2026 年 12 月 5 日の時点で、その後の扱いは発表されていません）。発表がなければビザが要ります。在日本中国大使館の案内で確かめます。', afterU:'https://www.mofa.go.jp/mofaj/toko/visa/index.html'},
  tdac:{t:'タイ デジタル到着カード（TDAC）を出す', d:'タイに入るすべての外国人が出します。到着の 3 日前から登録でき、無料です。よく似た有料のサイトに注意します。', u:'https://tdac.immigration.go.th/', due:3},
  sgac:{t:'SG アライバルカードを出す', d:'シンガポールに入る人が、到着の 3 日前から入国管理局（ICA）のサイトか公式アプリで出します。無料です。', u:'https://eservices.ica.gov.sg/sgarrivalcard/', due:3},
  vn:{t:'ビザが要らない日数を確かめる', d:'日本のパスポートは 45 日以内ならビザが要りません（2028 年 3 月 14 日までの措置）。それより長いときは電子ビザを申請します。', u:'https://evisa.gov.vn/', due:30},
  twac:{t:'台湾の入国カード（TWAC）をオンラインで出す', d:'2025 年 10 月 1 日から紙の入国カードがなくなり、オンラインで出します。到着前の数日のうちに登録でき、無料です。よく似た有料のサイトに注意します。', u:'https://twac.immigration.gov.tw/', due:3},
  id_voa:{t:'到着ビザ（e-VOA か VOA）を用意する', d:'日本のパスポートは、いまはビザ免除が止まっていて、30 日以内の観光でも到着ビザが要ります。出発前にオンラインで e-VOA を取るか、到着した空港で VOA を取ります（有料）。', u:'https://evisa.imigrasi.go.id/', due:14},
  id_all:{t:'All Indonesia（到着カード）を出す', d:'税関・検疫・到着カードをまとめた申告で、到着の 3 日前から登録でき、無料です。QR コードを保存して空港で見せます。', u:'https://allindonesia.imigrasi.go.id/', due:3},
  id_bali:{t:'バリ島の観光税（Love Bali）を払う', d:'バリ島を観光する外国人が払います。出発前にオンラインで払っておくと、到着してから手間がかかりません。', u:'https://lovebali.baliprov.go.id/', due:7, bali:true},
  ph:{t:'eTravel を登録する', d:'フィリピンに入る人が、到着の 72 時間前から登録します（無料）。紙の入国カードと税関申告書はなくなりました。', u:'https://etravel.gov.ph/', due:3},
  mdac:{t:'デジタル入国カード（MDAC）を出す', d:'マレーシアに入る外国人が、到着の 3 日前から登録します（無料）。手数料を求める偽のサイトに注意するよう、日本の総領事館が呼びかけています。', u:'https://imigresen-online.imi.gov.my/mdac/main', due:3},
  kh:{t:'ビザ（e-Visa か到着ビザ）と e-Arrival を用意する', d:'日本のパスポートでも観光のビザが要ります。出発前に e-Visa を取るか、到着した空港で取ります。別に、オンラインの入国カード e-Arrival も出します。', u:'https://www.evisa.gov.kh/', due:14, more:[['e-Arrival', 'https://arrival.gov.kh/']]},
  in_visa:{t:'e-Visa を申請する', d:'日本のパスポートでも観光のビザが要ります。短い観光はインド政府の e-Visa で申請します。', u:'https://indianvisaonline.gov.in/evisa/', due:14},
  in_arr:{t:'e-Arrival Card を出す', d:'2026 年 4 月 1 日から紙の入国カードがなくなり、到着前の 72 時間のうちにオンラインで出します（無料）。', u:'https://indianvisaonline.gov.in/earrival/', due:3},
  lk:{t:'ETA（電子渡航認証）を登録する', d:'2026 年 5 月 25 日に到着ビザがなくなり、短い滞在でも出発前の ETA の登録が要ります（在スリランカ日本国大使館の案内）。', u:'https://eta.gov.lk/', due:14},
  np:{t:'観光ビザを用意する', d:'日本のパスポートでも、滞在の長さによらず観光ビザが要ります。取り方（事前のオンライン申請・到着時の取得）が変わりつつあるので、ネパール入国管理局の案内で確かめます。', u:'https://nepaliport.immigration.gov.np/', due:21},
  eg:{t:'観光ビザ（e-Visa か到着ビザ）を用意する', d:'日本のパスポートでもビザが要ります。出発前に公式の e-Visa を取るか、到着した空港の銀行の窓口で買います。', u:'https://visa2egypt.gov.eg/', due:14},
  mv:{t:'IMUGA（旅行の申告）を出す', d:'到着の 96 時間前からオンラインで出します。30 日以内の観光なら、ビザは到着の空港で出されます。', u:'https://imuga.immigration.gov.mv/', due:3},
  schengen:{t:'シェンゲン圏の入国のしかたを確かめる', d:'入国審査で、顔写真と指紋を登録する出入国システム（EES）があります。電子渡航認証の ETIAS は、2026 年 12 月 4 日の時点でまだ始まっていません。', u:'https://travel-europe.europa.eu/', due:30}
};

/* 国の表。n 名前、a 行き先の文字から見分ける言葉、m 外務省の国コード、cur 通貨、tz 時間帯、plug 差し込みの形、v 電圧、em 緊急の電話番号、ent 入国の手続き */
var COUNTRY = {
  KR:{n:'韓国', a:'韓国|大韓民国|ソウル|釜山|プサン|済州|チェジュ|仁川|インチョン|慶州|大邱|テグ', m:'0082', cur:'KRW', tz:'Asia/Seoul', plug:'C・F', v:'220', em:[['112', '警察'], ['119', '救急・消防']], ent:['kr']},
  TW:{n:'台湾', a:'台湾|台北|臺北|台中|台南|高雄|花蓮|九份|淡水', m:'0886', cur:'TWD', tz:'Asia/Taipei', plug:'A・B', v:'110', em:[['110', '警察'], ['119', '救急・消防']], ent:['twac']},
  CN:{n:'中国', a:'中国(?!地方|山地|自動車道)|中華人民共和国|北京|上海|広州|深圳|西安|成都|大連|杭州|蘇州|青島|重慶|桂林|ハルビン', m:'0086', cur:'CNY', tz:'Asia/Shanghai', plug:'A・I（C も多い）', v:'220', em:[['110', '警察'], ['120', '救急'], ['119', '消防']], ent:['cn']},
  HK:{n:'香港', a:'香港|ホンコン', m:'0852', cur:'HKD', tz:'Asia/Hong_Kong', plug:'G（D もある）', v:'220', em:[['999', '警察・救急・消防']], ent:[]},
  MO:{n:'マカオ', a:'マカオ|澳門', m:'0853', cur:'MOP', tz:'Asia/Macau', plug:'G・D・M', v:'230', em:[['999', '警察・救急・消防']], ent:[]},
  TH:{n:'タイ', a:'タイ|バンコク|プーケット|チェンマイ|パタヤ|クラビ|サムイ|アユタヤ', m:'0066', cur:'THB', tz:'Asia/Bangkok', plug:'A・B・C・O', v:'230', em:[['191', '警察'], ['1669', '救急'], ['199', '消防']], ent:['tdac']},
  VN:{n:'ベトナム', a:'ベトナム|ハノイ|ホーチミン|ダナン|ホイアン|ハロン|フエ|ニャチャン|フーコック', m:'0084', cur:'VND', tz:'Asia/Ho_Chi_Minh', plug:'A・C・F', v:'220', em:[['113', '警察'], ['115', '救急'], ['114', '消防']], ent:['vn']},
  SG:{n:'シンガポール', a:'シンガポール|セントーサ', m:'0065', cur:'SGD', tz:'Asia/Singapore', plug:'G（C・M もある）', v:'230', em:[['999', '警察'], ['995', '救急・消防']], ent:['sgac']},
  MY:{n:'マレーシア', a:'マレーシア|クアラルンプール|コタキナバル|ペナン|ランカウイ|マラッカ', m:'0060', cur:'MYR', tz:'Asia/Kuala_Lumpur', plug:'G（C・M もある）', v:'230', em:[['999', '警察・救急・消防']], ent:['mdac']},
  ID:{n:'インドネシア', a:'インドネシア|ジャカルタ|ジョグジャカルタ|バリ|ウブド|ロンボク', m:'0062', cur:'IDR', tz:'Asia/Jakarta', plug:'C・F', v:'230', em:[['112', '警察・救急・消防（共通）'], ['110', '警察'], ['118', '救急']], ent:['id_voa', 'id_all', 'id_bali']},
  PH:{n:'フィリピン', a:'フィリピン|マニラ|セブ|ボホール|ボラカイ|パラワン', m:'0063', cur:'PHP', tz:'Asia/Manila', plug:'A・B・C', v:'230', em:[['911', '警察・救急・消防']], ent:['ph']},
  KH:{n:'カンボジア', a:'カンボジア|シェムリアップ|アンコール|プノンペン', m:'0855', cur:'KHR', tz:'Asia/Phnom_Penh', plug:'A・C・G', v:'230', em:[['117', '警察'], ['119', '救急'], ['118', '消防']], ent:['kh']},
  LA:{n:'ラオス', a:'ラオス|ルアンパバーン|ビエンチャン', m:'0856', cur:'LAK', tz:'Asia/Vientiane', plug:'A・B・C・E・F', v:'230', em:[['191', '警察'], ['195', '救急'], ['190', '消防']], ent:[]},
  IN:{n:'インド', a:'インド(?!洋)|デリー|ムンバイ|アグラ|ジャイプール|バラナシ|ベンガルール|コルカタ', m:'0091', cur:'INR', tz:'Asia/Kolkata', plug:'C・D・M', v:'230', em:[['112', '警察・救急・消防（共通）']], ent:['in_visa', 'in_arr']},
  NP:{n:'ネパール', a:'ネパール|カトマンズ|ポカラ', m:'0977', cur:'NPR', tz:'Asia/Kathmandu', plug:'C・D・M', v:'230', em:[['100', '警察'], ['102', '救急'], ['101', '消防']], ent:['np']},
  LK:{n:'スリランカ', a:'スリランカ|コロンボ|シーギリヤ|キャンディ', m:'0094', cur:'LKR', tz:'Asia/Colombo', plug:'D・G・M', v:'230', em:[['119', '警察'], ['110', '救急・消防']], ent:['lk']},
  MN:{n:'モンゴル', a:'モンゴル(?!国内)|ウランバートル', m:'0976', cur:'MNT', tz:'Asia/Ulaanbaatar', plug:'C・E', v:'220', em:[['105', '共通'], ['102', '警察'], ['103', '救急'], ['101', '消防']], ent:[]},
  MV:{n:'モルディブ', a:'モルディブ|マーレ', m:'0960', cur:'MVR', tz:'Indian/Maldives', plug:'D・G', v:'230', em:[['911', '共通']], ent:['mv']},
  AE:{n:'アラブ首長国連邦', a:'アラブ首長国連邦|ドバイ|アブダビ', m:'0971', cur:'AED', tz:'Asia/Dubai', plug:'G', v:'230', em:[['999', '警察'], ['998', '救急'], ['997', '消防']], ent:[]},
  TR:{n:'トルコ', a:'トルコ|イスタンブール|カッパドキア|パムッカレ', m:'0090', cur:'TRY', tz:'Europe/Istanbul', plug:'C・F', v:'230', em:[['112', '警察・救急・消防（共通）']], ent:[]},
  EG:{n:'エジプト', a:'エジプト|カイロ|ギザ|ルクソール|アスワン', m:'0020', cur:'EGP', tz:'Africa/Cairo', plug:'C・F', v:'220', em:[['122', '警察'], ['123', '救急'], ['180', '消防'], ['126', '観光警察']], ent:['eg']},
  US:{n:'アメリカ合衆国', a:'アメリカ|米国|ニューヨーク|ロサンゼルス|サンフランシスコ|ラスベガス|シアトル|ボストン|シカゴ|ワシントンD\\.?C|オーランド|マイアミ|サンディエゴ|ハワイ|ホノルル|ワイキキ|オアフ|マウイ|カウアイ|アラスカ|グランドキャニオン|イエローストーン|アトランタ|フィラデルフィア|デンバー|ダラス|ヒューストン|ニューオーリンズ|フロリダ|カリフォルニア|アリゾナ|セドナ|テキサス|ジョージア州', m:'1000', cur:'USD', tz:'America/New_York', plug:'A・B', v:'120', em:[['911', '警察・救急・消防']], ent:['esta']},
  GU:{n:'グアム', a:'グアム', m:'1002', cur:'USD', tz:'Pacific/Guam', plug:'A・B', v:'120', em:[['911', '警察・救急・消防']], ent:['gcnmi']},
  MP:{n:'北マリアナ諸島（サイパン）', a:'サイパン|テニアン|北マリアナ', m:'1001', cur:'USD', tz:'Pacific/Saipan', plug:'A・B', v:'120', em:[['911', '警察・救急・消防']], ent:['gcnmi']},
  PW:{n:'パラオ', a:'パラオ|コロール', m:'0680', cur:'USD', tz:'Pacific/Palau', plug:'A・B', v:'120', em:[['911', '警察・救急・消防']], ent:[]},
  CA:{n:'カナダ', a:'カナダ|バンクーバー|トロント|モントリオール|ケベック|バンフ|ナイアガラ|ホワイトホース|イエローナイフ|プリンスエドワード', m:'9001', cur:'CAD', tz:'America/Toronto', plug:'A・B', v:'120', em:[['911', '警察・救急・消防']], ent:['eta_ca']},
  MX:{n:'メキシコ', a:'メキシコ|カンクン|グアナファト|オアハカ', m:'0052', cur:'MXN', tz:'America/Mexico_City', plug:'A・B', v:'127', em:[['911', '警察・救急・消防']], ent:[]},
  PE:{n:'ペルー', a:'ペルー|マチュピチュ|クスコ|リマ', m:'0051', cur:'PEN', tz:'America/Lima', plug:'A・B・C', v:'220', em:[['911', '共通'], ['105', '警察'], ['106', '救急']], ent:[]},
  BR:{n:'ブラジル', a:'ブラジル|リオデジャネイロ|サンパウロ|イグアス', m:'0055', cur:'BRL', tz:'America/Sao_Paulo', plug:'C・N', v:'127・220', em:[['190', '警察'], ['192', '救急'], ['193', '消防']], ent:[]},
  AU:{n:'オーストラリア', a:'オーストラリア|豪州|シドニー|メルボルン|ケアンズ|ゴールドコースト|ブリスベン|パース|アデレード|ウルル|エアーズロック|ダーウィン|ハミルトン島|タスマニア', m:'0061', cur:'AUD', tz:'Australia/Sydney', plug:'I', v:'230', em:[['000', '警察・救急・消防']], ent:['eta_au']},
  NZ:{n:'ニュージーランド', a:'ニュージーランド|オークランド|クライストチャーチ|クイーンズタウン|ウェリントン|ロトルア|テカポ|ミルフォード', m:'0064', cur:'NZD', tz:'Pacific/Auckland', plug:'I', v:'230', em:[['111', '警察・救急・消防']], ent:['nzeta']},
  FJ:{n:'フィジー', a:'フィジー|ナンディ', m:'0679', cur:'FJD', tz:'Pacific/Fiji', plug:'I', v:'240', em:[['911', '共通'], ['917', '警察'], ['910', '消防']], ent:[]},
  GB:{n:'イギリス', a:'イギリス|英国|ロンドン|エディンバラ|マンチェスター|リバプール|オックスフォード|コッツウォルズ|スコットランド|湖水地方', m:'0044', cur:'GBP', tz:'Europe/London', plug:'G', v:'230', em:[['999', '警察・救急・消防'], ['112', '共通']], ent:['eta_uk']},
  FR:{n:'フランス', a:'フランス|パリ|ニース|モン・?サン・?ミシェル|リヨン|ボルドー|ストラスブール|マルセイユ', m:'0033', cur:'EUR', tz:'Europe/Paris', plug:'C・E', v:'230', em:[['112', '共通'], ['17', '警察'], ['15', '救急'], ['18', '消防']], ent:['schengen']},
  DE:{n:'ドイツ', a:'ドイツ|ベルリン|ミュンヘン|フランクフルト|ハンブルク|ケルン|ドレスデン|ローテンブルク|ハイデルベルク', m:'0049', cur:'EUR', tz:'Europe/Berlin', plug:'C・F', v:'230', em:[['110', '警察'], ['112', '救急・消防']], ent:['schengen']},
  IT:{n:'イタリア', a:'イタリア|ローマ|ミラノ|フィレンツェ|ヴェネツィア|ベネチア|ナポリ|シチリア|アマルフィ|ピサ', m:'0039', cur:'EUR', tz:'Europe/Rome', plug:'C・F・L', v:'230', em:[['112', '警察・救急・消防（共通）']], ent:['schengen']},
  ES:{n:'スペイン', a:'スペイン|マドリード|バルセロナ|セビリア|グラナダ|バレンシア', m:'0034', cur:'EUR', tz:'Europe/Madrid', plug:'C・F', v:'230', em:[['112', '警察・救急・消防（共通）']], ent:['schengen']},
  PT:{n:'ポルトガル', a:'ポルトガル|リスボン|ポルト', m:'0351', cur:'EUR', tz:'Europe/Lisbon', plug:'C・F', v:'230', em:[['112', '警察・救急・消防（共通）']], ent:['schengen']},
  NL:{n:'オランダ', a:'オランダ|アムステルダム|ロッテルダム', m:'0031', cur:'EUR', tz:'Europe/Amsterdam', plug:'C・F', v:'230', em:[['112', '警察・救急・消防（共通）']], ent:['schengen']},
  BE:{n:'ベルギー', a:'ベルギー|ブリュッセル|ブルージュ', m:'0032', cur:'EUR', tz:'Europe/Brussels', plug:'C・E', v:'230', em:[['112', '警察・救急・消防（共通）']], ent:['schengen']},
  CH:{n:'スイス', a:'スイス|チューリッヒ|ジュネーブ|ツェルマット|インターラーケン|ルツェルン|グリンデルワルト', m:'0041', cur:'CHF', tz:'Europe/Zurich', plug:'C・J', v:'230', em:[['117', '警察'], ['144', '救急'], ['118', '消防'], ['112', '共通']], ent:['schengen']},
  AT:{n:'オーストリア', a:'オーストリア|ウィーン|ザルツブルク|ハルシュタット', m:'0043', cur:'EUR', tz:'Europe/Vienna', plug:'C・F', v:'230', em:[['133', '警察'], ['144', '救急'], ['122', '消防'], ['112', '共通']], ent:['schengen']},
  CZ:{n:'チェコ', a:'チェコ|プラハ|チェスキー', m:'0420', cur:'CZK', tz:'Europe/Prague', plug:'C・E', v:'230', em:[['112', '共通'], ['158', '警察'], ['155', '救急'], ['150', '消防']], ent:['schengen']},
  GR:{n:'ギリシャ', a:'ギリシャ|アテネ|サントリーニ|ミコノス', m:'0030', cur:'EUR', tz:'Europe/Athens', plug:'C・F', v:'230', em:[['112', '共通'], ['100', '警察'], ['166', '救急'], ['199', '消防']], ent:['schengen']},
  FI:{n:'フィンランド', a:'フィンランド|ヘルシンキ|ロヴァニエミ|ラップランド', m:'0358', cur:'EUR', tz:'Europe/Helsinki', plug:'C・F', v:'230', em:[['112', '警察・救急・消防（共通）']], ent:['schengen']}
};
/* 時間帯がいくつもある国：選べるようにし、行き先の言葉か、地図データの州・県の符号から決める */
var ZONES = {
  US:[['Pacific/Honolulu', 'ハワイ', 'ハワイ|ホノルル|ワイキキ|オアフ|マウイ|カウアイ', 'HI'], ['America/Anchorage', 'アラスカ', 'アラスカ|アンカレッジ|フェアバンクス', 'AK'],
      ['America/Los_Angeles', '太平洋時間（西海岸）', 'ロサンゼルス|サンフランシスコ|ラスベガス|シアトル|サンディエゴ|ポートランド|カリフォルニア', 'CA WA OR NV'],
      ['America/Phoenix', 'アリゾナ', 'アリゾナ|グランドキャニオン|セドナ|フェニックス', 'AZ'],
      ['America/Denver', '山岳時間', 'デンバー|イエローストーン|ソルトレイク|コロラド|ユタ', 'CO UT NM MT WY ID'],
      ['America/Chicago', '中部時間', 'シカゴ|ダラス|ヒューストン|テキサス|ニューオーリンズ|ミネアポリス', 'IL TX LA MN WI MO IA KS NE OK AR MS AL TN SD ND'],
      ['America/New_York', '東部時間（東海岸）', 'ニューヨーク|ボストン|ワシントン|オーランド|マイアミ|フロリダ|フィラデルフィア|アトランタ', 'NY MA DC FL PA GA NJ VA NC SC MD CT RI VT NH ME OH MI IN KY WV DE']],
  CA:[['America/Vancouver', '太平洋時間（バンクーバーなど）', 'バンクーバー|ビクトリア|ウィスラー', 'BC'], ['America/Whitehorse', 'ユーコン', 'ホワイトホース|ユーコン', 'YT'], ['America/Edmonton', '山岳時間（バンフなど）', 'バンフ|カルガリー|エドモントン|ジャスパー|イエローナイフ|アルバータ', 'AB NT'],
      ['America/Winnipeg', '中部時間', 'ウィニペグ|チャーチル', 'MB'], ['America/Toronto', '東部時間（トロント・モントリオールなど）', 'トロント|モントリオール|ケベック|ナイアガラ|オタワ', 'ON QC'], ['America/Halifax', '大西洋時間', 'ハリファックス|プリンスエドワード', 'NS PE NB']],
  AU:[['Australia/Perth', '西部（パース）', 'パース', 'WA'], ['Australia/Darwin', '北部（ダーウィン・ウルル）', 'ダーウィン|ウルル|エアーズロック', 'NT'], ['Australia/Adelaide', '南部（アデレード）', 'アデレード', 'SA'],
      ['Australia/Brisbane', 'クイーンズランド（ケアンズ・ゴールドコースト）', 'ケアンズ|ゴールドコースト|ブリスベン|ハミルトン島|クイーンズランド', 'QLD'], ['Australia/Sydney', '東部（シドニー・メルボルン）', 'シドニー|メルボルン|キャンベラ', 'NSW VIC ACT'], ['Australia/Hobart', 'タスマニア', 'タスマニア|ホバート', 'TAS']],
  MX:[['America/Mexico_City', '中部（メキシコシティなど）', 'メキシコシティ|グアナファト|オアハカ', ''], ['America/Cancun', 'カンクン', 'カンクン', 'ROO'], ['America/Tijuana', 'ティフアナ', 'ティフアナ', 'BCN']],
  BR:[['America/Sao_Paulo', 'ブラジリア時間（リオ・サンパウロなど）', 'リオ|サンパウロ|イグアス', ''], ['America/Manaus', 'アマゾン時間（マナウス）', 'マナウス|アマゾン', 'AM']],
  ID:[['Asia/Jakarta', '西部（ジャカルタ・ジョグジャカルタ）', 'ジャカルタ|ジョグジャカルタ', ''], ['Asia/Makassar', '中部（バリ・ロンボク）', 'バリ|ウブド|ロンボク', 'BA NB'], ['Asia/Jayapura', '東部（パプア）', 'パプア', 'PA']],
  ES:[['Europe/Madrid', '本土', '', ''], ['Atlantic/Canary', 'カナリア諸島', 'カナリア|テネリフェ', 'CN']]
};
var CUR_NAME = {USD:'米ドル', EUR:'ユーロ', GBP:'英ポンド', KRW:'ウォン', TWD:'台湾ドル', CNY:'人民元', HKD:'香港ドル', MOP:'パタカ', THB:'バーツ', VND:'ドン', SGD:'シンガポールドル', MYR:'リンギット', IDR:'ルピア', PHP:'フィリピンペソ',
  KHR:'リエル', LAK:'キープ', INR:'インドルピー', NPR:'ネパールルピー', LKR:'スリランカルピー', MNT:'トゥグルグ', MVR:'ルフィヤ', AED:'ディルハム', TRY:'トルコリラ', EGP:'エジプトポンド', CAD:'カナダドル', MXN:'メキシコペソ',
  PEN:'ソル', BRL:'レアル', AUD:'豪ドル', NZD:'NZ ドル', FJD:'フィジードル', CHF:'スイスフラン', CZK:'チェココルナ'};

var ccMemo = {};
function ccFromText(dest){
  dest = String(dest || '').trim(); if (!dest) return '';
  if (ccMemo[dest] != null) return ccMemo[dest];
  return (ccMemo[dest] = ccScan(dest));
}
/* 表にない国は、外務省の国コード一覧から作った MOFA_ALL（src/44-abroad-data.js）で補う */
var ALL_BY_ISO = {}, ALL_BY_M = {};
(typeof MOFA_ALL !== 'undefined' ? MOFA_ALL : []).forEach(function(r){ var o = {m:r[0], cd:r[1], iso:r[2], n:r[3], a:r[4], cur:r[5], tz:r[6], plug:r[7], v:r[8]}; ALL_BY_M[o.m] = o; if (!ALL_BY_ISO[o.iso]) ALL_BY_ISO[o.iso] = o; });
var reMemo = {};
function aliasRe(a){ return reMemo[a] || (reMemo[a] = new RegExp('(?<![ァ-ヶー])(?:' + a + ')(?![ァ-ヶー])')); }
function ccScan(dest){
  if (prefOf(dest) || /^日本|日本国内/.test(dest)) return 'JP';
  var best = '', at = 1e9;
  // カタカナの言葉の途中では見分けない（スパリゾートハワイアンズ の「パリ」「ハワイ」、ポルトガル の「ポルト」など）。同じ位置なら、表に書いた国を先にする
  Object.keys(COUNTRY).forEach(function(k){ var m = aliasRe(COUNTRY[k].a).exec(dest); if (m && m.index < at) { at = m.index; best = k; } });
  Object.keys(ALL_BY_ISO).forEach(function(k){ if (COUNTRY[k] || k === 'JP') return; var m = aliasRe(ALL_BY_ISO[k].a).exec(dest); if (m && m.index < at) { at = m.index; best = k; } });
  return best;
}
/* 表にない国：名前・通貨・時間帯・コンセントだけ（手続きと緊急の電話は外務省のページへ） */
function genericCountry(cc){
  var r = ALL_BY_ISO[cc]; if (!r) return {n:cc, generic:true, em:[], ent:[]};
  return {n:r.n, m:r.m, cur:r.cur, tz:r.tz, plug:r.plug, v:r.v, em:[], ent:[], generic:true};
}
function geoOfDest(t){
  var dest = String(t.destination || '').trim(); if (!dest) return null;
  var g = cand.geo[dest]; if (g && g.status === 'ok') return g;
  return geoCache()[dest] || null;
}
/* 行き先の国：{cc, c, auto}。日本か、まだ分からないときは null（国内の旅として扱う） */
function countryOf(t){
  var cc = t.cc || '', auto = !cc;
  if (!cc) cc = ccFromText(t.destination);
  if (!cc) { var g = geoOfDest(t); if (g && g.cc) cc = g.cc; else if (g && /日本$/.test(g.label || '')) cc = 'JP'; }
  if (!cc || cc === 'JP') return null;
  var c = COUNTRY[cc] || genericCountry(cc);
  return {cc:cc, c:c, auto:auto};
}
function isAbroad(t){ return !!countryOf(t); }
/* 行き先の文字だけでは国が分からないときは、地図データで調べて描き直す */
function ensureCountry(t){
  if (t.cc || ccFromText(t.destination) || !t.destination || geoOfDest(t)) return;
  geoFor(String(t.destination).trim(), function(){ if (trip() === t) render(); }, function(){});
}

/* 時間帯 */
function zoneOf(t, co){
  co = co || countryOf(t); if (!co) return 'Asia/Tokyo';
  var Z = ZONES[co.cc], dest = String(t.destination || '');
  if (!Z) return co.c.tz || '';
  if (t.tz && Z.some(function(z){ return z[0] === t.tz; })) return t.tz;
  var byText = Z.filter(function(z){ return z[2] && new RegExp(z[2]).test(dest); })[0]; if (byText) return byText[0];
  var g = geoOfDest(t), rg = g && g.rg ? String(g.rg).split('-')[1] : '';
  var byRg = rg && Z.filter(function(z){ return (' ' + z[3] + ' ').indexOf(' ' + rg + ' ') >= 0; })[0]; if (byRg) return byRg[0];
  return co.c.tz || Z[0][0];
}
function tzOffsetMin(tz, date){
  try {
    var p = new Intl.DateTimeFormat('en-US', {timeZone:tz, timeZoneName:'longOffset'}).formatToParts(date).filter(function(x){ return x.type === 'timeZoneName'; })[0].value;
    var m = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(p); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + (+m[3] || 0)) : 0;
  } catch(e){ return 0; }
}
function hmLabel(min){ var h = Math.floor(min / 60), m = min % 60; return (h ? h + NB + '時間' : '') + (h && m ? NB : '') + (m ? m + NB + '分' : ''); }
function timeDiff(t, co){
  var tz = zoneOf(t, co);
  if (!tz) return {tz:'', diff:0, dst:false, unknown:true, text:'地域で違う', note:''};
  var d = pd(t.start) || today(), at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  var off = tzOffsetMin(tz, at), diff = off - 540, y = at.getFullYear();
  var std = Math.min(tzOffsetMin(tz, new Date(y, 0, 15)), tzOffsetMin(tz, new Date(y, 6, 15)));
  var dst = off > std;
  return {tz:tz, diff:diff, dst:dst, text:diff === 0 ? '日本と同じ時刻' : '日本より ' + hmLabel(Math.abs(diff)) + (diff < 0 ? '遅い' : '早い'), note:dst ? '旅の日はサマータイム（夏時間）です' : ''};
}
/* 現地の 12:00 は、日本の何時か（日をまたぐときは「次の日」「前の日」） */
function jpAtNoon(diff){ var m = 720 - diff, day = m >= 1440 ? '次の日の ' : m < 0 ? '前の日の ' : ''; m = ((m % 1440) + 1440) % 1440; return day + Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); }
function localClock(tz, d){ try { return new Intl.DateTimeFormat('ja-JP', {timeZone:tz, hour:'numeric', minute:'2-digit', hour12:false}).format(d || new Date()); } catch(e){ return ''; } }

/* 通貨と換算。t.fx = {cur, rate（1 単位が何円か）, date, src} */
var FX_LS = 'tabi-shiori-fx', fxBusy = {}, fxFail = {};
function fxSaved(){ try { return JSON.parse(localStorage.getItem(FX_LS) || '{}'); } catch(e){ return {}; } }
function loadFx(t, cur, force){
  if (!cur || fxBusy[cur] || (fxFail[cur] && !force)) return;   // 読めなかった通貨は、ボタンを押すまで読み直さない（描き直しのたびに読みに行かない）
  var s = fxSaved()[cur];
  if (!force && s && Date.now() - s.at < 6 * 3600e3) { applyFx(t, cur, s, false); return; }
  fxBusy[cur] = true;
  fetch('https://api.frankfurter.dev/v2/rate/' + cur.toLowerCase() + '/jpy').then(function(r){ if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
    .then(function(j){
      fxBusy[cur] = false; fxFail[cur] = false;
      if (!(j && j.rate > 0)) throw new Error('rate');
      var rec = {rate:+j.rate, date:j.date || iso(today()), at:Date.now()};
      try { var all = fxSaved(); all[cur] = rec; localStorage.setItem(FX_LS, JSON.stringify(all)); } catch(e){}
      applyFx(t, cur, rec, force);
    })
    .catch(function(){ fxBusy[cur] = false; fxFail[cur] = true; if (trip() === t && !force) { var el = document.querySelector('#abroad-sec .ab-fx'); if (el) render(); }
      if (force) toast('為替のレートを読み込めませんでした。' + (inFrame ? '公開ページで開くと読み込めます。' : '少し待ってから、もう一度押します。') + '手で入れることもできます。', {kind:'warning'}); });
}
/* 自動で入れるのは、まだレートがないときだけ（旅の途中で予算の円が勝手に変わらないように）。「最新にする」を押したときは入れ替える */
function applyFx(t, cur, rec, replace){
  if (store.readOnly) return;
  if (!replace && t.fx && t.fx.cur === cur && t.fx.rate > 0) return;
  t.fx = {cur:cur, rate:rec.rate, date:rec.date, src:'frankfurter'}; commit();
  if (trip() === t) render();
  if (replace) toast('1' + NB + cur + ' = ' + fmtRate(rec.rate) + NB + '円（' + rec.date + '）にしました。', {kind:'success'});
}
function fmtRate(r){ return r >= 100 ? r.toFixed(1) : r >= 1 ? r.toFixed(2) : r.toFixed(4); }
function fxRate(t, cur){ if (!cur || cur === 'JPY') return 1; return t.fx && t.fx.cur === cur && t.fx.rate > 0 ? +t.fx.rate : 0; }
function curOf(t){ var co = countryOf(t); return co && co.c.cur ? co.c.cur : ''; }
function fmtMoney(n, cur){
  if (!cur || cur === 'JPY') return yen(n);
  var dg = /^(KRW|VND|IDR|KHR|LAK|MNT|JPY)$/.test(cur) ? 0 : 2;
  return Number(n).toLocaleString('ja-JP', {maximumFractionDigits:dg}) + NB + cur;
}
function curOptions(t, sel){
  var cur = (t.fx && t.fx.cur) || curOf(t); if (!cur && !sel) return '';
  var L = [['', '円']]; if (cur) L.push([cur, cur + '（' + (CUR_NAME[cur] || cur) + '）']); if (sel && sel !== cur) L.push([sel, sel]);
  return L.map(function(o){ return '<option value="' + o[0] + '"' + ((sel || '') === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('');
}

/* 外務省 海外安全情報オープンデータ（国別・軽量版の XML） */
/* 国別の XML は 1 MB ほどあるので、読み取った結果だけを端末に 1 時間覚えておく */
var mofa = {}, MOFA_LS = 'tabi-shiori-mofa';
function mofaSaved(){ try { return JSON.parse(localStorage.getItem(MOFA_LS) || '{}'); } catch(e){ return {}; } }
function loadMofa(code, force){
  if (!code) return;
  if (!force && !mofa[code]) { var sv = mofaSaved()[code]; if (sv && Date.now() - sv.at < 3600e3) mofa[code] = sv; }
  // 読めなかったときも 5 分は読み直さない（描き直しのたびに読みに行かない）
  if (!force && mofa[code] && (mofa[code].status === 'busy' || (mofa[code].status === 'ok' && Date.now() - mofa[code].at < 3600e3) || (mofa[code].status === 'error' && Date.now() - mofa[code].at < 300e3))) return;
  mofa[code] = {status:'busy'};
  fetch('https://www.ezairyu.mofa.go.jp/opendata/country/' + code + 'L.xml').then(function(r){ if (!r.ok) throw new Error('http ' + r.status); return r.text(); })
    .then(function(x){
      var d = new DOMParser().parseFromString(x, 'application/xml'), g = function(sel, el){ var e = (el || d).querySelector(sel); return e ? e.textContent.trim() : ''; };
      var lv = 0, inf = 0; [4, 3, 2, 1].forEach(function(n){ if (!lv && g('riskLevel' + n) === '1') lv = n; if (!inf && g('infectionLevel' + n) === '1') inf = n; });
      var cd = (d.querySelector('country') || {getAttribute:function(){ return ''; }}).getAttribute('countryCd') || '';
      var spots = Array.prototype.slice.call(d.querySelectorAll('wideareaSpot')).map(function(s){ return {title:g('title', s), url:g('url', s), date:g('leaveDate', s).slice(0, 10).replace(/\//g, '-')}; })
        .filter(function(s){ return s.title && /^https:\/\/www\.anzen\.mofa\.go\.jp\//.test(s.url); }).slice(0, 3);
      mofa[code] = {status:'ok', at:Date.now(), level:lv, inf:inf, title:g('riskTitle'), url:/^https:\/\/www\.anzen\.mofa\.go\.jp\//.test(g('riskUrl')) ? g('riskUrl') : '', spots:spots,
        page:cd ? 'https://www.anzen.mofa.go.jp/info/pcinfectionspothazardinfo_' + String(cd).padStart(3, '0') + '.html' : 'https://www.anzen.mofa.go.jp/', mod:(d.documentElement.getAttribute('lastModified') || '').slice(0, 16)};
      try { var all = mofaSaved(); all[code] = mofa[code]; localStorage.setItem(MOFA_LS, JSON.stringify(all)); } catch(e){}
      refreshAbroad();
    })
    .catch(function(){ mofa[code] = {status:'error', at:Date.now()}; refreshAbroad(); });
}
function mofaPage(t, co, kind, menu){
  var r = ALL_BY_M[mofaCode(t, co)]; if (!r) return 'https://www.anzen.mofa.go.jp/';
  return 'https://www.anzen.mofa.go.jp/info/' + (kind === 'safety' ? 'pcsafetymeasure_' : 'pcinfectionspothazardinfo_') + String(r.cd).padStart(3, '0') + '.html' + (menu ? '#menu_' + menu : '');
}
function mofaCode(t, co){ if (!co || !co.c.m) return ''; if (co.cc === 'US' && zoneOf(t, co) === 'Pacific/Honolulu') return '1808'; return co.c.m; }
function refreshAbroad(){ document.querySelectorAll('[data-mofa-slot]').forEach(function(el){ var t = trip(); if (t) el.innerHTML = mofaBox(t, true); }); }
function mofaBox(t, inner){
  var co = countryOf(t), code = mofaCode(t, co); if (!code) return '';
  loadMofa(code);
  var M = mofa[code] || {status:'busy'}, h = '';
  if (M.status === 'busy') h = '<p class="ab-mofa__state">' + icon('sync') + '外務省の海外安全情報を読み込んでいます。</p>';
  else if (M.status === 'error') h = '<p class="ab-mofa__state">' + icon('status-warning') + '外務省の海外安全情報を読み込めませんでした。下のリンクから海外安全ホームページで確かめます。<button type="button" class="km1-btn km1-btn--sm" data-abroad-act="mofa-retry">' + icon('sync') + 'もう一度読み込む</button></p>';
  else {
    h = '<p class="ab-mofa__level' + (M.level >= 2 ? ' ab-mofa__level--high' : '') + '">' + icon(M.level ? 'status-warning' : 'status-info') +
      (M.level ? '<span>国内のどこかに、危険レベル ' + M.level + '「' + MOFA_LEVEL[M.level] + '」の地域があります。行く場所が当てはまるか、地図で確かめます。</span>' : '<span>危険情報（危険レベル）は出ていません。</span>') + '</p>' +
      (M.inf ? '<p class="ab-mofa__level">' + icon('status-warning') + '<span>感染症危険情報のレベル ' + M.inf + ' の地域があります。</span></p>' : '') +
      (M.title && M.url ? '<p class="ab-mofa__risk"><a class="km1-link" href="' + esc(M.url) + '" target="_blank" rel="noopener">' + esc(M.title) + '</a></p>' : '') +
      (M.spots.length ? '<ul class="ab-mofa__spots">' + M.spots.map(function(s){ return '<li><span class="num">' + esc(s.date) + '</span><a class="km1-link" href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + '</a></li>'; }).join('') + '</ul>' : '');
  }
  h += '<p class="ab-mofa__links"><a class="km1-btn km1-btn--sm" href="' + esc(mofaPage(t, co, 'hazard')) + '" target="_blank" rel="noopener">' + icon('open-external') + '海外安全ホームページ（' + esc(co.c.n) + '）</a>' +
    '<a class="km1-btn km1-btn--sm" href="https://www.ezairyu.mofa.go.jp/tabireg/" target="_blank" rel="noopener">' + icon('open-external') + 'たびレジに登録する</a></p>' +
    '<p class="sec-note">出典：外務省 海外安全情報オープンデータ（https://www.ezairyu.mofa.go.jp/html/opendata/）を加工して作成。' + (M.mod ? 'データの更新 ' + esc(M.mod) + '。' : '') + '危険レベルは国の中の一部の地域だけのこともあります。</p>';
  return inner ? h : '<div class="ab-mofa" data-mofa-slot>' + h + '</div>';
}

/* 変換プラグが要るか：日本の A 型が差さらない、または電圧が日本と大きく違う */
function plugNeed(c){
  if (!c.plug) return null;
  var hasA = /(^|・)A(・|（|$)/.test(c.plug), v = parseInt(c.v, 10) || 0;
  return {adapter:!hasA, volt:v > 140, text:(hasA ? '日本と同じ A 型が使えます' : '変換プラグ（' + c.plug.replace(/（.*$/, '') + ' 型）が要ります') + '。電圧は ' + c.v + NB + 'V' + (v > 140 ? '。日本の 100 V だけの機器（ドライヤーなど）は変圧器が要ります。充電器は「100-240 V」と書いてあればそのまま使えます' : '')};
}
/* 入国の手続き（旅の日で、免除の期限を過ぎるかを見分ける） */
function entriesOf(t, co){
  co = co || countryOf(t); if (!co) return [];
  var s = pd(t.start);
  var bali = zoneOf(t, co) === 'Asia/Makassar' && /バリ|ウブド|クタ|ヌサドゥア|スミニャック|ジンバラン|デンパサール/.test(String(t.destination || '') + ' ' + ((geoOfDest(t) || {}).label || '')) || ((geoOfDest(t) || {}).rg === 'ID-BA');
  return (co.c.ent || []).filter(function(k){ return !ENT[k].bali || bali; }).map(function(k){
    var e = Object.assign({key:k}, ENT[k]);
    if (e.until && s && iso(s) > e.until) { e.t = '入国の条件が変わっていないか確かめる'; e.d = e.after; e.u = e.afterU; e.late = true; }
    return e;
  });
}
function passportWarn(t){
  if (!t.ppExp) return '';
  var exp = pd(t.ppExp), s = pd(t.start); if (!exp || !s) return '';
  var back = addDays(s, t.days - 1), m = (exp.getFullYear() - back.getFullYear()) * 12 + exp.getMonth() - back.getMonth() - (exp.getDate() < back.getDate() ? 1 : 0);
  if (exp < back) return '帰る日より前に有効期限が切れます。作り直しが要ります。';
  if (m < 6) return '帰る日のあと、残りが ' + Math.max(0, m) + NB + 'か月ほどです。国によっては「入国のときに 6 か月以上」などの決まりがあり、入れないことがあります。';
  return '';
}

/* 基本情報の「行き先の国」 */
function abroadSection(t){
  ensureCountry(t);
  var co = countryOf(t), auto = ccFromText(t.destination) || (geoOfDest(t) || {}).cc || '';
  var autoName = auto === 'JP' ? '日本' : auto ? (COUNTRY[auto] || genericCountry(auto)).n : '';
  var sel = '<select class="km1-select" id="ab-cc" data-abroad="cc"><option value=""' + (!t.cc ? ' selected' : '') + '>行き先から決める' + (autoName ? '（いまは「' + esc(autoName) + '」）' : '') + '</option>' +
    '<option value="JP"' + (t.cc === 'JP' ? ' selected' : '') + '>日本（国内の旅）</option>' +
    '<optgroup label="よく行く国・地域">' + Object.keys(COUNTRY).map(function(k){ return '<option value="' + k + '"' + (t.cc === k ? ' selected' : '') + '>' + esc(COUNTRY[k].n) + '</option>'; }).join('') + '</optgroup>' +
    '<optgroup label="そのほかの国・地域（50 音順）">' + Object.keys(ALL_BY_ISO).filter(function(k){ return !COUNTRY[k] && k !== 'JP'; }).sort(function(a, b){ return ALL_BY_ISO[a].n.localeCompare(ALL_BY_ISO[b].n, 'ja'); })
      .map(function(k){ return '<option value="' + k + '"' + (t.cc === k ? ' selected' : '') + '>' + esc(ALL_BY_ISO[k].n) + '</option>'; }).join('') + '</optgroup></select>';
  var h = '<section class="sec" id="abroad-sec">' + secHead('行き先の国', {sub:co ? '海外の旅' : '国内の旅'}) +
    '<div class="form-body info-form">' + field('ab-cc', '国', sel, '海外の旅にすると、時差・通貨・コンセント・入国の手続き・外務省の安全情報を出し、出発前にやることに加えます');
  if (!co) return h + '</div></section>';
  var c = co.c, td = timeDiff(t, co), Z = ZONES[co.cc];
  if (Z) h += field('ab-tz', '時間帯', '<select class="km1-select" id="ab-tz" data-abroad="tz">' + Z.map(function(z){ return '<option value="' + z[0] + '"' + (td.tz === z[0] ? ' selected' : '') + '>' + esc(z[1]) + '</option>'; }).join('') + '</select>');
  h += '</div><dl class="ab-facts">';
  h += '<div class="ab-facts__row"><dt>' + icon('clock') + '時差</dt><dd>' + (td.unknown ? '<b>この国は地域で時間帯が違います</b><span class="ab-facts__sub">行く町の時差は、航空会社の時刻表などで確かめます</span>' :
    '<b>' + esc(td.text) + '</b>' + (td.note ? '<span class="ab-facts__sub">' + esc(td.note) + '</span>' : '') +
    '<span class="ab-facts__sub">現地がお昼の 12:00 のとき、日本は ' + esc(jpAtNoon(td.diff)) + '</span>') + '</dd></div>';
  if (c.cur) {
    var fx = t.fx && t.fx.cur === c.cur ? t.fx : null;
    if (!fx) loadFx(t, c.cur, false);
    h += '<div class="ab-facts__row"><dt>' + icon('wallet') + '通貨</dt><dd><b>' + esc(CUR_NAME[c.cur] || c.cur) + '（' + c.cur + '）</b>' +
      '<span class="ab-facts__sub">' + (fx ? '1' + NB + c.cur + ' = ' + fmtRate(fx.rate) + NB + '円（' + esc(fx.date || '') + (fx.src === 'manual' ? '、手で入れた値' : '、Frankfurter の参考値') + '）。予算の円の計算に使います' : fxFail[c.cur] ? 'この通貨のレートは読み込めませんでした。下に手で入れます' : 'レートを読み込んでいます') + '</span>' +
      '<span class="ab-fx">' + field('ab-rate', '1' + NB + c.cur + ' は何円か', '<input class="km1-input num" id="ab-rate" data-abroad="rate" inputmode="decimal" value="' + (fx ? fmtRate(fx.rate) : '') + '" aria-describedby="ab-rate-hint">', 'カードや両替のレートは、手数料の分だけこれより不利になります') +
      '<button type="button" class="km1-btn km1-btn--sm" data-abroad-act="fx">' + icon('sync') + '最新のレートにする</button></span></dd></div>';
  }
  var pn = plugNeed(c);
  if (pn) h += '<div class="ab-facts__row"><dt>' + icon('devices') + 'コンセント</dt><dd><b>' + esc(c.plug) + ' 型・' + esc(c.v) + NB + 'V</b><span class="ab-facts__sub">' + esc(pn.text) + '</span></dd></div>';
  h += '<div class="ab-facts__row"><dt>' + icon('phone') + '緊急の電話</dt><dd>' + (c.em && c.em.length ? '<b>' + c.em.map(function(e){ return esc(e[1]) + ' <span class="num">' + esc(e[0]) + '</span>'; }).join('、') + '</b><span class="ab-facts__sub">番号は変わることがあります。外務省の「緊急時の連絡先」でも確かめます</span>' : '<span>この国の番号は、外務省の「緊急時の連絡先」で確かめます</span>') +
    '<a class="km1-link" href="' + esc(mofaPage(t, co, 'safety', 5)) + '" target="_blank" rel="noopener">緊急時の連絡先（外務省 安全対策基礎データ）</a></dd></div>';
  h += '<div class="ab-facts__row"><dt>' + icon('weather') + '天気予報</dt><dd><span>海外の予報は、このサイトでは出しません。各国の気象機関の公式の予報を、世界気象機関（WMO）のサイトで見られます（英語など）</span>' +
    '<a class="km1-link" href="https://worldweather.wmo.int/en/home.html" target="_blank" rel="noopener">World Weather Information Service（WMO）</a></dd></div>';
  h += '</dl>';
  var es = entriesOf(t, co);
  var stale = abroadStale();
  h += '<h3 class="ab-h3">入国の手続き<span class="ab-h3__sub">日本のパスポートで観光の短い旅のとき（' + ABROAD_CHECKED + ' に確認）</span></h3>' +
    (stale ? '<p class="ab-warn">' + icon('status-warning') + '確かめてから ' + stale + NB + '日たっています。変わっているかもしれないので、公式のサイトで必ず確かめます。</p>' : '') +
    (es.length ? '<ul class="ab-ent">' + es.map(function(e){ return '<li class="ab-ent__row' + (e.late ? ' ab-ent__row--warn' : '') + '"><b>' + esc(e.t) + '</b><span>' + esc(e.d) + '</span>' + entLink(e.u) + (e.more || []).map(function(m){ return entLink(m[1], m[0]); }).join('') + '</li>'; }).join('') + '</ul>'
      : '<p class="sec-note">' + (c.generic ? 'この国の手続きは、このサイトではまだ調べていません。' : 'ここに書いた手続きはありません。') + 'ビザや入国カードが要らないかを、下の外務省のページと、その国の大使館の案内で確かめます。</p>') +
    '<p class="ab-ent__mofa"><a class="km1-link" href="' + esc(mofaPage(t, co, 'safety', 2)) + '" target="_blank" rel="noopener">査証、出入国審査（外務省 安全対策基礎データ・' + esc(c.n) + '）</a></p>' +
    '<p class="sec-note">入国の条件は前触れなく変わります。最後は必ず、その国の政府・大使館と外務省の案内で確かめます。</p>';
  var pw = passportWarn(t);
  h += '<div class="form-body info-form">' + field('ab-pp', 'パスポートの有効期限（いちばん早く切れる人のもの）', '<input type="date" class="km1-input" id="ab-pp" data-abroad="ppExp" value="' + esc(t.ppExp || '') + '" aria-describedby="ab-pp-hint">', 'この端末の中だけに残します。共有リンクには入れません') + '</div>' +
    (pw ? '<p class="ab-warn">' + icon('status-warning') + esc(pw) + '</p>' : '');
  h += '<h3 class="ab-h3">外務省の海外安全情報</h3>' + mofaBox(t);
  return h + '</section>';
}

/* 入国の手続きを確かめてから 180 日を過ぎたら、その日数（過ぎていなければ 0）。毎週の見直し（.github/workflows/abroad-watch.yml）とは別に、画面でも知らせる */
function abroadStale(now){ var d = Math.floor(((now || today()) - pd(ABROAD_CHECKED)) / 864e5); return d > 180 ? d : 0; }
function entLink(u, label){ return '<a class="km1-link" href="' + esc(u) + '" target="_blank" rel="noopener">' + (label ? esc(label) + '：' : '') + esc(u.replace(/^https:\/\//, '').replace(/\/$/, '')) + '</a>'; }

/* しおり（印刷）の「海外の旅のメモ」 */
function abroadBooklet(t){
  var co = countryOf(t); if (!co) return '';
  var c = co.c, td = timeDiff(t, co), pn = plugNeed(c), fx = t.fx && t.fx.cur === c.cur ? t.fx : null, row = function(k, v){ return '<div class="bk-meet__row bk-ab__row"><span class="bk-meet__label">' + k + '</span><span class="bk-ab__v">' + v + '</span></div>'; };
  return '<div class="bk-meet bk-ab">' + row('時差', esc(td.text) + (td.note ? '（' + esc(td.note) + '）' : '')) +
    (c.cur ? row('通貨', esc(CUR_NAME[c.cur] || c.cur) + '（' + c.cur + '）' + (fx ? '　1' + NB + c.cur + ' = ' + fmtRate(fx.rate) + NB + '円（' + esc(fx.date || '') + '）' : '')) : '') +
    (pn ? row('コンセント', esc(c.plug) + ' 型・' + esc(c.v) + NB + 'V。' + esc(pn.text)) : '') +
    (c.em && c.em.length ? row('緊急の電話', c.em.map(function(e){ return esc(e[1]) + ' <b class="num">' + esc(e[0]) + '</b>'; }).join('　')) : '') +
    row('困ったとき', '日本大使館・総領事館の連絡先は、外務省の海外安全ホームページ（' + esc(co.c.n) + '）に載っています') + '</div>';
}

/* 出発前にやること（海外の旅の分） */
function abroadPrep(t, at){
  var co = countryOf(t); if (!co) return [];
  var L = [];
  L.push({key:'ab-pp', title:'パスポートの有効期限を確かめる', due:at(60), why:passportWarn(t) || '国によって、入国のときに残りの有効期間の決まりがあります（6 か月以上など）。作り直しには日数がかかります', act:'goto-tab', tab:'info'});
  entriesOf(t, co).forEach(function(e){ L.push({key:'ab-ent-' + e.key, title:e.t, due:at(e.due || 14), why:e.d, url:e.u}); });
  L.push({key:'ab-ins', title:'海外旅行保険を確かめる', due:at(7), why:'海外の病院は高くつくことがあります。クレジットカードに付いている保険は、使える条件を確かめます'});
  L.push({key:'ab-tabireg', title:'たびレジに登録する', due:at(3), why:'外務省から、行き先の安全情報や、緊急のときの連絡がメールで届きます', url:'https://www.ezairyu.mofa.go.jp/tabireg/'});
  var pn = plugNeed(co.c); if (pn && (pn.adapter || pn.volt)) L.push({key:'ab-plug', title:pn.adapter ? '変換プラグ（' + co.c.plug.replace(/（.*$/, '') + ' 型）を用意する' : '電圧に合う機器か確かめる', due:at(3), why:pn.text});
  L.push({key:'ab-money', title:'現地での払い方を決める', due:at(3), why:'クレジットカードが使えるか、現金はいくら両替するか。海外で使えるカードか、カード会社にも確かめます'});
  return L;
}

/* 今日のモード：現地の時刻と、緊急の電話 */
function abroadTodayBox(t){
  var co = countryOf(t); if (!co) return '';
  var td = timeDiff(t, co), now = new Date();
  return '<section class="sec">' + secHead('現地の時刻', {sub:co.c.n}) + '<p class="ab-clock"><span class="num ab-clock__n">' + esc(localClock(td.tz, now)) + '</span><span>日本は ' + esc(localClock('Asia/Tokyo', now)) + '（' + esc(td.text) + '）</span></p>' +
    '<p class="sec-note">予定の時刻は現地の時刻として書きます。スマートフォンの時計が現地の時刻になっているか確かめます。</p></section>' +
    '<section class="sec">' + secHead('外務省の海外安全情報') + mofaBox(t) + '</section>';
}
/* もしものとき（海外） */
function abroadSos(t, tel){
  var co = countryOf(t); if (!co) return '';
  var c = co.c, M = mofa[mofaCode(t, co)] || {};
  return '<section class="sec" aria-labelledby="sos-call">' + secHead('すぐに電話（' + esc(c.n) + '）', {id:'sos-call'}) + '<div class="sos-tels">' +
      (c.em || []).map(function(e){ return tel(e[0], e[1], ''); }).join('') + '</div>' +
      (c.em && c.em.length ? '' : '<p class="sec-note">この国の番号は、外務省の「緊急時の連絡先」に載っています。</p>') +
      '<p><a class="km1-btn" href="' + esc(mofaPage(t, co, 'safety', 5)) + '" target="_blank" rel="noopener">' + icon('open-external') + '緊急時の連絡先（外務省）</a></p>' +
      '<p class="sec-note">番号は ' + ABROAD_CHECKED + ' に確かめたものです。日本の 110・119 は海外ではつながりません。</p></section>' +
    '<section class="sec">' + secHead('日本大使館・総領事館') + '<p class="sec-note">パスポートをなくしたとき、事件や事故に巻き込まれたときに相談できます。連絡先は外務省の海外安全ホームページに載っています。</p>' +
      '<a class="km1-btn" href="' + esc(mofaPage(t, co, 'safety', 6)) + '" target="_blank" rel="noopener">' + icon('open-external') + '大使館・総領事館の連絡先（外務省）</a></section>';
}

/* 操作 */
document.addEventListener('change', function(e){
  var el = e.target; if (!el.dataset || !el.dataset.abroad) return;
  var t = trip(); if (!t || store.readOnly) return;
  var k = el.dataset.abroad, v = el.value;
  if (k === 'cc') { t.cc = v; if (v && v !== 'JP' && COUNTRY[v] && (!t.fx || t.fx.cur !== COUNTRY[v].cur)) t.fx = null; delete t.tz; commit(); focusAfter = '#ab-cc'; render(); return; }
  if (k === 'tz') { t.tz = v; commit(); focusAfter = '#ab-tz'; render(); return; }
  if (k === 'ppExp') { t.ppExp = v; commit(); focusAfter = '#ab-pp'; render(); return; }
  if (k === 'rate') {
    var n = parseFloat(String(v).replace(/[,，]/g, '').replace(/[０-９．]/g, function(ch){ return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); }));
    if (!(n > 0)) { setFieldError(el, '1 単位が何円かを、数字で入れます（例：155.2）。'); return; }
    setFieldError(el, ''); t.fx = {cur:curOf(t), rate:n, date:iso(today()), src:'manual'}; commit(); focusAfter = '#ab-rate'; render();
  }
});
document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('[data-abroad-act]'); if (!b) return;
  var t = trip(); if (!t) return;
  if (b.dataset.abroadAct === 'fx') loadFx(t, curOf(t), true);
  if (b.dataset.abroadAct === 'mofa-retry') { var co = countryOf(t); loadMofa(mofaCode(t, co), true); refreshAbroad(); }
});

/* 自動テスト（tests/abroad.py）から中の計算を呼ぶための入口。画面の動きには使わない */
window.__tabi = {ccFromText:ccFromText, zoneOf:zoneOf, timeDiff:timeDiff, jpAtNoon:jpAtNoon, isAbroad:isAbroad, trip:function(){ return trip(); }, budget:budget, memberCount:memberCount,
  shareCopy:shareCopy, bookLinks:bookLinks, tripStayCtx:tripStayCtx, routeLinks:routeLinks, entriesOf:entriesOf, settle:settle, abroadStale:abroadStale, evPref:evPref, spotClassify:spotClassify, osmSpotPick:osmSpotPick, spotMerge:spotMerge, hoursJa:hoursJa};
