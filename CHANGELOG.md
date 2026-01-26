## v0.1.1
- Added markdown view generation for plan and execution artifacts
  - `plan.md` generated after successful plan/revise-plan commands
  - `exec.md` and `patch.md` generated after successful run-task commands
  - Markdown generation failures log warnings but don't fail commands
- Updated planner prompt to enforce source code changes vs runtime outputs
  - Plans must describe modifying `src/` code to produce runtime artifacts
  - Plans must not describe creating `runs/<run_id>/...` files via patches
  - Added file targeting guidance for common source files
- Added `doctor` command for environment validation
  - Global checks: Ollama reachability and available models
  - Run-specific checks: manifest validation, pack files, model availability, digest matching
  - Human-readable output with ✅/⚠️/❌ indicators
  - Proper exit codes (0 for success/warnings, 1 for failures)
- Pack version bumped to 0.1.1

## v0.1.0
- Offline-first LLM orchestration
- Planner / Executor separation
- Diff-only execution with validation
- Human approval gates
- Context allowlist
- Full audit trail