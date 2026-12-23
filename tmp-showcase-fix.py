p = 'editor/builds/125-finished-game-v15-audio/main.js'
t = open(p, encoding='utf-8').read()
a = "if (lobby.showcase === show && G.state === 'menu') menuScene();"
assert a in t, 'showcase guard line missing'
t = t.replace(a, "if (lobby.showcase === show) menuScene();", 1)
open(p, 'w', encoding='utf-8').write(t)
print('patched ok')
