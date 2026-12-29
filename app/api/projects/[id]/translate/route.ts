import { getEnv } from "@/lib/ai";
import { loadFullProjectWorkspace, toolCulturalTranslator } from "@/lib/tools";
import type { TargetMarket } from "@/lib/types";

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
      target_lang?: "en" | "pt" | "yue_hk";
      target_market?: TargetMarket;
    };
    const episode = body.episode_id
      ? ws.episodes.find((e) => e.id === body.episode_id) || ws.episodes[ws.episodes.length - 1]
      : ws.episodes[ws.episodes.length - 1];

    const targetLang = body.target_lang || "en";
    const targetMarket =
      body.target_market ||
      (targetLang === "pt" ? "lusophone" : targetLang === "yue_hk" ? "hk_gba" : ws.project.target_market);

    const res = await toolCulturalTranslator(env, {
      project_id: id,
      episode,
      worldview: ws.project.worldview_snapshot,
      target_lang: targetLang,
      target_market: targetMarket,
      protocol: "a2a",
    });

    const updated = await loadFullProjectWorkspace(env, id);
    return Response.json({ ok: true, ...res, workspace: updated });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Translation failed" },
      { status: 500 }
    );
  }
}
