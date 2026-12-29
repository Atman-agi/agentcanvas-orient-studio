import { getEnv } from "@/lib/ai";
import { getHarnessDashboardSummary } from "@/lib/harness-runtime";

/**
 * Open-Source `@orientcanvas/media-harness` Introspection & Live Runs API
 */
export async function GET() {
  try {
    const env = getEnv();
    const summary = await getHarnessDashboardSummary(env);
    return Response.json({ ok: true, ...summary });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load harness telemetry" },
      { status: 500 }
    );
  }
}
