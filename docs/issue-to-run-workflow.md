# Issue - Orchestrator Run Workflow

## Controlled AI-Assisted Bug Fixing

This document describes how llm-orchestrator is used to process **customer-reported issues** into **auditable, safe, AI-assisted code changes**.

The goal is not speed — it is **trust, correctness, and reproducibility**.

## Why This Workflow Exists

Traditional AI-assisted coding tools optimize for fast edits.
This breaks down when:

- bugs affect production systems
- multiple engineers are involved
- changes must be reviewed, explained, and audited
- responsibility and traceability matter

llm-orchestrator formalizes bug fixing as a **controlled engineering process**, not an autonomous action.

## Core Guarantees

This workflow guarantees that:

- No AI-generated code is applied without human approval
- All context used by models is explicit and inspectable
- Every decision is recorded on disk
- Fixes are reproducible from a run manifest
- Failures are explicit and actionable

## High-Level Flow

```mermaid
flowchart TD
    A[Customer Issue] --> B[AI-Assisted Issue Normalization<br/>draft only]
    B --> C[Human-Approved Normalized Spec]
    C --> D[llm-orchestrator Run]
    D --> E[Plan approved]
    E --> F[Patch approved]
    F --> G[Fix applied]
```

# Step-by-Step Workflow


## 1. Customer Creates an Issue

The customer reports a problem via GitHub Issues (or another tracker).

**Typical inputs:**
- Symptoms
- Error messages
- Reproduction steps (often incomplete)
- Environment details (often partial)

No AI involvement at this stage.

## 2. AI-Assisted Issue Normalization (Draft Only)

Customer issues are often ambiguous or incomplete.
Before involving planning or execution models, the issue is **normalized**.

### Purpose

AI is used to **analyze and draft**, not to decide.

This step exists to:
- clarify ambiguity
- surface missing information
- suggest scope boundaries
- prepare a **reviewable draft specification**

### What AI May Do

AI may:
- analyze the issue text
- inspect provided context files (read-only)
- identify likely affected areas in the codebase
- propose constraints and assumptions
- generate a structured draft spec

### What AI Must NOT Do

AI must not:
- approve scope
- decide priorities
- expand requirements
- remove constraints
- trigger planning or execution
- modify source code

### Output

This step produces:

`runs/<run_id>/spec.draft.md`

This file is **explicitly marked as a draft** and is not executable.

## 3. Draft Spec Format (`spec.draft.md`)

```md
# DRAFT — Issue Normalization (AI-Assisted)

⚠️ This document was generated with AI assistance.
It MUST be reviewed and approved by a human before use.

## Source Issue
- Tracker: GitHub
- Issue ID / URL:
- Reported by:
- Date:

## Problem Summary (Draft)
Concise restatement of the problem in engineering terms.

## Observed Behavior
What the system currently does.

## Expected Behavior
What the system should do instead.

## Reproduction Notes
- Known reproduction steps
- Unknown or unclear steps (explicitly listed)

## Suspected Scope (Draft)
Likely affected areas (files / modules), based on analysis.
This is a hypothesis, not a decision.

## Constraints (Draft)
Suggested constraints, for human review:
- Allowed directories (e.g. src/)
- Dependency policy
- Non-goals

## Open Questions
Explicit list of missing or unclear information.
```

## 4. Human Review & Normalization (Mandatory)

A human maintainer reviews `spec.draft.md` and produces the authoritative spec.

**Required Actions:**
- Verify the problem statement
- Decide final scope
- Confirm or modify constraints
- Remove speculation
- Resolve or acknowledge open questions

**Result:**

The maintainer produces:

`runs/<run_id>/spec.md`

Only `spec.md` is considered executable input for llm-orchestrator.

## 5. Human Normalization Checklist

Before approving `spec.md`, the maintainer must confirm:

**Problem Definition:**
- The problem is clearly stated
- Expected behavior is unambiguous
- Success criteria are explicit

**Scope & Safety:**
- Scope is intentionally limited
- No speculative requirements remain
- All changes are restricted to src/
- No runtime artifacts are expected via patches

**Constraints:**
- Dependency rules are explicit
- Forbidden paths are listed (e.g. runs/)
- Non-goals are documented

**Readiness:**
- Missing information is acknowledged
- Spec can be understood without the original issue
- A reviewer could evaluate a patch against this spec

If any item fails, the spec must not be approved.

## 6. Initialize Orchestrator Run

`orchestrator init --spec spec.md`

This creates:
- immutable spec snapshot
- run manifest
- audit log

## 7. Provide Context Explicitly

Context is never inferred.

Either:

`orchestrator add-context --file src/cli/main.ts`

or:

`orchestrator index-project --profile ts-cli`

All context is written to disk and auditable.

## 8. Generate Plan

`orchestrator plan`

Produces:
- `plan.response.json`
- `plan.md`

Plans must describe source code changes, not runtime outputs.

## 9. Human Reviews and Approves Plan

`orchestrator approve-plan`

Without approval, execution cannot proceed.

## 10. Execute Task(s)

`orchestrator run-task --task T001`

Execution:
- validates context
- runs preflight checks
- produces patch.diff
- does not apply changes automatically

## 11. Human Reviews and Approves Patch

`orchestrator approve-task --task T001`

Optional verification:

`git apply --check patch.diff`

## 12. Apply Patch and Close Issue

- Apply patch
- Run tests
- Close issue
- Link issue <-> run ID

## Audit & Traceability

Every step is recorded on disk:
- `audit.log`
- plan & execution JSON
- Markdown summaries
- run manifest

At any time, it is possible to answer:
- What changed?
- Why?
- Who approved it?
- What context was used?
- Which model produced it?

## What This Workflow Is NOT

This workflow intentionally does NOT:
- auto-apply patches
- self-trigger on issues
- infer missing context
- bypass human approval
- operate autonomously

## Summary

This workflow allows AI to assist engineers without removing human ownership, accountability, or control.

Issue normalization is the boundary where responsibility is defined. Everything beyond that boundary is controlled, auditable automation.
