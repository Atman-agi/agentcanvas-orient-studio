import { getEnv, sanitizeAndFirewallInput } from "@/lib/ai";
import { listAllWorldviews, toolIpWorldviewManager } from "@/lib/tools";

export async function GET() {
  try {
    const env = getEnv();
    const worldviews = await listAllWorldviews(env);
    return Response.json({ ok: true, count: worldviews.length, worldviews });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load worldviews" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const env = getEnv();
    const body = (await request.json()) as {
      ip_name?: string;
      custom_premise?: string;
      ip_license_type?: "public_domain" | "licensed" | "original";
    };
    const fw = sanitizeAndFirewallInput(`${body.ip_name || ""} ${body.custom_premise || ""}`);
    if (fw.blocked) {
      return Response.json({ ok: false, error: fw.reason }, { status: 400 });
    }
    const res = await toolIpWorldviewManager(env, {
      ip_name: body.ip_name,
      custom_premise: body.custom_premise,
      ip_license_type: body.ip_license_type,
      protocol: "workflow",
    });
    return Response.json({ ok: true, ...res }, { status: 201 });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to synthesize worldview" },
      { status: 500 }
    );
  }
}
