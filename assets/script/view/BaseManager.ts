import { Node } from 'cc';
import { ResMgr } from '../framework/res/ResManager';
import type PrefabObj from '../framework/ui/PrefabObj';
import { UIHelper } from '../framework/ui/UIHelper';

export abstract class BaseManager {
    protected abstract get bundleName(): string;

    protected show(parent: Node, path: PrefabObj, canContinue?: () => boolean) {
        return UIHelper.instance.addChildByFNode(parent, path, canContinue);
    }

    loadBundleRes(path: PrefabObj) {
        return ResMgr.loadAsync(path.bundle || this.bundleName, path.path, path.type);
    }

    releaseBundle() { return ResMgr.releaseBundle(this.bundleName); }
}
