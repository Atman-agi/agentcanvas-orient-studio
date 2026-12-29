import { getEnv, sanitizeAndFirewallInput } from "@/lib/ai";
import { synthesizeQwenAudioToR2, type AudioLang } from "@/lib/audio";
import { loadFullProjectWorkspace } from "@/lib/tools";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const env = getEnv();
    const { id } = await context.params;
    const ws = await loadFullProjectWorkspace(env, id);
    if (!ws || ws.episodes.length === 0) {
      return Response.json({ ok: false, error: "Project or episode not found" }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      episode_id?: string;
      lang?: AudioLang;
      voice?: string;
      text?: string;
      character_name?: string;
      character_index?: number;
    };

    const lang: AudioLang = body.lang || "yue_hk";
    const ep = body.episode_id
      ? ws.episodes.find((e) => e.id === body.episode_id) || ws.episodes[ws.episodes.length - 1]
      : ws.episodes[ws.episodes.length - 1];

    let text = body.text ? sanitizeAndFirewallInput(body.text).clean : "";
    if (!text) {
      if (lang === "en" || lang === "pt") {
        const trans =
          ws.translations.find((t) => t.episode_id === ep.id && t.target_lang === lang) ||
          ws.translations.find((t) => t.target_lang === lang);
        text = trans?.translated_script || ep.logline || ep.title_en;
      } else if (lang === "yue_hk") {
        const yueLines = (ep.scenes || [])
          .flatMap((s) => (s.dialogues || []).map((d) => d.cantonese_alt || d.line))
          .filter(Boolean);
        const yueTrans = ws.translations.find((t) => t.episode_id === ep.id && t.target_lang === "yue_hk");
        text = yueLines.length > 0 ? yueLines.join(" ") : yueTrans?.translated_script || ep.logline;
      } else {
        const lines = (ep.scenes || [])
          .flatMap((s) => (s.dialogues || []).map((d) => d.line))
          .filter(Boolean);
        text = lines.length > 0 ? lines.join(" ") : ep.logline;
      }
    }

    const audioRes = await synthesizeQwenAudioToR2(env, {
      project_id: id,
      episode_id: ep.id,
      text,
      lang,
      voice: body.voice,
      character_name: body.character_name,
      character_index: body.character_index,
      protocol: "a2a",
    });

    return Response.json({ ok: true, ...audioRes });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Audio synthesis failed" },
      { status: 500 }
    );
  }
}
