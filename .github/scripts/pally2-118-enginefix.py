import subprocess, math, json, zlib, os, array

src = 'editor/audio/118/engine-loop.ogg'
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-f', 'f32le', '-ac', '1', '-ar', '44100', '-'], capture_output=True).stdout
x = array.array('f'); x.frombytes(raw)
n = len(x); F = int(0.040 * 44100)
assert n > F * 2
out = array.array('f', x[F:n - F])
for k in range(F):
    t = k / F
    out.append(x[n - F + k] * math.cos(t * math.pi / 2) + x[k] * math.sin(t * math.pi / 2))
pcm = out.tobytes()
p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', '44100', '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-b:a', '32k', '-ac', '1', '-ar', '44100', src], input=pcm, capture_output=True)
assert p.returncode == 0, p.stderr
print('engine re-cut, new size', os.path.getsize(src))

data = open(src, 'rb').read()
mp = 'editor/assets-manifest.json'
m = json.load(open(mp))
k = 'audio/118/engine-loop.ogg'
m['files'][k] = len(data)
co = zlib.compressobj(9, zlib.DEFLATED, 31)
m['wire'][k] = len(co.compress(data) + co.flush())
with open(mp, 'w') as f:
    json.dump(m, f, indent=1); f.write('\n')
print('manifest', m['files'][k], m['wire'][k])
