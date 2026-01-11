/**
 * CLI command: plan
 * Generate a plan from the specification
 */

import { Command } from 'commander';
import { generatePlan } from '../../core/orchestrator.js';
import { runExists } from '../../core/runStore.js';

export function createPlanCommand(): Command {
  const cmd = new Command('plan')
    .description('Generate a plan from the specification')
    .requiredOption('--run <run_id>', 'Run ID to generate plan for')
    .action(async (options) => {
      try {
        // Check run exists
        const exists = await runExists(options.run);
        if (!exists) {
          console.error(`Error: Run not found: ${options.run}`);
          process.exit(1);
        }

        console.log(`Generating plan for run: ${options.run}`);
        console.log('Calling planner model...');

        const result = await generatePlan(options.run);

        if (!result.success) {
          console.error('');
          console.error('✗ Plan generation failed');
          console.error(`  Error: ${result.error}`);
          console.error(`  Raw response saved to: ${result.responseFile}`);
          process.exit(1);
        }

        console.log('');
        console.log('✓ Plan generated successfully');
        console.log(`  Request: ${result.requestFile}`);
        console.log(`  Response: ${result.responseFile}`);
        console.log('');

        if (result.plan) {
          console.log('Plan summary:');
          console.log(`  ${result.plan.summary || '(no summary)'}`);
          console.log('');
          console.log('Milestones:');
          for (const milestone of result.plan.milestones) {
            console.log(`  ${milestone.id}: ${milestone.title} (${milestone.task_ids.length} tasks)`);
          }
          console.log('');
          console.log(`Tasks generated: ${result.plan.tasks.length}`);
        }

        console.log('');
        console.log('Next step:');
        console.log(`  orchestrator approve-plan --run ${options.run}`);
        console.log('  or');
        console.log(`  orchestrator revise-plan --run ${options.run} --comment "..."`);
      } catch (error) {
        console.error('Error:', error instanceof Error ? error.message : error);
        process.exit(1);
      }
    });

  return cmd;
}

export default createPlanCommand;
