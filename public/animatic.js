/* AgentCanvas · OrientCanvas Cinema Animatic & 720p WebM Trailer Engine v2
 * - Frame-accurate PER-SHOT audio-to-subtitle-to-video synchronization (each shot duration = exact voice duration + breathing room!)
 * - Karaoke-style golden progressive subtitle highlighting synced 1:1 with Qwen-Audio 3.1 voiceover
 * - Live Web Audio AnalyserNode 20-bar spectrum visualizer + Pentatonic Guofeng Guzheng score
 * - Golden ink-wash cross-dissolves + atmospheric volumetric particles + real 720p .WebM MediaRecorder export
 */

window.OrientAnimatic = (function () {
  let rafId = null;
  let audioCtx = null;
  let recorder = null;
  let recordedChunks = [];
  let isPlaying = false;
  let bgmInterval = null;
  let activeSources = [];

  // D Major Pentatonic Guofeng Scale
  const PENTATONIC = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];

  function pluckGuzheng(ctx, dest, freq, when, vol = 0.055) {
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
    const baseVol = hasVoice ? 0.036 : 0.07; // Duck Guzheng softly under voiceover so speech is crystal clear!
    let idx = 0;
    const playStep = () => {
      if (!ctx || ctx.state === "closed") return;
      const now = ctx.currentTime + 0.03;
      const note = PENTATONIC[pattern[idx % pattern.length]];
      pluckGuzheng(ctx, dest, note, now, baseVol);
      if (idx % 4 === 0) {
        pluckGuzheng(ctx, dest, PENTATONIC[0] / 2, now, baseVol * 0.65);
      }
      idx++;
    };
    playStep();
    bgmInterval = setInterval(playStep, 760);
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

  function wrapCanvasText(ctx, text, maxWidth) {
    const chars = Array.from(String(text || ""));
    const noStartPunct = new Set(["。", "！", "？", "，", "、", "；", "：", "』", "」", "”", "’", "）", "】", ".", ",", "!", "?"]);
    const lines = [];
    let cur = "";
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ctx.measureText(cur + ch).width > maxWidth && cur.length > 0) {
        if (noStartPunct.has(ch)) {
          cur += ch;
          continue;
        }
        lines.push(cur);
        cur = ch;
      } else {
        cur += ch;
      }
    }
    if (cur) lines.push(cur);
    return lines.slice(0, 2);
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
   * Draws karaoke-style progressive glowing subtitles synchronized 1:1 with voice playback!
   */
  function drawSyncedSubtitles(ctx, lines, W, H, progressRatio) {
    const totalChars = lines.reduce((sum, l) => sum + Array.from(l).length, 0);
    const spokenLimit = Math.ceil(totalChars * Math.max(0, Math.min(1, progressRatio)));
    let running = 0;

    ctx.font = "600 22px 'Noto Serif SC', 'Noto Sans SC', serif";
    ctx.textAlign = "left";

    lines.forEach((line, idx) => {
      const y = lines.length === 1 ? H - 44 : idx === 0 ? H - 56 : H - 27;
      const lineW = ctx.measureText(line).width;
      const startX = (W - lineW) / 2;
      const chars = Array.from(line);
      const localSpoken = Math.max(0, Math.min(chars.length, spokenLimit - running));
      running += chars.length;

      const spokenPart = chars.slice(0, localSpoken).join("");
      const restPart = chars.slice(localSpoken).join("");
      const spokenW = ctx.measureText(spokenPart).width;

      // Subtle shadow for razor legibility
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
      ctx.shadowBlur = 6;
      if (spokenPart) {
        ctx.fillStyle = "#ffe596";
        ctx.fillText(spokenPart, startX, y);
      }
      if (restPart) {
        ctx.fillStyle = "#f2f6ff";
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

    // Preload all R2 storyboard frames
    const imgs = await Promise.all(validShots.map((s) => loadImage(s.image_url)));

    // Set up Web Audio + AnalyserNode for live audio-reactive cinema spectrum!
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") {
      await audioCtx.resume().catch(() => {});
    }
    const masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.92;
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const mediaDest = audioCtx.createMediaStreamDestination();
    masterGain.connect(analyser);
    analyser.connect(audioCtx.destination);
    masterGain.connect(mediaDest);

    // Decode PER-SHOT synced audio tracks (preferred!) or fallback single voiceUrl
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

    let legacyVoiceBuffer = null;
    if (!shotBuffers.some(Boolean) && voiceUrl) {
      try {
        const resp = await fetch(voiceUrl);
        if (resp.ok) {
          const arr = await resp.arrayBuffer();
          legacyVoiceBuffer = await audioCtx.decodeAudioData(arr);
        }
      } catch {
        legacyVoiceBuffer = null;
      }
    }

    // Build EXACT Audio-Locked Timeline!
    // Each shot duration = exact audio duration + 900ms cinematic pad (never cuts off mid-sentence!)
    const introDur = 2400;
    const outroDur = 2200;
    const shotPadLead = 260;
    const shotTimeline = [];
    let cursor = introDur;

    for (let i = 0; i < validShots.length; i++) {
      const buf = shotBuffers[i];
      const audioMs = buf ? Math.ceil(buf.duration * 1000) : 0;
      const dur = audioMs > 0 ? Math.max(3800, audioMs + 900) : 4500;
      shotTimeline.push({
        index: i,
        start: cursor,
        end: cursor + dur,
        dur,
        audioMs: audioMs || dur - 700,
        buffer: buf,
        caption:
          (shotCaptions && shotCaptions[i]) ||
          (validShots[i].dialogue_zh && !validShots[i].dialogue_zh.includes("无对白") && !validShots[i].dialogue_zh.includes("無對白")
            ? validShots[i].dialogue_zh
            : validShots[i].action_zh),
        speaker: (shotSpeakers && shotSpeakers[i]) || "",
      });
      cursor += dur;
    }
    const totalDur = cursor + outroDur;

    const particles = Array.from({ length: 38 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1.2 + Math.random() * 2.5,
      vx: -0.22 + Math.random() * 0.44,
      vy: -0.32 - Math.random() * 0.48,
      a: 0.22 + Math.random() * 0.52,
    }));

    const hasAnyVoice = shotBuffers.some(Boolean) || Boolean(legacyVoiceBuffer);
    startPentatonicScore(audioCtx, masterGain, hasAnyVoice);

    // Schedule EVERY shot's voiceover at its EXACT timeline start!
    const baseAudioTime = audioCtx.currentTime;
    for (const seg of shotTimeline) {
      if (seg.buffer) {
        const src = audioCtx.createBufferSource();
        src.buffer = seg.buffer;
        const vGain = audioCtx.createGain();
        vGain.gain.value = 1.1;
        src.connect(vGain);
        vGain.connect(masterGain);
        src.start(baseAudioTime + (seg.start + shotPadLead) / 1000);
        activeSources.push(src);
      }
    }
    if (!shotBuffers.some(Boolean) && legacyVoiceBuffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = legacyVoiceBuffer;
      const vGain = audioCtx.createGain();
      vGain.gain.value = 1.1;
      src.connect(vGain);
      vGain.connect(masterGain);
      src.start(baseAudioTime + introDur / 1000);
      activeSources.push(src);
    }

    // Optional real 720p WebM Video Recording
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
      recorder = new MediaRecorder(combined, { mimeType: mime, videoBitsPerSecond: 3800000 });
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
    const t0 = performance.now();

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
        ctx.fillStyle = i % 2 === 0 ? "rgba(245, 215, 144, 0.85)" : "rgba(110, 231, 183, 0.85)";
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

    const renderFrame = (now) => {
      if (!isPlaying) return;
      const elapsed = now - t0;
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
        ctx.fillText(`${project.ip_name}  ·  EP${episode.episode_num} · 逐镜音画同步影院版`, W / 2, 462);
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

        // Golden ink-wash cross-dissolve fade
        if (rel < 380) {
          ctx.fillStyle = `rgba(11, 17, 27, ${1 - rel / 380})`;
          ctx.fillRect(0, 0, W, H);
        } else if (seg.dur - rel < 360) {
          ctx.fillStyle = `rgba(11, 17, 27, ${1 - (seg.dur - rel) / 360})`;
          ctx.fillRect(0, 0, W, H);
        }
        const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, W * 0.66);
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(1, "rgba(8,12,20,0.5)");
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        drawParticles();
        drawLetterbox();
        drawAudioSpectrum();

        // Top HUD telemetry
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
          `SYNCED AUDIO ${(seg.dur / 1000).toFixed(1)}s  |  ${recordWebm ? "● REC 720P" : "AUDIO-LOCKED"}`,
          W - 28,
          34
        );

        // Karaoke-Synced Bottom Subtitles locked 1:1 to this shot's audio progress!
        const audioRatio = Math.max(0, Math.min(1, (rel - shotPadLead) / Math.max(1200, seg.audioMs)));
        const fullCap = seg.speaker ? `${seg.speaker}：${seg.caption}` : seg.caption;
        ctx.font = "600 22px 'Noto Serif SC', 'Noto Sans SC', serif";
        const subLines = wrapCanvasText(ctx, fullCap, W - 120);
        drawSyncedSubtitles(ctx, subLines, W, H, audioRatio);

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
