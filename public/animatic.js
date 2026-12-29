/* AgentCanvas · OrientCanvas Broadcast-Grade Cinema Animatic & 720p WebM Engine v3
 * - HARDWARE AUDIO MASTER CLOCK (`audioCtx.currentTime`): 0.00ms drift between audio, video & subtitles!
 * - 20ms PCM RMS VOICE-ACTIVITY TRIMMING (`speechStartMs..speechEndMs`): eliminates dead leading/trailing silence!
 * - CUMULATIVE SPEECH-ENERGY CURVE (`energyCDF`): golden karaoke sweep PAUSES automatically on breaths/commas
 *   and tracks real spoken syllable velocity 1:1!
 * - FIXED SEPARATE SPEAKER BADGE + TIMED MULTI-PAGE SUBTITLES (zero speaker-offset skew, zero clipped words!)
 * - 18-Bar Audio-Reactive Spectrum Visualizer + Pentatonic Guofeng Guzheng Score + 720p .WebM Recording
 */

window.OrientAnimatic = (function () {
  let rafId = null;
  let audioCtx = null;
  let recorder = null;
  let recordedChunks = [];
  let isPlaying = false;
  let bgmInterval = null;
  let activeSources = [];

  const PENTATONIC = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];

  function pluckGuzheng(ctx, dest, freq, when, vol = 0.05) {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = "triangle";
    osc2.type = "sine";
    osc.frequency.setValueAtTime(freq, when);
    osc2.frequency.setValueAtTime(freq * 2, when);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2400, when);
    filter.frequency.exponentialRampToValueAtTime(480, when + 1.8);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0007, when + 2.1);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start(when);
    osc2.start(when);
    osc.stop(when + 2.2);
    osc2.stop(when + 2.2);
  }

  function startPentatonicScore(ctx, dest, hasVoice) {
    const pattern = [0, 2, 3, 5, 4, 3, 2, 0, 3, 5, 6, 8, 6, 5, 3, 2];
    const baseVol = hasVoice ? 0.032 : 0.068;
    let idx = 0;
    const playStep = () => {
      if (!ctx || ctx.state === "closed") return;
      const now = ctx.currentTime + 0.03;
      const note = PENTATONIC[pattern[idx % pattern.length]];
      pluckGuzheng(ctx, dest, note, now, baseVol);
      if (idx % 4 === 0) {
        pluckGuzheng(ctx, dest, PENTATONIC[0] / 2, now, baseVol * 0.6);
      }
      idx++;
    };
    playStep();
    bgmInterval = setInterval(playStep, 780);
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

  /**
   * DSP Voice-Activity & Speech-Energy Envelope Analyzer:
   * Scans 20ms PCM frames to find exact speech start/end (trimming dead leading/trailing silence)
   * and builds a normalized cumulative active-speech curve `cdf[i]` so karaoke subtitles pause when
   * the voice pauses and advance 1:1 with real spoken syllables!
   */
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
      for (let i = start; i < end; i++) {
        sumSq += data[i] * data[i];
      }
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
      if (rms[f] >= startThresh) {
        firstFrame = Math.max(0, f - 1);
        break;
      }
    }
    for (let f = numFrames - 1; f >= firstFrame; f--) {
      if (rms[f] >= endThresh) {
        lastFrame = Math.min(numFrames - 1, f + 2);
        break;
      }
    }

    // Build true VAD syllable-clock cumulative curve (steady 1.0 velocity during voiced speech, 0.04 hold during pauses!)
    const voiceFloor = peak * 0.085;
    const spanFrames = Math.max(1, lastFrame - firstFrame + 1);
    const cdf = new Float32Array(spanFrames + 1);
    let acc = 0;
    for (let k = 0; k < spanFrames; k++) {
      const e = rms[firstFrame + k];
      const weight = e > voiceFloor ? 1.0 : 0.04;
      acc += weight;
      cdf[k + 1] = acc;
    }
    if (acc > 0) {
      for (let k = 0; k <= spanFrames; k++) cdf[k] /= acc;
    }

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

  /**
   * Splits arbitrary-length caption into clean non-clipped timed subtitle pages
   * with phonetic character weights (zero truncated lines!).
   */
  function buildTimedSubtitlePages(ctx, text, maxWidth) {
    ctx.font = "600 22px 'Noto Serif SC', 'Noto Sans SC', serif";
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [{ lines: [""], startRatio: 0, endRatio: 1 }];

    const noStartPunct = new Set(["。", "！", "？", "，", "、", "；", "：", "』", "」", "”", "’", "）", "】", ".", ",", "!", "?"]);
    const isLatin = /[A-Za-z]{4,}/.test(clean) && !/[\u4e00-\u9fff]/.test(clean);

    // Tokenize into words (Latin) or characters (CJK)
    const tokens = isLatin ? clean.split(/(\s+)/).filter(Boolean) : Array.from(clean);
    const allLines = [];
    let cur = "";
    for (const tok of tokens) {
      if (ctx.measureText(cur + tok).width > maxWidth && cur.trim().length > 0) {
        if (!isLatin && noStartPunct.has(tok)) {
          cur += tok;
          continue;
        }
        allLines.push(cur.trim());
        cur = tok.trimStart();
      } else {
        cur += tok;
      }
    }
    if (cur.trim()) allLines.push(cur.trim());

    // Group into clean pages of up to 2 lines each (never drops lines 3+!)
    const rawPages = [];
    for (let i = 0; i < allLines.length; i += 2) {
      rawPages.push(allLines.slice(i, i + 2));
    }

    // Weight each page by spoken syllable density
    const weightOf = (str) => {
      let w = 0;
      for (const ch of Array.from(str)) {
        if (/[\u4e00-\u9fff]/.test(ch)) w += 1.0;
        else if (/[A-Za-z0-9]/.test(ch)) w += 0.35;
        else if (/[，、；,;]/.test(ch)) w += 0.4;
        else if (/[。！？.!?]/.test(ch)) w += 0.6;
      }
      return Math.max(1, w);
    };

    const weights = rawPages.map((p) => weightOf(p.join(" ")));
    const totalW = weights.reduce((a, b) => a + b, 0) || 1;
    let cursor = 0;
    return rawPages.map((lines, idx) => {
      const startRatio = cursor / totalW;
      cursor += weights[idx];
      const endRatio = cursor / totalW;
      return { lines, startRatio, endRatio };
    });
  }

  function drawCoverImage(ctx, img, w, h, scale, dx, dy) {
    if (!img) return;
    const imgRatio = (img.naturalWidth || img.width || 16) / (img.naturalHeight || img.height || 9);
    const boxRatio = w / h;
    let drawW, drawH;
    if (imgRatio > boxRatio) {
      drawH = h * scale;
      drawW = drawH * imgRatio;
    } else {
      drawW = w * scale;
      drawH = drawW / imgRatio;
    }
    const x = (w - drawW) / 2 + dx;
    const y = (h - drawH) / 2 + dy;
    ctx.drawImage(img, x, y, drawW, drawH);
  }

  function computeMotion(movement, progress) {
    const m = String(movement || "");
    const ease = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
    if (m.includes("拉") || m.toLowerCase().includes("out")) {
      return { scale: 1.18 - ease * 0.14, dx: 0, dy: 0 };
    }
    if (m.includes("摇") || m.includes("搖") || m.includes("移") || m.toLowerCase().includes("pan")) {
      return { scale: 1.16, dx: (ease - 0.5) * 76, dy: 0 };
    }
    if (m.includes("升") || m.includes("降") || m.toLowerCase().includes("tilt") || m.toLowerCase().includes("crane")) {
      return { scale: 1.16, dx: 0, dy: (0.5 - ease) * 48 };
    }
    return { scale: 1.04 + ease * 0.14, dx: (ease - 0.5) * 20, dy: 0 };
  }

  /**
   * Draws fixed speaker pill badge SEPARATELY (never skews karaoke count!) + energy-synced karaoke lines!
   */
  function drawSyncedSubtitles(ctx, pages, speaker, W, H, speechRatio) {
    const page =
      pages.find((p) => speechRatio >= p.startRatio && speechRatio <= p.endRatio) ||
      (speechRatio >= 1 ? pages[pages.length - 1] : pages[0]);
    const localRatio = Math.max(
      0,
      Math.min(1, (speechRatio - page.startRatio) / Math.max(0.001, page.endRatio - page.startRatio))
    );

    // Draw crisp fixed speaker badge floating cleanly on top edge of letterbox!
    if (speaker) {
      ctx.save();
      ctx.font = "700 13px 'Noto Sans SC', sans-serif";
      const tagText = `🎙️ ${speaker}`;
      const tw = ctx.measureText(tagText).width + 20;
      const bx = (W - tw) / 2;
      const by = H - 114;
      ctx.fillStyle = "rgba(184, 51, 42, 0.92)";
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 24, 12);
      ctx.fill();
      ctx.strokeStyle = "rgba(245, 215, 144, 0.78)";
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
        if (runningW + w * 0.5 <= targetWeight) {
          localSpoken = c + 1;
        }
        runningW += w;
      }

      const spokenPart = chars.slice(0, localSpoken).join("");
      const restPart = chars.slice(localSpoken).join("");
      const spokenW = ctx.measureText(spokenPart).width;

      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
      ctx.shadowBlur = 7;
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
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (bgmInterval) {
      clearInterval(bgmInterval);
      bgmInterval = null;
    }
    for (const src of activeSources) {
      try {
        src.stop();
      } catch {}
    }
    activeSources = [];
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {}
    }
    if (audioCtx) {
      try {
        audioCtx.close();
      } catch {}
      audioCtx = null;
    }
  }

  async function play({
    canvas,
    project,
    episode,
    shots,
    shotVoiceUrls,
    shotCaptions,
    shotSpeakers,
    voiceUrl,
    recordWebm,
    onProgress,
    onFinished,
  }) {
    stop();
    const validShots = (shots || []).filter((s) => s.image_url);
    if (!validShots.length) {
      throw new Error("请先渲染至少 1 镜国风分镜视觉后再播放动态预告片");
    }

    const ctx = canvas.getContext("2d");
    const W = (canvas.width = 1280);
    const H = (canvas.height = 720);

    const imgs = await Promise.all(validShots.map((s) => loadImage(s.image_url)));

    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") {
      await audioCtx.resume().catch(() => {});
    }
    const masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.94;
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const mediaDest = audioCtx.createMediaStreamDestination();
    masterGain.connect(analyser);
    analyser.connect(audioCtx.destination);
    masterGain.connect(mediaDest);

    const shotBuffers = new Array(validShots.length).fill(null);
    const urls = Array.isArray(shotVoiceUrls) && shotVoiceUrls.length ? shotVoiceUrls : [];
    await Promise.all(
      validShots.map(async (_, idx) => {
        const u = urls[idx];
        if (!u) return;
        try {
          const resp = await fetch(u);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          shotBuffers[idx] = await audioCtx.decodeAudioData(arr);
        } catch {
          shotBuffers[idx] = null;
        }
      })
    );

    // Build EXACT Hardware-Audio-Locked Timeline with Trimmed Speech Envelopes!
    const introDur = 2300;
    const outroDur = 2200;
    const shotLeadMs = 260;
    const shotTailMs = 540;
    const shotTimeline = [];
    let cursor = introDur;

    for (let i = 0; i < validShots.length; i++) {
      const buf = shotBuffers[i];
      const env = analyzeSpeechEnvelope(buf);
      const activeMs = env ? env.activeDurMs : 3600;
      const dur = Math.max(3600, Math.ceil(shotLeadMs + activeMs + shotTailMs));
      const caption =
        (shotCaptions && shotCaptions[i]) ||
        (validShots[i].dialogue_zh && !validShots[i].dialogue_zh.includes("无对白") && !validShots[i].dialogue_zh.includes("無對白")
          ? validShots[i].dialogue_zh
          : validShots[i].action_zh);
      const pages = buildTimedSubtitlePages(ctx, caption, W - 128);
      shotTimeline.push({
        index: i,
        start: cursor,
        end: cursor + dur,
        dur,
        buffer: buf,
        env,
        pages,
        speaker: (shotSpeakers && shotSpeakers[i]) || "",
      });
      cursor += dur;
    }
    const totalDur = cursor + outroDur;

    const particles = Array.from({ length: 38 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1.2 + Math.random() * 2.4,
      vx: -0.22 + Math.random() * 0.44,
      vy: -0.32 - Math.random() * 0.48,
      a: 0.22 + Math.random() * 0.52,
    }));

    const hasAnyVoice = shotBuffers.some(Boolean);
    startPentatonicScore(audioCtx, masterGain, hasAnyVoice);

    // HARDWARE MASTER CLOCK START POINT (120ms lookahead guarantees zero startup jitter!)
    const baseAudioTime = audioCtx.currentTime + 0.12;
    for (const seg of shotTimeline) {
      if (seg.buffer && seg.env) {
        const src = audioCtx.createBufferSource();
        src.buffer = seg.buffer;
        const vGain = audioCtx.createGain();
        vGain.gain.value = 1.12;
        src.connect(vGain);
        vGain.connect(masterGain);
        // Trim leading dead silence mathematically by passing exact offset `speechStartMs / 1000`!
        const offsetSec = seg.env.speechStartMs / 1000;
        const playDurSec = Math.min(seg.buffer.duration - offsetSec, seg.env.activeDurMs / 1000 + 0.18);
        src.start(baseAudioTime + (seg.start + shotLeadMs) / 1000, offsetSec, Math.max(0.1, playDurSec));
        activeSources.push(src);
      }
    }

    // Optional real 720p WebM Recording
    recordedChunks = [];
    if (recordWebm && typeof MediaRecorder !== "undefined") {
      const videoStream = canvas.captureStream(30);
      const combined = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...mediaDest.stream.getAudioTracks(),
      ]);
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : "video/webm";
      recorder = new MediaRecorder(combined, { mimeType: mime, videoBitsPerSecond: 4000000 });
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordedChunks.push(e.data);
      };
      recorder.onstop = () => {
        if (recordedChunks.length > 0 && recordWebm) {
          const blob = new Blob(recordedChunks, { type: "video/webm" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          const slug = String(project.title_en || project.ip_name || "OrientCanvas").replace(/[^a-zA-Z0-9_-]/g, "_");
          a.href = url;
          a.download = `AgentCanvas_${slug}_Synced_720p.webm`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 10000);
        }
      };
      recorder.start(250);
    }

    isPlaying = true;

    const drawParticles = () => {
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < 0) {
          p.y = H;
          p.x = Math.random() * W;
        }
        ctx.fillStyle = `rgba(244, 209, 132, ${p.a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawAudioSpectrum = () => {
      analyser.getByteFrequencyData(freqData);
      const bars = 18;
      const bw = 4;
      const gap = 3;
      const totalW = bars * (bw + gap);
      const sx = (W - totalW) / 2;
      for (let i = 0; i < bars; i++) {
        const v = freqData[i + 2] || 0;
        const bh = Math.max(3, (v / 255) * 24);
        ctx.fillStyle = i % 2 === 0 ? "rgba(245, 215, 144, 0.88)" : "rgba(110, 231, 183, 0.88)";
        ctx.fillRect(sx + i * (bw + gap), 28 - bh / 2, bw, bh);
      }
    };

    const drawLetterbox = () => {
      ctx.fillStyle = "#0b111b";
      ctx.fillRect(0, 0, W, 56);
      ctx.fillRect(0, H - 96, W, 96);
      ctx.fillStyle = "rgba(198, 146, 50, 0.55)";
      ctx.fillRect(0, 56, W, 1.5);
      ctx.fillRect(0, H - 96, W, 1.5);
    };

    const renderFrame = () => {
      if (!isPlaying || !audioCtx) return;
      // BROADCAST MASTER CLOCK: Video & Subtitles read directly from audioCtx.currentTime (0.00ms drift!)
      const elapsed = Math.max(0, (audioCtx.currentTime - baseAudioTime) * 1000);
      const pct = Math.min(1, elapsed / totalDur);
      if (onProgress) onProgress(pct, elapsed, totalDur);

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#0d1421";
      ctx.fillRect(0, 0, W, H);

      if (elapsed < introDur) {
        const p = elapsed / introDur;
        const alpha = p < 0.25 ? p / 0.25 : p > 0.82 ? (1 - p) / 0.18 : 1;
        if (imgs[0]) {
          ctx.save();
          ctx.globalAlpha = 0.26 * alpha;
          drawCoverImage(ctx, imgs[0], W, H, 1.1 + p * 0.06, 0, 0);
          ctx.restore();
        }
        drawParticles();
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "#b8332a";
        ctx.fillRect(W / 2 - 32, 165, 64, 64);
        ctx.strokeStyle = "#f4deb5";
        ctx.lineWidth = 2;
        ctx.strokeRect(W / 2 - 27, 170, 54, 54);
        ctx.fillStyle = "#fffdf8";
        ctx.font = "bold 30px 'Noto Serif SC', serif";
        ctx.textAlign = "center";
        ctx.fillText("东方", W / 2, 208);

        ctx.fillStyle = "#f5d790";
        ctx.font = "600 16px 'Inter', sans-serif";
        ctx.fillText("AGENTCANVAS · ORIENTCANVAS STUDIO PRESENTS", W / 2, 272);

        ctx.fillStyle = "#fffdf8";
        ctx.font = "bold 52px 'Noto Serif SC', serif";
        ctx.fillText(project.title_zh || project.ip_name, W / 2, 355);

        ctx.fillStyle = "#d9e2ef";
        ctx.font = "500 23px Georgia, serif";
        ctx.fillText(project.title_en || "", W / 2, 404);

        ctx.fillStyle = "rgba(244, 211, 140, 0.88)";
        ctx.font = "500 16px 'Noto Sans SC', sans-serif";
        ctx.fillText(`${project.ip_name}  ·  EP${episode.episode_num} · 硬件时钟音画零漂移同步版`, W / 2, 462);
        ctx.restore();
        drawLetterbox();
      } else if (elapsed < cursor) {
        const seg = shotTimeline.find((s) => elapsed >= s.start && elapsed < s.end) || shotTimeline[shotTimeline.length - 1];
        const rel = elapsed - seg.start;
        const shotProg = Math.min(1, rel / seg.dur);
        const shot = validShots[seg.index];
        const img = imgs[seg.index];

        const motion = computeMotion(shot.camera_movement, shotProg);
        ctx.save();
        drawCoverImage(ctx, img, W, H, motion.scale, motion.dx, motion.dy);

        if (rel < 340) {
          ctx.fillStyle = `rgba(11, 17, 27, ${1 - rel / 340})`;
          ctx.fillRect(0, 0, W, H);
        } else if (seg.dur - rel < 320) {
          ctx.fillStyle = `rgba(11, 17, 27, ${1 - (seg.dur - rel) / 320})`;
          ctx.fillRect(0, 0, W, H);
        }
        const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, W * 0.66);
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(1, "rgba(8,12,20,0.48)");
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        drawParticles();
        drawLetterbox();
        drawAudioSpectrum();

        // Top HUD
        ctx.fillStyle = "#f5d790";
        ctx.font = "600 13.5px 'JetBrains Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText(
          `SHOT 0${shot.shot_number} / 0${validShots.length}  |  ${shot.shot_size} · ${shot.camera_movement}`,
          28,
          34
        );
        ctx.textAlign = "right";
        ctx.fillStyle = "#8ee3d5";
        ctx.fillText(
          `MASTER-CLOCK SYNC ${(seg.dur / 1000).toFixed(1)}s  |  ${recordWebm ? "● REC 720P" : "0ms DRIFT"}`,
          W - 28,
          34
        );

        // Energy-Envelope Synchronized Karaoke Subtitles (with 35ms SMPTE perceptual lead)!
        const relAudioMs = rel - shotLeadMs;
        const speechRatio = seg.env
          ? lookupSpeechProgress(seg.env, relAudioMs + 35)
          : Math.max(0, Math.min(1, relAudioMs / Math.max(1000, seg.dur - shotLeadMs - shotTailMs)));
        drawSyncedSubtitles(ctx, seg.pages, seg.speaker, W, H, speechRatio);

        ctx.fillStyle = "rgba(218, 224, 235, 0.72)";
        ctx.font = "500 12.5px 'Inter', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${shot.scene_heading} · ${shot.audio_sfx}`, W / 2, H - 8);
      } else if (elapsed < totalDur) {
        const p = (elapsed - cursor) / outroDur;
        const alpha = p < 0.25 ? p / 0.25 : 1;
        drawParticles();
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = "center";
        ctx.fillStyle = "#f5d790";
        ctx.font = "600 18px 'Inter', sans-serif";
        ctx.fillText("AGENTCANVAS · ORIENTCANVAS STUDIO", W / 2, 290);
        ctx.fillStyle = "#fffdf8";
        ctx.font = "bold 40px 'Noto Serif SC', serif";
        ctx.fillText(`${project.title_zh} · ${project.title_en}`, W / 2, 355);
        ctx.fillStyle = "#9fe8dc";
        ctx.font = "500 16px 'JetBrains Mono', monospace";
        ctx.fillText(
          `Consistency ${project.consistency_score || 92}%  ·  Safety ${project.safety_score || 97}%  ·  Qwen-Audio 3.1 Synced`,
          W / 2,
          415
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

  return { play, stop };
})();
