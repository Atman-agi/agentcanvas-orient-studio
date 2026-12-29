export interface EnvBindings {
  DB: D1Database;
  KV: KVNamespace;
  R2: R2Bucket;
  AI: Ai;
  ASSETS: Fetcher;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_API_KEY_2?: string;
  DEEPSEEK_BASE_URL?: string;
  DEEPSEEK_MODEL?: string;
  BACKUP_LLM_API_KEY?: string;
  BACKUP_LLM_BASE_URL?: string;
  BACKUP_LLM_MODEL?: string;
  QWEN_API_KEY?: string;
  APP_NAME?: string;
  APP_EDITION?: string;
  APP_TAGLINE?: string;
}

export type IPCategory =
  | "classic_literature"
  | "historical_figure"
  | "ich_folk"
  | "hk_local"
  | "gba_heritage"
  | "custom";

export type IPLicenseType = "public_domain" | "licensed" | "original";

export type StoryGenre =
  | "short_drama"
  | "children_story"
  | "short_video"
  | "podcast"
  | "comic";

export type TargetMarket =
  | "hk_gba"
  | "north_america"
  | "europe"
  | "southeast_asia"
  | "lusophone";

export type NarrativeMode =
  | "mandarin_standard"
  | "hk_cantonese_gba"
  | "bilingual_global";

export type GuofengStyle =
  | "song_ink_wash"
  | "dunhuang_mineral"
  | "lingnan_neon_guofeng"
  | "gongbi_gold_jade"
  | "blue_white_porcelain";

export interface CharacterProfile {
  name: string;
  role: string;
  visual_dna: string;
  personality: string;
  speech_style: string;
}

export interface WorldRules {
  cosmology: string;
  aesthetic_palette: string[];
  taboo_redlines: string[];
}

export interface IPWorldview {
  id: string;
  name_zh: string;
  name_en: string;
  category: IPCategory;
  ip_license_type: IPLicenseType;
  license_notes: string;
  era_setting: string;
  spiritual_core: string;
  world_rules: WorldRules;
  characters: CharacterProfile[];
  guofeng_style_guide: string;
  hk_gba_bridge: string;
  created_at?: string;
}

export interface CulturalKBEntry {
  id: string;
  ip_ref: string;
  category: string;
  title_zh: string;
  title_en: string;
  fact_summary: string;
  primary_source: string;
  controversial_notes: string | null;
  allusion_zh: string | null;
  allusion_en: string | null;
  allusion_pt: string | null;
  keywords: string;
  semantic_score?: number;
}

export interface ScriptScene {
  scene_number: number;
  heading: string;
  location: string;
  time_of_day: string;
  action: string;
  dialogues: Array<{
    character: string;
    parenthetical?: string;
    line: string;
    cantonese_alt?: string;
  }>;
  cultural_elements: string[];
  pacing_note?: string;
}

export interface ContinuityCheckResult {
  passed: boolean;
  score: number;
  checked_characters: string[];
  worldview_alignment: string;
  plot_threads_preserved: string[];
  warnings: string[];
}

export interface CulturalAuditResult {
  accuracy_score: number;
  verified_citations: Array<{
    kb_id: string;
    title_zh: string;
    primary_source: string;
    semantic_score: number;
    controversial_notes?: string | null;
  }>;
  controversial_flags: Array<{
    topic: string;
    source_note: string;
    handling_advice: string;
  }>;
  unverified_creative_elements: string[];
}

export interface EpisodeRecord {
  id: string;
  project_id: string;
  episode_num: number;
  version: number;
  genre: StoryGenre;
  title_zh: string;
  title_en: string;
  logline: string;
  scenes: ScriptScene[];
  script_markdown: string;
  co_creation_instruction?: string | null;
  continuity_check: ContinuityCheckResult;
  cultural_audit: CulturalAuditResult;
  created_at?: string;
}

export interface StoryboardShot {
  id: string;
  project_id: string;
  episode_id: string;
  shot_number: number;
  scene_heading: string;
  shot_size: string;
  camera_angle: string;
  camera_movement: string;
  lighting_mood: string;
  composition_notes: string;
  visual_prompt_en: string;
  action_zh: string;
  dialogue_zh: string;
  audio_sfx: string;
  duration_sec: number;
  props_vfx: string;
  r2_image_key?: string | null;
  image_url?: string | null;
  r2_video_key?: string | null;
  video_url?: string | null;
  video_model?: string | null;
  consistency_score: number;
  consistency_notes?: string | null;
}

