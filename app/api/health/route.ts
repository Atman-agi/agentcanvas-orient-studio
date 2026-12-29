import { getEnv, MODELS } from "@/lib/ai";

export async function GET() {
  const env = getEnv();
  const t0 = Date.now();
  try {
    const [wvCount, kbCount, prjCount, trCount] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) as c FROM ip_worldviews").first<{ c: number }>(),
      env.DB.prepare("SELECT COUNT(*) as c FROM cultural_kb").first<{ c: number }>(),
      env.DB.prepare("SELECT COUNT(*) as c FROM projects").first<{ c: number }>(),
      env.DB.prepare("SELECT COUNT(*) as c FROM agent_traces").first<{ c: number }>(),
    ]);

    // Quick KV ping
    await env.KV.put("health:ping", new Date().toISOString(), { expirationTtl: 120 });

    return Response.json({
      status: "ok",
      app: env.APP_NAME || "AgentCanvas · 東方故事工坊 (OrientCanvas Studio)",
      team_id: env.CONTEST_TEAM_ID || "AC-EC-1075",
      team_name: env.CONTEST_TEAM_NAME || "AgentCanvas",
      track: env.CONTEST_TRACK || "Education & Cultural Creativity · Scenario 14",
      latency_ms: Date.now() - t0,
      bindings: {
        d1: { status: "connected", worldviews: wvCount?.c ?? 0, cultural_kb: kbCount?.c ?? 0, projects: prjCount?.c ?? 0, agent_traces: trCount?.c ?? 0 },
        kv: { status: "connected" },
        r2: { status: "bound", bucket: "agentcanvas-orient-assets" },
        llm_primary: {
          provider: env.DEEPSEEK_API_KEY ? "DeepSeek API" : "Cloudflare Workers AI",
          model: env.DEEPSEEK_API_KEY ? (env.DEEPSEEK_MODEL || MODELS.DEEPSEEK_PRIMARY) : MODELS.LLM_PRIMARY,
          configured: Boolean(env.DEEPSEEK_API_KEY),
          fallback: MODELS.LLM_PRIMARY,
        },
        voice_audio: {
          provider: env.QWEN_API_KEY ? "Alibaba DashScope Qwen-Audio 3.1" : "Browser Web Speech",
          tts_model: "qwen-audio-3.1-realtime-flash",
          live_model: "qwen-audio-3.1-live",
          configured: Boolean(env.QWEN_API_KEY),
          live_ws_endpoint: "/api/voice-live",
        },
        workers_ai: { status: "bound", models: MODELS },
      },
      protocols: {
        a2a_card: "/.well-known/agent.json",
        a2a_rpc: "/api/a2a",
        mcp_rpc: "/api/mcp",
        mcp_tools_count: 8,
      },
    });
  } catch (err) {
    return Response.json(
      { status: "error", error: err instanceof Error ? err.message : "Health check failed" },
      { status: 500 }
    );
  }
}
