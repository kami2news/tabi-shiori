"""予約メールの読み取り（src/41-prep.js の parseMail）を、書き方の違う見本で確かめる。見本は tests/mail_cases.js。
使い方: python3 tests/mail.py   （node を使う）"""
import subprocess, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / 'src/41-prep.js').read_text(encoding='utf8')
body = src[src.index('var MAIL_TRAIN'):src.index('function mailDialog')]
js = """function pd(s){var m=/^(\\d+)-(\\d+)-(\\d+)$/.exec(s||'');return m?new Date(+m[1],m[2]-1,+m[3]):null;}
function today(){return new Date();}function diffDays(a,b){return Math.round((b-a)/864e5);}
""" + body + (ROOT / 'tests/mail_cases.js').read_text(encoding='utf8')
r = subprocess.run(['node', '-e', js], capture_output=True, text=True)
print(r.stdout + r.stderr); sys.exit(r.returncode)
