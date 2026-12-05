"""海外の旅のテスト。為替（Frankfurter）と外務省の海外安全情報オープンデータは見本の応答に差し替える。
使い方: python3 tests/abroad.py   （CHROME_PATH があればそのブラウザを使う）"""
import asyncio, pathlib, json, os, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
CHROME = os.environ.get('CHROME_PATH')
fails, errors, seen = [], [], []
CORS = {'Access-Control-Allow-Origin': '*'}

def check(name, ok, got=''):
    print(('ok   ' if ok else 'FAIL ') + name + ('' if ok else '  -> ' + str(got)[:400]))
    if not ok: fails.append(name)

MOFA = '''<?xml version="1.0" encoding="UTF-8"?><opendata dataType="L" lastModified="2026/12/04 19:36:16"><country areaCd="40" countryCd="200"><cd>%s</cd></country>
<riskLevel4>0</riskLevel4><riskLevel3>0</riskLevel3><riskLevel2>1</riskLevel2><riskLevel1>1</riskLevel1>
<infectionLevel4>0</infectionLevel4><infectionLevel3>0</infectionLevel3><infectionLevel2>0</infectionLevel2><infectionLevel1>0</infectionLevel1>
<riskTitle>見本の危険情報</riskTitle><riskUrl>https://www.anzen.mofa.go.jp/info/pchazardspecificinfo_2026T001.html</riskUrl>
<wideareaSpot><typeCd>C50</typeCd><leaveDate keyCd="2026C054">2026/12/01 00:00:00</leaveDate><title>年末年始の注意喚起</title><lead>…</lead><url>https://www.anzen.mofa.go.jp/info/pcwideareaspecificinfo_2026C054.html</url></wideareaSpot>
<wideareaSpot><typeCd>C50</typeCd><leaveDate keyCd="x">2026/11/01 00:00:00</leaveDate><title>外のリンク</title><lead>…</lead><url>https://example.com/x</url></wideareaSpot>
</opendata>'''

