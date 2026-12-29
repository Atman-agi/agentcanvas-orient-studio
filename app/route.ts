import { getEnv } from "@/lib/ai";

export async function GET(request: Request) {
  const env = getEnv();
  const assetUrl = new URL("/index.html", request.url);
  const res = await env.ASSETS.fetch(assetUrl);
  if (!res.ok) {
    return new Response("Frontend index.html not found in ASSETS", { status: 404 });
  }
  return new Response(res.body, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=60",
      "X-Powered-By": "AgentCanvas-OrientCanvas-Studio (Next.js vinext + Cloudflare Workers)",
    },
  });
}
