/**
 * Render exec.md from exec.response.json
 */

import { RunManifest } from '../runStore.js';
import { readTaskApproval } from '../approvals.js';

export interface ExecResponse {
  task_id: string;
  result: 'success' | 'partial' | 'needs_info' | 'error';
  summary?: string;
  details?: string;
  artifacts: Array<{ path: string; type: string; description?: string; sha256?: string }>;
  artifact_contents?: Array<{ path: string; content: string; encoding?: string }>;
  normalizations?: Array<{ path: string; changes: string[] }>;
  needs_info_questions?: Array<{ question: string; context?: string }>;
  error_message?: string;
  notes?: string;
}

/**
 * Render exec.md content
 */
export async function execToMarkdown(
  runId: string,
  taskId: string,
  execResponse: ExecResponse,
  manifest: RunManifest,
  taskTitle?: string
): Promise<string> {
  // Get task approval status
  const approval = await readTaskApproval(runId, taskId);
  const isApproved = approval?.status === 'approved';

  // Build header
  const header = `# Execution — ${taskId}

Run: ${manifest.run_id}
Task: ${taskId}${taskTitle ? ` — ${taskTitle}` : ''}
Executor: ${manifest.models.executor.name} (sha256:${manifest.models.executor.digest.slice(0, 16)}...)
Result: ${execResponse.result}
`;

  // Build artifacts list
  const artifacts = execResponse.artifacts.map(a => {
    const hasRaw = execResponse.artifact_contents?.some(
      ac => ac.path === a.path.replace(/\.(diff|patch)$/, '.raw.$1')
    );
    const artifactLine = `- ${a.path}${a.sha256 ? ` (sha256:${a.sha256.slice(0, 16)}...)` : ''}`;
    const rawLine = hasRaw ? `  - ${a.path.replace(/\.(diff|patch)$/, '.raw.$1')}` : '';
    return artifactLine + (rawLine ? '\n' + rawLine : '');
  }).join('\n');

  // Build normalizations section
  const normalizations = execResponse.normalizations && execResponse.normalizations.length > 0
    ? execResponse.normalizations.map(n => `- ${n.path}: ${n.changes.join(', ')}`).join('\n')
    : '(none)';

  // Build next action hint
  const nextAction = isApproved 
    ? '(none)'
    : 'approve-task / revise-task';

  return `${header}\n## Artifacts\n\n${artifacts}\n\n## Normalizations\n\n${normalizations}\n\n## Next Action\n\n${nextAction}\n`;
}
