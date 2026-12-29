import { getEnv, logAgentTrace } from "@/lib/ai";
import { QWEN_AUDIO_MODELS } from "@/lib/audio";
import { loadFullProjectWorkspace } from "@/lib/tools";

/**
 * Full-Duplex Real-Time Voice Cultural Director Proxy powered by:
 *   Entrypoint Runtime : qwen-audio-3.1-live (36K free quota)
 *   Foreground Voice   : qwen-audio-3.1-realtime-flash (1M free quota)
 *
 * Keeps QWEN_API_KEY 100% encrypted server-side on Cloudflare Workers while
 * bridging browser microphone 16kHz PCM <-> DashScope live full-duplex audio!
 */
export async function GET(request: Request) {
  const env = getEnv();
  const upgrade = request.headers.get("Upgrade");
  if (!upgrade || upgrade.toLowerCase() !== "websocket") {
    return Response.json({
      service: "AgentCanvas Live Voice Cultural Director (WebSocket Proxy)",
      runtime_model: QWEN_AUDIO_MODELS.LIVE_RUNTIME,
      foreground_model: QWEN_AUDIO_MODELS.REALTIME_FLASH,
      configured: Boolean(env.QWEN_API_KEY),
      usage: "Connect via WebSocket: wss://<host>/api/voice-live?project_id=<id>&lang=yue_hk|zh|en|pt&voice=longanqian_v3.1",
    });
  }

  if (!env.QWEN_API_KEY) {
    return new Response("QWEN_API_KEY secret is not configured", { status: 503 });
  }

  const url = new URL(request.url);
  const projectId = url.searchParams.get("project_id") || "";
  const lang = url.searchParams.get("lang") || "yue_hk";
  const defaultVoice =
    lang === "en"
      ? "beth_v3.1"
      : lang === "pt"
        ? "emily_v3.1"
        : lang === "zh"
          ? "longanqian_v3.1"
          : "xuyanchu_v3.1";
  const voice = url.searchParams.get("voice") || defaultVoice;

  let contextSummary = "AgentCanvas · 東方故事工坊（中華文化 IP 活化、影視分鏡與多語種國際傳播智能創作平台）";
  if (projectId) {
    const ws = await loadFullProjectWorkspace(env, projectId).catch(() => null);
    if (ws) {
      const ep = ws.episodes[ws.episodes.length - 1];
      contextSummary = `當前項目：《${ws.project.title_zh}》(${ws.project.title_en})，文化IP：${ws.project.ip_name}，體裁：${ws.project.genre}，核心精神：${ws.project.worldview_snapshot.spiritual_core}，大綱：${ep?.logline || ""}`;
    }
  }

  const langRule =
    lang === "en"
      ? "Respond concisely and warmly in 100% pure fluent English as a Hong Kong cultural film director."
      : lang === "pt"
        ? "Responda de forma concisa e acolhedora em português 100% puro como diretor cultural de cinema."
        : lang === "zh"
          ? "请用100%标准、亲切、专业的普通话作为中华文化影视导演与用户实时语音探讨剧本与分镜。"
          : "请讲粤语。請全程100%使用純正、地道、親切嘅香港粵語（廣東話）作為東方故事工坊嘅文化影視導演，簡潔精準回答用戶嘅劇本改編與非遺創作問題，嚴禁講普通話。";

  const instructions = `${langRule}\n項目背景：${contextSummary}\n每次回覆保持在 2 至 4 句內，方便實時語音互動並能直接轉化為劇本修訂指令。`;

  // Connect upstream to Alibaba Cloud DashScope qwen-audio-3.1-live
  const upstreamUrl = `https://dashscope.aliyuncs.com/api-ws/v1/realtime?model=${QWEN_AUDIO_MODELS.LIVE_RUNTIME}`;
  const upstreamResp = await fetch(upstreamUrl, {
    headers: {
      Upgrade: "websocket",
      Authorization: `Bearer ${env.QWEN_API_KEY}`,
    },
  });

  const upstreamWs = upstreamResp.webSocket;
  if (!upstreamWs) {
    const body = await upstreamResp.text().catch(() => "");
    return new Response(`Upstream qwen-audio-3.1-live handshake failed: ${upstreamResp.status} ${body}`, {
      status: 502,
    });
  }

  const pair = new WebSocketPair();
  const [clientWs, serverWs] = Object.values(pair);

  serverWs.accept();
  upstreamWs.accept();

  const t0 = Date.now();
  let evtSeq = 1;
  const nextEvtId = () => `ac_evt_${evtSeq++}`;
  let configured = false;

  // Relay DashScope -> Browser
  upstreamWs.addEventListener("message", (event) => {
    try {
      const raw = typeof event.data === "string" ? event.data : "";
      if (!raw) return;
      const ev = JSON.parse(raw) as Record<string, unknown>;
      const type = String(ev.type || "");

      if (type === "session.created" && !configured) {
        configured = true;
        upstreamWs.send(
          JSON.stringify({
            event_id: nextEvtId(),
            type: "session.update",
            session: {
              model: QWEN_AUDIO_MODELS.REALTIME_FLASH,
              modalities: ["text", "audio"],
              voice,
              instructions,
              input_audio_format: "pcm",
              output_audio_format: "pcm",
              turn_detection: { type: "server_vad" },
              delegation: { type: "none" },
            },
          })
        );
      }
      serverWs.send(raw);
    } catch {
      // ignore non-JSON
    }
  });

  upstreamWs.addEventListener("close", () => {
    try {
      serverWs.close(1000, "upstream closed");
    } catch {}
    void logAgentTrace(env, {
      project_id: projectId || null,
      protocol: "a2a",
      agent_name: "Qwen-Audio 3.1 Live Director",
      tool_name: "qwen_audio_live_session",
      status: "success",
      latency_ms: Date.now() - t0,
      model_used: `${QWEN_AUDIO_MODELS.LIVE_RUNTIME} + ${QWEN_AUDIO_MODELS.REALTIME_FLASH}`,
      input_summary: `Live duplex voice session (${lang}, ${voice})`,
      output_summary: `Completed live voice co-creation session (${Math.round((Date.now() - t0) / 1000)}s)`,
    });
  });

  upstreamWs.addEventListener("error", () => {
    try {
      serverWs.send(JSON.stringify({ type: "error", error: { message: "Upstream Qwen Live socket error" } }));
      serverWs.close(1011, "upstream error");
    } catch {}
  });

  // Relay Browser -> DashScope (normalize client audio frames to session.input_audio.append with event_id)
  serverWs.addEventListener("message", (event) => {
    try {
      const raw = typeof event.data === "string" ? event.data : "";
      if (!raw) return;
      const msg = JSON.parse(raw) as Record<string, unknown>;
      if (msg.type === "audio_chunk" && typeof msg.audio === "string") {
        upstreamWs.send(
          JSON.stringify({
            event_id: nextEvtId(),
            type: "session.input_audio.append",
            audio: msg.audio,
          })
        );
      } else if (msg.type) {
        if (!msg.event_id) msg.event_id = nextEvtId();
        upstreamWs.send(JSON.stringify(msg));
      }
    } catch {
      // ignore malformed frames
    }
  });

  serverWs.addEventListener("close", () => {
    try {
      upstreamWs.close(1000, "client closed");
    } catch {}
  });

  return new Response(null, {
    status: 101,
    webSocket: clientWs,
  });
}
