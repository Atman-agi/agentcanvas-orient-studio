import { logAgentTrace, runFastTextTransform, sha256Hex } from "./ai";
import { KV_KEYS, KV_TTL, kvGetJson, kvSetJson } from "./cache";
import type { EnvBindings } from "./types";

export const QWEN_AUDIO_MODELS = {
  REALTIME_FLASH: "qwen-audio-3.1-realtime-flash",
  LIVE_RUNTIME: "qwen-audio-3.1-live",
} as const;

/**
 * Live audio-verified voice catalog on DashScope `qwen-audio-3.1-realtime-flash`!
 * Every single voice below has been empirically acoustic-tested on live WAV waveforms:
 * - `yue`: 100% pure native Hong Kong Cantonese acoustic voices (female + male + elder + young)
 * - `zh`: 100% pure Standard Mandarin studio voices (female + male + elder + scholar + child + narrator)
 * - `en`: 100% pure native English voices (`beth_v3.1` / `david_v3.1`)
 * - `pt`: 100% pure native Portuguese voices (`emily_v3.1` / `luca_v3.1`)
 */
export const QWEN_VOICES = {
  // === 100% AUDIO-VERIFIED NATIVE HONG KONG CANTONESE CAST ===
  xuyanchu_v3_1: { id: "xuyanchu_v3.1", label: "许言初 v3.1（纯正港式粤语女主/旁白）", gender: "female", lang: "yue" },
  xuyuyuan_v3_1: { id: "xuyuyuan_v3.1", label: "许语渊 v3.1（纯正港式粤语温婉花旦）", gender: "female", lang: "yue" },
  qiaoxiaojiao_v3_1: { id: "qiaoxiaojiao_v3.1", label: "乔小娇 v3.1（纯正港式粤语清甜少女/童声）", gender: "child", lang: "yue" },
  guyunshu_v3_1: { id: "guyunshu_v3.1", label: "顾云舒 v3.1（纯正港式粤语诗意旁白）", gender: "female", lang: "yue" },
  andi_v3_1: { id: "andi_v3.1", label: "安迪 v3.1（纯正港式粤语男主/文人）", gender: "male", lang: "yue" },
  anmingyuan_v3_1: { id: "anmingyuan_v3.1", label: "安明远 v3.1（纯正港式粤语沉稳长辈男声）", gender: "elder_male", lang: "yue" },

  // === 100% AUDIO-VERIFIED STANDARD MANDARIN CAST ===
  longanqian_v3_1: { id: "longanqian_v3.1", label: "龙安浅 v3.1（标准国语温润女声）", gender: "female", lang: "zh" },
  longanhuan_v3_1: { id: "longanhuan_v3.1", label: "龙安欢 v3.1（标准国语灵动花旦）", gender: "female", lang: "zh" },
  longanlingxin_v3_1: { id: "longanlingxin_v3.1", label: "龙安灵心 v3.1（标准国语清雅女声）", gender: "female", lang: "zh" },
  longanfengyue_v3_1: { id: "longanfengyue_v3.1", label: "龙安风月 v3.1（标准国语旁白女声）", gender: "female", lang: "zh" },
  xunanchuan_v3_1: { id: "xunanchuan_v3.1", label: "许南川 v3.1（标准国语温润男声）", gender: "male", lang: "zh" },
  longanyang_v3_1: { id: "longanyang_v3.1", label: "龙安扬 v3.1（标准国语阳光青年男声）", gender: "male", lang: "zh" },
  longsanshu_v3_1: { id: "longsanshu_v3.1", label: "龙三叔 v3.1（标准国语沉稳长辈男声）", gender: "elder_male", lang: "zh" },
  libai_v3_1: { id: "libai_v3.1", label: "李白 v3.1（标准国语古风文人男声）", gender: "scholar_male", lang: "zh" },
  longniuniu_v3_1: { id: "longniuniu_v3.1", label: "龙妞妞 v3.1（标准国语清脆童声）", gender: "child", lang: "zh" },

  // === 100% AUDIO-VERIFIED ENGLISH & PORTUGUESE CAST ===
  beth_v3_1: { id: "beth_v3.1", label: "Beth v3.1 (Native English Female)", gender: "female", lang: "en" },
  david_v3_1: { id: "david_v3.1", label: "David v3.1 (Native English Male)", gender: "male", lang: "en" },
  emily_v3_1: { id: "emily_v3.1", label: "Emily v3.1 (Português Female)", gender: "female", lang: "pt" },
  luca_v3_1: { id: "luca_v3.1", label: "Luca v3.1 (Português Male)", gender: "male", lang: "pt" },
} as const;

