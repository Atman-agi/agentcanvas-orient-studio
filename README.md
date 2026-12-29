# AgentCanvas · 東方故事工坊 (OrientCanvas Studio)

> **Hong Kong AI Agent Challenge 2026 (「智賦香江」AI 智能體應用大賽)**
> - **Track**: Assigned Challenge — Education & Cultural Creativity (教育與文化創意 · 場景 14：中華文化 IP 故事創作)
> - **Team**: `AgentCanvas` (`AC-EC-1075`)
> - **Architecture**: Next.js App Router (`vinext`) Backend + Pure HTML5/CSS/JS Frontend in a **Single Cloudflare Workers Deployment** (D1 + KV + R2 + Workers AI)

## Core Capabilities (100% Scenario 14 Coverage)

1. **7 Independently Invocable MCP Tools (`POST /api/mcp`, JSON-RPC 2.0)** & **A2A Protocol (`GET /.well-known/agent.json`, `POST /api/a2a`)**:
   - `ip_worldview_manager` — IP Worldview Bible management & Character Visual DNA locking across 12 canonical Chinese/HK/GBA IPs + dynamic synthesis for any custom IP.
   - `cultural_kb_verifier` — Chinese Cultural Knowledge Base MCP stored in Cloudflare D1 + live `@cf/baai/bge-m3` semantic verification with primary-source citations & scholarly controversy flags.
   - `story_genre_engine` — Multi-genre generation (`short_drama`, `children_story`, `short_video`, `podcast`, `comic`), multi-round co-creation, cross-episode long-term character memory, and Hong Kong/GBA narrative support.
   - `script_storyboard_director` — Executable production storyboards with shot size, angle, camera movement, lighting, audio/SFX, props/VFX, and DNA-locked visual prompts.
   - `guofeng_visual_studio` — Real Guofeng artwork synthesis via Workers AI `@cf/black-forest-labs/flux-1-schnell`, persisted to Cloudflare R2, with cross-scene character consistency evaluation (≥75% mandate).
   - `cultural_translator` — Multilingual cultural translation (`en` English, `pt` Portuguese, `yue_hk` Hong Kong Cantonese) with Cultural Allusion Annotations & target-market adaptation notes.
   - `compliance_ip_auditor` — Three-layer safety & compliance engine: Deterministic Prompt-Injection/PII Firewall + `@cf/meta/llama-guard-3-8b` + Public Domain / Licensed / Original IP classification (HK Copyright Ordinance Cap. 528) + 5-Market Cultural Taboo Matrix + SHA-256 Provenance Certificate.
2. **Real Industry-Standard Exports (Archived to Cloudflare R2)**:
   - Final Draft 12 Screenplay (`.fdx`)
   - Bilingual Production & Compliance Dossier (`.pdf`)
   - Production Shooting Schedule (`.csv`, UTF-8 BOM Excel-ready)
   - Offline Interactive Pitch & Multilingual Audio Showcase (`.html`)
   - NetDragon Muyu/Yanle Reusable Digital IP Asset Bundle (`.json`)

## Development & Deployment

```bash
npm install
npm run build
npm run deploy
```

Connected via **GitHub → Cloudflare Workers Builds** for automated CI/CD deployment.
