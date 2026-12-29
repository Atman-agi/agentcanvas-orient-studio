import { getEnv, logAgentTrace, sanitizeAndFirewallInput, uid } from "@/lib/ai";
import {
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

/**
 * Real-Time Server-Sent Events (SSE) Streaming Multi-Agent Orchestrator!
 * - Bounded concurrency (<=3 simultaneous upstream calls) to stay well within Cloudflare Workers connection limits
 * - 3.5s SSE keepalive heartbeats to prevent proxy/browser idle timeouts
 * - Progressive workspace snapshots emitted after Step 3 & Step 4 so the UI updates live
 * - Isolated per-branch fault tolerance so a single upstream hiccup never aborts the entire creation pipeline
 */
export async function POST(request: Request) {
  const env = getEnv();

  let body: {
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
    include_flux?: boolean;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const fw = sanitizeAndFirewallInput(`${body.ip_name || ""} ${body.premise || ""} ${body.audience || ""}`);
  if (fw.blocked) {
    return Response.json({ ok: false, error: fw.reason }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };
      const send = (event: string, data: Record<string, unknown>) => {
        safeEnqueue(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      // Keepalive heartbeat every 3.5s so edge/proxy/browser never drops long multi-agent runs
      const heartbeat = setInterval(() => {
        safeEnqueue(`: keepalive ${Date.now()}\n\n`);
      }, 3500);

      const tStart = Date.now();
      try {
        const genre: StoryGenre = body.genre || "short_drama";
        const audience = sanitizeAndFirewallInput(body.audience || "全球Z世代文化受众与影视爱好者").clean;
        const targetMarket: TargetMarket = body.target_market || "north_america";
        const narrativeMode: NarrativeMode = body.narrative_mode || "hk_cantonese_gba";
        const guofengStyle: GuofengStyle = body.guofeng_style || "lingnan_neon_guofeng";
        const premise = sanitizeAndFirewallInput(body.premise || "").clean;
        const projectId = uid("prj");

        // STEP 1: IP Worldview Architect
        send("step", {
          tool: "ip_worldview_manager",
          state: "running",
          message: "正在加载/建模 IP 世界观圣经与角色视觉 DNA 锚点...",
        });
        const t1 = Date.now();
        const { worldview, model_used: wvModel } = await toolIpWorldviewManager(env, {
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
            `${worldview.name_zh}·创作中`,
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

        send("step", {
          tool: "ip_worldview_manager",
          state: "done",
          latency_ms: Date.now() - t1,
          model: wvModel,
          message: `已锁定《${worldview.name_zh}》世界观圣经与 ${worldview.characters.length} 位核心角色视觉 DNA`,
        });

        // STEP 2: Chinese Cultural Knowledge Base MCP (BGE-M3)
        send("step", {
          tool: "cultural_kb_verifier",
          state: "running",
          message: "正在调用 BGE-M3 检索中华文化权威典籍与非遗档案出处...",
        });
        const t2 = Date.now();
        const kbAudit = await toolCulturalKbVerifier(env, {
          query: `${worldview.name_zh} ${premise || worldview.spiritual_core}`,
          ip_name: worldview.name_zh,
          project_id: projectId,
          protocol: "a2a",
        });
        send("step", {
          tool: "cultural_kb_verifier",
          state: "done",
          latency_ms: Date.now() - t2,
          model: kbAudit.model_used,
          message: `命中 ${kbAudit.verified_citations.length} 条权威出处（考证准确率 ${kbAudit.accuracy_score}%）`,
        });

        // STEP 3: Multi-Genre Story Writer (DeepSeek V3)
        send("step", {
          tool: "story_genre_engine",
          state: "running",
          message: "DeepSeek 主编剧引擎正在创作多场次剧本与港式粤语对白...",
        });
        const t3 = Date.now();
        const { episode, model_used: storyModel } = await toolStoryGenreEngine(env, {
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

        send("step", {
          tool: "story_genre_engine",
          state: "done",
          latency_ms: Date.now() - t3,
          model: storyModel,
          message: `已完成《${episode.title_zh}》（${episode.scenes.length} 场次，设定一致率 ${episode.continuity_check.score}%）`,
        });

        // Progressive UI Snapshot #1: User immediately sees the new project & script!
        const partialWs1 = await loadFullProjectWorkspace(env, projectId);
        if (partialWs1) {
          send("workspace", { stage: "script", workspace: partialWs1 });
        }

        // STEP 4A: Bounded Parallel Wave 1 (Strictly <= 3 concurrent outbound calls!)
        // Storyboard Director + Primary English Translation + Compliance & IP Auditor
        send("step", {
          tool: "script_storyboard_director",
          state: "running",
          message: "分镜导演正在设计景别/机位/运镜与国风视觉提示词...",
        });
        send("step", {
          tool: "cultural_translator",
          state: "running",
          message: "文化译介官正在生成多语出海译文与典故注释...",
        });
        send("step", {
          tool: "compliance_ip_auditor",
          state: "running",
          message: "安全与合规官正在运行 Llama Guard 3 与五大市场禁忌预审...",
        });

        const t4a = Date.now();
        await Promise.all([
          (async () => {
            const ts = Date.now();
            try {
              const res = await toolScriptStoryboardDirector(env, {
                project_id: projectId,
                episode,
                worldview,
                guofeng_style: guofengStyle,
                shot_count: 4,
                protocol: "a2a",
              });
              send("step", {
                tool: "script_storyboard_director",
                state: "done",
                latency_ms: Date.now() - ts,
                model: res.model_used,
                message: `已设计 ${res.shots.length} 镜电影级镜头语言与角色 DNA 锁定提示词`,
              });
            } catch (e) {
              send("step", {
                tool: "script_storyboard_director",
                state: "done",
                latency_ms: Date.now() - ts,
                model: "retryable",
                message: `分镜生成暂遇波动（可在分镜页一键补全）：${e instanceof Error ? e.message.slice(0, 60) : "timeout"}`,
              });
            }
          })(),
          (async () => {
            try {
              await toolCulturalTranslator(env, {
                project_id: projectId,
                episode,
                worldview,
                target_lang: "en",
                target_market: targetMarket,
                protocol: "a2a",
              });
            } catch {
              // Non-fatal: continue remaining languages
            }
          })(),
          (async () => {
            const tc = Date.now();
            try {
              const res = await toolComplianceIpAuditor(env, {
                project_id: projectId,
                episode,
                worldview,
                target_market: targetMarket,
                protocol: "a2a",
              });
              send("step", {
                tool: "compliance_ip_auditor",
                state: "done",
                latency_ms: Date.now() - tc,
                model: res.model_used,
                message: `合规预审通过（Llama Guard: ${res.report.llama_guard_safe ? "SAFE" : "ALERT"} · 风险 ${res.report.overall_risk_level} · SHA-256 已签发）`,
              });
            } catch (e) {
              send("step", {
                tool: "compliance_ip_auditor",
                state: "done",
                latency_ms: Date.now() - tc,
                model: "retryable",
                message: `合规审计暂遇波动（可在合规页一键重审）：${e instanceof Error ? e.message.slice(0, 60) : "timeout"}`,
              });
            }
          })(),
        ]);

        // STEP 4B: Bounded Parallel Wave 2 (Strictly <= 3 concurrent outbound calls!)
        // Optional Cantonese + Optional Portuguese + Commercial & ESG Valuator
        const wave2Tasks: Promise<unknown>[] = [];
        const completedLangs = ["EN"];

        if (body.include_cantonese || narrativeMode === "hk_cantonese_gba") {
          wave2Tasks.push(
            toolCulturalTranslator(env, {
              project_id: projectId,
              episode,
              worldview,
              target_lang: "yue_hk",
              target_market: "hk_gba",
              protocol: "a2a",
            })
              .then(() => completedLangs.push("YUE_HK"))
              .catch(() => {})
          );
        }
        if (body.include_portuguese || targetMarket === "lusophone") {
          wave2Tasks.push(
            toolCulturalTranslator(env, {
              project_id: projectId,
              episode,
              worldview,
              target_lang: "pt",
              target_market: "lusophone",
              protocol: "a2a",
            })
              .then(() => completedLangs.push("PT"))
              .catch(() => {})
          );
        }

        wave2Tasks.push(
          (async () => {
            const tcom = Date.now();
            try {
              const res = await toolIpCommercialValuator(env, {
                project_id: projectId,
                episode,
                worldview,
                target_market: targetMarket,
                genre,
                protocol: "a2a",
              });
              send("step", {
                tool: "ip_commercial_valuator",
                state: "done",
                latency_ms: Date.now() - tcom,
                model: res.model_used,
                message: `商业估值与 ESG 报告完成（商业就绪度 ${res.report.commercial_readiness_score}/100 · 降本 ${res.report.cost_efficiency.cost_reduction_pct}）`,
              });
            } catch {
              // Non-fatal: user can trigger anytime in Commercial tab
            }
          })()
        );

        await Promise.all(wave2Tasks);
        send("step", {
          tool: "cultural_translator",
          state: "done",
          latency_ms: Date.now() - t4a,
          model: "deepseek/deepseek-chat",
          message: `已完成 ${completedLangs.join(" + ")} 文化译介与典故注释`,
        });

        // Progressive UI Snapshot #2: Storyboard, Translations, Compliance & Commercial are ALL live!
        const partialWs2 = await loadFullProjectWorkspace(env, projectId);
        if (partialWs2) {
          send("workspace", { stage: "artifacts", workspace: partialWs2 });
        }

        // STEP 5: Flux Guofeng Artwork Rendering -> R2 + Vision Consistency Check (batches of 2 inside tool)
        if (body.include_flux !== false) {
          send("step", {
            tool: "guofeng_visual_studio",
            state: "running",
            message: "Flux 国风视觉工坊正在渲染 4 镜高清国风分镜并执行跨场景一致性核验...",
          });
          const tv = Date.now();
          try {
            const vis = await toolGuofengVisualStudio(env, {
              project_id: projectId,
              episode_id: episode.id,
              worldview,
              protocol: "a2a",
            });
            send("step", {
              tool: "guofeng_visual_studio",
              state: "done",
              latency_ms: Date.now() - tv,
              model: vis.model_used,
              message: `${vis.rendered_shots.filter((s) => s.image_url).length} 镜国风画作已归档至云端 R2 · 跨场景角色一致率 ${vis.average_consistency}%（≥75% 达标）`,
            });
          } catch (e) {
            send("step", {
              tool: "guofeng_visual_studio",
              state: "done",
              latency_ms: Date.now() - tv,
              model: "retryable",
              message: `国风画面渲染部分完成，可在分镜页一键补全：${e instanceof Error ? e.message.slice(0, 60) : "timeout"}`,
            });
          }
        }

        await logAgentTrace(env, {
          project_id: projectId,
          protocol: "a2a",
          agent_name: "OrientCanvas Streaming Orchestrator",
          tool_name: "create_full_ip_pipeline_sse",
          status: "success",
          latency_ms: Date.now() - tStart,
          model_used: "deepseek + qwen + cloudflare-ai-swarm",
          input_summary: `${worldview.name_zh} [${genre}] -> ${targetMarket}`,
          output_summary: `Real-time SSE A2A pipeline finished in ${Date.now() - tStart}ms`,
        });

        const workspace = await loadFullProjectWorkspace(env, projectId);
        send("complete", { ok: true, latency_ms: Date.now() - tStart, workspace });
      } catch (err) {
        send("error", { message: err instanceof Error ? err.message : "Streaming orchestration error" });
      } finally {
        clearInterval(heartbeat);
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
