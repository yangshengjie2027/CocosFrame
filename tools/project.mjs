import { cp, lstat, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { z } from 'zod';
import { readSpec } from '../assets/script/game/Rules.ts';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const specPath = 'assets/bundle/mainUI/config/game.json';
export const prefabPath = 'assets/bundle/mainUI/prefab/MainPage.prefab';
export const scenePath = 'assets/scene/Main.scene';
export const targets = ['web-mobile', 'wechatgame', 'bytedance-mini-game'];
export const idSchema = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, '游戏 ID 须以小写字母开头，限 40 个小写字母、数字或短横线')
  .refine(value => !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(value), '请避开 Windows 保留文件名');
export const projectOptions = z.object({
  id: idSchema,
  brief: z.string().trim().min(1).max(4000),
  title: z.string().trim().min(1).max(16).optional(),
  template: z.enum(['lights', 'order']).optional(),
  theme: z.enum(['midnight', 'lagoon', 'plum']).optional(),
  size: z.union([z.literal(3), z.literal(4)]).optional(),
  seconds: z.number().int().min(10).max(600).optional(),
  seed: z.number().int().min(0).max(0xffffffff).optional(),
}).strict();

export async function exists(file) {
  try { await lstat(file); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

export const json = async file => JSON.parse(await readFile(file, 'utf8'));
export const serialize = value => JSON.stringify(value, null, 2) + '\n';
export const getSpec = async dir => readSpec(await json(path.join(dir, specPath)));

// All writable project paths originate from a validated ID. Reject links even for future files.
export async function local(dir, relative) {
  const base = path.resolve(dir);
  const target = path.resolve(base, relative);
  if (!target.startsWith(base + path.sep)) throw new Error('路径不在目标工程内');
  let part = base;
  for (const segment of path.relative(base, target).split(path.sep)) {
    part = path.join(part, segment);
    if ((await lstat(part).catch(err => { if (err.code !== 'ENOENT') throw err; }))?.isSymbolicLink()) {
      throw new Error('拒绝跨符号链接访问 ' + segment);
    }
  }
  return target;
}

export async function project(id) {
  if (!id && id !== '') return path.resolve(root);
  const dir = await local(root, path.join('games', idSchema.parse(id)));
  const spec = await getSpec(dir);
  if (spec.id !== id) throw new Error('游戏 ID 与目录不匹配');
  return dir;
}

export async function atomic(file, content) {
  const staged = file + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(staged, content, { flag: 'wx' });
    await rename(staged, file);
  } finally { await rm(staged, { force: true }); }
}

export async function copyRuntime(from, to) {
  const files = ['assets', 'settings/v2/packages/engine.json', 'settings/v2/packages/project.json',
    '.creator/default-meta.json', 'tsconfig.json'];
  for (const file of files) {
    const src = await local(from, file);
    await cp(src, path.join(to, file), {
      recursive: true, errorOnExist: true, force: false, mode: constants.COPYFILE_EXCL,
      filter: async entry => {
        if ((await lstat(entry)).isSymbolicLink()) throw new Error('工程资源不能是符号链接');
        return !['.DS_Store', 'Thumbs.db'].includes(path.basename(entry));
      },
    });
  }
}

export async function copyCreatorProject(from, to, name, editor = false) {
  await copyRuntime(from, to);
  const { creator, version } = await json(path.join(from, 'package.json'));
  await writeFile(path.join(to, 'package.json'), serialize({
    name, version, creator, uuid: randomUUID(), private: true, type: 'module',
  }));
  if (editor) {
    for (const file of ['extensions/cocosframe', 'LICENSE', '.gitignore']) {
      await cp(await local(root, file), path.join(to, file), { recursive: true, force: false });
    }
  }
}

export async function listGames() {
  const games = await local(root, 'games');
  if (!await exists(games)) return [];
  const dirs = (await readdir(games, { withFileTypes: true }))
    .filter(item => item.isDirectory() && idSchema.safeParse(item.name).success);
  const out = [];
  for (const item of dirs) {
    const dir = path.join(games, item.name);
    if (await exists(path.join(dir, specPath))) out.push(await getSpec(dir));
  }
  return out;
}
