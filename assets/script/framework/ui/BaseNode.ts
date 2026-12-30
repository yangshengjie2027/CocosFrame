import { _decorator, Component, Node } from 'cc';
import { EventUtil, type Listener } from '../event/EventUtil';

const { ccclass } = _decorator;

@ccclass('BaseNode')
export default class BaseNode extends Component {
    private eventList: { name: string; callback: Listener; target: object; remove: () => void }[] = [];

    onEvent(name: string, callback: Listener, target: object = this) {
        const remove = EventUtil.instance.on(name, callback, target);
        this.eventList.push({ name, callback, target, remove });
    }

    /** 只解绑当前页面登记的回调，保留其他页面的同名监听。 */
    offEvent(name: string, callback?: Listener, target?: object) {
        this.eventList = this.eventList.filter(item => {
            if (item.name !== name || (callback && callback !== item.callback) ||
                (target && item.target !== target)) return true;
            item.remove();
            return false;
        });
    }

    getNodeByName(name: string): Node {
        const node = this.node.getChildByPath(name);
        if (!node) throw new Error(this.node.name + ' 缺少节点 ' + name);
        return node;
    }

    protected onDestroy() {
        for (const item of this.eventList) item.remove();
        this.eventList.length = 0;
    }
}
