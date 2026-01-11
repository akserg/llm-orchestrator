/**
 * CLI command: run-task
 * Execute a single task
 */

import { Command } from 'commander';
import { executeTask } from '../../core/orchestrator.js';
import { runExists } from '../../core/runStore.js';

export function createRunTaskCommand(): Command {
  const cmd = new Command('run-task')
    .description('Execute a single task')
    .requiredOption('--run <run_id>', 'Run ID')
    .requiredOption('--task <task_id>', 'Task ID (e.g., T001)')
    .action(async (options) => {
      try {
        // Check run exists
        const exists = await runExists(options.run);
        if (!exists) {
          console.error(`Error: Run not found: ${options.run}`);
          process.exit(1);
        }

        console.log(`Executing task ${options.task} in run ${options.run}`);
        console.log('Calling executor model...');

        const result = await executeTask(options.run, options.task);

        if (!result.success) {
          console.error('');
          console.error('✗ Task execution failed');
          console.error(`  Error: ${result.error}`);
          console.error(`  Raw response saved to: ${result.responseFile}`);
          process.exit(1);
        }

        console.log('');
        console.log('✓ Task executed successfully');
        console.log(`  Request: ${result.requestFile}`);
        console.log(`  Response: ${result.responseFile}`);
        console.log('');

        if (result.result) {
          console.log(`Result: ${result.result.result}`);
          if (result.result.summary) {
            console.log(`Summary: ${result.result.summary}`);
          }
          console.log('');

          if (result.result.artifacts.length > 0) {
            console.log('Artifacts:');
            for (const artifact of result.result.artifacts) {
              console.log(`  - ${artifact.path} (${artifact.type})`);
            }
          }

          if (result.result.result === 'needs_info') {
            console.log('');
            console.log('⚠ Executor needs additional information.');
            console.log('Review the response file for questions.');
          }
        }

        console.log('');
        console.log('Next step:');
        console.log(`  orchestrator approve-task --run ${options.run} --task ${options.task}`);
        console.log('  or');
        console.log(`  orchestrator revise-task --run ${options.run} --task ${options.task} --comment "..."`);
      } catch (error) {
        console.error('Error:', error instanceof Error ? error.message : error);
        process.exit(1);
      }
    });

  return cmd;
}

export default createRunTaskCommand;
