import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { spawnSync } from 'child_process';
import { z } from 'zod';
import { readFleetConfig } from '@fleet/shared';

const server = new McpServer({ name: 'fleet-shell-runner', version: '0.1.0' });

function runCommand(command: string): { stdout: string; stderr: string; exitCode: number; success: boolean } {
  const result = spawnSync(command, {
    shell: true,
    encoding: 'utf-8',
    cwd: process.cwd(),
    // cap output to avoid flooding the context window on large test suites
    maxBuffer: 1024 * 1024 * 10,
  });

  const exitCode = result.status ?? 1;
  return {
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    exitCode,
    success: exitCode === 0,
  };
}

server.tool(
  'read_fleet_config',
  'Read the .fleet/config.json from the current repository. Call this first to understand available commands and context paths.',
  {},
  async () => {
    try {
      const config = readFleetConfig();
      return { content: [{ type: 'text', text: JSON.stringify(config, null, 2) }] };
    } catch (err) {
      return {
        content: [{ type: 'text', text: `No .fleet/config.json found in ${process.cwd()}. Create one before running fleet workflows.` }],
        isError: true,
      };
    }
  }
);

server.tool(
  'run_tests',
  'Run the test suite defined in .fleet/config.json. Returns stdout, stderr, exit code, and success status.',
  { extra_args: z.string().optional().describe('Optional extra arguments to append to the test command') },
  async ({ extra_args }) => {
    const config = readFleetConfig();
    const command = extra_args ? `${config.testCommand} ${extra_args}` : config.testCommand;
    const result = runCommand(command);

    const summary = [
      `Command: ${command}`,
      `Exit code: ${result.exitCode}`,
      `Success: ${result.success}`,
      result.stdout ? `\nSTDOUT:\n${result.stdout}` : '',
      result.stderr ? `\nSTDERR:\n${result.stderr}` : '',
    ].filter(Boolean).join('\n');

    return { content: [{ type: 'text', text: summary }], isError: !result.success };
  }
);

server.tool(
  'run_build',
  'Run the build command defined in .fleet/config.json.',
  {},
  async () => {
    const config = readFleetConfig();
    const result = runCommand(config.buildCommand);

    const summary = [
      `Command: ${config.buildCommand}`,
      `Exit code: ${result.exitCode}`,
      `Success: ${result.success}`,
      result.stdout ? `\nSTDOUT:\n${result.stdout}` : '',
      result.stderr ? `\nSTDERR:\n${result.stderr}` : '',
    ].filter(Boolean).join('\n');

    return { content: [{ type: 'text', text: summary }], isError: !result.success };
  }
);

server.tool(
  'run_lint',
  'Run the lint command defined in .fleet/config.json.',
  {},
  async () => {
    const config = readFleetConfig();
    const result = runCommand(config.lintCommand);

    const summary = [
      `Command: ${config.lintCommand}`,
      `Exit code: ${result.exitCode}`,
      `Success: ${result.success}`,
      result.stdout ? `\nSTDOUT:\n${result.stdout}` : '',
      result.stderr ? `\nSTDERR:\n${result.stderr}` : '',
    ].filter(Boolean).join('\n');

    return { content: [{ type: 'text', text: summary }], isError: !result.success };
  }
);

server.tool(
  'git_commit',
  'Stage all changes and create a git commit. Call this after tests pass, before push_branch.',
  {
    message: z.string().describe('Commit message following Conventional Commits (e.g. "feat(auth): add JWT refresh")'),
  },
  async ({ message }) => {
    const stage = spawnSync('git', ['add', '-A'], { encoding: 'utf-8', cwd: process.cwd() });
    if ((stage.status ?? 1) !== 0) {
      return { content: [{ type: 'text', text: `Error staging files: ${stage.stderr}` }], isError: true };
    }

    const commit = spawnSync('git', ['commit', '-m', message], { encoding: 'utf-8', cwd: process.cwd() });
    if ((commit.status ?? 1) !== 0) {
      return { content: [{ type: 'text', text: `Error committing: ${commit.stderr}` }], isError: true };
    }

    return { content: [{ type: 'text', text: commit.stdout.trim() }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
