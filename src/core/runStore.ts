/**
 * Run Store - Manages run directories and their contents
 */

import { mkdir, readFile, writeFile, copyFile, readdir, access, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Get the runs directory path
 */
export function getRunsDir(): string {
  return join(__dirname, '..', '..', 'runs');
}

/**
 * Get the packs directory path
 */
export function getPacksDir(): string {
  return join(__dirname, '..', '..', 'packs');
}

/**
 * Generate a run ID in format: YYYY-MM-DD_HHMMSS_<slug>
 */
export function generateRunId(slug?: string): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10); // YYYY-MM-DD
  const time = now.toTimeString().slice(0, 8).replace(/:/g, ''); // HHMMSS
  const suffix = slug || 'run';
  return `${date}_${time}_${suffix}`;
}

/**
 * Get the path to a specific run directory
 */
export function getRunDir(runId: string): string {
  return join(getRunsDir(), runId);
}

/**
 * Check if a run exists
 */
export async function runExists(runId: string): Promise<boolean> {
  try {
    await access(getRunDir(runId));
    return true;
  } catch {
    return false;
  }
}

/**
 * Create the run directory structure
 */
export async function createRunDir(runId: string): Promise<string> {
  const runDir = getRunDir(runId);
  
  // Create main directories
  await mkdir(runDir, { recursive: true });
  await mkdir(join(runDir, 'plan'), { recursive: true });
  await mkdir(join(runDir, 'tasks'), { recursive: true });
  await mkdir(join(runDir, 'executions'), { recursive: true });
  
  return runDir;
}

/**
 * Copy spec file to run directory
 */
export async function copySpecToRun(runId: string, specPath: string): Promise<string> {
  const destPath = join(getRunDir(runId), 'spec.md');
  await copyFile(specPath, destPath);
  return destPath;
}

/**
 * Calculate SHA256 hash of a file
 */
export async function hashFile(filePath: string): Promise<string> {
  const content = await readFile(filePath);
  return createHash('sha256').update(content).digest('hex');
}

/**
 * Calculate SHA256 hash of a string
 */
export function hashString(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

/**
 * Read and parse a JSON file from a run
 */
export async function readRunJson<T>(runId: string, relativePath: string): Promise<T> {
  const filePath = join(getRunDir(runId), relativePath);
  const content = await readFile(filePath, 'utf-8');
  return JSON.parse(content) as T;
}

/**
 * Write a JSON file to a run
 */
export async function writeRunJson(
  runId: string,
  relativePath: string,
  data: unknown
): Promise<string> {
  const filePath = join(getRunDir(runId), relativePath);
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
  return filePath;
}

/**
 * Write a text file to a run
 */
export async function writeRunFile(
  runId: string,
  relativePath: string,
  content: string
): Promise<string> {
  const filePath = join(getRunDir(runId), relativePath);
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, content, 'utf-8');
  return filePath;
}

/**
 * Read the spec.md file from a run
 */
export async function readSpec(runId: string): Promise<string> {
  const specPath = join(getRunDir(runId), 'spec.md');
  return readFile(specPath, 'utf-8');
}

/**
 * Read the manifest.json from a run
 */
export async function readManifest(runId: string): Promise<RunManifest> {
  return readRunJson<RunManifest>(runId, 'manifest.json');
}

/**
 * Write the manifest.json to a run
 */
export async function writeManifest(runId: string, manifest: RunManifest): Promise<string> {
  return writeRunJson(runId, 'manifest.json', manifest);
}

/**
 * List all task files in a run
 */
export async function listTasks(runId: string): Promise<string[]> {
  const tasksDir = join(getRunDir(runId), 'tasks');
  try {
    const files = await readdir(tasksDir);
    return files.filter((f) => f.endsWith('.task.json')).sort();
  } catch {
    return [];
  }
}

/**
 * Read a task file
 */
export async function readTask(runId: string, taskId: string): Promise<Task> {
  return readRunJson<Task>(runId, `tasks/${taskId}.task.json`);
}

/**
 * Write a task file
 */
export async function writeTask(runId: string, task: Task): Promise<string> {
  return writeRunJson(runId, `tasks/${task.id}.task.json`, task);
}

/**
 * Create execution directory for a task
 */
export async function createExecDir(runId: string, taskId: string): Promise<string> {
  const execDir = join(getRunDir(runId), 'executions', taskId);
  await mkdir(execDir, { recursive: true });
  await mkdir(join(execDir, 'artifacts'), { recursive: true });
  return execDir;
}

