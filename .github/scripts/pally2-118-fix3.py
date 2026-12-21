p = 'editor/builds/118/assets.js'
s = open(p, encoding='utf-8').read()
old = "      const _enc = resp.headers.get('content-encoding');\n      const _cl = +resp.headers.get('content-length') || 0;\n      // gzip/br responses report the compressed length while fetch hands us the\n      // decoded body: trust the manifest's exact size, never the header, then.\n      const total = known || (_enc ? 0 : (resp.status === 206 ? got + _cl : _cl)) || 0;"
assert s.count(old) == 1, ('total2', s.count(old))
new = "      // A proxy can gzip the response, so content-length may be the compressed\n      // size while fetch hands us the decoded body (and the encoding header can\n      // be stripped). The only trustworthy total is the manifest's exact size.\n      const total = known || 0;"
s = s.replace(old, new)
a = "  const keys = lite ? LITE_KEYS : Object.keys(DEFS);"
assert s.count(a) == 1, ('loadAll', s.count(a))
s = s.replace(a, "  await manifest();\n  const keys = lite ? LITE_KEYS : Object.keys(DEFS);")
open(p, 'w', encoding='utf-8').write(s)
print('patched')
