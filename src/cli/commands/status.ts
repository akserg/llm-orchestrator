/**
 * CLI command: status
 * Show the status of a run
 */

import { Command } from 'commander';
import { getStatus } from '../../core/orchestrator.js';
import { runExists } from '../../core/runStore.js';

export function createStatusCommand(): Command {
  const cmd = new Command('status')
    .description('Show the status of a run')
    .requiredOption('--run <run_id>', 'Run ID')
    .action(async (options) => {
      try {
        // Check run exists
        const exists = await runExists(options.run);
        if (!exists) {
          console.error(`Error: Run not found: ${options.run}`);
          process.exit(1);
        }

        const status = await getStatus(options.run);

        console.log(`Run: ${status.runId}`);
        console.log(`Created: ${status.createdAt}`);
        console.log('');

        console.log(`Plan status: ${status.planStatus}`);
        console.log('');

        if (status.milestones.length > 0) {
          console.log('Milestones:');
          for (const m of status.milestones) {
            const progress = `${m.tasksApproved}/${m.tasksTotal}`;
            const complete = m.tasksApproved === m.tasksTotal ? '✓' : ' ';
            console.log(`  ${complete} ${m.id}: ${m.title} [${progress}]`);
          }
          console.log('');
        }

        console.log('Tasks:');
        console.log(`  Total:    ${status.tasks.total}`);
        console.log(`  Pending:  ${status.tasks.pending}`);
        console.log(`  Executed: ${status.tasks.executed}`);
        console.log(`  Approved: ${status.tasks.approved}`);
        console.log(`  Revise:   ${status.tasks.revise}`);
        console.log(`  Rejected: ${status.tasks.rejected}`);
      } catch (error) {
        console.error('Error:', error instanceof Error ? error.message : error);
        process.exit(1);
      }
    });

  return cmd;
}

export default createStatusCommand;
