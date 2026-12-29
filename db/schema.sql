-- AgentCanvas · 東方故事工坊 (OrientCanvas Studio)
-- Cloudflare D1 Schema for Hong Kong AI Agent Challenge (Scenario 14)

CREATE TABLE IF NOT EXISTS ip_worldviews (
  id TEXT PRIMARY KEY,
  name_zh TEXT NOT NULL,
  name_en TEXT NOT NULL,
  category TEXT NOT NULL,
  ip_license_type TEXT NOT NULL,
  license_notes TEXT NOT NULL,
  era_setting TEXT NOT NULL,
  spiritual_core TEXT NOT NULL,
  world_rules_json TEXT NOT NULL,
  characters_json TEXT NOT NULL,
  guofeng_style_guide TEXT NOT NULL,
  hk_gba_bridge TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS cultural_kb (
  id TEXT PRIMARY KEY,
  ip_ref TEXT NOT NULL,
  category TEXT NOT NULL,
  title_zh TEXT NOT NULL,
  title_en TEXT NOT NULL,
  fact_summary TEXT NOT NULL,
  primary_source TEXT NOT NULL,
  controversial_notes TEXT,
  allusion_zh TEXT,
  allusion_en TEXT,
  allusion_pt TEXT,
  keywords TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  ip_id TEXT NOT NULL,
  ip_name TEXT NOT NULL,
  title_zh TEXT NOT NULL,
  title_en TEXT NOT NULL,
  genre TEXT NOT NULL,
  audience TEXT NOT NULL,
  target_market TEXT NOT NULL,
  narrative_mode TEXT NOT NULL,
  guofeng_style TEXT NOT NULL,
  status TEXT NOT NULL,
  worldview_snapshot_json TEXT NOT NULL,
  consistency_score REAL DEFAULT 0,
  safety_score REAL DEFAULT 0,
  cultural_accuracy_score REAL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS episodes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_num INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  genre TEXT NOT NULL,
  title_zh TEXT NOT NULL,
  title_en TEXT NOT NULL,
  logline TEXT NOT NULL,
  script_json TEXT NOT NULL,
  script_markdown TEXT NOT NULL,
  co_creation_instruction TEXT,
  continuity_check_json TEXT NOT NULL,
  cultural_audit_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS storyboard_shots (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_id TEXT NOT NULL,
  shot_number INTEGER NOT NULL,
  scene_heading TEXT NOT NULL,
  shot_size TEXT NOT NULL,
  camera_angle TEXT NOT NULL,
  camera_movement TEXT NOT NULL,
  lighting_mood TEXT NOT NULL,
  composition_notes TEXT NOT NULL,
  visual_prompt_en TEXT NOT NULL,
  action_zh TEXT NOT NULL,
  dialogue_zh TEXT,
  audio_sfx TEXT NOT NULL,
  duration_sec INTEGER NOT NULL DEFAULT 6,
  props_vfx TEXT,
  r2_image_key TEXT,
  r2_video_key TEXT,
  video_model TEXT,
  consistency_score REAL DEFAULT 0,
  consistency_notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS translations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_id TEXT NOT NULL,
  target_lang TEXT NOT NULL,
  target_market TEXT NOT NULL,
  translated_title TEXT NOT NULL,
  translated_script TEXT NOT NULL,
  allusions_json TEXT NOT NULL,
  adaptation_notes_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS compliance_reports (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_id TEXT NOT NULL,
  ip_classification TEXT NOT NULL,
  llama_guard_safe INTEGER NOT NULL,
  llama_guard_raw TEXT NOT NULL,
  overall_risk_level TEXT NOT NULL,
  taboo_matrix_json TEXT NOT NULL,
  licensing_report_json TEXT NOT NULL,
  provenance_sha256 TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS character_memory (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  character_name TEXT NOT NULL,
  visual_dna_json TEXT NOT NULL,
  plot_state_json TEXT NOT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS agent_traces (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  protocol TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  status TEXT NOT NULL,
  latency_ms INTEGER NOT NULL,
  model_used TEXT,
  input_summary TEXT,
  output_summary TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_episodes_project ON episodes(project_id, episode_num);
CREATE INDEX IF NOT EXISTS idx_shots_episode ON storyboard_shots(episode_id, shot_number);
CREATE INDEX IF NOT EXISTS idx_translations_episode ON translations(episode_id, target_lang);
CREATE INDEX IF NOT EXISTS idx_traces_project ON agent_traces(project_id, created_at);
CREATE INDEX IF NOT EXISTS idx_kb_ip ON cultural_kb(ip_ref, category);

CREATE TABLE IF NOT EXISTS commercial_reports (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_id TEXT NOT NULL,
  report_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_commercial_project ON commercial_reports(project_id, created_at);

CREATE TABLE IF NOT EXISTS harness_runs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  harness_version TEXT NOT NULL,
  pipeline_name TEXT NOT NULL,
  status TEXT NOT NULL,
  current_wave INTEGER NOT NULL DEFAULT 0,
  metrics_json TEXT NOT NULL,
  repairs_json TEXT NOT NULL,
  timeline_ir_json TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_harness_runs_project ON harness_runs(project_id, created_at);

CREATE TABLE IF NOT EXISTS harness_checkpoints (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  wave_index INTEGER NOT NULL,
  completed_nodes_json TEXT NOT NULL,
  state_snapshot_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_harness_cp_run ON harness_checkpoints(run_id, wave_index);

CREATE TABLE IF NOT EXISTS presentation_decks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_id TEXT NOT NULL,
  deck_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_decks_project ON presentation_decks(project_id, episode_id);
