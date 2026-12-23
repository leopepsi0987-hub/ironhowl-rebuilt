p = 'editor/builds/125-finished-game-v15-audio/main.js'
t = open(p, encoding='utf-8').read()
a = "        pivot.rotation.set(0, 1.1508, 0);"
assert a in t, 'rack rotation line missing'
t = t.replace(a, a + "\n        pivot.scale.setScalar(i === 2 ? 0.5 : 1); // deagle is a pistol: half length so it reads right", 1)
open(p, 'w', encoding='utf-8').write(t)
print('patched ok')
