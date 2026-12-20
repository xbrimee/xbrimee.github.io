// Cowboys and Angels, George Michael: the official 30 second preview, streamed from Apple or Deezer.
// No audio file is stored here. The page listens to the sound, so the light can follow.
const PREVIEW = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/3b/a1/d6/3ba1d6b9-6d6b-6c99-d760-d2489fb5da1b/mzaf_3940025218841856240.plus.aac.p.m4a";
export const SONG = {
  title: "Cowboys and Angels", apple: 429945677, deezer: 10392080,
  bar: 1.405, // seconds: the song is a waltz, and the loop is cut on a whole number of bars
  light: ["2e0e02 a8481a ff9d4a ffe9cc e0813a 4a1a06", "060b22 1d3b86 6f9cf0 f0f5ff 4b74c8 0a1638"],
};
const LOOP = SONG.bar * 20, FADE = .5, LOUD = 1.8;

// Out of reach of the analyser, a song still has its three beats: one low, two light.
export const pulse = (seconds) => {
  const p = seconds / SONG.bar % 1 * 3, hit = Math.exp(-(p % 1) * 2.6);
  return p < 1 ? { bass: hit, mid: .3, high: .1 } : { bass: .1, mid: .3 + hit * .5, high: hit * .8 };
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
class Trouble extends Error { constructor(kind) { super(kind); this.kind = kind; } }

export function createMusic(onState) {
  let context, analyser, master, loop, source, plain, state = "off", bins, wave, data, address = PREVIEW;
  const level = { bass: 0, mid: 0, high: 0 }, reach = {};
  const set = (s) => { state = s; onState(s); };

  // The sound is fetched before anyone asks for it, so that it starts at once.
  const get = async (url) => { const r = await fetch(url); if (!r.ok) throw Error(r.status); return r.arrayBuffer(); };
  const fromApple = () => get(address).catch(async () => {
    // The address of a preview can change. The number of the song does not.
    const found = await (await fetch(`https://itunes.apple.com/lookup?id=${SONG.apple}`)).json();
    address = found.results[0].previewUrl;
    return get(address);
  });
  // Deezer's preview is an MP3, for the browsers that cannot read Apple's AAC. Its address is only good for a few minutes.
  const fromDeezer = () => new Promise((yes, no) => {
    const s = document.createElement("script");
    window.deezerTrack = (t) => { s.remove(); t.preview ? yes(t.preview) : no(Error("Deezer has no preview.")); };
    s.src = `https://api.deezer.com/track/${SONG.deezer}?output=jsonp&callback=deezerTrack`;
    s.onerror = () => { s.remove(); no(Error("Deezer is unreachable.")); };
    document.head.append(s);
  }).then((url) => get(address = url));
  let mp3 = !new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"');
  const warm = () => (data ??= (mp3 ? fromDeezer() : fromApple().catch(() => { mp3 = true; return fromDeezer(); }))
    .catch(() => { data = undefined; throw new Trouble("network"); }));
  async function decode() {
    const read = async () => fold(await context.decodeAudioData((await warm()).slice(0)));
    try { return await read(); } catch (e) {
      if (e.kind || mp3) throw e;
      mp3 = true; data = undefined;
      return read();
    }
  }

  function build() {
    context = new AudioContext();
    analyser = new AnalyserNode(context, { fftSize: 2048, smoothingTimeConstant: .55 });
    master = new GainNode(context, { gain: 0 });
    // A 1990 record is far quieter than a song of today: it is raised, and its peaks are held.
    const limit = new DynamicsCompressorNode(context, { threshold: -7, knee: 5, ratio: 14, attack: .003, release: .16 });
    master.connect(limit).connect(analyser).connect(context.destination);
    bins = new Uint8Array(analyser.frequencyBinCount);
    wave = new Uint8Array(analyser.fftSize);
  }
  // The end of the loop is folded over its beginning, so there is no seam.
  function fold(sound) {
    const rate = sound.sampleRate, n = Math.round(LOOP * rate), f = Math.min(Math.round(FADE * rate), sound.length - n);
    const out = new AudioBuffer({ length: n, numberOfChannels: sound.numberOfChannels, sampleRate: rate });
    for (let c = 0; c < sound.numberOfChannels; c++) {
      const from = sound.getChannelData(c), to = out.getChannelData(c);
      to.set(from.subarray(0, n));
      for (let i = 0; i < f; i++) to[i] = from[i] * (i / f) + from[n + i] * (1 - i / f);
    }
    return out;
  }
  const ramp = (to, time) => {
    const t = context.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(to, t + time);
  };
  // A sound card can accept a sound and never play it: the clock of the context then stands still.
  async function ticking() {
    await Promise.race([context.resume(), wait(1500)]);
    const from = context.currentTime;
    for (let i = 0; i < 12; i++) { await wait(100); if (context.currentTime > from) return true; }
    return false;
  }
  let call = 0; // a start that is no longer wanted gives up
  async function start() {
    const mine = ++call;
    set("loading");
    try {
      if (!context) build();
      let alive = ticking();
      if (!(await alive)) { context.close().catch(() => {}); loop = source = null; build(); alive = ticking(); }
      if (await alive) {
        loop ??= await decode();
        if (mine !== call) return;
        if (!source) { source = new AudioBufferSourceNode(context, { buffer: loop, loop: true }); source.connect(master); source.start(); }
        ramp(LOUD, 1.2);
      } else {
        // Last resort: the browser's plain player. The light then keeps time instead of listening.
        await warm();
        plain ??= Object.assign(new Audio(address), { loop: true, volume: .9 });
        await Promise.race([plain.play(), wait(4000)]);
        const from = plain.currentTime;
        await wait(700);
        if (plain.paused || plain.currentTime === from) { plain.pause(); plain = null; throw new Trouble("output"); }
      }
      if (mine !== call) return plain?.pause();
      set("on");
    } catch (e) { if (mine !== call) return; console.error(e); set(e.kind === "network" ? "network" : e.kind === "output" ? "output" : "failed"); }
  }
  function pause() {
    call++; set("off");
    if (!context) return;
    if (plain) return plain.pause();
    ramp(0, .6);
    setTimeout(() => { if (state === "off") context.suspend(); }, 650);
  }
  const mean = (from, to) => {
    const k = analyser.fftSize / context.sampleRate, a = Math.floor(from * k), b = Math.ceil(to * k);
    let s = 0;
    for (let i = a; i < b; i++) s += bins[i];
    return s / (b - a) / 255;
  };
  // Each band is read against its own recent past, so quiet and loud passages both move the light.
  const within = (k, v, dt) => {
    const r = (reach[k] ??= { low: v - .05, high: v + .05 });
    r.low = Math.min(v, r.low + dt * .025); r.high = Math.max(v, r.high - dt * .025);
    return (v - r.low) / Math.max(.09, r.high - r.low);
  };
  return {
    warm,
    toggle() { if (state === "on") pause(); else if (state !== "loading") start(); },
    play() { if (state !== "on" && state !== "loading") start(); },
    stop() { if (state === "on" || state === "loading") pause(); },
    get on() { return state === "on"; },
    // Each band rises at once and falls slowly, like a lamp filament.
    listen(dt) {
      const want = { bass: 0, mid: 0, high: 0 };
      if (state === "on" && plain) {
        Object.assign(want, pulse(plain.currentTime));
      } else if (state === "on") {
        analyser.getByteFrequencyData(bins);
        want.bass = within("bass", mean(40, 160), dt);
        want.mid = within("mid", mean(250, 2200), dt);
        want.high = within("high", mean(5000, 12000), dt);
      }
      for (const k in level) level[k] += (want[k] - level[k]) * (1 - Math.exp(-dt * (want[k] > level[k] ? 22 : 3.6)));
      return level;
    },
    // The shape of the sound right now, as n heights between -1 and 1.
    string(n) {
      if (state !== "on" || plain) return null;
      analyser.getByteTimeDomainData(wave);
      return Array.from({ length: n }, (_, i) => (wave[Math.floor(i / n * 1100)] - 128) / 128);
    },
  };
}
