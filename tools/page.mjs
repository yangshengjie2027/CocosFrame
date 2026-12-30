import { writeFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { assetName, editor } from './editor.mjs';
import { exists, local, json } from './project.mjs';

const reserved = ['Main', 'Base', 'Game', 'Config', 'Global'];

function sources(name) {
  return {
    [name + 'ResPath.ts']: `import { Prefab } from 'cc';

export const ${name}ResPath = {
    page: {
        name: '${name}Page',
        bundle: 'mainUI',
        path: 'prefab/${name}Page',
        type: Prefab,
        dis: '${name}',
    },
};
`,
    [name + 'Page.ts']: `import { _decorator, BlockInputEvents, Button, Graphics, Color, Label } from 'cc';
import BaseNode from '../../framework/ui/BaseNode';

const { ccclass } = _decorator;

@ccclass('${name}Page')
export class ${name}Page extends BaseNode {
    init(title?: string) {
        this.node.addComponent(BlockInputEvents);
        const bg = this.node.addComponent(Graphics);
        bg.fillColor = new Color(8, 14, 32, 208);
        bg.rect(-1200, -1600, 2400, 3200);
        bg.fill();
        bg.fillColor = new Color(32, 44, 85, 255);
        bg.roundRect(-300, -250, 600, 500, 48);
        bg.fill();
        if (title) this.getNodeByName('Title').getComponent(Label)!.string = title;
        this.getNodeByName('Close').once(Button.EventType.CLICK, () => this.node.destroy());
    }
}
`,
    [name + 'Manager.ts']: `import { G } from '../../Globals';
import { BaseManager } from '../BaseManager';
import { ${name}Page } from './${name}Page';
import { ${name}ResPath } from './${name}ResPath';

export class ${name}Manager extends BaseManager {
    static readonly instance = new ${name}Manager();
    protected get bundleName() { return ${name}ResPath.page.bundle; }

    async open(title?: string) {
        const node = await this.show(G.Config.getPopupContent, ${name}ResPath.page);
        if (!node) return null;
        const page = node.addComponent(${name}Page);
        page.init(title);
        return page;
    }
}
`,
  };
}

export async function page(dir, name, title = name) {
  assetName.parse(name);
  if (reserved.includes(name) || name.length > 40 || name.endsWith('Page')) {
    throw new Error('请用简短的页面名，如 Help 或 Store，不带 Page 后缀');
  }
  if (typeof title !== 'string' || title.length > 48 || !title.trim()) throw new Error('标题需为 1 至 48 个字符');
  const folder = await local(dir, 'assets/script/view/' + name);
  const prefab = await local(dir, 'assets/bundle/mainUI/prefab/' + name + 'Page.prefab');
  const files = sources(name);
  // If an earlier attempt stopped after creating the prefab, adopt only a compatible page.
  if (await exists(prefab)) {
    const data = await json(prefab);
    const children = data[data[0].data.__id__]._children.map(ref => data[ref.__id__]);
    for (const [id, type] of [['Title', 'cc.Label'], ['Close', 'cc.Button']]) {
      if (!children.find(c => c._name === id)?._components.some(ref => data[ref.__id__].__type__ === type)) {
        throw new Error('已有同名预制体结构不匹配 ' + id);
      }
    }
  } else {
    if (await exists(folder)) throw new Error('同名模块已存在，拒绝覆盖');
    await editor(dir, 'prefab', name + 'Page', [
      { type: 'label', name: 'Title', text: title, width: 540, fontSize: 50, y: 88 },
      { type: 'slot', name: 'Content', width: 540, height: 110, y: -18 },
      { type: 'button', name: 'Close', text: '关闭', y: -150, color: '#FFDC80' },
    ]);
  }
  await mkdir(folder, { recursive: true });
  for (const [filename, code] of Object.entries(files)) {
    const file = await local(dir, path.relative(dir, path.join(folder, filename)));
    if (await exists(file)) {
      if (await readFile(file, 'utf8') !== code) throw new Error('保留已修改的脚本 ' + filename);
    } else {
      await writeFile(file, code, { flag: 'wx' });
    }
  }
  await editor(dir, 'refresh');
  return { prefab, folder, files: Object.keys(files), usage: name + 'Manager.instance.open()' };
}
