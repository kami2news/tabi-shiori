import asyncio, pathlib, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).parent
URL = (ROOT / 'index.html').as_uri()
SHOTS = ROOT / 'shots'; SHOTS.mkdir(exist_ok=True); (ROOT / 'tmp').mkdir(exist_ok=True)

MOCK = """
window.__published = null;
window.__dl = null;
window.claude = { use: async (n) => n === 'artifact' ? { publish: async (html) => { window.__published = html; return { ok: true }; } } : n === 'downloads' ? { save: async (r) => { window.__dl = r; return {status:'saved'}; } } : null };
"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        errors = []
        ctx = await b.new_context(viewport={'width': 1280, 'height': 900})
        await ctx.add_init_script(MOCK)
        pg = await ctx.new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg.goto(URL); await pg.wait_for_timeout(600)
        await pg.screenshot(path=SHOTS / '01_empty.png')
        await pg.click('[data-act=sample]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=SHOTS / '02_schedule.png', full_page=True)
        await pg.click('[data-act=add-item][data-day="2"]'); await pg.wait_for_timeout(200)
        await pg.click('.cat-pick__opt:has(input[value=move])')
        await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS / '03_dialog_error.png')
        await pg.fill('#f-title', 'テスト <b>移動</b>'); await pg.fill('#f-start', '13:15'); await pg.fill('#f-cost', '１，２００')
        await pg.select_option('#f-mode', 'bus')
        await pg.click('.dlg button[type=submit]'); await pg.wait_for_timeout(300)
        print('focused after add:', await pg.evaluate('document.activeElement && document.activeElement.id'))
        await pg.click('#tab-packing'); await pg.wait_for_timeout(200)
        await pg.click('[data-act=pack-preset]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS / '04_packing.png', full_page=True)
        await pg.click('#tab-budget'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS / '05_budget.png', full_page=True)
        await pg.click('#tab-notes'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS / '06_notes.png', full_page=True)
        await pg.click('#tab-info'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS / '07_info.png', full_page=True)
        # 保存（模擬）→ 書き出した HTML を開き直す
        print('save btn:', await pg.inner_text('#bar'))
        await pg.click('[data-act=save]'); await pg.wait_for_timeout(400)
        html = await pg.evaluate('window.__published')
        print('published bytes:', len(html or ''), 'bar after:', await pg.inner_text('#bar'))
        tripid = await pg.evaluate("location.hash.split('-')[1]")
        await pg.goto(URL + '#shiori-' + tripid); await pg.wait_for_timeout(500)
        await pg.screenshot(path=SHOTS / '08_booklet.png', full_page=True)
        await pg.pdf(path=str(SHOTS / 'shiori_A5.pdf'), prefer_css_page_size=True, print_background=True)
        await ctx.close()

        # 公開された HTML を、まっさらなブラウザで開く
        rt = ROOT / 'tmp' / 'roundtrip.html'; rt.write_text(html, encoding='utf8')
        ctx2 = await b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
        pg2 = await ctx2.new_page()
        pg2.on('pageerror', lambda e: errors.append('rt: ' + str(e)))
        await pg2.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg2.goto(rt.as_uri()); await pg2.wait_for_timeout(500)
        await pg2.screenshot(path=SHOTS / '09_mobile_list.png', full_page=True)
        await pg2.click('.trip-li a'); await pg2.wait_for_timeout(300)
        await pg2.screenshot(path=SHOTS / '10_mobile_trip.png', full_page=True)
        await pg2.click('#item-' + await pg2.get_attribute('.km1-li__primary[data-act=edit-item]', 'data-id'))
        await pg2.wait_for_timeout(300)
        await pg2.screenshot(path=SHOTS / '11_mobile_dialog.png')
        await ctx2.close()

        ctx3 = await b.new_context(viewport={'width': 1280, 'height': 900}, color_scheme='dark')
        pg3 = await ctx3.new_page()
        await pg3.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg3.goto(rt.as_uri() + '#trip-' + tripid + '-budget'); await pg3.wait_for_timeout(500)
        await pg3.screenshot(path=SHOTS / '12_dark_budget.png', full_page=True)
        await ctx3.close()
        # 枠の中（claude.ai と同じ状況）で、しおりをファイルに保存
        wrap = ROOT / 'tmp' / 'wrap.html'
        wrap.write_text('<!DOCTYPE html><iframe id=f style="width:1200px;height:850px;border:0" src="' + rt.as_uri() + '#shiori-' + tripid + '"></iframe>')
        ctx4 = await b.new_context(viewport={'width': 1220, 'height': 870})
        await ctx4.add_init_script(MOCK)
        pg4 = await ctx4.new_page()
        await pg4.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg4.goto(wrap.as_uri()); await pg4.wait_for_timeout(1200)
        fr = pg4.frames[1]
        await fr.click('[data-act=bk-save]'); await pg4.wait_for_timeout(300)
        dl = await fr.evaluate('window.__dl')
        print('download:', dl and dl['filename'], dl and len(dl['data']))
        out = ROOT / 'tmp' / 'booklet_file.html'; out.write_text(dl['data'], encoding='utf8')
        pg5 = await ctx4.new_page()
        pg5.on('pageerror', lambda e: errors.append('bk: ' + str(e)))
        await pg5.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg5.goto(out.as_uri()); await pg5.wait_for_timeout(400)
        await pg5.screenshot(path=SHOTS / '13_booklet_file.png')
        await pg5.pdf(path=str(SHOTS / 'file_A5.pdf'), prefer_css_page_size=True, print_background=True)
        await ctx4.close()
        await b.close()
        print('errors:', errors)

asyncio.run(main())
