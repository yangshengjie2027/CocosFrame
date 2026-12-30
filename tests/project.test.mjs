import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { create, plan } from '../tools/plan.mjs';
import { run } from '../tools/commands.mjs';
import { getSpec, local, project, root, specPath, json, exists } from '../tools/project.mjs';
import { validate, typecheck, simulate, fingerprint } from '../tools/qa.mjs';
import { latest } from '../tools/build.mjs';
import { editor } from '../tools/editor.mjs';

const options = { id: 'sample', brief: '《星星接力》顺序点数字，4×4 棋盘，湖绿主题，35 秒' };

test('a plan extracts an explicit title, genre, size, palette and duration without writing', async () => {
  const result = await plan(options);
  assert.deepEqual(result.spec, { id: 'sample', title: '星星接力', template: 'order', theme: 'lagoon',
    size: 4, seconds: 35, seed: 123, art: {} });
  assert.equal(result.art.length, 1);
  const manual = await plan({ ...options, size: 3, template: 'lights', title: '星图', seconds: 60 });
  assert.equal(manual.spec.template, 'lights');
  assert.equal(manual.spec.size, 3);
  assert.equal(manual.spec.title, '星图');
  assert.equal(manual.spec.seconds, 60);
  assert.equal(manual.art.length, 2);
  const unknown = await plan({ id: 'sandbox', brief: '联网多人小游戏' });
  assert(unknown.warnings.length >= 1);
  const staged = await plan({ id: 'stages', brief: '顺序点击游戏，先梅紫色再换成薄荷色' });
  assert.equal(staged.spec.theme, 'plum');
  assert.match(staged.warnings.join(' '), /多个主题/);
});

test('path traversal, Windows device names and invalid options are rejected', async () => {
  for (const id of ['../x', '.', '', 'A', 'xx/yy', '/tmp', 'con', 'nul', 'lpt2', 'a'.repeat(41)]) {
    await assert.rejects(() => create({ ...options, id }));
  }
  await assert.rejects(() => plan({ ...options, size: 5 }));
  await assert.rejects(() => plan({ ...options, template: 'unknown' }));
  await assert.rejects(() => run('create', { ...options, game: 'other' }));
  await assert.rejects(() => run('configure', { id: 'sandbox', brief: 'not valid' }));
  await assert.rejects(() => run('build', { platform: 'other' }));
  await assert.rejects(() => run('simulate', { levels: -1 }));
  await assert.rejects(() => run('constructor'));
});

test('local paths cannot escape through existing symlinks', { skip: process.platform === 'win32' }, async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'cf-path-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await symlink(root, path.join(dir, 'link'), 'dir');
  await assert.rejects(() => local(dir, '../outside'));
  await assert.rejects(() => local(dir, 'link/config.json'));
});

test('generated game is valid, isolated, editable and rejects stale receipts', async t => {
  const id = 'test-' + randomUUID().slice(0, 12);
  const original = await fingerprint(root);
  const { dir, spec } = await create({ ...options, id });
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.equal(dir, await project(id));
  assert.deepEqual(await getSpec(dir), spec);
  const pkg = await json(path.join(dir, 'package.json'));
  assert.notEqual(pkg.uuid, (await json(path.join(root, 'package.json'))).uuid);
  assert(await exists(path.join(dir, 'design/plan.md')));
  assert.deepEqual((await readdir(path.join(dir, 'extensions'))), ['cocosframe']);
  assert.equal(await exists(path.join(dir, 'temp')), false);
  assert.equal(await exists(path.join(dir, 'node_modules')), false);
  assert.deepEqual((await validate(dir)).missingMeta, []);
  assert((await typecheck(dir)).scripts > 0);
  assert.equal((await simulate(dir, 16)).wins, 16);
  await assert.rejects(() => create({ ...options, id }), /已存在/);
  const hash = await fingerprint(dir);
  await mkdir(path.join(dir, 'reports'));
  await writeFile(path.join(dir, 'reports/web-mobile.json'), JSON.stringify({
    name: 'web-mobile-1', platform: 'web-mobile', source: hash,
  }));
  const configured = await run('configure', { id, theme: 'plum', seconds: 90 });
  assert.equal(configured.theme, 'plum');
  assert.equal(configured.seconds, 90);
  assert.equal(configured.title, spec.title);
  const readPlan = () => readFile(path.join(dir, 'design/plan.md'), 'utf8');
  assert.match(await readPlan(), /每关 90 秒/);
  assert.match(await readPlan(), /主色采用暗紫/);
  assert.match((await run('assets', { game: id })).slots[0].prompt, /暗紫/);
  const manifest = path.join(dir, 'design/assets.json');
  const assets = await json(manifest);
  assets[0].prompt = '保留我的手绘风格';
  await writeFile(manifest, JSON.stringify(assets));
  await run('configure', { id, theme: 'midnight', title: '星海接力' });
  assert.equal((await run('assets', { game: id })).slots[0].prompt, '保留我的手绘风格');
  assert.match(await readPlan(), /^# 星海接力/);
  assert((await readPlan()).includes(options.brief));
  await assert.rejects(() => latest(dir, 'web-mobile'), /过期/);
  assert.equal(original, await fingerprint(root));
  assert.notEqual(await readFile(path.join(dir, specPath), 'utf8'), '');
});

test('a project mismatch is rejected before editor communication', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'cf-mismatch-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, 'temp'));
  await writeFile(path.join(dir, 'package.json'), '{"uuid":"local"}');
  await writeFile(path.join(dir, 'temp/cocosframe-session.json'),
    '{"uuid":"other","pipe":"invalid","session":"test"}');
  await assert.rejects(() => editor(dir, 'inspect'), /不匹配/);
});
