import os, json, zlib, subprocess

old = 'editor/audio/118/engine-loop.ogg'
new = 'editor/audio/118/engine-loop-v2.ogg'
if os.path.exists(old) and not os.path.exists(new):
    subprocess.run(['git', 'mv', old, new], check=True)

hits = []
for root, _, files in os.walk('editor'):
    for f in files:
        p = os.path.join(root, f)
        if p.startswith('editor/audio/'): continue
        if not f.endswith(('.js', '.html', '.json', '.css', '.md')): continue
        t = open(p, 'rb').read()
        if b'engine-loop.ogg' in t:
            open(p, 'wb').write(t.replace(b'engine-loop.ogg', b'engine-loop-v2.ogg'))
            hits.append(p)
print('refs updated:', hits)

mp = 'editor/assets-manifest.json'
m = json.load(open(mp))
data = open(new, 'rb').read()
kold = 'audio/118/engine-loop.ogg'; knew = 'audio/118/engine-loop-v2.ogg'
m['files'].pop(kold, None); m['wire'].pop(kold, None)
m['files'][knew] = len(data)
co = zlib.compressobj(9, zlib.DEFLATED, 31)
m['wire'][knew] = len(co.compress(data) + co.flush())
with open(mp, 'w') as f:
    json.dump(m, f, indent=1); f.write('\n')
print('manifest new key', m['files'][knew], m['wire'][knew], 'old present?', kold in m['files'])
