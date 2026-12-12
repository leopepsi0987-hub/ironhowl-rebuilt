#!/usr/bin/env python3
"""Stamp a new immutable editor release: python3 scripts/stamp-editor-build.py."""
import re
from pathlib import Path

editor = Path(__file__).resolve().parents[1] / 'editor'
index = editor / 'index.html'
html = index.read_text()
entry = r'(<script type="module" src=")\./(?:builds/(\d+)|src)/main\.js("\s*></script>)'
match = re.search(entry, html)
if not match:
    raise SystemExit('Editor entrypoint not found')
number = int(match[2] or '0') + 1
release = editor / 'builds' / str(number)
release.mkdir(parents=True)
for source in sorted((editor / 'src').glob('*.js')):
    code = source.read_text()
    if source.name == 'main.js':
        code, count = re.subn(r"^const BUILD = 'dev';$", f'const BUILD = {number};', code, flags=re.M)
        if count != 1:
            raise SystemExit('Editor build stamp not found')
    (release / source.name).write_text(code)
index.write_text(html[:match.start()] + f'{match[1]}./builds/{number}/main.js{match[3]}' + html[match.end():])
print(f'Editor Build {number}')
