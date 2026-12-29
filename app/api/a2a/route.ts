import { getEnv, logAgentTrace, sanitizeAndFirewallInput, uid } from "@/lib/ai";
import {
  loadFullProjectWorkspace,
  toolComplianceIpAuditor,
  toolCulturalKbVerifier,
  toolCulturalTranslator,
  toolIpWorldviewManager,
  toolScriptStoryboardDirector,
  toolStoryGenreEngine,
} from "@/lib/tools";
import type { GuofengStyle, NarrativeMode, StoryGenre, TargetMarket } from "@/lib/types";

export async function POST(request: Request) {
  const env = getEnv();
  const t0 = Date.now();

  let rpc: { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
  try {
    rpc = (await request.json()) as typeof rpc;
  } catch {
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Invalid JSON payload" } },
      { status: 400 }
    );
  }

  const id = rpc.id ?? uid("a2a");
  const method = rpc.method || "tasks/send";
  const params = rpc.params || {};

  try {
    if (method === "tasks/get") {
      const taskId = String(params.id || "");
      const cached = await env.KV.get(`a2a:task:${taskId}`, "json");
      if (!cached) {
        return Response.json({
          jsonrpc: "2.0",
          id,
          error: { code: -32004, message: `A2A task not found: ${taskId}` },
        });
      }
      return Response.json({ jsonrpc: "2.0", id, result: cached });
    }

    if (method === "tasks/send") {
      const messageObj = (params.message || {}) as {
        parts?: Array<{ type?: string; text?: string; data?: Record<string, unknown> }>;
      };
      const firstText = messageObj.parts?.find((p) => p.text)?.text || String(params.prompt || "以香港粵劇紅船為IP創作短劇與多語種合規交付包");
      const structuredData = messageObj.parts?.find((p) => p.data)?.data || {};

      const fw = sanitizeAndFirewallInput(firstText);
      if (fw.blocked) {
        return Response.json(
          { jsonrpc: "2.0", id, error: { code: -32001, message: fw.reason } },
          { status: 400 }
        );
      }

      const taskId = String(params.id || uid("a2a-task"));
      const ipName = String(structuredData.ip_name || fw.clean.slice(0, 30));
      const genre = (structuredData.genre as StoryGenre) || "short_drama";
      const targetMarket = (structuredData.target_market as TargetMarket) || "north_america";
      const narrativeMode = (structuredData.narrative_mode as NarrativeMode) || "hk_cantonese_gba";
      const guofengStyle = (structuredData.guofeng_style as GuofengStyle) || "lingnan_neon_guofeng";

      const projectId = uid("prj");
      // 1) Worldview Architect
      const { worldview } = await toolIpWorldviewManager(env, {
        ip_id: structuredData.ip_id ? String(structuredData.ip_id) : undefined,
        ip_name: ipName,
        custom_premise: fw.clean,
        project_id: projectId,
        protocol: "a2a",
      });

      await env.DB.prepare(
        `INSERT INTO projects (id, ip_id, ip_name, title_zh, title_en, genre, audience, target_market, narrative_mode, guofeng_style, status, worldview_snapshot_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          projectId,
          worldview.id,
          worldview.name_zh,
          `${worldview.name_zh}·A2A智能創作`,
          `${worldview.name_en} · A2A Creation`,
          genre,
          String(structuredData.audience || "全球文化受眾與大灣區觀眾"),
          targetMarket,
          narrativeMode,
          guofengStyle,
          "orchestrating",
          JSON.stringify(worldview)
        )
        .run();

      // 2) Cultural KB Verifier
      const kb = await toolCulturalKbVerifier(env, {
        query: fw.clean,
        ip_name: worldview.name_zh,
        project_id: projectId,
        protocol: "a2a",
      });

      // 3) Story Genre Engine
      const { episode } = await toolStoryGenreEngine(env, {
        project_id: projectId,
        worldview,
        genre,
        audience: String(structuredData.audience || "全球文化受眾與大灣區觀眾"),
        target_market: targetMarket,
        narrative_mode: narrativeMode,
        premise: fw.clean,
        kb_context: kb.matched_entries,
        protocol: "a2a",
      });

      // Update project title from episode
      await env.DB.prepare("UPDATE projects SET title_zh = ?, title_en = ?, status = 'ready' WHERE id = ?")
        .bind(episode.title_zh, episode.title_en, projectId)
        .run();

      // 4) Parallel A2A Sub-Agents: Storyboard Director + English Cultural Translator + IP Compliance Auditor
      const [storyboardRes, translationRes, complianceRes] = await Promise.all([
        toolScriptStoryboardDirector(env, {
          project_id: projectId,
          episode,
          worldview,
          guofeng_style: guofengStyle,
          shot_count: 4,
          protocol: "a2a",
        }),
        toolCulturalTranslator(env, {
          project_id: projectId,
          episode,
          worldview,
          target_lang: "en",
          target_market: targetMarket,
          protocol: "a2a",
        }),
        toolComplianceIpAuditor(env, {
          project_id: projectId,
          episode,
          worldview,
          target_market: targetMarket,
          protocol: "a2a",
        }),
      ]);

      await logAgentTrace(env, {
        project_id: projectId,
        protocol: "a2a",
        agent_name: "A2A Master Orchestrator",
        tool_name: "a2a.tasks/send",
        status: "success",
        latency_ms: Date.now() - t0,
        model_used: "multi-agent-edge-pipeline",
        input_summary: fw.clean.slice(0, 140),
        output_summary: `Completed project ${projectId}: ${storyboardRes.shots.length} shots, ${translationRes.translation.allusions.length} allusions, safety=${complianceRes.safety_score}%`,
      });

      const workspace = await loadFullProjectWorkspace(env, projectId);
      const taskResult = {
        id: taskId,
        status: { state: "completed", timestamp: new Date().toISOString() },
        metadata: {
          project_id: projectId,
          latency_ms: Date.now() - t0,
          agents_invoked: [
            "ip_worldview_manager",
            "cultural_kb_verifier",
            "story_genre_engine",
            "script_storyboard_director",
            "cultural_translator",
            "compliance_ip_auditor",
          ],
        },
        artifacts: [
          {
            name: "orientcanvas_project_workspace",
            mimeType: "application/json",
            parts: [{ type: "data", data: workspace }],
          },
        ],
      };

      await env.KV.put(`a2a:task:${taskId}`, JSON.stringify(taskResult), { expirationTtl: 3600 }).catch(() => {});

      return Response.json({ jsonrpc: "2.0", id, result: taskResult });
    }

    return Response.json({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Unsupported A2A method: ${method}` },
    });
  } catch (err) {
    return Response.json(
      {
        jsonrpc: "2.0",
        id,
        error: {
          code: -32000,
          message: err instanceof Error ? err.message : "A2A orchestration failed",
        },
      },
      { status: 500 }
    );
  }
}
