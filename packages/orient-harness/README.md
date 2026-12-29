# `@orientcanvas/media-harness` — Open-Source Multimedia & Video Agent Harness

> **The Model is the Engine; the Harness is the Studio.**  
> A zero-dependency, MIT-licensed TypeScript Multimedia Agent Harness built for Edge & Cloud runtimes (Cloudflare Workers, Node.js, Bun, Deno).

## Why a Multimedia Agent Harness (Not Just a Workflow)?

| Capability | Naive LLM Workflow | `@orientcanvas/media-harness` v1.0 |
| --- | --- | --- |
| **Execution Topology** | Hardcoded sequential `await` steps | Declarative **Topological Wave DAG Kernel** with bounded edge concurrency |
| **Quality Assurance** | Blindly passes hallucinated/off-model outputs downstream | **Closed-Loop Multimodal Critic-Gate-Repair** (auto-diagnoses & regenerates below-threshold script/visual/audio nodes) |
| **Cross-Shot Visual Continuity** | Text-only prompt repetition | **Multi-Reference Visual Identity Binder** (`FLUX.2 input_image_0` character portrait conditioning + native 16:9 widescreen) |
| **Fault Tolerance** | Lost state on timeout | **Durable Wave Checkpointer** (D1/KV snapshots per wave + replayable audit runs) |
| **Video & Audio Rendering** | Ad-hoc slideshow with desynced audio | **Canonical `MediaTimelineIR` v1.0** -> 2.5D Depth-Parallax Canvas Engine + Karplus-Strong Acoustic Score + Hardware `audioCtx.currentTime` Lock |
| **Interactivity** | Passive static MP4 | Embedded **Cultural Hotspots** & **Branching Story Choice Nodes** inside Timeline IR |

## Architecture

```mermaid
flowchart LR
  Input["User Creative Brief"] --> Kernel["OrientHarnessKernel (Wave DAG)"]
  Kernel --> W1["Wave 1: Worldview + Cultural KB"]
  W1 --> CP1[("Checkpoint W1")]
  CP1 --> W2["Wave 2: Story Writer + Character Portrait"]
  W2 --> Critic1{"Continuity Critic >= 85%"}
  Critic1 -- "Fail: Auto-Repair" --> W2
  Critic1 -- "Pass" --> W3["Wave 3 (Parallel): Storyboard + 4-Lang Translator + Compliance + Commercial"]
  W3 --> W4["Wave 4: Visual Identity Binder (FLUX.2 Ref / Lucid 16:9)"]
  W4 --> Critic2{"Vision DNA Critic >= 78%"}
  Critic2 -- "Fail: Targeted Re-Render" --> W4
  Critic2 -- "Pass" --> Compiler["MediaTimelineIR v1.0 Compiler"]
  Compiler --> Cinema["2.5D Parallax Cinema + Acoustic Score + Interactive Theater"]
```

## Quickstart

```ts
import { OrientHarnessKernel, compileMediaTimelineIR } from "@orientcanvas/media-harness";

const kernel = new OrientHarnessKernel<MyStudioState>();
const { state, record, timelineIr } = await kernel.run({
  runId: "hrun-001",
  projectId: "prj-redboat",
  pipelineName: "cultural-ip-cinema-v1",
  initialState,
  maxConcurrency: 3,
  checkpointStore: myD1CheckpointAdapter,
  nodes: [worldviewNode, kbNode, scriptNode, storyboardNode, visualIdentityNode],
  compileTimeline: (s) => compileMediaTimelineIR({ ...s }),
  onEvent: (ev) => console.log(ev.type),
});
```

## License

MIT © AgentCanvas · OrientCanvas Studio
