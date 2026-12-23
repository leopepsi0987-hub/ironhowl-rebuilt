import re
p = 'editor/builds/125-finished-game-v15-audio/assets.js'
t = open(p, encoding='utf-8', newline='').read()
pat = re.compile(r"\[DEFAULT_OP, 'anims', 'music', 'snf_click'\]")
m = pat.search(t)
if not m:
    raise SystemExit('lobbyList array not found')
rep = "[DEFAULT_OP, 'anims', 'music', 'snf_click', 'ak47', 'm4a1', 'deagle']"
t = t[:m.start()] + rep + t[m.end():]
open(p, 'w', encoding='utf-8', newline='').write(t)
print('patched ok')
