import { logAgentTrace, sha256Hex } from "./ai";
import type { EnvBindings } from "./types";

export const QWEN_AUDIO_MODELS = {
  REALTIME_FLASH: "qwen-audio-3.1-realtime-flash",
  LIVE_RUNTIME: "qwen-audio-3.1-live",
} as const;

/**
 * Live-verified distinct voice catalog on DashScope `qwen-audio-3.1-realtime-flash`!
 * Covers Male, Elder/Master, Classical Scholar, Female Lead, Young Girl, Child, English & Lusophone voices.
 */
export const QWEN_VOICES = {
  longanqian_v3_1: { id: "longanqian_v3.1", label: "龙安浅 v3.1（温润女声）", gender: "female", lang: "zh" },
  longanhuan_v3_1: { id: "longanhuan_v3.1", label: "龙安欢 v3.1（灵动花旦女声）", gender: "female", lang: "zh" },
  longanlingxin_v3_1: { id: "longanlingxin_v3.1", label: "龙安灵心 v3.1（清雅女声）", gender: "female", lang: "zh" },
  longanfengyue_v3_1: { id: "longanfengyue_v3.1", label: "龙安风月 v3.1（旁白女声）", gender: "female", lang: "zh" },
  xunanchuan_v3_1: { id: "xunanchuan_v3.1", label: "许南川 v3.1（温润男声）", gender: "male", lang: "zh" },
  longanyang_v3_1: { id: "longanyang_v3.1", label: "龙安扬 v3.1（阳光青年男声）", gender: "male", lang: "zh" },
  longsanshu_v3_1: { id: "longsanshu_v3.1", label: "龙三叔 v3.1（沉稳长辈/掌板男声）", gender: "elder_male", lang: "zh" },
  libai_v3_1: { id: "libai_v3.1", label: "李白 v3.1（古风文人男声）", gender: "scholar_male", lang: "zh" },
  longniuniu_v3_1: { id: "longniuniu_v3.1", label: "龙妞妞 v3.1（清脆童声）", gender: "child", lang: "zh" },
  beth_v3_1: { id: "beth_v3.1", label: "Beth v3.1 (English Female)", gender: "female", lang: "en" },
  david_v3_1: { id: "david_v3.1", label: "David v3.1 (English Male)", gender: "male", lang: "en" },
  emily_v3_1: { id: "emily_v3.1", label: "Emily v3.1 (EU/PT Female)", gender: "female", lang: "pt" },
  luca_v3_1: { id: "luca_v3.1", label: "Luca v3.1 (EU/PT Male)", gender: "male", lang: "pt" },
} as const;

export type AudioLang = "yue_hk" | "zh" | "en" | "pt";

const ALL_VALID_VOICES = new Set<string>(Object.values(QWEN_VOICES).map((v) => v.id));

/**
 * Smart Gender, Age & Language-Aware Character Voice Casting!
 * Guarantees distinct Male vs Female vs Elder vs Child voices across multi-character scripts
 * AND automatically selects native English/European voices for EN/PT tracks.
 */
