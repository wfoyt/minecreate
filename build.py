#!/usr/bin/env python3
"""Bundle MineCreate into a single self-contained HTML file: dist/MineCreate.html"""
import base64, glob, os, re

ROOT = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(ROOT, *a)

three = open(P('vendor/three.module.js'), encoding='utf-8').read()
m = re.search(r'\nexport\s*\{([^}]*)\};?\s*$', three)
assert m, 'three.js export block not found'
names = []
for part in m.group(1).split(','):
    part = part.strip()
    if not part: continue
    if ' as ' in part:
        a, b = [x.strip() for x in part.split(' as ')]
        names.append(f'{b}: {a}')
    else:
        names.append(part)
three = three[:m.start()] + '\nreturn { ' + ', '.join(names) + ' };'
three = 'const THREE = (function () {\n' + three + '\n})();\n'

src = sorted(glob.glob(P('src', '*.js')))
code = [three]
for f in src:
    code.append(f'// ==== {os.path.basename(f)} ====\n' + open(f, encoding='utf-8').read())
code = '\n'.join(code)
assert '</script' not in code.lower(), 'script terminator inside code'

html = open(P('src', 'index.html'), encoding='utf-8').read()
b64 = lambda p: base64.b64encode(open(P(p), 'rb').read()).decode()
icon = ("data:image/svg+xml;base64," + base64.b64encode(b'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="#2a1a08"/><rect x="2" y="2" width="12" height="5" fill="#5fb83a"/><rect x="2" y="7" width="12" height="7" fill="#8a5a32"/><rect x="2" y="6" width="12" height="2" fill="#4a9a2a"/><rect x="5" y="9" width="2" height="2" fill="#6a4020"/><rect x="10" y="11" width="2" height="2" fill="#6a4020"/></svg>''').decode())
html = html.replace('/*FONT_OUTFIT*/', b64('assets/fonts/outfit.woff2'))
html = html.replace('/*FONT_PIXELIFY*/', b64('assets/fonts/pixelify.woff2'))
html = html.replace('/*ICON*/', icon)
a, b = html.split('/*GAME_CODE*/'); html = a + code + b

os.makedirs(P('dist'), exist_ok=True)
open(P('dist', 'MineCreate.html'), 'w', encoding='utf-8').write(html)
# optionally emit the bare JS for syntax checking: python3 build.py --check <path>
import sys
if '--check' in sys.argv:
    open(sys.argv[sys.argv.index('--check') + 1], 'w', encoding='utf-8').write(code)
print(f'dist/MineCreate.html  {len(html)/1024/1024:.2f} MB  ({len(src)} source files)')
