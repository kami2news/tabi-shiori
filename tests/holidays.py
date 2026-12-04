"""祝日の計算（src/44-plan.js の jpHolidays）を、内閣府の「国民の祝日」の一覧（CSV）と突き合わせる。
使い方: python3 tests/holidays.py   （ネットにつながっている必要がある。node を使う）
内閣府は振替休日・国民の休日を「休日」と書くので、その違いは同じとみなす。"""
import urllib.request, subprocess, pathlib, json, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
csv = urllib.request.urlopen('https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv', timeout=30).read().decode('shift_jis')
off = {}
for line in csv.strip().splitlines()[1:]:
    d, n = line.split(',')[:2]; y, m, dd = d.split('/'); off['%s-%02d-%02d' % (y, int(m), int(dd))] = n.strip()
src = (ROOT / 'src/44-plan.js').read_text(encoding='utf8')
body = src[src.index('var holCache'):src.index('function holidayOf')]
js = """function pd(s){var m=/^(\\d+)-(\\d+)-(\\d+)$/.exec(s);return new Date(+m[1],m[2]-1,+m[3]);}
function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function addDays(d,n){var x=new Date(d);x.setDate(x.getDate()+n);return x;}
""" + body + "var out={};for(var y=2022;y<=2030;y++)Object.assign(out,jpHolidays(y));console.log(JSON.stringify(out));"
mine = json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout)
years = sorted({int(k[:4]) for k in off if int(k[:4]) >= 2022})
bad = 0
for y in years:
    for k in sorted({k for k in list(mine) + list(off) if k.startswith('%d-' % y)}):
        a, o = mine.get(k), off.get(k)
        if not a or not o or (a != o and not (o == '休日' and a in ('振替休日', '国民の休日'))):
            bad += 1; print('ちがう', k, '計算:', a, '内閣府:', o)
print('年', years, 'ちがい', bad)
sys.exit(1 if bad else 0)
