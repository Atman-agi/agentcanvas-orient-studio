import { getEnv, sanitizeAndFirewallInput } from "@/lib/ai";
import { listAllCulturalKB, toolCulturalKbVerifier } from "@/lib/tools";

export async function GET() {
  try {
    const env = getEnv();
    const entries = await listAllCulturalKB(env);
    return Response.json({ ok: true, count: entries.length, entries });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load cultural KB" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const env = getEnv();
    const body = (await request.json()) as {
      query?: string;
      ip_name?: string;
      story_excerpt?: string;
      project_id?: string;
    };
    const fw = sanitizeAndFirewallInput(`${body.query || ""} ${body.story_excerpt || ""}`);
    if (fw.blocked) {
      return Response.json({ ok: false, error: fw.reason }, { status: 400 });
    }
    const audit = await toolCulturalKbVerifier(env, {
      query: body.query || body.ip_name || "",
      ip_name: body.ip_name,
      story_excerpt: body.story_excerpt,
      project_id: body.project_id,
      protocol: "mcp",
    });
    return Response.json({ ok: true, ...audit });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Verification failed" },
      { status: 500 }
    );
  }
}
