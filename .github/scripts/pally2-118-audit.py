import json, os, zlib
mp = 'editor/assets-manifest.json'
m = json.load(open(mp))
changed = []
missing = []
for k, v in list(m['files'].items()):
    fp = os.path.join('editor', k)
    if not os.path.exists(fp):
        missing.append(k); continue
    sz = os.path.getsize(fp)
    if sz != v:
        changed.append((k, v, sz)); m['files'][k] = sz
for k, _, _ in changed:
    if k.startswith('audio/') and k in m.get('wire', {}):
        data = open(os.path.join('editor', k), 'rb').read()
        co = zlib.compressobj(9, zlib.DEFLATED, 31)
        m['wire'][k] = len(co.compress(data) + co.flush())
with open(mp, 'w') as f:
    json.dump(m, f, indent=1); f.write('\n')
print('stale refreshed:', len(changed))
for c in changed: print(' ', c)
print('missing files on disk:', missing)
