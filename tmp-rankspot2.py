p = 'editor/builds/125-finished-game-v15-audio/main.js'
t = open(p, encoding='utf-8').read()
a = "const RANK_BADGE_OFFSET_X = 1.0;"
assert a in t, 'offset line missing'
t = t.replace(a, "const RANK_BADGE_OFFSET_X = 1.8;", 1)
open(p, 'w', encoding='utf-8').write(t)
print('patched ok')
