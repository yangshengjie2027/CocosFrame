import { z } from 'zod';
import { projectOptions, idSchema, project, listGames, targets } from './project.mjs';
import { configure, create, plan } from './plan.mjs';
import { check, typecheck, simulate } from './qa.mjs';
import { artSlots, importArt, repair } from './art.mjs';
import { assetName, editor, element } from './editor.mjs';
import { page } from './page.mjs';
import { build, creatorPath, testWeb, verify } from './build.mjs';

const game = idSchema.optional().describe('games/ 下的游戏 ID。省略时目标为根目录演示工程。');
const platform = z.enum(targets).default('web-mobile');
const artSlot = z.enum(['planet', 'star']);
const target = (fields, run) => ({
  schema: z.strictObject({ game, ...fields }),
  run: async input => run(await project(input.game), input),
});

export const commands = {
  doctor: {
    description: '检查 Node、Creator 路径和目标编辑器连接。离线命令无需打开 Creator。',
    ...target({}, async dir => ({
      node: process.version, project: dir,
      creator: await creatorPath().catch(error => error.message),
      editor: await editor(dir, 'inspect').catch(error => error.message),
      chrome: process.env.CF_CHROME || 'Google Chrome',
    })),
  },
  list: {
    description: '列出本地游戏实例与模板名。',
    schema: z.strictObject({}),
    run: async () => ({ templates: ['lights', 'order'], games: await listGames() }),
  },
  plan: {
    description: '从需求和明确参数生成玩法草案、验收点、美术任务与范围提醒。仅读取。',
    schema: projectOptions,
    run: plan,
  },
  create: {
    description: '在 games/<id> 创建独立 Creator 工程及设计文件。拒绝覆盖现有目录。',
    schema: projectOptions,
    run: create,
  },
  configure: {
    description: '只修改指定游戏的标题、主题、棋盘、时间或种子，保留玩法与现有图片。',
    schema: projectOptions.omit({ brief: true, template: true }),
    run: configure,
  },
  assets: {
    description: '列出图片槽位、提示词、目标尺寸和导入位置。不会请求模型。',
    ...target({}, async dir => ({ slots: await artSlots(dir) })),
  },
  import: {
    description: '校验并导入指定游戏 design/inbox 下的 PNG，更新游戏配置。默认拒绝覆盖。',
    schema: z.strictObject({ game: idSchema, slot: artSlot, replace: z.boolean().default(false) }),
    run: async input => importArt(await project(input.game), input.slot, input.replace),
  },
  editor: {
    description: '读取 Creator 状态、刷新 AssetDB、打开主场景，或通过 AssetDB 从 Main 创建独立新场景。',
    ...target({ action: z.enum(['inspect', 'refresh', 'open', 'scene']), name: assetName.optional() },
      (dir, input) => editor(dir, input.action, input.name)),
  },
  prefab: {
    description: '在 Creator 中从声明式 UI 创建 mainUI 预制体。支持容器、文本、精灵和按钮。保留同名资源。',
    ...target({ name: assetName, elements: z.array(element).max(64) },
      (dir, input) => editor(dir, 'prefab', input.name, input.elements)),
  },
  page: {
    description: '生成弹窗预制体和 Manager、Page、ResPath 脚本。name 用 Help 等名称，无需 Page 后缀。',
    ...target({ name: assetName, title: z.string().min(1).max(48).optional() },
      (dir, input) => page(dir, input.name, input.title)),
  },
  typecheck: {
    description: '以 Creator 3.8.8 公开类型声明检查工程脚本，无需启动编辑器。',
    ...target({}, typecheck),
  },
  simulate: {
    description: '使用目标工程玩法运行提示、慢速和无操作路线，按关卡统计。',
    ...target({ levels: z.number().int().min(1).max(10000).default(32) }, (dir, input) => simulate(dir, input.levels)),
  },
  check: {
    description: '检查工程入口、预制体插槽、引用、配置、脚本类型和 32 关玩法。',
    ...target({}, check),
  },
  repair: {
    description: '将确实缺图的自定义槽位恢复为内置绘制。改动前备份游戏配置，随后重新检查。',
    ...target({}, async dir => ({ repair: await repair(dir), check: await check(dir) })),
  },
  preview: {
    description: '在打开的 Creator 工程预览端口执行真实 Canvas 触控测试并保存截图。',
    ...target({}, dir => testWeb(dir, true)),
  },
  build: {
    description: '在独立副本中用 Creator 3.8.8 本地构建，核对入口和分包。不会上传。',
    ...target({ platform }, (dir, input) => build(dir, input.platform)),
  },
  playtest: {
    description: '以 Chrome 在三个尺寸上试玩当前源码对应的 Web 构建，拒绝过期包。',
    ...target({}, dir => testWeb(dir)),
  },
  verify: {
    description: '执行检查与本地构建，Web 包额外进行触控试玩并保存截图。小游戏平台仅检查产物。',
    ...target({ platform }, (dir, input) => verify(dir, input.platform)),
  },
};

export async function run(name, input = {}) {
  if (!Object.hasOwn(commands, name)) throw new Error('未知命令 ' + name);
  const command = commands[name];
  return command.run(command.schema.parse(input));
}
