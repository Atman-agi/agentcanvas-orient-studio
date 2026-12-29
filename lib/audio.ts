import { logAgentTrace, sha256Hex } from "./ai";
import type { EnvBindings } from "./types";

export const QWEN_AUDIO_MODELS = {
  REALTIME_FLASH: "qwen-audio-3.1-realtime-flash",
  LIVE_RUNTIME: "qwen-audio-3.1-live",
} as const;

export const QWEN_VOICES = {
  longanqian_v3_1: { id: "longanqian_v3.1", label: "龍安淺 v3.1（溫潤清雅）" },
  longanfengyue_v3_1: { id: "longanfengyue_v3.1", label: "龍安風月 v3.1（朗潤敘事）" },
} as const;

export type AudioLang = "yue_hk" | "zh" | "en" | "pt";

function base64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * Wraps raw signed 16-bit little-endian mono PCM into a standard RIFF/WAV file.
 */
export function encodePcm16ToWav(pcmChunks: Uint8Array[], sampleRate = 24000): Uint8Array {
  const dataSize = pcmChunks.reduce((sum, c) => sum + c.byteLength, 0);
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (const chunk of pcmChunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function langInstruction(lang: AudioLang): { system: string; prefix: string } {
  switch (lang) {
    case "yue_hk":
      return {
        system:
          "你是一位專業的香港粵語影視及文化配音員。請嚴格按照用戶提供的原文，用地道、自然、富有情感張力的香港粵語逐字朗讀。絕對不要添加任何開場白、解釋、總結或額外評論。",
        prefix: "請用地道香港粵語逐字朗讀以下原文：",
      };
    case "en":
      return {
        system:
          "You are a warm, cinematic English voiceover narrator for an international cultural showcase. Read the user's exact text aloud naturally with expressive pacing. Do NOT add any commentary, greeting, or explanation.",
        prefix: "Read the following text verbatim in English: ",
      };
    case "pt":
      return {
        system:
          "Você é um narrador literário profissional em português. Leia exatamente o texto fornecido pelo usuário com entonação expressiva e natural, sem adicionar comentários extras.",
        prefix: "Leia exatamente o seguinte texto em português: ",
      };
    default:
      return {
        system:
          "你是一位專業的中文影視及有聲劇配音員。請嚴格按照用戶提供的原文，用溫潤自然、富有畫面感的標準普通話逐字朗讀。絕對不要添加任何開場白、解釋或額外評論。",
        prefix: "請用標準普通話逐字朗讀以下原文：",
      };
  }
}

/**
 * Synthesizes studio neural speech using DashScope qwen-audio-3.1-realtime-flash
 * via Cloudflare Workers native outbound WebSocket, wraps into WAV, and persists to R2.
 */
export async function synthesizeQwenAudioToR2(
  env: EnvBindings,
  params: {
    project_id?: string;
    episode_id?: string;
    text: string;
    lang: AudioLang;
    voice?: string;
    protocol?: "a2a" | "mcp" | "workflow";
  }
): Promise<{
  audio_url: string;
  r2_key: string;
  duration_sec: number;
  bytes: number;
  model_used: string;
  voice: string;
  cached: boolean;
  transcript: string;
}> {
  if (!env.QWEN_API_KEY) {
    throw new Error("QWEN_API_KEY secret is not configured on this Worker.");
  }

  const t0 = Date.now();
  const voice = params.voice || "longanqian_v3.1";
  // Keep single clip crisp (~280 chars max) so Workers WebSocket completes in ~3-8s cleanly
  const cleanText = params.text
    .replace(/[#>*_`]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 320);

  if (!cleanText) {
    throw new Error("Text for speech synthesis is empty.");
  }

  const hash = (await sha256Hex(`${QWEN_AUDIO_MODELS.REALTIME_FLASH}|${params.lang}|${voice}|${cleanText}`)).slice(
    0,
    16
  );
  const folder = params.project_id ? `audio/${params.project_id}` : "audio/mcp";
  const r2Key = `${folder}/${params.episode_id || "clip"}-${params.lang}-${hash}.wav`;

  // 1) Check Cloudflare R2 cache first (zero token cost on replay!)
  const existing = await env.R2.head(r2Key);
  if (existing && existing.size > 44) {
    const durationSec = Math.round(((existing.size - 44) / (24000 * 2)) * 10) / 10;
    return {
      audio_url: `/api/assets/${r2Key}`,
      r2_key: r2Key,
      duration_sec: durationSec,
      bytes: existing.size,
      model_used: QWEN_AUDIO_MODELS.REALTIME_FLASH,
      voice,
      cached: true,
      transcript: cleanText,
    };
  }

  // 2) Connect to DashScope qwen-audio-3.1-realtime-flash via Cloudflare Workers outbound WebSocket
  const wsUrl = `https://dashscope.aliyuncs.com/api-ws/v1/realtime?model=${QWEN_AUDIO_MODELS.REALTIME_FLASH}`;
  const resp = await fetch(wsUrl, {
    headers: {
      Upgrade: "websocket",
      Authorization: `Bearer ${env.QWEN_API_KEY}`,
    },
  });

  const ws = resp.webSocket;
  if (!ws) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`DashScope WebSocket upgrade failed (HTTP ${resp.status}): ${errText.slice(0, 180)}`);
  }

  ws.accept();
  const guide = langInstruction(params.lang);

  const { pcmChunks, transcript } = await new Promise<{ pcmChunks: Uint8Array[]; transcript: string }>(
    (resolve, reject) => {
      const chunks: Uint8Array[] = [];
      let trans = "";
      let step = 0;
      let settled = false;

      const finish = (ok: boolean, err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          ws.close(1000, "done");
        } catch {}
        if (ok) resolve({ pcmChunks: chunks, transcript: trans || cleanText });
        else reject(err || new Error("Qwen audio synthesis failed"));
      };

      const timer = setTimeout(() => {
        if (chunks.length > 0) finish(true);
        else finish(false, new Error("Qwen-Audio 3.1 synthesis timed out"));
      }, 24000);

      ws.addEventListener("message", (event) => {
        try {
          const ev = JSON.parse(typeof event.data === "string" ? event.data : "") as Record<string, unknown>;
          const type = String(ev.type || "");

          if (type === "session.created" && step === 0) {
            step = 1;
            ws.send(
              JSON.stringify({
                type: "session.update",
                session: {
                  modalities: ["text", "audio"],
                  voice,
                  instructions: guide.system,
                  output_audio_format: "pcm",
                  turn_detection: null,
                },
              })
            );
          } else if (type === "session.updated" && step === 1) {
            step = 2;
            ws.send(
              JSON.stringify({
                type: "conversation.item.create",
                item: {
                  type: "message",
                  role: "user",
                  content: [{ type: "input_text", text: `${guide.prefix}${cleanText}` }],
                },
              })
            );
            ws.send(JSON.stringify({ type: "response.create" }));
          } else if (type === "response.audio.delta" || type === "response.output_audio.delta") {
            const delta = String(ev.delta || "");
            if (delta) chunks.push(base64ToUint8(delta));
          } else if (
            type === "response.audio_transcript.delta" ||
            type === "response.text.delta" ||
            type === "response.output_audio_transcript.delta"
          ) {
            trans += String(ev.delta || "");
          } else if (type === "response.done") {
            finish(chunks.length > 0, chunks.length ? undefined : new Error("No audio chunks returned"));
          } else if (type === "error") {
            const errObj = ev.error as { message?: string } | undefined;
            finish(false, new Error(errObj?.message || JSON.stringify(ev).slice(0, 180)));
          }
        } catch {
          // ignore malformed non-JSON frames
        }
      });

      ws.addEventListener("error", () => finish(false, new Error("DashScope WebSocket transport error")));
      ws.addEventListener("close", () => {
        if (!settled) {
          if (chunks.length > 0) finish(true);
          else finish(false, new Error("DashScope WebSocket closed before audio completed"));
        }
      });
    }
  );

  const wavBytes = encodePcm16ToWav(pcmChunks, 24000);
  const durationSec = Math.round(((wavBytes.byteLength - 44) / (24000 * 2)) * 10) / 10;

  await env.R2.put(r2Key, wavBytes, {
    httpMetadata: {
      contentType: "audio/wav",
      cacheControl: "public, max-age=31536000, immutable",
    },
    customMetadata: {
      model: QWEN_AUDIO_MODELS.REALTIME_FLASH,
      voice,
      lang: params.lang,
    },
  });

  await logAgentTrace(env, {
    project_id: params.project_id,
    protocol: params.protocol ?? "workflow",
    agent_name: "Qwen-Audio 3.1 Voice Narrator",
    tool_name: "cultural_voice_narrator",
    status: "success",
    latency_ms: Date.now() - t0,
    model_used: `${QWEN_AUDIO_MODELS.REALTIME_FLASH} (${voice})`,
    input_summary: `Synthesize ${params.lang} audio (${cleanText.length} chars)`,
    output_summary: `Generated ${durationSec}s 24kHz WAV (${wavBytes.byteLength} bytes) -> R2`,
  });

  return {
    audio_url: `/api/assets/${r2Key}`,
    r2_key: r2Key,
    duration_sec: durationSec,
    bytes: wavBytes.byteLength,
    model_used: QWEN_AUDIO_MODELS.REALTIME_FLASH,
    voice,
    cached: false,
    transcript,
  };
}
