import json, re, sys, pathlib

# KM1 の正本（kami2news/km1-design-system）を手元に置いた場所。引数か環境変数 KM1_DIR で変えられる
import os
KM1 = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else os.environ.get('KM1_DIR', '../km1-design-system'))
SRC = pathlib.Path(__file__).parent / 'src'
OUT = pathlib.Path(__file__).parent / 'index.html'

tokens = (KM1 / 'tokens.css').read_text(encoding='utf8')
bundle = (KM1 / 'components' / 'bundle.css').read_text(encoding='utf8')
imp, _, bundle_rest = bundle.partition('\n')
assert imp.startswith('@import'), imp
app_css = (SRC / 'app.css').read_text(encoding='utf8')
style = imp + '\n' + tokens + '\n' + bundle_rest + '\n' + app_css

js = "(function(){\n'use strict';\n" + ''.join(f.read_text(encoding='utf8') + '\n' for f in sorted(SRC.glob('[0-9][0-9]-*.js'))) + '})();\n'
sprite = (KM1 / 'icons' / 'sprite-20.svg').read_text(encoding='utf8')
symbols = {m.group(2): m.group(1) for m in re.finditer(r'(<symbol id="km1-([^"]+)".*?</symbol>)', sprite, re.S)}
names = {n[:-8] for n in symbols if n.endswith('-regular')}
used = sorted({w for w in re.findall(r"'([a-z][a-z-]*)'", js) if w in names})
parts = [symbols[f'{n}-{v}'] for n in used for v in ('regular', 'filled')]
sprite_svg = '<svg xmlns="http://www.w3.org/2000/svg">' + ''.join(parts) + '</svg>'
code = 'var SPRITE = ' + json.dumps(sprite_svg, ensure_ascii=False) + ';\n' + js

for name, text in (('style', style), ('code', code)):
    assert '</style' not in text.lower() and '</script' not in text.lower(), name

data = json.dumps({"app": "tabi-shiori", "version": 2, "rev": 0, "savedAt": None, "trips": []}, ensure_ascii=False)
# app.js の buildDoc と同じ形で組む（保存のたびにこの形で書き直される）
html = ('<!DOCTYPE html>\n<html lang="ja">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>旅のしおり</title>\n'
        '<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#10218B">\n<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n<link rel="icon" href="icons/icon-192.png">\n'
        '<style id="app-style">' + style + '</style>\n</head>\n<body>\n<div id="app"></div>\n'
        '<script id="trip-data" type="application/json">' + data + '</script>\n'
        '<script id="app-code">' + code + '</script>\n</body>\n</html>\n')
OUT.parent.mkdir(exist_ok=True)
OUT.write_text(html, encoding='utf8')
print('icons:', len(used), used)
print('bytes:', len(html.encode('utf8')))
