/**
 * CLI command: init
 * Initialize a new orchestrator run
 */

import { Command } from 'commander';
import { initRun } from '../../core/orchestrator.js';
import { access } from 'node:fs/promises';

export function createInitCommand(): Command {
  const cmd = new Command('init')
    .description('Initialize a new orchestrator run')
    .requiredOption('--spec <path>', 'Path to the specification file (spec.md)')
    .option('--run-id <id>', 'Optional run ID (auto-generated if not provided)')
    .option(
      '--ollama-endpoint <url>',
      'Ollama API endpoint',
      'http://127.0.0.1:11434'
    )
    .requiredOption('--planner-model <model>', 'Model name for the planner role')
    .requiredOption('--executor-model <model>', 'Model name for the executor role')
    .option('--pack <name>', 'Prompt pack to use', 'core')
    .action(async (options) => {
      try {
        // Check spec file exists
        try {
          await access(options.spec);
        } catch {
          console.error(`Error: Spec file not found: ${options.spec}`);
          process.exit(1);
        }

        console.log('Initializing run...');
        console.log(`  Spec: ${options.spec}`);
        console.log(`  Ollama endpoint: ${options.ollamaEndpoint}`);
        console.log(`  Planner model: ${options.plannerModel}`);
        console.log(`  Executor model: ${options.executorModel}`);

        const result = await initRun({
          specPath: options.spec,
          runId: options.runId,
          ollamaEndpoint: options.ollamaEndpoint,
          plannerModel: options.plannerModel,
          executorModel: options.executorModel,
          packName: options.pack,
        });

        console.log('');
        console.log('✓ Run initialized successfully');
        console.log(`  Run ID: ${result.runId}`);
        console.log(`  Run directory: ${result.runDir}`);
        console.log('');
        console.log('Next step:');
        console.log(`  orchestrator plan --run ${result.runId}`);
      } catch (error) {
        console.error('Error:', error instanceof Error ? error.message : error);
        process.exit(1);
      }
    });

  return cmd;
}

export default createInitCommand;
