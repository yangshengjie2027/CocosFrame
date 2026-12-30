import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';
import { assetList } from './plan.mjs';
import { atomic, exists, getSpec, json, local, serialize, specPath } from './project.mjs';

const limit = 8 * 1024 * 1024;

export function normalizePNG(buffer) {
  if (buffer.length > limit || buffer.length < 33 ||
      buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
      buffer.toString('ascii', 12, 16) !== 'IHDR') throw new Error('需要不超过 8 MiB 的 PNG');
  const width = buffer.readUInt32BE(16);
  if (width < 64 || width > 2048 || width !== buffer.readUInt32BE(20)) {
    throw new Error('需要 64 至 2048 像素的正方形图像');
  }
  const image = PNG.sync.read(buffer, { checkCRC: true });
  let visible = false, clear = false;
  for (let i = 3; i < image.data.length; i += 4) {
    visible ||= image.data[i] > 100;
    clear ||= image.data[i] < 10;
  }
  if (!visible || !clear) throw new Error('需要同时包含可见主体和透明底的 PNG');
  return PNG.sync.write(image);
}

export async function artSlots(dir) {
  const slots = assetList(await getSpec(dir));
  const manifest = await local(dir, 'design/assets.json');
  if (!await exists(manifest)) return slots;
  const custom = await json(manifest);
  for (const slot of slots) {
    const prompt = custom.find(item => item.slot === slot.slot)?.prompt;
    if (typeof prompt === 'string' && prompt.trim() && prompt.length <= 3000) slot.prompt = prompt;
  }
  return slots;
}

async function findSlot(dir, key) {
  const slot = (await artSlots(dir)).find(item => item.slot === key);
  if (!slot) throw new Error('当前模板没有该美术槽位');
  return slot;
}

// Explicit CLI-only operation. The normal create, preview, verify and MCP workflows never contact a model.
export async function draw(dir, key) {
  const slot = await findSlot(dir, key);
  const file = await local(dir, slot.file);
  if (await exists(file)) throw new Error('待导入图片已存在，未请求模型');
  const { CF_IMAGE_ENDPOINT, CF_IMAGE_MODEL, CF_IMAGE_API_KEY } = process.env;
  if (!CF_IMAGE_ENDPOINT || !CF_IMAGE_MODEL) throw new Error('请配置 CF_IMAGE_ENDPOINT 和 CF_IMAGE_MODEL');
  const url = new URL(CF_IMAGE_ENDPOINT);
  if (url.username || url.password || !(url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('图片服务必须为 HTTPS 或本机地址');
  }
  const response = await fetch(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(180000),
    headers: { 'Content-Type': 'application/json',
      ...(CF_IMAGE_API_KEY ? { Authorization: 'Bearer ' + CF_IMAGE_API_KEY } : {}) },
    body: JSON.stringify({ model: CF_IMAGE_MODEL, prompt: slot.prompt, n: 1, size: '1024x1024',
      background: 'transparent', output_format: 'png' }),
  });
  if (!response.ok) throw new Error('图像服务返回 HTTP ' + response.status);
  const encoded = (await response.json()).data?.[0]?.b64_json;
  if (typeof encoded !== 'string') throw new Error('图像服务未返回 data[0].b64_json');
  const png = normalizePNG(Buffer.from(encoded, 'base64'));
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, png, { flag: 'wx' });
  return { file, next: '检查图片后执行 art import ' + key };
}

export async function importArt(dir, key, replace = false) {
  const slot = await findSlot(dir, key);
  const source = await local(dir, slot.file);
  const resource = await local(dir, slot.resource);
  const file = await local(dir, specPath);
  const spec = await getSpec(dir);
  if (!await exists(source)) throw new Error('请先准备 ' + slot.file);
  if ((await stat(source)).size > limit) throw new Error('PNG 大于 8 MiB');
  const data = normalizePNG(await readFile(source));
  await mkdir(path.dirname(resource), { recursive: true });
  if (replace) await atomic(resource, data);
  else await writeFile(resource, data, { flag: 'wx' });
  spec.art[key] = 'texture/' + key + '/spriteFrame';
  await atomic(file, serialize(spec));
  return { resource, spriteFrame: spec.art[key], next: 'Creator 刷新资源，随后执行 verify web-mobile' };
}

export async function repair(dir) {
  const record = [];
  const file = await local(dir, specPath);
  const spec = await getSpec(dir);
  for (const key of Object.keys(spec.art)) {
    const texture = await local(dir, 'assets/bundle/mainUI/texture/' + key + '.png');
    if (!await exists(texture)) {
      record.push({ slot: key, before: spec.art[key], after: 'graphics' });
      delete spec.art[key];
    }
  }
  if (record.length) {
    const backup = await local(dir, 'reports/config-before-' + Date.now() + '.json');
    await mkdir(path.dirname(backup), { recursive: true });
    await writeFile(backup, await readFile(file), { flag: 'wx' });
    await atomic(file, serialize(spec));
    return { record, backup };
  }
  return { record };
}
