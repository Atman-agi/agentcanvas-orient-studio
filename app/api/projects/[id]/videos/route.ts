import { getEnv, logAgentTrace, runCloudflareAiVideo } from "@/lib/ai";
import { loadFullProjectWorkspace } from "@/lib/tools";

let videoColsEnsured = false;

async function ensureVideoColumns(env: ReturnType<typeof getEnv>) {
  if (videoColsEnsured) return;
  try {
    await env.DB.prepare("ALTER TABLE storyboard_shots ADD COLUMN r2_video_key TEXT").run();
  } catch {
    // Column already exists
  }
  try {
    await env.DB.prepare("ALTER TABLE storyboard_shots ADD COLUMN video_model TEXT").run();
  } catch {
    // Column already exists
  }
  videoColsEnsured = true;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Real AI Image-to-Video Generation Endpoint (Cheapest-First Cloudflare Video Cascade):
 *   1. pruna/p-video    ($0.005/s 720p Draft -> ~$0.025 per 5s real AI video!)
 *   2. minimax/h3-lite  ($0.0125/s 480P      -> ~$0.062 per 5s real AI video!)
 *   3. pixverse/v6      ($0.035/s 540p I2V   -> ~$0.175 per 5s real AI video!)
 *   4. alibaba/wan-3.0  ($0.05/s 480P)
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const t0 = Date.now();
  try {
    const env = getEnv();
    await ensureVideoColumns(env);
    const { id } = await context.params;
    const ws = await loadFullProjectWorkspace(env, id);
    if (!ws || ws.episodes.length === 0) {
      return Response.json({ ok: false, error: "Project not found" }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      episode_id?: string;
      shot_ids?: string[];
      duration?: number;
      model_preference?: string;
    };

    const ep = body.episode_id
      ? ws.episodes.find((e) => e.id === body.episode_id) || ws.episodes[ws.episodes.length - 1]
      : [...ws.episodes].reverse().find((e) => ws.shots.some((s) => s.episode_id === e.id && s.image_url)) ||
        ws.episodes[ws.episodes.length - 1];

    let targetShots = ws.shots.filter((s) => s.episode_id === ep.id);
    if (body.shot_ids && body.shot_ids.length > 0) {
      targetShots = targetShots.filter((s) => body.shot_ids!.includes(s.id));
    }
    if (!targetShots.length) {
      return Response.json({ ok: false, error: "No storyboard shots found to animate" }, { status: 400 });
    }

    const origin = new URL(request.url).origin;
    const duration = Math.max(4, Math.min(8, Number(body.duration) || 5));
    const results: Array<{
      shot_id: string;
      shot_number: number;
      ok: boolean;
      video_url?: string;
      model?: string;
      estimated_cost_usd?: number;
      error?: string;
    }> = [];

    // Process shots sequentially or max-2 parallel to stay safe on memory & subrequests
    for (const shot of targetShots) {
      try {
        const publicImgUrl = shot.image_url ? `${origin}${shot.image_url}` : undefined;
        let dataUri: string | undefined;
        if (shot.r2_image_key) {
          const r2Obj = await env.R2.get(shot.r2_image_key).catch(() => null);
          if (r2Obj) {
            const ab = await r2Obj.arrayBuffer();
            if (ab.byteLength > 500 && ab.byteLength < 5_000_000) {
              dataUri = `data:${r2Obj.httpMetadata?.contentType || "image/jpeg"};base64,${uint8ToBase64(new Uint8Array(ab))}`;
            }
          }
        }

        const vid = await runCloudflareAiVideo(env, {
          prompt: `${shot.scene_heading}. ${shot.camera_movement} camera motion. ${shot.visual_prompt_en}. ${shot.lighting_mood}`,
          imageUrl: publicImgUrl,
          imageDataUri: dataUri,
          duration,
          preferModel: body.model_preference || "auto_cheapest",
        });

        const r2Key = `videos/${id}/${shot.id}.mp4`;
        await env.R2.put(r2Key, vid.bytes, {
          httpMetadata: {
            contentType: vid.contentType || "video/mp4",
            cacheControl: "public, max-age=31536000",
          },
          customMetadata: {
            projectId: id,
            episodeId: ep.id,
            shotId: shot.id,
            model: vid.model,
            duration: String(duration),
          },
        });

        await env.DB.prepare(
          "UPDATE storyboard_shots SET r2_video_key = ?, video_model = ? WHERE id = ?"
        )
          .bind(r2Key, vid.model, shot.id)
          .run();

        results.push({
          shot_id: shot.id,
          shot_number: shot.shot_number,
          ok: true,
          video_url: `/api/assets/${r2Key}`,
          model: vid.model,
          estimated_cost_usd: vid.estimatedCostUsd,
        });
      } catch (err) {
        results.push({
          shot_id: shot.id,
          shot_number: shot.shot_number,
          ok: false,
          error: err instanceof Error ? err.message : "AI video generation failed",
        });
      }
    }

    const succeeded = results.filter((r) => r.ok);
    await logAgentTrace(env, {
      project_id: id,
      protocol: "a2a",
      agent_name: "AI Video Motion Director",
      tool_name: "ai_video_motion_director",
      status: succeeded.length > 0 ? "success" : "warning",
      latency_ms: Date.now() - t0,
      model_used: succeeded[0]?.model || "pruna/p-video",
      input_summary: `Image-to-Video ${targetShots.length} shots (${duration}s, cheapest-first)`,
      output_summary:
        succeeded.length > 0
          ? `Rendered ${succeeded.length}/${targetShots.length} real MP4 videos -> R2 (${succeeded[0].model})`
          : `Video generation failed: ${results[0]?.error?.slice(0, 140)}`,
    });

    const updatedWs = await loadFullProjectWorkspace(env, id);
    return Response.json({
      ok: succeeded.length > 0,
      rendered_count: succeeded.length,
      total_requested: targetShots.length,
      results,
      error: succeeded.length === 0 ? results[0]?.error : undefined,
      workspace: updatedWs,
    });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Video route error" },
      { status: 500 }
    );
  }
}
