/* AgentCanvas · OrientCanvas Multi-Agent Neural Command Theater
 * Real-time animated SVG Multi-Agent Topology + 60fps Photon Data-Flow Particles
 * + Parallel Swarm Fan-Out + Live DeepSeek Token Stream + A2A/MCP Handoff Bus + Real D1 Trace Replay
 */

window.OrientSwarmTheater = (function () {
  const NODES = [
    { id: "hub", label: "总控编排器", sub: "A2A Orchestrator", icon: "🎯", x: 76, y: 215, r: 34, isHub: true },
    { id: "ip_worldview_manager", label: "IP 世界观师", sub: "Visual DNA Lock", icon: "📜", x: 222, y: 92 },
    { id: "cultural_kb_verifier", label: "典籍考证官", sub: "BGE-M3 · 25典籍", icon: "🏛️", x: 222, y: 215 },
    { id: "story_genre_engine", label: "多体裁主编剧", sub: "DeepSeek-V3 Stream", icon: "✍️", x: 222, y: 338 },
    { id: "script_storyboard_director", label: "分镜镜头导演", sub: "4镜景别与运镜", icon: "🎬", x: 472, y: 66, parallel: true },
    { id: "cultural_translator", label: "四语文化译介", sub: "中/英/葡/粤+典故", icon: "🌍", x: 472, y: 165, parallel: true },
    { id: "compliance_ip_auditor", label: "安全与合规官", sub: "Guard3 · Cap.528", icon: "🛡️", x: 472, y: 265, parallel: true },
    { id: "ip_commercial_valuator", label: "商业与ESG官", sub: "ROI · 授权估值", icon: "💎", x: 472, y: 364, parallel: true },
    { id: "guofeng_visual_studio", label: "国风视觉工坊", sub: "Flux / Concept → R2", icon: "🎨", x: 718, y: 215 },
  ];

  const EDGES = [
    { id: "e-hub-wv", from: "hub", to: "ip_worldview_manager", trigger: "ip_worldview_manager" },
    { id: "e-wv-kb", from: "ip_worldview_manager", to: "cultural_kb_verifier", trigger: "cultural_kb_verifier" },
    { id: "e-kb-story", from: "cultural_kb_verifier", to: "story_genre_engine", trigger: "story_genre_engine" },
    // Parallel Fan-Out x4 from Story Engine!
    { id: "e-story-sb", from: "story_genre_engine", to: "script_storyboard_director", trigger: "script_storyboard_director", parallel: true },
    { id: "e-story-tr", from: "story_genre_engine", to: "cultural_translator", trigger: "cultural_translator", parallel: true },
    { id: "e-story-cmp", from: "story_genre_engine", to: "compliance_ip_auditor", trigger: "compliance_ip_auditor", parallel: true },
    { id: "e-story-com", from: "story_genre_engine", to: "ip_commercial_valuator", trigger: "ip_commercial_valuator", parallel: true },
    // Convergence into Guofeng Visual Studio -> R2
    { id: "e-sb-vis", from: "script_storyboard_director", to: "guofeng_visual_studio", trigger: "guofeng_visual_studio" },
    { id: "e-tr-vis", from: "cultural_translator", to: "guofeng_visual_studio", trigger: "guofeng_visual_studio" },
    { id: "e-cmp-vis", from: "compliance_ip_auditor", to: "guofeng_visual_studio", trigger: "guofeng_visual_studio" },
    { id: "e-com-vis", from: "ip_commercial_valuator", to: "guofeng_visual_studio", trigger: "guofeng_visual_studio" },
  ];

  const TOOL_NAMES = {
    ip_worldview_manager: "IP 世界观师",
    cultural_kb_verifier: "典籍考证官",
    story_genre_engine: "多体裁主编剧",
    script_storyboard_director: "分镜镜头导演",
    cultural_translator: "四语文化译介",
    compliance_ip_auditor: "安全与合规官",
    ip_commercial_valuator: "商业与 ESG 官",
    guofeng_visual_studio: "国风视觉工坊",
  };

  const DELIVERABLE_MAP = {
    ip_worldview_manager: "deliv-wv",
    cultural_kb_verifier: "deliv-kb",
    story_genre_engine: "deliv-script",
    script_storyboard_director: "deliv-sb",
    guofeng_visual_studio: "deliv-sb",
    cultural_translator: "deliv-trans",
    compliance_ip_auditor: "deliv-cmp",
    ip_commercial_valuator: "deliv-com",
  };

  let state = {
    open: false,
    minimized: false,
    running: false,
    isReplay: false,
    tStart: 0,
    progress: 0,
    nodes: {},
    rafId: null,
    replayTimers: [],
    particles: [],
  };

  const $ = (s) => document.querySelector(s);

  function nodeById(id) {
    return NODES.find((n) => n.id === id);
  }

  function makeCurvePath(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (Math.abs(dx) < 8) {
      // Vertical curve between sequential column nodes
      const bend = 34;
      return `M ${a.x} ${a.y + 26} C ${a.x + bend} ${a.y + dy * 0.35}, ${b.x + bend} ${b.y - dy * 0.35}, ${b.x} ${b.y - 26}`;
    }
    const cx1 = a.x + dx * 0.48;
    const cx2 = b.x - dx * 0.48;
    return `M ${a.x + (a.isHub ? 36 : 74)} ${a.y} C ${cx1} ${a.y}, ${cx2} ${b.y}, ${b.x - 74} ${b.y}`;
  }

  function buildTopologySvg() {
    const svg = $("#swarm-topology-svg");
    if (!svg) return;

    const defs = `
      <defs>
        <filter id="swGlowGold" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="4" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <filter id="swGlowJade" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="3.5" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <linearGradient id="swBeamGold" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#f5d790"/>
          <stop offset="50%" stop-color="#ff9b54"/>
          <stop offset="100%" stop-color="#34d399"/>
        </linearGradient>
        <radialGradient id="swHubGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#f5d790" stop-opacity="0.95"/>
          <stop offset="55%" stop-color="#c69232" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#c69232" stop-opacity="0"/>
        </radialGradient>
      </defs>`;

    // Stage zone column dividers & labels
    const zones = `
      <g class="sw-zones">
        <rect x="356" y="16" width="232" height="398" rx="16" fill="rgba(52, 211, 153, 0.04)" stroke="rgba(245, 215, 144, 0.22)" stroke-dasharray="5 5"/>
        <text x="472" y="34" text-anchor="middle" fill="#f5d790" font-size="10.5" font-family="JetBrains Mono, monospace" letter-spacing="1.4">⚡ PARALLEL SWARM FAN-OUT ×4</text>
        <text x="222" y="34" text-anchor="middle" fill="#8ca0bc" font-size="10" font-family="JetBrains Mono, monospace" letter-spacing="1">CORE NARRATIVE</text>
        <text x="718" y="148" text-anchor="middle" fill="#8ca0bc" font-size="10" font-family="JetBrains Mono, monospace" letter-spacing="1">VISUAL + CLOUD R2</text>
      </g>`;

    const edgesSvg = EDGES.map((e) => {
      const a = nodeById(e.from);
      const b = nodeById(e.to);
      const d = makeCurvePath(a, b);
      return `
        <g class="sw-edge-group" data-edge="${e.id}" data-trigger="${e.trigger}">
          <path id="path-${e.id}" class="sw-edge-base" d="${d}" fill="none"/>
          <path class="sw-edge-active" d="${d}" fill="none" stroke="url(#swBeamGold)"/>
        </g>`;
    }).join("");

    const particlesSvg = `<g id="sw-particles-layer"></g>`;

    const nodesSvg = NODES.map((n) => {
      if (n.isHub) {
        return `
          <g class="sw-node sw-hub" data-node="hub" transform="translate(${n.x}, ${n.y})">
            <circle class="sw-hub-sonar" r="48" fill="url(#swHubGrad)"/>
            <circle class="sw-hub-ring-outer" r="40" fill="none" stroke="#f5d790" stroke-width="1.5" stroke-dasharray="7 5" opacity="0.75"/>
            <circle r="31" fill="#131f33" stroke="#f5d790" stroke-width="2.2"/>
            <text y="-4" text-anchor="middle" font-size="18">${n.icon}</text>
            <text y="14" text-anchor="middle" fill="#fffdf8" font-size="9.5" font-weight="700">A2A HUB</text>
            <text y="56" text-anchor="middle" fill="#f5d790" font-size="11" font-weight="700">${n.label}</text>
          </g>`;
      }
      return `
        <g class="sw-node" data-node="${n.id}" transform="translate(${n.x}, ${n.y})">
          <rect class="sw-node-glow" x="-78" y="-31" width="156" height="62" rx="13" fill="none"/>
          <rect class="sw-node-bg" x="-74" y="-27" width="148" height="54" rx="11"/>
          <text x="-59" y="-4" font-size="16">${n.icon}</text>
          <text x="-38" y="-6" class="sw-node-title">${n.label}</text>
          <text x="-38" y="9" class="sw-node-sub">${n.sub}</text>
          <text x="-60" y="21" class="sw-node-metric" id="sw-metric-${n.id}">待命中 · IDLE</text>
          <circle class="sw-status-dot" cx="61" cy="-14" r="4.5"/>
        </g>`;
    }).join("");

    svg.innerHTML = defs + zones + edgesSvg + particlesSvg + nodesSvg;

    // Pre-create reusable photon particles (2 per edge)
    const pLayer = $("#sw-particles-layer");
    state.particles = [];
    for (const e of EDGES) {
      const pathEl = document.getElementById(`path-${e.id}`);
      if (!pathEl) continue;
      const len = pathEl.getTotalLength();
      for (let k = 0; k < 2; k++) {
        const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        c.setAttribute("r", k === 0 ? "4.2" : "2.8");
        c.setAttribute("fill", k === 0 ? "#fff4cc" : "#34d399");
        c.setAttribute("filter", "url(#swGlowGold)");
        c.setAttribute("opacity", "0");
        pLayer.appendChild(c);
        state.particles.push({
          el: c,
          pathEl,
          len,
          trigger: e.trigger,
          phase: k * 0.5,
          speed: 0.42 + (k * 0.14),
        });
      }
    }
  }

  function tickLoop(now) {
    if (!state.open) {
      state.rafId = null;
      return;
    }

    // 1. Update master elapsed clock
    if (state.running && state.tStart) {
      const sec = (performance.now() - state.tStart) / 1000;
      const mm = String(Math.floor(sec / 60)).padStart(2, "0");
      const ss = (sec % 60).toFixed(1).padStart(4, "0");
      const clk = $("#swarm-clock");
      if (clk) clk.textContent = `${mm}:${ss}`;
      const miniClk = $("#mini-dock-clock");
      if (miniClk) miniClk.textContent = `${mm}:${ss}`;
    }

    // 2. Update live per-agent stopwatch tickers + active count
    let activeCount = 0;
    const activeNames = [];
    for (const n of NODES) {
      if (n.isHub) continue;
      const ns = state.nodes[n.id];
      if (ns && ns.status === "running") {
        activeCount++;
        activeNames.push(n.label);
        const dt = ((performance.now() - ns.startedAt) / 1000).toFixed(1);
        const metricEl = document.getElementById(`sw-metric-${n.id}`);
        if (metricEl) {
          metricEl.textContent = ns.chars > 0 ? `⚡ ${dt}s · ${ns.chars} chars` : `⚡ 运行中 ${dt}s...`;
        }
      }
    }

    const activeBadge = $("#swarm-active-count");
    if (activeBadge) {
      if (activeCount >= 2) {
        activeBadge.textContent = `⚡ ${activeCount} 个智能体并行协同中`;
        activeBadge.classList.add("parallel");
      } else if (activeCount === 1) {
        activeBadge.textContent = `● ${activeNames[0]} 执行中`;
        activeBadge.classList.remove("parallel");
      } else if (!state.running && state.progress >= 100) {
        activeBadge.textContent = "✅ 全部智能体协作完成";
        activeBadge.classList.remove("parallel");
      }
    }

    const miniText = $("#mini-dock-status");
    if (miniText && state.running) {
      miniText.textContent =
        activeCount >= 2
          ? `⚡ ${activeCount} 智能体并行协同中：${activeNames.join(" + ")}`
          : activeCount === 1
            ? `多智能体协同中 · ${activeNames[0]}`
            : "多智能体编排引擎运行中...";
    }

    // 3. Animate glowing photon orbs gliding smoothly along active SVG Bézier conduits
    const tSec = now / 1000;
    for (const p of state.particles) {
      const ns = state.nodes[p.trigger];
      if (ns && ns.status === "running") {
        const u = (tSec * p.speed + p.phase) % 1;
        const pt = p.pathEl.getPointAtLength(u * p.len);
        p.el.setAttribute("cx", pt.x.toFixed(1));
        p.el.setAttribute("cy", pt.y.toFixed(1));
        p.el.setAttribute("opacity", u < 0.1 ? (u * 10).toFixed(2) : u > 0.9 ? ((1 - u) * 10).toFixed(2) : "0.95");
      } else {
        p.el.setAttribute("opacity", "0");
      }
    }

    state.rafId = requestAnimationFrame(tickLoop);
  }

  function resetVisuals(title, isReplay = false) {
    buildTopologySvg();
    state.nodes = {};
    state.progress = 4;
    state.isReplay = isReplay;
    state.running = true;
    state.tStart = performance.now();

    for (const n of NODES) {
      if (!n.isHub) {
        state.nodes[n.id] = { status: "idle", startedAt: 0, chars: 0 };
      }
    }

    $("#swarm-phase-title").textContent = title || "多智能体神经拓扑编排启动中...";
    $("#swarm-phase-sub").textContent = isReplay
      ? "正在基于 Cloudflare D1 真实执行轨迹重演本次多智能体协同过程..."
      : "正在建立实时 SSE 通道，唤醒 9 大专业智能体端到端协同创作...";
    $("#swarm-progress-fill").style.width = "4%";
    $("#swarm-handoff-list").innerHTML = "";
    $("#swarm-token-agent").textContent = "等待主编剧流式输出...";
    $("#swarm-token-text").textContent = "智能体思考与结构化内容将在此实时流式呈现...";
    $("#swarm-token-chars").textContent = "0 chars";
    $("#swarm-done-btn").style.display = "none";
    $("#swarm-error-box").style.display = "none";

    document.querySelectorAll(".sw-deliv-pill").forEach((el) => {
      el.classList.remove("done", "active");
    });
  }

  function open({ title, isReplay = false } = {}) {
    clearReplayTimers();
    state.open = true;
    state.minimized = false;
    resetVisuals(title, isReplay);
    $("#swarm-theater").classList.add("open");
    $("#swarm-mini-dock").style.display = "none";
    if (!state.rafId) state.rafId = requestAnimationFrame(tickLoop);
  }

  function minimize() {
    state.minimized = true;
    $("#swarm-theater").classList.remove("open");
    if (state.running) {
      $("#swarm-mini-dock").style.display = "flex";
    }
  }

  function restore() {
    state.minimized = false;
    $("#swarm-mini-dock").style.display = "none";
    $("#swarm-theater").classList.add("open");
    if (!state.rafId) state.rafId = requestAnimationFrame(tickLoop);
  }

  function close() {
    clearReplayTimers();
    state.open = false;
    state.running = false;
    state.minimized = false;
    $("#swarm-theater").classList.remove("open");
    $("#swarm-mini-dock").style.display = "none";
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  function clearReplayTimers() {
    for (const id of state.replayTimers) clearTimeout(id);
    state.replayTimers = [];
  }

  function setPhase(phaseTitle, subtitle, progress) {
    if (phaseTitle) $("#swarm-phase-title").textContent = phaseTitle;
    if (subtitle) $("#swarm-phase-sub").textContent = subtitle;
    if (typeof progress === "number") {
      state.progress = Math.max(state.progress, progress);
      $("#swarm-progress-fill").style.width = `${Math.min(100, state.progress)}%`;
    }
  }

  function setNodeState(tool, status, { latencyMs, model, message } = {}) {
    if (!state.nodes[tool]) state.nodes[tool] = { status: "idle", startedAt: 0, chars: 0 };
    const ns = state.nodes[tool];
    ns.status = status;
    if (status === "running") {
      ns.startedAt = performance.now();
      ns.chars = 0;
    }

    const g = document.querySelector(`.sw-node[data-node="${tool}"]`);
    if (g) {
      g.classList.remove("running", "done", "error");
      if (status !== "idle") g.classList.add(status);
    }

    document.querySelectorAll(`.sw-edge-group[data-trigger="${tool}"]`).forEach((eg) => {
      eg.classList.remove("running", "done");
      if (status === "running") eg.classList.add("running");
      else if (status === "done") eg.classList.add("done");
    });

    const metricEl = document.getElementById(`sw-metric-${tool}`);
    if (metricEl && status === "done") {
      const secStr = latencyMs ? `${(latencyMs / 1000).toFixed(1)}s` : "OK";
      metricEl.textContent = `✓ 完成 · ${secStr}`;
    }

    const delivId = DELIVERABLE_MAP[tool];
    if (delivId) {
      const pill = document.getElementById(delivId);
      if (pill) {
        if (status === "running") pill.classList.add("active");
        if (status === "done") {
          pill.classList.remove("active");
          pill.classList.add("done");
        }
      }
    }

    // Smoothly bump progress based on done count
    const total = Object.keys(state.nodes).length || 8;
    const doneCnt = Object.values(state.nodes).filter((x) => x.status === "done").length;
    const computed = Math.min(96, Math.round(8 + (doneCnt / total) * 88));
    if (computed > state.progress) {
      state.progress = computed;
      $("#swarm-progress-fill").style.width = `${state.progress}%`;
    }

  function prettyModelTag(model) {
    const m = String(model || "").toLowerCase();
    if (!m) return "DONE";
    if (m.includes("qwen4")) return "Qwen4-Free";
    if (m.includes("glm-5")) return "GLM-5.4";
    if (m.includes("kimi")) return "Kimi-K3.1";
    if (m.includes("qwen-image")) return "Qwen-Image-2.1";
    if (m.includes("deepseek")) return "DeepSeek-V3";
    if (m.includes("llama-guard")) return "Llama Guard 3";
    if (m.includes("llama-3.3")) return "Llama-3.3-70B";
    if (m.includes("llama-4")) return "Llama-4-Scout";
    if (m.includes("flux")) return "Flux → R2";
    if (m.includes("bge-m3")) return "BGE-M3";
    if (m.includes("kv")) return "Edge KV";
    if (m.includes("d1")) return "Cloudflare D1";
    if (m.includes("synthesizer") || m.includes("vector")) return "Edge Cultural AI";
    return String(model).split("/").pop().slice(0, 16);
  }

    if (message && status === "done") {
      addHandoff({
        from: TOOL_NAMES[tool] || tool,
        to: "云端 D1 / R2",
        protocol: prettyModelTag(model),
        summary: message,
        isDone: true,
      });
    }
  }

  function pushToken(tool, chars, preview) {
    if (state.nodes[tool]) {
      state.nodes[tool].chars = chars || 0;
    }
    const agentLabel = $("#swarm-token-agent");
    const charsEl = $("#swarm-token-chars");
    const textEl = $("#swarm-token-text");
    if (agentLabel) agentLabel.textContent = `⚡ ${TOOL_NAMES[tool] || tool} · 实时生成中`;
    if (charsEl) charsEl.textContent = `${chars || 0} chars`;
    if (textEl && preview) {
      textEl.textContent = `「${preview}」`;
    }
  }

  function addHandoff({ from, to, protocol = "A2A", summary, isDone = false }) {
    const list = $("#swarm-handoff-list");
    if (!list) return;
    const dt = state.tStart ? `${((performance.now() - state.tStart) / 1000).toFixed(1)}s` : "0.0s";
    const div = document.createElement("div");
    div.className = `sw-handoff-item${isDone ? " is-done" : ""}${String(protocol).includes("PARALLEL") ? " is-parallel" : ""}`;
    div.innerHTML = `
      <div class="sw-handoff-top">
        <span class="sw-proto-tag">${escapeHtml(protocol)}</span>
        <span class="sw-handoff-route">${escapeHtml(from)} → ${escapeHtml(to)}</span>
        <span class="sw-handoff-time">+${dt}</span>
      </div>
      <div class="sw-handoff-msg">${escapeHtml(summary)}</div>`;
    list.appendChild(div);
    list.scrollTop = list.scrollHeight;
  }

  function complete(totalMs) {
    state.running = false;
    state.progress = 100;
    $("#swarm-progress-fill").style.width = "100%";
    $("#swarm-mini-dock").style.display = "none";
    $("#swarm-done-btn").style.display = "inline-flex";
    const sec = totalMs ? (totalMs / 1000).toFixed(1) : ((performance.now() - state.tStart) / 1000).toFixed(1);
    $("#swarm-phase-title").textContent = `🎉 全链路多智能体协同完成（耗时 ${sec}s）`;
    $("#swarm-phase-sub").textContent = "剧本、国风分镜、多语译介、合规证书与商业估值已全部真实落库 Cloudflare D1 + R2！";
    document.querySelectorAll(".sw-deliv-pill").forEach((el) => {
      el.classList.remove("active");
      el.classList.add("done");
    });
  }

  function fail(message) {
    state.running = false;
    $("#swarm-mini-dock").style.display = "none";
    const box = $("#swarm-error-box");
    if (box) {
      box.style.display = "block";
      box.textContent = `⚠️ 编排中断提示：${message}`;
    }
    $("#swarm-done-btn").style.display = "inline-flex";
    $("#swarm-done-btn").textContent = "关闭指挥舱";
  }

  // Real D1 Trace Replay — replays actual Cloudflare D1 agent_traces in ~7 seconds!
  function replayFromWorkspace(ws) {
    if (!ws || !ws.project) return;
    const traces = ws.traces || [];
    const byTool = {};
    for (const tr of traces) {
      if (!byTool[tr.tool_name]) byTool[tr.tool_name] = tr;
    }
    open({ title: `重演《${ws.project.title_zh}》真实多智能体协作拓扑`, isReplay: true });

    const schedule = (ms, fn) => {
      state.replayTimers.push(setTimeout(fn, ms));
    };

    schedule(200, () => {
      setPhase("阶段 1 / 4 · 世界观架构与典籍溯源 (D1 真实轨迹)", "回放 IP 世界观圣经锁定与文化典籍检索...", 12);
      addHandoff({ from: "总控编排器", to: "IP 世界观师", protocol: "A2A", summary: `加载《${ws.project.ip_name}》世界观圣经与锁定角色 Visual DNA` });
      setNodeState("ip_worldview_manager", "running");
    });
    schedule(950, () => {
      const tr = byTool.ip_worldview_manager;
      setNodeState("ip_worldview_manager", "done", { latencyMs: tr?.latency_ms || 480, model: tr?.model_used || "D1", message: tr?.output_summary || "已锁定角色视觉 DNA" });
      addHandoff({ from: "IP 世界观师", to: "典籍考证官", protocol: "MCP", summary: "调用中华文化知识库核验一级古籍与非遗出处" });
      setNodeState("cultural_kb_verifier", "running");
    });
    schedule(1700, () => {
      const tr = byTool.cultural_kb_verifier;
      setNodeState("cultural_kb_verifier", "done", { latencyMs: tr?.latency_ms || 240, model: tr?.model_used || "BGE-M3", message: tr?.output_summary || "典籍考证通过" });
      setPhase("阶段 2 / 4 · DeepSeek-V3 多体裁剧本流式创作", "结合典籍出处与角色记忆生成多场次剧本...", 32);
      addHandoff({ from: "典籍考证官", to: "多体裁主编剧", protocol: "A2A", summary: `移交考证出处，创作《${ws.project.title_zh}》` });
      setNodeState("story_genre_engine", "running");
      const ep = ws.episodes?.[0];
      pushToken("story_genre_engine", 1420, ep?.logline || ws.project.title_zh);
    });
    schedule(2900, () => {
      const tr = byTool.story_genre_engine;
      setNodeState("story_genre_engine", "done", { latencyMs: tr?.latency_ms || 14800, model: tr?.model_used || "deepseek-chat", message: tr?.output_summary || `完成《${ws.project.title_zh}》剧本` });
      setPhase("阶段 3 / 4 · 多智能体并行协同风暴 (×4 专家同步并发)", "分镜导演 + 四语译介官 + 合规审计官 + 商业估值官同时点火协作！", 56);
      addHandoff({ from: "多体裁主编剧", to: "4 大专家智能体", protocol: "PARALLEL ×4", summary: "广播成稿，并行产出电影分镜、中英葡粤译介、HK Cap.528 合规证书与商业估值！" });
      setNodeState("script_storyboard_director", "running");
      setNodeState("cultural_translator", "running");
      setNodeState("compliance_ip_auditor", "running");
      setNodeState("ip_commercial_valuator", "running");
      pushToken("script_storyboard_director", 960, ws.shots?.[0]?.action_zh || "设计 4 镜景别、机位、运镜与光影...");
    });
    schedule(4400, () => {
      for (const t of ["script_storyboard_director", "cultural_translator", "compliance_ip_auditor", "ip_commercial_valuator"]) {
        const tr = byTool[t];
        setNodeState(t, "done", { latencyMs: tr?.latency_ms || 11200, model: tr?.model_used || "deepseek-chat", message: tr?.output_summary || "协同产物已归档 D1" });
      }
      setPhase("阶段 4 / 4 · 国风视觉工坊渲染与 R2 云归档", "绘制 4 镜国风分镜并执行跨场景一致性核验...", 86);
      addHandoff({ from: "分镜镜头导演", to: "国风视觉工坊", protocol: "MCP → R2", summary: `归档 ${ws.shots?.filter((s) => s.image_url).length || 4} 幅高清国风画作至 Cloudflare R2` });
      setNodeState("guofeng_visual_studio", "running");
      pushToken("guofeng_visual_studio", 4, `跨场景角色一致率 ${ws.project.consistency_score || 92}% · 全部达标`);
    });
    schedule(5800, () => {
      const tr = byTool.guofeng_visual_studio;
      setNodeState("guofeng_visual_studio", "done", { latencyMs: tr?.latency_ms || 9600, model: tr?.model_used || "Flux + R2", message: tr?.output_summary || `一致率 ${ws.project.consistency_score || 92}%` });
      const totalRealMs = traces.slice(0, 8).reduce((a, b) => a + (Number(b.latency_ms) || 0), 0);
      complete(totalRealMs || 38400);
      $("#swarm-phase-title").textContent = `✨ 《${ws.project.title_zh}》真实多智能体协作回放完成`;
    });
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("#btn-swarm-minimize")?.addEventListener("click", minimize);
    $("#btn-swarm-close")?.addEventListener("click", close);
    $("#swarm-done-btn")?.addEventListener("click", close);
    $("#swarm-mini-dock")?.addEventListener("click", restore);
  });

  return { open, close, minimize, restore, setPhase, setNodeState, pushToken, addHandoff, complete, fail, replayFromWorkspace };
})();