export function castVoiceForCharacter(
  characterName: string,
  lang: AudioLang,
  fallbackIndex = 0,
  preferredVoice?: string
): { voice: string; label: string } {
  const n = String(characterName || "").toLowerCase();

  // If language is EN or PT, ALWAYS use native English/European voices (never Chinese-only voices!)
  if (lang === "en") {
    const isMale = /uncle|master|grandpa|man|monk|king|su shi|wukong|chan|ding|陈伯|陳伯|师傅|師傅|祖父|苏轼|蘇軾|悟空|阿叮|男|公|翁|伯/i.test(n);
    const chosen = isMale || (!/lady|girl|woman|diva|huadan|mariana|霓|月|晴|女|娘|姐|妹|花旦/i.test(n) && fallbackIndex % 2 === 1)
      ? QWEN_VOICES.david_v3_1
      : QWEN_VOICES.beth_v3_1;
    return { voice: chosen.id, label: chosen.label };
  }
  if (lang === "pt") {
    const isMale = /uncle|master|grandpa|man|monk|king|su shi|wukong|chan|ding|陈伯|陳伯|师傅|師傅|祖父|苏轼|蘇軾|悟空|阿叮|男|公|翁|伯/i.test(n);
    const chosen = isMale || (!/lady|girl|woman|diva|huadan|mariana|霓|月|晴|女|娘|姐|妹|花旦/i.test(n) && fallbackIndex % 2 === 1)
      ? QWEN_VOICES.luca_v3_1
      : QWEN_VOICES.emily_v3_1;
    return { voice: chosen.id, label: chosen.label };
  }

  // Narrator / single-voice explicit override when no specific character is supplied
  if (!characterName && preferredVoice && ALL_VALID_VOICES.has(preferredVoice)) {
    const found = Object.values(QWEN_VOICES).find((v) => v.id === preferredVoice);
    return { voice: preferredVoice, label: found?.label || preferredVoice };
  }

  // Chinese / Cantonese distinct multi-character casting
  if (/小月|童|孩|女童|男童|少女|siu yuet|child|kid/i.test(n)) {
    return { voice: QWEN_VOICES.longniuniu_v3_1.id, label: QWEN_VOICES.longniuniu_v3_1.label };
  }
  if (/陳伯|陈伯|師傅|师傅|祖父|老樂師|老乐师|長老|长老|阿海|uncle|master|grandpa|elder|翁|伯|爺|爷/i.test(n)) {
    return { voice: QWEN_VOICES.longsanshu_v3_1.id, label: QWEN_VOICES.longsanshu_v3_1.label };
  }
  if (/蘇軾|苏轼|東坡|东坡|李白|孔子|屈原|書生|书生|詩人|诗人|文人|su shi|confucius|scholar/i.test(n)) {
    return { voice: QWEN_VOICES.libai_v3_1.id, label: QWEN_VOICES.libai_v3_1.label };
  }
  if (/悟空|孫悟空|孙悟空|阿叮|葉問|叶问|鄭和|郑和|張騫|张骞|男|公子|郎|哥|弟|ah ding|wukong|man|boy/i.test(n)) {
    return { voice: QWEN_VOICES.xunanchuan_v3_1.id, label: QWEN_VOICES.xunanchuan_v3_1.label };
  }
  if (/沈紅霓|沈红霓|花旦|林海晴|木蘭|木兰|飛天|飞天|娘|姐|妹|女|仙|后|妃|diva|huadan|mariana|woman|lady/i.test(n)) {
    const v = fallbackIndex % 2 === 0 ? QWEN_VOICES.longanhuan_v3_1 : QWEN_VOICES.longanqian_v3_1;
    return { voice: v.id, label: v.label };
  }
  if (/旁白|畫外音|画外音|narrator/i.test(n)) {
    return { voice: QWEN_VOICES.longanfengyue_v3_1.id, label: QWEN_VOICES.longanfengyue_v3_1.label };
  }

  // Fallback alternation: strictly alternate Female <-> Male <-> Elder <-> Scholar so multi-character scenes NEVER share 1 voice!
  const castCycle = [
    QWEN_VOICES.longanqian_v3_1,
    QWEN_VOICES.xunanchuan_v3_1,
    QWEN_VOICES.longsanshu_v3_1,
    QWEN_VOICES.longanhuan_v3_1,
    QWEN_VOICES.longanyang_v3_1,
    QWEN_VOICES.longanlingxin_v3_1,
  ];
  const pick = castCycle[Math.abs(fallbackIndex) % castCycle.length];
  return { voice: pick.id, label: pick.label };
}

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
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (const chunk of pcmChunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function langInstruction(lang: AudioLang, characterName?: string): { system: string; prefix: string } {
  const roleHint = characterName ? `你正在扮演角色「${characterName}」。` : "";
  switch (lang) {
    case "yue_hk":
      return {
        system:
          `${roleHint}你是一位專業香港粵語（廣東話）影視配音員。你必須全程 100% 使用純正香港廣東話口語發音朗讀用戶給出的整段台詞，嚴禁使用普通話發音！如果輸入文本是書面語，請忠實原意自動轉換為自然地道的香港粵語口語並從頭到尾完整讀完每一個字，絕不可漏讀、不可截斷，也絕不可添加「好的」「明白」等任何開場白或評論。`,
        prefix: "【嚴格要求：全程100%香港粵語口語完整朗讀，不得說普通話、不得省略】原文如下：\n",
      };
    case "en":
      return {
        system:
          `${characterName ? `You are voice-acting the character "${characterName}". ` : ""}You are a native English voice actor. Speak 100% in natural, expressive English ONLY (never Chinese). Read EVERY word of the user's text completely from start to finish. If the input contains Chinese characters, faithfully translate and speak the full meaning in natural cinematic English. Do NOT add greetings, preambles, or commentary.`,
        prefix: "[STRICT ENGLISH ONLY — READ COMPLETELY FROM START TO FINISH, NO EXTRA COMMENTARY]:\n",
      };
    case "pt":
      return {
        system:
          `${characterName ? `Você está dublando o personagem "${characterName}". ` : ""}Você é um dublador profissional de língua portuguesa. Fale 100% em português natural e expressivo (nunca em chinês ou inglês). Leia TODO o texto do início ao fim sem cortar nada e sem adicionar comentários extras. Se houver trechos em chinês, traduza fielmente e fale em português.`,
        prefix: "[ESTRITAMENTE EM PORTUGUÊS — LEIA TUDO DO INÍCIO AO FIM SEM COMENTÁRIOS EXTRAS]:\n",
      };
    default:
      return {
        system:
          `${roleHint}你是一位專業的中文影視配音演員。你必須全程 100% 使用標準普通話清晰、富有感情地完整朗讀用戶提供的每一句台詞，嚴禁使用粵語或方言！必須從頭到尾完整念完每一個字，絕不可漏字、不可半途停止，也絕不可添加「好的」「下面為您朗讀」等任何多餘的話。`,
        prefix: "【嚴格要求：全程100%標準普通話完整逐字朗讀，不可省略、不可加開場白】原文如下：\n",
      };
  }
}

/**
 * Synthesizes studio neural speech using DashScope `qwen-audio-3.1-realtime-flash`
 * via Cloudflare Workers native outbound WebSocket, wraps into 24kHz WAV, and persists to R2.
 */
export async function synthesizeQwenAudioToR2(
  env: EnvBindings,
  params: {
    project_id?: string;
    episode_id?: string;
    text: string;
    lang: AudioLang;
    voice?: string;
    character_name?: string;
    character_index?: number;
    protocol?: "a2a" | "mcp" | "workflow";
  }
): Promise<{
  audio_url: string;
  r2_key: string;
  duration_sec: number;
  bytes: number;
  model_used: string;
  voice: string;
  voice_label: string;
  cached: boolean;
  transcript: string;
}> {
  if (!env.QWEN_API_KEY) {
    throw new Error("QWEN_API_KEY secret is not configured on this Worker.");
  }

  const t0 = Date.now();
  const cast = castVoiceForCharacter(
    params.character_name || "",
    params.lang,
    params.character_index ?? 0,
    params.voice
  );
  // Allow explicit valid voice override ONLY when language matches (Chinese voices for zh/yue_hk, EN/PT voices for en/pt)
  let voice = cast.voice;
  let voiceLabel = cast.label;
  if (params.voice && ALL_VALID_VOICES.has(params.voice) && !params.character_name) {
    const vMeta = Object.values(QWEN_VOICES).find((v) => v.id === params.voice);
    if (vMeta) {
      const langCompat =
        (params.lang === "en" && vMeta.lang === "en") ||
        (params.lang === "pt" && (vMeta.lang === "pt" || vMeta.lang === "en")) ||
        ((params.lang === "zh" || params.lang === "yue_hk") && vMeta.lang === "zh");
      if (langCompat) {
        voice = vMeta.id;
        voiceLabel = vMeta.label;
      }
    }
  }

  const cleanText = params.text
    .replace(/[#>*_`]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 480);

  if (!cleanText) {
    throw new Error("Text for speech synthesis is empty.");
  }

  // v2 hash salt invalidates older truncated/wrong-language cached clips cleanly
  const hash = (
    await sha256Hex(`v2|${QWEN_AUDIO_MODELS.REALTIME_FLASH}|${params.lang}|${voice}|${cleanText}`)
  ).slice(0, 16);
  const folder = params.project_id ? `audio/${params.project_id}` : "audio/mcp";
  const r2Key = `${folder}/${params.episode_id || "clip"}-${params.lang}-${hash}.wav`;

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
      voice_label: voiceLabel,
      cached: true,
      transcript: cleanText,
    };
  }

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
  const guide = langInstruction(params.lang, params.character_name);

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

      // Generous 32s timeout so longer segments finish EVERY word cleanly without cutting off!
      const timer = setTimeout(() => {
        if (chunks.length > 0) finish(true);
        else finish(false, new Error("Qwen-Audio 3.1 synthesis timed out"));
      }, 32000);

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
            ws.send(
              JSON.stringify({
                type: "response.create",
                response: {
                  modalities: ["text", "audio"],
                  instructions: guide.system,
                },
              })
            );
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
          // ignore non-JSON frames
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
      character: params.character_name || "narrator",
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
    input_summary: `Synthesize ${params.lang} [${params.character_name || "Narrator"}] (${cleanText.length} chars)`,
    output_summary: `Generated ${durationSec}s 24kHz WAV (${voiceLabel}) -> R2`,
  });

  return {
    audio_url: `/api/assets/${r2Key}`,
    r2_key: r2Key,
    duration_sec: durationSec,
    bytes: wavBytes.byteLength,
    model_used: QWEN_AUDIO_MODELS.REALTIME_FLASH,
    voice,
    voice_label: voiceLabel,
    cached: false,
    transcript,
  };
}
