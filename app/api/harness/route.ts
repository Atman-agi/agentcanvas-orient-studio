import { getEnv } from "@/lib/ai";
import { KV_KEYS, KV_TTL, kvGetJson, kvJsonResponse, kvSetJson } from "@/lib/cache";
import { getHarnessDashboardSummary } from "@/lib/harness-runtime";

/**
 * Open-Source `@orientcanvas/media-harness` Introspection & Live Runs API (KV Edge Cached)
 */
export async function GET() {
  const t0 = Date.now();
  try {
    const env = getEnv();
    const cacheKey = KV_KEYS.harnessSummary();
    const cached = await kvGetJson<Record<string, unknown>>(env, cacheKey);
    if (cached?.ok) {
      return kvJsonResponse(cached, { hit: true, key: cacheKey, ttlSec: KV_TTL.HARNESS_SUMMARY, latencyMs: Date.now() - t0 });
    }
    const summary = await getHarnessDashboardSummary(env);
    const payload = { ok: true, ...summary };
    await kvSetJson(env, cacheKey, payload, KV_TTL.HARNESS_SUMMARY);
    return kvJsonResponse(payload, { hit: false, key: cacheKey, ttlSec: KV_TTL.HARNESS_SUMMARY, latencyMs: Date.now() - t0 });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load harness telemetry" },
      { status: 500 }
    );
  }
}
