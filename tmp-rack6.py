p = 'editor/builds/125-finished-game-v15-audio/main.js'
t = open(p, encoding='utf-8').read()
a = "        pivot.rotation.set(0, 1.1508, 0);"
assert a in t, 'rotation line missing'
t = t.replace(a, "        pivot.rotation.set(0, i === 1 ? 2.7216 : 1.1508, 0); // M4A1 model points along Z, turn it to lie along the rack like the AK", 1)
open(p, 'w', encoding='utf-8').write(t)

q = 'editor/builds/125-finished-game-v15-audio/lobby-scene.js'
s = open(q, encoding='utf-8').read()
b = "const PetX = 2.28, PetZ = 4.7;"
assert b in s, 'PetX line missing'
s = s.replace(b, "const PetX = 1.2, PetZ = 7.1; // pet pad beside the operative on the wolf emblem", 1)
open(q, 'w', encoding='utf-8').write(s)
print('patched ok')