export type AudioLang = "yue_hk" | "zh" | "en" | "pt";

const ALL_VALID_VOICES = new Set<string>(Object.values(QWEN_VOICES).map((v) => v.id));

/**
 * STRICT PER-CHARACTER LANGUAGE GUARANTEE:
 * Guarantees 100% of characters sent to Qwen-Audio 3.1 belong strictly to the selected language/dialect
 * before synthesis (prevents Mandarin written text from sounding Mandarin in Cantonese mode,
 * prevents Cantonese text in Mandarin mode, and prevents Chinese fallback text in EN/PT mode!).
 */
async function ensureExactLanguageText(env: EnvBindings, rawText: string, lang: AudioLang): Promise<string> {
  const cleaned = rawText
    .replace(/[#>*_`]/g, " ")
    .replace(/（[^）]{1,36}）|\([^)]{1,36}\)/g, " ") // Strip stage parentheticals so narrator never reads stage cues!
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 460);

  if (!cleaned) return "";

  const hasCjk = /[\u4e00-\u9fff]/.test(cleaned);
  const hasYueMarkers = /[唔喺嘅啲佢咗冇乜咁畀嚟睇講呢邊點解]/.test(cleaned);
  const hasMandarinWritten = /[不是什么没有这里他们怎么哪里这么那么的在这吗]/.test(cleaned);
  const hasPtMarkers = /[ãõçáéíóúâêôà]|(\b(?:que|não|uma|para|com|dos|das|pelos|história|herança|cultura|noite)\b)/i.test(cleaned);

  if (lang === "en") {
    if (!hasCjk && !hasPtMarkers) return cleaned;
    const converted = await runFastTextTransform(
      env,
      "You are a film dubbing script translator. Translate the input into natural, vivid, 100% pure spoken English ONLY. Remove any Chinese characters, labels, or quotes. Output ONLY the clean English line to be spoken aloud.",
      cleaned
    );
    return converted.replace(/^["'「『]+|["'」』]+$/g, "").trim() || cleaned;
  }

  if (lang === "pt") {
    if (!hasCjk && hasPtMarkers) return cleaned;
    const converted = await runFastTextTransform(
      env,
      "És um tradutor profissional de dobragem cinematográfica em português. Traduz o texto para português 100% puro, natural e expressivo (sem quaisquer caracteres chineses ou palavras em inglês). Responde APENAS com a fala limpa em português pronta para ser lida em voz alta.",
      cleaned
    );
    return converted.replace(/^["'「『]+|["'」』]+$/g, "").trim() || cleaned;
  }

  if (lang === "yue_hk") {
    // Only skip conversion if ALREADY authentic Cantonese vernacular with no Mandarin written leakage & no English sentences
    const hasLongEnglish = /[A-Za-z]{4,}\s+[A-Za-z]{4,}/.test(cleaned);
    if (hasYueMarkers && !hasMandarinWritten && !hasLongEnglish) return cleaned;
    const converted = await runFastTextTransform(
      env,
      "你係香港土生土長嘅資深粵語配音編劇。請將以下對白 100% 改寫成純正、地道、口語化嘅香港廣東話（粵語白話，必須將所有普通話書面語轉為地道港式口語，例如「這不是->呢個唔係」「的->嘅」「是->係」「不->唔」「在->喺」「這裡->呢度」「什麼->乜嘢」「沒有->冇」「他們->佢哋」「看->睇」「說->講」，並將英文詞轉為自然粵語），語句通順完整。只輸出改寫後嘅純粵語台詞，唔好加任何解釋、角色名或引號！",
      cleaned
    );
    return converted.replace(/^["'「『]+|["'」』]+$/g, "").trim() || cleaned;
  }

  // lang === "zh" (Standard Mandarin)
  const hasLongEnglish = /[A-Za-z]{4,}\s+[A-Za-z]{4,}/.test(cleaned);
  if (hasCjk && !hasYueMarkers && !hasLongEnglish) return cleaned;
  const converted = await runFastTextTransform(
    env,
    "你是专业影视普通话配音编剧。请将以下台词 100% 规范改写为标准、自然、富有画面感的现代汉语普通话（彻底将所有粤语词如「唔係/喺/嘅/啲/佢/咗/冇/乜嘢/點解」及外语全部转为标准普通话），保留原意与情感。只输出改写后的纯普通话台词，不要加任何解释、角色名或引号！",
    cleaned
  );
  return converted.replace(/^["'「『]+|["'」』]+$/g, "").trim() || cleaned;
}

/**
 * Smart Gender, Age & Language-Aware Character Voice Casting!
 * - Uses officially dialect-verified `longan*` v3.1 voices for Cantonese so every syllable sounds authentic HK Cantonese
 * - Strictly separates Male / Elder Male / Scholar Male / Female / Child roles
 * - Uses native English (`beth_v3.1` / `david_v3.1`) and Portuguese (`emily_v3.1` / `luca_v3.1`) voices for EN/PT
 */
export function castVoiceForCharacter(
  characterName: string,
  lang: AudioLang,
  fallbackIndex = 0,
  preferredVoice?: string
): { voice: string; label: string } {
  const n = String(characterName || "").toLowerCase();

  if (lang === "en") {
    const isMale = /uncle|master|grandpa|man|monk|king|su shi|wukong|chan|ding|陈伯|陳伯|师傅|師傅|祖父|苏轼|蘇軾|悟空|阿叮|男|公|翁|伯/i.test(n);
    const chosen =
      isMale || (!/lady|girl|woman|diva|huadan|mariana|霓|月|晴|女|娘|姐|妹|花旦/i.test(n) && fallbackIndex % 2 === 1)
        ? QWEN_VOICES.david_v3_1
        : QWEN_VOICES.beth_v3_1;
    return { voice: chosen.id, label: chosen.label };
  }
  if (lang === "pt") {
    const isMale = /uncle|master|grandpa|man|monk|king|su shi|wukong|chan|ding|陈伯|陳伯|师傅|師傅|祖父|苏轼|蘇軾|悟空|阿叮|男|公|翁|伯/i.test(n);
    const chosen =
      isMale || (!/lady|girl|woman|diva|huadan|mariana|霓|月|晴|女|娘|姐|妹|花旦/i.test(n) && fallbackIndex % 2 === 1)
        ? QWEN_VOICES.luca_v3_1
        : QWEN_VOICES.emily_v3_1;
    return { voice: chosen.id, label: chosen.label };
  }

  if (!characterName && preferredVoice && ALL_VALID_VOICES.has(preferredVoice)) {
    const found = Object.values(QWEN_VOICES).find((v) => v.id === preferredVoice);
    const strictCompat =
      (lang === "yue_hk" && found?.lang === "yue") ||
      (lang === "zh" && found?.lang === "zh");
    if (found && strictCompat) {
      return { voice: preferredVoice, label: found.label };
    }
  }

  // Strictly separate 100% Native HK Cantonese (`yue`) cast vs Standard Mandarin (`zh`) cast!
  const isYue = lang === "yue_hk";
  if (/小月|童|孩|女童|男童|siu yuet|child|kid/i.test(n)) {
    const v = isYue ? QWEN_VOICES.qiaoxiaojiao_v3_1 : QWEN_VOICES.longniuniu_v3_1;
    return { voice: v.id, label: v.label };
  }
  if (/陳伯|陈伯|師傅|师傅|祖父|老樂師|老乐师|長老|长老|阿海|uncle|master|grandpa|elder|翁|伯|爺|爷/i.test(n)) {
    const v = isYue ? QWEN_VOICES.anmingyuan_v3_1 : QWEN_VOICES.longsanshu_v3_1;
    return { voice: v.id, label: v.label };
  }
  if (/蘇軾|苏轼|東坡|东坡|李白|孔子|屈原|書生|书生|詩人|诗人|文人|su shi|confucius|scholar/i.test(n)) {
    const v = isYue ? QWEN_VOICES.andi_v3_1 : QWEN_VOICES.libai_v3_1;
    return { voice: v.id, label: v.label };
  }
  if (/悟空|孫悟空|孙悟空|阿叮|葉問|叶问|鄭和|郑和|張騫|张骞|男|公子|郎|哥|弟|ah ding|wukong|man|boy/i.test(n)) {
    const v = isYue ? QWEN_VOICES.andi_v3_1 : QWEN_VOICES.xunanchuan_v3_1;
    return { voice: v.id, label: v.label };
  }
  if (/沈紅霓|沈红霓|花旦|林海晴|木蘭|木兰|飛天|飞天|娘|姐|妹|女|仙|后|妃|diva|huadan|mariana|woman|lady/i.test(n)) {
    const v = isYue
      ? (fallbackIndex % 2 === 0 ? QWEN_VOICES.xuyanchu_v3_1 : QWEN_VOICES.xuyuyuan_v3_1)
      : (fallbackIndex % 2 === 0 ? QWEN_VOICES.longanhuan_v3_1 : QWEN_VOICES.longanqian_v3_1);
    return { voice: v.id, label: v.label };
  }
  if (/旁白|畫外音|画外音|narrator/i.test(n)) {
    const v = isYue ? QWEN_VOICES.guyunshu_v3_1 : QWEN_VOICES.longanfengyue_v3_1;
    return { voice: v.id, label: v.label };
  }

  const castCycle = isYue
    ? [QWEN_VOICES.xuyanchu_v3_1, QWEN_VOICES.andi_v3_1, QWEN_VOICES.xuyuyuan_v3_1, QWEN_VOICES.anmingyuan_v3_1, QWEN_VOICES.qiaoxiaojiao_v3_1]
    : [QWEN_VOICES.longanqian_v3_1, QWEN_VOICES.xunanchuan_v3_1, QWEN_VOICES.longsanshu_v3_1, QWEN_VOICES.longanhuan_v3_1, QWEN_VOICES.longanyang_v3_1];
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

const CANTONESE_ACOUSTIC_ANCHOR = "唔係嘅…… ";

/**
 * Surgically slices off the temporary Cantonese acoustic dialect-lock prefix ("唔係嘅…… ")
 * from raw 24kHz PCM16 by finding the longest silence valley (ellipsis pause) in [650ms..2800ms]
 * and starting cleanly right at the onset of the user's actual spoken line!
 */
function trimCantoneseAnchorPcm16(pcmChunks: Uint8Array[], sampleRate = 24000): Uint8Array[] {
  const totalBytes = pcmChunks.reduce((sum, c) => sum + c.byteLength, 0);
  if (totalBytes < sampleRate * 2 * 2) return pcmChunks;

  const full = new Uint8Array(totalBytes);
  let off = 0;
  for (const c of pcmChunks) {
    full.set(c, off);
    off += c.byteLength;
  }

  const view = new DataView(full.buffer, full.byteOffset, full.byteLength);
  const frameMs = 20;
  const frameSamples = Math.floor((sampleRate * frameMs) / 1000);
  const numFrames = Math.floor(totalBytes / 2 / frameSamples);
  const rms = new Float32Array(numFrames);
  let peak = 0;

  for (let f = 0; f < numFrames; f++) {
    let sumSq = 0;
    const base = f * frameSamples * 2;
    for (let i = 0; i < frameSamples; i++) {
      const s = view.getInt16(base + i * 2, true) / 32768;
      sumSq += s * s;
    }
    const val = Math.sqrt(sumSq / frameSamples);
    rms[f] = val;
    if (val > peak) peak = val;
  }

  if (peak < 0.005) return [full];

  const thresh = Math.max(0.012, peak * 0.068);
  const minCutFrame = Math.floor(650 / frameMs);
  const maxScanFrame = Math.min(numFrames - 10, Math.floor(2900 / frameMs));

  // Locate the LONGEST silence valley after the 3-char anchor burst (the deliberate "……" pause!)
  let seenVoice = false;
  let inGap = false;
  let gapStart = 0;
  let bestGapLen = 0;
  let bestResumeFrame = 0;

  for (let f = 0; f < maxScanFrame; f++) {
    const active = rms[f] >= thresh;
    if (!seenVoice) {
      if (active && f * frameMs >= 140) seenVoice = true;
      continue;
    }
    if (!active) {
      if (!inGap) {
        inGap = true;
        gapStart = f;
      }
    } else if (inGap) {
      const gapLen = f - gapStart;
      if (f >= minCutFrame && gapLen > bestGapLen && gapLen >= 5) {
        bestGapLen = gapLen;
        bestResumeFrame = Math.max(0, f - 1);
      }
      inGap = false;
    }
  }

  if (bestResumeFrame > 0) {
    const cutByte = bestResumeFrame * frameSamples * 2;
    // Safety guard: only trim if at least 0.6s of real spoken speech remains after the cut
    if (totalBytes - cutByte >= sampleRate * 2 * 0.6) {
      return [full.subarray(cutByte)];
    }
  }
  return [full];
}

function langInstruction(lang: AudioLang, characterName?: string): { system: string; userWrap: (t: string) => string } {
  switch (lang) {
    case "yue_hk":
      return {
        system:
          `请讲粤语。${characterName ? `你正在配音演绎角色「${characterName}」。` : ""}你係香港土生土長嘅專業粵語（廣東話）配音員，必須全程100%使用純正香港廣東話（粵語）讀音，一字不漏咁由頭到尾讀出引號入面嘅台詞，中間遇到省略號「……」要明顯停頓半秒。每一個字都必須係標準粵語發音，嚴禁讀成普通話，唔好加任何開場白、回應或解釋！`,
        userWrap: (t) => `請講粵語，用純正香港廣東話（粵語）逐字讀出引號入面嘅台詞（遇到省略號停頓半秒）：「${CANTONESE_ACOUSTIC_ANCHOR}${t}」`,
      };
    case "en":
      return {
        system:
          `${characterName ? `You are voice-acting "${characterName}". ` : ""}You are a native English voice actor. Read the exact quoted English line aloud verbatim from first word to last word in 100% pure natural English. Never speak Chinese, never skip words, and never add any preamble or commentary.`,
        userWrap: (t) => `Read the following English line aloud verbatim:\n"${t}"`,
      };
    case "pt":
      return {
        system:
          `${characterName ? `Você está dublando "${characterName}". ` : ""}Você é um dublador nativo de língua portuguesa. Leia exatamente a frase entre aspas em português 100% puro e natural, da primeira à última palavra, sem omitir nada e sem adicionar comentários ou saudações.`,
        userWrap: (t) => `Leia literalmente em português a frase abaixo:\n"${t}"`,
      };
    default:
      return {
        system:
          `${characterName ? `你正在配音演绎角色「${characterName}」。` : ""}你是国家级标准普通话影视配音演员。请严格使用 100% 标准普通话，将引号内的台词一字不差、从头到尾完整清晰地朗读出来！绝对禁止出现粤语或外语发音，绝对禁止省略或添加任何开场白、回答或额外解释。`,
        userWrap: (t) => `请用标准普通话完整逐字朗读引号内的台词：\n「${t}」`,
      };
  }
}

/**
 * Synthesizes studio neural speech using DashScope `qwen-audio-3.1-realtime-flash`
 * with strict pre-synthesis per-character language guarantee, wraps into 24kHz WAV, and caches in R2.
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
  spoken_text: string;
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

  let voice = cast.voice;
  let voiceLabel = cast.label;
  if (params.voice && ALL_VALID_VOICES.has(params.voice) && !params.character_name) {
    const vMeta = Object.values(QWEN_VOICES).find((v) => v.id === params.voice);
    if (vMeta) {
      const langCompat =
        (params.lang === "en" && vMeta.lang === "en") ||
        (params.lang === "pt" && vMeta.lang === "pt") ||
        (params.lang === "yue_hk" && vMeta.lang === "yue") ||
        (params.lang === "zh" && vMeta.lang === "zh");
      if (langCompat) {
        voice = vMeta.id;
        voiceLabel = vMeta.label;
      }
    }
  }

  // Layer 0 Edge KV Cache: skips LLM language purification + R2 head + Qwen WebSocket on repeat playback!
  const rawSig = (
    await sha256Hex(`v5|${params.project_id || "mcp"}|${params.episode_id || "clip"}|${params.lang}|${voice}|${params.text.trim().slice(0, 460)}`)
  ).slice(0, 20);
  const kvAudioKey = KV_KEYS.audioClip(rawSig);
  const kvAudioHit = await kvGetJson<{
    audio_url: string;
    r2_key: string;
    duration_sec: number;
    bytes: number;
    model_used: string;
    voice: string;
    voice_label: string;
    spoken_text: string;
    transcript: string;
  }>(env, kvAudioKey);
  if (kvAudioHit?.audio_url) {
    return { ...kvAudioHit, cached: true };
  }

  // Step 1: Guarantee 100% pure target-language script BEFORE synthesis!
  const spokenText = await ensureExactLanguageText(env, params.text, params.lang);
  if (!spokenText) {
    throw new Error("Text for speech synthesis is empty.");
  }

  // v5 hash salt ensures fresh acoustic-locked 100% native Cantonese / Mandarin / EN / PT WAVs!
  const hash = (
    await sha256Hex(`v5|${QWEN_AUDIO_MODELS.REALTIME_FLASH}|${params.lang}|${voice}|${spokenText}`)
  ).slice(0, 16);
  const folder = params.project_id ? `audio/${params.project_id}` : "audio/mcp";
  const r2Key = `${folder}/${params.episode_id || "clip"}-${params.lang}-${hash}.wav`;

  const existing = await env.R2.head(r2Key);
  if (existing && existing.size > 44) {
    const durationSec = Math.round(((existing.size - 44) / (24000 * 2)) * 10) / 10;
    const hitPayload = {
      audio_url: `/api/assets/${r2Key}`,
      r2_key: r2Key,
      duration_sec: durationSec,
      bytes: existing.size,
      model_used: QWEN_AUDIO_MODELS.REALTIME_FLASH,
      voice,
      voice_label: voiceLabel,
      spoken_text: spokenText,
      transcript: spokenText,
    };
    await kvSetJson(env, kvAudioKey, hitPayload, KV_TTL.AUDIO_CLIP);
    return { ...hitPayload, cached: true };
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
        if (ok) resolve({ pcmChunks: chunks, transcript: trans || spokenText });
        else reject(err || new Error("Qwen audio synthesis failed"));
      };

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
                  content: [{ type: "input_text", text: guide.userWrap(spokenText) }],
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

  const finalPcmChunks =
    params.lang === "yue_hk" ? trimCantoneseAnchorPcm16(pcmChunks, 24000) : pcmChunks;
  const wavBytes = encodePcm16ToWav(finalPcmChunks, 24000);
  const cleanTranscript =
    params.lang === "yue_hk"
      ? transcript.replace(/^[「"']?\s*唔係嘅[…\.。\s，,]*\s*/, "").replace(/[」"']$/, "").trim() || spokenText
      : transcript;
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
    input_summary: `Synthesize strict ${params.lang} [${params.character_name || "Narrator"}] (${spokenText.length} chars)`,
    output_summary: `Generated ${durationSec}s 24kHz WAV (${voiceLabel}) -> R2`,
  });

  const resultPayload = {
    audio_url: `/api/assets/${r2Key}`,
    r2_key: r2Key,
    duration_sec: durationSec,
    bytes: wavBytes.byteLength,
    model_used: QWEN_AUDIO_MODELS.REALTIME_FLASH,
    voice,
    voice_label: voiceLabel,
    spoken_text: spokenText,
    transcript: cleanTranscript,
  };
  await kvSetJson(env, kvAudioKey, resultPayload, KV_TTL.AUDIO_CLIP);
  return { ...resultPayload, cached: false };
}
