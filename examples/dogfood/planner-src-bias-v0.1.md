# Spec — Planner Prompt Bias: "Modify src/ to Produce Runtime Outputs"

## Goal

Update the planner system prompt so generated plans consistently describe source code changes under src/ to produce runtime artifacts (e.g., plan.md, exec.md, patch.md) and do not propose tasks that directly "create files in runs/<run_id>/... via patch.diff".

This is a prompt-only change (no orchestrator logic changes required).

## Non-negotiable constraints

- Keep existing planning format and JSON schema contract unchanged
- Maintain offline-first and deterministic defaults
- Do not weaken safety constraints (diff-only code tasks, approval gating, audit trail)
- Avoid adding new dependencies or new CLI commands

## Scope

Modify:
- packs/core/planner.system.txt

Optionally (if helpful and minimal):
- packs/core/manifest.json version bump (patch version)

Out of scope:
- Changes to executor prompt
- Changes to schemas
- Plan validation code changes
- Any changes that generate Markdown files (already implemented)

## Required behavior (acceptance criteria)

After this change, when the spec asks to "generate markdown views in runs/<run_id>/…", the planner must:

1. Create tasks that explicitly say "modify orchestrator source code under src/" and name likely files (examples below)
2. Avoid any task wording that implies patch.diff should create files in runs/<run_id>/ directly
3. Prefer task descriptions that identify "hook points" like:
   - "after plan validation"
   - "after run-task completion"
   - "log warning to audit.log"
4. For every code task, expected artifact remains exactly:
   - patch.diff (unified diff)

## Exact prompt changes (what to add)

Add a new section near the top of packs/core/planner.system.txt titled:

**Planning constraints — source changes vs runtime outputs**

It must state, clearly and with examples:
- Plans MUST describe source code changes to implement runtime behavior.
- Plans MUST NOT describe "creating run artifacts" via patches.
- runs/<run_id>/... is runtime output, never a patch target.

Include examples:

Correct:
- "Modify src/core/orchestrator.ts so that after successful plan validation it writes runs/<run_id>/plan/plan.md."
- "Add src/core/render/planToMarkdown.ts and call it from the plan flow."

Incorrect:
- "Create runs/<run_id>/plan/plan.md via patch.diff."
- "Add file runs/<run_id>/plan/plan.md as an artifact."

## Suggested file targeting guidance (planner hint)

Planner should suggest likely files when relevant, e.g.:
- src/core/orchestrator.ts (hook points)
- src/core/runStore.ts (paths / metadata)
- src/core/audit.ts (warnings)
- src/core/render/* (renderers)

This is only guidance; do not hardcode if the repo differs.

## Versioning

If packs/core/planner.system.txt changes:
- bump packs/core/manifest.json version from 0.1.x -> 0.1.(x+1)

(no major/minor bump required)

## Tests / manual verification

Manual test procedure:

1. Create a new run with a spec requesting runtime outputs under runs/<run_id>/... (e.g., markdown views)
2. Generate plan
3. Verify plan tasks describe modifying src/ code, not creating runs/ files via patch.diff

## Deliverables

- A patch that updates packs/core/planner.system.txt with the new constraint block and examples
- A patch that bumps packs/core/manifest.json version accordingly
- No other changes

## Recommended run command

```bash
node dist/cli/main.js init \
  --spec ./examples/dogfood/spec.md \
  --planner-model qwen2.5:14b \
  --executor-model qwen2.5-coder:14b
```
