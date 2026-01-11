/**
 * Approval management for plans and tasks
 */

import { readRunJson, writeRunJson, runFileExists } from './runStore.js';

export type ApprovalStatus = 'approved' | 'revise' | 'rejected';

export interface Approval {
  status: ApprovalStatus;
  at: string;
  by: string;
  comment?: string;
}

/**
 * Get current username (from environment or default)
 */
function getCurrentUser(): string {
  return process.env.USER || process.env.USERNAME || 'unknown';
}

/**
 * Create an approval object
 */
export function createApproval(status: ApprovalStatus, comment?: string): Approval {
  return {
    status,
    at: new Date().toISOString(),
    by: getCurrentUser(),
    comment,
  };
}

/**
 * Write plan approval
 */
export async function writePlanApproval(
  runId: string,
  status: ApprovalStatus,
  comment?: string
): Promise<string> {
  const approval = createApproval(status, comment);
  return writeRunJson(runId, 'plan/plan.approval.json', approval);
}

/**
 * Read plan approval
 */
export async function readPlanApproval(runId: string): Promise<Approval | null> {
  const exists = await runFileExists(runId, 'plan/plan.approval.json');
  if (!exists) {
    return null;
  }
  return readRunJson<Approval>(runId, 'plan/plan.approval.json');
}

/**
 * Check if plan is approved
 */
export async function isPlanApproved(runId: string): Promise<boolean> {
  const approval = await readPlanApproval(runId);
  return approval?.status === 'approved';
}

/**
 * Write task approval
 */
export async function writeTaskApproval(
  runId: string,
  taskId: string,
  status: ApprovalStatus,
  comment?: string
): Promise<string> {
  const approval = createApproval(status, comment);
  return writeRunJson(runId, `executions/${taskId}/approval.json`, approval);
}

/**
 * Read task approval
 */
export async function readTaskApproval(runId: string, taskId: string): Promise<Approval | null> {
  const exists = await runFileExists(runId, `executions/${taskId}/approval.json`);
  if (!exists) {
    return null;
  }
  return readRunJson<Approval>(runId, `executions/${taskId}/approval.json`);
}

/**
 * Check if task is approved
 */
export async function isTaskApproved(runId: string, taskId: string): Promise<boolean> {
  const approval = await readTaskApproval(runId, taskId);
  return approval?.status === 'approved';
}

/**
 * Check if task has been executed (has exec.response.json)
 */
export async function isTaskExecuted(runId: string, taskId: string): Promise<boolean> {
  return runFileExists(runId, `executions/${taskId}/exec.response.json`);
}

/**
 * Get task status based on files present
 */
export async function getTaskStatus(
  runId: string,
  taskId: string
): Promise<'pending' | 'executed' | 'approved' | 'revise' | 'rejected'> {
  const executed = await isTaskExecuted(runId, taskId);
  if (!executed) {
    return 'pending';
  }

  const approval = await readTaskApproval(runId, taskId);
  if (!approval) {
    return 'executed';
  }

  return approval.status as 'approved' | 'revise' | 'rejected';
}

export default {
  createApproval,
  writePlanApproval,
  readPlanApproval,
  isPlanApproved,
  writeTaskApproval,
  readTaskApproval,
  isTaskApproved,
  isTaskExecuted,
  getTaskStatus,
};
