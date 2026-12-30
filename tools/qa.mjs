import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { exists, getSpec, json, local, prefabPath, root, scenePath } from './project.mjs';

async function walk(dir, name = 'assets') {
  const entries = await readdir(path.join(dir, name), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name === '.DS_Store' || entry.name === 'Thumbs.db') continue;
    const relative = path.join(name, entry.name);
    if (entry.isSymbolicLink()) throw new Error('工程中不支持符号链接 ' + relative);
    files.push(relative);
    if (entry.isDirectory()) files.push(...await walk(dir, relative));
  }
  return files.sort();
}

export async function fingerprint(dir) {
  const hash = createHash('sha256');
  const files = ['.creator/default-meta.json', 'settings/v2/packages/engine.json',
    'settings/v2/packages/project.json', 'tsconfig.json', ...await walk(dir)];
  for (const item of files) {
    hash.update(item.split(path.sep).join('/') + '\0');
    const target = await local(dir, item);
    const data = await readFile(target).catch(err => { if (err.code !== 'EISDIR') throw err; });
    if (data) hash.update(createHash('sha256').update(data).digest());
  }
  return hash.digest('hex');
}

export async function typecheck(dir) {
  const { default: ts } = await import('typescript');
  const config = await json(path.join(root, 'tools/tsconfig.check.json'));
  const parsed = ts.parseJsonConfigFileContent({ ...config, include: ['assets/**/*.ts'] }, ts.sys, dir);
  // A stdio MCP client may launch us from any working directory.
  parsed.options.types = [];
  parsed.fileNames.push(path.join(root, 'node_modules/@cocos/creator-types/engine.d.ts'));
  parsed.options.paths = { 'db://assets/*': [path.join(dir, 'assets/*')] };
  const program = ts.createProgram(parsed.fileNames, parsed.options);
  const problems = [...parsed.errors, ...ts.getPreEmitDiagnostics(program)];
  if (problems.length) {
    throw new Error(ts.formatDiagnostics(problems.slice(0, 20), {
      getCanonicalFileName: file => file, getCurrentDirectory: () => dir, getNewLine: () => '\n',
    }));
  }
  return { scripts: parsed.fileNames.length - 1 };
}

function checkRefs(data, file) {
  assert(Array.isArray(data) && data.length > 1, 'Creator 资源为空 ' + file);
  function visit(object) {
    if (!object || typeof object !== 'object') return;
    if (Object.hasOwn(object, '__id__')) {
      assert(Number.isInteger(object.__id__) && data[object.__id__], '无效的内部引用 ' + file);
    }
    for (const value of Object.values(object)) visit(value);
  }
  visit(data);
}

export async function validate(dir) {
  const pkg = await json(path.join(dir, 'package.json'));
  assert.equal(pkg.creator?.version, '3.8.8', '需要 Cocos Creator 3.8.8');
  assert(pkg.uuid, '缺少工程 UUID');
  const spec = await getSpec(dir);
  const bundle = await json(path.join(dir, 'assets/bundle/mainUI.meta'));
  assert(bundle.userData.isBundle, 'mainUI 需要在资源检查器中设成 Bundle');
  const scene = await json(path.join(dir, scenePath));
  const page = await json(path.join(dir, prefabPath));
  assert.equal(scene[0].__type__, 'cc.SceneAsset');
  assert.equal(page[0].__type__, 'cc.Prefab');
  const main = scene.find(obj => obj.PageContent && obj.RootBaseNode);
  for (const name of ['RootBaseNode', 'PageContent', 'PopupContent', 'PageTopContent', 'LoadingContent']) {
    assert.equal(scene[main?.[name]?.__id__]?._name, name, 'Main 场景节点未绑定 ' + name);
  }
  const children = page[page[0].data.__id__]._children.map(ref => page[ref.__id__]._name);
  for (const slot of ['Sky', 'Header', 'Board', 'Controls', 'Overlay']) {
    assert(children.includes(slot), 'MainPage 缺少插槽 ' + slot);
  }
  for (const slot of Object.keys(spec.art)) {
    const texture = 'assets/bundle/mainUI/texture/' + slot + '.png';
    assert(await exists(await local(dir, texture)), '缺少图片 ' + texture + '，可执行 repair 恢复内置绘制');
  }
  const uuids = new Set();
  const files = await walk(dir);
  const missingMeta = [];
  for (const file of files) {
    if (file.endsWith('.meta')) {
      const meta = await json(path.join(dir, file));
      assert(meta.uuid && !uuids.has(meta.uuid), '元数据 UUID 缺失或重复 ' + file);
      uuids.add(meta.uuid);
      assert(await exists(path.join(dir, file.slice(0, -5))), '孤立的元数据文件 ' + file);
    } else if (!files.includes(file + '.meta')) missingMeta.push(file);
    if (file.endsWith('.scene') || file.endsWith('.prefab')) checkRefs(await json(path.join(dir, file)), file);
  }
  return { id: spec.id, template: spec.template, assets: uuids.size, missingMeta };
}

export async function simulate(dir, levels = 32) {
  const spec = await getSpec(dir);
  const runtime = await local(dir, 'assets/script/game/Rules.ts');
  const { Round } = await import(pathToFileURL(runtime).href + '?v=' + (await fingerprint(dir)).slice(0, 16));
  const sample = { levels, wins: 0, timeoutLosses: 0, slowWins: 0, averageMoves: 0 };
  let moves = 0;
  for (let level = 1; level <= levels; level++) {
    const round = new Round(spec, level);
    const idle = new Round(spec, level);
    const slow = new Round(spec, level);
    assert.deepEqual(round.cells, idle.cells);
    assert.deepEqual(round.order, idle.order);
    assert(round.progress < round.cells.length, '关卡初始状态已过关 ' + level);
    idle.start();
    idle.tick(spec.seconds);
    assert.equal(idle.phase, 'lost');
    assert.equal(idle.tap(0), false);
    sample.timeoutLosses++;
    for (let step = 0; step < spec.size ** 2; step++) {
      if (round.phase === 'won') break;
      assert(round.tap(round.next), '关卡提示无法执行 ' + level);
      round.tick(0.35);
    }
    assert.equal(round.phase, 'won', '关卡无法按提示通关 ' + level);
    sample.wins++;
    moves += round.moves;
    slow.start();
    for (let step = 0; step < spec.size ** 2 && slow.phase === 'running'; step++) {
      slow.tick(4);
      if (slow.phase === 'running') slow.tap(slow.next);
    }
    if (slow.phase === 'won') sample.slowWins++;
  }
  sample.averageMoves = Math.round(moves / levels * 100) / 100;
  return sample;
}

export async function check(dir) {
  const assets = await validate(dir);
  const types = await typecheck(dir);
  const simulation = await simulate(dir);
  return { ...assets, ...types, simulation };
}
