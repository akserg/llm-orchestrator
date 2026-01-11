/**
 * JSON Schema validation utilities
 */

import { Ajv, ValidateFunction, ErrorObject } from 'ajv';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Singleton Ajv instance
let ajv: Ajv | null = null;

function getAjv(): Ajv {
  if (!ajv) {
    ajv = new Ajv({
      allErrors: true,
      strict: true,
      strictSchema: true,
    });
  }
  return ajv;
}

// Cache for compiled validators
const validatorCache = new Map<string, ValidateFunction>();

/**
 * Get the path to the schemas directory
 */
export function getSchemasDir(): string {
  return join(__dirname, '..', '..', 'docs', 'schemas');
}

/**
 * Load a JSON schema file
 */
export async function loadSchema(schemaName: string): Promise<object> {
  const schemaPath = join(getSchemasDir(), schemaName);
  const content = await readFile(schemaPath, 'utf-8');
  return JSON.parse(content);
}

/**
 * Get or create a validator for a schema
 */
export async function getValidator(schemaName: string): Promise<ValidateFunction> {
  if (validatorCache.has(schemaName)) {
    return validatorCache.get(schemaName)!;
  }

  const schema = await loadSchema(schemaName);
  const validator = getAjv().compile(schema);
  validatorCache.set(schemaName, validator);
  return validator;
}

/**
 * Validate data against a schema
 */
export async function validate(
  schemaName: string,
  data: unknown
): Promise<ValidationResult> {
  const validator = await getValidator(schemaName);
  const valid = validator(data);

  return {
    valid,
    errors: valid ? null : formatErrors(validator.errors || []),
    rawErrors: validator.errors || null,
  };
}

/**
 * Validate plan output
 */
export async function validatePlan(data: unknown): Promise<ValidationResult> {
  return validate('plan.schema.json', data);
}

/**
 * Validate task
 */
export async function validateTask(data: unknown): Promise<ValidationResult> {
  return validate('task.schema.json', data);
}

/**
 * Validate executor result
 */
export async function validateExecuteResult(data: unknown): Promise<ValidationResult> {
  return validate('execute-result.schema.json', data);
}

/**
 * Format AJV errors into readable messages
 */
function formatErrors(errors: ErrorObject[]): string[] {
  return errors.map((err) => {
    const path = err.instancePath || '(root)';
    return `${path}: ${err.message}`;
  });
}

export interface ValidationResult {
  valid: boolean;
  errors: string[] | null;
  rawErrors: ErrorObject[] | null;
}

/**
 * Schema names for reference
 */
export const SchemaNames = {
  PLAN: 'plan.schema.json',
  TASK: 'task.schema.json',
  EXECUTE_RESULT: 'execute-result.schema.json',
} as const;

/**
 * Create a simplified schema for Ollama's format parameter
 * Removes unsupported features like $schema, $id, pattern, additionalProperties
 */
export function simplifySchemaForOllama(schema: object): object {
  return stripUnsupportedFields(JSON.parse(JSON.stringify(schema)));
}

function stripUnsupportedFields(obj: Record<string, unknown>): Record<string, unknown> {
  // Remove metadata and unsupported constraints
  delete obj['$schema'];
  delete obj['$id'];
  delete obj['pattern'];
  delete obj['additionalProperties'];
  delete obj['minItems'];
  delete obj['default'];
  
  // Recursively process nested objects
  for (const key of Object.keys(obj)) {
    const value = obj[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      obj[key] = stripUnsupportedFields(value as Record<string, unknown>);
    } else if (Array.isArray(value)) {
      obj[key] = value.map((item) => {
        if (item && typeof item === 'object') {
          return stripUnsupportedFields(item as Record<string, unknown>);
        }
        return item;
      });
    }
  }
  
  return obj;
}

/**
 * Load and simplify a schema for Ollama
 */
export async function loadSchemaForOllama(schemaName: string): Promise<object> {
  const schema = await loadSchema(schemaName);
  return simplifySchemaForOllama(schema);
}

export default {
  validate,
  validatePlan,
  validateTask,
  validateExecuteResult,
  loadSchema,
  loadSchemaForOllama,
  simplifySchemaForOllama,
  getSchemasDir,
};
