# mcp-fleet

MCP servers that give Claude Code and GitHub Copilot the tools to autonomously handle development workflows — reading tickets, writing code, running tests, and opening PRs.

## Prerequisites

- Node.js 20+
- [`gh` CLI](https://cli.github.com) installed and authenticated (`gh auth login`)
- Environment variables set in your shell profile:

```bash
# ~/.bashrc or ~/.zshrc
export GITHUB_TOKEN=ghp_your_token_here

# Azure DevOps (for reading work items)
export ADO_ORGANIZATION=your-org
export ADO_PROJECT=your-project
export ADO_PAT=your-pat-with-workitems-read-scope
```

## Setup

```bash
git clone <this-repo> && cd mcp-fleet
npm install
```

Claude Code picks up `.claude/mcp.json` automatically. For VS Code Copilot, open this repo as your workspace root — it reads `.vscode/mcp.json`.

## Per-repo configuration

Every repo the fleet operates on needs a `.fleet/config.json` at its root:

```json
{
  "testCommand": "./gradlew test",
  "buildCommand": "./gradlew build -x test",
  "lintCommand": "./gradlew checkstyleMain",
  "branchPattern": "{type}/{issue-number}-{short-description}",
  "contextPaths": ["src/main/java/com/acme/"],
  "prTemplatePath": ".github/pull_request_template.md"
}
```

TypeScript projects:

```json
{
  "testCommand": "npm test",
  "buildCommand": "npm run build",
  "lintCommand": "npm run lint",
  "branchPattern": "{type}/{issue-number}-{short-description}",
  "contextPaths": ["src/"],
  "prTemplatePath": ".github/pull_request_template.md"
}
```

## Usage

### Claude Code

`cd` into any repo that has `.fleet/config.json`, then:

Paste your user story directly into the prompt:

```bash
claude "implement this story:

As a user I want to reset my password so that I can regain access.

Acceptance criteria:
- Reset link sent to registered email
- Link expires after 1 hour
- Old password invalidated on reset"
```

The agent will:
1. Parse the pasted story — title, description, acceptance criteria
2. Explore the codebase using `contextPaths` as a head start
3. **Ask you to approve the implementation plan** before writing any code
4. Create the branch, implement the fix, run lint then tests (up to 3 retries)
5. Commit and push the branch
6. **Ask you to approve before opening the PR**
7. Open the PR, then self-review the diff and post findings as a review comment

### VS Code Copilot

Open Copilot Chat in **Agent mode** (`@workspace`). The fleet tools are available as single-call commands:

```
Use read_issue to fetch issue #42, then summarise what needs to change.
```

```
Run read_fleet_config, then run_tests and tell me if they pass.
```

## Register your repos

Add sibling repos to `workspace.json` so the agent knows the landscape:

```json
{
  "repos": [
    { "name": "my-api", "path": "../my-api", "description": "Spring Boot REST API", "stack": ["java", "spring"], "fleetEnabled": true },
    { "name": "my-frontend", "path": "../my-frontend", "description": "React frontend", "stack": ["typescript", "react"], "fleetEnabled": true }
  ]
}
```

## Available tools

| Server | Tool | What it does |
|---|---|---|
| `fleet-azure-devops` | `read_work_item` | Reads a work item by ID (title, description, acceptance criteria) |
| `fleet-azure-devops` | `list_my_work_items` | Lists active work items assigned to you |
| `fleet-github` | `read_issue` | Fetches a GitHub issue by number |
| `fleet-github` | `create_branch` | Creates a branch following `.fleet/config.json` pattern |
| `fleet-github` | `push_branch` | Pushes current branch to remote origin |
| `fleet-github` | `open_pr` | Opens a PR from the current branch |
| `fleet-github` | `get_pr_diff` | Gets the full diff of a PR for review |
| `fleet-github` | `submit_pr_review` | Submits a review (COMMENT / APPROVE / REQUEST_CHANGES) |
| `fleet-github` | `add_pr_comment` | Adds a standalone comment to a PR |
| `fleet-shell-runner` | `read_fleet_config` | Reads `.fleet/config.json` from the current repo |
| `fleet-shell-runner` | `run_tests` | Runs the configured test command |
| `fleet-shell-runner` | `run_build` | Runs the configured build command |
| `fleet-shell-runner` | `run_lint` | Runs the configured lint command |
| `fleet-shell-runner` | `git_commit` | Stages all changes and commits with a given message |
| `fleet-browser-qa` | — | Scaffolded, not yet implemented |
