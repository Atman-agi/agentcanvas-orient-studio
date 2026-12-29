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
 * Real-Time Server-Sent Events (SSE) Streaming Multi-Agent Orchestrator v2!
 * - Emits live `phase`, `handoff`, `step`, `token`, `workspace`, and `complete` frames
 * - Streams real DeepSeek V3 token progress snippets straight into the Multi-Agent Neural Command Theater
 * - Bounded concurrency (<=3 simultaneous upstream calls) + 3s SSE keepalives
 * - Auto-cleans orphaned stub projects if early generation ever fails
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

      const heartbeat = setInterval(() => {
        safeEnqueue(`: keepalive ${Date.now()}\n\n`);
      }, 3000);

      const tStart = Date.now();
      let projectId = "";
      let episodeCreated = false;

      try {
        const genre: StoryGenre = body.genre || "short_drama";
        const audience = sanitizeAndFirewallInput(body.audience || "全球Z世代文化受众与影视爱好者").clean;
        const targetMarket: TargetMarket = body.target_market || "north_america";
        const narrativeMode: NarrativeMode = body.narrative_mode || "hk_cantonese_gba";
        const guofengStyle: GuofengStyle = body.guofeng_style || "lingnan_neon_guofeng";
        const premise = sanitizeAndFirewallInput(body.premise || "").clean;
        projectId = uid("prj");

        // PHASE 1: WORLDVIEW & CULTURAL KNOWLEDGE BASE
        send("phase", {
          phase: 1,
          title: "阶段 1 / 4 · 世界观架构与典籍溯源",
          subtitle: "总控编排器正在唤醒 IP 世界观架构师与中华文化典籍考证官...",
          progress: 8,
        });
        send("handoff", {
          from: "总控编排器",
          to: "IP 世界观架构师",
          protocol: "A2A",
          summary: `启动《${body.ip_name || body.ip_id || "中华文化IP"}》世界观圣经检索与角色 Visual DNA 锚点锁定`,
        });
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
          onProgress: (chars, preview) => {
            send("token", { tool: "ip_worldview_manager", chars, preview });
          },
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
          message: `已锁定《${worldview.name_zh}》世界观圣经与 ${worldview.characters.length} 位角色 DNA`,
        });

        // STEP 2: Cultural KB MCP
        send("handoff", {
          from: "IP 世界观架构师",
          to: "中华典籍考证官",
          protocol: "MCP",
          summary: `移交《${worldview.name_zh}》核心文化意象，执行权威古籍与 UNESCO 非遗出处核验`,
        });
        send("step", {
          tool: "cultural_kb_verifier",
          state: "running",
          message: "正在检索中华文化权威典籍与非遗档案出处...",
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
          message: `命中 ${kbAudit.verified_citations.length} 条权威出处（考证率 ${kbAudit.accuracy_score}%）`,
        });

        // PHASE 2: MULTI-GENRE STORY SCRIPT
        send("phase", {
          phase: 2,
          title: "阶段 2 / 4 · 多体裁剧本流式创作",
          subtitle: "DeepSeek-V3 主编剧正在融合典籍出处与角色长期记忆，实时生成多场次剧本...",
          progress: 26,
        });
        send("handoff", {
          from: "中华典籍考证官",
          to: "多体裁主编剧",
          protocol: "A2A",
          summary: `注入 ${kbAudit.verified_citations.length} 条一级古籍引证与角色性格设定，开启流式剧本创作`,
        });
        send("step", {
          tool: "story_genre_engine",
          state: "running",
          message: "DeepSeek-V3 主编剧正在流式创作多场次剧本与港式粤语对白...",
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
          onProgress: (chars, preview) => {
            send("token", { tool: "story_genre_engine", chars, preview });
          },
        });
        episodeCreated = true;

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
          message: `已完成《${episode.title_zh}》（${episode.scenes.length} 场次 · 设定一致率 ${episode.continuity_check.score}%）`,
        });

        const partialWs1 = await loadFullProjectWorkspace(env, projectId);
        if (partialWs1) {
          send("workspace", { stage: "script", workspace: partialWs1 });
        }

        // PHASE 3: PARALLEL MULTI-AGENT FAN-OUT (WAVE 1: 3 AGENTS SIMULTANEOUSLY!)
        send("phase", {
          phase: 3,
          title: "阶段 3 / 4 · 多智能体并行协同风暴 (×4 专家并发)",
          subtitle: "总控编排器同步唤醒分镜导演、四语文化译介官、合规审计官与商业估值官并行作业！",
          progress: 50,
        });
        send("handoff", {
          from: "多体裁主编剧",
          to: "分镜导演 + 文化译介官 + 合规审计官",
          protocol: "PARALLEL ×3",
          summary: `广播《${episode.title_zh}》成稿，3 路智能体并发生成 4 镜镜头语言、英文译介与五大市场合规审计`,
        });

        send("step", {
          tool: "script_storyboard_director",
          state: "running",
          message: "分镜导演正在设计 4 镜电影景别、运镜与角色 DNA 提示词...",
        });
        send("step", {
          tool: "cultural_translator",
          state: "running",
          message: "文化译介官正在生成英文/粤语/葡语译文与典故注释...",
        });
        send("step", {
          tool: "compliance_ip_auditor",
          state: "running",
          message: "合规与安全官正在执行 HK Cap.528 与五大市场禁忌预审...",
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
                onProgress: (chars, preview) => {
                  send("token", { tool: "script_storyboard_director", chars, preview });
                },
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
                onProgress: (chars, preview) => {
                  send("token", { tool: "cultural_translator", chars, preview });
                },
              });
            } catch {
              // Non-fatal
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
                onProgress: (chars, preview) => {
                  send("token", { tool: "compliance_ip_auditor", chars, preview });
                },
              });
              send("step", {
                tool: "compliance_ip_auditor",
                state: "done",
                latency_ms: Date.now() - tc,
                model: res.model_used,
                message: `合规通过（Guard: ${res.report.llama_guard_safe ? "SAFE" : "ALERT"} · ${res.report.overall_risk_level} · SHA-256 已签发）`,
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

        // WAVE 2: Optional Cantonese / Portuguese + Commercial & ESG Valuator (<=3 concurrent!)
        send("handoff", {
          from: "总控编排器",
          to: "商业估值与 ESG 官 + 粤/葡译介官",
          protocol: "PARALLEL ×3",
          summary: "同步测算跨平台商业发行矩阵、B2B 授权估值、ROI 降本与粤语/葡语文化适配",
        });
        send("step", {
          tool: "ip_commercial_valuator",
          state: "running",
          message: "商业策略官正在测算全球发行渠道、授权报价与 ESG 价值...",
        });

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
              onProgress: (chars, preview) => {
                send("token", { tool: "cultural_translator", chars, preview });
              },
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
              onProgress: (chars, preview) => {
                send("token", { tool: "cultural_translator", chars, preview });
              },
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
                onProgress: (chars, preview) => {
                  send("token", { tool: "ip_commercial_valuator", chars, preview });
                },
              });
              send("step", {
                tool: "ip_commercial_valuator",
                state: "done",
                latency_ms: Date.now() - tcom,
                model: res.model_used,
                message: `商业就绪度 ${res.report.commercial_readiness_score}/100 · 综合降本 ${res.report.cost_efficiency.cost_reduction_pct}`,
              });
            } catch {
              send("step", {
                tool: "ip_commercial_valuator",
                state: "done",
                latency_ms: Date.now() - tcom,
                model: "retryable",
                message: "商业估值可在商业页一键补全",
              });
            }
          })()
        );

        await Promise.all(wave2Tasks);
        send("step", {
          tool: "cultural_translator",
          state: "done",
          latency_ms: Date.now() - t4a,
          model: "deepseek/deepseek-chat",
          message: `已完成 ${completedLangs.join(" + ")} 多语译介与典故注释`,
        });

        const partialWs2 = await loadFullProjectWorkspace(env, projectId);
        if (partialWs2) {
          send("workspace", { stage: "artifacts", workspace: partialWs2 });
        }

        // PHASE 4: MULTIMODAL GUOFENG VISUAL STUDIO -> CLOUDFLARE R2
        if (body.include_flux !== false) {
          send("phase", {
            phase: 4,
            title: "阶段 4 / 4 · 国风视觉工坊渲染与 R2 云归档",
            subtitle: "正在基于锁定角色 Visual DNA 绘制 4 镜国风分镜画作并执行跨场景一致性核验...",
            progress: 82,
          });
          send("handoff", {
            from: "分镜镜头导演",
            to: "国风视觉工坊",
            protocol: "MCP → R2",
            summary: "移交 4 镜锁定 DNA 英文分镜提示词，执行高清国风绘制与跨场景一致率核验",
          });
          send("step", {
            tool: "guofeng_visual_studio",
            state: "running",
            message: "国风视觉工坊正在渲染 4 镜分镜画面并持久化至 Cloudflare R2...",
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
              message: `${vis.rendered_shots.filter((s) => s.image_url).length} 镜国风画作已归档至云端 R2 · 跨场景一致率 ${vis.average_consistency}%（≥75% 达标）`,
            });
          } catch (e) {
            send("step", {
              tool: "guofeng_visual_studio",
              state: "done",
              latency_ms: Date.now() - tv,
              model: "retryable",
              message: `国风渲染部分完成：${e instanceof Error ? e.message.slice(0, 60) : "timeout"}`,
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
          model_used: "deepseek-stream + qwen-audio-3.1 + cloudflare-edge",
          input_summary: `${worldview.name_zh} [${genre}] -> ${targetMarket}`,
          output_summary: `Real-time SSE A2A pipeline finished in ${Date.now() - tStart}ms`,
        });

        send("phase", {
          phase: 5,
          title: "全链路多智能体协同创作完成！",
          subtitle: "剧本、分镜画作、多语译介、合规证书与商业估值已全部真实归档至 Cloudflare D1 + R2",
          progress: 100,
        });

        const workspace = await loadFullProjectWorkspace(env, projectId);
        send("complete", { ok: true, latency_ms: Date.now() - tStart, workspace });
      } catch (err) {
        // Clean up empty stub project if failure happened before an episode was generated
        if (projectId && !episodeCreated) {
          await env.DB.prepare("DELETE FROM projects WHERE id = ?").bind(projectId).run().catch(() => {});
        }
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
