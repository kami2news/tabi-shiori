"""src/44-abroad-data.js（すべての国・地域の基本の表）を作り直す。
元：外務省 海外安全情報オープンデータの国コード一覧（country.xlsx）と国別 XML の国番号、
    ISO の国名（Node の Intl.DisplayNames）、通貨（Babel = CLDR）、時間帯（pytz）、
    コンセントの形と電圧（Wikipedia「Mains electricity by country」の IEC World Plugs の注記）。
使い方: pip install openpyxl babel pytz pycountry && python3 tools/gen_countries.py
（ネットにつなぐ。名前で ISO に結べない国は FIX に手で足す）"""
import concurrent.futures as cf, datetime, io, json, pathlib, re, subprocess, unicodedata, urllib.request
import openpyxl, pycountry, pytz
from babel.numbers import get_territory_currencies

ROOT = pathlib.Path(__file__).resolve().parent.parent
def get(u, rng=None):
    req = urllib.request.Request(u, headers={'User-Agent': 'tabi-shiori-gen (github.com/kami2news/tabi-shiori)', **({'Range': rng} if rng else {})})
    return urllib.request.urlopen(req, timeout=60).read()

FIX = {'0082':'KR','0086':'CN','0095':'MM','0852':'HK','0853':'MO','0061':'AU','0685':'WS','0687':'NC','1001':'MP','1002':'GU','1684':'AS','9689':'PF','1000':'US','1808':'US',
       '0869':'KN','0044':'GB','0357':'CY','0995':'GE','9381':'XK','0970':'PS','0242':'CG','0243':'CD','0809':'DO','0767':'DM'}
CAP = {'RU':'Europe/Moscow','KZ':'Asia/Almaty','CL':'America/Santiago','AR':'America/Argentina/Buenos_Aires','EC':'America/Guayaquil','CD':'Africa/Kinshasa','PF':'Pacific/Tahiti',
       'UA':'Europe/Kyiv','DE':'Europe/Berlin','CY':'Asia/Nicosia','PG':'Pacific/Port_Moresby','DK':'Europe/Copenhagen','NL':'Europe/Amsterdam','PT':'Europe/Lisbon','MY':'Asia/Kuala_Lumpur',
       'UZ':'Asia/Tashkent','CN':'Asia/Shanghai','MN':'Asia/Ulaanbaatar','KI':'Pacific/Tarawa','FM':'Pacific/Pohnpei','MH':'Pacific/Majuro','ES':'Europe/Madrid','NZ':'Pacific/Auckland',
       'CA':'America/Toronto','US':'America/New_York','AU':'Australia/Sydney','BR':'America/Sao_Paulo','MX':'America/Mexico_City','ID':'Asia/Jakarta','GL':'America/Nuuk','KH':'Asia/Phnom_Penh',
       'PS':'Asia/Hebron','XK':'Europe/Belgrade'}
ALIAS = {'GE':'ジョージア(?!州)','DM':'ドミニカ国','DO':'ドミニカ共和国','CG':'コンゴ共和国','CD':'コンゴ民主共和国','WS':'サモア独立国','AS':'米領サモア|サモア（米領）'}

def main():
    ws = openpyxl.load_workbook(io.BytesIO(get('https://www.ezairyu.mofa.go.jp/html/opendata/support/country.xlsx'))).active
    rows = [(r[3], r[4]) for r in ws.iter_rows(min_row=5, values_only=True) if r[3]]
    def cd(code):
        m = re.search(r'countryCd="(\d+)"', get('https://www.ezairyu.mofa.go.jp/opendata/country/%sL.xml' % code, 'bytes=0-700').decode('utf8', 'ignore'))
        return int(m.group(1))
    with cf.ThreadPoolExecutor(6) as ex: cds = list(ex.map(cd, [r[0] for r in rows]))
    iso_ja = json.loads(subprocess.run(['node', '-e', "const d=new Intl.DisplayNames(['ja'],{type:'region'}),o={},A='ABCDEFGHIJKLMNOPQRSTUVWXYZ';for(const a of A)for(const b of A){try{const n=d.of(a+b);if(n&&n!==a+b)o[a+b]=n}catch(e){}}console.log(JSON.stringify(o))"], capture_output=True, text=True).stdout)
    norm = lambda s: unicodedata.normalize('NFKC', s).replace('・', '').replace(' ', '').replace('共和国', '').replace('王国', '').replace('連邦', '').replace('国', '')
    valid = {c.alpha_2 for c in pycountry.countries}
    inv = {}
    for k, v in iso_ja.items():
        if k in valid: inv.setdefault(norm(v), k)
    mains = get('https://en.wikipedia.org/w/index.php?title=Mains_electricity_by_country&action=raw').decode('utf8')
    plugs = {}
    for m in re.finditer(r'\{\{sfn\|IEC\|2020\|loc=([^}]*)\}\}', mains):
        mm = re.match(r'(.+?)\s*\((?:type|types)\s+([A-O](?:(?:,\s*|\s+and\s+|,\s*and\s+)[A-O])*)(?:,\s*(\d{3})(?:/\d+)?\s*V)?', m.group(1))
        if not mm: continue
        try: c = pycountry.countries.lookup(re.sub(r'^.*?:\s*', '', mm.group(1).strip()))
        except LookupError:
            try: c = pycountry.countries.search_fuzzy(mm.group(1).strip())[0]
            except Exception: continue
        plugs.setdefault(c.alpha_2, ('・'.join(re.findall(r'[A-O]', mm.group(2))), mm.group(3) or ''))
    out, miss = [], []
    for (code, name), c in zip(rows, cds):
        iso = FIX.get(code) or inv.get(norm(name))
        if not iso: miss.append((code, name)); continue
        zs = pytz.country_timezones.get(iso, [])
        alts = [a for a in (re.sub(r'（[^）]*）', '', a).strip() for a in name.split('／')) if a]
        disp = re.sub(r'（旧[^）]*）', '', name.split('／')[0] + ('（' + name.split('（')[-1] if '（' in name and '（' not in name.split('／')[0] else ''))
        cur = get_territory_currencies(iso, datetime.date.today())
        p = plugs.get(iso, ('', ''))
        out.append([code, c, iso, disp, ALIAS.get(iso) or '|'.join(re.escape(a) for a in alts), cur[0] if cur else '', CAP.get(iso) or (zs[0] if len(zs) == 1 else ''), p[0], p[1]])
    if miss: raise SystemExit('ISO に結べない国：%s（FIX に足す）' % miss)
    head = ('/* 外務省 海外安全情報オープンデータの国コード一覧（%s 取得）から作った、すべての国・地域の基本の表。\n'
            '   [外務省の国コード, 海外安全ホームページの国番号, ISO 3166-1, 名前, 行き先の文字から見分ける言葉, 通貨（CLDR）, 時間帯（IANA。地域で違う国は首都）, コンセントの形（IEC World Plugs）, 電圧]\n'
            '   作り方：tools/gen_countries.py。表にない手続き・緊急の電話は、海外安全ホームページの「安全対策基礎データ」へつなぐ */\n') % datetime.date.today().isoformat()
    (ROOT / 'src/44-abroad-data.js').write_text(head + 'var MOFA_ALL = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf8')
    print('国・地域：%d' % len(out))

if __name__ == '__main__':
    main()
