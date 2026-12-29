import type {
  CameraRigIR,
  CulturalHotspotIR,
  FoleyBedType,
  FxLayerType,
  InteractiveChoiceIR,
  MediaTimelineIR,
  ScoreMoodPreset,
  ShotTransitionType,
  VideoShotIR,
} from "./types";

export interface TimelineCompileInput {
  projectId: string;
  ipName: string;
  titleZh: string;
  titleEn: string;
  genre: string;
  guofengStyle: string;
  episode: {
    id: string;
    title_zh: string;
    title_en: string;
    logline: string;
    scenes: Array<{
      scene_number: number;
      heading: string;
      action: string;
      cultural_elements?: string[];
      dialogues?: Array<{ character: string; line: string; cantonese_alt?: string }>;
    }>;
    cultural_audit?: {
      verified_citations?: Array<{ kb_id: string; title_zh: string; primary_source: string }>;
    };
  };
  shots: Array<{
    id: string;
    shot_number: number;
    scene_heading: string;
    shot_size: string;
    camera_movement: string;
    lighting_mood: string;
    action_zh: string;
    dialogue_zh?: string;
    audio_sfx?: string;
    props_vfx?: string;
    duration_sec: number;
    image_url?: string | null;
    video_url?: string | null;
    video_model?: string | null;
    consistency_score: number;
  }>;
  translations?: Array<{
    target_lang: string;
    translated_script: string;
  }>;
}

function inferCameraRig(movement: string, shotIndex: number): CameraRigIR {
  const m = String(movement || "").toLowerCase();
  if (m.includes("拉") || m.includes("out")) {
    return { preset: "pull_out", startScale: 1.24, endScale: 1.04, panX: 0, panY: -8, swayAmp: 3.5, depthParallax: 0.72, rackFocus: true };
  }
  if (m.includes("摇") || m.includes("搖") || m.includes("移") || m.includes("pan")) {
    const dir = shotIndex % 2 === 0 ? 1 : -1;
    return { preset: dir > 0 ? "pan_right" : "pan_left", startScale: 1.18, endScale: 1.22, panX: dir * 68, panY: 0, swayAmp: 3.0, depthParallax: 0.85, rackFocus: false };
  }
  if (m.includes("升") || m.includes("降") || m.includes("crane") || m.includes("tilt")) {
    return { preset: "crane_up", startScale: 1.16, endScale: 1.24, panX: 12, panY: -44, swayAmp: 2.8, depthParallax: 0.8, rackFocus: true };
  }
  return { preset: "push_in", startScale: 1.04, endScale: 1.22, panX: (shotIndex % 2 === 0 ? 1 : -1) * 18, panY: -10, swayAmp: 3.2, depthParallax: 0.76, rackFocus: shotIndex === 0 };
}

function inferFxLayers(textBlob: string, guofengStyle: string): FxLayerType[] {
  const s = `${textBlob} ${guofengStyle}`.toLowerCase();
  const layers: FxLayerType[] = [];
  if (/雨|港|夜|水|叮叮|rain|harbour|wet|neon/.test(s)) layers.push("rain_ripples");
  if (/灯|燈|烛|燭|戏台|戲台|红船|紅船|lantern|amber|warm/.test(s)) layers.push("lantern_volumetrics");
  if (/竹|花|瓣|春|风|風|petal|bamboo|leaf|blossom/.test(s)) layers.push("bamboo_petals");
  if (/青花|瓷|海|丝路|絲路|porcelain|cobalt|shimmer/.test(s)) layers.push("porcelain_shimmer");
  if (/水墨|山|雾|霧|苏轼|蘇軾|诗|詩|mist|ink|cloud/.test(s)) layers.push("ink_mist");
  if (/金|煌|敦煌|破晓|破曉|晨|gold|spark|dawn/.test(s)) layers.push("golden_sparks");
  if (layers.length === 0) layers.push("ink_mist", "golden_sparks");
  return layers.slice(0, 3);
}

