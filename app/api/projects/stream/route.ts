import { getEnv, sanitizeAndFirewallInput } from "@/lib/ai";
import { runOrientHarnessPipeline } from "@/lib/harness-runtime";
import { loadFullProjectWorkspace } from "@/lib/tools";
import type { GuofengStyle, NarrativeMode, StoryGenre, TargetMarket } from "@/lib/types";

/**
 * Real-Time Server-Sent Events (SSE) Stream powered by `@orientcanvas/media-harness` v1.0!
 * Executes the open-source Declarative Wave DAG Kernel with:
 * - Topological Wave Scheduling & Bounded Edge Concurrency
 * - Closed-Loop Multimodal Critic-Gate-Repair (Continuity >= 85%, Visual Identity >= 78%)
 * - Durable Wave Checkpoints persisted in Cloudflare D1 (`harness_runs`, `harness_checkpoints`)
 * - Canonical `MediaTimelineIR` v1.0 compilation for the 2.5D Animated Cinema Engine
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
      let activeProjectId = "";

      try {
        const result = await runOrientHarnessPipeline(
          env,
          {
            ...body,
            audience: sanitizeAndFirewallInput(body.audience || "全球Z世代文化受众与影视爱好者").clean,
            premise: sanitizeAndFirewallInput(body.premise || "").clean,
          },
          (ev, state) => {
            activeProjectId = state.projectId;
            switch (ev.type) {
              case "run:start":
                send("phase", {
                  phase: 1,
                  title: `OrientHarness v1.0 · 启动 ${ev.totalWaves} 波次声明式多模态 DAG`,
                  subtitle: `Run ${ev.runId} · 共 ${ev.totalNodes} 个节点，启用闭环 Critic 自愈与持久化检查点`,
                  progress: 6,
                });
                break;

              case "wave:start": {
                const pct = Math.min(92, Math.round((ev.waveIndex / Math.max(1, ev.totalWaves)) * 86));
                send("phase", {
                  phase: ev.waveIndex,
                  title: `波次 ${ev.waveIndex} / ${ev.totalWaves} · ${ev.parallelCount > 1 ? `并行并发 ×${ev.parallelCount}` : "核心拓扑调度"}`,
                  subtitle: `执行节点：${ev.nodeIds.join(" + ")}`,
                  progress: pct,
                });
                send("handoff", {
                  from: "OrientHarness Kernel",
                  to: ev.nodeIds.join(" + "),
                  protocol: ev.parallelCount > 1 ? `WAVE ×${ev.parallelCount}` : "HARNESS DAG",
                  summary: `拓扑波次 ${ev.waveIndex} 调度：唤醒 ${ev.nodeIds.length} 个专家节点并启用质检门`,
                });
                break;
              }

              case "node:start":
                send("step", {
                  tool: ev.nodeId,
                  state: "running",
                  message:
                    ev.attempt > 1
                      ? `🔧 Critic 闭环自愈第 ${ev.attempt} 次重跑中（${ev.agentRole}）...`
                      : `${ev.agentRole} 正在执行...`,
                });
                break;

              case "node:token":
                send("token", { tool: ev.nodeId, chars: ev.chars, preview: ev.preview });
                break;

              case "node:eval":
                send("handoff", {
                  from: ev.verdict.criticModel,
                  to: ev.nodeId,
                  protocol: ev.verdict.passed ? "CRITIC PASS" : "CRITIC FAIL",
                  summary: `质检评分 ${ev.verdict.score}%（阈值 ${ev.verdict.threshold}%）· ${ev.verdict.rationale}`,
                });
                break;

              case "node:repair":
                send("handoff", {
                  from: "Critic-Repair Loop",
                  to: ev.nodeId,
                  protocol: "AUTO-REPAIR",
                  summary: `触发第 ${ev.attempt} 次闭环自愈：${ev.reason}`,
                });
                break;

              case "node:complete":
                send("step", {
                  tool: ev.nodeId,
                  state: "done",
                  latency_ms: ev.latencyMs,
                  model: ev.modelUsed,
                  message: ev.summary,
                });
                break;

              case "checkpoint:saved":
                send("handoff", {
                  from: "D1 Checkpointer",
                  to: `Checkpoint W${ev.waveIndex}`,
                  protocol: "CHECKPOINT",
                  summary: `已持久化波次 ${ev.waveIndex} 不可变快照（${ev.checkpointId} · 完成 ${ev.completedCount} 节点）`,
                });
                if (ev.waveIndex === 3 && activeProjectId) {
                  void loadFullProjectWorkspace(env, activeProjectId).then((ws) => {
                    if (ws) send("workspace", { stage: "script", workspace: ws });
                  });
                }
                break;

              case "timeline:compiled":
                send("handoff", {
                  from: "TimelineIR Compiler",
                  to: "2.5D Cinema Engine",
                  protocol: "TIMELINE IR",
                  summary: `已编译 MediaTimelineIR v1.0（${ev.shotCount} 镜 16:9 · ${ev.fxCount} 组物理特效 · ${ev.hotspotsCount} 个互动典籍热点）`,
                });
                break;

              case "run:complete":
                send("phase", {
                  phase: 5,
                  title: "OrientHarness 全链路多模态创作与 Timeline IR 编译完成！",
                  subtitle: `完成 ${ev.metrics.completedNodes}/${ev.metrics.totalNodes} 节点 · 质检 ${ev.metrics.criticEvaluations} 次 · 自愈 ${ev.metrics.autoRepairsTriggered} 次 · 综合评分 ${ev.metrics.avgQualityScore}%`,
                  progress: 100,
                });
                break;
            }
          }
        );

        const workspace = await loadFullProjectWorkspace(env, result.projectId);
        send("complete", {
          ok: true,
          latency_ms: Date.now() - tStart,
          harness_run: result.runRecord,
          timeline_ir: result.timelineIr,
          workspace,
        });
      } catch (err) {
        if (activeProjectId) {
          const checkEp = await env.DB.prepare("SELECT COUNT(*) as c FROM episodes WHERE project_id = ?")
            .bind(activeProjectId)
            .first<{ c: number }>()
            .catch(() => ({ c: 1 }));
          if (!checkEp || checkEp.c === 0) {
            await env.DB.prepare("DELETE FROM projects WHERE id = ?").bind(activeProjectId).run().catch(() => {});
          }
        }
        send("error", { message: err instanceof Error ? err.message : "OrientHarness execution error" });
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
