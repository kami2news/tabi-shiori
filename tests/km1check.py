"""KM1 の検査（KM1 リポジトリの gen/aicheck.py）を、旅のしおりに流す。
  1. アプリの CSS（src/app.css）
  2. 実際に描いた画面（見本の旅で全部の画面を開き、文字と組み方を調べる。KM1 本体の CSS と JS は除く）
使い方: python3 tests/km1check.py [KM1 の場所]   （既定は環境変数 KM1_DIR、なければ ../km1-design-system）
FAIL が 1 つでもあれば失敗にする。理由のある例外は、その行に「km1-allow: コード 理由」と書く。"""
import asyncio, os, pathlib, re, subprocess, sys, tempfile
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
KM1 = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else os.environ.get('KM1_DIR', ROOT.parent / 'km1-design-system'))
CHROME = os.environ.get('CHROME_PATH')
OUT = pathlib.Path(tempfile.mkdtemp(prefix='km1check-'))
HEAD = '<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>check</title>'

def aicheck(path):
    r = subprocess.run([sys.executable, str(KM1 / 'gen' / 'aicheck.py'), str(path)], capture_output=True, text=True)
    return r.stdout + r.stderr

async def snapshots():
    files = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 1280, 'height': 900})
        await pg.route(lambda u: not u.startswith('file:'), lambda r: r.abort())
        url = (ROOT / 'index.html').as_uri()
        await pg.goto(url + '#'); await pg.wait_for_timeout(300)
        views = ['#']
        await pg.click('#hero-sample'); await pg.wait_for_timeout(400)
        sid = await pg.evaluate("location.hash.split('-')[1]")
        views += ['#trip-%s-%s' % (sid, t) for t in ('schedule', 'wish', 'recommend', 'packing', 'budget', 'stay', 'notes', 'record', 'info')]
        views += ['#find', '#find-' + sid, '#today-' + sid, '#sos-' + sid, '#visited', '#photobook-' + sid, '#shiori-' + sid, '#about', '#search']
        for i, v in enumerate(views):
            await pg.goto(url + v); await pg.wait_for_timeout(600 if 'shiori-' in v else 250)
            body = await pg.evaluate("""() => { const c = document.body.cloneNode(true); c.querySelectorAll('script,style,svg symbol').forEach(e => e.remove()); return c.innerHTML; }""")
            f = OUT / ('%02d_%s.html' % (i, re.sub(r'[^a-z]+', '_', v.replace(sid, 'S')).strip('_') or 'top'))
            f.write_text(HEAD + '</head><body>' + body + '</body></html>', encoding='utf8')
            files.append(f)
        # 見せ方を切り替えた画面
        for v, sel, name in (('#trip-%s-schedule' % sid, '[data-view=table]', 'itinerary'), ('#trip-%s-schedule' % sid, '[data-view=map]', 'map'), ('#find', '[data-act=find-mode][data-mode=cal]', 'findcal')):
            await pg.goto(url + v); await pg.wait_for_timeout(250); await pg.click(sel); await pg.wait_for_timeout(300)
            body = await pg.evaluate("""() => { const c = document.body.cloneNode(true); c.querySelectorAll('script,style,svg symbol').forEach(e => e.remove()); return c.innerHTML; }""")
            f = OUT / ('x_%s.html' % name); f.write_text(HEAD + '</head><body>' + body + '</body></html>', encoding='utf8'); files.append(f)
        # 海外の旅（国をアメリカにして、基本情報・出発前にやること・今日のモード・もしものとき）
        await pg.goto(url + '#trip-%s-info' % sid); await pg.wait_for_timeout(250)
        await pg.select_option('#ab-cc', 'US'); await pg.wait_for_timeout(300)
        for v, name in (('#trip-%s-info' % sid, 'abroad_info'), ('#trip-%s-packing' % sid, 'abroad_packing'), ('#trip-%s-budget' % sid, 'abroad_budget'), ('#today-' + sid, 'abroad_today'), ('#sos-' + sid, 'abroad_sos'), ('#shiori-' + sid, 'abroad_shiori')):
            await pg.goto(url + v); await pg.wait_for_timeout(600 if 'shiori' in v else 300)
            body = await pg.evaluate("""() => { const c = document.body.cloneNode(true); c.querySelectorAll('script,style,svg symbol').forEach(e => e.remove()); return c.innerHTML; }""")
            f = OUT / ('y_%s.html' % name); f.write_text(HEAD + '</head><body>' + body + '</body></html>', encoding='utf8'); files.append(f)
        await b.close()
    return files

# 固有名詞の中の数字は、正式な名前のまま書く（数と単位ではない）。ここに挙げたものだけ DIGIT から外す
PROPER = ['21世紀美術館']

def main():
    css = (ROOT / 'src' / 'app.css').read_text(encoding='utf8')
    cf = OUT / 'app_css.html'
    cf.write_text(HEAD + '<style>\n' + css + '\n</style></head><body><main><h1>check</h1></main></body></html>', encoding='utf8')
    reports = [('src/app.css', aicheck(cf))]
    for f in asyncio.run(snapshots()):
        reports.append(('画面 ' + f.stem, aicheck(f)))
    fails = warns = 0; seen = set()
    for name, rep in reports:
        lines = [l for l in rep.splitlines() if re.match(r'(FAIL|WARN) ', l)]
        shown = []
        for l in lines:
            code = l.split()[1]
            # 同じ指摘（コードと中身）は 1 回だけ数える（画面ごとに同じ文言が出るため）
            key = (code, re.sub(r'^\S+\s+\S+\s+\S+:\d+\s+', '', l))
            if code in ('VIEWPORT', 'SPACERAW', 'CENTER', 'PRIMARY') and name != 'src/app.css': continue
            if code == 'DIGIT' and any(p in l for p in PROPER): continue
            if key in seen: continue
            seen.add(key); shown.append(l)
            if l.startswith('FAIL'): fails += 1
            else: warns += 1
        if shown:
            print('== ' + name); [print('  ' + re.sub(r'\S*km1check-[^/]+/', '', l)) for l in shown]
    print('KM1 の検査: FAIL %d / WARN %d（同じ指摘は 1 回だけ数える）' % (fails, warns))
    sys.exit(1 if fails else 0)

main()
