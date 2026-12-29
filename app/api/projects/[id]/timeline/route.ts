import { getEnv } from "@/lib/ai";
import { KV_KEYS, KV_TTL, kvGetJson, kvJsonResponse, kvSetJson } from "@/lib/cache";
import { buildProjectTimelineIR } from "@/lib/harness-runtime";

/**
 * Compiles and serves canonical Open-Source `MediaTimelineIR` v1.0 JSON for any project (Edge KV Cached).
 * Pass `?download=1` to export as a portable `.ir.json` file!
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const t0 = Date.now();
  try {
    const env = getEnv();
    const { id } = await context.params;
    const url = new URL(request.url);
    const episodeId = url.searchParams.get("episode_id") || undefined;
    const download = url.searchParams.get("download") === "1";

    const cacheKey = KV_KEYS.timeline(id, episodeId);
    let timeline = await kvGetJson<Awaited<ReturnType<typeof buildProjectTimelineIR>>>(env, cacheKey);
    const hit = Boolean(timeline);
    if (!timeline) {
      timeline = await buildProjectTimelineIR(env, id, episodeId);
      if (!timeline) {
        return Response.json({ ok: false, error: "Project or episode not found" }, { status: 404 });
      }
      await kvSetJson(env, cacheKey, timeline, KV_TTL.TIMELINE);
    }

    if (download) {
      return new Response(JSON.stringify(timeline, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="OrientHarness_${id}_TimelineIR_v1.json"`,
          "X-Edge-Cache": hit ? "HIT" : "MISS",
        },
      });
    }
    return kvJsonResponse(
      { ok: true, timeline },
      { hit, key: cacheKey, ttlSec: KV_TTL.TIMELINE, latencyMs: Date.now() - t0 }
    );
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Timeline IR compilation failed" },
      { status: 500 }
    );
  }
}
