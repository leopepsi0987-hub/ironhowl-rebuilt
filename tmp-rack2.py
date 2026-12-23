p = 'editor/builds/125-finished-game-v15-audio/main.js'
t = open(p, encoding='utf-8').read()
a = "        pivot.position.set((i - 1) * 1.15, 1.05, zBack);\n        pivot.rotation.y = (i - 1) * 0.28;"
assert a in t, 'pivot lines missing'
b = "        const slotKey = ['weapon_1', 'weapon_2', 'weapon_3'][i];\n        const slotPos = lobby.stage.anchorPos(slotKey);\n        if (slotPos) pivot.position.copy(slotPos); else pivot.position.set((i - 1) * 1.15, 1.05, zBack);\n        pivot.rotation.set(0, -Math.PI / 2, 0);"
t = t.replace(a, b, 1)
c = "    if (petAnchor) pet.position.set(petAnchor.x, petAnchor.y - box2.min.y, petAnchor.z);"
assert c in t, 'pet line missing'
d = "    if (petAnchor && charAnchor) pet.position.set(charAnchor.x + 1.05, petAnchor.y - box2.min.y, charAnchor.z - 0.75);\n    else if (petAnchor) pet.position.set(petAnchor.x, petAnchor.y - box2.min.y, petAnchor.z);"
t = t.replace(c, d, 1)
open(p, 'w', encoding='utf-8').write(t)
print('patched ok')
