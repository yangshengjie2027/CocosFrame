import { Node } from 'cc';
import { Config } from './framework/Config';
import { EventUtil } from './framework/event/EventUtil';
import { ResMgr } from './framework/res/ResManager';
import { UIHelper } from './framework/ui/UIHelper';
import StorageUtil from './framework/util/Storageutil';
import { platform } from './framework/Platform';

export const G = {
    Config: new Config(),
    ResMgr,
    UIHelper: UIHelper.instance,
    EventUtil: EventUtil.instance,
    StorageUtil: StorageUtil.instance,
    Platform: platform,
    setRNode(node: Node) { Config.setRNode = node; },
};
