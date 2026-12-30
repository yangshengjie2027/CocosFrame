import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { root } from '../tools/project.mjs';
import { commands } from '../tools/commands.mjs';

test('stdio MCP client can discover, plan and check outside of repo cwd', async t => {
  const client = new Client({ name: 'cocosframe-test', version: '1.0.0' });
  const transport = new StdioClientTransport({ command: process.execPath,
    args: [path.join(root, 'tools/mcp.mjs')], cwd: os.tmpdir() });
  await client.connect(transport);
  t.after(() => client.close());
  const { tools } = await client.listTools();
  const names = tools.map(tool => tool.name).sort();
  assert.deepEqual(names, Object.keys(commands).map(key => 'cf_' + key).sort());
  assert(!names.includes('cf_draw'));
  const call = async (name, args = {}) => client.callTool({ name, arguments: args });
  const planned = await call('cf_plan', { id: 'sample', brief: '《星岛》顺序点击，3×3，30秒' });
  assert.equal(JSON.parse(planned.content[0].text).spec.template, 'order');
  const invalid = await call('cf_create', { id: '../invalid', brief: '点灯' });
  assert.equal(invalid.isError, true);
  const status = await call('cf_check');
  assert(!status.isError, status.content[0].text);
  assert.equal(JSON.parse(status.content[0].text).simulation.wins, 32);
});
