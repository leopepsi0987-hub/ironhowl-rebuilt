import json, zlib

p = 'editor/builds/118/assets.js'
s = open(p, encoding='utf-8').read()
if "select','engine'," not in s:
    old1 = "'equip','select'];"
    new1 = "'equip','select','engine','mag_out','mag_in','bolt_pull','jingle'];"
    assert s.count(old1) == 1, ('soundids', s.count(old1))
    s = s.replace(old1, new1)
    old2 = "const alternateAudio = {step:'step-soft.ogg',step_hard:'step-hard.ogg',br_wind:'br-wind.ogg'};"
    new2 = ("const alternateAudio = {step:'118/step-soft.ogg',step_hard:'118/step-hard.ogg',br_wind:'118/br-wind.ogg',"
            "equip:'118/equip.mp3',select:'118/select.mp3',engine:'118/engine-loop.ogg',mag_out:'118/mag-out.ogg',"
            "mag_in:'118/mag-in.mp3',bolt_pull:'118/bolt-pull.mp3',jingle:'118/click-thud-bolt.mp3'};")
    assert s.count(old2) == 1, ('alt', s.count(old2))
    s = s.replace(old2, new2)
    open(p, 'w', encoding='utf-8').write(s)
    print('assets.js patched')
else:
    print('assets.js already wired')

mp = 'editor/assets-manifest.json'
m = json.load(open(mp))
names = ['step-soft.ogg', 'step-hard.ogg', 'equip.mp3', 'select.mp3', 'br-wind.ogg',
         'engine-loop.ogg', 'mag-out.ogg', 'mag-in.mp3', 'bolt-pull.mp3', 'click-thud-bolt.mp3']
for n in names:
    key = 'audio/118/' + n
    data = open('editor/audio/118/' + n, 'rb').read()
    if key not in m['files']:
        m['files'][key] = len(data)
        co = zlib.compressobj(9, zlib.DEFLATED, 31)
        m['wire'][key] = len(co.compress(data) + co.flush())
        print('manifest +', key, m['files'][key], m['wire'][key])
with open(mp, 'w') as f:
    json.dump(m, f, indent=1)
    f.write('\n')
