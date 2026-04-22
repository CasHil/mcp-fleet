import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { spawnSync } from 'child_process';
import { z } from 'zod';
import { readFleetConfig, formatBranchName } from '@fleet/shared';

const server = new McpServer({ name: 'fleet-github', version: '0.1.0' });

function gh(args: string[]): { output: string; error: string; success: boolean } {
  const result = spawnSync('gh', args, { encoding: 'utf-8' });
  return {
    output: result.stdout ?? '',
    error: result.stderr ?? '',
    success: (result.status ?? 1) === 0,
  };
}

function git(args: string[]): { output: string; error: string; success: boolean } {
  const result = spawnSync('git', args, { encoding: 'utf-8', cwd: process.cwd() });
  return {
    output: result.stdout ?? '',
    error: result.stderr ?? '',
    success: (result.status ?? 1) === 0,
  };
}

server.tool(
  'read_issue',
  'Read a GitHub issue by number. Returns title, body, labels, and URL.',
  { issue_number: z.number().int().positive().describe('The GitHub issue number') },
  async ({ issue_number }) => {
    const result = gh(['issue', 'view', String(issue_number), '--json', 'number,title,body,labels,assignees,url']);
    if (!result.success) {
      return { content: [{ type: 'text', text: `Error reading issue: ${result.error}` }], isError: true };
    }
    return { content: [{ type: 'text', text: result.output }] };
  }
);

server.tool(
  'create_branch',
  'Create a git branch following the fleet branch convention from .fleet/config.json.',
  {
    type: z.enum(['feat', 'fix', 'chore', 'refactor']).describe('Conventional commit type'),
    issue_number: z.number().int().positive().describe('The issue number this branch addresses'),
    short_description: z.string().describe('Brief description of the work, will be slugified'),
  },
  async ({ type, issue_number, short_description }) => {
    let branchPattern = '{type}/{issue-number}-{short-description}';
    try {
      const config = readFleetConfig();
      branchPattern = config.branchPattern;
    } catch {
      // use default if no .fleet/config.json
    }

    const branchName = formatBranchName(branchPattern, type, issue_number, short_description);
    const result = git(['checkout', '-b', branchName]);

    if (!result.success) {
      return { content: [{ type: 'text', text: `Error creating branch: ${result.error}` }], isError: true };
    }
    return { content: [{ type: 'text', text: `Created and switched to branch: ${branchName}` }] };
  }
);

server.tool(
  'open_pr',
  'Open a GitHub pull request from the current branch.',
  {
    title: z.string().describe('PR title, should follow Conventional Commits format'),
    body: z.string().describe('Full PR body markdown, including issue links and change summary'),
    base: z.string().default('main').describe('Target base branch'),
  },
  async ({ title, body, base }) => {
    const result = gh(['pr', 'create', '--title', title, '--body', body, '--base', base]);
    if (!result.success) {
      return { content: [{ type: 'text', text: `Error opening PR: ${result.error}` }], isError: true };
    }
    return { content: [{ type: 'text', text: result.output.trim() }] };
  }
);

server.tool(
  'add_pr_comment',
  'Add a comment to an existing pull request.',
  {
    pr_number: z.number().int().positive().describe('The PR number to comment on'),
    body: z.string().describe('The comment body in markdown'),
  },
  async ({ pr_number, body }) => {
    const result = gh(['pr', 'comment', String(pr_number), '--body', body]);
    if (!result.success) {
      return { content: [{ type: 'text', text: `Error adding comment: ${result.error}` }], isError: true };
    }
    return { content: [{ type: 'text', text: 'Comment added successfully.' }] };
  }
);

server.tool(
  'push_branch',
  'Push the current branch to remote origin. Call this before open_pr.',
  {},
  async () => {
    const result = git(['push', '--set-upstream', 'origin', 'HEAD']);
    if (!result.success) {
      return { content: [{ type: 'text', text: `Error pushing branch: ${result.error}` }], isError: true };
    }
    return { content: [{ type: 'text', text: result.output.trim() || 'Branch pushed successfully.' }] };
  }
);

server.tool(
  'get_pr_diff',
  'Get the full diff of a pull request. Use this to review changes before submitting a review.',
  { pr_number: z.number().int().positive().describe('The PR number') },
  async ({ pr_number }) => {
    const result = gh(['pr', 'diff', String(pr_number)]);
    if (!result.success) {
      return { content: [{ type: 'text', text: `Error fetching diff: ${result.error}` }], isError: true };
    }
    return { content: [{ type: 'text', text: result.output }] };
  }
);

server.tool(
  'submit_pr_review',
  'Submit a review on a pull request after analysing the diff.',
  {
    pr_number: z.number().int().positive().describe('The PR number to review'),
    body: z.string().describe('Review summary in markdown — findings, suggestions, and overall assessment'),
    event: z.enum(['COMMENT', 'APPROVE', 'REQUEST_CHANGES']).describe('APPROVE, REQUEST_CHANGES, or COMMENT for a neutral review'),
  },
  async ({ pr_number, body, event }) => {
    const eventFlag = event === 'APPROVE'
      ? '--approve'
      : event === 'REQUEST_CHANGES'
        ? '--request-changes'
        : '--comment';

    const result = gh(['pr', 'review', String(pr_number), eventFlag, '--body', body]);
    if (!result.success) {
      return { content: [{ type: 'text', text: `Error submitting review: ${result.error}` }], isError: true };
    }
    return { content: [{ type: 'text', text: `Review submitted (${event}).` }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
