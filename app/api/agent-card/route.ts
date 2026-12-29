export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const card = {
    protocolVersion: "0.3.0",
    name: "AgentCanvas · 東方故事工坊 (OrientCanvas Studio)",
    description:
      "Multi-Agent Chinese Cultural IP Revitalization, Filmable Storyboarding, Guofeng Visual Synthesis, Studio Neural Voiceover & Live Voice Director, Multilingual Cultural Translation (CN/EN/PT/HK Cantonese), and IP Licensing & Overseas Compliance Studio.",
    url: `${origin}/api/a2a`,
    provider: {
      organization: "AgentCanvas · OrientCanvas Studio",
      url: origin,
    },
    version: "1.0.0",
    documentationUrl: origin,
    capabilities: {
      streaming: false,
      pushNotifications: false,
      stateTransitionHistory: true,
      mcpServerUrl: `${origin}/api/mcp`,
    },
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: [
      "application/json",
      "text/markdown",
      "application/xml+fdx",
      "application/pdf",
      "text/csv",
      "text/html",
    ],
    securityGuardrails: {
      promptFirewall: "Deterministic Prompt-Injection & PII Redaction Firewall",
      aiSafetyModel: "@cf/meta/llama-guard-3-8b",
      culturalVerificationModel: "@cf/baai/bge-m3 + Chinese Cultural Knowledge Base (Cloudflare D1)",
      visualConsistencyVerifier: "Character Visual DNA Lock + @cf/meta/llama-3.2-11b-vision-instruct (>=75% mandate)",
      ipProvenance: "Public Domain / Licensed / Original Classification + SHA-256 Signed Compliance Certificate",
    },
    platformLaunchReadiness: {
      netdragonMuyu: true,
      netdragonYanle: true,
      cloudflareEdgeNative: ["Workers", "Workers AI", "D1", "KV", "R2"],
    },
    skills: [
      {
        id: "ip_worldview_manager",
        name: "IP Worldview Manager (IP世界觀與設定一致性)",
        description: "Loads or synthesizes canonical Chinese/HK/GBA IP Worldview Bibles with locked Character Visual DNA and setting consistency rules.",
        tags: ["worldview", "ip", "consistency", "hk-gba"],
      },
      {
        id: "cultural_kb_verifier",
        name: "Chinese Cultural Knowledge Base Verifier (中華文化知識庫MCP)",
        description: "Semantically verifies historical, literary, and intangible cultural heritage facts against primary citations using BGE-M3 and flags scholarly controversies.",
        tags: ["rag", "citations", "cultural-accuracy", "bge-m3"],
      },
      {
        id: "story_genre_engine",
        name: "Multi-Genre Story & Co-Creation Engine (多體裁故事與長期記憶共創)",
        description: "Creates and iteratively co-creates Short Drama, Children's Story, Short Video, Podcast, and Comic scripts with persistent cross-episode character memory.",
        tags: ["screenwriting", "multi-genre", "co-creation", "memory"],
      },
      {
        id: "script_storyboard_director",
        name: "Storyboard & Camera Language Director (劇本與分鏡引擎)",
        description: "Transforms scripts into executable film storyboards with shot sizes, camera angles, movements, lighting, SFX, and DNA-locked visual prompts.",
        tags: ["storyboard", "cinematography", "filmable"],
      },
      {
        id: "guofeng_visual_studio",
        name: "Guofeng Visual Studio & Consistency Auditor (國風視覺生成)",
        description: "Generates Guofeng storyboard frames via Cloudflare Workers AI Flux, persists assets in R2, and audits >=75% cross-scene character consistency.",
        tags: ["flux", "guofeng", "r2", "consistency"],
      },
      {
        id: "cultural_translator",
        name: "Multilingual Cultural Translator (中英葡粵文化譯介與典故注釋)",
        description: "Translates stories into English, Portuguese, and Hong Kong Cantonese with rich cultural allusion annotations and target-market adaptation notes.",
        tags: ["translation", "english", "portuguese", "cantonese", "allusions"],
      },
      {
        id: "compliance_ip_auditor",
        name: "IP Licensing & Overseas Taboo Compliance Auditor (合規審查)",
        description: "Performs Llama Guard 3 safety screening, Public Domain/Licensed/Original IP provenance analysis, 5-market cultural taboo checks, and SHA-256 certification.",
        tags: ["compliance", "ip-licensing", "llama-guard-3", "overseas-taboo"],
      },
      {
        id: "cultural_voice_narrator",
        name: "Qwen-Audio 3.1 Neural Voiceover & Live Voice Director (粵普英葡雲端配音與實時語音導演)",
        description: "Synthesizes studio-grade 24kHz Cantonese, Mandarin, English, and Portuguese narration via qwen-audio-3.1-realtime-flash (cached in R2) and hosts a full-duplex live voice cultural director via qwen-audio-3.1-live (/api/voice-live).",
        tags: ["tts", "cantonese", "qwen-audio-3.1", "realtime-voice", "r2"],
      },
      {
        id: "ip_commercial_valuator",
        name: "IP Commercialization, Licensing & ESG Strategist (商業發行、授權估值與ESG分析)",
        description: "Generates multi-platform launch roadmaps, B2B licensing valuation tiers, Traditional-vs-AI ROI breakdowns, and ESG cultural preservation metrics.",
        tags: ["commercial", "roi", "licensing", "esg"],
      },
    ],
  };

  return Response.json(card, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=300",
    },
  });
}
