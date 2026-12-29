import { getEnv } from "@/lib/ai";

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string[] }> }
) {
  try {
    const env = getEnv();
    const { key } = await context.params;
    const objectKey = Array.isArray(key) ? key.map(decodeURIComponent).join("/") : decodeURIComponent(String(key || ""));
    if (!objectKey || objectKey.includes("..")) {
      return new Response("Invalid asset key", { status: 400 });
    }
    const obj = await env.R2.get(objectKey);
    if (!obj) {
      return new Response("Asset not found in R2", { status: 404 });
    }
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    if (!headers.get("Content-Type")) {
      const ct = objectKey.endsWith(".svg")
        ? "image/svg+xml; charset=utf-8"
        : objectKey.endsWith(".png")
          ? "image/png"
          : objectKey.endsWith(".jpg") || objectKey.endsWith(".jpeg")
            ? "image/jpeg"
            : objectKey.endsWith(".wav")
              ? "audio/wav"
              : "application/octet-stream";
      headers.set("Content-Type", ct);
    }
    headers.set("ETag", obj.httpEtag);
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    return new Response(obj.body, { headers });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to fetch R2 object" },
      { status: 500 }
    );
  }
}
