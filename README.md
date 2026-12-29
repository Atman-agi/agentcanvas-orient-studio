# AgentCanvas · OrientCanvas Studio & `@orientcanvas/media-harness`

> **An Open-Source Multimedia & Video Agent Harness (`@orientcanvas/media-harness`, MIT) powering an End-to-End Chinese Cultural IP Studio, 2.5D Interactive Cinema Engine & Cultural Education Platform.**
>
> - **Live Production**: https://agentcanvas-orient-studio.15188137504.workers.dev
> - **Open-Source Harness SDK**: [`packages/orient-harness/`](./packages/orient-harness) (`MIT License`, zero runtime dependencies)
> - **Deployment Stack**: Next.js App Router (`vinext`) Backend + Pure HTML5/CSS/JS Frontend in a **Single Cloudflare Workers Deployment** (D1 + KV + R2 + Workers AI Paid + DeepSeek Dual-Key + Qwen-Audio 3.1)

---

## Core Technical Innovation: `@orientcanvas/media-harness` (v1.0)

Instead of fragile imperative scripts, OrientCanvas runs on a decoupled, open-source **Multimedia Agent Harness**:

1. **Topological Wave DAG Kernel (`OrientHarnessKernel`)** — Declarative dependency-graph wave scheduler with bounded edge concurrency, abort safety, and typed event streaming (`run:start`, `wave:start`, `node:token`, `node:eval`, `node:repair`, `checkpoint:saved`, `timeline:compiled`).
2. **Closed-Loop Multimodal Critic-Gate-Repair** — Every generative node enforces quantitative quality gates (Script Continuity `>= 85%`, Visual Identity `>= 78%`, Acoustic Language Purity `100%`). Below-threshold outputs automatically trigger targeted self-repair loops rather than cascading errors downstream.
3. **Multi-Reference Visual Identity Binder (16:9 Native HD)** — Injects persisted R2 Character Concept Portraits (`input_image_0`) into `@cf/black-forest-labs/flux-2-klein-9b` (`1280×720` widescreen) and `@cf/leonardo/lucid-origin` (`1280×720`) for pixel-grounded cross-shot visual continuity.
4. **Durable Wave Checkpointer (`D1 + KV`)** — Persists immutable run & wave checkpoints (`harness_runs`, `harness_checkpoints`) after every topological wave for fault-tolerant recovery and auditability.
5. **Canonical `MediaTimelineIR` v1.0 Compiler (`GET /api/projects/:id/timeline`)** — Decouples AI reasoning from multimedia rendering by compiling 2.5D depth-parallax camera rigs, atmospheric particle physics, acoustic score blueprints, hardware-locked voice tracks, cultural knowledge hotspots, and branching story choices into a portable JSON IR.
6. **Acoustic Dialect Lock + PCM16 Trimmer (`Qwen-Audio 3.1`)** — Pre-synthesis character-level language purification + acoustic dialect locking + longest-silence-valley PCM16 trimming guarantees 100% pure native Hong Kong Cantonese, Standard Mandarin, English, and Portuguese across distinct character voices.

## Target Users & Product Experience

- **🎬 Film / Short-Drama & Guoman Global Studios**: 16:9 cinema storyboards, 2.5D animated 720p `.WebM` previews, `.FDX` Final Draft scripts, `.PDF` compliance dossiers, `.CSV` shooting schedules, and 5-market overseas taboo clearance.
- **🏫 Cultural Education & Interactive STEAM Classrooms**: Clickable **Cultural Knowledge Hotspots** grounded in primary classical citations inside the 2.5D cinema player, **Interactive Branching Story Choices** that co-create new episodes live, and native 4-language multi-voice read-alongs.
- **🏛️ Tourism, Museums & Heritage Curators**: Intangible cultural heritage IP activation with Karplus-Strong physical-modeled acoustic soundtracks, `-14dB` automatic voice ducking, multilingual exhibition guides, and B2B licensing/ESG valuation.

## Open Protocols & Endpoints

- `GET /api/harness` — Open-source Harness architecture specification, live D1 runs & checkpoint telemetry
- `GET /api/projects/:id/timeline` — Canonical `MediaTimelineIR` v1.0 JSON (`?download=1` to export)
- `POST /api/mcp` — 9 independently invocable MCP JSON-RPC 2.0 tools
- `GET /.well-known/agent.json` & `POST /api/a2a` — Standard A2A v0.3 Agent Discovery & Task Orchestration
- `GET /api/voice-live` — Full-duplex real-time WebSocket Voice Cultural Director (`qwen-audio-3.1-live`)

## Development & Deployment

```bash
npm install
npm run build
npx wrangler deploy
```
