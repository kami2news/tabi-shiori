"""アクセシビリティの点検（axe-core、WCAG 2.2 A/AA）。主な画面を順に開いて違反を数える。
使い方: python3 tests/a11y.py <axe.min.js のパス>"""
import asyncio, pathlib, sys, json, os
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
AXE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'node_modules/axe-core/axe.min.js').read_text()
CHROME = os.environ.get('CHROME_PATH')
VIEWS = ['', 'schedule', 'wish', 'recommend', 'packing', 'budget', 'stay', 'notes', 'record', 'info']
async def scan(pg, name, out):
    await pg.add_script_tag(content=AXE)
    r = await pg.evaluate("axe.run(document, {runOnly:{type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})")
    for v in r['violations']:
        out.append((name, v['id'], v['impact'], len(v['nodes']), v['help'], v['nodes'][0]['target'][0] if v['nodes'] else ''))
async def main():
    out = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch()
        for theme in ['light', 'dark']:
            ctx = await b.new_context(viewport={'width':1280,'height':900}, color_scheme=theme)
            pg = await ctx.new_page()
            await ctx.route(lambda u: not u.startswith('file:'), lambda r: r.abort())
            await pg.goto((ROOT/'index.html').as_uri()); await pg.wait_for_timeout(300)
            await scan(pg, theme + ':welcome', out)
            await pg.click('#hero-sample'); await pg.wait_for_timeout(300)
            tid = await pg.evaluate("location.hash.split('-')[1]")
            for v in VIEWS[1:]:
                await pg.goto((ROOT/'index.html').as_uri() + '#trip-%s-%s' % (tid, v)); await pg.wait_for_timeout(300)
                await scan(pg, theme + ':' + v, out)
            # 地図（位置を入れた見本で、印と線が出た状態を見る）
            await pg.evaluate("""(()=>{var d=JSON.parse(localStorage.getItem('tabi-shiori:draft'));d.data.trips[0].items.forEach(function(x,i){if(x.cat!=='move'){x.lat=36.56+i*0.002;x.lng=136.65+i*0.002;x.geoQ=x.place||x.title;}});localStorage.setItem('tabi-shiori:draft',JSON.stringify(d));})()""")
            await pg.goto((ROOT/'index.html').as_uri() + '#trip-%s-schedule' % tid); await pg.reload(); await pg.wait_for_timeout(300)
            await pg.click('[data-act="sched-view"][data-view="map"]'); await pg.wait_for_timeout(400)
            await scan(pg, theme + ':map', out)
            await pg.click('[data-act="sched-view"][data-view="table"]'); await pg.wait_for_timeout(300)
            await scan(pg, theme + ':itinerary', out)
            await pg.goto((ROOT/'index.html').as_uri() + '#shiori-' + tid); await pg.wait_for_timeout(1200)
            await scan(pg, theme + ':booklet', out)
            for v2 in ('today', 'sos', 'photobook'):
                await pg.goto((ROOT/'index.html').as_uri() + '#%s-%s' % (v2, tid)); await pg.wait_for_timeout(400)
                await scan(pg, theme + ':' + v2, out)
            await pg.goto((ROOT/'index.html').as_uri() + '#visited'); await pg.wait_for_timeout(300)
            await scan(pg, theme + ':visited', out)
            await pg.goto((ROOT/'index.html').as_uri() + '#about'); await pg.wait_for_timeout(300)
            await scan(pg, theme + ':about', out)
            await pg.goto((ROOT/'index.html').as_uri() + '#find'); await pg.wait_for_timeout(300)
            await pg.click('.fpick:has-text("温泉")'); await pg.select_option('#find-month', '4'); await pg.select_option('#find-from', '東京都'); await pg.wait_for_timeout(300)
            await scan(pg, theme + ':find', out)
            await pg.click('[data-act=find-mode][data-mode=cal]'); await pg.wait_for_timeout(200)
            await scan(pg, theme + ':find-cal', out)
            import base64
            vp = {"app": "tabi-shiori", "vote": 1, "p": {"id": "pollabcd", "title": "金沢 2泊3日", "dest": "石川県金沢市", "dates": [{"id": "d1", "s": "2027-03-20", "n": 3}, {"id": "d2", "s": "2027-04-03", "n": 3}], "wishes": [{"id": "w1", "n": "兼六園"}]}}
            code = 'j' + base64.urlsafe_b64encode(json.dumps(vp, ensure_ascii=False).encode()).decode().rstrip('=')
            await pg.goto((ROOT/'index.html').as_uri() + '#vote=' + code); await pg.wait_for_timeout(400)
            await scan(pg, theme + ':vote', out)
            await ctx.close()
    for o in out: print('\t'.join(map(str, o)))
    print('violations:', len(out))
    sys.exit(1 if out else 0)
asyncio.run(main())
