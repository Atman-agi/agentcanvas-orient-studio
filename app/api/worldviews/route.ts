import { getEnv, sanitizeAndFirewallInput } from "@/lib/ai";
import { invalidateWorldviewsEdgeCache, KV_KEYS, KV_TTL, kvGetJson, kvJsonResponse, kvSetJson } from "@/lib/cache";
import { listAllWorldviews, toolIpWorldviewManager } from "@/lib/tools";

export async function GET() {
  const t0 = Date.now();
  try {
    const env = getEnv();
    const cacheKey = KV_KEYS.worldviewsList();
    const cached = await kvGetJson<{ ok: boolean; count: number; worldviews: unknown[] }>(env, cacheKey);
    if (cached && Array.isArray(cached.worldviews)) {
      return kvJsonResponse(cached, { hit: true, key: cacheKey, ttlSec: KV_TTL.WORLDVIEWS_LIST, latencyMs: Date.now() - t0 });
    }
    const worldviews = await listAllWorldviews(env);
    const payload = { ok: true, count: worldviews.length, worldviews };
    await kvSetJson(env, cacheKey, payload, KV_TTL.WORLDVIEWS_LIST);
    return kvJsonResponse(payload, { hit: false, key: cacheKey, ttlSec: KV_TTL.WORLDVIEWS_LIST, latencyMs: Date.now() - t0 });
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
    await invalidateWorldviewsEdgeCache(env);
    return Response.json({ ok: true, ...res }, { status: 201 });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to synthesize worldview" },
      { status: 500 }
    );
  }
}
