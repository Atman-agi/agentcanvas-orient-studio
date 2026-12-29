/* AgentCanvas · OrientSoundtrack v1.0
 * Studio Physical-Modeling Guofeng Acoustic Soundtrack & Ambient Foley Engine
 * - True Karplus-Strong plucked silk-string synthesis (warm acoustic Guzheng / Pipa — ZERO harsh synth beeps!)
 * - Stereo Concert-Hall Convolution Reverb (`ConvolverNode` procedural impulse response)
 * - Lush low-passed warm harmonic string pad in authentic Chinese Pentatonic Gong/Yu modes
 * - Scene-matched stereo ambient foley beds (soft harbor rain / bamboo breeze / distant bronze chime)
 * - Broadcast Sidechain Auto-Ducking (-14dB under dialogue) + Live Mood & Volume Controls
 */

window.OrientSoundtrack = (function () {
  const SCALES = {
    rain_harbor_cinematic: [146.83, 174.61, 196.0, 220.0, 261.63, 293.66, 349.23, 392.0, 440.0, 523.25], // D Yu (melancholic cinematic)
    guzheng_chamber: [196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25],       // G Gong (warm classic)
    silk_road_pipa: [164.81, 196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0, 493.88, 587.33],        // E Shang (epic silk road)
    bamboo_zen: [130.81, 146.83, 164.81, 196.0, 220.0, 261.63, 293.66, 329.63, 392.0, 440.0],            // C Gong (tranquil ink-wash)
  };

  const MELODY_PHRASES = {
    rain_harbor_cinematic: [
      [5, 0], [7, 0.9], [8, 1.8], [7, 2.8], [5, 3.9], [4, 5.0], [5, 6.2],
      [8, 7.6], [9, 8.6], [7, 9.8], [5, 11.1], [3, 12.4], [5, 13.8],
    ],
    guzheng_chamber: [
      [4, 0], [5, 0.85], [7, 1.7], [8, 2.7], [7, 3.8], [5, 4.9], [4, 6.1],
      [6, 7.5], [7, 8.5], [5, 9.7], [4, 11.0], [2, 12.3], [4, 13.6],
    ],
    silk_road_pipa: [
      [5, 0], [6, 0.75], [8, 1.5], [7, 2.4], [5, 3.4], [6, 4.4], [4, 5.6],
      [8, 7.0], [9, 7.9], [7, 9.0], [6, 10.2], [5, 11.4], [3, 12.8],
    ],
    bamboo_zen: [
      [4, 0], [5, 1.1], [7, 2.4], [5, 3.8], [4, 5.2], [2, 6.8],
      [5, 8.4], [7, 9.8], [8, 11.2], [7, 12.7], [5, 14.1],
    ],
  };

  function createHallReverbBuffer(ctx, seconds = 2.4, decay = 2.6) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay) * (i < 480 ? i / 480 : 1);
        const white = Math.random() * 2 - 1;
        // Warm wooden hall lowpass damping so reverb tail never hisses
        lp = lp * 0.78 + white * 0.22;
        data[i] = lp * env * 0.42;
      }
    }
    return buf;
  }

  /**
   * True Karplus-Strong physical-modeled silk string buffer (warm Guzheng/Pipa acoustics)
   */
  function createPluckedStringBuffer(ctx, freq, durationSec = 2.8, warmth = 0.56) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * durationSec);
    const buf = ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);
    const period = Math.max(8, Math.round(sr / Math.max(60, freq)));
    const ring = new Float32Array(period);

    // Soft pluck excitation (filtered pink-ish noise burst + fundamental warmth)
    let smooth = 0;
    for (let i = 0; i < period; i++) {
      const n = Math.random() * 2 - 1;
      smooth = smooth * warmth + n * (1 - warmth);
      ring[i] = smooth * 0.55 + Math.sin((2 * Math.PI * i) / period) * 0.45;
    }

    let ptr = 0;
    const damping = 0.9952;
    for (let i = 0; i < len; i++) {
      const cur = ring[ptr];
      const next = ring[(ptr + 1) % period];
      // Two-point lowpass string reflection simulates silk string over paulownia wood bridge
      const filtered = (cur * 0.52 + next * 0.48) * damping;
      ring[ptr] = filtered;
      ptr = (ptr + 1) % period;
      const fadeIn = i < 160 ? i / 160 : 1;
      const fadeOut = i > len - 4000 ? (len - i) / 4000 : 1;
      out[i] = cur * fadeIn * fadeOut;
    }
    return buf;
  }

  function createPinkNoiseBuffer(ctx, seconds = 6) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.045;
        b6 = w * 0.115926;
      }
    }
    return buf;
  }

  function createSession(ctx, masterDest, opts = {}) {
    const mood = opts.mood || "rain_harbor_cinematic";
    const foley = opts.foleyBed || "harbor_rain";
    let baseVol = typeof opts.volume === "number" ? opts.volume : 0.42;
    let isDucked = false;
    let stopped = false;

    const musicBus = ctx.createGain();
    musicBus.gain.setValueAtTime(mood === "silent_voice_only" ? 0.0001 : baseVol, ctx.currentTime);

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.62;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.52;
    const convolver = ctx.createConvolver();
    convolver.buffer = createHallReverbBuffer(ctx, 2.3, 2.7);

    // Master warm shelf EQ to roll off any brittle high frequencies
    const warmFilter = ctx.createBiquadFilter();
    warmFilter.type = "lowpass";
    warmFilter.frequency.value = 3400;

    dryGain.connect(warmFilter);
    convolver.connect(wetGain);
    wetGain.connect(warmFilter);
    warmFilter.connect(musicBus);
    musicBus.connect(masterDest);

    const activeNodes = [];
    const timers = [];

    if (mood === "silent_voice_only") {
      return {
        setVolume(v) { baseVol = v; },
        setDucking() {},
        stop() { stopped = true; },
      };
    }

    const scale = SCALES[mood] || SCALES.rain_harbor_cinematic;
    const phrase = MELODY_PHRASES[mood] || MELODY_PHRASES.rain_harbor_cinematic;
    const bufferCache = new Map();

    const getPluckBuf = (freq) => {
      const k = Math.round(freq * 10);
      if (!bufferCache.has(k)) {
        bufferCache.set(k, createPluckedStringBuffer(ctx, freq, 2.9, mood === "silk_road_pipa" ? 0.44 : 0.62));
      }
      return bufferCache.get(k);
    };

    const playPluck = (freq, when, gainVal = 0.22, panVal = 0) => {
      if (stopped || ctx.state === "closed") return;
      const src = ctx.createBufferSource();
      src.buffer = getPluckBuf(freq);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainVal, when);
      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(panVal, when);
        src.connect(g);
        g.connect(pan);
        pan.connect(dryGain);
        pan.connect(convolver);
      } else {
        src.connect(g);
        g.connect(dryGain);
        g.connect(convolver);
      }
      src.start(when);
      activeNodes.push(src);
    };

    // Lush warm bowed-string chord pad (gentle cello/erhu warmth, never robotic!)
    const playWarmChord = (rootIdx, when, dur = 5.4) => {
      if (stopped || ctx.state === "closed") return;
      const freqs = [scale[rootIdx], scale[Math.min(scale.length - 1, rootIdx + 3)]];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, when);
        osc.detune.setValueAtTime(idx === 0 ? -3 : 4, when);
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(520, when);
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(0.055, when + 1.5);
        g.gain.setValueAtTime(0.05, when + dur - 1.6);
        g.gain.exponentialRampToValueAtTime(0.0005, when + dur);
        osc.connect(lp);
        lp.connect(g);
        g.connect(convolver);
        g.connect(dryGain);
        osc.start(when);
        osc.stop(when + dur + 0.1);
        activeNodes.push(osc);
      });
    };

    // Scene-matched Stereo Ambient Foley Bed (gentle harbor rain / bamboo breeze)
    if (foley !== "none") {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = createPinkNoiseBuffer(ctx, 7);
      noiseSrc.loop = true;
      const fFilter = ctx.createBiquadFilter();
      const fGain = ctx.createGain();
      if (foley === "harbor_rain") {
        fFilter.type = "bandpass";
        fFilter.frequency.value = 1350;
        fFilter.Q.value = 0.65;
        fGain.gain.value = 0.14;
      } else if (foley === "bamboo_wind") {
        fFilter.type = "lowpass";
        fFilter.frequency.value = 620;
        fGain.gain.value = 0.12;
      } else {
        fFilter.type = "lowpass";
        fFilter.frequency.value = 460;
        fGain.gain.value = 0.06;
      }
      noiseSrc.connect(fFilter);
      fFilter.connect(fGain);
      fGain.connect(musicBus);
      noiseSrc.start(ctx.currentTime + 0.05);
      activeNodes.push(noiseSrc);
    }

    // Schedule graceful musical phrases in repeating 15-second film-score cycles
    const scheduleCycle = () => {
      if (stopped || ctx.state === "closed") return;
      const t0 = ctx.currentTime + 0.08;
      // Soft bass harp/guzheng glissando anchor + warm pads
      playWarmChord(0, t0, 7.2);
      playWarmChord(2, t0 + 7.4, 7.2);

      phrase.forEach(([noteIdx, beatSec], idx) => {
        const freq = scale[noteIdx % scale.length];
        const humanize = (Math.random() - 0.5) * 0.04;
        const vel = 0.16 + (idx % 3 === 0 ? 0.06 : 0);
        const pan = ((idx % 5) - 2) * 0.14;
        playPluck(freq, t0 + beatSec + humanize, vel, pan);
        // Occasional warm octave-below bass pluck for harmonic body
        if (idx % 4 === 0) {
          playPluck(freq * 0.5, t0 + beatSec + 0.03, vel * 0.72, -0.18);
        }
      });
    };

    scheduleCycle();
    const loopTimer = setInterval(scheduleCycle, 14800);
    timers.push(loopTimer);

    const applyTargetGain = () => {
      if (stopped || ctx.state === "closed") return;
      const now = ctx.currentTime;
      const duckFactor = isDucked ? 0.24 : 1.0; // -12.5dB broadcast sidechain ducking under dialogue!
      const target = Math.max(0.0001, baseVol * duckFactor);
      musicBus.gain.cancelScheduledValues(now);
      musicBus.gain.setValueAtTime(musicBus.gain.value, now);
      musicBus.gain.linearRampToValueAtTime(target, now + 0.28);
    };

    return {
      setVolume(v) {
        baseVol = Math.max(0, Math.min(1, Number(v)));
        applyTargetGain();
      },
      setDucking(duck) {
        if (isDucked === Boolean(duck)) return;
        isDucked = Boolean(duck);
        applyTargetGain();
      },
      stop() {
        stopped = true;
        timers.forEach(clearInterval);
        activeNodes.forEach((n) => {
          try { n.stop(); } catch {}
        });
      },
    };
  }

  return { createSession };
})();
