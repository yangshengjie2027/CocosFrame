#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { commands, run } from './commands.mjs';
import { draw } from './art.mjs';
import { idSchema, json, project, serialize } from './project.mjs';
import { latest } from './build.mjs';
import { serve } from './playtest.mjs';

const help = [
  'CocosFrame  /  Creator 3.8.8',
  '',
  '  npm run cf -- create orbit --brief "《星际接力》4×4 顺序点数字，每关 45 秒"',
  '  npm run cf -- verify web-mobile --game orbit',
  '',
  '常用命令的参数形式',
  '  plan|create <id> --brief <需求> [--template lights|order] [--title 标题]',
  '              [--theme midnight|lagoon|plum] [--size 3|4] [--seconds 45] [--seed 42]',
  '  configure <id> [--title 标题] [--theme 主题] [--seconds 秒数] [--size 边长] [--seed 种子]',
  '  editor inspect|refresh|open|scene [名称]',
  '  page <名称> [--title 标题]       prefab <名称> --elements <JSON 文件>',
  '  art list|import|draw [planet|star] [--game ID] [--replace]',
  '  simulate [--levels 32]         build|verify [web-mobile|wechatgame|bytedance-mini-game]',
  '  serve                         在本机提供最新 Web 包，按 Ctrl+C 结束',
  '',
  '支持 --game <id> 定位独立工程，省略时使用根目录演示。导入和生图需要指定 --game。',
  ...Object.entries(commands).map(([name, command]) => '  ' + name.padEnd(12) + command.description),
  '',
  '只有显式执行 art draw 才会请求配置的图片服务并可能产生费用。',
].join('\n');

async function main() {
  const strings = ['game', 'brief', 'title', 'template', 'theme', 'size', 'seconds', 'seed', 'levels', 'elements'];
  const { values, positionals } = parseArgs({
    options: { ...Object.fromEntries(strings.map(key => [key, { type: 'string' }])),
      replace: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
    allowPositionals: true, strict: true,
  });
  let [command, ...args] = positionals;
  if (!command || command === 'help' || values.help) return console.log(help);
  for (const key of ['size', 'seconds', 'seed', 'levels']) {
    if (values[key] !== undefined) values[key] = Number(values[key]);
  }
  if (['plan', 'create', 'configure'].includes(command)) values.id = args.shift();
  if (['plan', 'create'].includes(command) && !values.brief) values.brief = args.shift();
  if (command === 'art') {
    const action = args.shift();
    if (!['list', 'import', 'draw'].includes(action)) throw new Error('选择 art list、art import 或 art draw');
    command = action === 'list' ? 'assets' : action;
  }
  if (command === 'import' || command === 'draw') values.slot = args.shift();
  if (command === 'editor') values.action = args.shift();
  if (['prefab', 'page'].includes(command) || values.action === 'scene') values.name = args.shift();
  if (command === 'prefab') {
    if (!values.elements) throw new Error('缺少 --elements <JSON 文件>');
    values.elements = await json(values.elements);
  }
  if (['build', 'verify'].includes(command) && args.length) values.platform = args.shift();
  if (args.length) throw new Error('多余参数 ' + args.join(' '));
  if (command === 'serve') {
    const dir = await project(values.game);
    const server = await serve(await latest(dir, 'web-mobile'));
    console.log('本机预览 ' + server.url);
    process.once('SIGINT', server.close);
    process.once('SIGTERM', server.close);
    return;
  }
  const output = command === 'draw'
    ? await draw(await project(idSchema.parse(values.game)), values.slot)
    : await run(command, values);
  process.stdout.write(serialize(output));
}

main().catch(error => {
  console.error('[CocosFrame] ' + error.message);
  process.exitCode = 1;
});
