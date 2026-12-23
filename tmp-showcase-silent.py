p = 'editor/builds/125-finished-game-v15-audio/main.js'
t = open(p, encoding='utf-8').read()
a = "ensureKeys(gunPick.map(([id]) => id)).then(() => {"
assert a in t, 'ensureKeys call missing'
t = t.replace(a, "ensureKeys(gunPick.map(([id]) => id), { silent: true }).then(() => {", 1)
open(p, 'w', encoding='utf-8').write(t)
print('patched ok')
