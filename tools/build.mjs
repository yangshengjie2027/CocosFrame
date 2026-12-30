import { spawn } from 'node:child_process';
import { open, readFile, mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { atomic, copyCreatorProject, exists, getSpec, json, local, scenePath, serialize, targets } from './project.mjs';
import { check, fingerprint } from './qa.mjs';
import { serve, playtest } from './playtest.mjs';
import { editor } from './editor.mjs';

const paths = {
  darwin: '/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator',
  win32: 'C:/ProgramData/cocos/editors/Creator/3.8.8/CocosCreator.exe',
};

const platforms = {
  wechatgame: { key: 'CF_WECHAT_APPID', pattern: /^wx[a-zA-Z0-9]{16}$/, fallback: 'touristappid' },
  'bytedance-mini-game': { key: 'CF_DOUYIN_APPID', pattern: /^tt[a-zA-Z0-9]{8,32}$/, fallback: 'testappId' },
};

export async function creatorPath() {
  const executable = process.env.COCOS_CREATOR || paths[process.platform];
  if (!executable || !path.isAbsolute(executable) || !await exists(executable)) {
    throw new Error('请将 COCOS_CREATOR 设为 Creator 3.8.8 可执行文件的绝对路径');
  }
  return executable;
}

async function runCreator(program, dir, platform, logFile) {
  const { uuid } = await json(path.join(dir, scenePath + '.meta'));
  const args = ['--project', dir, '--build',
    'platform=' + platform + ';debug=false;buildPath=project://build;startScene=' + uuid];
  const log = await open(logFile, 'wx');
  try {
    const code = await new Promise((resolve, reject) => {
      const child = spawn(program, args, { stdio: ['ignore', log.fd, log.fd], timeout: 600000, windowsHide: true });
      child.once('error', reject);
      child.once('close', resolve);
    });
    // Creator 3.8.8 uses 36 for a successful CLI build. A fresh output tree is checked separately.
    const output = await readFile(logFile, 'utf8');
    if (![0, 36].includes(code) || !output.includes('build Task (' + platform + ') Finished') ||
        / - (error|fatal):/i.test(output)) {
      throw new Error('Creator 构建异常，退出码 ' + code + '，日志 ' + logFile);
    }
    return code;
  } finally { await log.close(); }
}

export async function inspectBuild(output, platform) {
  assert(targets.includes(platform), '未知平台');
  const web = platform === 'web-mobile';
  const required = web ? ['index.html', 'index.js'] : ['game.js', 'game.json', 'project.config.json'];
  for (const name of [...required, 'application.js', 'src/settings.json', 'assets/mainUI/config.json']) {
    const info = await stat(await local(output, name));
    assert(info.isFile() && info.size > 0, '构建产物不完整 ' + name);
  }
  const settings = await json(path.join(output, 'src/settings.json'));
  assert.equal(settings.CocosEngine, '3.8.8', 'Creator 引擎版本不匹配');
  assert.equal(settings.engine.platform, platform);
  assert.equal(settings.launch.launchScene, 'db://' + scenePath);
  assert(settings.assets.projectBundles.includes('mainUI'), '缺少 mainUI 分包');
  const bundle = await json(path.join(output, 'assets/mainUI/config.json'));
  const names = Object.values(bundle.paths).map(([name]) => name);
  assert(names.includes('config/game') && names.includes('prefab/MainPage'), 'mainUI 分包缺少入口资源');
  if (!web) {
    const config = await json(path.join(output, 'game.json'));
    assert.equal(config.deviceOrientation, 'portrait', '小游戏方向异常');
    await json(path.join(output, 'project.config.json'));
  }
}

function targetName(platform) {
  if (!targets.includes(platform)) throw new Error('构建目标应为 ' + targets.join(' / '));
  return platform;
}

export async function build(dir, platform = 'web-mobile') {
  targetName(platform);
  const program = await creatorPath();
  const spec = await getSpec(dir);
  const adapter = platforms[platform];
  const appid = adapter && process.env[adapter.key];
  if (appid && !adapter.pattern.test(appid)) throw new Error('请检查 ' + adapter.key + ' 格式');
  const source = await fingerprint(dir);
  const preflight = await check(dir);
  const buildRoot = await local(dir, 'build/cocosframe');
  const reports = await local(dir, 'reports');
  const scratch = await local(dir, '.cocosframe');
  for (const folder of [buildRoot, reports, scratch]) await mkdir(folder, { recursive: true });
  const name = platform + '-' + Date.now() + '-' + randomUUID().slice(0, 6);
  const output = path.join(buildRoot, name);
  const work = await mkdtemp(path.join(scratch, 'build-'));
  const log = path.join(reports, name + '.log');
  try {
    // Isolate the editor lock, credentials, build hooks and project cache from the published project.
    await copyCreatorProject(dir, work, spec.id);
    if (source !== await fingerprint(work)) throw new Error('复制期间工程内容已改变，请重试');
    const exitCode = await runCreator(program, work, platform, log);
    const product = path.join(work, 'build', platform);
    await inspectBuild(product, platform);
    if (adapter) {
      const file = path.join(product, 'project.config.json');
      const config = await json(file);
      config.appid = appid || adapter.fallback;
      await atomic(file, serialize(config));
    }
    if (source !== await fingerprint(dir)) throw new Error('构建期间源文件已改变，结果作废');
    await rename(product, output);
    const receipt = { platform, name, source, exitCode, appIdConfigured: !!appid,
      time: new Date().toISOString(), preflight };
    await atomic(path.join(reports, platform + '.json'), serialize(receipt));
    return { ...receipt, output, log };
  } finally { await rm(work, { recursive: true, force: true }); }
}

export async function latest(dir, platform) {
  const receipt = await json(await local(dir, 'reports/' + targetName(platform) + '.json'));
  if (receipt.platform !== platform || !receipt.name.startsWith(platform + '-') ||
      !/^[a-z0-9-]+$/.test(receipt.name)) throw new Error('构建记录不正确');
  const output = await local(dir, 'build/cocosframe/' + receipt.name);
  if (receipt.source !== await fingerprint(dir)) throw new Error('构建已过期，请运行 verify');
  await inspectBuild(output, platform);
  return output;
}

export async function testWeb(dir, live = false) {
  const reports = await local(dir, 'reports/' + (live ? 'preview-' : 'playtest-') + Date.now());
  const spec = await getSpec(dir);
  if (live) {
    const { main, page, previewPort } = await editor(dir, 'inspect');
    if (!main || !page || !Number.isInteger(previewPort)) throw new Error('预览服务或入口资源未就绪');
    await editor(dir, 'open');
    return playtest('http://127.0.0.1:' + previewPort + '/', spec, reports, { live: true });
  }
  const server = await serve(await latest(dir, 'web-mobile'));
  try { return await playtest(server.url, spec, reports); }
  finally { server.close(); }
}

export async function verify(dir, platform = 'web-mobile') {
  const product = await build(dir, platform);
  const test = platform === 'web-mobile' ? await testWeb(dir) : null;
  return { product, test, deviceTested: false, uploaded: false };
}
