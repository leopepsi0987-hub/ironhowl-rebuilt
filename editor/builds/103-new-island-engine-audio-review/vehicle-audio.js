// Preview-only engine bed. Reuse the game's audio context and SFX volume;
// load the small clip on the first audible drive rather than during lobby boot.
export function makeDriverEngineLoop(url) {
  let clip = null, pending = false, failures = 0, retryAt = 0, voice = null;

  function load(ctx) {
    if (clip || pending || failures >= 2 || Date.now() < retryAt) return;
    pending = true;
    fetch(url).then(res => {
      if (!res.ok) throw new Error('Vehicle engine audio unavailable');
      return res.arrayBuffer();
    }).then(bytes => ctx.decodeAudioData(bytes)).then(buffer => {
      clip = buffer;
    }).catch(() => {
      failures++; retryAt = Date.now() + 30000;
    }).finally(() => { pending = false; });
  }

  function retire(ctx) {
    if (!voice || voice.closing) return;
    const { source, gain } = voice, time = ctx.currentTime;
    voice.closing = true;
    if (ctx.state !== 'running') { source.stop(time); return; }
    gain.gain.setTargetAtTime(0, time, .035);
    source.stop(time + .18);
  }

  return {
    update(ctx, car, volume) {
      if (!ctx) return;
      if (!car || !volume || ctx.state !== 'running') { retire(ctx); return; }
      if (!clip) { load(ctx); return; }
      if (voice?.closing) return;
      const speed = Math.min(1, Math.max(0, Math.abs(car.speed) / 19));
      const rate = .90 + .70 * speed;
      const loudness = (.13 + .065 * speed) * volume;
      const time = ctx.currentTime;
      if (!voice) {
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        const next = { source, gain, rate, loudness, closing: false };
        source.buffer = clip;
        source.loop = true;
        source.playbackRate.value = rate;
        gain.gain.value = 0;
        source.connect(gain).connect(ctx.destination);
        source.onended = () => { source.disconnect(); gain.disconnect(); if (voice === next) voice = null; };
        voice = next;
        gain.gain.setTargetAtTime(loudness, time, .06);
        source.start();
      } else {
        if (Math.abs(rate - voice.rate) > .012) {
          voice.source.playbackRate.setTargetAtTime(rate, time, .105);
          voice.rate = rate;
        }
        if (Math.abs(loudness - voice.loudness) > .003) {
          voice.gain.gain.setTargetAtTime(loudness, time, .12);
          voice.loudness = loudness;
        }
      }
    },
  };
}
