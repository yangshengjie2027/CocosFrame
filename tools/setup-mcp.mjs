import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { local, root } from './project.mjs';

const file = await local(root, '.codex/config.toml');
const section = [
  '[mcp_servers.cocosframe]',
  'command = ' + JSON.stringify(process.execPath),
  'args = [' + JSON.stringify(path.join(root, 'tools/mcp.mjs')) + ']',
  'tool_timeout_sec = 720',
  '',
].join('\n');
await mkdir(path.dirname(file), { recursive: true });
try {
  await writeFile(file, section, { flag: 'wx', mode: 0o600 });
  console.log('已写入项目配置 ' + file + '，在 Codex 中重新打开本项目后生效。');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  const current = await readFile(file, 'utf8');
  if (current.includes(section)) console.log('本项目已经配置 CocosFrame MCP。');
  else console.log('已保留现有项目配置。可按需合并以下段落。\n' + section);
}
