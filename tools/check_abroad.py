"""海外の旅の情報が古くなっていないかを調べる（GitHub Actions で毎週動かす。手でも動かせる）。

調べること：
 1. 入国の手続きの公式サイトが開けるか（404 や名前が引けないものを知らせる）
 2. 免除などの期限（K-ETA・中国のビザ免除など）が 60 日以内に来るか、もう過ぎたか
 3. 外務省 海外安全ホームページ「安全対策基礎データ」の「査証、出入国審査」の文が、前回から変わった国
    （表に載せている国だけ。前回の文は tools/abroad_watch.json に残す）
 4. すべての国・地域の表（src/44-abroad-data.js）を作り直して、変わったか（tools/gen_countries.py）
 5. 入国の手続きを最後に確かめた日（ABROAD_CHECKED）から 180 日を過ぎたか

使い方: python3 tools/check_abroad.py [--report report.md] [--no-regen]
 知らせることがあれば report.md に書く（なければ空）。watch の JSON と表は書き換えるので、変わったら見直してから取り込む。"""
import argparse, concurrent.futures as cf, datetime, difflib, hashlib, html, json, pathlib, re, subprocess, sys, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
WATCH = ROOT / 'tools' / 'abroad_watch.json'
UA = {'User-Agent': 'Mozilla/5.0 (tabi-shiori abroad-watch; +https://github.com/kami2news/tabi-shiori)'}
JST = datetime.timezone(datetime.timedelta(hours=9))

def tables():
    """src/44-abroad.js と src/44-abroad-data.js から、表（ENT・COUNTRY・MOFA_ALL・ABROAD_CHECKED）を取り出す"""
    js = (ROOT / 'src' / '44-abroad-data.js').read_text(encoding='utf8') + (ROOT / 'src' / '44-abroad.js').read_text(encoding='utf8').split('var ccMemo')[0]
    code = 'global.window={};global.document={addEventListener(){}};' + js + ';console.log(JSON.stringify({ENT, COUNTRY, MOFA_ALL, ABROAD_CHECKED}))'
    out = subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout
    return json.loads(out)

