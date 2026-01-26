/**
 * Main orchestrator logic
 */

import { OllamaClient, OllamaChatMessage } from '../providers/ollamaClient.js';
import { OllamaModelInfoClient, ModelInfo } from '../providers/ollamaModelInfo.js';
import {
  createRunDir,
  copySpecToRun,
  hashFile,
  hashString,
  writeManifest,
  readManifest,
  readSpec,
  writeRunJson,
  writeRunFile,
  writeTask,
  readTask,
  createExecDir,
  loadPackManifest,
  loadPromptFromManifest,
  hashPromptFile,
  listTasks,
  runFileExists,
  readRunJson,
  getRunsDir,
  RunManifest,
  Plan,
  Task,
} from './runStore.js';
import { validatePlan, validateExecuteResult, loadSchemaForOllama } from './schemas.js';
import { logCommand, logModelCall, logWarning } from './audit.js';
import { isPlanApproved, getTaskStatus, readPlanApproval } from './approvals.js';
import { planToMarkdown } from './render/planToMarkdown.js';
import { execToMarkdown } from './render/execToMarkdown.js';
import { patchToMarkdown } from './render/patchToMarkdown.js';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

/**
 * Load a context file from approved task artifacts or context allowlist
 * Returns file content if found and allowed, null otherwise
 */
async function loadContextFile(
  runId: string,
  filePath: string,
  dependencyIds: string[]
): Promise<string | null> {
  // Strategy 1: Check if file was created/modified by an approved dependency
  // Look through approved task artifacts in reverse order (latest first)
  for (const depId of [...dependencyIds].reverse()) {
    try {
      const approval = await readRunJson<{ status: string }>(
        runId,
        `executions/${depId}/approval.json`
      );
      if (approval.status !== 'approved') continue;

      // Check if this task produced a patch that created/modified the file
      const execResponse = await readRunJson<{
        artifact_contents?: Array<{ path: string; content: string }>;
      }>(runId, `executions/${depId}/exec.response.json`);

      if (execResponse.artifact_contents) {
        for (const artifact of execResponse.artifact_contents) {
          if (artifact.path === 'patch.diff' || artifact.path.endsWith('.diff')) {
            // Parse the diff to extract file content
            const extracted = extractFileFromDiff(artifact.content, filePath);
            if (extracted) {
              return extracted;
            }
          }
        }
      }
    } catch {
      // Task not executed or no artifacts, continue
    }
  }

  // Strategy 2: Check context allowlist in run directory
  try {
    const allowlist = await readRunJson<{ files: Record<string, string> }>(
      runId,
      'context/allowlist.json'
    );
    if (allowlist.files && allowlist.files[filePath]) {
      return allowlist.files[filePath];
    }
  } catch {
    // No allowlist file, that's fine
  }

  return null;
}

/**
 * Extract file content from a unified diff (for new files)
 * Returns the constructed file content or null if not found
 */
function extractFileFromDiff(diffContent: string, targetPath: string): string | null {
  const lines = diffContent.split('\n');
  let inTargetFile = false;
  let inHunk = false;
  const fileLines: string[] = [];

  for (const line of lines) {
    // Check for file header matching target
    if (line.startsWith('diff --git')) {
      inTargetFile = line.includes(`b/${targetPath}`);
      inHunk = false;
      continue;
    }

    if (!inTargetFile) continue;

    // Check for hunk start
    if (line.startsWith('@@')) {
      inHunk = true;
      continue;
    }

    if (inHunk) {
      if (line.startsWith('+') && !line.startsWith('+++')) {
        // Added line - include without the + prefix
        fileLines.push(line.slice(1));
      } else if (line.startsWith(' ')) {
        // Context line
        fileLines.push(line.slice(1));
      }
      // Skip removed lines (-)
    }
  }

  return fileLines.length > 0 ? fileLines.join('\n') : null;
}

/**
 * Fix common issues in LLM-generated diffs:
 * - Ensure trailing newline
 * - Fix incorrect hunk line counts
 */
