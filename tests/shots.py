"""KM1 の目の確認（AGENTS.md 7 章）のための撮影。
見本の旅で主な画面を開き、320・375・768・1280 px のライトと、375・1280 px のダークで撮る。
あわせて、横のはみ出しと JS のエラーを調べ、あれば終了コード 1。
使い方: python3 tests/shots.py [出力フォルダ]   （既定は /tmp/tabi-shots）
撮った画像は、画面ごとに 6 枚を並べた 1 枚（sheet-<画面>.png）にもまとめる（Pillow があれば）。"""
import asyncio, os, pathlib, re, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/tabi-shots'); OUT.mkdir(parents=True, exist_ok=True)
CHROME = os.environ.get('CHROME_PATH')
SHOTS = [(320, 'light', True), (375, 'light', True), (768, 'light', False), (1280, 'light', False), (375, 'dark', True), (1280, 'dark', False)]
MAX_H = 2400   # 長い画面は上から 2400 px まで

async def main():
    bad = []; names = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch()
        for w, theme, touch in SHOTS:
            ctx = await b.new_context(viewport={'width': w, 'height': 800}, has_touch=touch, is_mobile=touch, color_scheme=theme)
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.route(lambda u: not u.startswith('file:'), lambda r: r.abort())
            url = (ROOT / 'index.html').as_uri()
            await pg.goto(url + '#'); await pg.wait_for_timeout(300)
            views = [('top', '#', None)]
            await pg.click('#hero-sample'); await pg.wait_for_timeout(400)
            sid = await pg.evaluate("location.hash.split('-')[1]")
            for t in ('schedule', 'wish', 'budget', 'stay', 'packing'):
                views.append((t, '#trip-%s-%s' % (sid, t), None))
            views += [('itinerary', '#trip-%s-schedule' % sid, '[data-view=table]'), ('map', '#trip-%s-schedule' % sid, '[data-view=map]'),
                      ('find', '#find', None), ('findcal', '#find', '[data-act=find-mode][data-mode=cal]'),
                      ('today', '#today-' + sid, None), ('visited', '#visited', None), ('shiori', '#shiori-' + sid, None)]
            views += [('abroad', '#trip-%s-info' % sid, 'US'), ('abroad-today', '#today-' + sid, None)]
            for name, v, sel in views:
                await pg.goto(url + v); await pg.wait_for_timeout(300)
                if sel == 'US': await pg.select_option('#ab-cc', 'US'); await pg.wait_for_timeout(400)
                elif sel: await pg.click(sel); await pg.wait_for_timeout(300)
                if name == 'shiori': await pg.wait_for_timeout(600)
                over = await pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
                if over > 0: bad.append('%s %d %s: 横に %d px はみ出し' % (name, w, theme, over))
                h = min(MAX_H, await pg.evaluate('document.documentElement.scrollHeight'))
                f = OUT / ('%s-%d-%s.png' % (name, w, theme))
                await pg.screenshot(path=str(f), full_page=True, clip={'x': 0, 'y': 0, 'width': w, 'height': h})
                if name not in names: names.append(name)
            for e in errs: bad.append('%d %s JS: %s' % (w, theme, e))
            await ctx.close()
        await b.close()
    try:
        from PIL import Image
        for n in names:
            ims = [Image.open(OUT / ('%s-%d-%s.png' % (n, w, t))) for w, t, _ in SHOTS]
            H = 1400; sc = [min(1.0, H / im.height) for im in ims]
            ims = [im.resize((max(1, int(im.width * s)), max(1, int(im.height * s)))) for im, s in zip(ims, sc)]
            sheet = Image.new('RGB', (sum(im.width for im in ims) + 16 * (len(ims) - 1), max(im.height for im in ims)), (128, 128, 128))
            x = 0
            for im in ims: sheet.paste(im, (x, 0)); x += im.width + 16
            sheet.save(OUT / ('sheet-%s.png' % n))
    except ImportError:
        pass
    for l in bad: print('NG ' + l)
    print('撮影: %d 画面 × %d 通り → %s / 問題 %d 件' % (len(names), len(SHOTS), OUT, len(bad)))
    sys.exit(1 if bad else 0)

asyncio.run(main())