def fetch(u, timeout=40):
    req = urllib.request.Request(u, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, r.read()

def check_url(u):
    try:
        st, _ = fetch(u)
        return u, st, ''
    except urllib.error.HTTPError as e:
        return u, e.code, ''
    except Exception as e:   # 名前が引けない・つながらない。サイトによっては Python からだけ切られるので curl でも試す
        try:
            st = subprocess.run(['curl', '-s', '-o', '/dev/null', '-L', '-m', '40', '-A', UA['User-Agent'], '-w', '%{http_code}', u], capture_output=True, text=True).stdout.strip()
            if st and st != '000': return u, int(st), ''
        except Exception: pass
        return u, 0, type(e).__name__

def mofa_section(cd):
    """海外安全ホームページの「安全対策基礎データ」から「査証、出入国審査」の文だけを取り出す"""
    _, b = fetch('https://www.anzen.mofa.go.jp/info/pcsafetymeasure_%03d.html' % cd)
    s = b.decode('utf8', 'ignore')
    i, j = s.find('id="menu_2"'), s.find('id="menu_3"')
    if i < 0: return ''
    seg = re.sub(r'<script.*?</script>|<style.*?</style>', '', s[i:j if j > i else None], flags=re.S)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', seg))
    return ' '.join(t.split()).replace('id="menu_2" class="accordion">', '').strip()

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--report', default=''); ap.add_argument('--no-regen', action='store_true')
    a = ap.parse_args()
    T = tables(); today = datetime.datetime.now(JST).date(); rep = []

    # 1. 公式サイト
    urls = set()
    for e in T['ENT'].values():
        urls.add(e['u'])
        if e.get('afterU'): urls.add(e['afterU'])
        for m in e.get('more', []): urls.add(m[1])
    with cf.ThreadPoolExecutor(8) as ex: res = list(ex.map(check_url, sorted(urls)))
    # 403・405・429 などはロボットよけのことが多いので、開けないとは言わない
    bad = [r for r in res if r[1] in (0, 404, 410) or r[1] >= 500]
    if bad:
        rep.append('## 開けない公式サイト\n' + '\n'.join('- %s（%s）' % (u, st or err) for u, st, err in bad) + '\n')

    # 2. 期限
    soon = []
    for k, e in T['ENT'].items():
        if not e.get('until'): continue
        d = datetime.date.fromisoformat(e['until']); left = (d - today).days
        if left < 0: soon.append('- %s：期限 %s を過ぎました（%s）' % (k, e['until'], e['t']))
        elif left <= 60: soon.append('- %s：期限 %s まであと %d 日（%s）。延長の発表を確かめる' % (k, e['until'], left, e['t']))
    if soon: rep.append('## 期限が近い・過ぎた手続き\n' + '\n'.join(soon) + '\n')

    # 3. 外務省の「査証、出入国審査」
    by_m = {r[0]: r for r in T['MOFA_ALL']}
    targets = {}
    for cc, c in T['COUNTRY'].items():
        r = by_m.get(c.get('m'))
        if r: targets[cc] = (r[1], c['n'])
    if 'US' in T['COUNTRY'] and '1808' in by_m: targets['US-HI'] = (by_m['1808'][1], 'アメリカ合衆国（ハワイ）')
    old = json.loads(WATCH.read_text(encoding='utf8')) if WATCH.exists() else {}
    new, changed, failed = {}, [], []
    def one(item):
        cc, (cd, n) = item
        try: return cc, cd, n, mofa_section(cd), ''
        except Exception as e: return cc, cd, n, None, type(e).__name__
    with cf.ThreadPoolExecutor(4) as ex: got = list(ex.map(one, sorted(targets.items())))
    for cc, cd, n, text, err in got:
        if text is None or not text:
            failed.append('- %s（%s）：読めませんでした %s' % (n, cc, err)); new[cc] = old.get(cc, {}); continue
        h = hashlib.sha256(text.encode('utf8')).hexdigest()[:16]
        prev = old.get(cc)
        new[cc] = {'cd': cd, 'name': n, 'hash': h, 'text': text, 'seen': prev['seen'] if prev and prev.get('hash') == h else today.isoformat()}
        if prev and prev.get('hash') and prev['hash'] != h:
            a_s = re.split(r'(?<=。)', prev.get('text', '')); b_s = re.split(r'(?<=。)', text)
            diff = [l for l in difflib.unified_diff(a_s, b_s, lineterm='', n=0) if l[:1] in '+-' and not l.startswith(('+++', '---'))][:12]
            changed.append('### %s（%s）\nhttps://www.anzen.mofa.go.jp/info/pcsafetymeasure_%03d.html#menu_2\n```diff\n%s\n```' % (n, cc, cd, '\n'.join(diff)))
    WATCH.write_text(json.dumps(new, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf8')
    if changed: rep.append('## 外務省の「査証、出入国審査」が変わった国\n入国の手続き（src/44-abroad.js の ENT）を見直す。\n\n' + '\n\n'.join(changed) + '\n')
    if failed: rep.append('## 外務省のページを読めなかった国\n' + '\n'.join(failed) + '\n')

    # 4. すべての国・地域の表
    if not a.no_regen:
        before = (ROOT / 'src' / '44-abroad-data.js').read_text(encoding='utf8')
        r = subprocess.run([sys.executable, str(ROOT / 'tools' / 'gen_countries.py')], capture_output=True, text=True)
        if r.returncode: rep.append('## 国・地域の表を作り直せませんでした\n```\n%s\n```\n' % (r.stdout + r.stderr)[-1500:])
        else:
            after = (ROOT / 'src' / '44-abroad-data.js').read_text(encoding='utf8')
            strip = lambda s: re.sub(r'（\d{4}-\d{2}-\d{2} 取得）', '', s)
            if strip(before) != strip(after): rep.append('## 国・地域の表（src/44-abroad-data.js）が変わりました\n外務省の国の一覧・通貨・コンセントのどれかが変わりました。差分を見て、build.py で作り直して取り込む。\n')
            else: (ROOT / 'src' / '44-abroad-data.js').write_text(before, encoding='utf8')   # 日付だけの違いは戻す

    # 5. 確かめた日
    chk = datetime.date.fromisoformat(T['ABROAD_CHECKED']); age = (today - chk).days
    if age > 180: rep.append('## 入国の手続きを確かめてから %d 日たちました\nABROAD_CHECKED（%s）。表の国を一通り確かめて、日付を直す。\n' % (age, T['ABROAD_CHECKED']))

    text = ('# 海外の旅の情報の見直し（%s）\n\n' % today.isoformat() + '\n'.join(rep)) if rep else ''
    if a.report: pathlib.Path(a.report).write_text(text, encoding='utf8')
    print(text or '知らせることはありません（公式サイト %d 件・外務省のページ %d 国を確かめました）' % (len(urls), len(targets)))

if __name__ == '__main__':
    main()
