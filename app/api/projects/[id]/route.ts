import { getEnv } from "@/lib/ai";
import { invalidateProjectEdgeCaches, KV_KEYS, KV_TTL, kvGetJson, kvJsonResponse, kvSetJson } from "@/lib/cache";
import { loadFullProjectWorkspace } from "@/lib/tools";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const t0 = Date.now();
  try {
    const env = getEnv();
    const { id } = await context.params;
    const cacheKey = KV_KEYS.workspace(id);
    const cached = await kvGetJson<{ ok: boolean; workspace: unknown }>(env, cacheKey);
    if (cached?.workspace) {
      return kvJsonResponse(cached, { hit: true, key: cacheKey, ttlSec: KV_TTL.WORKSPACE, latencyMs: Date.now() - t0 });
    }
    const workspace = await loadFullProjectWorkspace(env, id);
    if (!workspace) {
      return Response.json({ ok: false, error: "Project not found" }, { status: 404 });
    }
    const payload = { ok: true, workspace };
    await kvSetJson(env, cacheKey, payload, KV_TTL.WORKSPACE);
    return kvJsonResponse(payload, { hit: false, key: cacheKey, ttlSec: KV_TTL.WORKSPACE, latencyMs: Date.now() - t0 });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load project" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const env = getEnv();
    const { id } = await context.params;
    await Promise.all([
      env.DB.prepare("DELETE FROM projects WHERE id = ?").bind(id).run(),
      env.DB.prepare("DELETE FROM episodes WHERE project_id = ?").bind(id).run(),
      env.DB.prepare("DELETE FROM storyboard_shots WHERE project_id = ?").bind(id).run(),
      env.DB.prepare("DELETE FROM translations WHERE project_id = ?").bind(id).run(),
      env.DB.prepare("DELETE FROM compliance_reports WHERE project_id = ?").bind(id).run(),
      env.DB.prepare("DELETE FROM character_memory WHERE project_id = ?").bind(id).run(),
      env.DB.prepare("DELETE FROM agent_traces WHERE project_id = ?").bind(id).run(),
    ]);
    await invalidateProjectEdgeCaches(env, id);
    return Response.json({ ok: true, deleted: id });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to delete project" },
      { status: 500 }
    );
  }
}
