import { getEnv, logAgentTrace, runFluxGuofengImage, sha256Hex } from "@/lib/ai";
import { GUOFENG_STYLE_PROMPTS, loadFullProjectWorkspace } from "@/lib/tools";

/**
 * Generates a dedicated Guofeng Character Reference Portrait (角色定妆照) locked to visual_dna,
 * saves it permanently to Cloudflare R2, and updates character_memory in D1.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const t0 = Date.now();
  try {
    const env = getEnv();
    const { id } = await context.params;
    const ws = await loadFullProjectWorkspace(env, id);
    if (!ws) {
      return Response.json({ ok: false, error: "Project not found" }, { status: 404 });
    }

    const body = (await request.json()) as { character_index?: number };
    const idx = Math.max(0, Number(body.character_index) || 0);
    const char = ws.project.worldview_snapshot.characters?.[idx];
    if (!char) {
      return Response.json({ ok: false, error: "Character not found in worldview" }, { status: 404 });
    }

    const stylePreset =
      GUOFENG_STYLE_PROMPTS[ws.project.guofeng_style] || GUOFENG_STYLE_PROMPTS.lingnan_neon_guofeng;
    const prompt = `Masterpiece Chinese Guofeng character concept art portrait (3/4 studio turnaround view) for ${char.name} (${char.role}), crisp facial features, detailed traditional attire: ${char.visual_dna}. Style: ${stylePreset.prompt}. Clean atmospheric museum lighting, centered hero portrait, no text, no watermark.`;

    const img = await runFluxGuofengImage(env, prompt, 4, { premium: true, portrait: true });
    const ext = img.contentType.includes("svg") ? "svg" : img.contentType === "image/png" ? "png" : "jpg";
    const hash = (await sha256Hex(`${id}|${char.name}|${ws.project.guofeng_style}|v3`)).slice(0, 10);
    const r2Key = `characters/${id}/char-${idx}-${hash}.${ext}`;

    await env.R2.put(r2Key, img.bytes, {
      httpMetadata: { contentType: img.contentType, cacheControl: "public, max-age=31536000" },
      customMetadata: { projectId: id, characterName: char.name },
    });

    // Save portrait_url right inside project worldview_snapshot so it persists seamlessly in D1!
    const updatedWv = structuredClone(ws.project.worldview_snapshot);
    (updatedWv.characters[idx] as unknown as Record<string, unknown>).portrait_url = `/api/assets/${r2Key}`;
    await env.DB.prepare(
      "UPDATE projects SET worldview_snapshot_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    )
      .bind(JSON.stringify(updatedWv), id)
      .run();

    await logAgentTrace(env, {
      project_id: id,
      protocol: "a2a",
      agent_name: "Character Concept Artist",
      tool_name: "guofeng_visual_studio",
      status: "success",
      latency_ms: Date.now() - t0,
      model_used: img.model,
      input_summary: `Character Reference Sheet for ${char.name}`,
      output_summary: `Saved portrait ${r2Key} (${Math.round(img.bytes.byteLength / 1024)}KB) in R2`,
    });

    const refreshed = await loadFullProjectWorkspace(env, id);
    return Response.json({
      ok: true,
      portrait_url: `/api/assets/${r2Key}`,
      character_name: char.name,
      workspace: refreshed,
    });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Portrait generation failed" },
      { status: 500 }
    );
  }
}
