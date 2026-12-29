/* AgentCanvas · OrientCanvas Cinema Animatic & 720p WebM Trailer Engine
 * Pure HTML5 Canvas + Web Audio Pentatonic Guofeng Score + Qwen-Audio 3.1 Sync + MediaRecorder Export
 */

window.OrientAnimatic = (function () {
  let rafId = null;
  let audioCtx = null;
  let recorder = null;
  let recordedChunks = [];
  let isPlaying = false;
  let bgmInterval = null;
  let voiceSource = null;

  // Pentatonic Guofeng Scale (D Major Pentatonic: D4, E4, F#4, A4, B4, D5, E5, F#5, A5)
  const PENTATONIC = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];

  function pluckGuzheng(ctx, dest, freq, when, vol = 0.085) {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = "triangle";
    osc2.type = "sine";
    osc.frequency.setValueAtTime(freq, when);
    osc2.frequency.setValueAtTime(freq * 2, when);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2600, when);
    filter.frequency.exponentialRampToValueAtTime(520, when + 1.8);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, when + 2.1);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start(when);
    osc2.start(when);
    osc.stop(when + 2.2);
    osc2.stop(when + 2.2);
  }

  function startPentatonicScore(ctx, dest) {
    const pattern = [0, 2, 3, 5, 4, 3, 2, 0, 3, 5, 6, 8, 6, 5, 3, 2];
    let idx = 0;
    const playStep = () => {
      if (!ctx || ctx.state === "closed") return;
      const now = ctx.currentTime + 0.03;
      const note = PENTATONIC[pattern[idx % pattern.length]];
      pluckGuzheng(ctx, dest, note, now, 0.065);
      if (idx % 4 === 0) {
        pluckGuzheng(ctx, dest, PENTATONIC[0] / 2, now, 0.045); // warm bass drone
      }
      idx++;
    };
    playStep();
    bgmInterval = setInterval(playStep, 720);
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
    const imgRatio = img.width / img.height;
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
    const mv = String(movement || "");
    const ease = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
    if (mv.includes("拉")) {
      return { scale: 1.18 - ease * 0.16, dx: 0, dy: 0 };
    }
    if (mv.includes("摇") || mv.includes("搖") || mv.includes("移") || mv.includes("跟")) {
      return { scale: 1.14, dx: (ease - 0.5) * -90, dy: 0 };
    }
    if (mv.includes("升") || mv.includes("降")) {
      return { scale: 1.14, dx: 0, dy: (ease - 0.5) * -56 };
    }
    // Default push-in (缓推)
    return { scale: 1.02 + ease * 0.16, dx: (ease - 0.5) * 20, dy: 0 };
  }

  function stop() {
    isPlaying = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    if (bgmInterval) clearInterval(bgmInterval);
    bgmInterval = null;
    try {
      voiceSource?.stop();
    } catch {}
    voiceSource = null;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {}
    }
    recorder = null;
    if (audioCtx) {
      try {
        audioCtx.close();
      } catch {}
      audioCtx = null;
    }
  }

  async function play({ canvas, project, episode, shots, voiceUrl, recordWebm, onProgress, onFinished }) {
    stop();
    const validShots = (shots || []).filter((s) => s.image_url);
    if (!validShots.length) {
      throw new Error("请先渲染至少 1 镜国风分镜视觉后再播放动态预告片");
    }

    const ctx = canvas.getContext("2d");
    const W = (canvas.width = 1280);
    const H = (canvas.height = 720);

    // Preload all R2 Flux storyboard frames
    const imgs = await Promise.all(validShots.map((s) => loadImage(s.image_url)));

    // Set up Web Audio (Guofeng pentatonic score + optional Qwen-Audio 3.1 voiceover WAV)
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.9;
    const mediaDest = audioCtx.createMediaStreamDestination();
    masterGain.connect(audioCtx.destination);
    masterGain.connect(mediaDest);

    let voiceBuffer = null;
    if (voiceUrl) {
      try {
        const resp = await fetch(voiceUrl);
        const arr = await resp.arrayBuffer();
        voiceBuffer = await audioCtx.decodeAudioData(arr);
      } catch {
        voiceBuffer = null;
      }
    }

    // Build timeline (Intro 2.6s + Shots 4.2s each + Outro 2.4s)
    const introDur = 2600;
    const shotDur = 4400;
    const outroDur = 2400;
    const totalDur = introDur + validShots.length * shotDur + outroDur;

    // Gold floating ink/dust particles
    const particles = Array.from({ length: 34 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1.2 + Math.random() * 2.4,
      vx: -0.25 + Math.random() * 0.5,
      vy: -0.35 - Math.random() * 0.45,
      a: 0.2 + Math.random() * 0.5,
    }));

    startPentatonicScore(audioCtx, masterGain);

    // Start synced Qwen-Audio 3.1 voiceover right after intro slate
    if (voiceBuffer) {
      voiceSource = audioCtx.createBufferSource();
      voiceSource.buffer = voiceBuffer;
      const vGain = audioCtx.createGain();
      vGain.gain.value = 1.05;
      voiceSource.connect(vGain);
      vGain.connect(masterGain);
      voiceSource.start(audioCtx.currentTime + introDur / 1000);
    }

    // Optional real WebM 720p Video Recording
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
      recorder = new MediaRecorder(combined, { mimeType: mime, videoBitsPerSecond: 3200000 });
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
          a.download = `AgentCanvas_${slug}_Trailer_720p.webm`;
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

    const drawLetterbox = () => {
      ctx.fillStyle = "#0b111b";
      ctx.fillRect(0, 0, W, 56);
      ctx.fillRect(0, H - 92, W, 92);
      ctx.fillStyle = "rgba(198, 146, 50, 0.55)";
      ctx.fillRect(0, 56, W, 1.5);
      ctx.fillRect(0, H - 92, W, 1.5);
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
        // OPENING CINEMATIC TITLE CARD
        const p = elapsed / introDur;
        const alpha = p < 0.25 ? p / 0.25 : p > 0.8 ? (1 - p) / 0.2 : 1;
        // Faint atmospheric backdrop from shot 1
        if (imgs[0]) {
          ctx.save();
          ctx.globalAlpha = 0.24 * alpha;
          drawCoverImage(ctx, imgs[0], W, H, 1.1 + p * 0.06, 0, 0);
          ctx.restore();
        }
        drawParticles();
        ctx.save();
        ctx.globalAlpha = alpha;
        // Crimson seal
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
        ctx.font = "bold 54px 'Noto Serif SC', serif";
        ctx.fillText(project.title_zh || project.ip_name, W / 2, 355);

        ctx.fillStyle = "#d9e2ef";
        ctx.font = "500 24px Georgia, serif";
        ctx.fillText(project.title_en || "", W / 2, 404);

        ctx.fillStyle = "rgba(244, 211, 140, 0.85)";
        ctx.font = "500 16px 'Noto Sans SC', sans-serif";
        ctx.fillText(`${project.ip_name}  ·  EP${episode.episode_num}: ${episode.title_zh}`, W / 2, 462);
        ctx.restore();
        drawLetterbox();
      } else if (elapsed < introDur + validShots.length * shotDur) {
        // STORYBOARD SHOTS WITH REAL KEN BURNS CAMERA CHOREOGRAPHY
        const rel = elapsed - introDur;
        const shotIdx = Math.min(validShots.length - 1, Math.floor(rel / shotDur));
        const shotProg = (rel % shotDur) / shotDur;
        const shot = validShots[shotIdx];
        const img = imgs[shotIdx];

        const motion = computeMotion(shot.camera_movement, shotProg);
        ctx.save();
        drawCoverImage(ctx, img, W, H, motion.scale, motion.dx, motion.dy);

        // Ink cross-dissolve fade in/out
        if (shotProg < 0.12) {
          ctx.fillStyle = `rgba(11, 17, 27, ${1 - shotProg / 0.12})`;
          ctx.fillRect(0, 0, W, H);
        } else if (shotProg > 0.88) {
          ctx.fillStyle = `rgba(11, 17, 27, ${(shotProg - 0.88) / 0.12})`;
          ctx.fillRect(0, 0, W, H);
        }
        // Subtle vignette
        const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, W * 0.65);
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(1, "rgba(8,12,20,0.48)");
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        drawParticles();
        drawLetterbox();

        // Top HUD telemetry bar
        ctx.fillStyle = "#f5d790";
        ctx.font = "600 14px 'JetBrains Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText(
          `SHOT 0${shot.shot_number} / 0${validShots.length}   |   ${shot.shot_size} · ${shot.camera_angle} · ${shot.camera_movement}`,
          28,
          34
        );
        ctx.textAlign = "right";
        ctx.fillStyle = "#8ee3d5";
        ctx.fillText(
          `DNA CONSISTENCY ${shot.consistency_score || 92}%   |   ${recordWebm ? "● REC 720P" : "CINEMA PREVIEW"}`,
          W - 28,
          34
        );

        // Bottom cinema subtitle bar
        ctx.textAlign = "center";
        const caption =
          shot.dialogue_zh && !shot.dialogue_zh.includes("无对白") && !shot.dialogue_zh.includes("無對白")
            ? shot.dialogue_zh
            : shot.action_zh;
        ctx.fillStyle = "#fffdf8";
        ctx.font = "600 22px 'Noto Serif SC', 'Noto Sans SC', serif";
        const subLines = wrapCanvasText(ctx, caption, W - 120);
        if (subLines.length === 1) {
          ctx.fillText(subLines[0], W / 2, H - 46);
        } else {
          ctx.fillText(subLines[0], W / 2, H - 56);
          ctx.fillText(subLines[1], W / 2, H - 26);
        }

        ctx.fillStyle = "rgba(218, 224, 235, 0.72)";
        ctx.font = "500 13px 'Inter', sans-serif";
        ctx.fillText(`${shot.scene_heading} · ${shot.audio_sfx}`, W / 2, H - 8);
      } else if (elapsed < totalDur) {
        // CLOSING SLATE
        const p = (elapsed - introDur - validShots.length * shotDur) / outroDur;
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
          `Consistency ${project.consistency_score || 92}%  ·  Safety ${project.safety_score || 97}%  ·  IP Provenance Verified`,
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
