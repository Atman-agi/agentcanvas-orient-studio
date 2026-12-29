import { getEnv, logAgentTrace, sanitizeAndFirewallInput, uid } from "@/lib/ai";
import { invalidateProjectEdgeCaches, KV_KEYS, KV_TTL, kvGetJson, kvJsonResponse, kvSetJson } from "@/lib/cache";
import {
  loadFullProjectWorkspace,
  rowToProject,
  toolComplianceIpAuditor,
  toolCulturalKbVerifier,
  toolCulturalTranslator,
  toolIpWorldviewManager,
  toolScriptStoryboardDirector,
  toolStoryGenreEngine,
} from "@/lib/tools";
import type { GuofengStyle, NarrativeMode, StoryGenre, TargetMarket } from "@/lib/types";

export async function GET() {
  const t0 = Date.now();
  try {
    const env = getEnv();
    const cacheKey = KV_KEYS.projectsList();
    const cached = await kvGetJson<{ ok: boolean; count: number; projects: unknown[] }>(env, cacheKey);
    if (cached && Array.isArray(cached.projects)) {
      return kvJsonResponse(cached, { hit: true, key: cacheKey, ttlSec: KV_TTL.PROJECTS_LIST, latencyMs: Date.now() - t0 });
    }
    const { results } = await env.DB.prepare(
      "SELECT * FROM projects ORDER BY updated_at DESC LIMIT 30"
    ).all();
    const projects = (results || []).map((r) => rowToProject(r as Record<string, unknown>));
    const payload = { ok: true, count: projects.length, projects };
    await kvSetJson(env, cacheKey, payload, KV_TTL.PROJECTS_LIST);
    return kvJsonResponse(payload, { hit: false, key: cacheKey, ttlSec: KV_TTL.PROJECTS_LIST, latencyMs: Date.now() - t0 });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to list projects" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const env = getEnv();
  const t0 = Date.now();
  try {
    const body = (await request.json()) as {
      ip_id?: string;
      ip_name?: string;
      genre?: StoryGenre;
      audience?: string;
      target_market?: TargetMarket;
      narrative_mode?: NarrativeMode;
      guofeng_style?: GuofengStyle;
      premise?: string;
      ip_license_type?: "public_domain" | "licensed" | "original";
      include_portuguese?: boolean;
      include_cantonese?: boolean;
    };

    const fw = sanitizeAndFirewallInput(`${body.ip_name || ""} ${body.premise || ""} ${body.audience || ""}`);
    if (fw.blocked) {
      return Response.json({ ok: false, error: fw.reason }, { status: 400 });
    }

    const genre: StoryGenre = body.genre || "short_drama";
    const audience = sanitizeAndFirewallInput(body.audience || "全球Z世代文化受眾與親子/影視愛好者").clean;
    const targetMarket: TargetMarket = body.target_market || "north_america";
    const narrativeMode: NarrativeMode = body.narrative_mode || "hk_cantonese_gba";
    const guofengStyle: GuofengStyle = body.guofeng_style || "lingnan_neon_guofeng";
    const premise = sanitizeAndFirewallInput(body.premise || "").clean;

    const projectId = uid("prj");

    // Step 1: IP Worldview Architect
    const { worldview } = await toolIpWorldviewManager(env, {
      ip_id: body.ip_id,
      ip_name: body.ip_name,
      custom_premise: premise,
      ip_license_type: body.ip_license_type,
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
        `${worldview.name_zh}·創作中`,
        `${worldview.name_en} (Generating)`,
        genre,
        audience,
        targetMarket,
        narrativeMode,
        guofengStyle,
        "orchestrating",
        JSON.stringify(worldview)
      )
      .run();

    // Step 2: Chinese Cultural Knowledge Base MCP Verification (BGE-M3)
    const kbAudit = await toolCulturalKbVerifier(env, {
      query: `${worldview.name_zh} ${premise || worldview.spiritual_core}`,
      ip_name: worldview.name_zh,
      project_id: projectId,
      protocol: "a2a",
    });

    // Step 3: Multi-Genre Story & Continuity Writer
    const { episode } = await toolStoryGenreEngine(env, {
      project_id: projectId,
      worldview,
      genre,
      audience,
      target_market: targetMarket,
      narrative_mode: narrativeMode,
      premise,
      episode_num: 1,
      kb_context: kbAudit.matched_entries,
      protocol: "a2a",
    });

    await env.DB.prepare(
      "UPDATE projects SET title_zh = ?, title_en = ?, status = 'ready', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    )
      .bind(episode.title_zh, episode.title_en, projectId)
      .run();

    // Step 4: Parallel A2A Agents — Storyboard Director + English Translation (+ optional PT/YUE) + IP/Safety Compliance Auditor
    const tasks: Array<Promise<unknown>> = [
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
    ];

    if (body.include_portuguese || targetMarket === "lusophone") {
      tasks.push(
        toolCulturalTranslator(env, {
          project_id: projectId,
          episode,
          worldview,
          target_lang: "pt",
          target_market: "lusophone",
          protocol: "a2a",
        })
      );
    }

    if (body.include_cantonese || narrativeMode === "hk_cantonese_gba") {
      tasks.push(
        toolCulturalTranslator(env, {
          project_id: projectId,
          episode,
          worldview,
          target_lang: "yue_hk",
          target_market: "hk_gba",
          protocol: "a2a",
        })
      );
    }

    await Promise.all(tasks);

    await logAgentTrace(env, {
      project_id: projectId,
      protocol: "a2a",
      agent_name: "OrientCanvas A2A Orchestrator",
      tool_name: "create_full_ip_pipeline",
      status: "success",
      latency_ms: Date.now() - t0,
      model_used: "cloudflare-workers-ai-swarm",
      input_summary: `${worldview.name_zh} [${genre}] -> ${targetMarket}`,
      output_summary: `End-to-end A2A pipeline completed in ${Date.now() - t0}ms (ready for Flux Guofeng visual rendering & exports)`,
    });

    await invalidateProjectEdgeCaches(env, projectId);
    const workspace = await loadFullProjectWorkspace(env, projectId);
    return Response.json({ ok: true, latency_ms: Date.now() - t0, workspace }, { status: 201 });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to orchestrate project" },
      { status: 500 }
    );
  }
}
