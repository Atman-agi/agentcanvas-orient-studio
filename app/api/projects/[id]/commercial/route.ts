import { getEnv } from "@/lib/ai";
import { loadFullProjectWorkspace, toolIpCommercialValuator } from "@/lib/tools";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const env = getEnv();
    const { id } = await context.params;
    const ws = await loadFullProjectWorkspace(env, id);
    if (!ws || ws.episodes.length === 0) {
      return Response.json({ ok: false, error: "Project not found" }, { status: 404 });
    }
    const body = (await request.json().catch(() => ({}))) as { episode_id?: string };
    const ep = body.episode_id
      ? ws.episodes.find((e) => e.id === body.episode_id) || ws.episodes[ws.episodes.length - 1]
      : ws.episodes[ws.episodes.length - 1];

    const res = await toolIpCommercialValuator(env, {
      project_id: id,
      episode: ep,
      worldview: ws.project.worldview_snapshot,
      target_market: ws.project.target_market,
      genre: ws.project.genre,
      protocol: "a2a",
    });

    const updated = await loadFullProjectWorkspace(env, id);
    return Response.json({ ok: true, ...res, workspace: updated });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Commercial valuation failed" },
      { status: 500 }
    );
  }
}
