/**
 * CLI commands: approve-plan, revise-plan, reject-plan
 * Plan approval management
 */

import { Command } from 'commander';
import { writePlanApproval, ApprovalStatus } from '../../core/approvals.js';
import { logApproval } from '../../core/audit.js';
import { runExists, runFileExists } from '../../core/runStore.js';

function createPlanApprovalCommand(
  name: string,
  status: ApprovalStatus,
  description: string
): Command {
  const cmd = new Command(name)
    .description(description)
    .requiredOption('--run <run_id>', 'Run ID')
    .option('--comment <text>', 'Optional comment')
    .action(async (options) => {
      try {
        // Check run exists
        const exists = await runExists(options.run);
        if (!exists) {
          console.error(`Error: Run not found: ${options.run}`);
          process.exit(1);
        }

        // Check plan exists
        const planExists = await runFileExists(options.run, 'plan/plan.response.json');
        if (!planExists) {
          console.error('Error: No plan found. Run: orchestrator plan --run <run_id>');
          process.exit(1);
        }

        // Write approval
        const approvalPath = await writePlanApproval(
          options.run,
          status,
          options.comment
        );

        // Log approval
        await logApproval(options.run, name, 'plan', status, options.comment);

        console.log(`✓ Plan ${status}`);
        console.log(`  Approval saved to: ${approvalPath}`);

        if (status === 'approved') {
          console.log('');
          console.log('Next step:');
          console.log(`  orchestrator run-task --run ${options.run} --task T001`);
        } else if (status === 'revise') {
          console.log('');
          console.log('Next step:');
          console.log(`  Re-run: orchestrator plan --run ${options.run}`);
        }
      } catch (error) {
        console.error('Error:', error instanceof Error ? error.message : error);
        process.exit(1);
      }
    });

  return cmd;
}

export function createApprovePlanCommand(): Command {
  return createPlanApprovalCommand(
    'approve-plan',
    'approved',
    'Approve the generated plan'
  );
}

export function createRevisePlanCommand(): Command {
  return createPlanApprovalCommand(
    'revise-plan',
    'revise',
    'Request revision of the plan'
  );
}

export function createRejectPlanCommand(): Command {
  return createPlanApprovalCommand(
    'reject-plan',
    'rejected',
    'Reject the plan'
  );
}

export default {
  createApprovePlanCommand,
  createRevisePlanCommand,
  createRejectPlanCommand,
};
