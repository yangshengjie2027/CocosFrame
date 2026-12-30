import { instantiate, isValid, Node } from 'cc';
import { ResMgr } from '../res/ResManager';
import type PrefabObj from './PrefabObj';

export class UIHelper {
    static readonly instance = new UIHelper();

    async addChildByFNode(parent: Node, path: PrefabObj, canContinue?: () => boolean) {
        const alive = () => isValid(parent, true) && (!canContinue || canContinue());
        if (!alive()) return null;
        const prefab = await ResMgr.loadAsync(path.bundle, path.path, path.type);
        if (!alive()) return null;
        const node = instantiate(prefab);
        node.name = path.name;
        parent.addChild(node);
        return node;
    }
}
