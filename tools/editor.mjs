import { readFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { z } from 'zod';

export const assetName = z.string().regex(/^[A-Z][A-Za-z0-9]{0,47}$/);
export const element = z.object({
  name: assetName,
  type: z.enum(['slot', 'label', 'sprite', 'button']).default('slot'),
  x: z.number().min(-375).max(375).default(0), y: z.number().min(-667).max(667).default(0),
  width: z.number().positive().max(750).default(320), height: z.number().positive().max(1334).default(80),
  text: z.string().max(128).default(''), fontSize: z.number().int().min(12).max(128).default(36),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#FFFFFF'),
}).strict();

export async function editor(root, action, name, nodes = []) {
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const file = path.join(root, 'temp/cocosframe-session.json');
  const desc = JSON.parse(await readFile(file, 'utf8').catch(() => {
    throw new Error('请用 Creator 3.8.8 打开目标工程，并启用项目扩展 cocosframe');
  }));
  if (!pkg.uuid || pkg.uuid !== desc.uuid || !desc.session || !desc.pipe) {
    throw new Error('编辑器与目标工程不匹配，请重新打开目标工程');
  }
  const msg = { session: desc.session, uuid: pkg.uuid, action };
  if (action === 'scene' || action === 'prefab') msg.name = assetName.parse(name);
  if (action === 'prefab') {
    msg.elements = z.array(element).max(64).parse(nodes);
    if (new Set(msg.elements.map(e => e.name)).size !== nodes.length) throw new Error('节点名称重复');
  }
  return new Promise((resolve, reject) => {
    const socket = net.connect(desc.pipe);
    let result = '';
    socket.setEncoding('utf8');
    socket.setTimeout(35000, () => socket.destroy(new Error('编辑器响应超时，请先检查资源是否已创建')));
    socket.once('connect', () => socket.write(JSON.stringify(msg) + '\n'));
    socket.on('data', data => { result += data; });
    socket.on('error', reject);
    socket.once('end', () => {
      try {
        const response = JSON.parse(result);
        if (response.error) throw new Error(response.error);
        resolve(response.data);
      } catch (error) { reject(error); }
    });
  });
}
