p = 'editor/builds/125-finished-game-v15-audio/main.js'
t = open(p, encoding='utf-8').read()
a = "const gunPick = [['ak47', 'arctic-howl'], ['m4a1', 'magma-core'], ['deagle', 'stormstrike']];"
assert a in t, 'gunPick missing'
t = t.replace(a, "const gunPick = [['ak47', 'arctic-howl'], ['m4a1', 'magma-core'], ['awm', '']];", 1)
b = "        pivot.scale.setScalar(i === 2 ? 0.5 : 1); // deagle is a pistol: half length so it reads right"
assert b in t, 'deagle scale line missing'
t = t.replace(b, "        pivot.scale.setScalar(1); // AWM is a full rifle, same length class as the AK/M4", 1)
open(p, 'w', encoding='utf-8').write(t)

q = 'editor/builds/125-finished-game-v15-audio/assets.js'
s = open(q, encoding='utf-8').read()
c = "[DEFAULT_OP, 'anims', 'music', 'snd_click', 'ak47', 'm4a1', 'deagle']"
assert c in s, 'lobbyList guns missing'
s = s.replace(c, "[DEFAULT_OP, 'anims', 'music', 'snd_click', 'ak47', 'm4a1', 'awm']", 1)
open(q, 'w', encoding='utf-8').write(s)
print('patched ok')