async def route(r):
    u = r.request.url
    if 'api.frankfurter.dev' in u:
        seen.append(u)
        rate = {'usd': 155.0, 'thb': 4.6}.get(u.split('/rate/')[1].split('/')[0], 1.0)
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps({"date": "2026-12-04", "base": "X", "quote": "JPY", "rate": rate}), headers=CORS)
    if 'ezairyu.mofa.go.jp/opendata/country/' in u:
        seen.append(u)
        code = u.split('/country/')[1][:4]
        return await r.fulfill(status=200, content_type='application/xml', body=MOFA % code, headers=CORS)
    if 'nominatim' in u:
        return await r.fulfill(status=200, content_type='application/json', body='[]', headers=CORS)
    if u.startswith('file:'):
        return await r.continue_()
    return await r.abort()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1280, 'height': 900})
        await ctx.route('**/*', route)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(300)

        # 行き先の文字から国を見分ける（日本の地名と取り違えない）
        cases = {'ハワイ・ホノルル': 'US', 'スパリゾートハワイアンズ': '', '福島県いわき市': 'JP', 'バリ島': 'ID', 'インドネシア・ジャカルタ': 'ID', 'インド・デリー': 'IN',
                 'タイ・バンコク': 'TH', 'タイ': 'TH', '中国地方': '', 'パリ': 'FR', 'ポルト': 'PT', 'ポルトガル': 'PT', 'グアム': 'GU', 'サイパン': 'MP', '韓国 ソウル': 'KR', '台北': 'TW', 'アイスランド・レイキャビク': 'IS', 'クロアチア ドゥブロヴニク': 'HR', 'ジョージア州アトランタ': 'US', 'ジョージア トビリシ': 'GE',
                 'パプアニューギニア': 'PG', 'ギニア': 'GN', '南スーダン': 'SS', 'ドミニカ共和国': 'DO'}
        got = await pg.evaluate('cs => Object.keys(cs).map(k => [k, __tabi.ccFromText(k)])', cases)
        bad = [g for g in got if g[1] != cases[g[0]]]
        check('行き先の文字から国を見分ける（ハワイアンズや中国地方は国内のまま）', not bad, bad)
        z = await pg.evaluate('''() => [__tabi.zoneOf({destination:'バリ島ウブド'}), __tabi.zoneOf({destination:'ラスベガス'}), __tabi.zoneOf({destination:'ケアンズ'}), __tabi.zoneOf({destination:'ハワイ'}), __tabi.zoneOf({destination:'ロンドン'})]''')
        check('行き先の言葉から時間帯を決める', z == ['Asia/Makassar', 'America/Los_Angeles', 'Australia/Brisbane', 'Pacific/Honolulu', 'Europe/London'], z)
        check('現地の 12:00 は日本の何時か（日をまたぐ）', await pg.evaluate('[__tabi.jpAtNoon(-1140), __tabi.jpAtNoon(-120), __tabi.jpAtNoon(0), __tabi.jpAtNoon(60)]') == ['次の日の 7:00', '14:00', '12:00', '11:00'],
              await pg.evaluate('[__tabi.jpAtNoon(-1140), __tabi.jpAtNoon(-120), __tabi.jpAtNoon(0), __tabi.jpAtNoon(60)]'))
        dst = await pg.evaluate('''() => [__tabi.timeDiff({destination:'ロンドン', start:'2027-07-10', days:3}).text, __tabi.timeDiff({destination:'ロンドン', start:'2027-07-10', days:3}).dst, __tabi.timeDiff({destination:'ロンドン', start:'2027-01-10', days:3}).text]''')
        check('時差とサマータイム（ロンドン：夏は 8 時間、冬は 9 時間遅い）', dst == ['日本より 8 時間遅い', True, '日本より 9 時間遅い'], dst)

        # 免除の期限：K-ETA は 2027 年末、中国は 2028 年末まで（2026 年 11・12 月の発表）
        late = await pg.evaluate('''() => [['韓国 ソウル','2027-06-01'],['韓国 ソウル','2028-01-05'],['中国 上海','2028-06-01'],['中国 上海','2029-01-05']].map(([d,s]) => __tabi.entriesOf({destination:d, start:s, days:3}).some(e => e.late))''')
        check('免除の期限で「条件が変わっていないか確かめる」に切り替わる', late == [False, True, False, True], late)
        ep = await pg.evaluate('''() => [__tabi.evPref({destination:'沖縄'}), __tabi.evPref({destination:'京都・奈良'}), __tabi.evPref({destination:'東京都'}), __tabi.evPref({destination:'金沢'}, {label:'金沢市, 石川県, 日本'}), __tabi.evPref({destination:'どこか'}), __tabi.evPref({destination:'金沢', evPref:'富山県', evPrefFor:'金沢'}), __tabi.evPref({destination:'札幌', evPref:'富山県', evPrefFor:'金沢'})]''')
        check('祭りを探す都道府県：県の付かない名前・住所・選んだもの', ep == ['沖縄県', '京都府', '東京都', '石川県', '', '富山県', '北海道'], ep)
        sc = await pg.evaluate('''() => [
          __tabi.spotClassify('平安神宮', '京都市にある神社', ['神社', 'Shinto shrine', 'festival'], true),
          __tabi.spotClassify('二条城', '', ['日本の城', 'Japanese castle', 'museum'], true),
          __tabi.spotClassify('旧開智学校', '明治時代の小学校校舎', ['学校', 'school building', 'museum'], true),
          __tabi.spotClassify('シネマライツ8', '', ['シネマコンプレックス', 'multiplex cinema'], false),
          __tabi.spotClassify('米国在台湾協会', '', ['在外公館', 'diplomatic mission'], false),
          __tabi.spotClassify('本能寺の変', '1582年の事件', ['事件'], false),
          __tabi.spotClassify('金沢駅', '', ['鉄道駅'], false),
          __tabi.spotClassify('東山ひがし', '石川県金沢市の地区名', ['重要伝統的建造物群保存地区'], true),
          __tabi.spotClassify('兼六園', '石川県金沢市にある庭園', [], true)]''')
        check('観光地の種類：神社・城・文化財の学校は残し、映画館・公館・出来事・駅は外す', sc == ['shrine', 'history', 'museum', '', '', '', '', 'sight', 'park'], sc)
        om = await pg.evaluate('''() => {
          const E = (id, lat, lon, tags) => ({type:'node', id, lat, lon, tags});
          const picked = __tabi.osmSpotPick([
            E(1, 35.0, 135.0, {name:'源智の井戸', tourism:'attraction'}),
            E(2, 35.0, 135.0, {name:'展望台', tourism:'viewpoint'}),
            E(3, 35.0, 135.0, {name:'江戸時代末の旧町名安原町', historic:'memorial'}),
            E(4, 35.0, 135.0, {name:'Photo Shot', tourism:'attraction'}),
            E(5, 35.0, 135.0, {name:'0系電動客車', historic:'railway_car', heritage:'2'}),
            E(6, 35.0, 135.0, {name:'松本城', historic:'castle', heritage:'1', wikidata:'Q1', 'name:en':'Matsumoto Castle', 'name:fr':'x', opening_hours:'Mo-Su 08:30-17:00'}),
            E(7, 35.0, 135.0, {name:'御朱印所', tourism:'attraction'}),
            E(8, 35.0, 135.0, {name:'ホットプラザ浅間', amenity:'public_bath', 'bath:type':'onsen'})], true);
          const g = {lat:35, lng:135};
          const wiki = [{title:'松本城', name:'松本城', wiki:true, qid:'Q1', lat:35.001, lng:135.001, km:0.1, heritage:[], web:''},
                        {title:'四柱神社', name:'四柱神社', wiki:true, qid:'Q2', lat:35.002, lng:135.0, km:0.2, heritage:[], web:''}];
          const osm = [{n:'松本城', t:'history', lat:35.0012, lng:135.0012, id:'way/1', wd:'Q1', at:1, her:'1', langs:2, web:'https://x.example/', hours:'Mo-Su 08:30-17:00'},
                       {n:'四柱 神社', t:'shrine', lat:35.0021, lng:135.0, id:'node/2', wd:'', at:0, her:'', langs:0, web:'', hours:''},
                       {n:'源智の井戸', t:'sight', lat:35.003, lng:135.0, id:'node/3', wd:'', at:1, her:'', langs:0, web:'', hours:''},
                       {n:'源智の井戸', t:'sight', lat:35.0031, lng:135.0, id:'way/4', wd:'', at:1, her:'', langs:0, web:'', hours:''},
                       {n:'本殿', t:'history', lat:35.002, lng:135.0, id:'way/5', wd:'', at:0, her:'2', langs:0, web:'', hours:''},
                       {n:'遠すぎる滝', t:'nature', lat:35.5, lng:135.0, id:'node/6', wd:'', at:1, her:'', langs:0, web:'', hours:''}];
          const m = __tabi.spotMerge(wiki, osm, g, 3000);
          const c = m.filter(x => x.name === '松本城')[0], y = m.filter(x => x.name === '四柱神社')[0];
          return [picked.map(x => x.n + ':' + x.t).join(','), m.length, !!(c.osm && c.web && c.hours && c.osmUrl === 'https://www.openstreetmap.org/way/1'), !!(y.osm),
                  m.filter(x => !x.wiki).map(x => x.name + '|' + x.url).join(','), __tabi.hoursJa('Mo-Fr 09:00-17:00; Sa,Su 10:00-16:00; PH off')];
        }''')
        check('地図データの候補：名前だけ・由来の碑・外国語だけ・車両・御朱印所は外し、温泉は拾う', om[0] == '源智の井戸:sight,松本城:history,ホットプラザ浅間:spa', om[0])
        check('Wikipedia と地図データの照らし合わせ（Wikidata の番号・近くの同じ名前でまとめ、寺社の中の建物・二重・範囲外は足さない）', om[1:5] == [3, True, True, '源智の井戸|https://www.openstreetmap.org/node/3'], om[1:5])
        check('営業時間の目安を日本語に直す', om[5] == '月〜金 09:00〜17:00、土・日 10:00〜16:00、祝 休み', om[5])
        st = await pg.evaluate("[__tabi.abroadStale(new Date(2027, 2, 1)), __tabi.abroadStale(new Date(2027, 6, 1)) > 180]")
        check('確かめてから 180 日を過ぎると、古いかもしれないと出す', st == [0, True], st)
        bali = await pg.evaluate('''() => [__tabi.entriesOf({destination:'バリ島ウブド', start:'2027-03-01', days:4}).map(e => e.key), __tabi.entriesOf({destination:'インドネシア・ジャカルタ', start:'2027-03-01', days:4}).map(e => e.key)]''')
        check('インドネシア：到着ビザと All Indonesia、バリ島だけ観光税', bali == [['id_voa', 'id_all', 'id_bali'], ['id_voa', 'id_all']], bali)

        # 見本の旅を海外（ハワイ）にする
        await pg.click('#hero-sample'); await pg.wait_for_timeout(300)
        sid = await pg.evaluate("location.hash.split('-')[1]")
        await pg.goto(URL + '#trip-%s-info' % sid); await pg.wait_for_timeout(300)
        check('国内の旅では「国内の旅」と出て、入国の手続きは出ない', '国内の旅' in await pg.inner_text('#abroad-sec') and 'ESTA' not in await pg.inner_text('#abroad-sec'))
        await pg.fill('#info-dest', 'アメリカ合衆国 ハワイ州ホノルル'); await pg.press('#info-dest', 'Tab'); await pg.wait_for_timeout(300)
        await pg.goto(URL + '#trip-%s-info' % sid); await pg.wait_for_timeout(800)
        sec = await pg.inner_text('#abroad-sec')
        check('海外の旅：国・時差・通貨・コンセント・緊急の電話', all(w in sec for w in ['海外の旅', '日本より 19 時間遅い', '次の日の 7:00', '米ドル（USD）', '1 USD = 155.0 円', 'A・B 型・120 V', '日本と同じ A 型が使えます', '911']), sec[:600])
        check('入国の手続き：ESTA と公式のサイト', 'ESTA' in sec and 'esta.cbp.dhs.gov' in sec, sec[:800])
        check('外務省の海外安全情報：ハワイは国コード 1808、危険レベルと出典', any('/country/1808L.xml' in s for s in seen) and '危険レベル 2' in sec and '出典：外務省 海外安全情報オープンデータ' in sec and '加工して作成' in sec, [s for s in seen if 'mofa' in s])
        check('外務省のデータの中の、外のサイトへのリンクは出さない', '外のリンク' not in sec and '年末年始の注意喚起' in sec)
        tz = await pg.locator('#ab-tz').input_value()
        check('時間帯を選べる（ハワイ）', tz == 'Pacific/Honolulu', tz)

        # パスポートの期限が近い
        st = await pg.evaluate('__tabi.trip().start')
        await pg.evaluate('''(s) => { const d = new Date(s); d.setDate(d.getDate() + 40); const el = document.querySelector('#ab-pp'); el.value = d.toISOString().slice(0, 10); el.dispatchEvent(new Event('change', {bubbles:true})); }''', st)
        await pg.wait_for_timeout(300)
        check('パスポートの残りが 6 か月を切ると知らせる', '6 か月以上' in await pg.inner_text('#abroad-sec'), await pg.inner_text('#abroad-sec'))
        share = await pg.evaluate("JSON.stringify(__tabi.shareCopy(__tabi.trip(), {}))")
        check('パスポートの期限は共有リンクに入れない', 'ppExp' not in share and await pg.evaluate('!!__tabi.trip().ppExp'))

        # 出発前にやること
        await pg.goto(URL + '#trip-%s-packing' % sid); await pg.wait_for_timeout(300)
        prep = await pg.inner_text('#prep-sec')
        check('出発前にやること：ESTA・パスポート・保険・たびレジ', all(w in prep for w in ['ESTA', 'パスポートの有効期限', '海外旅行保険', 'たびレジに登録する', 'esta.cbp.dhs.gov']) and '変換プラグ' not in prep, prep[:900])

        # 現地の通貨で費用を入れる
        await pg.goto(URL + '#trip-%s-budget' % sid); await pg.wait_for_timeout(300)
        before = await pg.evaluate('__tabi.budget(__tabi.trip()).total')
        await pg.click('#add-exp'); await pg.wait_for_timeout(200)
        await pg.fill('#e-name', 'ダイヤモンドヘッドのツアー'); await pg.fill('#e-amount', '100.50'); await pg.select_option('#e-cur', 'USD')
        await pg.click('dialog[open] button[type=submit]'); await pg.wait_for_timeout(300)
        body = await pg.inner_text('#panel')
        after = await pg.evaluate('__tabi.budget(__tabi.trip()).total'); n = await pg.evaluate('__tabi.memberCount(__tabi.trip())')
        check('現地の通貨の費用：ドルのまま見せて、円に換算して合計に入れる', '100.5 USD/人（約 15,578\u00a0円）' in body and round(after - before) == round(100.5 * 155 * n), (body[body.find('ダイヤモンド'):][:120], after - before))

        # 予約サイト：国内向けのサイトは出さない
        links = await pg.evaluate("__tabi.bookLinks(__tabi.tripStayCtx(__tabi.trip())).map(x => x.id)")
        check('海外の宿探し：Booking.com・エクスペディア・アゴダ（楽天・じゃらんは出さない）', links == ['booking', 'expedia', 'agoda'], links)
        rl = await pg.evaluate("__tabi.routeLinks(__tabi.trip(), {day:1, mode:'train'}, {from:'ホノルル空港', to:'ワイキキ'}).map(x => x.label)")
        check('海外の経路：Yahoo!乗換案内は出さない', 'Yahoo!乗換案内' not in rl and 'Google マップ' in rl, rl)
        await pg.goto(URL + '#trip-%s-budget' % sid); await pg.wait_for_timeout(300)
        check('海外の旅は、国内の運賃の目安を出さない', '海外の旅は、交通費や宿代の目安を出していません' in await pg.inner_text('#est-sec'))

        # タイに切り替え
        await pg.goto(URL + '#trip-%s-info' % sid); await pg.wait_for_timeout(300)
        await pg.select_option('#ab-cc', 'TH'); await pg.wait_for_timeout(600)
        sec = await pg.inner_text('#abroad-sec')
        check('国を選び直す（タイ）：時差・TDAC・電圧', all(w in sec for w in ['日本より 2 時間遅い', 'TDAC', '230 V', '変圧器']) and any('/country/0066L.xml' in s for s in seen) and any('/rate/thb/jpy' in s for s in seen), sec[:700])
        await pg.goto(URL + '#trip-%s-packing' % sid); await pg.wait_for_timeout(300)
        check('出発前にやること：タイは電圧の確かめと TDAC', '電圧に合う機器か確かめる' in await pg.inner_text('#prep-sec') and 'TDAC' in await pg.inner_text('#prep-sec'))

        # 海外の旅は、日本の祭り・行事を集めない
        await pg.goto(URL + '#trip-%s-wish' % sid); await pg.wait_for_timeout(500)
        check('海外の旅：祭り・行事は「集めていない」と出す（都道府県のエラーにしない）', '海外の旅なので' in await pg.inner_text('#cand-events') and '都道府県が分かりません' not in await pg.inner_text('#cand-events'), await pg.inner_text('#cand-events'))

        # 今日のモードともしものとき
        await pg.goto(URL + '#today-' + sid); await pg.wait_for_timeout(500)
        td = await pg.inner_text('.today')
        check('今日のモード：現地の時刻と外務省の安全情報（気象庁の警報は出さない）', '現地の時刻' in td and '日本は' in td and '外務省の海外安全情報' in td and '気象警報' not in td, td[-600:])
        await pg.goto(URL + '#sos-' + sid); await pg.wait_for_timeout(300)
        sos = await pg.inner_text('.sos')
        check('もしものとき：現地の番号と大使館（日本の 110・119・#7119 とハザードマップは出さない）', all(w in sos for w in ['191', '1669', '日本大使館', '海外ではつながりません']) and '#7119' not in sos and 'ハザードマップ' not in sos, sos[:700])

        # しおり（印刷）
        await pg.goto(URL + '#shiori-' + sid); await pg.wait_for_timeout(1500)
        bk = await pg.inner_text('#booklet') if await pg.locator('#booklet').count() else await pg.inner_text('body')
        check('しおりに「海外の旅のメモ」', '海外の旅のメモ' in bk and '時差' in bk and '緊急の電話' in bk, bk[:300])

        # 表にない国（アイスランド）：外務省の一覧から、通貨・時間帯・コンセント・外務省のページ
        await pg.goto(URL + '#trip-%s-info' % sid); await pg.wait_for_timeout(300)
        await pg.select_option('#ab-cc', 'IS'); await pg.wait_for_timeout(600)
        sec = await pg.inner_text('#abroad-sec'); html = await pg.inner_html('#abroad-sec')
        check('表にない国（アイスランド）：時差・通貨・コンセント・外務省の安全対策基礎データ', all(w in sec for w in ['アイスランド', '日本より 9\u00a0時間遅い', 'ISK', 'C・F 型・230\u00a0V', 'まだ調べていません']) and 'pcsafetymeasure_282.html#menu_2' in html and 'pcsafetymeasure_282.html#menu_5' in html and any('/country/0354L.xml' in s for s in seen), sec[:700])
        await pg.goto(URL + '#sos-' + sid); await pg.wait_for_timeout(300)
        check('もしものとき（表にない国）：外務省の緊急時の連絡先と大使館', 'pcsafetymeasure_282.html#menu_5' in await pg.inner_html('.sos') and 'pcsafetymeasure_282.html#menu_6' in await pg.inner_html('.sos'))

        # ドルで立て替えて、円で精算する
        await pg.goto(URL + '#trip-%s-info' % sid); await pg.wait_for_timeout(300)
        await pg.select_option('#ab-cc', 'US'); await pg.wait_for_timeout(600)
        await pg.goto(URL + '#trip-%s-budget' % sid); await pg.wait_for_timeout(300)
        if await pg.locator('#add-pay').count():
            before = await pg.evaluate('Object.values(__tabi.settle(__tabi.trip()).paid).reduce((a, b) => a + b, 0)')
            await pg.click('#add-pay'); await pg.wait_for_timeout(200)
            await pg.fill('#g-ptitle', 'ルアウのショー'); await pg.fill('#g-pamount', '90'); await pg.select_option('#g-pcur', 'USD')
            await pg.click('dialog[open] button[type=submit]'); await pg.wait_for_timeout(300)
            body = await pg.inner_text('#panel')
            after = await pg.evaluate('Object.values(__tabi.settle(__tabi.trip()).paid).reduce((a, b) => a + b, 0)')
            check('ドルの立て替え：ドルのまま見せて、円で精算する', '90\u00a0USD（約 13,950\u00a0円）' in body and '旅のレート' in body and round(after - before) == 13950, (body[body.find('ルアウ'):][:80], after - before))
        else:
            check('立て替えのボタンがある', False, 'add-pay なし')

        # 国内に戻すと消える
        await pg.goto(URL + '#trip-%s-info' % sid); await pg.wait_for_timeout(300)
        await pg.select_option('#ab-cc', 'JP'); await pg.wait_for_timeout(300)
        check('日本に戻すと国内の旅', '国内の旅' in await pg.inner_text('#abroad-sec') and not await pg.evaluate('__tabi.isAbroad(__tabi.trip())'))
        rl = await pg.evaluate("__tabi.routeLinks(__tabi.trip(), {day:1, mode:'train'}, {from:'東京', to:'金沢'}).map(x => x.label)")
        check('国内の経路は Yahoo!乗換案内も出す', 'Yahoo!乗換案内' in rl, rl)

        # 外務省と為替が読めないとき：何度も読みに行かない（描き直しのたびに読む繰り返しにならない）
        ctx2 = await b.new_context(viewport={'width': 1280, 'height': 900}); hits = []
        async def route2(r):
            u = r.request.url
            if 'frankfurter' in u or 'ezairyu' in u: hits.append(u); return await r.fulfill(status=503, body='x', headers=CORS)
            return await (r.continue_() if u.startswith('file:') else r.abort())
        await ctx2.route('**/*', route2)
        p2 = await ctx2.new_page(); p2.on('pageerror', lambda e: errors.append(str(e)))
        await p2.goto(URL); await p2.wait_for_timeout(300); await p2.click('#hero-sample'); await p2.wait_for_timeout(300)
        sid2 = await p2.evaluate("location.hash.split('-')[1]")
        await p2.goto(URL + '#trip-%s-info' % sid2); await p2.wait_for_timeout(300)
        await p2.select_option('#ab-cc', 'TH'); await p2.wait_for_timeout(2500)
        sec2 = await p2.inner_text('#abroad-sec')
        check('読めないときは 1 回ずつで止め、手で入れる案内と読み直しのボタンを出す', len(hits) <= 2 and 'このの' not in sec2 and '読み込めませんでした' in sec2 and 'もう一度読み込む' in sec2, (len(hits), sec2[-300:]))
        await ctx2.close()

        check('画面のエラーなし', not errors, errors)
        await b.close()
    print('failed: %d' % len(fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
