import { getEnv } from "@/lib/ai";
import { buildProjectTimelineIR } from "@/lib/harness-runtime";

/**
 * Compiles and serves canonical Open-Source `MediaTimelineIR` v1.0 JSON for any project.
 * Pass `?download=1` to export as a portable `.ir.json` file!
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const env = getEnv();
    const { id } = await context.params;
    const url = new URL(request.url);
    const episodeId = url.searchParams.get("episode_id") || undefined;
    const download = url.searchParams.get("download") === "1";

    const timeline = await buildProjectTimelineIR(env, id, episodeId);
    if (!timeline) {
      return Response.json({ ok: false, error: "Project or episode not found" }, { status: 404 });
    }

    if (download) {
      return new Response(JSON.stringify(timeline, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="OrientHarness_${id}_TimelineIR_v1.json"`,
        },
      });
    }
    return Response.json({ ok: true, timeline });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Timeline IR compilation failed" },
      { status: 500 }
    );
  }
}
