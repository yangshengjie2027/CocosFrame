import { director, isValid, Node } from 'cc';

/** Main.scene 提供常驻事件根节点和页面分层，业务服务器由项目自行接入。 */
export class Config {
    private static root: Node | null = null;
    static set setRNode(node: Node) {
        if (node === this.root) return;
        if (isValid(this.root, true) && this.root) director.removePersistRootNode(this.root);
        this.root = node;
        director.addPersistRootNode(node);
    }
    static get getRNode() { return this.root; }

    PageContent!: Node;
    PopupContent!: Node;
    PageTopContent!: Node;
    LoadingContent!: Node;

    get getPageContent() { return this.PageContent; }
    get getPopupContent() { return this.PopupContent; }
    get getPageTopContent() { return this.PageTopContent; }
    get getLoadingContent() { return this.LoadingContent; }

    attach(layers: Pick<Config, 'PageContent' | 'PopupContent' | 'PageTopContent' | 'LoadingContent'>) {
        this.PageContent = layers.PageContent;
        this.PopupContent = layers.PopupContent;
        this.PageTopContent = layers.PageTopContent;
        this.LoadingContent = layers.LoadingContent;
    }
}
