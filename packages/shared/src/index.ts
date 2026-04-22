import { z } from 'zod';
import { readFileSync } from 'fs';
import { join } from 'path';

export const FleetConfigSchema = z.object({
  testCommand: z.string(),
  buildCommand: z.string(),
  lintCommand: z.string(),
  branchPattern: z.string(),
  contextPaths: z.array(z.string()),
  prTemplatePath: z.string().optional(),
});

export type FleetConfig = z.infer<typeof FleetConfigSchema>;

export function readFleetConfig(cwd: string = process.cwd()): FleetConfig {
  const configPath = join(cwd, '.fleet', 'config.json');
  const raw = JSON.parse(readFileSync(configPath, 'utf-8'));
  return FleetConfigSchema.parse(raw);
}

export function formatBranchName(
  pattern: string,
  type: string,
  issueNumber: number,
  shortDescription: string
): string {
  return pattern
    .replace('{type}', type)
    .replace('{issue-number}', String(issueNumber))
    .replace('{short-description}', shortDescription.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''));
}
