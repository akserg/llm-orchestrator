# Implement `doctor` command (MVP)

## Goal
Add a CLI command `orchestrator doctor` to validate the local environment and, optionally, a specific run configuration.

This command is read-only and must not modify any files.

---

## Repository constraints
- CLI commands live in `src/cli/commands/*`
- Commands must be registered in `src/cli/main.ts`
- No new dependencies
- No network calls except to local Ollama
- No LLM calls

---

## Command behavior

### `orchestrator doctor`
Performs global environment checks:

1. Check Ollama reachability at `http://127.0.0.1:11434`
2. Call `GET /api/tags`
3. Verify at least one model is available
4. Print available model names (truncate if many)

---

### `orchestrator doctor --run <run_id>`
Performs all global checks, plus run-specific checks:

#### Run validation
5. Verify `runs/<run_id>/manifest.json` exists and is readable

#### Run manifest structure (authoritative)
The run manifest has the following structure (fields must be read exactly as named):

```json
{
  "pack": {
    "name": "core",
    "version": "0.1.1",
    "path": "packs/core"
  },
  "models": {
    "planner": {
      "name": "qwen2.5:14b",
      "digest": "sha256:..."
    },
    "executor": {
      "name": "qwen2.5-coder:14b",
      "digest": "sha256:..."
    }
  }
}
```

#### Pack validation
6. Resolve pack path relative to repo root using `pack.path`
7. Verify the following files exist:
   - `<pack.path>/manifest.json`
   - `<pack.path>/planner.system.txt`
   - `<pack.path>/executor.system.txt`

#### Model validation
8. Verify planner model name exists in Ollama tags
9. Verify executor model name exists in Ollama tags
10. If digests are present:
    - If digest matches -> OK
    - If digest differs -> WARN (do not fail)

---

#### Output format
- One line per check
- Use ✅ for success, ❌ for failure, ⚠️ for warning
- Human-readable text only (no JSON)

Example:

✅ Ollama reachable: http://127.0.0.1:11434
✅ Ollama models found: qwen2.5:14b, qwen2.5-coder:14b
⚠️ Executor model digest differs (name matches)
❌ Pack file missing: packs/core/executor.system.txt


---

#### Exit codes
- 0 — all checks passed or only warnings
- 1 — any failure occurred

---

#### Error handling
- Do not throw stack traces unless --verbose
- Each failure must include an actionable hint

Example:

❌ Ollama not reachable. Is it running? Try: ollama serve


---

#### Deliverables
- `patch.diff` implementing:
  - `src/cli/commands/doctor.ts`
  - CLI registration in `src/cli/main.ts`
  - Small README section documenting usage

---

#### Non-goals
- No run creation
- No manifest modification
- No approval flow
- No UI
- No JSON output

---

## Why this version will NOT produce `needs_info`

- Field names are explicit
- Pack resolution is deterministic
- Digest comparison rules are defined
- Claude knows exactly which files to touch
- Output + exit semantics are clear

---

## Next step (recommended)
Run this as a **fresh run**:

```bash
node dist/cli/main.js init \
  --spec ./examples/dogfood/doctor/spec.md \
  --planner-model qwen2.5:14b \
  --executor-model qwen2.5-coder:14b
```
