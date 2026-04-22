# mcp-fleet

An agentic developer fleet built on MCP (Model Context Protocol). Gives Claude Code and GitHub Copilot a shared set of tools to autonomously handle software development workflows — from reading a ticket to opening a PR.

## What this is

A collection of MCP servers that act as the "hands" of AI coding agents. Claude Code (personal) orchestrates them autonomously. GitHub Copilot in VS Code/IntelliJ calls them via macro tools in a single chat turn.

The first workflow: `claude "fix issue #42"` → plan gate → implement → tests → PR gate → PR opened.

---

## Architecture decisions

| Decision | Choice | Rationale |
|---|---|---|
| Trigger model | Prompt-driven | Event-driven added later once agents are proven reliable |
| First workflow | Issue → PR (full loop) | Highest value, forces all foundational infrastructure |
| Workspace | Current repo (`cd` first) | Inherits git identity, env, node_modules — zero clone complexity |
| Tech stacks targeted | TypeScript + Java/Spring | Primary day-to-day stacks |
| Build system (Java) | Gradle primary, varies per repo | Per-repo `.fleet/config.json` handles variation explicitly |
| Human gates | Plan gate + PR gate | Plan gate catches wrong approach early; PR gate keeps you in control |
| Gate UX | `AskUserQuestion` with 2-3 options, recommendation marked, free-text fallback | Consistent structured interaction throughout all agents |
| GitHub auth | `gh` CLI (now) → GitHub MCP server (later) | `gh` is already authenticated, zero setup |
| Ticket system | Azure DevOps (work items) | GitHub used for code/PRs; Azure DevOps for tickets |
| Context strategy | Claude native exploration + `contextPaths` in `.fleet/config.json` | Native exploration is good; explicit paths give head start on large repos |
| Workspace index | `workspace.json` in repo root | Lightweight map of all sibling repos for cross-repo awareness |
| Test retry policy | 3 silent retries, surface with summary on exhaustion | Handles trivial failures without interrupting; 3 is the right ceiling |
| Branch/PR convention | Conventional Commits + per-repo PR template | Standardises branching across all repos via fleet |
| Build language | TypeScript | Team comfort, best MCP SDK, Zod for tool validation |
| Orchestrator | Claude Code (personal, autonomous) + macro tools (Copilot, enterprise) | Claude Code reasons natively; macro tools bridge to Copilot's single-turn model |
| Secrets | Environment variables only | Standard MCP pattern; no tokens on disk |
| Package manager | npm workspaces | Widely used in enterprise environment; reduces onboarding friction |

---

## Repo structure

```
mcp-fleet/
├── packages/
│   ├── github/          # gh CLI tools: read issue, open PR, review comments
│   ├── shell-runner/    # build, test, lint execution
│   └── browser-qa/      # Playwright: screenshots, E2E flows
├── .claude/
│   └── mcp.json         # Claude Code MCP registration
├── .vscode/
│   └── mcp.json         # VS Code Copilot MCP registration (same servers)
├── workspace.json       # index of all sibling repos
├── CLAUDE.md
└── package.json         # npm workspaces root
```

---

## Per-repo `.fleet/config.json` schema

Every repo the fleet operates on needs this file at its root.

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

TypeScript projects use:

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

All fields are required. `branchPattern` tokens: `{type}` (feat/fix/chore/refactor), `{issue-number}`, `{short-description}` (slugified from issue title).

---

## Environment variables

| Variable | Required by | Purpose |
|---|---|---|
| `GITHUB_TOKEN` | `fleet-github` | Authenticating `gh` CLI calls |
| `ADO_ORGANIZATION` | `fleet-azure-devops` (disabled) | ADO org slug (from `dev.azure.com/{org}`) |
| `ADO_PROJECT` | `fleet-azure-devops` (disabled) | ADO project name |
| `ADO_PAT` | `fleet-azure-devops` (disabled) | Personal Access Token with Work Items (read) scope |

Set in shell profile (`.bashrc`, `.zshrc`) or injected via MCP config. Never committed to disk.

---

## Workflow: user story → reviewed PR

The workflow is triggered by pasting a user story directly into the prompt:

```
You: claude "implement this story: <paste story text>"
  │
  ▼
1. Parse story          — title, description, acceptance criteria from pasted text
2. Explore codebase     — Claude native + contextPaths from .fleet/config.json
3. [PLAN GATE] AskUserQuestion: "Here's my plan — proceed, adjust, or cancel?"
  │
  ▼
4. create_branch(type, issue_number, short_description)
5. Implement code changes (Claude native file editing)
6. run_lint()           — fail fast on style issues before running full suite
7. run_tests()          — up to 3 retries; surface failure with summary if exhausted
  │
  └─ exhausted? → AskUserQuestion: "Tests failed — retry, get guidance, or abandon?"
  │
  PASS
  │
  ▼
8. git_commit(message)  — stage all + commit with Conventional Commits message
9. push_branch()        — push to remote origin
10. [PR GATE] AskUserQuestion: "Ready to open PR — proceed, review diff first, or cancel?"
  │
  ▼
11. open_pr(title, body, base)  — body includes ADO work item URL + change summary
12. get_pr_diff(pr_number)      — read the diff for automated review
13. submit_pr_review(pr_number, body, event)  — post review findings as COMMENT
```

---

## TODO backlog (priority order)

1. Migrate `gh` CLI → `@modelcontextprotocol/server-github` for structured data + Copilot Chat compatibility
2. Add macro tools (`run_fix_issue_workflow`) wrapping full chain for Copilot Chat single-turn use
3. Add event-driven triggers (GitHub webhooks) once prompt-driven is reliable
4. Build workspace indexer MCP server for cross-repo symbol/dependency awareness
5. QA with screenshots workflow (browser-qa server, Playwright)
6. Pre-refinement workflow (Azure DevOps work item → acceptance criteria draft)
7. Dependency updates workflow
8. Repo cloning for hands-off repo selection (no `cd` required)
9. Turborepo if packages grow past 5 and build coordination becomes painful
10. Enterprise secret management guidance for `ADO_PAT` and `GITHUB_TOKEN`
11. IntelliJ Copilot MCP support (currently trailing VS Code — monitor for updates)

---

## Development notes

- Each package in `packages/` is an independent MCP server with its own `package.json`
- Shared utilities go in `packages/shared/` when patterns repeat across 2+ servers
- All tool inputs validated with Zod before execution
- MCP servers communicate via stdio (not HTTP) — no networking required for local use
- Test MCP servers with the MCP Inspector before wiring into Claude Code or VS Code