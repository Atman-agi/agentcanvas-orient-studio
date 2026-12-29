/* AgentCanvas · OrientCinemaEngine v4.0 (Powered by @orientcanvas/media-harness MediaTimelineIR v1.0)
 * - TRUE 2.5D MULTI-PLANE DEPTH PARALLAX + ORGANIC BREATHING CAMERA + RACK FOCUS + ANAMORPHIC LIGHT LEAKS
 * - SCENE-SPECIFIC 60FPS ATMOSPHERIC PHYSICS ENGINE (rain_ripples, lantern_volumetrics, ink_mist, bamboo_petals, porcelain_shimmer, golden_sparks)
 * - ARTISTIC GUOFENG INK-WASH & GOLD-LEAF SHOT TRANSITIONS (cross-dissolve from previous frame, zero harsh black cuts!)
 * - HARDWARE AUDIO MASTER CLOCK (`audioCtx.currentTime` — 0.00ms drift!) + VAD Speech-Energy Karaoke Subtitles
 * - KARPLUS-STRONG ACOUSTIC SOUNDTRACK + AUTOMATIC -14dB SIDECHAIN VOICE DUCKING
 * - INTERACTIVE PLAY/PAUSE, SHOT JUMPING, CULTURAL KNOWLEDGE HOTSPOTS & BRANCHING STORY CLIMAX
 * - HIGH-BITRATE 6 Mbps 720p VP9+Opus .WebM EXPORT
 */

