"""動作の自動テスト。外のサービスはすべて見本の応答に差し替えるので、ネットにつながなくても動く。
使い方: python3 tests/e2e.py   （CHROME_PATH があればそのブラウザを使う）"""
import asyncio, pathlib, json, os, sys, urllib.parse
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
CHROME = os.environ.get('CHROME_PATH')
fails, errors = [], []

def check(name, ok, got=''):
    print(('ok   ' if ok else 'FAIL ') + name + ('' if ok else '  -> ' + str(got)))
    if not ok: fails.append(name)

CORS = {'Access-Control-Allow-Origin': '*'}
WIKI = {"query": {"pages": [
    {"title": "兼六園", "pageimage": "K.jpg", "thumbnail": {"source": "https://upload.wikimedia.org/k.jpg"}, "pageprops": {"wikibase_item": "Q1"}, "description": "石川県金沢市にある庭園", "coordinates": [{"lat": 36.5621, "lon": 136.6627}], "length": 90000},
    {"title": "金沢21世紀美術館", "pageprops": {"wikibase_item": "Q2"}, "description": "金沢市にある美術館", "coordinates": [{"lat": 36.5609, "lon": 136.6581}], "length": 40000},
    {"title": "金沢駅", "description": "石川県金沢市にある駅", "coordinates": [{"lat": 36.578, "lon": 136.648}], "length": 80000},
    {"title": "尾山神社", "description": "石川県金沢市にある神社", "coordinates": [{"lat": 36.565, "lon": 136.659}], "length": 20000}]}}
WD = {"entities": {"Q1": {"claims": {"P856": [{"rank": "normal", "mainsnak": {"datavalue": {"value": "http://www.pref.ishikawa.jp/kenrokuen/"}}}], "P1435": [{"mainsnak": {"datavalue": {"value": {"id": "Q900"}}}}]}}, "Q2": {"claims": {}}}}
WDL = {"entities": {"Q900": {"labels": {"ja": {"value": "特別名勝"}}}}}
IMG = {"query": {"pages": [{"title": "ファイル:K.jpg", "imageinfo": [{"descriptionurl": "https://commons.wikimedia.org/wiki/File:K.jpg", "extmetadata": {"Artist": {"value": "Taro"}, "LicenseShortName": {"value": "CC BY-SA 4.0"}}}]}]}}
def H(name, typ, lat, lon):
    return {"osm_type": "node", "osm_id": abs(hash(name)) % 10**8, "name": name, "type": typ, "lat": str(lat), "lon": str(lon), "display_name": name + ", 金沢市, 石川県", "extratags": {}}
HOTELS = {'hotel': [H('東横INN金沢駅東口', 'hotel', 36.570, 136.656), H('旅館 あさだ', 'hotel', 36.565, 136.658)], 'guest house': [H('ゲストハウス白', 'guest_house', 36.566, 136.660)], 'hostel': []}

async def route(r):
    u = r.request.url
    if 'nominatim' in u:
        if 'viewbox' in u:
            q = [k for k in HOTELS if 'q=' + k.replace(' ', '%20') in u]
            return await r.fulfill(status=200, content_type='application/json', body=json.dumps(HOTELS[q[0]] if q else []), headers=CORS)
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps([{"lat": "36.5613", "lon": "136.6562", "display_name": "金沢市, 石川県, 日本", "address": {"state": "石川県"}}]), headers=CORS)
    if 'wikidata' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps(WDL if 'props=labels' in u else WD), headers=CORS)
    if 'wikipedia' in u and 'prop=imageinfo' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps(IMG), headers=CORS)
    if 'wikipedia' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps(WIKI), headers=CORS)
    if 'upload.wikimedia' in u:
        return await r.fulfill(status=200, content_type='image/svg+xml', body='<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>')
    if u.startswith('file:'):
        return await r.continue_()
    return await r.abort()