function fixDiffContent(content: string): string {
  // Ensure trailing newline
  if (!content.endsWith('\n')) {
    content = content + '\n';
  }

  // Fix hunk line counts
  const lines = content.split('\n');
  const fixedLines: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    
    // Check if this is a hunk header
    const hunkMatch = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/);
    if (hunkMatch) {
      // Count actual lines in this hunk
      let oldCount = 0;
      let newCount = 0;
      let j = i + 1;
      
      while (j < lines.length && !lines[j].startsWith('@@') && !lines[j].startsWith('diff --git')) {
        const hunkLine = lines[j];
        if (hunkLine.startsWith('+')) {
          newCount++;
        } else if (hunkLine.startsWith('-')) {
          oldCount++;
        } else if (hunkLine.length > 0 || j < lines.length - 1) {
          // Context line (or empty line that's not the final trailing newline)
          oldCount++;
          newCount++;
        }
        j++;
      }
      
      // Reconstruct hunk header with correct counts
      const oldStart = hunkMatch[1];
      const newStart = hunkMatch[3];
      const suffix = hunkMatch[5] || '';
      
      const oldPart = oldCount === 0 ? `-${oldStart},0` : (oldCount === 1 ? `-${oldStart}` : `-${oldStart},${oldCount}`);
      const newPart = newCount === 0 ? `+${newStart},0` : (newCount === 1 ? `+${newStart}` : `+${newStart},${newCount}`);
      
      fixedLines.push(`@@ ${oldPart} ${newPart} @@${suffix}`);
    } else {
      fixedLines.push(line);
    }
    i++;
  }

  return fixedLines.join('\n');
}

/**
 * Node.js built-in modules (no external dependencies needed)
 */
const BUILTIN_MODULES = new Set([
  'fs', 'path', 'os', 'crypto', 'http', 'https', 'url', 'util', 'stream', 'events',
  'buffer', 'querystring', 'child_process', 'cluster', 'dgram', 'dns', 'net', 'tls',
  'zlib', 'readline', 'repl', 'string_decoder', 'timers', 'tty', 'vm', 'worker_threads',
  'assert', 'console', 'module', 'process', 'punycode', 'v8', 'perf_hooks', 'async_hooks',
  'inspector', 'trace_events', 'wasi', 'node:fs', 'node:path', 'node:os', 'node:crypto',
  'node:http', 'node:https', 'node:url', 'node:util', 'node:stream', 'node:events',
  'node:buffer', 'node:querystring', 'node:child_process', 'node:cluster', 'node:dgram',
  'node:dns', 'node:net', 'node:tls', 'node:zlib', 'node:readline', 'node:repl',
  'node:string_decoder', 'node:timers', 'node:tty', 'node:vm', 'node:worker_threads',
  'node:assert', 'node:console', 'node:module', 'node:process', 'node:punycode',
  'node:v8', 'node:perf_hooks', 'node:async_hooks', 'node:inspector', 'node:trace_events',
  'node:wasi'
]);

/**
 * Check if a diff modifies package.json dependencies or imports non-builtin modules
 * Returns true if the diff adds/modifies dependencies or imports external packages
 */
