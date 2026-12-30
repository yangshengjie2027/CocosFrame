'use strict';

const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const sceneUrl = 'db://assets/scene/Main.scene';

const request = (service, action, ...args) => Editor.Message.request(service, action, ...args);
const assets = (action, ...args) => request('asset-db', action, ...args);

async function dispatch({ action, name, elements }) {
  if (!await assets('query-ready')) throw new Error('AssetDB 正在导入，请稍后重试');
  if (action === 'inspect') {
    const scene = await assets('query-asset-info', sceneUrl);
    const page = await assets('query-asset-info', 'db://assets/bundle/mainUI/prefab/MainPage.prefab');
    return {
      project: Editor.Project.name, creator: Editor.App.version,
      main: scene?.uuid, page: page?.uuid, previewPort: await request('server', 'query-port'),
    };
  }
  if (action === 'refresh') {
    await assets('refresh-asset', 'db://assets');
    return { refreshed: true };
  }
  if (action === 'open') {
    if (await request('scene', 'query-dirty')) throw new Error('当前场景有未保存的更改');
    const uuid = await assets('query-uuid', sceneUrl);
    if (!uuid) throw new Error('找不到 Main.scene');
    await request('scene', 'open-scene', uuid);
    return { uuid };
  }
  if (!['scene', 'prefab'].includes(action) || typeof name !== 'string' ||
      !/^[A-Z][A-Za-z0-9]{0,47}$/.test(name)) throw new Error('无效操作或资源名称');
  const url = action === 'scene' ? 'db://assets/scene/' + name + '.scene'
    : 'db://assets/bundle/mainUI/prefab/' + name + '.prefab';
  if (await assets('query-asset-info', url)) throw new Error('不会覆盖已有资源 ' + url);
  let created;
  if (action === 'scene') {
    created = await assets('copy-asset', sceneUrl, url, { overwrite: false, rename: false });
  } else {
    if (!Array.isArray(elements) || elements.length > 64) throw new Error('每页最多 64 个元素');
    const data = await request('scene', 'execute-scene-script', {
      name: 'cocosframe', method: 'compose', args: [{ name, elements }],
    });
    if (typeof data !== 'string' || !data.length) throw new Error('场景服务未返回预制体');
    created = await assets('create-asset', url, data, { overwrite: false, rename: false });
  }
  const saved = await assets('query-asset-info', url);
  if (!created?.uuid || saved?.uuid !== created.uuid) throw new Error('未能核对资源 ' + url);
  return { url, uuid: saved.uuid };
}

// Each editor instance has a private pipe and a per-session credential. No TCP listener.
let server, descriptor, session;
exports.load = function () {
  if (process.argv.includes('--build')) return;
  const id = crypto.randomBytes(12).toString('hex');
  session = crypto.randomBytes(32).toString('hex');
  const pipe = process.platform === 'win32' ? '\\\\.\\pipe\\cocosframe-' + id : '/tmp/cf-' + id + '.sock';
  descriptor = path.join(Editor.Project.path, 'temp', 'cocosframe-session.json');
  let queue = Promise.resolve();
  server = net.createServer(socket => {
    socket.setTimeout(30000, () => socket.destroy());
    socket.setEncoding('utf8');
    socket.on('error', () => socket.destroy());
    let buffer = '';
    socket.on('data', chunk => {
      buffer += chunk;
      if (buffer.length > 65536) return socket.destroy();
      if (!buffer.includes('\n')) return;
      socket.pause();
      let msg;
      try { msg = JSON.parse(buffer); } catch { return socket.destroy(); }
      if (msg?.session !== session || msg?.uuid !== Editor.Project.uuid) return socket.destroy();
      queue = queue.then(async () => {
        try { socket.end(JSON.stringify({ data: await dispatch(msg) })); }
        catch (error) { socket.end(JSON.stringify({ error: error.message })); }
      });
    });
  });
  server.on('error', error => console.error('[CocosFrame]', error.message));
  server.listen(pipe, () => {
    if (process.platform !== 'win32') fs.chmodSync(pipe, 0o600);
    fs.mkdirSync(path.dirname(descriptor), { recursive: true });
    fs.writeFileSync(descriptor, JSON.stringify({ session, pipe, uuid: Editor.Project.uuid }), { mode: 0o600 });
  });
};

exports.unload = function () {
  if (!server) return;
  server.close();
  try {
    if (JSON.parse(fs.readFileSync(descriptor, 'utf8')).session === session) fs.unlinkSync(descriptor);
  } catch { /* temp may have been cleared */ }
};
