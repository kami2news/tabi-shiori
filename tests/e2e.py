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
def F(name, typ, lat, lon, cuisine=''):
    x = H(name, typ, lat, lon); x['extratags'] = {'cuisine': cuisine, 'opening_hours': 'Mo-Su 11:00-21:00'} if cuisine else {}; return x
FOODS = {'restaurant': [F('金沢おでん 赤玉', 'restaurant', 36.5625, 136.6580, 'japanese'), dict(F('すし処 近江町', 'restaurant', 36.5640, 136.6560, 'sushi'), extratags={'cuisine': 'sushi', 'opening_hours': 'Mo-Su 17:00-22:00'}), F('遠い食堂', 'restaurant', 36.70, 136.80, 'japanese')],
         'cafe': [F('喫茶 ひがし', 'cafe', 36.5615, 136.6570, 'coffee_shop')]}
HOTELS = {'hotel': [H('東横INN金沢駅東口', 'hotel', 36.570, 136.656), H('旅館 あさだ', 'hotel', 36.565, 136.658)], 'guest house': [H('ゲストハウス白', 'guest_house', 36.566, 136.660)], 'hostel': []}

def archive():
    import datetime
    t, mx, mn, pr, sn = [], [], [], [], []
    d = datetime.date(2016, 1, 1)
    while d <= datetime.date(2025, 12, 31):
        t.append(d.isoformat()); mx.append(9.0); mn.append(2.0); pr.append(3.0 if d.day % 2 else 0.0); sn.append(0.0); d += datetime.timedelta(days=1)
    return {"daily": {"time": t, "temperature_2m_max": mx, "temperature_2m_min": mn, "precipitation_sum": pr, "snowfall_sum": sn}}
ARCH = json.dumps(archive())
def jma_fc():
    import datetime
    base = datetime.date.today()
    days = [(base + datetime.timedelta(days=i)).isoformat() + "T00:00:00+09:00" for i in range(7)]
    return [{"reportDatetime": base.isoformat() + "T11:00:00+09:00", "timeSeries": [{"timeDefines": days[:3], "areas": [{"area": {"name": "加賀"}, "weatherCodes": ["100", "200", "300"]}]}, {"timeDefines": days[:3], "areas": []}, {"timeDefines": [], "areas": []}]},
            {"reportDatetime": base.isoformat() + "T11:00:00+09:00", "timeSeries": [{"timeDefines": days, "areas": [{"area": {"name": "石川県"}, "weatherCodes": ["100", "101", "200", "300", "400", "100", "100"], "pops": ["", "20", "30", "70", "60", "10", "0"], "reliabilities": ["", "", "A", "B", "C", "A", "A"]}]},
             {"timeDefines": days, "areas": [{"area": {"name": "金沢"}, "tempsMin": ["", "1", "2", "3", "4", "5", "6"], "tempsMax": ["", "11", "12", "13", "14", "15", "16"]}]}]}]
EVS = {"query": {"search": [{"title": "金沢冬の灯り祭"}, {"title": "金沢百万石まつり"}, {"title": "アエノコト"}, {"title": "能登の祭"}]}}
# 見本の旅の日（今日から 21 日後のあとの金曜から 3 日間）に合わせて、祭りの時期の見本を作る（日がたっても重なり方が変わらないように）
def _sample_days():
    import datetime
    d = (datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date() + datetime.timedelta(days=21))
    while d.weekday() != 4: d += datetime.timedelta(days=1)
    return d, d + datetime.timedelta(days=2)
_S, _E = _sample_days()
_FEST = '毎年%d月%d日から%sに行われる' % (_S.month, _S.day, ('%d日' % _E.day) if _E.month == _S.month else ('%d月%d日' % (_E.month, _E.day)))
_AENO = '毎年%d月と%d月に行われる' % (_S.month, _S.month % 12 + 1)
HMG = 6 if _S.month not in (5, 6, 7) else 10
EVX = {"query": {"pages": [
    {"title": "金沢冬の灯り祭", "extract": "金沢冬の灯り祭は、石川県金沢市で" + _FEST + "行事。1990年12月1日に始まった。", "pageprops": {"wikibase_item": "Q10"}},
    {"title": "金沢百万石まつり", "extract": "金沢百万石まつりは、石川県金沢市で毎年%d月第1土曜日を中心に開催される。" % HMG, "pageprops": {"wikibase_item": "Q11"}},
    {"title": "アエノコト", "extract": "アエノコトは、奥能登で古くから行われている農耕儀礼。" + _AENO + "。"},
    {"title": "能登の祭", "extract": "能登の祭は能登地方の祭りの総称である。"}]}}
# 地図データ（Overpass）の見本：Wikipedia と同じ所（兼六園、Wikidata の番号で結びつく）・地図データだけの所（主計町茶屋街）・
# 外す所（名前だけの「展望台」、日本語の名前がない体験教室、お寺の中の建物「本殿」）
OVP = {"elements": [
    {"type": "way", "id": 11, "center": {"lat": 36.5621, "lon": 136.6627}, "tags": {"name": "兼六園", "leisure": "garden", "tourism": "attraction", "wikidata": "Q1", "name:en": "Kenroku-en", "opening_hours": "Mo-Su 07:00-18:00"}},
    {"type": "node", "id": 12, "lat": 36.5700, "lon": 136.6620, "tags": {"name": "主計町茶屋街", "tourism": "attraction", "historic": "district", "name:en": "Kazuemachi", "website": "https://example.jp/kazue"}},
    {"type": "node", "id": 13, "lat": 36.5650, "lon": 136.6600, "tags": {"name": "展望台", "tourism": "viewpoint"}},
    {"type": "node", "id": 14, "lat": 36.5611, "lon": 136.6583, "tags": {"name": "KIMONO TEA EXPERIENCE", "tourism": "attraction"}},
    {"type": "way", "id": 15, "center": {"lat": 36.5651, "lon": 136.6591}, "tags": {"name": "本殿", "historic": "building", "heritage": "2"}}]}
