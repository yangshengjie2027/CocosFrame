import { Config } from '../Config';

export type Listener = (...args: any[]) => void;

/** 统一由常驻根节点分发事件。返回的清理函数绑定注册时的节点。 */
export class EventUtil {
    static readonly instance = new EventUtil();

    on(eventName: string, callBack: Listener, target?: object) {
        const rNode = Config.getRNode;
        if (!rNode) throw new Error('尚未初始化 RootBaseNode');
        rNode.on(eventName, callBack, target);
        return () => rNode.off(eventName, callBack, target);
    }

    off(eventName: string, callBack: Listener, target?: object) {
        Config.getRNode?.off(eventName, callBack, target);
    }

    emit(eventName: string, ...args: any[]) {
        Config.getRNode?.emit(eventName, ...args);
    }
}
