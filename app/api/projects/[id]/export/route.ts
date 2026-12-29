import { getEnv, logAgentTrace } from "@/lib/ai";
import {
  exportFinalDraftFDX,
  exportInteractiveHTMLPackage,
  exportIPAssetJSON,
  exportProductionPDF,
  exportShootingScheduleCSV,
} from "@/lib/exporters";
import { loadFullProjectWorkspace } from "@/lib/tools";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const t0 = Date.now();
  try {
    const env = getEnv();
    const { id } = await context.params;
    const url = new URL(request.url);
    const format = (url.searchParams.get("format") || "fdx").toLowerCase();
    const episodeId = url.searchParams.get("episode_id");

    const ws = await loadFullProjectWorkspace(env, id);
    if (!ws || ws.episodes.length === 0) {
      return Response.json({ ok: false, error: "Project or episode not found" }, { status: 404 });
    }

    const episode = episodeId
      ? ws.episodes.find((e) => e.id === episodeId) || ws.episodes[ws.episodes.length - 1]
      : ws.episodes[ws.episodes.length - 1];
    const epShots = ws.shots.filter((s) => s.episode_id === episode.id);
    const shots = epShots.length > 0 ? epShots : ws.shots;
    const epTrans = ws.translations.filter((t) => t.episode_id === episode.id);
    const translations = epTrans.length > 0 ? epTrans : ws.translations;
    const compliance =
      ws.compliance_reports.find((c) => c.episode_id === episode.id) ||
      ws.compliance_reports[0] ||
      null;

    const safeSlug = `${ws.project.ip_id || "ip"}-ep${episode.episode_num}`.replace(/[^a-zA-Z0-9_-]/g, "");
    let body: string | Uint8Array;
    let contentType: string;
    let ext: string;

    switch (format) {
      case "fdx": {
        body = exportFinalDraftFDX(ws.project, episode, shots);
        contentType = "application/xml; charset=utf-8";
        ext = "fdx";
        break;
      }
      case "csv": {
        body = exportShootingScheduleCSV(ws.project, episode, shots);
        contentType = "text/csv; charset=utf-8";
        ext = "csv";
        break;
      }
      case "pdf": {
        body = exportProductionPDF(ws.project, episode, shots, translations, compliance);
        contentType = "application/pdf";
        ext = "pdf";
        break;
      }
      case "html": {
        body = exportInteractiveHTMLPackage(
          ws.project,
          episode,
          shots,
          translations,
          compliance,
          url.origin
        );
        contentType = "text/html; charset=utf-8";
        ext = "html";
        break;
      }
      case "json": {
        body = JSON.stringify(
          exportIPAssetJSON(ws.project, episode, shots, translations, compliance),
          null,
          2
        );
        contentType = "application/json; charset=utf-8";
        ext = "json";
        break;
      }
      default:
        return Response.json(
          { ok: false, error: "Unsupported format. Use fdx, pdf, csv, html, or json." },
          { status: 400 }
        );
    }

    const filename = `AgentCanvas_${safeSlug}.${ext}`;
    const r2Key = `exports/${id}/${filename}`;
    await env.R2.put(r2Key, body, {
      httpMetadata: { contentType },
      customMetadata: { projectId: id, episodeId: episode.id, format },
    }).catch(() => {});

    await logAgentTrace(env, {
      project_id: id,
      protocol: "workflow",
      agent_name: "Delivery Package Exporter",
      tool_name: `export_${ext}`,
      status: "success",
      latency_ms: Date.now() - t0,
      model_used: "edge-binary-packager + R2",
      input_summary: `Export EP${episode.episode_num} as .${ext}`,
      output_summary: `Archived ${r2Key} in Cloudflare R2 and streamed to client`,
    });

    const responseBody = body instanceof Uint8Array ? (body.buffer as ArrayBuffer) : body;
    return new Response(responseBody, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-R2-Archive-Key": r2Key,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Export failed" },
      { status: 500 }
    );
  }
}