TILE = bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010806000000'+'1f15c4890000000d49444154789c63f8cfc0f01f0005000201a2c3b0f20000000049454e44ae426082')
async def route(r):
    u = r.request.url
    if 'tile.openstreetmap.org' in u:
        return await r.fulfill(status=200, content_type='image/png', body=TILE)
    if 'wikipedia' in u and 'list=search' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps(EVS), headers=CORS)
    if 'wikipedia' in u and 'prop=extracts' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps(EVX), headers=CORS)
    if '/api/interpreter' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps(OVP), headers=CORS)
    if 'archive-api.open-meteo' in u:
        return await r.fulfill(status=200, content_type='application/json', body=ARCH, headers=CORS)
    if 'jma.go.jp/bosai/common/const/area.json' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps({"offices": {"170000": {"name": "石川県"}, "130000": {"name": "東京都"}}, "class10s": {"170010": {"name": "加賀", "parent": "170000"}}, "class15s": {"170011": {"name": "加賀北部", "parent": "170010"}}, "class20s": {"1720100": {"name": "金沢市", "parent": "170011"}}}), headers=CORS)
    if 'jma.go.jp/bosai/warning/data/r8/170000.json' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps([{"reportDatetime": "2026-12-04T04:06:00+09:00", "publishingOffice": "金沢地方気象台", "headlineText": "加賀では、空気の乾燥した状態が続くため、火の取り扱いに注意してください。", "warning": {"class20Items": [{"areaCode": "1720100", "kinds": [{"code": "21", "status": "発表", "properties": [{"type": "乾燥"}]}, {"code": "41", "status": "発表"}]}]}}, {"reportDatetime": "2026-12-03T20:03:00+09:00", "headlineText": "注意報を解除します。", "warning": {"class20Items": [{"areaCode": "1720100", "kinds": [{"code": "16", "status": "解除"}]}]}}]), headers=CORS)
    if 'jma.go.jp/bosai/forecast' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps(jma_fc()), headers=CORS)
    if 'nominatim' in u:
        if 'viewbox' in u:
            qv = urllib.parse.parse_qs(urllib.parse.urlparse(u).query).get('q', [''])[0]
            if qv in HOTELS: return await r.fulfill(status=200, content_type='application/json', body=json.dumps(HOTELS[qv]), headers=CORS)
            if qv in FOODS: return await r.fulfill(status=200, content_type='application/json', body=json.dumps(FOODS[qv]), headers=CORS)
            if 'どこにもない' in qv: return await r.fulfill(status=200, content_type='application/json', body='[]', headers=CORS)
            h = sum(map(ord, qv)) % 50  # 予定の場所: 名前から決まる、中心から 0〜2 km ほどの位置
            return await r.fulfill(status=200, content_type='application/json', body=json.dumps([{"lat": str(36.5613 + h * 0.0004), "lon": str(136.6562 + h * 0.0003)}]), headers=CORS)
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps([{"lat": "36.5613", "lon": "136.6562", "display_name": "金沢市, 石川県, 日本", "address": {"state": "石川県"}}]), headers=CORS)
    if 'wikidata' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps(WDL if 'props=labels' in u else WD), headers=CORS)
    if 'wikipedia' in u and 'pithumbsize=640' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps({"query": {"pages": [{"title": "草津温泉", "pageimage": "K.jpg", "thumbnail": {"source": "https://upload.wikimedia.org/wikipedia/commons/thumb/k/k/K.jpg/640px-K.jpg"}}]}}), headers=CORS)
    if 'wikipedia' in u and 'prop=imageinfo' in u and 'File%3AK.jpg' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps(dict(IMG, query=dict(IMG['query'], normalized=[{"from": "File:K.jpg", "to": "ファイル:K.jpg"}]))), headers=CORS)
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
        ctx = await b.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
        await ctx.route('**/*', route)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(300)
        check('最初の画面が出る', await pg.locator('#hero-new').count() == 1)
        await pg.click('#hero-sample'); await pg.wait_for_timeout(300)

        # 天気：先の日は過去の実績
        await pg.wait_for_timeout(1500)
        chip = await pg.text_content('[data-wx-day="1"]')
        check('天気：先の日は「例年」の目安', '例年' in chip and '9℃' in chip and '雨の日' in chip, chip)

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
        rows = await pg.eval_on_selector_all('#cand-spots .wcard__body', 'es=>es.map(e=>e.innerText)')
        check('観光地の候補（駅は除く。地図データだけの所も入る）', len(rows) == 4 and not any('金沢駅' in r for r in rows) and any('主計町茶屋街' in r for r in rows), rows)
        check('地図データの名前だけの所・日本語の名前がない所・寺社の中の建物は外す', not any(x in r for r in rows for x in ('展望台', 'KIMONO', '本殿')), rows)
        check('Wikipedia と地図データを 1 枚にまとめ、営業時間の目安を出す', sum('兼六園' in r for r in rows) == 1 and any('兼六園' in r and '月〜日 07:00〜18:00' in r for r in rows), rows)
        check('出どころのリンク（地図データだけの所は OpenStreetMap）', await pg.locator('#cand-spots a[href="https://www.openstreetmap.org/node/12"]').count() == 1 and await pg.locator('#cand-spots a[href="https://www.openstreetmap.org/way/11"]').count() == 1)
        check('出典を公式サイトまでたどる', await pg.locator('#cand-spots a[href*="pref.ishikawa.jp"]').count() == 1, rows)
        check('写真の作者を出す', any('写真：Taro' in r for r in rows), rows)

        # 気になる所のボード：♡ で集め、名前の ♡ で相談し、「日程へ」で日に入れる
        await pg.click('[data-act=cand-wish][data-name="金沢21世紀美術館"]'); await pg.wait_for_timeout(200)
        names = await pg.eval_on_selector_all('.wboard:not(.wboard--cand) .wcard__name', 'es=>es.map(e=>e.innerText)')
        check('候補の ♡ で気になる所に入る', any('金沢21世紀美術館' in n for n in names), names)
        await pg.click('[data-act=cand-wish][data-name="金沢21世紀美術館"]'); await pg.wait_for_timeout(200)
        names = await pg.eval_on_selector_all('.wboard:not(.wboard--cand) .wcard__name', 'es=>es.map(e=>e.innerText)')
        check('もう一度 ♡ を押すと外れる', not any('金沢21世紀美術館' in n for n in names), names)
        first = await pg.inner_text('.wboard:not(.wboard--cand) .wcard__name >> nth=2')
        await pg.locator('.wboard:not(.wboard--cand) .wcard').nth(2).locator('[data-act=wish-like]').first.click(); await pg.wait_for_timeout(200)
        top = await pg.inner_text('.wboard:not(.wboard--cand) .wcard__name >> nth=0')
        check('♡ の付いた所が先頭に並ぶ', first.split('（')[0].strip() in top, (first, top))
        await pg.locator('.wboard:not(.wboard--cand) .wcard__go').first.click(); await pg.wait_for_timeout(200)
        await pg.locator('.wpick__day[data-day="2"]').click(); await pg.wait_for_timeout(300)
        d2 = await pg.evaluate("JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips[0].items.filter(function(x){return x.day===2}).map(function(x){return x.title+'@'+(x.start||'')})")
        check('「日程へ」で選んだ日の空いた時間に入る', any(top.split('（')[0].strip() in x and x.split('@')[1] for x in d2), d2)

        # 祭り・行事と旅の日程
        evt = await pg.inner_text('#cand-events')
        check('祭り：旅の日程と重なるものを出す', '金沢冬の灯り祭' in evt and '旅の日程と重なる' in evt and 'アエノコト' in evt and '百万石' not in evt, evt[:400])
        await pg.click('#events-all'); await pg.wait_for_timeout(200)
        evt2 = await pg.inner_text('#cand-events')
        check('祭り：ほかの時期も見られる', '金沢百万石まつり' in evt2 and ('%d月第1土曜日' % HMG) in evt2, evt2[:400])

        # お店の候補
        await pg.click('#foods-go'); await pg.wait_for_timeout(3500)
        fr = await pg.eval_on_selector_all('#cand-foods .cand-row__text', 'es=>es.map(e=>e.innerText)')
        check('お店の候補（範囲の外は除く）', len(fr) == 3 and not any('遠い食堂' in r for r in fr), fr)
        await pg.uncheck('#cand-foods input[value=sushi]'); await pg.wait_for_timeout(200)
        fr2 = await pg.eval_on_selector_all('#cand-foods .cand-row__text', 'es=>es.map(e=>e.innerText)')
        check('お店を種類で絞り込む', len(fr2) == 2 and not any('すし' in r for r in fr2), fr2)
        tb = await pg.get_attribute('#cand-foods a[href*=tabelog]', 'href')
        check('食べログへ日にちと人数つきで渡す', 'svd=' in tb and 'svps=' in tb, tb)
        await pg.check('#cand-foods input[value=sushi]'); await pg.check('#cand-foods input[name=lunch]'); await pg.wait_for_timeout(200)
        fr3 = await pg.eval_on_selector_all('#cand-foods .cand-row__text', 'es=>es.map(e=>e.innerText)')
        check('旅の日の昼に開いているお店だけ', len(fr3) == 2 and not any('すし' in r for r in fr3) and all('昼 営業' in r for r in fr3), fr3)
        await pg.uncheck('#cand-foods input[name=lunch]'); await pg.uncheck('#cand-foods input[value=sushi]'); await pg.wait_for_timeout(200)
        await pg.click('#food-wish-0'); await pg.wait_for_timeout(200)
        check('お店を行きたい所に入れる', await pg.locator('#cand-foods .row-badge').count() == 1)

        # 移動時間の目安
        await pg.click('#tab-schedule'); await pg.wait_for_timeout(300)
        await pg.click('#locate-1 button'); await pg.wait_for_timeout(9000)
        notes = await pg.eval_on_selector_all('#sec-day-1 .etl-note__text', 'es=>es.map(e=>e.innerText)')
        check('場所の位置を調べて移動の目安を出す', any('次まで 約' in n and '分' in n for n in notes), notes)
        it = await pg.evaluate("(()=>{var d=JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips[0];return d.items.filter(function(x){return x.day===1&&x.lat!=null;}).length})()")
        check('位置は保存される', it >= 2, it)

        # 地図で見る：日ごとの道のりと印
        await pg.click('[data-act="sched-view"][data-view="map"]'); await pg.wait_for_timeout(500)
        pins = await pg.locator('.tpin').count(); lines = await pg.locator('#tmap-lines polyline').count(); tiles = await pg.locator('#tmap-tiles img').count()
        check('地図：位置の分かる予定に印と線が出る', pins >= 2 and lines >= 2 and tiles >= 1, (pins, lines, tiles))
        await pg.locator('.tpin').first.click(); await pg.wait_for_timeout(200)
        check('地図：印を押すとその予定が出る', '1\xa0日目' in await pg.inner_text('#map-sel'))
        await pg.click('[data-act="map-day"][data-day="2"]'); await pg.wait_for_timeout(300)
        check('地図：日を選ぶとその日だけ', await pg.locator('.tpin').count() <= pins)
        await pg.click('[data-act="sched-view"][data-view="day"]'); await pg.wait_for_timeout(300)

        # 行程表：旅行会社の日程表の形（日の帯・行程・宿泊・食事）
        await pg.click('[data-act="sched-view"][data-view="table"]'); await pg.wait_for_timeout(300)
        cards = await pg.locator('.itc').count(); meal = await pg.inner_text('.itc >> nth=0')
        check('行程表：日ごとのカードに行程・宿泊・食事', cards == 3 and '宿泊' in meal and '朝' in meal and '夕' in meal, (cards, meal[:120]))
        await pg.click('#rt-day-2'); await pg.wait_for_timeout(300)
        check('行程表：矢印でその日を開く', await pg.locator('#sec-day-2').count() == 1)

        # 確かめた営業時間・料金
        await pg.locator('#sec-day-1 .etl-main[data-act=edit-item]').nth(1).click(); await pg.wait_for_timeout(200)
        await pg.fill('[name=hours]', '9:00〜17:00 月曜休み'); await pg.fill('[name=feeNote]', '大人 320円')
        await pg.check('[name=verified]'); await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(200)
        d1 = await pg.inner_text('#sec-day-1')
        check('確かめた営業時間・料金が予定に出る', '営業 9:00〜17:00 月曜休み' in d1 and '料金 大人 320円' in d1 and 'に確かめた' in d1, d1[:400])

        # 旅の記録・アルバム
        import zlib, struct, tempfile
        def png(w, h):
            raw = b''.join(b'\x00' + bytes([200, 120, 40]) * w for _ in range(h))
            ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
            return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b'')
        fp = tempfile.NamedTemporaryFile(suffix='.png', delete=False); fp.write(png(64, 48)); fp.close()
        await pg.click('#tab-record'); await pg.wait_for_timeout(200)
        await pg.click('#rec-edit-1'); await pg.wait_for_timeout(200)
        await pg.select_option('[name=weather]', 'sunny'); await pg.fill('[name=text]', '兼六園の雪吊りがきれいだった')
        await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(200)
        async with pg.expect_file_chooser() as fc:
            await pg.click('#rec-add-1')
        await (await fc.value).set_files(fp.name); await pg.wait_for_timeout(1500)
        src = await pg.get_attribute('.rec-photos img', 'src')
        check('記録：写真を入れると端末に保存して表示', bool(src) and src.startswith('blob:'), src)
        tid0 = await pg.evaluate("location.hash.split('-')[1]")
        await pg.goto(URL + '#shiori-' + tid0); await pg.wait_for_timeout(1500)
        bkd = await pg.inner_text('.bk-diary--done')
        bsrc = await pg.get_attribute('.bk-diary--done img', 'src')
        check('しおり：旅の地図と、日の色の見出しが載る', await pg.locator('#bk .bk-map').count() == 1 and await pg.locator('#bk .bk-day__h[style*="--day-c"]').count() >= 3)
        check('記録：しおりに日記と写真が載る', '雪吊り' in bkd and '■ 晴れ' in bkd and bool(bsrc) and bsrc.startswith('blob:'), (bkd[:200], bsrc))
        await pg.goto(URL + '#trip-' + tid0 + '-record'); await pg.wait_for_timeout(300)

        # 天気：7 日以内は気象庁の予報
        tid = await pg.evaluate("location.hash.split('-')[1]")
        await pg.evaluate("(()=>{var d=JSON.parse(localStorage.getItem('tabi-shiori:draft'));var t=d.data.trips[0];var x=new Date();t.start=x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()+1).padStart(2,'0');localStorage.setItem('tabi-shiori:draft',JSON.stringify(d));})()")
        await pg.goto(URL + '#trip-' + tid + '-recommend'); await pg.reload(); await pg.wait_for_timeout(2500)
        sec = await pg.inner_text('#wx-sec')
        check('天気：7 日以内は気象庁の予報と出典', '晴れ時々くもり' in sec and '気象庁ホームページ' in sec and '編集の責任' in sec, sec[:300])
        sug = await pg.inner_text('#panel')
        check('天気から持ち物の提案', '天気の目安で最低気温が 3℃ 以下' in sug)

        # おまかせで下書き：予定のない旅に、近い所どうしをまとめて入れる
        await pg.goto(URL + '#'); await pg.wait_for_timeout(200)
        await pg.locator('[data-act="new-trip"]:visible').first.click(); await pg.wait_for_timeout(200)
        await pg.fill('.dlg [name=title]', '金沢でのんびり'); await pg.fill('.dlg [name=destination]', '石川県金沢市')
        await pg.fill('.dlg [name=start]', '2027-05-10'); await pg.fill('.dlg [name=end]', '2027-05-11')
        await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(500)
        await pg.locator('.day-empty [data-act=draft]').first.click(); await pg.wait_for_timeout(2500)
        rowsd = await pg.eval_on_selector_all('.draft-rows li', 'es=>es.map(e=>e.innerText.replace(/\\s+/g," "))')
        check('下書き：候補を日に割り付けて見せる', len(rowsd) >= 3 and any('兼六園' in r for r in rowsd) and any('昼食' in r for r in rowsd), rowsd)
        await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(400)
        nd = await pg.evaluate("(function(){var d=JSON.parse(localStorage.getItem('tabi-shiori:draft')).data;var t=d.trips.filter(function(x){return x.title==='金沢でのんびり'})[0];return t.items.map(function(x){return x.day+':'+x.start+' '+x.title})})()")
        check('下書き：「日程に入れる」で時刻つきの予定になる', len(nd) == len(rowsd) and all(':' in x.split(' ')[0][2:] for x in nd), nd)
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(300)
        nd2 = await pg.evaluate("(function(){var d=JSON.parse(localStorage.getItem('tabi-shiori:draft')).data;var t=d.trips.filter(function(x){return x.title==='金沢でのんびり'})[0];return t.items.length})()")
        check('下書き：元に戻すで消える', nd2 == 0, nd2)

        # 交通のつなぎと、宿の入れ方の案内
        await pg.evaluate("""(()=>{var d=JSON.parse(localStorage.getItem('tabi-shiori:draft'));d.data.trips.push({id:'rt000001',title:'経路と宿',destination:'石川県金沢市',start:'2027-03-01',days:3,
          meet:{place:'東京駅',time:'07:30'},disband:{place:'',time:''},items:[
          {id:'rtm1',day:1,cat:'move',mode:'shinkansen',title:'新幹線で金沢へ',start:'08:00',end:'10:30'},
          {id:'rtm2',day:1,cat:'sight',title:'金沢駅の鼓門',place:'金沢駅',start:'10:40',end:'11:00'},
          {id:'rtm3',day:1,cat:'other',title:'ホテル金沢にチェックイン',start:'15:00'},
          {id:'rtm5',day:2,cat:'other',title:'ホテル金沢（2 泊目）'}]});localStorage.setItem('tabi-shiori:draft',JSON.stringify(d));})()""")
        await pg.goto(URL + '#trip-rt000001-schedule'); await pg.reload(); await pg.wait_for_timeout(600)
        check('移動に「時刻と経路」のボタン（出発・到着を前後から補う）', await pg.locator('[data-act=route][data-id=rtm1]').count() == 1)
        await pg.click('[data-act=route][data-id=rtm1]'); await pg.wait_for_timeout(200)
        yh = await pg.get_attribute('.dlg a[href*="transit.yahoo.co.jp"]', 'href')
        check('乗換案内へ出発・到着・日にち・時刻を渡す', 'from=%E6%9D%B1%E4%BA%AC%E9%A7%85' in yh and 'to=%E9%87%91%E6%B2%A2%E9%A7%85' in yh and '&m=03&d=01' in yh and 'hh=08' in yh, yh)
        await pg.click('.dlg [data-dlg=extra]'); await pg.wait_for_timeout(300)
        fr = await pg.evaluate("(function(){var t=JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips.filter(function(x){return x.id==='rt000001'})[0];var i=t.items.filter(function(x){return x.id==='rtm1'})[0];return i.from+'>'+i.to})()")
        check('補った出発・到着を予定に入れられる', fr == '東京駅>金沢駅', fr)
        check('宿らしい予定に「宿として入れる」の案内', await pg.locator('[data-act=item-to-stay][data-id=rtm3]').count() == 1)
        await pg.click('[data-act=item-to-stay][data-id=rtm3]'); await pg.wait_for_timeout(200)
        nm = await pg.input_value('.dlg [name=name]'); ni = await pg.input_value('.dlg [name=nights]')
        check('宿の名前と泊まる数を補う（同じ宿の「2 泊目」は続けて泊まるとみる）', nm == 'ホテル金沢' and ni == '2', (nm, ni))
        await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(300)
        st = await pg.evaluate("(function(){var t=JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips.filter(function(x){return x.id==='rt000001'})[0];return [t.stays.length,t.stays[0]&&t.stays[0].checkin,t.items[2].cat,t.items[3].cat].join(',')})()")
        check('宿に入り、同じ宿の 2 泊目の予定も宿の印に変わる', st == '1,15:00,stay,stay', st)
        check('入れたあとは案内が消える', await pg.locator('[data-act=item-to-stay]').count() == 0)
        await pg.click('.km1-seg [data-view=table]'); await pg.wait_for_timeout(200)
        itc = await pg.inner_text('.itc-list')
        check('行程表の宿泊に出る', itc.count('ホテル金沢') >= 2 and '未定' not in itc, itc[:300])
        await pg.click('.km1-seg [data-view=day]'); await pg.wait_for_timeout(100)

        # 混みやすい日・季節・見積もり・雨の日プラン
        await pg.evaluate("""(()=>{var d=JSON.parse(localStorage.getItem('tabi-shiori:draft'));var t=d.data.trips.filter(function(x){return x.id==='rt000001'})[0];t.start='2027-03-20';
          t.items.push({id:'rtm6',day:2,cat:'sight',title:'兼六園を散策',start:'11:00',end:'12:00'});t.wishes=[{id:'rtw1',name:'金沢21世紀美術館',place:'広坂',rainy:true}];localStorage.setItem('tabi-shiori:draft',JSON.stringify(d));})()""")
        await pg.goto(URL + '#trip-rt000001-schedule'); await pg.reload(); await pg.wait_for_timeout(2500)
        h2 = await pg.inner_text('#sec-day-2 .sec-head')
        check('祝日と連休の印（春分の日・3 連休）', '春分の日' in h2 and '3 連休' in h2, h2)
        check('雨の多い日に「雨の日プラン」', await pg.locator('#rain-2').count() == 1, await pg.evaluate("document.querySelector('#sec-day-2').innerText.slice(0,300)"))
        await pg.click('#rain-2'); await pg.wait_for_timeout(200)
        rv = await pg.input_value('.dlg select[name=r_rtm6]')
        check('雨の日プラン：屋内の候補を出す', rv == '0', rv)
        await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(300)
        ti = await pg.evaluate("(function(){var t=JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips.filter(function(x){return x.id==='rt000001'})[0];return t.items.filter(function(x){return x.day===2}).map(function(x){return x.start+' '+x.title}).join('|')+' / '+t.wishes.map(function(w){return w.name}).join('|')})()")
        check('雨の日プラン：差し替えて、元の予定は行きたい所へ', '11:00 金沢21世紀美術館' in ti and '兼六園を散策' in ti.split(' / ')[1], ti)
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(300)
        await pg.goto(URL + '#trip-rt000001-recommend'); await pg.wait_for_timeout(500)
        rc = await pg.inner_text('#panel')
        check('おすすめ：連休の混みやすさ', '3 連休' in rc and '混みやすく' in rc, rc[:300])
        await pg.goto(URL + '#trip-rt000001-budget'); await pg.wait_for_timeout(300)
        est0 = await pg.inner_text('#est-sec')
        check('見積もり：出発地を集合場所（東京駅）から補う', '東京都から直線' in est0 and '集合場所・最初の移動から' in est0, est0[:300])
        await pg.select_option('#est-from', '東京都'); await pg.wait_for_timeout(300)
        est = await pg.inner_text('#est-sec')
        check('費用の見積もり：交通・宿・食事の目安と注意書き', '東京都から直線' in est and 'ビジネスホテル' in est and '実際の料金ではありません' in est, est[:400])
        await pg.click('[data-act=est-limit]'); await pg.wait_for_timeout(300)
        lim = await pg.evaluate("JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips.filter(function(x){return x.id==='rt000001'})[0].budgetLimit")
        check('見積もりを予算の上限にする', isinstance(lim, (int, float)) and lim > 20000, lim)
        await pg.goto(URL + '#find'); await pg.wait_for_timeout(200)
        await pg.click('[data-act=find-mode][data-mode=cal]'); await pg.wait_for_timeout(200)
        check('季節のカレンダー：12 か月', await pg.locator('.fcal__m').count() == 12)
        await pg.click('#fcal-4 ~ ul .fcal__chip >> nth=0'); await pg.wait_for_timeout(300)
        await pg.click('[data-act=find-mode][data-mode=cal]'); await pg.wait_for_timeout(200)
        await pg.click('#fcal-11 ~ ul .fcal__chip:has-text("京都")'); await pg.wait_for_timeout(300)
        kyo = await pg.inner_text('.fcard:has([data-act=find-pick][data-i="33"]) .fcard__name')
        check('京都府の行き先の都道府県を正しく出す（「京都」だけにならない）', '京都府' in kyo, kyo)
        await pg.click('[data-act=find-mode][data-mode=cal]'); await pg.wait_for_timeout(200)
        await pg.click('#fcal-4 ~ ul .fcal__chip >> nth=0'); await pg.wait_for_timeout(300)
        check('カレンダーから、その月の候補に戻る', await pg.input_value('#find-month') == '4' and await pg.locator('.fcard').count() >= 1)

        # 出発前にやること・予約メール・投票
        await pg.goto(URL + '#trip-rt000001-packing'); await pg.wait_for_timeout(300)
        pr = await pg.inner_text('#prep-sec')
        check('出発前にやること：宿のキャンセル料・天気・期日', 'キャンセル料' in pr and '天気予報を確かめる' in pr and 'まで' in pr, pr[:300])
        await pg.check('#prep-wx'); await pg.wait_for_timeout(200)
        pd_ = await pg.evaluate("JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips.filter(function(x){return x.id==='rt000001'})[0].prep.done.wx")
        check('やることに印を付けられる', pd_ is True, pd_)
        async with pg.expect_download() as dl:
            await pg.click('#prep-ics')
        ics = pathlib.Path(await (await dl.value).path()).read_text(encoding='utf8')
        check('カレンダーのファイル（.ics）に、知らせるつきで書き出す', 'BEGIN:VCALENDAR' in ics and 'VALARM' in ics and 'キャンセル料' in ics and 'DTSTART;VALUE=DATE:2027' in ics and '天気予報' not in ics, ics[:300])
        await pg.goto(URL + '#trip-rt000001-stay'); await pg.wait_for_timeout(300)
        await pg.click('#mail-import'); await pg.wait_for_timeout(150)
        await pg.fill('#mail-text', '【えきねっと】予約内容\n乗車日：2027年3月20日\n列車名：かがやき505号\n東京 08:24発 → 金沢 11:20着\n7号車 5番A席\nお問い合わせ番号：AB12C')
        await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(300)
        mv = [await pg.input_value(x) for x in ('#f-service', '#f-from', '#f-to', '#f-start', '#f-seat', '#f-bookNo')]
        check('予約メールから列車・区間・時刻・座席・番号を読む', mv == ['かがやき 505 号', '東京', '金沢', '08:24', '7 号車 5 番 A 席', 'AB12C'], mv)
        await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(300)
        await pg.goto(URL + '#trip-rt000001-info'); await pg.wait_for_timeout(300)
        for dte in ('2027-03-20', '2027-04-03'):
            await pg.click('#poll-add-date'); await pg.wait_for_timeout(100)
            await pg.fill('#pd-s', dte); await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(200)
        await pg.click('#poll-link'); await pg.wait_for_timeout(400)
        vl = await pg.input_value('#link-url')
        check('投票のリンクを作る', '#vote=' in vl, vl[:80])
        await pg.click('.dlg [data-dlg=cancel]')
        await pg.goto(URL + vl[vl.index('#vote='):]); await pg.wait_for_timeout(500)
        await pg.fill('#v-name', 'あや')
        rads = pg.locator('.vote__row >> nth=0 >> input[value=o]'); await rads.check(force=True)
        await pg.locator('.vote__row >> nth=1 >> input[value=x]').check(force=True)
        await pg.locator('.vote__wishes input').first.check(force=True)
        await pg.click('.vote button[type=submit]'); await pg.wait_for_timeout(400)
        al = await pg.input_value('#link-url')
        check('答えのリンクを作る', '#ans=' in al, al[:80])
        await pg.goto(URL + al[al.index('#ans='):]); await pg.wait_for_timeout(600)
        pt = await pg.inner_text('#poll-sec')
        check('答えを集計（○△× と、いちばん集まりやすい日）', '人が答えた' in pt and 'あや' in pt and 'いちばん集まりやすい' in pt, pt[:400].replace('\n', ' '))
        lk = await pg.evaluate("JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips.filter(function(x){return x.id==='rt000001'})[0].wishes[0].likes")
        check('答えの ♡ が行きたい所に入る', lk.get('v:あや') is True, lk)

        # 今日のモード・立て替え・警報・運行情報・もしものとき
        await pg.goto(URL + '#trip-rt000001-schedule'); await pg.wait_for_timeout(300)
        await pg.click('.today-link'); await pg.wait_for_timeout(1200)
        tdy = await pg.inner_text('.today')
        check('今日のモード：旅の日でなければ 1 日目を見本に、最初の予定と道順', '今日のモード' in tdy and '最初の予定' in tdy and await pg.locator('.next-card a[href*="google.com/maps/dir"]').count() == 1, tdy[:300])
        wb = await pg.inner_text('#warn-box')
        check('気象警報：気象庁の発表をそのまま（名前の変わった種類は名前を付けない）', '乾燥注意報（発表）' in wb and '大雨・土砂災害・河川氾濫・高潮' in wb and '火の取り扱い' in wb and '金沢地方気象台' in wb and '解除' not in wb.split('出典')[0].replace('注意報を解除', ''), wb)
        check('運行情報：Yahoo!路線情報と JR 西日本', await pg.locator('#ops-box a[href*="transit.yahoo.co.jp/diainfo"]').count() == 1 and await pg.locator('#ops-box a[href*="westjr"]').count() == 1)
        await pg.evaluate("""(()=>{var d=JSON.parse(localStorage.getItem('tabi-shiori:draft'));var t=d.data.trips.filter(function(x){return x.id==='rt000001'})[0];t.members=[{id:'mma1',name:'あや'},{id:'mmb2',name:'けい'}];localStorage.setItem('tabi-shiori:draft',JSON.stringify(d));})()""")
        await pg.reload(); await pg.wait_for_timeout(600)
        await pg.click('#quick-pay'); await pg.wait_for_timeout(150)
        await pg.fill('#qp-amt', '1200'); await pg.click('.dlg .cat-pick__opt:has-text("けい")'); await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(300)
        py = await pg.evaluate("JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips.filter(function(x){return x.id==='rt000001'})[0].payments.map(function(p){return p.title+':'+p.amount+':'+p.payer}).join('|')")
        check('立て替えをすばやく記録（精算の仕組みに入る）', '食事（1\xa0日目）:1200:mmb2' in py, py)
        await pg.click('.today-tools a[href^="#sos-"]'); await pg.wait_for_timeout(500)
        so = await pg.inner_text('.sos')
        check('もしものとき：119・110・近くの病院・ハザードマップ・警報', '119' in so and '110' in so and await pg.locator('.sos a[href*="disaportal.gsi.go.jp"]').count() == 1 and await pg.locator('.sos a[href*="query=%E6%95%91%E6%80%A5%E7%97%85%E9%99%A2"]').count() == 1 and '乾燥注意報' in so, so[:300])

        # 行った場所の地図・次の旅への引き継ぎ・フォトブック
        await pg.evaluate("""(()=>{var d=JSON.parse(localStorage.getItem('tabi-shiori:draft'));d.data.trips.push({id:'past0001',title:'去年の京都',destination:'京都府京都市',start:'2025-11-01',days:2,members:[{id:'mm01',name:'あや'}],
          packing:[{id:'pk01',group:'衣類',name:'上着',done:true,doneBy:{}}],rules:[{id:'ru01',text:'時間を守る'}],record:{days:{'1':{text:'紅葉がきれい',weather:'sunny',photos:[]}},review:'嵐山',next:'朝早く出る'},items:[]});localStorage.setItem('tabi-shiori:draft',JSON.stringify(d));})()""")
        await pg.goto(URL + '#visited'); await pg.reload(); await pg.wait_for_timeout(400)
        vs = await pg.inner_text('.visited')
        check('行った場所の地図：終わった旅の都道府県を数え、これからの旅は別に', '1 / 47' in vs.replace('\n', ' ') and '京都府' in vs and '石川県' in vs and await pg.locator('.vt--went').count() == 1 and await pg.locator('.vt--plan').count() >= 1, vs[:300])
        await pg.goto(URL + '#trip-past0001-record'); await pg.wait_for_timeout(300)
        await pg.click('#carry'); await pg.wait_for_timeout(150)
        await pg.fill('#cr-title', '次の京都'); await pg.fill('#cr-start', '2027-11-01'); await pg.fill('#cr-end', '2027-11-02')
        await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(500)
        nt = await pg.evaluate("(function(){var t=JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips.filter(function(x){return x.title==='次の京都'})[0];return t?[t.members.length,t.packing.length,t.packing[0].done,t.rules.length,t.notes[0].body].join(','):''})()")
        check('次の旅への引き継ぎ（人・持ち物は印を外して・きまり・次に生かすこと）', nt == '1,1,false,1,朝早く出る', nt)
        await pg.goto(URL + '#photobook-past0001'); await pg.wait_for_timeout(400)
        pbn = await pg.locator('.pb-page').count(); pbt = await pg.inner_text('.pb')
        check('フォトブック：表紙・日ごと・ふりかえりのページ', pbn == 3 and '去年の京都' in pbt and '紅葉がきれい' in pbt and '嵐山' in pbt, (pbn, pbt[:200]))
        await pg.click('[data-act=pb-paper][data-paper=a4]'); await pg.wait_for_timeout(200)
        check('フォトブック：A4 に切り替え、ブラウザの印刷でも A4 になる', await pg.locator('.pb--a4').count() == 1 and 'A4' in await pg.evaluate("(document.getElementById('page-style')||{}).textContent||''"))
        await pg.goto(URL + '#trip-past0001-record'); await pg.wait_for_timeout(200)
        check('フォトブックを閉じたら紙の大きさの指定を外す', await pg.evaluate("!document.getElementById('page-style')"))

        # 行き先から探す
        await pg.goto(URL + '#find'); await pg.wait_for_timeout(300)
        check('行き先から探す：候補が並ぶ', await pg.locator('.fcard').count() == 12)
        await pg.click('.fpick:has-text("温泉")'); await pg.wait_for_timeout(150)
        await pg.select_option('#find-month', '12'); await pg.select_option('#find-days', '3'); await pg.select_option('#find-from', '神奈川県'); await pg.wait_for_timeout(600)
        names = await pg.eval_on_selector_all('.fcard__name', 'es=>es.map(e=>e.firstChild.textContent)')
        onall = await pg.eval_on_selector_all('.fcard', 'es=>es.every(e=>[...e.querySelectorAll(".fchip--on")].some(c=>c.textContent==="温泉"))')
        check('テーマで絞り、全部が温泉のある所', onall and len(names) > 5, names)
        c1 = await pg.inner_text('.fcard >> nth=0')
        check('例年の見どころと距離の目安', '例年 12 月' in c1 and '直線' in c1 and 'km' in c1, c1)
        check('写真に作者を出す（自由に使えるものだけ）', '写真：Taro' in c1 and 'CC BY-SA' in c1, c1)
        check('並びの決め方（広告なし）を書く', '掲載料による順位付けはしていません' in await pg.inner_text('.find'))
        await pg.click('.fcard >> nth=0 >> [data-act=find-pick]'); await pg.wait_for_timeout(200)
        dv = await pg.input_value('#t-dest'); tv = await pg.input_value('#t-title')
        check('選ぶと、行き先と日数を入れて旅をつくる', dv == '群馬県草津町' and '2\xa0泊\xa03\xa0日' in tv, (dv, tv))
        await pg.click('.dlg [data-dlg=cancel]'); await pg.wait_for_timeout(100)
        await pg.goto(URL + '#find-rt000001'); await pg.wait_for_timeout(300)
        mv = await pg.input_value('#find-month')
        check('旅から開くと、その旅の時期で探す', mv == '3', mv)
        await pg.click('.fcard >> nth=0 >> [data-act=find-pick]'); await pg.wait_for_timeout(300)
        dd = await pg.evaluate("JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips.filter(function(x){return x.id==='rt000001'})[0].destination")
        check('旅の行き先にする', dd != '石川県金沢市' and '#trip-rt000001-info' in pg.url, (dd, pg.url))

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

if __name__ == "__main__":
    asyncio.run(main())