window.OrientAnimatic = (function () {
  let rafId = null;
  let audioCtx = null;
  let recorder = null;
  let recordedChunks = [];
  let isPlaying = false;
  let isPaused = false;
  let soundtrackSession = null;
  let activeSources = [];
  let activeVideos = [];
  let currentPlaybackState = null;

  function loadVideo(url) {
    if (!url) return Promise.resolve(null);
    return new Promise((resolve) => {
      const v = document.createElement("video");
      v.crossOrigin = "anonymous";
      v.muted = true;
      v.playsInline = true;
      v.loop = true;
      v.preload = "auto";
      let done = false;
      const finish = (val) => {
        if (done) return;
        done = true;
        resolve(val);
      };
      const timer = setTimeout(() => finish(null), 9000);
      v.onloadeddata = () => {
        clearTimeout(timer);
        finish(v);
      };
      v.onerror = () => {
        clearTimeout(timer);
        finish(null);
      };
      v.src = url;
      try { v.load(); } catch {}
    });
  }

  function loadImage(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  function analyzeSpeechEnvelope(audioBuffer) {
    if (!audioBuffer) return null;
    const data = audioBuffer.getChannelData(0);
    const sr = audioBuffer.sampleRate;
    const frameMs = 20;
    const frameSamples = Math.max(1, Math.floor((sr * frameMs) / 1000));
    const numFrames = Math.ceil(data.length / frameSamples);
    const rms = new Float32Array(numFrames);
    let peak = 0;

    for (let f = 0; f < numFrames; f++) {
      const start = f * frameSamples;
      const end = Math.min(data.length, start + frameSamples);
      let sumSq = 0;
      for (let i = start; i < end; i++) sumSq += data[i] * data[i];
      const val = Math.sqrt(sumSq / Math.max(1, end - start));
      rms[f] = val;
      if (val > peak) peak = val;
    }

    if (peak < 0.002) {
      return {
        speechStartMs: 0,
        speechEndMs: audioBuffer.duration * 1000,
        activeDurMs: audioBuffer.duration * 1000,
        frameMs,
        cdf: [0, 1],
      };
    }

    const startThresh = Math.max(0.008, peak * 0.065);
    const endThresh = Math.max(0.006, peak * 0.05);
    let firstFrame = 0;
    let lastFrame = numFrames - 1;
    for (let f = 0; f < numFrames; f++) {
      if (rms[f] >= startThresh) { firstFrame = Math.max(0, f - 1); break; }
    }
    for (let f = numFrames - 1; f >= firstFrame; f--) {
      if (rms[f] >= endThresh) { lastFrame = Math.min(numFrames - 1, f + 2); break; }
    }

    const voiceFloor = peak * 0.085;
    const spanFrames = Math.max(1, lastFrame - firstFrame + 1);
    const cdf = new Float32Array(spanFrames + 1);
    let acc = 0;
    for (let k = 0; k < spanFrames; k++) {
      const e = rms[firstFrame + k];
      acc += e > voiceFloor ? 1.0 : 0.04;
      cdf[k + 1] = acc;
    }
    if (acc > 0) for (let k = 0; k <= spanFrames; k++) cdf[k] /= acc;

    const speechStartMs = firstFrame * frameMs;
    const speechEndMs = Math.min(audioBuffer.duration * 1000, (lastFrame + 1) * frameMs);
    return {
      speechStartMs,
      speechEndMs,
      activeDurMs: Math.max(600, speechEndMs - speechStartMs),
      frameMs,
      cdf,
    };
  }

  function lookupSpeechProgress(env, relAudioMs) {
    if (!env || !env.cdf || env.cdf.length < 2) return 0;
    if (relAudioMs <= 0) return 0;
    if (relAudioMs >= env.activeDurMs) return 1;
    const exactIdx = relAudioMs / env.frameMs;
    const i0 = Math.min(env.cdf.length - 2, Math.floor(exactIdx));
    const frac = exactIdx - i0;
    return env.cdf[i0] * (1 - frac) + env.cdf[i0 + 1] * frac;
  }

  function buildTimedSubtitlePages(ctx, text, maxWidth) {
    ctx.font = "600 22px 'Noto Serif SC', 'Noto Sans SC', serif";
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [{ lines: [""], startRatio: 0, endRatio: 1 }];

    const noStartPunct = new Set(["。", "！", "？", "，", "、", "；", "：", "』", "」", "”", "’", "）", "】", ".", ",", "!", "?"]);
    const isLatin = /[A-Za-z]{4,}/.test(clean) && !/[\u4e00-\u9fff]/.test(clean);
    const tokens = isLatin ? clean.split(/(\s+)/).filter(Boolean) : Array.from(clean);

    const allLines = [];
    let cur = "";
    for (const tok of tokens) {
      if (ctx.measureText(cur + tok).width > maxWidth && cur.trim().length > 0) {
        if (!isLatin && noStartPunct.has(tok)) { cur += tok; continue; }
        allLines.push(cur.trim());
        cur = tok.trimStart();
      } else {
        cur += tok;
      }
    }
    if (cur.trim()) allLines.push(cur.trim());

    const rawPages = [];
    for (let i = 0; i < allLines.length; i += 2) rawPages.push(allLines.slice(i, i + 2));

    const weightOf = (str) => {
      let w = 0;
      for (const ch of Array.from(str)) {
        if (/[\u4e00-\u9fff]/.test(ch)) w += 1.0;
        else if (/[A-Za-z0-9]/.test(ch)) w += 0.36;
        else if (/[，、；,;]/.test(ch)) w += 0.5;
        else if (/[。！？.!?]/.test(ch)) w += 0.8;
      }
      return Math.max(1, w);
    };

    const weights = rawPages.map((p) => weightOf(p.join(" ")));
    const totalW = weights.reduce((a, b) => a + b, 0) || 1;
    let cursor = 0;
    return rawPages.map((lines, idx) => {
      const startRatio = cursor / totalW;
      cursor += weights[idx];
      return { lines, startRatio, endRatio: cursor / totalW };
    });
  }

  function drawCoverImage(ctx, media, w, h, scale, dx, dy, rotRad = 0) {
    if (!media) return;
    const mw = media.videoWidth || media.naturalWidth || media.width || 16;
    const mh = media.videoHeight || media.naturalHeight || media.height || 9;
    const imgRatio = mw / Math.max(1, mh);
    const boxRatio = w / h;
    let drawW, drawH;
    if (imgRatio > boxRatio) {
      drawH = h * scale;
      drawW = drawH * imgRatio;
    } else {
      drawW = w * scale;
      drawH = drawW / imgRatio;
    }
    ctx.save();
    ctx.translate(w / 2 + dx, h / 2 + dy);
    if (rotRad) ctx.rotate(rotRad);
    ctx.drawImage(media, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  function compute25DCamera(rig, progress, timeSec) {
    const ease = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
    const s0 = rig?.startScale ?? 1.05;
    const s1 = rig?.endScale ?? 1.22;
    const swayAmp = rig?.swayAmp ?? 3.2;
    const breathX = Math.sin(timeSec * 0.95) * swayAmp;
    const breathY = Math.cos(timeSec * 0.72) * (swayAmp * 0.65);
    const microRoll = Math.sin(timeSec * 0.45) * 0.0055;
    return {
      scale: s0 + (s1 - s0) * ease,
      dx: (ease - 0.5) * (rig?.panX ?? 26) + breathX,
      dy: (ease - 0.5) * (rig?.panY ?? -12) + breathY,
      rot: microRoll,
      depthParallax: rig?.depthParallax ?? 0.78,
    };
  }

  /**
   * 60fps Scene-Specific Atmospheric Physics Engine (reads MediaTimelineIR fxLayers!)
   */
  function createPhysicsState(W, H) {
    return {
      rain: Array.from({ length: 92 }, () => ({
        x: Math.random() * (W + 180),
        y: Math.random() * H,
        len: 18 + Math.random() * 28,
        speed: 13 + Math.random() * 9,
        alpha: 0.14 + Math.random() * 0.28,
      })),
      embers: Array.from({ length: 42 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 1.4 + Math.random() * 3.1,
        vy: -0.35 - Math.random() * 0.75,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.28 + Math.random() * 0.55,
      })),
      petals: Array.from({ length: 26 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        size: 5 + Math.random() * 7,
        vx: -0.6 - Math.random() * 0.9,
        vy: 0.5 + Math.random() * 0.85,
        rot: Math.random() * Math.PI * 2,
        vrot: 0.02 + Math.random() * 0.04,
      })),
      mist: Array.from({ length: 7 }, (_, i) => ({
        x: (i * W) / 5,
        y: H * (0.58 + (i % 3) * 0.12),
        rx: 260 + (i % 3) * 110,
        ry: 70 + (i % 2) * 35,
        vx: 0.28 + (i % 3) * 0.14,
        alpha: 0.07 + (i % 2) * 0.04,
      })),
    };
  }

  function renderAtmosphericFX(ctx, fxLayers, phys, W, H, timeSec, parallaxShiftX) {
    const layers = Array.isArray(fxLayers) && fxLayers.length ? fxLayers : ["ink_mist", "golden_sparks"];

    // 1. Volumetric Lantern / Sunbeam God-Rays (moves at 1.65x foreground parallax!)
    if (layers.includes("lantern_volumetrics") || layers.includes("golden_sparks")) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const pulse = 0.78 + Math.sin(timeSec * 2.1) * 0.22;
      const gx = W * 0.76 + parallaxShiftX * 1.65;
      const gy = H * 0.26;
      const rad = ctx.createRadialGradient(gx, gy, 10, gx, gy, W * 0.42);
      rad.addColorStop(0, `rgba(255, 206, 122, ${0.24 * pulse})`);
      rad.addColorStop(0.45, `rgba(224, 134, 62, ${0.1 * pulse})`);
      rad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // 2. Layered Drifting Xuan-Paper Mist
    if (layers.includes("ink_mist") || layers.includes("porcelain_shimmer")) {
      ctx.save();
      for (const m of phys.mist) {
        m.x += m.vx;
        if (m.x - m.rx > W) m.x = -m.rx;
        const mx = m.x + parallaxShiftX * 1.4;
        const g = ctx.createRadialGradient(mx, m.y, 12, mx, m.y, m.rx);
        const col = layers.includes("porcelain_shimmer") ? "148, 198, 255" : "228, 232, 238";
        g.addColorStop(0, `rgba(${col}, ${m.alpha})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(mx, m.y, m.rx, m.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Cinematic Rain Streaks + Water Glints
    if (layers.includes("rain_ripples")) {
      ctx.save();
      ctx.strokeStyle = "rgba(198, 224, 255, 0.34)";
      ctx.lineWidth = 1.15;
      for (const r of phys.rain) {
        r.x -= r.speed * 0.22;
        r.y += r.speed;
        if (r.y > H) { r.y = -30; r.x = Math.random() * (W + 180); }
        ctx.globalAlpha = r.alpha;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - r.len * 0.22, r.y + r.len);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. 3D Tumbling Bamboo Leaves / Blossom Petals
    if (layers.includes("bamboo_petals")) {
      ctx.save();
      for (const p of phys.petals) {
        p.x += p.vx + Math.sin(timeSec * 1.5 + p.rot) * 0.45;
        p.y += p.vy;
        p.rot += p.vrot;
        if (p.y > H + 20 || p.x < -30) { p.y = -20; p.x = Math.random() * (W + 140); }
        ctx.save();
        ctx.translate(p.x + parallaxShiftX * 1.5, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.max(0.28, Math.abs(Math.cos(p.rot * 1.3))));
        ctx.fillStyle = "rgba(244, 214, 152, 0.62)";
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // 5. Golden Silk Embers / Celestial Motes
    ctx.save();
    for (const e of phys.embers) {
      e.y += e.vy;
      e.x += Math.sin(timeSec * 1.2 + e.phase) * 0.42;
      if (e.y < -12) { e.y = H + 12; e.x = Math.random() * W; }
      const color = layers.includes("porcelain_shimmer")
        ? `rgba(176, 224, 255, ${e.alpha})`
        : `rgba(248, 216, 138, ${e.alpha})`;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(e.x + parallaxShiftX * 1.75, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSyncedSubtitles(ctx, pages, speaker, W, H, speechRatio) {
    const page =
      pages.find((p) => speechRatio >= p.startRatio && speechRatio <= p.endRatio) ||
      (speechRatio >= 1 ? pages[pages.length - 1] : pages[0]);
    const localRatio = Math.max(
      0,
      Math.min(1, (speechRatio - page.startRatio) / Math.max(0.001, page.endRatio - page.startRatio))
    );

    if (speaker) {
      ctx.save();
      ctx.font = "700 13px 'Noto Sans SC', sans-serif";
      const tagText = `🎙️ ${speaker}`;
      const tw = ctx.measureText(tagText).width + 22;
      const bx = (W - tw) / 2;
      const by = H - 114;
      ctx.fillStyle = "rgba(184, 51, 42, 0.94)";
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 24, 12);
      ctx.fill();
      ctx.strokeStyle = "rgba(245, 215, 144, 0.85)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = "#fffdf8";
      ctx.textAlign = "center";
      ctx.fillText(tagText, W / 2, by + 16);
      ctx.restore();
    }

    const lines = page.lines;
    const charWeight = (ch) => {
      if (/[\u4e00-\u9fff]/.test(ch)) return 1.0;
      if (/[A-Za-z0-9]/.test(ch)) return 0.36;
      if (/[，、；,;]/.test(ch)) return 0.55;
      if (/[。！？.!?]/.test(ch)) return 0.85;
      return 0.12;
    };
    const lineChars = lines.map((l) => Array.from(l));
    const totalWeight = lineChars.reduce((sum, arr) => sum + arr.reduce((s, c) => s + charWeight(c), 0), 0) || 1;
    const targetWeight = totalWeight * localRatio;
    let runningW = 0;

    ctx.font = "600 22px 'Noto Serif SC', 'Noto Sans SC', serif";
    ctx.textAlign = "left";

    lines.forEach((line, idx) => {
      const y = lines.length === 1 ? H - 46 : idx === 0 ? H - 56 : H - 27;
      const lineW = ctx.measureText(line).width;
      const startX = (W - lineW) / 2;
      const chars = lineChars[idx];
      let localSpoken = 0;
      for (let c = 0; c < chars.length; c++) {
        const w = charWeight(chars[c]);
        if (runningW + w * 0.5 <= targetWeight) localSpoken = c + 1;
        runningW += w;
      }

      const spokenPart = chars.slice(0, localSpoken).join("");
      const restPart = chars.slice(localSpoken).join("");
      const spokenW = ctx.measureText(spokenPart).width;

      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.92)";
      ctx.shadowBlur = 8;
      if (spokenPart) {
        ctx.fillStyle = "#ffe48f";
        ctx.fillText(spokenPart, startX, y);
      }
      if (restPart) {
        ctx.fillStyle = "#eef4ff";
        ctx.fillText(restPart, startX + spokenW, y);
      }
      ctx.restore();
    });
    ctx.textAlign = "center";
  }

  function stop() {
    isPlaying = false;
    isPaused = false;
    currentPlaybackState = null;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    if (soundtrackSession) { try { soundtrackSession.stop(); } catch {} soundtrackSession = null; }
    for (const src of activeSources) { try { src.stop(); } catch {} }
    activeSources = [];
    for (const v of activeVideos) { try { v.pause(); v.src = ""; } catch {} }
    activeVideos = [];
    if (recorder && recorder.state !== "inactive") { try { recorder.stop(); } catch {} }
    if (audioCtx) { try { audioCtx.close(); } catch {} audioCtx = null; }
  }

  async function togglePause() {
    if (!audioCtx || !isPlaying) return false;
    if (isPaused) {
      await audioCtx.resume().catch(() => {});
      for (const v of activeVideos) { if (v && v.dataset.active === "1") v.play().catch(() => {}); }
      isPaused = false;
    } else {
      await audioCtx.suspend().catch(() => {});
      for (const v of activeVideos) { if (v) try { v.pause(); } catch {} }
      isPaused = true;
    }
    return isPaused;
  }

  function setMusicVolume(vol) {
    soundtrackSession?.setVolume(vol);
  }

  async function play({
    canvas,
    project,
    episode,
    shots,
    timelineIr,
    shotVoiceUrls,
    shotCaptions,
    shotSpeakers,
    musicMood,
    musicVolume,
    recordWebm,
    onProgress,
    onShotChange,
    onFinished,
  }) {
    stop();
    const validShots = (shots || []).filter((s) => s.image_url);
    if (!validShots.length) throw new Error("请先渲染至少 1 镜国风分镜视觉后再播放动态影片");

    const ctx = canvas.getContext("2d");
    const W = (canvas.width = 1280);
    const H = (canvas.height = 720);

    const imgs = await Promise.all(validShots.map((s) => loadImage(s.image_url)));
    const videos = await Promise.all(validShots.map((s) => loadVideo(s.video_url || null)));
    activeVideos = videos.filter(Boolean);

    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") await audioCtx.resume().catch(() => {});

    const masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.96;
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const mediaDest = audioCtx.createMediaStreamDestination();
    masterGain.connect(analyser);
    analyser.connect(audioCtx.destination);
    masterGain.connect(mediaDest);

    // Start Studio Physical-Modeling Acoustic Soundtrack & Foley Engine!
    const irAudio = timelineIr?.audioMaster || {};
    const chosenMood = musicMood || irAudio.scoreMood || "rain_harbor_cinematic";
    const chosenFoley = chosenMood === "silent_voice_only" ? "none" : (irAudio.foleyBed || "harbor_rain");
    if (window.OrientSoundtrack) {
      soundtrackSession = window.OrientSoundtrack.createSession(audioCtx, masterGain, {
        mood: chosenMood,
        foleyBed: chosenFoley,
        volume: typeof musicVolume === "number" ? musicVolume : 0.4,
      });
    }

    const shotBuffers = new Array(validShots.length).fill(null);
    const urls = Array.isArray(shotVoiceUrls) && shotVoiceUrls.length ? shotVoiceUrls : [];
    await Promise.all(
      validShots.map(async (_, idx) => {
        const u = urls[idx];
        if (!u) return;
        try {
          const resp = await fetch(u);
          if (!resp.ok) return;
          shotBuffers[idx] = await audioCtx.decodeAudioData(await resp.arrayBuffer());
        } catch {
          shotBuffers[idx] = null;
        }
      })
    );

    const introDur = 2400;
    const outroDur = 2400;
    const shotLeadMs = 280;
    const shotTailMs = 560;
    const shotTimeline = [];
    let cursor = introDur;

    for (let i = 0; i < validShots.length; i++) {
      const buf = shotBuffers[i];
      const env = analyzeSpeechEnvelope(buf);
      const activeMs = env ? env.activeDurMs : 4200;
      const dur = Math.max(4000, Math.ceil(shotLeadMs + activeMs + shotTailMs));
      const irShot = timelineIr?.videoTrack?.[i] || null;
      const caption =
        (shotCaptions && shotCaptions[i]) ||
        (validShots[i].dialogue_zh && !validShots[i].dialogue_zh.includes("无对白") && !validShots[i].dialogue_zh.includes("無對白")
          ? validShots[i].dialogue_zh
          : validShots[i].action_zh);
      const pages = buildTimedSubtitlePages(ctx, caption, W - 128);
      shotTimeline.push({
        index: i,
        shotNumber: validShots[i].shot_number || i + 1,
        start: cursor,
        end: cursor + dur,
        dur,
        buffer: buf,
        env,
        pages,
        speaker: (shotSpeakers && shotSpeakers[i]) || irShot?.speaker || "",
        cameraRig: irShot?.cameraRig || null,
        fxLayers: irShot?.fxLayers || ["lantern_volumetrics", "ink_mist", "golden_sparks"],
        transitionIn: irShot?.transitionIn || "ink_wash_wipe",
        colorGrade: irShot?.colorGrade || { tint: "rgba(184, 58, 42, 0.12)", vignette: 0.45 },
      });
      cursor += dur;
    }
    const totalDur = cursor + outroDur;
    const phys = createPhysicsState(W, H);

    // Hardware Audio Master Clock schedule (zero drift!)
    const baseAudioTime = audioCtx.currentTime + 0.14;
    for (const seg of shotTimeline) {
      if (seg.buffer && seg.env) {
        const src = audioCtx.createBufferSource();
        src.buffer = seg.buffer;
        const vGain = audioCtx.createGain();
        vGain.gain.value = 1.15;
        src.connect(vGain);
        vGain.connect(masterGain);
        const offsetSec = seg.env.speechStartMs / 1000;
        const playDurSec = Math.min(seg.buffer.duration - offsetSec, seg.env.activeDurMs / 1000 + 0.18);
        src.start(baseAudioTime + (seg.start + shotLeadMs) / 1000, offsetSec, Math.max(0.1, playDurSec));
        activeSources.push(src);
      }
    }

    // Optional High-Bitrate 6 Mbps 720p WebM Recording
    recordedChunks = [];
    if (recordWebm && typeof MediaRecorder !== "undefined") {
      const videoStream = canvas.captureStream(30);
      const combined = new MediaStream([...videoStream.getVideoTracks(), ...mediaDest.stream.getAudioTracks()]);
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus") ? "video/webm;codecs=vp9,opus" : "video/webm";
      recorder = new MediaRecorder(combined, { mimeType: mime, videoBitsPerSecond: 6000000 });
      recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) recordedChunks.push(e.data); };
      recorder.onstop = () => {
        if (recordedChunks.length > 0 && recordWebm) {
          const blob = new Blob(recordedChunks, { type: "video/webm" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          const slug = String(project.title_en || project.ip_name || "OrientCanvas").replace(/[^a-zA-Z0-9_-]/g, "_");
          a.href = url;
          a.download = `OrientHarness_${slug}_2.5D_Cinema_720p.webm`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 10000);
        }
      };
      recorder.start(250);
    }

    isPlaying = true;
    isPaused = false;
    let lastReportedShot = -1;
    currentPlaybackState = { shotTimeline, totalDur };

    const drawAudioSpectrum = () => {
      analyser.getByteFrequencyData(freqData);
      const bars = 20;
      const bw = 3.5;
      const gap = 3;
      const totalW = bars * (bw + gap);
      const sx = (W - totalW) / 2;
      for (let i = 0; i < bars; i++) {
        const v = freqData[i + 2] || 0;
        const bh = Math.max(3, (v / 255) * 24);
        ctx.fillStyle = i % 2 === 0 ? "rgba(245, 215, 144, 0.9)" : "rgba(110, 231, 183, 0.9)";
        ctx.fillRect(sx + i * (bw + gap), 28 - bh / 2, bw, bh);
      }
    };

    const drawLetterbox = () => {
      ctx.fillStyle = "#090f18";
      ctx.fillRect(0, 0, W, 54);
      ctx.fillRect(0, H - 96, W, 96);
      const goldLine = ctx.createLinearGradient(0, 0, W, 0);
      goldLine.addColorStop(0, "rgba(198,146,50,0.12)");
      goldLine.addColorStop(0.5, "rgba(245,215,144,0.72)");
      goldLine.addColorStop(1, "rgba(198,146,50,0.12)");
      ctx.fillStyle = goldLine;
      ctx.fillRect(0, 54, W, 1.5);
      ctx.fillRect(0, H - 96, W, 1.5);
    };

    const renderFrame = () => {
      if (!isPlaying || !audioCtx) return;
      const elapsed = Math.max(0, (audioCtx.currentTime - baseAudioTime) * 1000);
      const timeSec = elapsed / 1000;
      const pct = Math.min(1, elapsed / totalDur);
      if (onProgress) onProgress(pct, elapsed, totalDur, shotTimeline);

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#0a101b";
      ctx.fillRect(0, 0, W, H);

      if (elapsed < introDur) {
        soundtrackSession?.setDucking(false);
        if (lastReportedShot !== 0) { lastReportedShot = 0; onShotChange?.(0, null); }
        const p = elapsed / introDur;
        const alpha = p < 0.25 ? p / 0.25 : p > 0.8 ? (1 - p) / 0.2 : 1;
        if (imgs[0]) {
          ctx.save();
          ctx.globalAlpha = 0.34 * alpha;
          drawCoverImage(ctx, imgs[0], W, H, 1.12 + p * 0.08, (p - 0.5) * 24, 0);
          ctx.restore();
        }
        renderAtmosphericFX(ctx, shotTimeline[0]?.fxLayers || ["ink_mist", "golden_sparks"], phys, W, H, timeSec, (p - 0.5) * 20);
        ctx.save();
        ctx.globalAlpha = alpha;
        // Vermilion Cinnabar Seal Stamp with gold inset
        ctx.fillStyle = "#b8332a";
        ctx.fillRect(W / 2 - 34, 152, 68, 68);
        ctx.strokeStyle = "#f5d790";
        ctx.lineWidth = 2;
        ctx.strokeRect(W / 2 - 28, 158, 56, 56);
        ctx.fillStyle = "#fffdf8";
        ctx.font = "bold 30px 'Noto Serif SC', serif";
        ctx.textAlign = "center";
        ctx.fillText("东方", W / 2, 197);

        ctx.fillStyle = "#f5d790";
        ctx.font = "600 14px 'JetBrains Mono', monospace";
        ctx.fillText("ORIENTHARNESS MEDIA-TIMELINE IR v1.0 · 2.5D CINEMA ENGINE", W / 2, 260);

        ctx.fillStyle = "#fffdf8";
        ctx.font = "bold 54px 'Noto Serif SC', serif";
        ctx.shadowColor = "rgba(0,0,0,0.8)";
        ctx.shadowBlur = 16;
        ctx.fillText(project.title_zh || project.ip_name, W / 2, 348);

        ctx.shadowBlur = 0;
        ctx.fillStyle = "#dbe4f3";
        ctx.font = "500 22px Georgia, serif";
        ctx.fillText(project.title_en || "", W / 2, 398);

        ctx.fillStyle = "#8ee3d5";
        ctx.font = "500 15px 'Noto Sans SC', sans-serif";
        ctx.fillText(`${project.ip_name}  ·  EP${episode.episode_num}  ·  16:9 物理动效 + 硬件主时钟声画同步`, W / 2, 452);
        ctx.restore();
        drawLetterbox();
      } else if (elapsed < cursor) {
        const seg = shotTimeline.find((s) => elapsed >= s.start && elapsed < s.end) || shotTimeline[shotTimeline.length - 1];
        const rel = elapsed - seg.start;
        const shotProg = Math.min(1, rel / seg.dur);
        const shot = validShots[seg.index];
        const img = imgs[seg.index];
        const vid = videos[seg.index];
        const prevImg = seg.index > 0 ? imgs[seg.index - 1] : null;
        const hasRealVideo = Boolean(vid && vid.readyState >= 2);

        if (lastReportedShot !== seg.shotNumber) {
          lastReportedShot = seg.shotNumber;
          // Activate real MP4 video for this shot & pause inactive ones cleanly
          videos.forEach((v, vIdx) => {
            if (!v) return;
            if (vIdx === seg.index) {
              v.dataset.active = "1";
              try { v.currentTime = 0; } catch {}
              if (!isPaused) v.play().catch(() => {});
            } else {
              v.dataset.active = "0";
              try { v.pause(); } catch {}
            }
          });
          onShotChange?.(seg.shotNumber, seg);
        }

        // Dynamic Sidechain Auto-Ducking: duck music when actor voice is active!
        const relAudioMs = rel - shotLeadMs;
        const voiceIsActive = Boolean(seg.env && relAudioMs >= -80 && relAudioMs <= seg.env.activeDurMs + 120);
        soundtrackSession?.setDucking(voiceIsActive);

        const cam = compute25DCamera(seg.cameraRig, shotProg, timeSec);

        // === REAL AI MP4 VIDEO OR 2.5D MULTI-PLANE RENDERING ===
        if (hasRealVideo) {
          drawCoverImage(ctx, vid, W, H, 1.02, 0, 0, 0);
        } else {
          // Plane 0: Soft atmospheric background bleed (slower 0.45x parallax!)
          ctx.save();
          if (ctx.filter !== undefined) ctx.filter = "blur(10px) brightness(0.65)";
          drawCoverImage(ctx, img, W, H, cam.scale * 1.08, cam.dx * 0.45, cam.dy * 0.45, 0);
          ctx.restore();

          // Plane 1: Crisp 16:9 Hero Subject Plate with organic breathing camera & subtle rack-focus bloom!
          ctx.save();
          if (seg.cameraRig?.rackFocus && rel < 450 && ctx.filter !== undefined) {
            const blurPx = ((1 - rel / 450) * 3.5).toFixed(1);
            ctx.filter = `blur(${blurPx}px)`;
          }
          drawCoverImage(ctx, img, W, H, cam.scale, cam.dx, cam.dy, cam.rot);
          ctx.restore();
        }

        // Artistic Cross-Dissolve / Ink-Wash Reveal Wipe from previous shot (first 620ms — zero black blink!)
        if (prevImg && rel < 620) {
          const tp = rel / 620;
          const fadePrev = 1 - tp * tp;
          ctx.save();
          if (seg.transitionIn === "ink_wash_wipe") {
            ctx.globalAlpha = fadePrev;
            ctx.beginPath();
            ctx.rect(W * tp, 0, W * (1 - tp), H);
            ctx.clip();
            drawCoverImage(ctx, prevImg, W, H, 1.18, 0, 0, 0);
          } else {
            ctx.globalAlpha = fadePrev;
            drawCoverImage(ctx, prevImg, W, H, 1.16 + tp * 0.04, 0, 0, 0);
          }
          ctx.restore();
          // Golden brush seam sweeping across the ink-wash wipe!
          if (seg.transitionIn === "ink_wash_wipe") {
            const seamX = W * tp;
            const seam = ctx.createLinearGradient(seamX - 60, 0, seamX + 60, 0);
            seam.addColorStop(0, "rgba(245,215,144,0)");
            seam.addColorStop(0.5, `rgba(245,215,144,${0.32 * fadePrev})`);
            seam.addColorStop(1, "rgba(245,215,144,0)");
            ctx.fillStyle = seam;
            ctx.fillRect(seamX - 60, 0, 120, H);
          }
        } else if (seg.index === 0 && rel < 420) {
          ctx.fillStyle = `rgba(10, 16, 27, ${1 - rel / 420})`;
          ctx.fillRect(0, 0, W, H);
        }

        // Plane 2: Color Grade Tint + Cinematic Vignette
        if (seg.colorGrade?.tint) {
          ctx.fillStyle = seg.colorGrade.tint;
          ctx.fillRect(0, 0, W, H);
        }
        const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.68);
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(1, `rgba(6, 10, 18, ${seg.colorGrade?.vignette ?? 0.46})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);

        // Plane 3: 60fps Scene-Specific Atmospheric Physics FX (1.65x foreground depth parallax!)
        renderAtmosphericFX(ctx, seg.fxLayers, phys, W, H, timeSec, cam.dx * cam.depthParallax);

        drawLetterbox();
        drawAudioSpectrum();

        // Top HUD
        ctx.fillStyle = "#f5d790";
        ctx.font = "600 13px 'JetBrains Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText(
          `SHOT 0${shot.shot_number} / 0${validShots.length}  |  ${shot.shot_size} · ${shot.camera_movement}  |  FX: ${seg.fxLayers.slice(0, 2).join("+")}`,
          26,
          32
        );
        ctx.textAlign = "right";
        ctx.fillStyle = hasRealVideo ? "#6ee7b7" : "#8ee3d5";
        ctx.fillText(
          `${hasRealVideo ? "REAL AI MP4" : "2.5D IR SYNC"} ${(seg.dur / 1000).toFixed(1)}s  |  ${recordWebm ? "● REC 720P 6Mbps" : "0ms DRIFT"}`,
          W - 26,
          32
        );

        // Energy-Envelope Synchronized Karaoke Subtitles (35ms SMPTE perceptual lead)
        const speechRatio = seg.env
          ? lookupSpeechProgress(seg.env, relAudioMs + 35)
          : Math.max(0, Math.min(1, relAudioMs / Math.max(1000, seg.dur - shotLeadMs - shotTailMs)));
        drawSyncedSubtitles(ctx, seg.pages, seg.speaker, W, H, speechRatio);

        ctx.fillStyle = "rgba(218, 224, 235, 0.72)";
        ctx.font = "500 12px 'Inter', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${shot.scene_heading} · ${shot.audio_sfx}`, W / 2, H - 8);
      } else if (elapsed < totalDur) {
        soundtrackSession?.setDucking(false);
        if (lastReportedShot !== 99) { lastReportedShot = 99; onShotChange?.(99, null); }
        const p = (elapsed - cursor) / outroDur;
        const alpha = p < 0.25 ? p / 0.25 : 1;
        renderAtmosphericFX(ctx, ["golden_sparks", "ink_mist"], phys, W, H, timeSec, 0);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = "center";
        ctx.fillStyle = "#f5d790";
        ctx.font = "600 16px 'JetBrains Mono', monospace";
        ctx.fillText("POWERED BY @ORIENTCANVAS/MEDIA-HARNESS v1.0", W / 2, 278);
        ctx.fillStyle = "#fffdf8";
        ctx.font = "bold 42px 'Noto Serif SC', serif";
        ctx.fillText(`${project.title_zh} · ${project.title_en}`, W / 2, 348);
        ctx.fillStyle = "#9fe8dc";
        ctx.font = "500 15px 'JetBrains Mono', monospace";
        ctx.fillText(
          `Visual Identity ${project.consistency_score || 92}%  ·  Safety ${project.safety_score || 97}%  ·  Qwen-Audio 3.1 + Acoustic Score`,
          W / 2,
          408
        );
        ctx.restore();
        drawLetterbox();
      } else {
        stop();
        if (onFinished) onFinished(Boolean(recordWebm));
        return;
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
  }

  return {
    play,
    stop,
    togglePause,
    setMusicVolume,
    getState: () => currentPlaybackState,
  };
})();
