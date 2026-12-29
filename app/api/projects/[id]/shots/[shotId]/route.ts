import { getEnv, sanitizeAndFirewallInput } from "@/lib/ai";
import { invalidateProjectEdgeCaches } from "@/lib/cache";
import { loadFullProjectWorkspace, toolGuofengVisualStudio } from "@/lib/tools";

/**
 * Human-in-the-Loop Film Director Shot Editor:
 * Allows editing camera movement, shot size, lighting, action, dialogue, or visual prompt in D1
 * and optionally re-rendering that exact shot with Flux -> R2 immediately.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; shotId: string }> }
) {
  try {
    const env = getEnv();
    const { id, shotId } = await context.params;
    const ws = await loadFullProjectWorkspace(env, id);
    if (!ws) {
      return Response.json({ ok: false, error: "Project not found" }, { status: 404 });
    }
    const existing = ws.shots.find((s) => s.id === shotId);
    if (!existing) {
      return Response.json({ ok: false, error: "Shot not found" }, { status: 404 });
    }

    const body = (await request.json()) as {
      shot_size?: string;
      camera_angle?: string;
      camera_movement?: string;
      lighting_mood?: string;
      action_zh?: string;
      dialogue_zh?: string;
      visual_prompt_en?: string;
      rerender?: boolean;
    };

    const fw = sanitizeAndFirewallInput(
      `${body.action_zh || ""} ${body.dialogue_zh || ""} ${body.visual_prompt_en || ""}`
    );
    if (fw.blocked) {
      return Response.json({ ok: false, error: fw.reason }, { status: 400 });
    }

    await env.DB.prepare(
      `UPDATE storyboard_shots
       SET shot_size = ?, camera_angle = ?, camera_movement = ?, lighting_mood = ?, action_zh = ?, dialogue_zh = ?, visual_prompt_en = ?
       WHERE id = ? AND project_id = ?`
    )
      .bind(
        body.shot_size?.trim() || existing.shot_size,
        body.camera_angle?.trim() || existing.camera_angle,
        body.camera_movement?.trim() || existing.camera_movement,
        body.lighting_mood?.trim() || existing.lighting_mood,
        body.action_zh?.trim() || existing.action_zh,
        body.dialogue_zh !== undefined ? body.dialogue_zh.trim() : existing.dialogue_zh,
        body.visual_prompt_en?.trim() || existing.visual_prompt_en,
        shotId,
        id
      )
      .run();

    if (body.rerender) {
      await toolGuofengVisualStudio(env, {
        project_id: id,
        episode_id: existing.episode_id,
        shot_ids: [shotId],
        worldview: ws.project.worldview_snapshot,
        protocol: "a2a",
      });
    }

    await invalidateProjectEdgeCaches(env, id, existing.episode_id);
    const updated = await loadFullProjectWorkspace(env, id);
    return Response.json({ ok: true, shot_id: shotId, workspace: updated });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to update shot" },
      { status: 500 }
    );
  }
}
