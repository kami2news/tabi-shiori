"""端のケースと往復のテスト。外のサービスは e2e.py と同じ見本の応答に差し替える。
使い方: python3 tests/edge.py"""
import asyncio, json, os, sys, time, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import e2e
from e2e import URL, CHROME, check, fails, errors, route
from playwright.async_api import async_playwright

TABS = ['schedule', 'wish', 'recommend', 'packing', 'budget', 'stay', 'notes', 'record', 'info']
LONG = 'とても長い名前の予定ですが途中に区切りがまったくない文字列' * 3

def big_trip():
    """14 日・1 日 14 件・長い文字の旅（書き出したデータの形）"""
    items = []
    for d in range(1, 15):
        for k in range(14):
            h = 7 + k
            items.append({'id': 'i%d_%d' % (d, k), 'day': d, 'start': '%02d:00' % h, 'end': '%02d:45' % h,
                          'cat': ['sight', 'food', 'activity', 'shop', 'move'][k % 5], 'title': (LONG if k == 3 else '予定 %d-%d' % (d, k)),
                          'place': 'https://example.com/' + 'a' * 80 if k == 4 else '場所%d' % k, 'cost': 1200 * (k % 4), 'costUnit': 'person',
                          'mode': 'train' if k % 5 == 4 else '', 'from': '駅A', 'to': '駅B'})
    t = {'id': 'bigtrip', 'title': LONG, 'destination': '石川県金沢市', 'start': '2027-03-01', 'end': '2027-03-14', 'days': 14,
         'members': [{'id': 'm%d' % i, 'name': 'ながいなまえのひと%d' % i, 'role': '係' * 20} for i in range(8)],
         'items': items, 'packing': [{'id': 'p%d' % i, 'name': LONG[:30] + str(i), 'group': '衣類'} for i in range(40)],
         'wishes': [{'id': 'w1', 'name': LONG, 'note': LONG}], 'stays': [{'id': 's1', 'name': LONG, 'day': 1, 'nights': 13, 'address': LONG}],
         'notes': [{'id': 'n1', 'title': LONG, 'body': (LONG + '\n') * 20}], 'rules': [{'id': 'r1', 'text': LONG}]}
    return {'version': 2, 'trips': [t]}

async def overflow(pg, label):
    w = await pg.evaluate("[document.documentElement.scrollWidth, innerWidth, [...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.right>innerWidth+1&&r.width>0&&getComputedStyle(e).position!=='fixed'&&!e.closest('.km1-tablist,.bk,.tabs-scroll,[data-scroll-x]')}).slice(0,3).map(e=>e.className+':'+Math.round(e.getBoundingClientRect().right))]")
    return w

