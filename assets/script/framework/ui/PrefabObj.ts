import type { Prefab } from 'cc';

export default interface PrefabObj {
    bundle: string;
    name: string;
    path: string;
    type: typeof Prefab;
    dis: string;
}
