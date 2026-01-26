/**
 * Render patch.md from patch.diff
 */

/**
 * Render patch.md content
 */
export function patchToMarkdown(taskId: string, patchDiff: string): string {
  // Parse diff to get stats
  const lines = patchDiff.split('\n');
  let filesChanged = 0;
  let insertions = 0;
  let deletions = 0;
  let inHunk = false;

  for (const line of lines) {
    if (line.startsWith('diff --git')) {
      filesChanged++;
      inHunk = false;
    } else if (line.startsWith('@@')) {
      inHunk = true;
    } else if (inHunk) {
      if (line.startsWith('+') && !line.startsWith('+++')) {
        insertions++;
      } else if (line.startsWith('-') && !line.startsWith('---')) {
        deletions++;
      }
    }
  }

  // Build header
  const header = `# Patch — ${taskId}

Files changed: ${filesChanged}
Insertions: ${insertions}
Deletions: ${deletions}
`;

  // Clean diff content (remove absolute paths if present)
  const cleanedDiff = patchDiff
    .split('\n')
    .map(line => {
      // Remove absolute paths from diff headers
      if (line.startsWith('---') || line.startsWith('+++')) {
        return line.replace(/^([-+]{3})\s+\S+\/([^\/]+)$/, '$1 $2');
      }
      return line;
    })
    .join('\n');

  return `${header}\n\`\`\`diff\n${cleanedDiff}\n\`\`\`\n`;
}