function inferScoreMoodAndFoley(ipName: string, style: string, allText: string): { mood: ScoreMoodPreset; foley: FoleyBedType } {
  const s = `${ipName} ${style} ${allText}`.toLowerCase();
  if (/雨|港|粤剧|粵劇|红船|紅船|叮叮|霓虹|neon/.test(s)) {
    return { mood: "rain_harbor_cinematic", foley: "harbor_rain" };
  }
  if (/青花|澳门|澳門|丝路|絲路|敦煌|西游|西遊|porcelain/.test(s)) {
    return { mood: "silk_road_pipa", foley: "temple_chime" };
  }
  if (/苏轼|蘇軾|竹|诗|詩|水墨|song_ink/.test(s)) {
    return { mood: "bamboo_zen", foley: "bamboo_wind" };
  }
  return { mood: "guzheng_chamber", foley: "temple_chime" };
}

function inferColorGrade(style: string): VideoShotIR["colorGrade"] {
  switch (style) {
    case "song_ink_wash":
      return { tint: "rgba(38, 86, 92, 0.14)", contrast: 1.06, vignette: 0.44, warmth: 0.1 };
    case "dunhuang_mineral":
      return { tint: "rgba(196, 134, 46, 0.15)", contrast: 1.1, vignette: 0.42, warmth: 0.25 };
    case "blue_white_porcelain":
      return { tint: "rgba(26, 72, 146, 0.16)", contrast: 1.08, vignette: 0.4, warmth: -0.05 };
    case "gongbi_gold_jade":
      return { tint: "rgba(168, 128, 52, 0.13)", contrast: 1.07, vignette: 0.38, warmth: 0.2 };
    default:
      return { tint: "rgba(184, 58, 42, 0.13)", contrast: 1.1, vignette: 0.48, warmth: 0.18 };
  }
}

/**
 * Deterministic Compiler: Project Artifacts -> Standardized Open-Source MediaTimelineIR v1.0
 */
