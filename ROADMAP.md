# llm-orchestrator — Project Roadmap

## Vision

llm-orchestrator is a **controlled, auditable alternative to autonomous AI agents**.

It enables teams to use local or self-hosted LLMs to plan and execute real code changes, with **explicit human approval, strict context control, and full auditability**.

The system optimizes for **correctness, safety, and trust** — not raw speed.

---

## Core Principles

- **Human-in-the-loop by default**
- **Filesystem as the source of truth**
- **No silent failures**
- **No guessing when context is missing**
- **No autonomous background loops**
- **Deterministic, reproducible runs**

---

## MVP Definition (The “30%”)

The MVP is successful if teams can trust AI-generated changes.

This is achieved by three pillars:

1. **Approval Loop**
   - plan -> approve -> patch -> approve
2. **Context Control**
   - explicit allowlist -> indexing -> verification
3. **Audit Trail**
   - who did what, when, why, and with which inputs

Everything else is secondary.

---

## Milestones

### M0 — Repo & Release Discipline ✅
**Goal:** Reproducible, inspectable runs

- Versioned packs
- Run manifests
- Environment doctor
- Changelog and tagging

**Status:** Complete

---

### M1 — Dogfood Stability & Guardrails
**Goal:** Impossible to do the wrong thing silently

Focus:
- Patch-only execution
- Diff validation & normalization
- Context completeness checks
- Task preflight validation
- Explicit failure modes

**Exit Criteria:**
- ≥10 real tasks executed end-to-end (including on this repo)
- Zero manual patch editing
- All failures are explicit and actionable

**Status:** In Progress

---

### M2 — Workflow Ergonomics (Safe Automation)
**Goal:** Make correct workflows comfortable without weakening safety

Focus:
- Clear status and blocked-state explanations
- Markdown summaries for human review
- `run-next` helper (no auto-approval)
- Context indexing helper (`index-project`)
- Better CLI error messages

**Explicit Non-Goals:**
- No background execution
- No auto-approval
- No autonomy

---

### M3 — Distribution & Installation
**Goal:** Easy, offline-friendly installation

Focus:
- Single-binary packaging
- No Node.js required for end users
- Offline install documentation

---

### M4 — VS Code Extension (Local-only)
**Goal:** Visual control plane over the CLI

Focus:
- Run visibility
- Patch review & apply
- Context inspection
- Approval actions

**Hard Rule:**
- Extension never calls models directly
- CLI remains the single source of truth

---

### M5 — Provider & Platform Hardening
**Goal:** Operational robustness

Focus:
- Provider interchangeability
- Sanity checks
- Better diagnostics
- Environment validation

---

## Out of Scope (By Design)

These are intentionally *not* part of this project:

- Autonomous agents
- Self-triggering background loops
- Auto-approval based on heuristics
- Cloud dependency by default
- Hidden state or in-memory-only decisions

---

## How to Contribute

- Start with M1 issues
- Favor correctness over convenience
- Never weaken existing guardrails
- All automation must remain explainable and interruptible