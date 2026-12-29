import { getEnv, sanitizeAndFirewallInput, uid } from "@/lib/ai";
import { synthesizeQwenAudioToR2, type AudioLang } from "@/lib/audio";
import {
  listAllCulturalKB,
  loadFullProjectWorkspace,
  toolComplianceIpAuditor,
  toolCulturalKbVerifier,
  toolCulturalTranslator,
  toolGuofengVisualStudio,
  toolIpCommercialValuator,
  toolIpWorldviewManager,
  toolScriptStoryboardDirector,
  toolStoryGenreEngine,
} from "@/lib/tools";
import type { GuofengStyle, NarrativeMode, StoryGenre, TargetMarket } from "@/lib/types";

const MCP_TOOLS = [
  {
    name: "ip_worldview_manager",
    description:
      "Retrieve or synthesize a Chinese/HK/GBA Cultural IP Worldview Bible with locked Character Visual DNA, spiritual core, world rules, and IP license provenance.",
    inputSchema: {
      type: "object",
      properties: {
        ip_id: { type: "string", description: "Optional canonical worldview ID (e.g. ip-cantonese-opera, ip-journey-west)" },
        ip_name: { type: "string", description: "Chinese or English IP name (canonical or brand-new custom IP)" },
        custom_premise: { type: "string", description: "Optional creative angle or premise" },
        ip_license_type: { type: "string", enum: ["public_domain", "licensed", "original"] },
      },
    },
  },
  {
    name: "cultural_kb_verifier",
    description:
      "Semantically verify historical, classical literature, or intangible cultural heritage claims against the D1 Chinese Cultural Knowledge Base using Workers AI BGE-M3, returning primary sources and scholarly controversy flags.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Topic or cultural claim to verify" },
        ip_name: { type: "string", description: "Associated IP name" },
        story_excerpt: { type: "string", description: "Optional story text to fact-check" },
      },
      required: ["query"],
    },
  },
  {
    name: "story_genre_engine",
    description:
      "Generate or iteratively co-create multi-genre Chinese cultural stories (short_drama, children_story, short_video, podcast, comic) with persistent cross-episode character memory.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Existing project ID (auto-creates if omitted)" },
        ip_name: { type: "string", description: "Cultural IP name" },
        genre: { type: "string", enum: ["short_drama", "children_story", "short_video", "podcast", "comic"] },
        audience: { type: "string", description: "Target audience description" },
        target_market: { type: "string", enum: ["hk_gba", "north_america", "europe", "southeast_asia", "lusophone"] },
        narrative_mode: { type: "string", enum: ["mandarin_standard", "hk_cantonese_gba", "bilingual_global"] },
        premise: { type: "string", description: "Story prompt or creative theme" },
        episode_num: { type: "integer", description: "Episode number (default 1)" },
        co_creation_instruction: { type: "string", description: "Optional revision instruction for multi-round co-creation" },
      },
      required: ["ip_name"],
    },
  },
  {
    name: "script_storyboard_director",
    description:
      "Convert an episode script into an executable production storyboard with shot sizes, camera angles/movements, lighting, audio/SFX, props/VFX, and Character-DNA-locked Guofeng visual prompts.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Project ID containing the target episode" },
        episode_id: { type: "string", description: "Optional specific episode ID (defaults to latest)" },
        shot_count: { type: "integer", description: "Number of storyboard shots (3-6, default 4)" },
      },
      required: ["project_id"],
    },
  },
  {
    name: "guofeng_visual_studio",
    description:
      "Render Guofeng storyboard illustrations via Workers AI Flux, store assets in Cloudflare R2, and evaluate cross-scene character consistency (>=75% target).",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Project ID" },
        episode_id: { type: "string", description: "Optional episode ID (defaults to latest)" },
      },
      required: ["project_id"],
    },
  },
  {
    name: "cultural_translator",
    description:
      "Translate an episode into English (en), Portuguese (pt), or Hong Kong Cantonese (yue_hk) with Cultural Allusion Annotations and target-market adaptation notes.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Project ID" },
        target_lang: { type: "string", enum: ["en", "pt", "yue_hk"] },
        target_market: { type: "string", enum: ["hk_gba", "north_america", "europe", "southeast_asia", "lusophone"] },
      },
      required: ["project_id", "target_lang"],
    },
  },
  {
    name: "compliance_ip_auditor",
    description:
      "Run Llama Guard 3 AI safety screening, Public Domain/Licensed/Original IP licensing classification, 5-market cultural taboo matrix, and generate a SHA-256 signed compliance certificate.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Project ID" },
        target_market: { type: "string", enum: ["hk_gba", "north_america", "europe", "southeast_asia", "lusophone"] },
      },
      required: ["project_id"],
    },
  },
  {
    name: "cultural_voice_narrator",
    description:
      "Synthesize studio-quality Cantonese (yue_hk), Mandarin (zh), English (en), or Portuguese (pt) neural voiceover using Qwen-Audio 3.1 (qwen-audio-3.1-realtime-flash) and cache the 24kHz WAV master in Cloudflare R2.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Script or narration text to synthesize (up to 320 chars per clip)" },
        lang: { type: "string", enum: ["yue_hk", "zh", "en", "pt"] },
        voice: { type: "string", enum: ["longanqian_v3.1", "longanfengyue_v3.1"] },
        project_id: { type: "string", description: "Optional project ID for R2 archival" },
      },
      required: ["text"],
    },
  },
  {
    name: "ip_commercial_valuator",
    description:
      "Generate cross-platform distribution strategy, IP licensing monetization tiers, Traditional-vs-AI ROI analysis, and ESG cultural preservation impact report.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Project ID to evaluate" },
      },
      required: ["project_id"],
    },
  },
];

