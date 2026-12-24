p = 'editor/builds/125-finished-game-v15-audio/main.js'
t = open(p, encoding='utf-8').read()
a = "const RANK_BADGE_HEIGHT = 1.25; // metres tall, standing on the podium top"
assert a in t, 'RANK_BADGE_HEIGHT line missing'
t = t.replace(a, a + "\nconst RANK_BADGE_OFFSET_X = 1.0; // metres right of podium centre, so the operative does not hide the badge from the menu camera", 1)
b = "  root.position.x += pod.x - c.x;"
assert b in t, 'badge x placement line missing'
t = t.replace(b, "  root.position.x += pod.x + RANK_BADGE_OFFSET_X - c.x;", 1)
t = t.replace("const RANK_BADGE_HEIGHT = 1.25;", "const RANK_BADGE_HEIGHT = 0.95;", 1)
open(p, 'w', encoding='utf-8').write(t)
print('patched ok')
