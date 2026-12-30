import { Asset, AssetManager, assetManager, type Constructor, resources } from 'cc';

/** 共用飞行中的请求，失败也会移出队列。已加载资源的所有权留给 Creator。 */
class ResManager {
    readonly defaultBundleName = 'resources';
    private bundles = new Map<string, Promise<AssetManager.Bundle>>();
    private requests = new Map<string, Promise<Asset>>();

    async loadBundle(bundleName: string): Promise<AssetManager.Bundle> {
        if (bundleName === this.defaultBundleName) return resources;
        const ready = assetManager.getBundle(bundleName);
        if (ready) return ready;
        const pending = this.bundles.get(bundleName);
        if (pending) return pending;
        const task = new Promise<AssetManager.Bundle>((resolve, reject) => {
            assetManager.loadBundle(bundleName, (error, bundle) => error ? reject(error) : resolve(bundle));
        }).finally(() => this.bundles.delete(bundleName));
        this.bundles.set(bundleName, task);
        return task;
    }

    get<T extends Asset>(path: string, type: Constructor<T>, bundleName = this.defaultBundleName) {
        return assetManager.getBundle(bundleName)?.get(path, type) ?? null;
    }

    async loadAsync<T extends Asset>(bundleName: string, path: string, type: Constructor<T>): Promise<T> {
        const key = [bundleName, path, type.name].join('|');
        const pending = this.requests.get(key);
        if (pending) return pending as Promise<T>;
        const task = this.loadBundle(bundleName).then(bundle => {
            const cached = bundle.get(path, type);
            if (cached) return cached;
            return new Promise<T>((resolve, reject) => {
                bundle.load(path, type, (error, asset) => error ? reject(error) : resolve(asset));
            });
        }).finally(() => this.requests.delete(key));
        this.requests.set(key, task);
        return task;
    }

    async loadDirAsync(bundleName: string, dir: string) {
        const bundle = await this.loadBundle(bundleName);
        return new Promise<Asset[]>((resolve, reject) => {
            bundle.loadDir(dir, (err, data) => err ? reject(err) : resolve(data));
        });
    }

    /** 在调用方已销毁此包所有实例之后释放，禁止卸载全局 resources。 */
    releaseBundle(bundleName: string) {
        if (bundleName === this.defaultBundleName || this.bundles.has(bundleName) ||
            Array.from(this.requests.keys()).some(key => key.startsWith(bundleName + '|'))) return false;
        const bundle = assetManager.getBundle(bundleName);
        if (!bundle) return false;
        bundle.releaseAll();
        assetManager.removeBundle(bundle);
        return true;
    }
}

export const ResMgr = new ResManager();
