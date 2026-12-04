"""時刻に関わる動きのテスト。ブラウザの時計を決まった日時に固定して、旅の当日の「今日のモード」を確かめる。
使い方: python3 tests/clock.py   （CHROME_PATH があればそのブラウザを使う）"""
import asyncio, pathlib, datetime, os, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
CHROME = os.environ.get('CHROME_PATH')
JST = datetime.timezone(datetime.timedelta(hours=9))
fails = []
def check(name, ok, got=''):
    print(('ok   ' if ok else 'FAIL ') + name + ('' if ok else '  -> ' + str(got)[:300]))
    if not ok: fails.append(name)
TRIP = {'id': 'tday0001', 'title': '当日テスト', 'destination': '石川県金沢市', 'start': '2027-03-20', 'days': 3, 'meet': {'place': '東京駅', 'time': '07:30'}, 'disband': {'place': '', 'time': ''},
        'items': [{'id': 'ta01', 'day': 2, 'cat': 'sight', 'title': '朝の散歩', 'place': '兼六園', 'start': '09:00', 'end': '10:00'},
                  {'id': 'ta02', 'day': 2, 'cat': 'food', 'title': '昼食', 'place': '近江町市場', 'start': '13:00', 'end': '14:00'},
                  {'id': 'ta03', 'day': 2, 'cat': 'sight', 'title': '21世紀美術館', 'place': '金沢21世紀美術館', 'start': '15:00', 'end': '16:30'},
                  {'id': 'ta04', 'day': 2, 'cat': 'food', 'title': '夕食', 'start': '18:00'}],
        'stays': [{'id': 'ts01', 'name': 'ホテル金沢', 'day': 1, 'nights': 2, 'checkin': '15:00', 'phone': '076-000-0000'}]}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 900}, timezone_id='Asia/Tokyo', is_mobile=True)
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await ctx.route(lambda u: not u.startswith('file:'), lambda r: r.abort())
        await pg.clock.install(time=datetime.datetime(2027, 3, 21, 13, 30, tzinfo=JST))
        await pg.goto(URL + '#'); await pg.wait_for_timeout(300)
        rev = await pg.evaluate("JSON.parse(document.querySelector('script[type=\"application/json\"]').textContent).rev")
        await pg.evaluate("(x)=>localStorage.setItem('tabi-shiori:draft',JSON.stringify({baseRev:x[0],dirty:true,data:{version:2,trips:[x[1]]}}))", [rev, TRIP])
        await pg.reload(); await pg.wait_for_timeout(400)
        side = await pg.inner_text('.today-card')
        check('旅行中は一覧に「旅行中 · 2日目」と今日のモードへの入口', '旅行中' in side and '2\xa0日目' in side and await pg.get_attribute('.today-card', 'href') == '#today-tday0001', side)
        await pg.click('.today-card'); await pg.wait_for_timeout(500)
        check('当日は今日の日を開く（見本の注意は出さない）', '2\xa0日目' in await pg.inner_text('.today__head') and await pg.locator('.today__note').count() == 0)
        check('いまの予定', '昼食' in await pg.inner_text('.today__now'))
        nx = await pg.inner_text('.next-card')
        check('次の予定と、あと何分', '21世紀美術館' in nx and await pg.inner_text('.next-card__until') == 'あと 1 時間 30 分', nx)
        rows = await pg.eval_on_selector_all('.today-list__row', 'es=>es.map(e=>e.className)')
        check('終わった予定・いまの予定の印', 'is-past' in rows[0] and 'is-now' in rows[1] and 'is-past' not in rows[2], rows)
        check('今夜の宿と電話', 'ホテル金沢' in await pg.inner_text('.today-stay') and await pg.locator('a[href="tel:0760000000"]').count() == 1)
        await pg.evaluate("document.activeElement && document.activeElement.blur()")
        await pg.clock.run_for(61000); await pg.wait_for_timeout(200)
        check('1 分たつと、あと何分が新しくなる', await pg.inner_text('.next-card__until') == 'あと 1 時間 29 分', await pg.inner_text('.next-card__until'))
        await pg.focus('#quick-pay'); await pg.clock.run_for(61000); await pg.wait_for_timeout(200)
        check('操作中は描き直さず、フォーカスを奪わない', await pg.evaluate("document.activeElement && document.activeElement.id") == 'quick-pay')
        await pg.clock.set_system_time(datetime.datetime(2027, 3, 21, 16, 45, tzinfo=JST)); await pg.reload(); await pg.wait_for_timeout(300)
        check('終わりの時刻を過ぎた予定は「いま」にしない', await pg.locator('.today__now').count() == 0 and '夕食' in await pg.inner_text('.next-card'))
        await pg.clock.set_system_time(datetime.datetime(2027, 3, 21, 20, 0, tzinfo=JST)); await pg.reload(); await pg.wait_for_timeout(300)
        td = await pg.inner_text('.today')
        check('予定が終わったら、あとはないことと今夜の宿', 'あとはありません' in td and '今夜は「ホテル金沢」' in td and await pg.locator('.next-card').count() == 0, td[:300])
        await pg.clock.set_system_time(datetime.datetime(2027, 3, 25, 9, 0, tzinfo=JST)); await pg.reload(); await pg.wait_for_timeout(300)
        check('旅が終わったら「旅行中」を出さない', await pg.locator('.today-card').count() == 0)
        check('画面のエラーなし', not errs, errs)
        await b.close()
    print('failed:', len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
