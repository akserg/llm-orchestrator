/**
 * CLI command: doctor
 * Validate the local environment and optionally a specific run configuration
 */

import { Command } from 'commander';
import { OllamaModelInfoClient } from '../../providers/ollamaModelInfo.js';
import { readManifest, runExists, getRunsDir, getPacksDir } from '../../core/runStore.js';
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, '..', '..', '..');

interface CheckResult {
  success: boolean;
  warning: boolean;
  message: string;
}

/**
 * Check Ollama reachability and list models
 */
async function checkOllama(endpoint: string): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  const client = new OllamaModelInfoClient(endpoint, 5000); // 5 second timeout

  try {
    const models = await client.listModels();
    
    if (models.length === 0) {
      results.push({
        success: false,
        warning: false,
        message: `Ollama reachable: ${endpoint} but no models found. Install models with: ollama pull <model-name>`,
      });
    } else {
      results.push({
        success: true,
        warning: false,
        message: `Ollama reachable: ${endpoint}`,
      });

      // Truncate model list if too many
      const modelNames = models.map(m => m.name);
      const displayNames = modelNames.length > 10 
        ? [...modelNames.slice(0, 10), `... and ${modelNames.length - 10} more`]
        : modelNames;

      results.push({
        success: true,
        warning: false,
        message: `Ollama models found: ${displayNames.join(', ')}`,
      });
    }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    results.push({
      success: false,
      warning: false,
      message: `Ollama not reachable: ${endpoint}. Is it running? Try: ollama serve`,
    });
  }

  return results;
}

/**
 * Check if a file exists and is readable
 */
async function checkFileExists(filePath: string, description: string): Promise<CheckResult> {
  try {
    await access(filePath);
    return {
      success: true,
      warning: false,
      message: `${description}: ${filePath}`,
    };
  } catch {
    return {
      success: false,
      warning: false,
      message: `Pack file missing: ${filePath}`,
    };
  }
}

/**
 * Validate run manifest and related files
 */
async function validateRun(runId: string, ollamaEndpoint: string): Promise<CheckResult[]> {
  const results: CheckResult[] = [];

  // Check run exists
  const exists = await runExists(runId);
  if (!exists) {
    results.push({
      success: false,
      warning: false,
      message: `Run not found: ${runId}`,
    });
    return results;
  }

  // Read manifest
  let manifest;
  try {
    manifest = await readManifest(runId);
  } catch (error) {
    results.push({
      success: false,
      warning: false,
      message: `Cannot read manifest.json for run ${runId}`,
    });
    return results;
  }

  results.push({
    success: true,
    warning: false,
    message: `Run manifest found: ${runId}`,
  });

  // Validate pack files
  // pack.path is relative to packs directory (e.g., "core" -> "packs/core")
  const packPath = join(getPacksDir(), manifest.pack.path);
  const packFiles = [
    { path: join(packPath, 'manifest.json'), desc: 'Pack manifest' },
    { path: join(packPath, 'planner.system.txt'), desc: 'Planner prompt' },
    { path: join(packPath, 'executor.system.txt'), desc: 'Executor prompt' },
  ];

  for (const file of packFiles) {
    const check = await checkFileExists(file.path, file.desc);
    results.push(check);
  }

  // Validate models exist in Ollama
  const client = new OllamaModelInfoClient(ollamaEndpoint, 5000);
  let availableModels: string[] = [];
  
  try {
    const models = await client.listModels();
    availableModels = models.map(m => m.name);
  } catch {
    // Ollama check already failed in global checks, skip model validation
    return results;
  }

  // Check planner model
  const plannerModel = manifest.models.planner.name;
  const plannerExists = availableModels.some(m => m === plannerModel || m.startsWith(plannerModel + ':'));
  
  if (plannerExists) {
    results.push({
      success: true,
      warning: false,
      message: `Planner model found: ${plannerModel}`,
    });

    // Check digest if present
    if (manifest.models.planner.digest) {
      try {
        const model = await client.findModel(plannerModel);
        if (model) {
          const expectedDigest = manifest.models.planner.digest.replace(/^sha256:/, '');
          const actualDigest = model.digest.replace(/^sha256:/, '');
          
          if (expectedDigest === actualDigest) {
            results.push({
              success: true,
              warning: false,
              message: `Planner model digest matches`,
            });
          } else {
            results.push({
              success: true,
              warning: true,
              message: `Planner model digest differs (name matches)`,
            });
          }
        }
      } catch {
        // Skip digest check if model lookup fails
      }
    }
  } else {
    results.push({
      success: false,
      warning: false,
      message: `Planner model not found: ${plannerModel}. Available models: ${availableModels.slice(0, 5).join(', ')}${availableModels.length > 5 ? '...' : ''}`,
    });
  }

  // Check executor model
  const executorModel = manifest.models.executor.name;
  const executorExists = availableModels.some(m => m === executorModel || m.startsWith(executorModel + ':'));
  
  if (executorExists) {
    results.push({
      success: true,
      warning: false,
      message: `Executor model found: ${executorModel}`,
    });

    // Check digest if present
    if (manifest.models.executor.digest) {
      try {
        const model = await client.findModel(executorModel);
        if (model) {
          const expectedDigest = manifest.models.executor.digest.replace(/^sha256:/, '');
          const actualDigest = model.digest.replace(/^sha256:/, '');
          
          if (expectedDigest === actualDigest) {
            results.push({
              success: true,
              warning: false,
              message: `Executor model digest matches`,
            });
          } else {
            results.push({
              success: true,
              warning: true,
              message: `Executor model digest differs (name matches)`,
            });
          }
        }
      } catch {
        // Skip digest check if model lookup fails
      }
    }
  } else {
    results.push({
      success: false,
      warning: false,
      message: `Executor model not found: ${executorModel}. Available models: ${availableModels.slice(0, 5).join(', ')}${availableModels.length > 5 ? '...' : ''}`,
    });
  }

  return results;
}

export function createDoctorCommand(): Command {
  const cmd = new Command('doctor')
    .description('Validate the local environment and optionally a specific run configuration')
    .option('--run <run_id>', 'Optional run ID to validate')
    .option('--ollama-endpoint <url>', 'Ollama API endpoint', 'http://127.0.0.1:11434')
    .option('--verbose', 'Show detailed error information')
    .action(async (options) => {
      try {
        const results: CheckResult[] = [];

        // Always perform global checks
        const ollamaResults = await checkOllama(options.ollamaEndpoint);
        results.push(...ollamaResults);

        // If run ID provided, perform run-specific checks
        if (options.run) {
          const runResults = await validateRun(options.run, options.ollamaEndpoint);
          results.push(...runResults);
        }

        // Print results
        let hasFailures = false;
        for (const result of results) {
          if (result.success) {
            if (result.warning) {
              console.log(`⚠️  ${result.message}`);
            } else {
              console.log(`✅ ${result.message}`);
            }
          } else {
            console.log(`❌ ${result.message}`);
            hasFailures = true;
          }
        }

        // Exit with appropriate code
        if (hasFailures) {
          process.exit(1);
        } else {
          process.exit(0);
        }
      } catch (error) {
        if (options.verbose) {
          console.error('Error:', error instanceof Error ? error.stack : error);
        } else {
          console.error('Error:', error instanceof Error ? error.message : error);
        }
        process.exit(1);
      }
    });

  return cmd;
}

export default createDoctorCommand;
