/**
 * @orientcanvas/media-harness — Open-Source Multimedia Agent Harness Core Types (v1.0)
 * Framework-agnostic, zero-dependency TypeScript contracts for multimodal DAG orchestration,
 * closed-loop Critic-Gate-Repair, durable checkpointing, and deterministic MediaTimelineIR compilation.
 */

export type HarnessNodeStatus = "pending" | "running" | "evaluating" | "repairing" | "completed" | "failed" | "skipped";

export type FxLayerType =
  | "rain_ripples"
  | "lantern_volumetrics"
  | "ink_mist"
  | "bamboo_petals"
  | "golden_sparks"
  | "porcelain_shimmer";

export type ShotTransitionType = "ink_wash_wipe" | "gold_dissolve" | "shutter_iris" | "cross_dissolve";

export type ScoreMoodPreset =
  | "rain_harbor_cinematic"
  | "guzheng_chamber"
  | "silk_road_pipa"
  | "bamboo_zen"
  | "silent_voice_only";

export type FoleyBedType = "harbor_rain" | "bamboo_wind" | "temple_chime" | "none";

export interface QualityVerdict {
  passed: boolean;
  score: number; // 0..100
  threshold: number;
  criticModel: string;
  rationale: string;
  repairDirective?: string;
}

export interface CriticRepairAudit {
  nodeId: string;
  attempt: number;
  initialScore: number;
  finalScore: number;
  threshold: number;
  repaired: boolean;
  criticModel: string;
  rationale: string;
  repairDirective?: string;
  durationMs: number;
}

export interface HarnessCheckpoint<TState = Record<string, unknown>> {
  id: string;
  runId: string;
  waveIndex: number;
  completedNodes: string[];
  stateSnapshot: Partial<TState>;
  createdAt: string;
}

export interface HarnessRunMetrics {
  totalNodes: number;
  completedNodes: number;
  parallelWaves: number;
  criticEvaluations: number;
  autoRepairsTriggered: number;
  autoRepairsSucceeded: number;
  avgQualityScore: number;
  totalLatencyMs: number;
}

export interface HarnessRunRecord {
  id: string;
  projectId: string;
  harnessVersion: string;
  pipelineName: string;
  status: "running" | "completed" | "failed";
  currentWave: number;
  metrics: HarnessRunMetrics;
  repairs: CriticRepairAudit[];
  timelineIr?: MediaTimelineIR | null;
  createdAt: string;
  updatedAt: string;
}

export type HarnessEvent =
  | { type: "run:start"; runId: string; pipelineName: string; totalNodes: number; totalWaves: number }
  | { type: "wave:start"; runId: string; waveIndex: number; totalWaves: number; nodeIds: string[]; parallelCount: number }
  | { type: "node:start"; runId: string; nodeId: string; agentRole: string; protocol: "A2A" | "MCP" | "HARNESS"; attempt: number }
  | { type: "node:token"; runId: string; nodeId: string; chars: number; preview: string }
  | { type: "node:eval"; runId: string; nodeId: string; verdict: QualityVerdict }
  | { type: "node:repair"; runId: string; nodeId: string; attempt: number; reason: string; directive: string }
  | { type: "node:complete"; runId: string; nodeId: string; latencyMs: number; modelUsed: string; summary: string; score?: number }
  | { type: "node:error"; runId: string; nodeId: string; error: string; nonFatal: boolean }
  | { type: "checkpoint:saved"; runId: string; checkpointId: string; waveIndex: number; completedCount: number }
  | { type: "timeline:compiled"; runId: string; shotCount: number; durationSec: number; fxCount: number; hotspotsCount: number }
  | { type: "run:complete"; runId: string; metrics: HarnessRunMetrics };

export interface HarnessContext<TState extends Record<string, unknown>> {
  runId: string;
  state: TState;
  emit: (event: HarnessEvent) => void;
  reportToken: (nodeId: string, chars: number, preview: string) => void;
  signal?: AbortSignal;
}

export interface HarnessNodeSpec<TState extends Record<string, unknown>, TOut = unknown> {
  id: string;
  title: string;
  agentRole: string;
  protocol: "A2A" | "MCP" | "HARNESS";
  dependsOn: string[];
  nonFatal?: boolean;
  maxRepairAttempts?: number;
  execute: (ctx: HarnessContext<TState>, repairDirective?: string) => Promise<{ output: TOut; modelUsed: string; summary: string }>;
  /**
   * Optional multimodal Critic Gate. If `verdict.passed === false` and `maxRepairAttempts > 0`,
   * the Harness automatically invokes `execute(ctx, verdict.repairDirective)` to self-heal!
   */
  critic?: (ctx: HarnessContext<TState>, output: TOut) => Promise<QualityVerdict>;
  /**
   * Commit validated (or repaired) output back into shared HarnessState
   */
  commit: (state: TState, output: TOut, verdict?: QualityVerdict) => void;
}

export interface CheckpointStoreAdapter<TState extends Record<string, unknown>> {
  saveRun: (record: HarnessRunRecord) => Promise<void>;
  saveCheckpoint: (checkpoint: HarnessCheckpoint<TState>) => Promise<void>;
  loadLatestCheckpoint?: (runId: string) => Promise<HarnessCheckpoint<TState> | null>;
}

/**
 * Canonical Open-Source MediaTimelineIR v1.0
 * Standardized intermediate representation separating Generative AI Agents from Deterministic 2.5D/WebGL Cinema Rendering.
 */
export interface CameraRigIR {
  preset: "push_in" | "pull_out" | "pan_left" | "pan_right" | "crane_up" | "orbit_breathe";
  startScale: number;
  endScale: number;
  panX: number;
  panY: number;
  swayAmp: number;
  depthParallax: number; // 0.0..1.0 foreground vs background velocity split
  rackFocus: boolean;
}

export interface VideoShotIR {
  shotId: string;
  shotNumber: number;
  sceneHeading: string;
  imageUrl: string;
  videoUrl?: string | null;
  videoModel?: string | null;
  durationSec: number;
  speaker: string;
  subtitleZh: string;
  subtitleYue?: string;
  subtitleEn?: string;
  subtitlePt?: string;
  cameraRig: CameraRigIR;
  fxLayers: FxLayerType[];
  transitionIn: ShotTransitionType;
  colorGrade: {
    tint: string;
    contrast: number;
    vignette: number;
    warmth: number;
  };
  consistencyScore: number;
  visualModel?: string;
}

export interface CulturalHotspotIR {
  id: string;
  shotNumber: number;
  xNorm: number; // 0.15..0.85
  yNorm: number; // 0.2..0.72
  badgeLabel: string;
  titleZh: string;
  primarySource: string;
  factSummary: string;
}

export interface InteractiveChoiceIR {
  id: string;
  label: string;
  culturalTheme: string;
  instruction: string;
}

export interface MediaTimelineIR {
  schema: "orientcanvas.media-timeline/v1";
  compiledAt: string;
  projectId: string;
  episodeId: string;
  titleZh: string;
  titleEn: string;
  ipName: string;
  genre: string;
  canvas: {
    width: number;
    height: number;
    fps: number;
    aspectRatio: "16:9";
  };
  audioMaster: {
    clockMode: "webaudio-hardware-sample-clock";
    sampleRate: 24000;
    scoreMood: ScoreMoodPreset;
    foleyBed: FoleyBedType;
    voiceDuckingDb: number;
    leadInMs: number;
    tailOutMs: number;
  };
  videoTrack: VideoShotIR[];
  interactiveLayer: {
    culturalHotspots: CulturalHotspotIR[];
    storyChoices: InteractiveChoiceIR[];
  };
}