function checkDependencyChanges(diffContent: string): boolean {
  const lines = diffContent.split('\n');
  let inPackageJson = false;
  let inDependencies = false;
  let inDevDependencies = false;

  for (const line of lines) {
    // Check if we're in package.json file
    if (line.startsWith('diff --git')) {
      inPackageJson = line.includes('package.json');
      inDependencies = false;
      inDevDependencies = false;
      continue;
    }

    if (inPackageJson) {
      // Check if we're entering dependencies section
      if (line.match(/^\+.*"dependencies"\s*:/) || line.match(/^[\s+-].*"dependencies"\s*:/)) {
        inDependencies = true;
        inDevDependencies = false;
      } else if (line.match(/^\+.*"devDependencies"\s*:/) || line.match(/^[\s+-].*"devDependencies"\s*:/)) {
        inDevDependencies = true;
        inDependencies = false;
      }

      // Check if we're leaving dependencies section (next top-level key)
      if ((inDependencies || inDevDependencies) && line.match(/^[\s+-]\s*"[^"]+"\s*:/) && 
          !line.includes('dependencies')) {
        inDependencies = false;
        inDevDependencies = false;
      }

      // Check if a dependency line is added or modified
      if ((inDependencies || inDevDependencies) && 
          (line.startsWith('+') && !line.startsWith('+++')) &&
          line.match(/^\+\s*"[^"]+"\s*:/)) {
        return true;
      }
    }

    // Check for imports of non-builtin modules (in any file)
    // Match: import ... from 'module' or import 'module'
    if (line.startsWith('+') && !line.startsWith('+++')) {
      const importMatch = line.match(/^\+.*import\s+.*from\s+['"]([^'"]+)['"]/);
      if (importMatch) {
        const moduleName = importMatch[1];
        // Extract base module name (before / or @)
        const baseModule = moduleName.split('/')[0].split('@')[0];
        if (!BUILTIN_MODULES.has(baseModule) && !BUILTIN_MODULES.has(moduleName)) {
          return true;
        }
      }
      // Also check: import 'module'
      const directImportMatch = line.match(/^\+.*import\s+['"]([^'"]+)['"]/);
      if (directImportMatch) {
        const moduleName = directImportMatch[1];
        const baseModule = moduleName.split('/')[0].split('@')[0];
        if (!BUILTIN_MODULES.has(baseModule) && !BUILTIN_MODULES.has(moduleName)) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Check if a patch applies cleanly using git apply --check
 * Returns { applies: boolean, error?: string }
 */
async function checkPatchApplyability(patchContent: string, repoRoot: string): Promise<{ applies: boolean; error?: string }> {
  // Use a temp file in the repo root for git apply check
  const tempPatchPath = join(repoRoot, '.tmp-patch-check.diff');
  
  try {
    // Write patch to temp file
    await writeFile(tempPatchPath, patchContent, 'utf-8');

    try {
      // Run git apply --check
      await execAsync(`git apply --check "${tempPatchPath}"`, {
        cwd: repoRoot,
        maxBuffer: 1024 * 1024, // 1MB
      });

      // If no error, patch applies
      return { applies: true };
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      // Extract the actual error message from git output
      const gitError = errorMsg.split('\n').filter((line: string) => 
        line.includes('error:') || line.includes('patch does not apply')
      ).join('; ') || errorMsg;
      
      return { applies: false, error: gitError };
    } finally {
      // Clean up temp file
      try {
        await unlink(tempPatchPath);
      } catch {
        // Ignore cleanup errors (file might not exist)
      }
    }
  } catch (error) {
    // If git is not available or file write fails, skip check
    // Don't fail the task if check can't run
    return { applies: true };
  }
}

/**
 * Auto-load required context files for CLI/code tasks
 * Returns list of context files that should be included
 */
function getRequiredContextFiles(task: Task): string[] {
  const required: string[] = [];
  const taskText = `${task.title} ${task.description} ${task.instructions || ''}`.toLowerCase();

  // Check if this is a CLI command task
  if (taskText.includes('cli') || taskText.includes('command') || 
      taskText.includes('src/cli/commands') || taskText.includes('register')) {
    required.push('src/cli/main.ts');
    required.push('src/cli/commands/index.ts');
  }

  // Check if task mentions specific files that should be in context
  if (taskText.includes('orchestrator.ts') || taskText.includes('orchestrator')) {
    required.push('src/core/orchestrator.ts');
  }
  if (taskText.includes('runstore') || taskText.includes('runStore')) {
    required.push('src/core/runStore.ts');
  }

  return required;
}

/**
 * Normalize expected_artifacts for code/documentation tasks to be diff-only
 * Returns the normalized task and information about what was changed
 */
function normalizeExpectedArtifacts(task: Task): {
  task: Task;
  normalization?: {
    removed: string[];
    inserted: boolean;
  };
} {
  // Check if normalization should apply
  const explicitCodeTask = (task as unknown as { type?: string }).type === 'code';
  
  // Heuristic: check if task likely modifies code files
  const codeKeywords = [
    'create', 'implement', 'add', 'modify', 'update', 'wire', 'integrate',
    'src/', '.ts', '.js', 'command', 'function', 'module', 'class'
  ];
  const taskText = `${task.title} ${task.description}`.toLowerCase();
  const isCodeTask = explicitCodeTask || codeKeywords.some(keyword => taskText.includes(keyword));
  
  // Heuristic: check if task likely modifies repository docs
  const docKeywords = [
    'README.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'LICENSE',
    'update README', 'update docs', 'documentation', 'changelog'
  ];
  const isDocTask = docKeywords.some(keyword => taskText.includes(keyword.toLowerCase()));

  if (!isCodeTask && !isDocTask) {
    // No normalization needed
    return { task };
  }

  // Find existing patch.diff artifact
  const patchDiffArtifact = task.expected_artifacts.find(
    a => a.path === 'patch.diff' && a.type === 'diff'
  );

  // Collect non-diff artifacts to remove
  const nonDiffArtifacts = task.expected_artifacts.filter(
    (a: { path: string; type: string }) => !(a.path === 'patch.diff' && a.type === 'diff')
  );

  // If no changes needed, return as-is
  if (nonDiffArtifacts.length === 0 && patchDiffArtifact) {
    return { task };
  }

  // Build normalized artifacts array
  const normalizedArtifacts: Array<{ path: string; type: string; description?: string }> = patchDiffArtifact
    ? [patchDiffArtifact]
    : [{
        path: 'patch.diff',
        type: 'diff',
        description: 'Unified diff modifying repository files',
      }];

  // Create normalized task
  const normalizedTask: Task = {
    ...task,
    expected_artifacts: normalizedArtifacts,
  };

  // Build normalization info
  const removed = nonDiffArtifacts.map(a => a.path);
  const inserted = !patchDiffArtifact;

  return {
    task: normalizedTask,
    normalization: {
      removed,
      inserted,
    },
  };
}

export interface InitOptions {
  specPath: string;
  runId?: string;
  ollamaEndpoint: string;
  plannerModel: string;
  executorModel: string;
  packName?: string;
}

export interface InitResult {
  runId: string;
  runDir: string;
  manifest: RunManifest;
}

/**
 * Initialize a new run
 */
export async function initRun(options: InitOptions): Promise<InitResult> {
  const modelInfoClient = new OllamaModelInfoClient(options.ollamaEndpoint);

  // Check Ollama availability
  const available = await modelInfoClient.isAvailable();
  if (!available) {
    throw new Error(
      `Cannot connect to Ollama at ${options.ollamaEndpoint}. ` +
        'Make sure Ollama is running (ollama serve).'
    );
  }

  // Get planner model info
  const plannerInfo = await modelInfoClient.getModelInfo(options.plannerModel);
  if (!plannerInfo) {
    throw new Error(
      `Planner model "${options.plannerModel}" not found. ` +
        `Run: ollama pull ${options.plannerModel}`
    );
  }

  // Get executor model info
  const executorInfo = await modelInfoClient.getModelInfo(options.executorModel);
  if (!executorInfo) {
    throw new Error(
      `Executor model "${options.executorModel}" not found. ` +
        `Run: ollama pull ${options.executorModel}`
    );
  }

  // Load pack manifest
  const packName = options.packName || 'core';
  const packManifest = await loadPackManifest(packName);

  // Compute prompt hashes for auditability
  const plannerPromptFile = packManifest.prompts.planner.file;
  const executorPromptFile = packManifest.prompts.executor.file;
  const plannerSha256 = await hashPromptFile(packName, plannerPromptFile);
  const executorSha256 = await hashPromptFile(packName, executorPromptFile);

  // Generate run ID from spec filename
  const slug = options.specPath
    .split('/')
    .pop()!
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9]/g, '-');

  const runId = options.runId || `${new Date().toISOString().slice(0, 10)}_${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}_${slug}`;

  // Create run directory
  const runDir = await createRunDir(runId);

  // Copy spec
  await copySpecToRun(runId, options.specPath);

  // Calculate spec hash
  const specHash = await hashFile(join(runDir, 'spec.md'));

  // Create manifest with full pack pinning for reproducibility
  const manifest: RunManifest = {
    run_id: runId,
    created_at: new Date().toISOString(),
    spec_hash: specHash,
    pack: {
      name: packManifest.name,
      version: packManifest.version,
      path: packName,
      prompts: {
        planner: plannerPromptFile,
        executor: executorPromptFile,
      },
      planner_sha256: plannerSha256,
      executor_sha256: executorSha256,
    },
    endpoints: {
      ollama: options.ollamaEndpoint,
    },
    models: {
      planner: {
        name: plannerInfo.name,
        digest: plannerInfo.digest,
        size: plannerInfo.size,
        details: plannerInfo.details as Record<string, unknown>,
      },
      executor: {
        name: executorInfo.name,
        digest: executorInfo.digest,
        size: executorInfo.size,
        details: executorInfo.details as Record<string, unknown>,
      },
    },
    generation: packManifest.generation,
    policy: packManifest.policy,
  };

  await writeManifest(runId, manifest);

  // Log the init command
  await logCommand(runId, 'init', {
    spec_path: options.specPath,
    planner_model: options.plannerModel,
    executor_model: options.executorModel,
  });

  return { runId, runDir, manifest };
}

export interface PlanResult {
  success: boolean;
  plan?: Plan;
  error?: string;
  requestFile: string;
  responseFile: string;
}

/**
 * Generate a plan from the spec
 */
export async function generatePlan(runId: string): Promise<PlanResult> {
  const manifest = await readManifest(runId);
  const spec = await readSpec(runId);
  const specHash = hashString(spec);

  // Load prompts using pinned pack info from manifest (ensures reproducibility)
  const systemPrompt = await loadPromptFromManifest(manifest, 'planner');

  // Load simplified schema for Ollama format constraint
  const planSchema = await loadSchemaForOllama('plan.schema.json');

  // Check for previous revision feedback
  const previousApproval = await readPlanApproval(runId);
  const revisionFeedback = previousApproval?.status === 'revise' && previousApproval.comment
    ? `\n\n## Revision Feedback (from previous plan)\n\n${previousApproval.comment}\n\nPlease address this feedback in your new plan.`
    : '';

  // Build user message
  const userMessage = `## Specification

${spec}

## Required Information

- spec_hash: ${specHash}
- plan_id: Generate a unique plan ID${revisionFeedback}

Generate a plan following the schema. Output ONLY valid JSON.`;

  // Build messages
  const messages: OllamaChatMessage[] = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userMessage },
  ];

  // Build request
  const client = new OllamaClient({ endpoint: manifest.endpoints.ollama });
  const request = client.buildChatRequest(
    manifest.models.planner.name,
    messages,
    planSchema,
    manifest.generation
  );

  // Save request
  const requestFile = await writeRunJson(runId, 'plan/plan.request.json', request);

  try {
    // Call Ollama
    const response = await client.chat(request);
    const content = response.message.content;

    // Try to parse JSON
    let plan: Plan;
    try {
      plan = JSON.parse(content) as Plan;
    } catch {
      // Save raw response
      await writeRunFile(runId, 'plan/plan.response.raw.txt', content);
      return {
        success: false,
        error: 'Failed to parse plan JSON from model response',
        requestFile,
        responseFile: join('plan', 'plan.response.raw.txt'),
      };
    }

    // Validate against schema
    const validation = await validatePlan(plan);
    if (!validation.valid) {
      await writeRunFile(runId, 'plan/plan.response.raw.txt', content);
      return {
        success: false,
        error: `Plan validation failed: ${validation.errors?.join(', ')}`,
        requestFile,
        responseFile: join('plan', 'plan.response.raw.txt'),
      };
    }

    // Save response
    const responseFile = await writeRunJson(runId, 'plan/plan.response.json', plan);

    // Generate task files with normalization and required context files
    for (const task of plan.tasks) {
      const { task: normalizedTask, normalization } = normalizeExpectedArtifacts(task);
      
      // Add required context files to task
      const requiredContextFiles = getRequiredContextFiles(normalizedTask);
      const allContextFiles = new Set<string>(normalizedTask.context_files || []);
      for (const requiredFile of requiredContextFiles) {
        allContextFiles.add(requiredFile);
      }
      
      // Update task with merged context files
      const taskWithContext: Task = {
        ...normalizedTask,
        context_files: Array.from(allContextFiles),
      };
      
      // Log warning if normalization occurred
      if (normalization) {
        const removed = normalization.removed;
        const inserted = normalization.inserted;
        
        if (removed.length > 0 && !inserted) {
          await logWarning(
            runId,
            `normalize_expected_artifacts task=${normalizedTask.id} removed=${removed.join(',')} kept=patch.diff`
          );
        } else if (removed.length > 0 && inserted) {
          await logWarning(
            runId,
            `normalize_expected_artifacts task=${normalizedTask.id} removed=${removed.join(',')} inserted=patch.diff`
          );
        } else if (inserted) {
          await logWarning(
            runId,
            `normalize_expected_artifacts task=${normalizedTask.id} inserted=patch.diff`
          );
        }
      }
      
      // Log if required context files were added
      if (requiredContextFiles.length > 0) {
        const addedContext = requiredContextFiles.filter(f => !(normalizedTask.context_files || []).includes(f));
        if (addedContext.length > 0) {
          await logWarning(
            runId,
            `auto_add_context_files task=${normalizedTask.id} added=${addedContext.join(',')}`
          );
        }
      }
      
      await writeTask(runId, {
        ...taskWithContext,
        status: 'pending',
      });
    }

    // Log model call
    await logModelCall(
      runId,
      'plan',
      'planner',
      manifest.models.planner.name,
      manifest.models.planner.digest,
      `${manifest.pack.name}@${manifest.pack.version}`,
      requestFile,
      responseFile
    );

    // Generate plan.md
    try {
      const planMarkdown = await planToMarkdown(runId, plan, manifest);
      await writeRunFile(runId, 'plan/plan.md', planMarkdown);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      await logCommand(runId, 'plan', {
        warning: 'Failed to generate plan.md',
        error: errorMsg,
      });
    }

    return {
      success: true,
      plan,
      requestFile,
      responseFile,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    await writeRunFile(runId, 'plan/plan.response.raw.txt', `Error: ${errorMsg}`);
    return {
      success: false,
      error: errorMsg,
      requestFile,
      responseFile: join('plan', 'plan.response.raw.txt'),
    };
  }
}

export interface ExecuteResult {
  success: boolean;
  result?: {
    task_id: string;
    result: 'success' | 'partial' | 'needs_info' | 'error';
    summary?: string;
    artifacts: Array<{ path: string; type: string; sha256?: string }>;
  };
  error?: string;
  requestFile: string;
  responseFile: string;
}

/**
 * Execute a single task
 */
export async function executeTask(runId: string, taskId: string): Promise<ExecuteResult> {
  // Check plan approval
  const approved = await isPlanApproved(runId);
  if (!approved) {
    throw new Error('Plan must be approved before running tasks. Run: orchestrator approve-plan');
  }

  // Check task exists
  const taskExists = await runFileExists(runId, `tasks/${taskId}.task.json`);
  if (!taskExists) {
    throw new Error(`Task ${taskId} not found`);
  }

  const manifest = await readManifest(runId);
  const task = await readTask(runId, taskId);
  const spec = await readSpec(runId);

  // Check dependencies are approved
  if (task.dependencies && task.dependencies.length > 0) {
    for (const depId of task.dependencies) {
      const depStatus = await getTaskStatus(runId, depId);
      if (depStatus !== 'approved') {
        throw new Error(
          `Dependency ${depId} is not approved (status: ${depStatus}). ` +
            'Approve dependencies first.'
        );
      }
    }
  }

  // Create execution directory
  await createExecDir(runId, taskId);

  // Load prompts using pinned pack info from manifest (ensures reproducibility)
  const systemPrompt = await loadPromptFromManifest(manifest, 'executor');

  // Load simplified schema for Ollama format constraint
  const execSchema = await loadSchemaForOllama('execute-result.schema.json');

  // Build context from spec.md + allowed context files
  let context = `## Specification (spec.md)

${spec}`;

  // Auto-load required context files for CLI/code tasks
  const requiredContextFiles = getRequiredContextFiles(task);
  const allContextFiles = new Set<string>(task.context_files || []);
  for (const requiredFile of requiredContextFiles) {
    allContextFiles.add(requiredFile);
  }

  // Load additional context files if specified in task or required
  const loadedContextFiles: string[] = ['spec.md'];
  for (const contextFile of allContextFiles) {
    if (contextFile === 'spec.md') continue; // Already included
    
    // Try to load from approved artifacts of completed dependencies
    const fileContent = await loadContextFile(runId, contextFile, task.dependencies || []);
    if (fileContent) {
      context += `\n\n## Context File: ${contextFile}\n\n${fileContent}`;
      loadedContextFiles.push(contextFile);
    }
  }

  // Build user message
  const userMessage = `## Task

${JSON.stringify(task, null, 2)}

## Context

${context}

## Context Files Loaded
${loadedContextFiles.map(f => `- ${f}`).join('\n')}

Execute this task and produce the required artifacts. Output ONLY valid JSON.`;

  // Build messages
  const messages: OllamaChatMessage[] = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userMessage },
  ];

  // Build request
  const client = new OllamaClient({ endpoint: manifest.endpoints.ollama });
  const request = client.buildChatRequest(
    manifest.models.executor.name,
    messages,
    execSchema,
    manifest.generation
  );

  // Save request
  const requestFile = await writeRunJson(
    runId,
    `executions/${taskId}/exec.request.json`,
    request
  );

  try {
    // Call Ollama
    const response = await client.chat(request);
    const content = response.message.content;

    // Try to parse JSON
    let execResult: {
      task_id: string;
      result: 'success' | 'partial' | 'needs_info' | 'error';
      summary?: string;
      details?: string;
      artifacts: Array<{ path: string; type: string; description?: string; sha256?: string }>;
      artifact_contents?: Array<{ path: string; content: string; encoding?: string }>;
      needs_info_questions?: Array<{ question: string; context?: string }>;
      error_message?: string;
      notes?: string;
    };

    try {
      execResult = JSON.parse(content);
    } catch {
      await writeRunFile(runId, `executions/${taskId}/exec.response.raw.txt`, content);
      return {
        success: false,
        error: 'Failed to parse executor JSON from model response',
        requestFile,
        responseFile: `executions/${taskId}/exec.response.raw.txt`,
      };
    }

    // Validate against schema
    const validation = await validateExecuteResult(execResult);
    if (!validation.valid) {
      await writeRunFile(runId, `executions/${taskId}/exec.response.raw.txt`, content);
      return {
        success: false,
        error: `Executor result validation failed: ${validation.errors?.join(', ')}`,
        requestFile,
        responseFile: `executions/${taskId}/exec.response.raw.txt`,
      };
    }

    // Validate and fix diff artifacts (with auditability)
    const normalizations: Array<{ path: string; changes: string[] }> = [];
    
    if (execResult.artifact_contents) {
      for (const artifact of execResult.artifact_contents) {
        if (artifact.path.endsWith('.diff') || artifact.path.endsWith('.patch')) {
          if (!artifact.content.includes('@@')) {
            await writeRunFile(runId, `executions/${taskId}/exec.response.raw.txt`, content);
            await writeRunFile(
              runId,
              join('executions', taskId, 'artifacts', artifact.path),
              artifact.content
            );
            return {
              success: false,
              error: `Invalid diff in ${artifact.path}: missing @@ hunk headers. ` +
                'Diff must contain proper unified diff format with @@ hunks. ' +
                'Run revise-task to request a valid diff.',
              requestFile,
              responseFile: `executions/${taskId}/exec.response.raw.txt`,
            };
          }
          
          // Save raw LLM diff before normalization
          const rawContent = artifact.content;
          const rawPath = artifact.path.replace(/\.(diff|patch)$/, '.raw.$1');
          
          // Fix common diff issues
          const fixedContent = fixDiffContent(rawContent);
          
          // Track what was changed
          const changes: string[] = [];
          if (!rawContent.endsWith('\n') && fixedContent.endsWith('\n')) {
            changes.push('added_trailing_newline');
          }
          if (rawContent !== fixedContent && !changes.includes('added_trailing_newline')) {
            changes.push('fixed_hunk_counts');
          } else if (rawContent !== fixedContent) {
            // Check if more than just newline was changed
            const rawWithNewline = rawContent.endsWith('\n') ? rawContent : rawContent + '\n';
            if (rawWithNewline !== fixedContent) {
              changes.push('fixed_hunk_counts');
            }
          }
          
          if (changes.length > 0) {
            // Save raw version for auditability
            await writeRunFile(
              runId,
              join('executions', taskId, 'artifacts', rawPath),
              rawContent
            );
            normalizations.push({ path: artifact.path, changes });
          }
          
          artifact.content = fixedContent;

          // Dependency guard: reject patches that modify package.json dependencies
          if (checkDependencyChanges(fixedContent)) {
            await writeRunFile(runId, `executions/${taskId}/exec.response.raw.txt`, content);
            return {
              success: false,
              error: `Patch modifies package.json dependencies, which violates "no new dependencies" constraint. ` +
                'Remove any dependency additions from the patch. Use Node.js built-in modules instead.',
              requestFile,
              responseFile: `executions/${taskId}/exec.response.raw.txt`,
            };
          }

          // Patch applyability check: verify patch applies cleanly
          const runsDir = getRunsDir();
          const repoRoot = join(runsDir, '..', '..');
          const applyCheck = await checkPatchApplyability(fixedContent, repoRoot);
          
          if (!applyCheck.applies) {
            // Mark as needs_info with actionable guidance
            execResult.result = 'needs_info';
            if (!execResult.needs_info_questions) {
              execResult.needs_info_questions = [];
            }
            execResult.needs_info_questions.push({
              question: `Patch does not apply: ${applyCheck.error}`,
              context: 'The generated patch does not match the current file structure. ' +
                'Please ensure the patch context lines match the actual files. ' +
                'Recommended context files to include: src/cli/main.ts, src/cli/commands/index.ts'
            });
            
            // Log the applyability failure
            await logWarning(
              runId,
              `patch_applyability_check task=${taskId} failed: ${applyCheck.error}`
            );
          }
        }
      }
    }
    
    // Add normalization info to exec result for auditability
    if (normalizations.length > 0) {
      (execResult as Record<string, unknown>).normalizations = normalizations;
    }

    // Write artifacts
    const artifactsDir = join('executions', taskId, 'artifacts');
    const artifactManifest: Array<{ path: string; sha256: string }> = [];

    if (execResult.artifact_contents && execResult.artifact_contents.length > 0) {
      for (const artifact of execResult.artifact_contents) {
        const artifactPath = await writeRunFile(
          runId,
          join(artifactsDir, artifact.path),
          artifact.content
        );
        const hash = hashString(artifact.content);
        artifactManifest.push({ path: artifact.path, sha256: hash });

        // Update sha256 in artifacts array
        const matchingArtifact = execResult.artifacts.find((a) => a.path === artifact.path);
        if (matchingArtifact) {
          matchingArtifact.sha256 = hash;
        }
      }

      // Write artifact manifest
      await writeRunJson(runId, join(artifactsDir, 'manifest.json'), {
        artifacts: artifactManifest,
      });
    }

    // Save response
    const responseFile = await writeRunJson(
      runId,
      `executions/${taskId}/exec.response.json`,
      execResult
    );

    // Log model call
    await logModelCall(
      runId,
      'run-task',
      'executor',
      manifest.models.executor.name,
      manifest.models.executor.digest,
      `${manifest.pack.name}@${manifest.pack.version}`,
      requestFile,
      responseFile
    );

    // Generate exec.md
    try {
      const execMarkdown = await execToMarkdown(runId, taskId, execResult, manifest, task.title);
      await writeRunFile(runId, `executions/${taskId}/exec.md`, execMarkdown);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      await logCommand(runId, 'run-task', {
        warning: `Failed to generate exec.md for ${taskId}`,
        error: errorMsg,
      });
    }

    // Generate patch.md if patch.diff exists
    try {
      const patchDiffArtifact = execResult.artifact_contents?.find(
        a => a.path === 'patch.diff' || a.path.endsWith('.diff')
      );
      if (patchDiffArtifact) {
        const patchMarkdown = patchToMarkdown(taskId, patchDiffArtifact.content);
        await writeRunFile(runId, `executions/${taskId}/artifacts/patch.md`, patchMarkdown);
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      await logCommand(runId, 'run-task', {
        warning: `Failed to generate patch.md for ${taskId}`,
        error: errorMsg,
      });
    }

    return {
      success: true,
      result: {
        task_id: execResult.task_id,
        result: execResult.result,
        summary: execResult.summary,
        artifacts: execResult.artifacts,
      },
      requestFile,
      responseFile,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    await writeRunFile(runId, `executions/${taskId}/exec.response.raw.txt`, `Error: ${errorMsg}`);
    return {
      success: false,
      error: errorMsg,
      requestFile,
      responseFile: `executions/${taskId}/exec.response.raw.txt`,
    };
  }
}

export interface RunStatus {
  runId: string;
  createdAt: string;
  planStatus: 'pending' | 'generated' | 'approved' | 'revise' | 'rejected';
  milestones: Array<{
    id: string;
    title: string;
    tasksApproved: number;
    tasksTotal: number;
  }>;
  tasks: {
    total: number;
    pending: number;
    executed: number;
    approved: number;
    revise: number;
    rejected: number;
  };
}

/**
 * Get the status of a run
 */
export async function getStatus(runId: string): Promise<RunStatus> {
  const manifest = await readManifest(runId);

  // Check plan status
  let planStatus: RunStatus['planStatus'] = 'pending';
  const planExists = await runFileExists(runId, 'plan/plan.response.json');
  
  if (planExists) {
    planStatus = 'generated';
    const approvalExists = await runFileExists(runId, 'plan/plan.approval.json');
    if (approvalExists) {
      const approval = await readRunJson<{ status: string }>(runId, 'plan/plan.approval.json');
      planStatus = approval.status as 'approved' | 'revise' | 'rejected';
    }
  }

  // Get task statuses
  const taskFiles = await listTasks(runId);
  const tasks = {
    total: taskFiles.length,
    pending: 0,
    executed: 0,
    approved: 0,
    revise: 0,
    rejected: 0,
  };

  const taskStatusMap = new Map<string, 'pending' | 'executed' | 'approved' | 'revise' | 'rejected'>();

  for (const taskFile of taskFiles) {
    const taskId = taskFile.replace('.task.json', '');
    const status = await getTaskStatus(runId, taskId);
    taskStatusMap.set(taskId, status);
    tasks[status]++;
  }

  // Get milestone info
  let milestones: RunStatus['milestones'] = [];
  if (planExists) {
    const plan = await readRunJson<Plan>(runId, 'plan/plan.response.json');
    milestones = plan.milestones.map((m) => {
      const taskStatuses = m.task_ids.map((id) => taskStatusMap.get(id) || 'pending');
      return {
        id: m.id,
        title: m.title,
        tasksApproved: taskStatuses.filter((s) => s === 'approved').length,
        tasksTotal: m.task_ids.length,
      };
    });
  }

  return {
    runId,
    createdAt: manifest.created_at,
    planStatus,
    milestones,
    tasks,
  };
}

export default {
  initRun,
  generatePlan,
  executeTask,
  getStatus,
};