export async function GET() {
  return Response.json({
    protocol: "Model Context Protocol (MCP)",
    version: "2025-03-26",
    transport: "HTTP JSON-RPC 2.0",
    endpoint: "/api/mcp",
    serverInfo: {
      name: "agentcanvas-orient-mcp",
      version: "1.0.0",
      publisher: "AgentCanvas Studio",
    },
    tools_count: MCP_TOOLS.length,
    tools: MCP_TOOLS,
  });
}

export async function POST(request: Request) {
  const env = getEnv();
  let rpc: { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
  try {
    rpc = (await request.json()) as typeof rpc;
  } catch {
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: invalid JSON" } },
      { status: 400 }
    );
  }

  const id = rpc.id ?? null;
  const method = rpc.method;
  const params = rpc.params || {};

  try {
    if (method === "initialize") {
      return Response.json({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2025-03-26",
          capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
          serverInfo: {
            name: "agentcanvas-orient-mcp",
            version: "1.0.0",
          },
        },
      });
    }

    if (method === "tools/list") {
      return Response.json({
        jsonrpc: "2.0",
        id,
        result: { tools: MCP_TOOLS },
      });
    }

    if (method === "resources/list") {
      const kb = await listAllCulturalKB(env);
      return Response.json({
        jsonrpc: "2.0",
        id,
        result: {
          resources: kb.map((k) => ({
            uri: `cultural-kb://${k.id}`,
            name: `${k.title_zh} (${k.title_en})`,
            description: `${k.ip_ref} · ${k.primary_source}`,
            mimeType: "application/json",
          })),
        },
      });
    }

    if (method === "resources/read") {
      const uri = String(params.uri || "");
      const kbId = uri.replace(/^cultural-kb:\/\//, "");
      const kb = await listAllCulturalKB(env);
      const item = kb.find((k) => k.id === kbId);
      if (!item) {
        return Response.json({
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: `Resource not found: ${uri}` },
        });
      }
      return Response.json({
        jsonrpc: "2.0",
        id,
        result: {
          contents: [{ uri, mimeType: "application/json", text: JSON.stringify(item, null, 2) }],
        },
      });
    }

    if (method === "tools/call") {
      const toolName = String(params.name || "");
      const args = (params.arguments || {}) as Record<string, unknown>;

      // Run security firewall across all string arguments
      for (const [k, v] of Object.entries(args)) {
        if (typeof v === "string") {
          const check = sanitizeAndFirewallInput(v);
          if (check.blocked) {
            return Response.json({
              jsonrpc: "2.0",
              id,
              error: { code: -32001, message: `${check.reason} (arg: ${k})` },
            });
          }
        }
      }

      let toolOutput: unknown;
      switch (toolName) {
        case "ip_worldview_manager": {
          toolOutput = await toolIpWorldviewManager(env, {
            ip_id: args.ip_id ? String(args.ip_id) : undefined,
            ip_name: args.ip_name ? String(args.ip_name) : undefined,
            custom_premise: args.custom_premise ? String(args.custom_premise) : undefined,
            ip_license_type: args.ip_license_type as "public_domain" | "licensed" | "original" | undefined,
            protocol: "mcp",
          });
          break;
        }
        case "cultural_kb_verifier": {
          toolOutput = await toolCulturalKbVerifier(env, {
            query: String(args.query || args.ip_name || "中華文化非遺"),
            ip_name: args.ip_name ? String(args.ip_name) : undefined,
            story_excerpt: args.story_excerpt ? String(args.story_excerpt) : undefined,
            protocol: "mcp",
          });
          break;
        }
        case "story_genre_engine": {
          let projectId = args.project_id ? String(args.project_id) : "";
          const { worldview } = await toolIpWorldviewManager(env, {
            ip_name: String(args.ip_name || "粵劇紅船"),
            protocol: "mcp",
          });
          const genre = (args.genre as StoryGenre) || "short_drama";
          const targetMarket = (args.target_market as TargetMarket) || "hk_gba";
          const narrativeMode = (args.narrative_mode as NarrativeMode) || "hk_cantonese_gba";
          const audience = String(args.audience || "全球年輕受眾與大灣區文化愛好者");
          if (!projectId) {
            projectId = uid("prj");
            await env.DB.prepare(
              `INSERT INTO projects (id, ip_id, ip_name, title_zh, title_en, genre, audience, target_market, narrative_mode, guofeng_style, status, worldview_snapshot_json)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
              .bind(
                projectId,
                worldview.id,
                worldview.name_zh,
                `${worldview.name_zh}·MCP共創項目`,
                `${worldview.name_en} MCP Project`,
                genre,
                audience,
                targetMarket,
                narrativeMode,
                "lingnan_neon_guofeng",
                "active",
                JSON.stringify(worldview)
              )
              .run();
          }
          const kb = await toolCulturalKbVerifier(env, {
            query: `${worldview.name_zh} ${String(args.premise || "")}`,
            ip_name: worldview.name_zh,
            project_id: projectId,
            protocol: "mcp",
          });
          toolOutput = await toolStoryGenreEngine(env, {
            project_id: projectId,
            worldview,
            genre,
            audience,
            target_market: targetMarket,
            narrative_mode: narrativeMode,
            premise: args.premise ? String(args.premise) : undefined,
            episode_num: args.episode_num ? Number(args.episode_num) : 1,
            co_creation_instruction: args.co_creation_instruction ? String(args.co_creation_instruction) : undefined,
            kb_context: kb.matched_entries,
            protocol: "mcp",
          });
          break;
        }
        case "script_storyboard_director": {
          const ws = await loadFullProjectWorkspace(env, String(args.project_id || ""));
          if (!ws || ws.episodes.length === 0) {
            throw new Error("Project or episode not found. Create a project first.");
          }
          const ep = args.episode_id
            ? ws.episodes.find((e) => e.id === String(args.episode_id)) || ws.episodes[0]
            : ws.episodes[0];
          toolOutput = await toolScriptStoryboardDirector(env, {
            project_id: ws.project.id,
            episode: ep,
            worldview: ws.project.worldview_snapshot,
            guofeng_style: ws.project.guofeng_style as GuofengStyle,
            shot_count: args.shot_count ? Number(args.shot_count) : 4,
            protocol: "mcp",
          });
          break;
        }
        case "guofeng_visual_studio": {
          const ws = await loadFullProjectWorkspace(env, String(args.project_id || ""));
          if (!ws || ws.episodes.length === 0) throw new Error("Project not found.");
          const ep = args.episode_id
            ? ws.episodes.find((e) => e.id === String(args.episode_id)) || ws.episodes[0]
            : ws.episodes[0];
          toolOutput = await toolGuofengVisualStudio(env, {
            project_id: ws.project.id,
            episode_id: ep.id,
            worldview: ws.project.worldview_snapshot,
            protocol: "mcp",
          });
          break;
        }
        case "cultural_translator": {
          const ws = await loadFullProjectWorkspace(env, String(args.project_id || ""));
          if (!ws || ws.episodes.length === 0) throw new Error("Project not found.");
          const ep = ws.episodes[0];
          toolOutput = await toolCulturalTranslator(env, {
            project_id: ws.project.id,
            episode: ep,
            worldview: ws.project.worldview_snapshot,
            target_lang: (args.target_lang as "en" | "pt" | "yue_hk") || "en",
            target_market: (args.target_market as TargetMarket) || ws.project.target_market,
            protocol: "mcp",
          });
          break;
        }
        case "compliance_ip_auditor": {
          const ws = await loadFullProjectWorkspace(env, String(args.project_id || ""));
          if (!ws || ws.episodes.length === 0) throw new Error("Project not found.");
          const ep = ws.episodes[0];
          toolOutput = await toolComplianceIpAuditor(env, {
            project_id: ws.project.id,
            episode: ep,
            worldview: ws.project.worldview_snapshot,
            target_market: (args.target_market as TargetMarket) || ws.project.target_market,
            protocol: "mcp",
          });
          break;
        }
        case "cultural_voice_narrator": {
          toolOutput = await synthesizeQwenAudioToR2(env, {
            project_id: args.project_id ? String(args.project_id) : undefined,
            text: String(args.text || "歡迎來到香港東方故事工坊。"),
            lang: (args.lang as AudioLang) || "yue_hk",
            voice: args.voice ? String(args.voice) : "longanqian_v3.1",
            protocol: "mcp",
          });
          break;
        }
        case "ip_commercial_valuator": {
          const ws = await loadFullProjectWorkspace(env, String(args.project_id || ""));
          if (!ws || ws.episodes.length === 0) throw new Error("Project not found.");
          toolOutput = await toolIpCommercialValuator(env, {
            project_id: ws.project.id,
            episode: ws.episodes[ws.episodes.length - 1],
            worldview: ws.project.worldview_snapshot,
            target_market: ws.project.target_market,
            genre: ws.project.genre,
            protocol: "mcp",
          });
          break;
        }
        default:
          return Response.json({
            jsonrpc: "2.0",
            id,
            error: { code: -32601, message: `Unknown MCP tool: ${toolName}` },
          });
      }

      return Response.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(toolOutput, null, 2) }],
          structuredContent: toolOutput,
          isError: false,
        },
      });
    }

    return Response.json({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Unsupported MCP method: ${method}` },
    });
  } catch (err) {
    return Response.json(
      {
        jsonrpc: "2.0",
        id,
        error: {
          code: -32000,
          message: err instanceof Error ? err.message : "Internal MCP tool error",
        },
      },
      { status: 500 }
    );
  }
}
