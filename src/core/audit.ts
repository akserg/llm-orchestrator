/**
 * Audit logging for the orchestrator
 */

import { appendFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { getRunDir } from './runStore.js';

export interface AuditEntry {
  timestamp: string;
  command: string;
  role?: 'planner' | 'executor';
  model?: {
    name: string;
    digest: string;
  };
  pack_version?: string;
  request_file?: string;
  response_file?: string;
  details?: Record<string, unknown>;
}

/**
 * Format an audit entry as a single line JSON
 */
function formatEntry(entry: AuditEntry): string {
  return JSON.stringify(entry);
}

/**
 * Append an entry to the audit log
 */
export async function appendAudit(runId: string, entry: AuditEntry): Promise<void> {
  const auditPath = join(getRunDir(runId), 'audit.log');
  await mkdir(dirname(auditPath), { recursive: true });
  
  const line = formatEntry(entry) + '\n';
  await appendFile(auditPath, line, 'utf-8');
}

/**
 * Log a command execution
 */
export async function logCommand(
  runId: string,
  command: string,
  details?: Record<string, unknown>
): Promise<void> {
  await appendAudit(runId, {
    timestamp: new Date().toISOString(),
    command,
    details,
  });
}

/**
 * Log a model call
 */
export async function logModelCall(
  runId: string,
  command: string,
  role: 'planner' | 'executor',
  modelName: string,
  modelDigest: string,
  packVersion: string,
  requestFile: string,
  responseFile: string
): Promise<void> {
  await appendAudit(runId, {
    timestamp: new Date().toISOString(),
    command,
    role,
    model: {
      name: modelName,
      digest: modelDigest,
    },
    pack_version: packVersion,
    request_file: requestFile,
    response_file: responseFile,
  });
}

/**
 * Log an approval action
 */
export async function logApproval(
  runId: string,
  command: string,
  target: string,
  status: string,
  comment?: string
): Promise<void> {
  await appendAudit(runId, {
    timestamp: new Date().toISOString(),
    command,
    details: {
      target,
      status,
      comment,
    },
  });
}

/**
 * Log a warning message (plain text, not JSON)
 */
export async function logWarning(runId: string, message: string): Promise<void> {
  try {
    const auditPath = join(getRunDir(runId), 'audit.log');
    await mkdir(dirname(auditPath), { recursive: true });
    
    const timestamp = new Date().toISOString();
    const line = `${timestamp} WARN ${message}\n`;
    await appendFile(auditPath, line, 'utf-8');
  } catch {
    // Silently continue if logging fails
  }
}

export default {
  appendAudit,
  logCommand,
  logModelCall,
  logApproval,
  logWarning,
};
