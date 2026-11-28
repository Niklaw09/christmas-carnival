#!/usr/bin/env python3
"""Stamp every relative JS module import with ?v=<stamp> so a phone can never mix
old and new files after an update (GitHub Pages caches files for 10 minutes)."""
import re, sys, pathlib, time
stamp = sys.argv[1] if len(sys.argv) > 1 else time.strftime('%Y%m%d%H%M%S')
root = pathlib.Path(__file__).resolve().parent.parent
pat = re.compile(r"""((?:from|import)\s*\(?\s*['"])(\.{1,2}/[^'"?]+?\.js)(?:\?v=[^'"]*)?(['"])""")
n = 0
for f in [root / 'index.html', root / 'admin.html', *root.glob('kit/*.js'), *root.glob('games/*/*.js')]:
    s = f.read_text(); t = pat.sub(lambda m: f"{m.group(1)}{m.group(2)}?v={stamp}{m.group(3)}", s)
    t = re.sub(r'(href="kit/arcade\.css)(?:\?v=[^"]*)?"', lambda m: f'{m.group(1)}?v={stamp}"', t)
    if t != s: f.write_text(t); n += 1
print('stamped', n, 'files with', stamp)
