import { getEnv, sanitizeAndFirewallInput } from "@/lib/ai";
import {
  loadFullProjectWorkspace,
  toolCulturalKbVerifier,
  toolScriptStoryboardDirector,
  toolStoryGenreEngine,
} from "@/lib/tools";
import type { StoryGenre } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const env = getEnv();
    const { id } = await context.params;
    const ws = await loadFullProjectWorkspace(env, id);
    if (!ws) {
      return Response.json({ ok: false, error: "Project not found" }, { status: 404 });
    }

    const body = (await request.json()) as {
      mode?: "revise" | "next_episode" | "cross_genre";
      instruction?: string;
      target_genre?: StoryGenre;
      regenerate_storyboard?: boolean;
    };

    const fw = sanitizeAndFirewallInput(body.instruction || "");
    if (fw.blocked) {
      return Response.json({ ok: false, error: fw.reason }, { status: 400 });
    }

    const mode = body.mode || "revise";
    const latestEp = ws.episodes[ws.episodes.length - 1];
    const maxEpNum = ws.episodes.reduce((m, e) => Math.max(m, e.episode_num), 1);

    const episodeNum = mode === "next_episode" ? maxEpNum + 1 : latestEp?.episode_num || 1;
    const genre: StoryGenre =
      mode === "cross_genre" && body.target_genre ? body.target_genre : ws.project.genre;

    const prevSummary = ws.episodes
      .map((e) => `EP${e.episode_num} v${e.version} (${e.genre}) "${e.title_zh}": ${e.logline}`)
      .join(" | ");

    const kb = await toolCulturalKbVerifier(env, {
      query: `${ws.project.ip_name} ${fw.clean}`,
      ip_name: ws.project.ip_name,
      project_id: id,
      protocol: "a2a",
    });

    const { episode } = await toolStoryGenreEngine(env, {
      project_id: id,
      worldview: ws.project.worldview_snapshot,
      genre,
      audience: ws.project.audience,
      target_market: ws.project.target_market,
      narrative_mode: ws.project.narrative_mode,
      episode_num: episodeNum,
      previous_summary: prevSummary,
      co_creation_instruction:
        fw.clean ||
        (mode === "next_episode"
          ? `延續第${maxEpNum}集結尾懸念，推進角色成長弧光與香港/國際文化交流主線`
          : `將本故事精準改編為 ${genre} 體裁，保持角色性格與世界觀100%一致`),
      kb_context: kb.matched_entries,
      protocol: "a2a",
    });

    if (body.regenerate_storyboard !== false) {
      await toolScriptStoryboardDirector(env, {
        project_id: id,
        episode,
        worldview: ws.project.worldview_snapshot,
        guofeng_style: ws.project.guofeng_style,
        shot_count: 4,
        protocol: "a2a",
      });
    }

    const updated = await loadFullProjectWorkspace(env, id);
    return Response.json({ ok: true, episode, workspace: updated });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Co-creation failed" },
      { status: 500 }
    );
  }
}
