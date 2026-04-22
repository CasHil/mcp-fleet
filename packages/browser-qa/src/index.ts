import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

// TODO: implement Playwright-based browser automation tools
// Planned tools:
//   - take_screenshot(url, outputPath)
//   - run_e2e_flow(url, steps)  — walks a user flow and captures a screenshot per step
//   - check_accessibility(url)  — runs axe-core and returns violations
// See TODO #7 in CLAUDE.md

const server = new McpServer({ name: 'fleet-browser-qa', version: '0.1.0' });

server.tool(
  'browser_qa_status',
  'Returns the current implementation status of the browser-qa server.',
  {},
  async () => ({
    content: [{
      type: 'text',
      text: 'browser-qa server is scaffolded but not yet implemented. See TODO #7 in CLAUDE.md.',
    }],
  })
);

const transport = new StdioServerTransport();
await server.connect(transport);
