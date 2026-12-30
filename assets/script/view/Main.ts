import { _decorator, JsonAsset, Node, isValid, Label, UITransform, view, ResolutionPolicy } from 'cc';
import BaseNode from '../framework/ui/BaseNode';
import { G } from '../Globals';
import { readSpec } from '../game/Rules';
import { MainManager } from './mainUI/MainManager';
import { GameBundleName } from './mainUI/MainResPath';

const { ccclass, property } = _decorator;

@ccclass('Main')
export class Main extends BaseNode {
    @property(Node) PageContent!: Node;
    @property(Node) PopupContent!: Node;
    @property(Node) LoadingContent!: Node;
    @property(Node) RootBaseNode!: Node;
    @property(Node) PlotVideoContent!: Node;
    @property(Node) VideoContent!: Node;
    @property(Node) ToysVideoContent!: Node;
    @property(Node) VideoPageContent!: Node;
    @property(Node) PlayControlContent!: Node;
    @property(Node) PageTopContent!: Node;

    async start() {
        view.setDesignResolutionSize(750, 1334, ResolutionPolicy.FIXED_WIDTH);
        G.setRNode(this.RootBaseNode);
        G.Config.attach(this);
        const status = new Node('Status');
        status.layer = this.node.layer;
        this.LoadingContent.addChild(status);
        status.addComponent(UITransform).setContentSize(650, 200);
        const label = status.addComponent(Label);
        label.fontSize = 30;
        label.lineHeight = 44;
        label.string = '加载中…';
        try {
            const config = await G.ResMgr.loadAsync(GameBundleName, 'config/game', JsonAsset);
            const spec = readSpec(config.json);
            if (!isValid(this.node, true)) return;
            G.StorageUtil.use(spec.id);
            await MainManager.instance.showMainPage(this.PageContent, spec);
            if (isValid(status)) status.destroy();
        } catch (error) {
            if (isValid(label)) label.string = '加载失败，请检查 mainUI 分包和配置';
            console.error('[CocosFrame] 启动失败', error);
        }
    }
}
