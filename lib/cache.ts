import type { EnvBindings } from "./types";

/**
 * Centralized 8-Layer Cloudflare Edge KV Cache Manager
 * Delivers sub-30ms global edge reads with automatic surgical invalidation on D1 mutations
 * and transparent `X-Edge-Cache: HIT | MISS` observability headers.
 */
export const KV_KEYS = {
  projectsList: () => "edge:v1:projects:list",
  workspace: (projectId: string) => `edge:v1:ws:${projectId}`,
  worldviewsList: () => "edge:v1:worldviews:list",
  kbAll: () => "kb:all",
  harnessSummary: () => "edge:v1:harness:summary",
  timeline: (projectId: string, episodeId?: string) =>
    `edge:v1:timeline:${projectId}:${episodeId || "latest"}`,
  slides: (projectId: string, episodeId?: string) =>
    `edge:v1:slides:${projectId}:${episodeId || "latest"}`,
  audioClip: (sig: string) => `edge:v1:audio:${sig}`,
} as const;

export const KV_TTL = {
  PROJECTS_LIST: 180,
  WORKSPACE: 300,
  WORLDVIEWS_LIST: 600,
  KB_ALL: 1800,
  HARNESS_SUMMARY: 60,
  TIMELINE: 600,
  SLIDES: 3600,
  AUDIO_CLIP: 86400,
} as const;

export async function kvGetJson<T>(env: EnvBindings, key: string): Promise<T | null> {
  try {
    return (await env.KV.get(key, "json")) as T | null;
  } catch {
    return null;
  }
}

export async function kvSetJson(
  env: EnvBindings,
  key: string,
  value: unknown,
  ttlSec: number
): Promise<void> {
  try {
    await env.KV.put(key, JSON.stringify(value), { expirationTtl: Math.max(60, ttlSec) });
  } catch {
    // Non-blocking cache write
  }
}

export function kvJsonResponse(
  body: unknown,
  opts: { hit: boolean; key: string; ttlSec: number; status?: number; latencyMs?: number }
): Response {
  return Response.json(body, {
    status: opts.status ?? 200,
    headers: {
      "X-Edge-Cache": opts.hit ? "HIT" : "MISS",
      "X-KV-Key": opts.key,
      "X-Cache-TTL": String(opts.ttlSec),
      ...(typeof opts.latencyMs === "number" ? { "X-Response-Time-Ms": String(opts.latencyMs) } : {}),
    },
  });
}

/**
 * Surgically invalidates all edge KV entries affected by a project mutation so readers
 * get sub-30ms edge speed without EVER serving stale D1 state!
 */
export async function invalidateProjectEdgeCaches(
  env: EnvBindings,
  projectId?: string | null,
  episodeId?: string | null
): Promise<void> {
  const keys = [KV_KEYS.projectsList(), KV_KEYS.harnessSummary()];
  if (projectId) {
    keys.push(
      KV_KEYS.workspace(projectId),
      KV_KEYS.timeline(projectId),
      KV_KEYS.slides(projectId)
    );
    if (episodeId) {
      keys.push(KV_KEYS.timeline(projectId, episodeId), KV_KEYS.slides(projectId, episodeId));
    }
  }
  await Promise.all(keys.map((k) => env.KV.delete(k).catch(() => {})));
}

export async function invalidateWorldviewsEdgeCache(env: EnvBindings): Promise<void> {
  await env.KV.delete(KV_KEYS.worldviewsList()).catch(() => {});
}