export interface PresentationSlide {
  slide_number: number;
  layout:
    | "cover"
    | "two_col"
    | "characters"
    | "citations"
    | "script_arc"
    | "storyboard_gallery"
    | "multilingual"
    | "compliance"
    | "commercial"
    | "harness_arch"
    | "interactive_qa";
  kicker: string;
  title: string;
  subtitle: string;
  theme: "dark" | "paper";
  hero_image?: string | null;
  bullets?: Array<{ heading: string; detail: string; metric?: string }>;
  quotes?: Array<{ speaker: string; zh: string; alt?: string }>;
  cards?: Array<{
    badge?: string;
    title: string;
    subtitle?: string;
    body: string;
    image_url?: string | null;
    video_url?: string | null;
    meta?: string;
  }>;
  table?: { headers: string[]; rows: string[][] };
  palette?: string[];
  speaker_notes: string;
}

export interface PresentationDeck {
  id: string;
  project_id: string;
  episode_id: string;
  title_zh: string;
  title_en: string;
  total_slides: number;
  generated_by: string;
  slides: PresentationSlide[];
  created_at: string;
}

export interface CulturalAllusion {
  term_zh: string;
  translation: string;
  strategy: "literal_plus_note" | "cultural_adaptation" | "transliteration_plus_gloss";
  origin_story: string;
  target_audience_note: string;
}

export interface TranslationRecord {
  id: string;
  project_id: string;
  episode_id: string;
  target_lang: "en" | "pt" | "yue_hk";
  target_market: TargetMarket;
  translated_title: string;
  translated_script: string;
  allusions: CulturalAllusion[];
  adaptation_notes: {
    market_positioning: string;
    tone_adjustments: string[];
    hk_gba_bridge_highlights: string;
  };
  created_at?: string;
}

export interface TabooCheckItem {
  market: string;
  status: "PASS" | "ADVISORY" | "REVIEW_REQUIRED";
  findings: string;
  mitigation: string;
}

export interface ComplianceReport {
  id: string;
  project_id: string;
  episode_id: string;
  ip_classification: IPLicenseType;
  llama_guard_safe: boolean;
  llama_guard_raw: string;
  overall_risk_level: "LOW" | "MEDIUM" | "HIGH";
  taboo_matrix: TabooCheckItem[];
  licensing_report: {
    classification_label: string;
    legal_basis: string;
    commercial_rights_summary: string;
    attribution_requirements: string[];
    derivative_risk_controls: string[];
    hong_kong_cap528_notes: string;
  };
  provenance_sha256: string;
  created_at?: string;
}

export interface CommercialReport {
  id: string;
  project_id: string;
  episode_id: string;
  commercial_readiness_score: number;
  executive_pitch: string;
  cost_efficiency: {
    traditional_cost_hkd: string;
    traditional_timeline: string;
    agentcanvas_cost_hkd: string;
    agentcanvas_timeline: string;
    cost_reduction_pct: string;
    speedup_multiplier: string;
  };
  distribution_channels: Array<{
    platform: string;
    region: string;
    recommended_format: string;
    hook_title: string;
    hashtags: string[];
    monetization_model: string;
    fit_score: number;
  }>;
  licensing_tiers: Array<{
    tier_name: string;
    target_buyers: string;
    deliverables: string;
    estimated_value_hkd: string;
  }>;
  esg_social_impact: {
    heritage_preservation: string;
    cultural_inclusivity: string;
    youth_education_value: string;
    sdg_alignment: string[];
  };
  created_at?: string;
}

export interface ProjectSummary {
  id: string;
  ip_id: string;
  ip_name: string;
  title_zh: string;
  title_en: string;
  genre: StoryGenre;
  audience: string;
  target_market: TargetMarket;
  narrative_mode: NarrativeMode;
  guofeng_style: GuofengStyle;
  status: string;
  worldview_snapshot: IPWorldview;
  consistency_score: number;
  safety_score: number;
  cultural_accuracy_score: number;
  created_at?: string;
  updated_at?: string;
}

export interface AgentTraceStep {
  id: string;
  project_id?: string | null;
  protocol: "a2a" | "mcp" | "workflow";
  agent_name: string;
  tool_name: string;
  status: "success" | "warning" | "error";
  latency_ms: number;
  model_used?: string | null;
  input_summary?: string | null;
  output_summary?: string | null;
  created_at?: string;
}
