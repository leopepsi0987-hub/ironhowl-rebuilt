import subprocess, os, json, zlib

subprocess.run(['git', 'checkout', 'origin/main', '--', 'editor/audio/118/engine-loop.ogg'], check=True)
p = 'editor/audio/118/engine-loop.ogg'
data = open(p, 'rb').read()
print('restored original bytes', len(data))

mp = 'editor/assets-manifest.json'
m = json.load(open(mp))
k = 'audio/118/engine-loop.ogg'
m['files'][k] = len(data)
co = zlib.compressobj(9, zlib.DEFLATED, 31)
m['wire'][k] = len(co.compress(data) + co.flush())
with open(mp, 'w') as f:
    json.dump(m, f, indent=1); f.write('\n')
print('manifest entries:', m['files'][k], m['wire'][k], 'v2 present:', 'audio/118/engine-loop-v2.ogg' in m['files'])