async def order(pg, d):
    return await pg.eval_on_selector_all('#sec-day-%d .etl-main[data-act=edit-item]' % d, 'es=>es.map(e=>e.innerText.split("\\n")[1])')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1280, 'height': 900})
        await ctx.route('**/*', route)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(300)
        check('最初の画面が出る', await pg.locator('#hero-new').count() == 1)
        await pg.click('#hero-sample'); await pg.wait_for_timeout(300)

        # 1 行で追加
        await pg.fill('#quick-2', '13:15-13:45 金沢港クルーズ @金沢港 全員で2000円')
        pv = await pg.inner_text('#quick-pv-2')
        check('1 行：読み取りを見せる', '13:15〜13:45' in pv and '2,000' in pv, pv)
        await pg.press('#quick-2', 'Enter'); await pg.wait_for_timeout(200)
        check('1 行：追加される', '金沢港クルーズ' in ''.join(await order(pg, 2)))
        await pg.fill('#quick-3', '16:30 金沢→東京 新幹線 14500円'); await pg.press('#quick-3', 'Enter'); await pg.wait_for_timeout(200)
        check('1 行：経路だけなら題名を整える', '新幹線で東京へ' in ''.join(await order(pg, 3)), await order(pg, 3))

        # 並べ替え（ドラッグ）と元に戻す
        before = await order(pg, 1)
        await pg.click('#reorder-1'); await pg.wait_for_timeout(200)
        await pg.evaluate("document.getElementById('sec-day-1').scrollIntoView()"); await pg.wait_for_timeout(100)
        hs = pg.locator('#sec-day-1 [data-drag]'); n = await hs.count()
        a = await hs.nth(n - 1).bounding_box(); t = await pg.locator('#sec-day-1 .etl-row:has([data-drag])').nth(1).bounding_box()
        await pg.mouse.move(a['x'] + 10, a['y'] + 10); await pg.mouse.down()
        await pg.mouse.move(a['x'] + 10, t['y'] + 5, steps=12); await pg.mouse.up(); await pg.wait_for_timeout(200)
        after = await order(pg, 1)
        check('ドラッグで順番が変わる', after[1] == before[-1], after)
        await pg.click('#reorder-1'); await pg.wait_for_timeout(100)
        await pg.locator('body').click(position={'x': 5, 'y': 400})
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(200)
        check('Ctrl+Z で元に戻る', await order(pg, 1) == before, await order(pg, 1))
        await pg.keyboard.press('Control+Shift+z'); await pg.wait_for_timeout(200)
        check('やり直す', await order(pg, 1) == after)

        # 人ごとの持ち物
        await pg.click('#tab-packing'); await pg.wait_for_timeout(200)
        await pg.locator('.pack-person').first.click(); await pg.wait_for_timeout(200)
        check('人ごとに準備の印', '1 / ' in await pg.inner_text('.km1-progress__head'))

        # 予約サイトのリンク
        await pg.click('#tab-stay'); await pg.wait_for_timeout(300)
        links = await pg.eval_on_selector_all('#panel .book-link', 'es=>es.map(e=>e.innerText.split("\\n")[0])')
        check('宿の予約サイトが並ぶ', {'楽天トラベル', 'じゃらん', 'Booking.com'} <= set(links), links)
        await pg.click('#osm-hotels-go'); await pg.wait_for_timeout(4500)
        check('宿の候補（押したときだけ集める）', await pg.locator('#cand-hotels .cand-row').count() >= 2)

        # 観光地の候補と出典
        await pg.click('#tab-wish'); await pg.wait_for_timeout(1200)
        rows = await pg.eval_on_selector_all('#cand-spots .cand-row__text', 'es=>es.map(e=>e.innerText)')
        check('観光地の候補（駅は除く）', len(rows) == 3 and not any('金沢駅' in r for r in rows), rows)
        check('出典を公式サイトまでたどる', any('公式サイト（pref.ishikawa.jp）' in r for r in rows), rows)
        check('写真の作者を出す', any('写真：Taro' in r for r in rows), rows)

        # 版の読み替え（版 1 の書き出しを読み込む）
        old = {"app": "tabi-shiori", "version": 1, "trips": [{"id": "abcd1234", "title": "古い旅", "days": 1, "members": [{"id": "m1", "name": "A"}, {"id": "m2", "name": "B"}],
               "packing": [{"id": "p1", "group": "貴重品", "name": "財布", "done": False}, {"id": "p2", "group": "そのほか", "name": "テント", "owner": "A", "done": True}], "items": []}]}
        await pg.goto(URL + '#'); await pg.wait_for_timeout(200)
        await pg.click('[data-act=import]'); await pg.wait_for_timeout(200)
        await pg.fill('#i-json', json.dumps(old, ensure_ascii=False)); await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(300)
        mig = await pg.evaluate("JSON.parse(localStorage.getItem('tabi-shiori:draft')).data")
        tr = [x for x in mig['trips'] if x['title'] == '古い旅'][0]
        check('版 1 → 2 の読み替え', mig['version'] == 2 and tr['packing'][1]['share'] is True and tr['packing'][0]['doneBy'] == {}, tr['packing'])
        newer = {"app": "tabi-shiori", "version": 99, "trips": [{"title": "未来"}]}
        await pg.click('[data-act=import]'); await pg.wait_for_timeout(200)
        await pg.fill('#i-json', json.dumps(newer, ensure_ascii=False)); await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(200)
        check('新しすぎる版は読み込まない', await pg.locator('.dlg[open], dialog[open]').count() == 1)

        # このサイトについて
        await pg.goto(URL + '#about'); await pg.wait_for_timeout(200)
        txt = await pg.inner_text('.about')
        check('このサイトについて：旅行業者でない旨と外部送信', '旅行業者ではなく' in txt and 'Nominatim' in txt)
        check('画面のエラーなし', not errors, errors)
        await b.close()
    print('failed:', len(fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
