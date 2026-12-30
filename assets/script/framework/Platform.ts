import { Game, game, sys } from 'cc';

type MiniGameHost = { getSystemInfoSync(): { platform?: string } };
declare const tt: MiniGameHost;
declare const wx: MiniGameHost;

export const platform = {
    get name() {
        if (sys.platform === sys.Platform.WECHAT_GAME) return 'wechatgame';
        if (sys.platform === sys.Platform.BYTEDANCE_MINI_GAME) return 'bytedance-mini-game';
        return sys.isBrowser ? 'web' : 'other';
    },
    /** 只读试玩快照仅在本机 Web 测试或小游戏开发者工具中启用。 */
    get isTestRuntime() {
        if (sys.isBrowser) return ['localhost', '127.0.0.1'].includes(location.hostname) &&
            new URLSearchParams(location.search).has('cf_qa');
        try {
            if (typeof tt !== 'undefined') return tt.getSystemInfoSync().platform === 'devtools';
            if (typeof wx !== 'undefined') return wx.getSystemInfoSync().platform === 'devtools';
        } catch { /* Platform APIs may be absent when embedding the framework. */ }
        return false;
    },
    onHide(pause: () => void) {
        game.on(Game.EVENT_HIDE, pause);
        return () => game.off(Game.EVENT_HIDE, pause);
    },
};
