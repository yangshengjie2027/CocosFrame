import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { commands, run } from './commands.mjs';
import { root, json } from './project.mjs';
import path from 'node:path';

const pkg = await json(path.join(root, 'package.json'));
const server = new McpServer({ name: pkg.name, version: pkg.version });
const readOnly = new Set(['doctor', 'list', 'plan', 'assets', 'check', 'simulate', 'typecheck']);

for (const [name, command] of Object.entries(commands)) {
  server.registerTool('cf_' + name, {
    description: command.description,
    inputSchema: command.schema,
    annotations: { readOnlyHint: readOnly.has(name), destructiveHint: ['import', 'configure', 'repair'].includes(name) },
  }, async args => {
    try {
      const data = await run(name, args);
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    } catch (error) {
      return { isError: true, content: [{ type: 'text', text: error.message }] };
    }
  });
}
await server.connect(new StdioServerTransport());
