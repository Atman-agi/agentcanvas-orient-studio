import { getEnv } from "@/lib/ai";
import { loadFullProjectWorkspace } from "@/lib/tools";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const env = getEnv();
    const { id } = await context.params;
    const workspace = await loadFullProjectWorkspace(env, id);
    if (!workspace) {
      return Response.json({ ok: false, error: "Project not found" }, { status: 404 });
    }
    return Response.json({ ok: true, workspace });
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
    return Response.json({ ok: true, deleted: id });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to delete project" },
      { status: 500 }
    );
  }
}
