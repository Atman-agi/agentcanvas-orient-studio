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

    await env.KV.put("health:ping", new Date().toISOString(), { expirationTtl: 120 });

    return Response.json({
      status: "ok",
      app: env.APP_NAME || "AgentCanvas · 東方故事工坊 (OrientCanvas Studio)",
      edition: "Studio v1.0",
      latency_ms: Date.now() - t0,
      bindings: {
        d1: { status: "connected", worldviews: wvCount?.c ?? 0, cultural_kb: kbCount?.c ?? 0, projects: prjCount?.c ?? 0, agent_traces: trCount?.c ?? 0 },
        kv: { status: "connected" },
        r2: { status: "bound", bucket: "agentcanvas-orient-assets" },
        llm_primary: {
          provider: "DeepSeek Dual-Key + Cloudflare Workers Paid (Fallback: Alibaba Free 6-Model Pool)",
          model: env.DEEPSEEK_MODEL || MODELS.DEEPSEEK_PRIMARY,
          configured: Boolean(env.DEEPSEEK_API_KEY || env.DEEPSEEK_API_KEY_2),
          keys_active: [env.DEEPSEEK_API_KEY, env.DEEPSEEK_API_KEY_2].filter(Boolean).length,
          fallback_cf_paid: MODELS.LLM_PRIMARY,
          fallback_alibaba_free: ["qwen4-max", "glm-5.4", "kimi-k3.1-pro", "deepseek-v4.1-flash-1214", "qwen4-35b-a3b"],
        },
        image_gen: {
          primary: "Cloudflare Workers Paid (@cf/black-forest-labs/flux-1-schnell)",
          fallback_alibaba_free: ["qwen-image-2.1-turbo", "qwen-image-2.1-pro"],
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
        mcp_tools_count: 9,
      },
    });
  } catch (err) {
    return Response.json(
      { status: "error", error: err instanceof Error ? err.message : "Health check failed" },
      { status: 500 }
    );
  }
}