async def main():
    async with async_playwright() as p:
        b = await (p.chromium.launch(executable_path=CHROME) if CHROME else p.chromium.launch())

        # 1. 狭い画面で横にはみ出さない（見本の旅と、長い文字の旅）
        for width in (320, 390):
            ctx = await b.new_context(viewport={'width': width, 'height': 800}, is_mobile=True, has_touch=True)
            await ctx.route('**/*', route)
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
            await pg.goto(URL); await pg.wait_for_timeout(300)
            await pg.click('#hero-sample'); await pg.wait_for_timeout(400)
            sid = await pg.evaluate("location.hash.split('-')[1]")
            await pg.evaluate("localStorage.setItem('tabi-shiori-big', '1')")
            bad = []
            for tid in (sid,):
                for t in TABS:
                    await pg.goto(URL + '#trip-%s-%s' % (tid, t)); await pg.wait_for_timeout(1200 if t in ('wish', 'recommend') else 250)
                    o = await overflow(pg, t)
                    if o[0] > o[1] + 1 or o[2]: bad.append((t, o))
            for h in ('#', '#about', '#find', '#find-' + sid, '#today-' + sid, '#sos-' + sid, '#visited', '#photobook-' + sid, '#shiori-' + sid):
                await pg.goto(URL + h); await pg.wait_for_timeout(600)
                o = await overflow(pg, h)
                if o[0] > o[1] + 1: bad.append((h, o))
            check('幅 %d px：見本の旅で横にはみ出さない' % width, not bad, bad)
            await ctx.close()

        # 2. 長い旅（14 日・196 件・長い文字）を読み込み、表示の速さと、はみ出しを見る
        ctx = await b.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True, has_touch=True)
        await ctx.route('**/*', route)
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(300)
        await pg.locator('[data-act="import"]:visible').first.click() if await pg.locator('[data-act="import"]:visible').count() else None
        if not await pg.locator('#i-json').count():
            await pg.goto(URL + '#'); await pg.wait_for_timeout(200)
            await pg.evaluate("document.querySelector('[data-act=import]').click()"); await pg.wait_for_timeout(200)
        await pg.fill('#i-json', json.dumps(big_trip(), ensure_ascii=False))
        await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(500)
        tid = await pg.evaluate("JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips.slice(-1)[0].id")
        t0 = time.time(); await pg.goto(URL + '#trip-%s-schedule' % tid); await pg.wait_for_selector('#sec-day-14'); dt = time.time() - t0
        check('長い旅：日程が 1.5 秒以内に出る（%.2f 秒）' % dt, dt < 1.5, dt)
        n = await pg.locator('.etl-main').count()
        check('長い旅：196 件の予定がすべて出る', n >= 196, n)
        bad = []
        for t in TABS:
            await pg.goto(URL + '#trip-%s-%s' % (tid, t)); await pg.wait_for_timeout(300)
            o = await overflow(pg, t)
            if o[0] > o[1] + 1 or o[2]: bad.append((t, o))
        check('長い旅：長い文字でも横にはみ出さない', not bad, bad)
        t0 = time.time(); await pg.goto(URL + '#shiori-' + tid); await pg.wait_for_selector('#bk .pg'); await pg.wait_for_timeout(100); dt = time.time() - t0
        pages = await pg.locator('#bk .pg').count()
        check('長い旅：しおりを 4 秒以内に割り付ける（%.2f 秒・%d ページ）' % (dt, pages), dt < 4 and pages > 20, (dt, pages))
        tall = await pg.locator('#bk .blk--tall').count()
        if tall: print('tall:', await pg.eval_on_selector_all('#bk .blk--tall', "es=>es.map(e=>e.closest('.pg').querySelector('.pg__head').innerText+' / '+e.innerHTML.slice(0,90)+' h='+e.offsetHeight)"))
        check('長い旅：ページからあふれる塊がない', tall == 0, tall)
        await pg.click('[data-paper="book"]'); await pg.wait_for_timeout(800)
        bp = await pg.locator('#bk .pg').count()
        check('冊子（A4 に 2 面）：ページ数が 4 の倍数', bp % 4 == 0, bp)
        await ctx.close()

        # 3. 書き出し → 別の端末で読み込み → 同じ中身
        ctx = await b.new_context(viewport={'width': 1280, 'height': 900}); await ctx.route('**/*', route)
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(300)
        await pg.click('#hero-sample'); await pg.wait_for_timeout(400)
        before = await pg.evaluate("JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips[0]")
        await pg.goto(URL + '#'); await pg.wait_for_timeout(200)
        await pg.click('[data-act="export"]'); await pg.wait_for_timeout(300)
        exported = await pg.input_value('#x-json')
        ctx2 = await b.new_context(viewport={'width': 1280, 'height': 900}); await ctx2.route('**/*', route)
        pg2 = await ctx2.new_page(); pg2.on('pageerror', lambda e: errors.append(str(e)))
        await pg2.goto(URL); await pg2.wait_for_timeout(300)
        await pg2.evaluate("document.querySelector('[data-act=import]').click()"); await pg2.wait_for_timeout(200)
        await pg2.fill('#i-json', exported); await pg2.click('.dlg button[type=submit]'); await pg2.wait_for_timeout(400)
        after = await pg2.evaluate("JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips[0]")
        keys = ['title', 'destination', 'start', 'days', 'items', 'packing', 'stays', 'members', 'rules', 'wishes', 'notes', 'budget']
        diff = [k for k in keys if json.dumps(before.get(k), sort_keys=True) != json.dumps(after.get(k), sort_keys=True)]
        check('書き出し → 読み込みで中身が同じ', not diff, diff)
        await ctx2.close()

        # 4. 共有リンク：開くと同じ旅が見え、予約番号は入らない
        await pg.goto(URL + '#trip-%s-stay' % before['id']); await pg.wait_for_timeout(300)
        await pg.evaluate("""(()=>{var d=JSON.parse(localStorage.getItem('tabi-shiori:draft'));d.data.trips[0].stays[0].bookNo='ZX-998877';d.data.trips[0].stays[0].book='done';localStorage.setItem('tabi-shiori:draft',JSON.stringify(d));})()""")
        await pg.reload(); await pg.wait_for_timeout(400)
        await pg.click('#share-open'); await pg.wait_for_timeout(300)
        await pg.wait_for_function("document.querySelector('#share-url') && /#s=|share/.test(document.querySelector('#share-url').value)", timeout=5000)
        link = await pg.input_value('#share-url')
        ctx3 = await b.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True); await ctx3.route('**/*', route)
        pg3 = await ctx3.new_page(); pg3.on('pageerror', lambda e: errors.append(str(e)))
        local = URL + link[link.index('#'):]
        await pg3.goto(local); await pg3.wait_for_timeout(1200)
        body = await pg3.inner_text('body')
        check('共有リンク：開くと旅の中身が見える', '金沢 2\xa0泊\xa03\xa0日' in body and '兼六園' in body, body[:300])
        check('共有リンク：予約番号は入らない', 'ZX-998877' not in body and 'ZX-998877' not in json.dumps(await pg3.evaluate("location.hash")), '')
        await ctx3.close()

        # 5. 文字は文字として出す（タグを書いても動かない）
        await pg.goto(URL + '#trip-%s-schedule' % before['id']); await pg.wait_for_timeout(300)
        await pg.fill('#quick-1', '<img src=x onerror="window.__xss=1"> 21:00 夜の散歩'); await pg.press('#quick-1', 'Enter'); await pg.wait_for_timeout(300)
        await pg.goto(URL + '#shiori-' + before['id']); await pg.wait_for_timeout(1200)
        xss = await pg.evaluate("window.__xss || document.querySelectorAll('img[src=x]').length")
        check('文字に書いたタグは動かない（画面・しおり）', not xss, xss)

        # 6. 旅を消しても「元に戻す」で戻る
        await pg.goto(URL + '#trip-%s-info' % before['id']); await pg.wait_for_timeout(300)
        dlg = await pg.evaluate("(document.querySelector('dialog[open] #dlg-title')||{}).textContent")
        if dlg: print('open dialog:', dlg)
        await pg.click('[data-act="del-trip"]'); await pg.wait_for_timeout(200)
        await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(300)
        n0 = await pg.evaluate("JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips.length")
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(300)
        n1 = await pg.evaluate("JSON.parse(localStorage.getItem('tabi-shiori:draft')).data.trips.length")
        check('旅を消しても Ctrl+Z で戻る', n0 == 0 and n1 == 1, (n0, n1))
        await ctx.close()
        await b.close()
    check('画面のエラーなし', not errors, errors)
    print('failed:', len(fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
