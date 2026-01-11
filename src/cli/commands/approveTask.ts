/**
 * CLI commands: approve-task, revise-task, reject-task
 * Task approval management
 */

import { Command } from 'commander';
import { writeTaskApproval, ApprovalStatus, isTaskExecuted } from '../../core/approvals.js';
import { logApproval } from '../../core/audit.js';
import { runExists, runFileExists } from '../../core/runStore.js';

function createTaskApprovalCommand(
  name: string,
  status: ApprovalStatus,
  description: string
): Command {
  const cmd = new Command(name)
    .description(description)
    .requiredOption('--run <run_id>', 'Run ID')
    .requiredOption('--task <task_id>', 'Task ID (e.g., T001)')
    .option('--comment <text>', 'Optional comment')
    .action(async (options) => {
      try {
        // Check run exists
        const exists = await runExists(options.run);
        if (!exists) {
          console.error(`Error: Run not found: ${options.run}`);
          process.exit(1);
        }

        // Check task exists
        const taskExists = await runFileExists(
          options.run,
          `tasks/${options.task}.task.json`
        );
        if (!taskExists) {
          console.error(`Error: Task not found: ${options.task}`);
          process.exit(1);
        }

        // Check task was executed
        const executed = await isTaskExecuted(options.run, options.task);
        if (!executed) {
          console.error(
            `Error: Task ${options.task} has not been executed yet. ` +
              `Run: orchestrator run-task --run ${options.run} --task ${options.task}`
          );
          process.exit(1);
        }

        // Write approval
        const approvalPath = await writeTaskApproval(
          options.run,
          options.task,
          status,
          options.comment
        );

        // Log approval
        await logApproval(
          options.run,
          name,
          `task:${options.task}`,
          status,
          options.comment
        );

        console.log(`✓ Task ${options.task} ${status}`);
        console.log(`  Approval saved to: ${approvalPath}`);

        if (status === 'approved') {
          console.log('');
          console.log('Check status:');
          console.log(`  orchestrator status --run ${options.run}`);
        } else if (status === 'revise') {
          console.log('');
          console.log('Next step:');
          console.log(`  Re-run: orchestrator run-task --run ${options.run} --task ${options.task}`);
        }
      } catch (error) {
        console.error('Error:', error instanceof Error ? error.message : error);
        process.exit(1);
      }
    });

  return cmd;
}

export function createApproveTaskCommand(): Command {
  return createTaskApprovalCommand(
    'approve-task',
    'approved',
    'Approve a task execution'
  );
}

export function createReviseTaskCommand(): Command {
  return createTaskApprovalCommand(
    'revise-task',
    'revise',
    'Request revision of a task'
  );
}

export function createRejectTaskCommand(): Command {
  return createTaskApprovalCommand(
    'reject-task',
    'rejected',
    'Reject a task execution'
  );
}

export default {
  createApproveTaskCommand,
  createReviseTaskCommand,
  createRejectTaskCommand,
};
