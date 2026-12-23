p = 'editor/builds/125-finished-game-v15-audio/main.js'
t = open(p, encoding='utf-8').read()
anchor = "  refreshGuestStage();\n}\n\nfunction refreshGuestStage(){"
assert anchor in t, 'menuScene tail missing'
block = """  // ---- lobby showcase: three best guns standing behind the operative ----
  if (lobby.showcase) { lobby.scene.remove(lobby.showcase); lobby.showcase = null; }
  if (lobby.stage && charAnchor) {
    const show = new THREE.Group();
    show.name = 'lobby-showcase';
    lobby.scene.add(show);
    lobby.showcase = show;
    const gunPick = [['ak47', 'arctic-howl'], ['m4a1', 'magma-core'], ['deagle', 'stormstrike']];
    const haveAll = gunPick.every(([id]) => A.weapons && A.weapons[id]);
    if (!haveAll) {
      ensureKeys(gunPick.map(([id]) => id)).then(() => {
        if (lobby.showcase === show && G.state === 'menu') menuScene();
      }).catch(() => {});
    } else {
      const zBack = charAnchor.z - 2.05;
      gunPick.forEach(([id, skin], i) => {
        const src = A.weapons[id];
        if (!src) return;
        const m = src.clone(true);
        const box = new THREE.Box3().setFromObject(m);
        const size = box.getSize(new THREE.Vector3());
        const c = box.getCenter(new THREE.Vector3());
        m.position.sub(c);
        const pivot = new THREE.Group();
        pivot.add(m);
        const s = 1.05 / Math.max(size.x, size.y, size.z);
        m.scale.setScalar(s);
        m.position.multiplyScalar(s);
        pivot.position.set((i - 1) * 1.15, 1.05, zBack);
        pivot.rotation.y = (i - 1) * 0.28;
        show.add(pivot);
        prepareApprovedSkin(skin).then((ok) => { if (ok) applyApprovedSkin(m, skin, id, lobby.cam); }).catch(() => {});
      });
    }
  }
  refreshGuestStage();
}

function refreshGuestStage(){"""
t = t.replace(anchor, block, 1)
open(p, 'w', encoding='utf-8').write(t)
print('patched ok')
