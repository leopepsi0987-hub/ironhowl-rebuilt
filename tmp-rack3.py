p = 'editor/builds/125-finished-game-v15-audio/main.js'
t = open(p, encoding='utf-8').read()
a = "        const slotKey = ['weapon_1', 'weapon_2', 'weapon_3'][i];\n        const slotPos = lobby.stage.anchorPos(slotKey);\n        if (slotPos) pivot.position.copy(slotPos); else pivot.position.set((i - 1) * 1.15, 1.05, zBack);\n        pivot.rotation.set(0, -Math.PI / 2, 0);"
assert a in t, 'slot block missing'
b = "        // armory wall rack slots: rack matrix (4.65, 2.44, 0.22) ry -0.42, slots local (0, +0.68/0/-0.68, 0.24)\n        const rackSlots = [[4.552, 3.12, 0.439], [4.552, 2.44, 0.439], [4.552, 1.76, 0.439]];\n        pivot.position.set(rackSlots[i][0], rackSlots[i][1], rackSlots[i][2]);\n        pivot.rotation.set(0, 1.1508, 0);"
t = t.replace(a, b, 1)
open(p, 'w', encoding='utf-8').write(t)
print('patched ok')
