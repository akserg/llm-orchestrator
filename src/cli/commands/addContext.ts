/**
 * CLI command: add-context
 * Add files to the context allowlist for a run
 */

import { Command } from 'commander';
import { runExists, readRunJson, writeRunJson, getRunDir } from '../../core/runStore.js';
import { logCommand } from '../../core/audit.js';
import { readFile, access } from 'node:fs/promises';
import { resolve, relative } from 'node:path';

interface ContextAllowlist {
  files: Record<string, string>;
  added_at: Record<string, string>;
}

export function createAddContextCommand(): Command {
  const cmd = new Command('add-context')
    .description('Add a file to the context allowlist for executor tasks')
    .requiredOption('--run <run_id>', 'Run ID')
    .requiredOption('--file <path>', 'Path to file to add (relative to current directory)')
    .option('--as <name>', 'Name to use in context (defaults to file path)')
    .action(async (options) => {
      try {
        // Check run exists
        const exists = await runExists(options.run);
        if (!exists) {
          console.error(`Error: Run not found: ${options.run}`);
          process.exit(1);
        }

        // Check file exists
        const filePath = resolve(options.file);
        try {
          await access(filePath);
        } catch {
          console.error(`Error: File not found: ${options.file}`);
          process.exit(1);
        }

        // Read file content
        const content = await readFile(filePath, 'utf-8');
        const contextName = options.as || options.file;

        // Load or create allowlist
        let allowlist: ContextAllowlist;
        try {
          allowlist = await readRunJson<ContextAllowlist>(options.run, 'context/allowlist.json');
        } catch {
          allowlist = { files: {}, added_at: {} };
        }

        // Add file to allowlist
        allowlist.files[contextName] = content;
        allowlist.added_at[contextName] = new Date().toISOString();

        // Save allowlist
        await writeRunJson(options.run, 'context/allowlist.json', allowlist);

        // Log command
        await logCommand(options.run, 'add-context', {
          file: options.file,
          context_name: contextName,
          size: content.length,
        });

        console.log(`✓ Added to context allowlist: ${contextName}`);
        console.log(`  Size: ${content.length} bytes`);
        console.log('');
        console.log('Tasks with this file in context_files will now receive its content.');
      } catch (error) {
        console.error('Error:', error instanceof Error ? error.message : error);
        process.exit(1);
      }
    });

  return cmd;
}

export function createListContextCommand(): Command {
  const cmd = new Command('list-context')
    .description('List files in the context allowlist')
    .requiredOption('--run <run_id>', 'Run ID')
    .action(async (options) => {
      try {
        const exists = await runExists(options.run);
        if (!exists) {
          console.error(`Error: Run not found: ${options.run}`);
          process.exit(1);
        }

        let allowlist: ContextAllowlist;
        try {
          allowlist = await readRunJson<ContextAllowlist>(options.run, 'context/allowlist.json');
        } catch {
          console.log('No context files in allowlist.');
          return;
        }

        const files = Object.keys(allowlist.files);
        if (files.length === 0) {
          console.log('No context files in allowlist.');
          return;
        }

        console.log('Context allowlist:');
        for (const file of files) {
          const size = allowlist.files[file].length;
          const added = allowlist.added_at[file] || 'unknown';
          console.log(`  - ${file} (${size} bytes, added ${added})`);
        }
      } catch (error) {
        console.error('Error:', error instanceof Error ? error.message : error);
        process.exit(1);
      }
    });

  return cmd;
}

export default { createAddContextCommand, createListContextCommand };