export function compileMediaTimelineIR(input: TimelineCompileInput): MediaTimelineIR {
  const allDialogues = (input.episode.scenes || []).flatMap((sc) => sc.dialogues || []);
  const enLines = String(input.translations?.find((t) => t.target_lang === "en")?.translated_script || "")
    .split(/\n+/)
    .map((l) => l.replace(/^[#>*\-\s]+/, "").trim())
    .filter((l) => l.length > 14);
  const ptLines = String(input.translations?.find((t) => t.target_lang === "pt")?.translated_script || "")
    .split(/\n+/)
    .map((l) => l.replace(/^[#>*\-\s]+/, "").trim())
    .filter((l) => l.length > 14);

  const transitions: ShotTransitionType[] = ["ink_wash_wipe", "gold_dissolve", "shutter_iris", "ink_wash_wipe"];
  const grade = inferColorGrade(input.guofengStyle);

  const videoTrack: VideoShotIR[] = input.shots
    .filter((s) => Boolean(s.image_url))
    .map((sh, i) => {
      const dlg = allDialogues[i] || allDialogues[i % Math.max(1, allDialogues.length)];
      const cleanShotDlg =
        sh.dialogue_zh && !sh.dialogue_zh.includes("无对白") && !sh.dialogue_zh.includes("無對白") ? sh.dialogue_zh : "";
      const subZh = cleanShotDlg || dlg?.line || sh.action_zh;
      const subYue = dlg?.cantonese_alt || subZh;
      return {
        shotId: sh.id,
        shotNumber: sh.shot_number || i + 1,
        sceneHeading: sh.scene_heading,
        imageUrl: sh.image_url || "",
        videoUrl: sh.video_url || null,
        videoModel: sh.video_model || null,
        durationSec: Math.max(4, Number(sh.duration_sec) || 6),
        speaker: dlg?.character || "",
        subtitleZh: subZh,
        subtitleYue: subYue,
        subtitleEn: enLines[i] || subZh,
        subtitlePt: ptLines[i] || subZh,
        cameraRig: inferCameraRig(sh.camera_movement, i),
        fxLayers: inferFxLayers(`${sh.scene_heading} ${sh.action_zh} ${sh.lighting_mood} ${sh.props_vfx || ""}`, input.guofengStyle),
        transitionIn: transitions[i % transitions.length],
        colorGrade: grade,
        consistencyScore: Math.round(sh.consistency_score || 90),
      };
    });

  const combinedText = `${input.episode.logline} ${input.shots.map((s) => `${s.scene_heading} ${s.action_zh}`).join(" ")}`;
  const { mood, foley } = inferScoreMoodAndFoley(input.ipName, input.guofengStyle, combinedText);

  // Compile interactive educational Cultural Hotspots tied to verified D1 cultural_kb citations!
  const cites = input.episode.cultural_audit?.verified_citations || [];
  const pinCoords: Array<[number, number]> = [
    [0.24, 0.34],
    [0.74, 0.32],
    [0.3, 0.44],
    [0.7, 0.42],
  ];
  const culturalHotspots: CulturalHotspotIR[] = videoTrack.map((sh, idx) => {
    const cite = cites[idx % Math.max(1, cites.length)];
    const [xNorm, yNorm] = pinCoords[idx % pinCoords.length];
    return {
      id: `hs-${sh.shotNumber}`,
      shotNumber: sh.shotNumber,
      xNorm,
      yNorm,
      badgeLabel: cite ? `典籍考证 · ${cite.title_zh.slice(0, 12)}` : `非遗赏析 · 镜头 0${sh.shotNumber}`,
      titleZh: cite?.title_zh || `${input.ipName} · ${sh.sceneHeading}`,
      primarySource: cite?.primary_source || "中华文化典籍知识库 · 东方故事工坊考证归档",
      factSummary: cite
        ? `本镜画面与对白严格溯源《${cite.primary_source}》，在当代叙事中保留「${input.ipName}」的真实历史风貌与东方美学规制。`
        : `${sh.sceneHeading}：融合东方留白构图与非遗技艺细节，适合课堂文化解读与国际传播导览。`,
    };
  });

  // Compile climax Interactive Story Choices for education & interactive cinema viewers!
  const storyChoices: InteractiveChoiceIR[] = [
    {
      id: "choice-heritage",
      label: "🏮 坚守古法原韵 · 还原百年非遗仪式",
      culturalTheme: "传统守艺线",
      instruction: `互动抉择【坚守古法线】：在《${input.titleZh}》续集中，主角决定以最原汁原味的古老规制与百年技艺登台，加入更深厚的典籍考证细节与师徒薪火相传高潮。`,
    },
    {
      id: "choice-fusion",
      label: "✨ 跨界东方新浪潮 · 融汇数字光影舞台",
      culturalTheme: "创新破圈线",
      instruction: `互动抉择【创新破圈线】：在《${input.titleZh}》续集中，主角将「${input.ipName}」传统灵魂与当代沉浸光影舞台、国际年轻受众语境深度融合，引爆海内外跨文明共鸣。`,
    },
    {
      id: "choice-education",
      label: "📚 青年共创视角 · 开启双语非遗探索课堂",
      culturalTheme: "教育传承线",
      instruction: `互动抉择【教育传承线】：以大湾区中学生与海外青年视角切入《${input.titleZh}》续集，通过解开古老信物背后的文化密码，在趣味互动中完成中华文化跨代传播。`,
    },
  ];

  return {
    schema: "orientcanvas.media-timeline/v1",
    compiledAt: new Date().toISOString(),
    projectId: input.projectId,
    episodeId: input.episode.id,
    titleZh: input.titleZh,
    titleEn: input.titleEn,
    ipName: input.ipName,
    genre: input.genre,
    canvas: {
      width: 1280,
      height: 720,
      fps: 30,
      aspectRatio: "16:9",
    },
    audioMaster: {
      clockMode: "webaudio-hardware-sample-clock",
      sampleRate: 24000,
      scoreMood: mood,
      foleyBed: foley,
      voiceDuckingDb: -14,
      leadInMs: 260,
      tailOutMs: 520,
    },
    videoTrack,
    interactiveLayer: {
      culturalHotspots,
      storyChoices,
    },
  };
}
