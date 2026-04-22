import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const server = new McpServer({ name: 'fleet-azure-devops', version: '0.1.0' });

interface AdoConfig {
  org: string;
  project: string;
  pat: string;
}

function getAdoConfig(): AdoConfig {
  const org = process.env.ADO_ORGANIZATION;
  const project = process.env.ADO_PROJECT;
  const pat = process.env.ADO_PAT;

  if (!org || !project || !pat) {
    throw new Error('Missing required env vars: ADO_ORGANIZATION, ADO_PROJECT, ADO_PAT');
  }

  return { org, project, pat };
}

function authHeader(pat: string): string {
  return `Basic ${Buffer.from(`:${pat}`).toString('base64')}`;
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
}

async function adoGet(url: string, pat: string): Promise<Response> {
  return fetch(url, {
    headers: { Authorization: authHeader(pat), 'Content-Type': 'application/json' },
  });
}

server.tool(
  'read_work_item',
  'Read an Azure DevOps work item by ID. Returns title, type, state, description, and acceptance criteria.',
  { id: z.number().int().positive().describe('The Azure DevOps work item ID') },
  async ({ id }) => {
    let config: AdoConfig;
    try {
      config = getAdoConfig();
    } catch (err) {
      return { content: [{ type: 'text', text: String(err) }], isError: true };
    }

    const { org, project, pat } = config;
    const url = `https://dev.azure.com/${org}/${project}/_apis/wit/workitems/${id}?api-version=7.1&$expand=fields`;
    const response = await adoGet(url, pat);

    if (!response.ok) {
      return {
        content: [{ type: 'text', text: `ADO error ${response.status}: ${response.statusText}` }],
        isError: true,
      };
    }

    const data = await response.json() as { fields: Record<string, unknown> };
    const f = data.fields;

    const summary = {
      id,
      type: f['System.WorkItemType'],
      title: f['System.Title'],
      state: f['System.State'],
      assignedTo: (f['System.AssignedTo'] as { displayName?: string } | undefined)?.displayName ?? 'Unassigned',
      description: stripHtml(String(f['System.Description'] ?? '')),
      acceptanceCriteria: stripHtml(String(f['Microsoft.VSTS.Common.AcceptanceCriteria'] ?? '')),
      url: `https://dev.azure.com/${org}/${project}/_workitems/edit/${id}`,
    };

    return { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] };
  }
);

server.tool(
  'list_my_work_items',
  'List active Azure DevOps work items assigned to you.',
  {},
  async () => {
    let config: AdoConfig;
    try {
      config = getAdoConfig();
    } catch (err) {
      return { content: [{ type: 'text', text: String(err) }], isError: true };
    }

    const { org, project, pat } = config;

    const wiqlResponse = await fetch(
      `https://dev.azure.com/${org}/${project}/_apis/wit/wiql?api-version=7.1`,
      {
        method: 'POST',
        headers: { Authorization: authHeader(pat), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `SELECT [System.Id], [System.Title], [System.WorkItemType], [System.State]
                  FROM WorkItems
                  WHERE [System.AssignedTo] = @me
                    AND [System.State] NOT IN ('Closed','Resolved','Done','Removed')
                  ORDER BY [System.ChangedDate] DESC`,
        }),
      }
    );

    if (!wiqlResponse.ok) {
      return {
        content: [{ type: 'text', text: `ADO error ${wiqlResponse.status}: ${wiqlResponse.statusText}` }],
        isError: true,
      };
    }

    const wiqlData = await wiqlResponse.json() as { workItems?: { id: number }[] };
    const items = wiqlData.workItems ?? [];

    if (items.length === 0) {
      return { content: [{ type: 'text', text: 'No active work items assigned to you.' }] };
    }

    const ids = items.slice(0, 20).map((i) => i.id).join(',');
    const detailResponse = await adoGet(
      `https://dev.azure.com/${org}/${project}/_apis/wit/workitems?ids=${ids}&fields=System.Id,System.Title,System.WorkItemType,System.State&api-version=7.1`,
      pat
    );

    if (!detailResponse.ok) {
      return {
        content: [{ type: 'text', text: `ADO error ${detailResponse.status}: ${detailResponse.statusText}` }],
        isError: true,
      };
    }

    const detailData = await detailResponse.json() as { value: { id: number; fields: Record<string, string> }[] };
    const formatted = detailData.value.map((item) => ({
      id: item.id,
      type: item.fields['System.WorkItemType'],
      title: item.fields['System.Title'],
      state: item.fields['System.State'],
    }));

    return { content: [{ type: 'text', text: JSON.stringify(formatted, null, 2) }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
