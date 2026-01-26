/**
 * Render plan.md from plan.response.json and manifest
 */

import { Plan, RunManifest, Task, readTask } from '../runStore.js';
import { readPlanApproval } from '../approvals.js';
import { getTaskStatus } from '../approvals.js';

/**
 * Render plan.md content
 */
export async function planToMarkdown(
  runId: string,
  plan: Plan,
  manifest: RunManifest
): Promise<string> {
  // Get plan approval status
  const approval = await readPlanApproval(runId);
  const status = approval?.status === 'approved' ? 'approved' : 'pending';

  // Build header
  const header = `# Plan

Run: ${manifest.run_id}
Pack: ${manifest.pack.name}@${manifest.pack.version}
Planner: ${manifest.models.planner.name} (sha256:${manifest.models.planner.digest.slice(0, 16)}...)
Executor: ${manifest.models.executor.name} (sha256:${manifest.models.executor.digest.slice(0, 16)}...)
Status: ${status}
`;

  // Build summary
  const summary = plan.summary ? `## Summary\n\n${plan.summary}\n` : '## Summary\n\n(none)\n';

  // Build milestones
  const milestones = plan.milestones.map(m => {
    return `- ${m.id}: ${m.title} (${m.task_ids.length} tasks)`;
  }).join('\n');

  // Build tasks table
  // Get task statuses
  const taskStatuses = new Map<string, string>();
  await Promise.all(
    plan.tasks.map(async (task) => {
      const status = await getTaskStatus(runId, task.id);
      taskStatuses.set(task.id, status);
    })
  );

  // Build table rows - read from normalized task files, not plan response
  const tableRows = await Promise.all(
    plan.tasks.map(async (task) => {
      const status = taskStatuses.get(task.id) || 'pending';
      const dependsOn = task.dependencies && task.dependencies.length > 0 
        ? task.dependencies.join(', ') 
        : '-';
      
      // Read normalized task file to get actual expected_artifacts
      let artifacts: string;
      try {
        const normalizedTask = await readTask(runId, task.id);
        artifacts = normalizedTask.expected_artifacts.map(a => a.path).join(', ');
      } catch {
        // Fallback to plan response if task file doesn't exist yet
        artifacts = task.expected_artifacts.map(a => a.path).join(', ');
      }
      
      return `| ${task.id} | ${escapeMarkdown(task.title)} | ${task.milestone_id} | ${dependsOn} | ${artifacts} | ${status} |`;
    })
  );

  const tasksTable = `## Tasks

| Task | Title | Type | Depends On | Expected Artifacts | Status |
|------|-------|------|------------|--------------------|--------|
${tableRows.join('\n')}
`;

  return `${header}\n${summary}\n## Milestones\n\n${milestones}\n\n${tasksTable}`;
}

/**
 * Escape markdown special characters in table cells
 */
function escapeMarkdown(text: string): string {
  return text
    .replace(/\|/g, '\\|')
    .replace(/\n/g, ' ');
}
