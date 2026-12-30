import { sys } from 'cc';

/** 存档按游戏分区。隐私模式或空间不足时仍可继续本次游戏。 */
export default class StorageUtil {
    static readonly instance = new StorageUtil();
    private namespace = 'cocosframe:';
    private memory = new Map<string, string | null>();

    use(id: string) { this.namespace = 'cocosframe:' + id + ':'; }

    set(key: string, value: string) {
        const id = this.namespace + key;
        this.memory.set(id, value);
        try { sys.localStorage.setItem(id, value); } catch { /* session only */ }
    }

    get(key: string): string | null {
        const id = this.namespace + key;
        if (this.memory.has(id)) return this.memory.get(id) ?? null;
        try { return sys.localStorage.getItem(id); } catch { return null; }
    }

    remove(key: string) {
        const id = this.namespace + key;
        this.memory.set(id, null);
        try { sys.localStorage.removeItem(id); } catch { /* session only */ }
    }
}
