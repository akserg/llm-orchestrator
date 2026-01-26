#!/usr/bin/env node

/**
 * Local Orchestrator CLI
 * Main entry point
 */

import { Command } from 'commander';
import {
  createInitCommand,
  createPlanCommand,
  createApprovePlanCommand,
  createRevisePlanCommand,
  createRejectPlanCommand,
  createRunTaskCommand,
  createApproveTaskCommand,
  createReviseTaskCommand,
  createRejectTaskCommand,
  createStatusCommand,
  createAddContextCommand,
  createListContextCommand,
  createDoctorCommand,
} from './commands/index.js';

const program = new Command();

program
  .name('orchestrator')
  .description('CLI orchestrator with Planner/Executor roles and manual gating')
  .version('0.1.0');

// Add all commands
program.addCommand(createInitCommand());
program.addCommand(createPlanCommand());
program.addCommand(createApprovePlanCommand());
program.addCommand(createRevisePlanCommand());
program.addCommand(createRejectPlanCommand());
program.addCommand(createRunTaskCommand());
program.addCommand(createApproveTaskCommand());
program.addCommand(createReviseTaskCommand());
program.addCommand(createRejectTaskCommand());
program.addCommand(createStatusCommand());
program.addCommand(createAddContextCommand());
program.addCommand(createListContextCommand());
program.addCommand(createDoctorCommand());

// Parse arguments
program.parse();
