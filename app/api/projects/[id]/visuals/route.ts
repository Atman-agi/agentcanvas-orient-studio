import { getEnv } from "@/lib/ai";
import { loadFullProjectWorkspace, toolGuofengVisualStudio } from "@/lib/tools";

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

    const body = (await request.json().catch(() => ({}))) as {
      episode_id?: string;
      shot_ids?: string[];
    };
    const episode = body.episode_id
      ? ws.episodes.find((e) => e.id === body.episode_id) || ws.episodes[ws.episodes.length - 1]
      : ws.episodes[ws.episodes.length - 1];

    const res = await toolGuofengVisualStudio(env, {
      project_id: id,
      episode_id: episode.id,
      shot_ids: body.shot_ids,
      worldview: ws.project.worldview_snapshot,
      protocol: "a2a",
    });

    const updated = await loadFullProjectWorkspace(env, id);
    return Response.json({ ok: true, ...res, workspace: updated });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Guofeng visual generation failed" },
      { status: 500 }
    );
  }
}
