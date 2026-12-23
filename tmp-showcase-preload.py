p = 'editor/builds/125-finished-game-v15-audio/assets.js'
t = open(p, encoding='utf-8').read()
a = "  const l = [DEFAULT_OP, 'anims', 'music', 'snf_click'];"
assert a in t, 'lobbyList line missing'
t = t.replace(a, "  // lobby showcase rack: the three starter guns load with the lobby (no popup)\n  const l = [DEFAULT_OP, 'anims', 'music', 'snf_click', 'ak47', 'm4a1', 'deagle'];", 1)
open(p, 'w', encoding='utf-8').write(t)
print('patched ok')