/**
 * Check if a file exists in a run
 */
export async function runFileExists(runId: string, relativePath: string): Promise<boolean> {
  try {
    await access(join(getRunDir(runId), relativePath));
    return true;
  } catch {
    return false;
  }
}

/**
 * Get file stats for a run file
 */
export async function getRunFileStats(runId: string, relativePath: string) {
  return stat(join(getRunDir(runId), relativePath));
}

/**
 * Load a prompt pack manifest
 */
export async function loadPackManifest(packName: string): Promise<PackManifest> {
  const manifestPath = join(getPacksDir(), packName, 'manifest.json');
  const content = await readFile(manifestPath, 'utf-8');
  return JSON.parse(content) as PackManifest;
}

/**
 * Load a prompt file from a pack
 */
export async function loadPrompt(packName: string, promptFile: string): Promise<string> {
  const promptPath = join(getPacksDir(), packName, promptFile);
  return readFile(promptPath, 'utf-8');
}

/**
 * Load a prompt file using the run manifest's pinned pack info
 * This ensures reproducibility - even if pack prompts change, old runs use their pinned version
 */
export async function loadPromptFromManifest(
  manifest: RunManifest,
  role: 'planner' | 'executor'
): Promise<string> {
  const promptFile = manifest.pack.prompts[role];
  const promptPath = join(getPacksDir(), manifest.pack.path, promptFile);
  return readFile(promptPath, 'utf-8');
}

/**
 * Hash a prompt file from a pack
 */
export async function hashPromptFile(packName: string, promptFile: string): Promise<string> {
  const content = await loadPrompt(packName, promptFile);
  return hashString(content);
}

/**
 * List all runs
 */
export async function listRuns(): Promise<string[]> {
  const runsDir = getRunsDir();
  try {
    const entries = await readdir(runsDir);
    const runs: string[] = [];
    for (const entry of entries) {
      const entryPath = join(runsDir, entry);
      const stats = await stat(entryPath);
      if (stats.isDirectory()) {
        runs.push(entry);
      }
    }
    return runs.sort();
  } catch {
    return [];
  }
}

// Types

export interface RunManifest {
  run_id: string;
  created_at: string;
  spec_hash: string;
  pack: {
    name: string;
    version: string;
    path: string;
    prompts: {
      planner: string;
      executor: string;
    };
    planner_sha256: string;
    executor_sha256: string;
  };
  endpoints: {
    ollama: string;
  };
  models: {
    planner: {
      name: string;
      digest: string;
      size?: number;
      details?: Record<string, unknown>;
    };
    executor: {
      name: string;
      digest: string;
      size?: number;
      details?: Record<string, unknown>;
    };
  };
  generation: {
    temperature: number;
    top_p: number;
    max_tokens: number;
    num_ctx: number;
  };
  policy: {
    offline_only: boolean;
    no_tools: boolean;
    explicit_context_only: boolean;
  };
}

export interface PackManifest {
  name: string;
  version: string;
  description?: string;
  prompts: {
    planner: { file: string; role: string };
    executor: { file: string; role: string };
  };
  generation: {
    temperature: number;
    top_p: number;
    max_tokens: number;
    num_ctx: number;
  };
  policy: {
    offline_only: boolean;
    no_tools: boolean;
    explicit_context_only: boolean;
  };
}

export interface Task {
  id: string;
  milestone_id: string;
  title: string;
  description: string;
  dependencies?: string[];
  expected_artifacts: Array<{
    path: string;
    type: string;
    description?: string;
  }>;
  context_files?: string[];
  instructions?: string;
  status?: 'pending' | 'executed' | 'approved' | 'revise' | 'rejected';
}

export interface Plan {
  plan_id: string;
  spec_hash: string;
  summary?: string;
  milestones: Array<{
    id: string;
    title: string;
    description?: string;
    acceptance_criteria: string[];
    task_ids: string[];
  }>;
  tasks: Task[];
}

export default {
  getRunsDir,
  getPacksDir,
  generateRunId,
  getRunDir,
  runExists,
  createRunDir,
  copySpecToRun,
  hashFile,
  hashString,
  readRunJson,
  writeRunJson,
  writeRunFile,
  readSpec,
  readManifest,
  writeManifest,
  listTasks,
  readTask,
  writeTask,
  createExecDir,
  runFileExists,
  loadPackManifest,
  loadPrompt,
  loadPromptFromManifest,
  hashPromptFile,
  listRuns,
};
