export * from "./types";
export * from "./kernel";
export * from "./timeline-compiler";

export const ORIENT_HARNESS_ARCHITECTURE = {
  package: "@orientcanvas/media-harness",
  version: "1.0.0",
  license: "MIT",
  tagline: "Open-Source Declarative Multimedia & Video Agent Harness for Edge & Cloud Runtimes",
  primitives: [
    {
      id: "dag_kernel",
      name: "Topological Wave DAG Kernel",
      description: "Resolves declarative agent dependency graphs into parallel waves with bounded edge concurrency, abort propagation, and typed event streaming.",
    },
    {
      id: "critic_repair",
      name: "Closed-Loop Multimodal Critic-Gate-Repair",
      description: "Every script, visual shot, and voice clip passes a strict quantitative quality gate (Continuity >= 85%, Visual Identity >= 78%, Acoustic Purity 100%). Below-threshold outputs trigger targeted auto-repair directives.",
    },
    {
      id: "visual_identity_binder",
      name: "Multi-Reference Visual Identity Binder (FLUX.2 / Lucid 16:9)",
      description: "Generates high-resolution character concept sheets first, then injects actual portrait binary references (input_image_0) into 16:9 widescreen storyboard diffusion for pixel-grounded cross-shot continuity.",
    },
    {
      id: "durable_checkpointer",
      name: "Durable Wave Checkpointer & Replay",
      description: "Persists immutable state snapshots into D1/KV after every topological wave for fault-tolerant recovery, auditability, and deterministic replay.",
    },
    {
      id: "timeline_ir",
      name: "Canonical MediaTimelineIR v1.0 Compiler",
      description: "Decouples AI agent reasoning from multimedia rendering by compiling 2.5D depth-parallax camera rigs, atmospheric particle physics, acoustic score blueprints, hardware-locked voice tracks, and interactive hotspots into a portable JSON IR.",
    },
    {
      id: "protocol_bridge",
      name: "Native MCP + A2A + Acoustic DSP Bridge",
      description: "Exposes every harness node as a modular MCP tool and A2A agent card while applying server-side acoustic dialect locking and PCM16 silence trimming for 100% language-pure speech.",
    },
  ],
} as const;
