p = 'editor/builds/118/assets.js'
s = open(p, encoding='utf-8').read()
if 'export function engineLoop' not in s:
    b = "  ctx.decodeAudioData(buf.slice(0), ab => { buffers[key] = ab; decodingSfx.delete(key); }, () => decodingSfx.delete(key));"
    assert s.count(b) == 1, ('decodeSfx', s.count(b))
    s = s.replace(b, "  ctx.decodeAudioData(buf.slice(0), ab => { buffers[key] = ab; decodingSfx.delete(key); if (key === 'engine' && engineWanted) engineEnsure(); }, () => decodingSfx.delete(key));")
    c = "let windNode = null, windGain = null;"
    assert s.count(c) == 1, ('wind', s.count(c))
    eng = """let engineNode = null, engineGain = null, engineWanted = false, engineVol = .3;
function engineEnsure() {
  if (!engineWanted || !ctx || !buffers.engine || engineNode) return;
  engineNode = ctx.createBufferSource(); engineNode.buffer = buffers.engine; engineNode.loop = true;
  engineGain = ctx.createGain(); engineGain.gain.value = engineVol * sfxVol;
  engineNode.connect(engineGain).connect(ctx.destination); engineNode.start();
}
export function engineLoop(on, vol) {
  engineWanted = !!on;
  if (typeof vol === 'number') engineVol = vol;
  if (on) {
    engineEnsure();
    if (engineGain) engineGain.gain.setTargetAtTime(engineVol * sfxVol, ctx.currentTime, .08);
  } else if (engineNode) {
    const n = engineNode, g = engineGain; engineNode = null; engineGain = null;
    if (g) g.gain.setTargetAtTime(0, ctx.currentTime, .06);
    setTimeout(() => { try { n.stop(); n.disconnect(); } catch (e) {} try { g.disconnect(); } catch (e) {} }, 350);
  }
}
"""
    s = s.replace(c, eng + c)
    d = "export function setSfxVolume(v) { sfxVol = Math.max(0, Math.min(1, v)); }"
    assert s.count(d) == 1, ('setSfxVolume', s.count(d))
    s = s.replace(d, "export function setSfxVolume(v) { sfxVol = Math.max(0, Math.min(1, v)); if (engineGain) engineGain.gain.value = engineVol * sfxVol; }")
    open(p, 'w', encoding='utf-8').write(s)
    print('assets patched')

p = 'editor/builds/118/combat.js'
s = open(p, encoding='utf-8').read()
if "sound('mag_out'" not in s:
    a = "    this.reloading = this.def.reload;\n    sound('reload', 0.5);\n    return true;"
    assert s.count(a) == 1, ('startReload', s.count(a))
    s = s.replace(a, "    this.reloading = this.def.reload;\n    this._magIn = false;\n    sound('mag_out', 0.55);\n    return true;")
    b = "      this.reloading -= dt;\n      if (this.reloading <= 0) { const take = Math.min(this.def.mag - this.ammo, this.reserve); this.ammo += take; this.reserve -= take; }"
    assert s.count(b) == 1, ('update', s.count(b))
    s = s.replace(b, "      const total = this.def.reload;\n      this.reloading -= dt;\n      if (!this._magIn && total > 0 && this.reloading <= total * 0.25) { this._magIn = true; playSound('mag_in', 0.5); }\n      if (this.reloading <= 0) { this._magIn = false; const take = Math.min(this.def.mag - this.ammo, this.reserve); this.ammo += take; this.reserve -= take; }")
    e = "    this.recoil = Math.min(1, this.recoil + 0.16 * this.def.recoil);"
    assert s.count(e) == 1, ('onShot', s.count(e))
    s = s.replace(e, "    this.recoil = Math.min(1, this.recoil + 0.16 * this.def.recoil);\n    if (this.def.mode === 'bolt') setTimeout(() => sound('bolt_pull', 0.5), 380);")
    open(p, 'w', encoding='utf-8').write(s)
    print('combat patched')

p = 'editor/builds/118/main.js'
s = open(p, encoding='utf-8').read()
n = 0
for old, new in [
 ("const BUILD = 117;", "const BUILD = 118;"),
 ("friendRainAudio } from './assets.js';", "friendRainAudio, engineLoop } from './assets.js';"),
 ("playSound('buy', 0.4)", "playSound('jingle', 0.5)"),
 ("input.fire=false;input.ads=false;resetTouchModes();}", "input.fire=false;input.ads=false;resetTouchModes();engineLoop(true, .3);}"),
 ("drivenCar=null;break;", "drivenCar=null;engineLoop(false);break;"),
 ("brCars.length=0;drivenCar=null;", "brCars.length=0;drivenCar=null;engineLoop(false);"),
 ("resetTouchModes();drivenCar=null;brCarBtn.hidden=true;", "resetTouchModes();drivenCar=null;engineLoop(false);brCarBtn.hidden=true;"),
]:
    c = s.count(old)
    assert c >= 1, (old, c)
    s = s.replace(old, new)
    n += c
open(p, 'w', encoding='utf-8').write(s)
print('main patched', n)
