import path from 'node:path';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { readSpec } from '../assets/script/game/Rules.ts';
import { atomic, copyCreatorProject, exists, getSpec, json, local, project, projectOptions, root, serialize, specPath } from './project.mjs';

const palettes = { midnight: '深蓝、淡紫与暖金', lagoon: '湖绿、薄荷与淡金', plum: '暗紫、玫红与明黄' };
export function assetList(spec) {
  const style = '为《' + spec.title + '》设计，' + palettes[spec.theme] +
    '，干净的几何插画，正方形透明 PNG，图案居中留出 10% 边距，无文字、无水印。';
  return [
    { slot: 'planet', size: 512, prompt: style + '一颗带有倾斜光环的行星，作为标题右侧的主视觉。' },
    ...(spec.template === 'lights' ? [{ slot: 'star', size: 256,
      prompt: style + '一颗明亮的五角星，奶白色高光与橙色阴影，在金色棋盘格上仍清楚可辨。' }] : []),
  ].map(item => ({ ...item, file: 'design/inbox/' + item.slot + '.png',
    resource: 'assets/bundle/mainUI/texture/' + item.slot + '.png' }));
}

export async function plan(options) {
  const data = projectOptions.parse(options);
  const brief = data.brief;
  const inferred = /顺序|接力|依次|舒尔特|order/i.test(brief) ? 'order' :
    /点灯|点亮|翻转|lights/i.test(brief) ? 'lights' : null;
  const template = data.template ?? inferred ?? 'lights';
  const preset = await json(path.join(root, 'templates', template + '.json'));
  const title = brief.match(/《([^》]{1,16})》/u)?.[1];
  const size = brief.match(/([34])\s*[xX×*]\s*\1/)?.[1];
  const seconds = brief.match(/(\d+)\s*秒/)?.[1];
  const themes = [
    ['lagoon', brief.search(/湖绿|薄荷|青绿|海洋|lagoon/i)],
    ['plum', brief.search(/玫红|梅紫|粉色|plum/i)],
    ['midnight', brief.search(/深蓝|夜空|midnight/i)],
  ].filter(([, pos]) => pos >= 0).sort((a, b) => a[1] - b[1]);
  const theme = themes[0]?.[0];
  const spec = readSpec({
    id: data.id, template, title: data.title ?? title ?? preset.title, theme: data.theme ?? theme ?? preset.theme,
    size: data.size ?? Number(size ?? preset.size), seconds: data.seconds ?? Number(seconds ?? preset.seconds),
    seed: data.seed ?? preset.seed, art: {},
  });
  const art = assetList(spec);
  const warnings = [];
  if (!data.theme && themes.length > 1) warnings.push('检测到多个主题，先使用 ' + theme + '，其他阶段请用 configure 切换。');
  if (!data.template && !inferred) warnings.push('需求没有命中现有玩法关键词，使用点灯模板作为起点。');
  if (/横屏|多人|联网|排行|广告|付费|登录|3D/i.test(brief)) warnings.push('模板仅包含竖屏单机玩法。平台服务、联机、横屏与 3D 需要单独开发。');
  return { spec, brief, rule: preset.rule, test: preset.check, palette: palettes[spec.theme], art, warnings };
}

function settings(spec) {
  return [
    '# ' + spec.title,
    '- 竖屏 ' + spec.size + ' × ' + spec.size + '，每关 ' + spec.seconds + ' 秒，随机种子 ' + spec.seed,
    '- 主色采用' + palettes[spec.theme] + '。可替换图像和提示词见 [assets.json](assets.json)。',
  ];
}

// Only replace unmodified generated lines and prompts. Keep the original brief and any user edits.
export async function configure({ id, ...patch }) {
  const dir = await project(id);
  const before = await getSpec(dir);
  const spec = readSpec({ ...before, ...patch });
  const oldLines = settings(before), newLines = settings(spec);
  const oldSlots = assetList(before), newSlots = assetList(spec);
  const updates = [];
  for (const name of ['README.md', 'design/plan.md']) {
    const file = await local(dir, name);
    if (!await exists(file)) continue;
    const original = await readFile(file, 'utf8');
    const edited = original.split('\n').map(line => {
      const index = oldLines.indexOf(line);
      return index < 0 ? line : newLines[index];
    }).join('\n');
    if (original !== edited) updates.push([file, edited]);
  }
  const manifest = await local(dir, 'design/assets.json');
  if (await exists(manifest)) {
    const slots = await json(manifest);
    let changed = false;
    for (const slot of slots) {
      const index = oldSlots.findIndex(s => s.slot === slot.slot && s.prompt === slot.prompt);
      if (index !== -1 && newSlots[index].prompt !== slot.prompt) {
        slot.prompt = newSlots[index].prompt;
        changed = true;
      }
    }
    if (changed) updates.push([manifest, serialize(slots)]);
  }
  for (const [file, data] of updates) await atomic(file, data);
  await atomic(await local(dir, specPath), serialize(spec));
  return spec;
}

function markdown(result) {
  const { spec, brief, rule, test, warnings } = result;
  const [, board, palette] = settings(spec);
  const lines = ['# ' + spec.title, '', '## 需求原文', '',
    ...brief.split(/\r?\n/).map(line => '> ' + line), '', '## 本次生成范围', '', rule, '',
    board,
    '- 第一次点击开始计时，暂停时冻结，重新挑战复原同一关，过关后解锁下一关。',
    palette,
    '- 本地记录最高过关数，默认不请求网络。', ...warnings.map(w => '- ' + w),
    '', '## 验收', '', '- [ ] ' + test, '- [ ] 提示、暂停、重开、超时失败和下一关均可用。',
    '- [ ] 在手机尺寸完成一关，重载后最高关数保留。', '- [ ] 获得目标平台本地构建并检查真机表现。',
    '', '以游戏配置和实际代码为准。需求中的额外功能要单独实现、试玩并记录。', ''];
  return lines.join('\n');
}

export async function create(options) {
  const result = await plan(options);
  const { spec } = result;
  const dir = await local(root, path.join('games', spec.id));
  if (await exists(dir)) throw new Error('工程已存在，不会覆盖 ' + spec.id);
  await mkdir(path.dirname(dir), { recursive: true });
  await mkdir(dir);
  try {
    await copyCreatorProject(root, dir, spec.id, true);
    await mkdir(path.join(dir, 'design/inbox'), { recursive: true });
    await writeFile(path.join(dir, specPath), serialize(spec));
    await writeFile(path.join(dir, 'design/plan.md'), markdown(result));
    await writeFile(path.join(dir, 'design/assets.json'), serialize(result.art));
    await writeFile(path.join(dir, 'README.md'), ['# ' + spec.title, '',
      '用 Cocos Creator 3.8.8 打开当前目录，预览 assets/scene/Main.scene。',
      '查看 [玩法和验收](design/plan.md)。在 CocosFrame 仓库根目录运行以下命令。', '',
      '    npm run cf -- check --game ' + spec.id,
      '    npm run cf -- verify web-mobile --game ' + spec.id, ''].join('\n'));
    return { dir, spec, warnings: result.warnings };
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}
