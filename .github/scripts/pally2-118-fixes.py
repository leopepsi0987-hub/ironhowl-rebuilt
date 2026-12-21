p = 'editor/builds/118/assets.js'
s = open(p, encoding='utf-8').read()
old = "      const total = (resp.status === 206 ? got + (+resp.headers.get('content-length') || 0) : +resp.headers.get('content-length')) || known || 0;"
assert s.count(old) == 1, ('total', s.count(old))
new = "      const _enc = resp.headers.get('content-encoding');\n      const _cl = +resp.headers.get('content-length') || 0;\n      // gzip/br responses report the compressed length while fetch hands us the\n      // decoded body: trust the manifest's exact size, never the header, then.\n      const total = known || (_enc ? 0 : (resp.status === 206 ? got + _cl : _cl)) || 0;"
s = s.replace(old, new)
open(p, 'w', encoding='utf-8').write(s)
print('assets gzip patched')

p = 'editor/builds/118/combat.js'
s = open(p, encoding='utf-8').read()
a = "    this._magIn = false;\n    sound('mag_out', 0.55);"
assert s.count(a) == 1, ('sr', s.count(a))
s = s.replace(a, "    this._magIn = false;\n    this._sound = sound;\n    sound('mag_out', 0.55);")
b = "if (!this._magIn && total > 0 && this.reloading <= total * 0.25) { this._magIn = true; playSound('mag_in', 0.5); }"
assert s.count(b) == 1, ('mi', s.count(b))
s = s.replace(b, "if (!this._magIn && total > 0 && this.reloading <= total * 0.25) { this._magIn = true; (this._sound || playSound)('mag_in', 0.5); }")
open(p, 'w', encoding='utf-8').write(s)
print('combat sound-route patched')

p = 'editor/builds/118/main.js'
s = open(p, encoding='utf-8').read()
q = "const quiet = step || name === 'reload' || name === 'dryfire' || name === 'hurt';"
assert s.count(q) == 1, ('quiet', s.count(q))
s = s.replace(q, "const quiet = step || name === 'reload' || name === 'dryfire' || name === 'hurt' || name === 'mag_out' || name === 'mag_in' || name === 'bolt_pull';")
open(p, 'w', encoding='utf-8').write(s)
print('main quiet patched')
