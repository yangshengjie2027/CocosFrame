import { Node } from 'cc';
import { GameBundleName, MainResPath } from './MainResPath';
import { BaseManager } from '../BaseManager';
import { MainPage } from './MainPage';
import type { GameSpec } from '../../game/Rules';

export class MainManager extends BaseManager {
    static readonly instance = new MainManager();
    protected get bundleName() { return GameBundleName; }

    async showMainPage(parent: Node, spec: GameSpec) {
        const node = await this.show(parent, MainResPath.MainPage);
        if (!node) return null;
        const page = node.getComponent(MainPage) ?? node.addComponent(MainPage);
        await page.init(spec);
        return page;
    }
}
