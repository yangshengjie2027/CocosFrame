/** 唯一玩法实现。此文件也由 Node 直接加载，不引入 cc、时间源、网络或存档。 */
export type Template = 'lights' | 'order';
export type Theme = 'midnight' | 'lagoon' | 'plum';
export type Slot = 'planet' | 'star';
export interface GameSpec {
    id: string;
    title: string;
    template: Template;
    theme: Theme;
    size: 3 | 4;
    seconds: number;
    seed: number;
    art: Partial<Record<Slot, string>>;
}

export const defaults: GameSpec = {
    id: 'star-atlas', title: '点亮星图', template: 'lights', theme: 'midnight',
    size: 3, seconds: 60, seed: 42, art: {},
};

export function readSpec(value: unknown): GameSpec {
    const spec = value as GameSpec;
    if (!spec || Object.keys(spec).some(key => !Object.prototype.hasOwnProperty.call(defaults, key)) ||
        typeof spec.id !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(spec.id) ||
        typeof spec.title !== 'string' || !spec.title.trim() || Array.from(spec.title).length > 16 ||
        /[\u0000-\u001f]/.test(spec.title) || !['lights', 'order'].includes(spec.template) ||
        !['midnight', 'lagoon', 'plum'].includes(spec.theme) || ![3, 4].includes(spec.size) ||
        !Number.isInteger(spec.seconds) || spec.seconds < 10 || spec.seconds > 600 ||
        !Number.isInteger(spec.seed) || spec.seed < 0 || spec.seed > 0xffffffff ||
        !spec.art || typeof spec.art !== 'object' || Array.isArray(spec.art)) {
        throw new Error('游戏配置无效，请检查名称、模板、主题、棋盘、时间与种子');
    }
    for (const [slot, path] of Object.entries(spec.art)) {
        if (!['planet', 'star'].includes(slot) || path !== 'texture/' + slot + '/spriteFrame') {
            throw new Error('无效的美术资源槽位 ' + slot);
        }
    }
    return spec;
}

function shuffled(count: number, seed: number) {
    const items = Array.from({ length: count }, (_, i) => i);
    let state = seed >>> 0;
    for (let i = count - 1; i > 0; i--) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        const j = Math.floor((state / 4294967296) * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

export type Phase = 'ready' | 'running' | 'paused' | 'won' | 'lost';
export class Round {
    readonly spec: GameSpec;
    readonly cells: number[];
    readonly order: number[];
    readonly remaining = new Set<number>();
    phase: Phase = 'ready';
    elapsed = 0;
    moves = 0;
    correct = 0;
    hints = 0;
    readonly level: number;

    constructor(spec: GameSpec, level = 1) {
        this.spec = readSpec(spec);
        this.level = level;
        const count = spec.size * spec.size;
        const positions = shuffled(count, spec.seed + level - 1);
        this.order = positions;
        this.cells = Array(count).fill(spec.template === 'lights' ? 1 : 0);
        if (spec.template === 'lights') {
            // 从全亮反推，每个开关按两次回到原状。任何中间局面都可以给出下一步。
            const n = Math.min(2 + level, count - 2);
            for (const pos of positions.slice(0, n)) this.flip(pos);
            if (this.cells.every(Boolean)) this.flip(positions[n]);
        }
    }

    get secondsLeft() { return Math.max(0, Math.ceil(this.spec.seconds - this.elapsed)); }
    get progress() { return this.cells.reduce((a, b) => a + b, 0); }
    get next(): number {
        if (this.phase === 'won' || this.phase === 'lost') return -1;
        if (this.spec.template === 'order') return this.order.indexOf(this.correct);
        return this.remaining.values().next().value ?? -1;
    }

    private flip(index: number) {
        const n = this.spec.size;
        const toggle = (i: number) => { this.cells[i] = 1 - this.cells[i]; };
        toggle(index);
        if (index >= n) toggle(index - n);
        if (index + n < this.cells.length) toggle(index + n);
        if (index % n > 0) toggle(index - 1);
        if (index % n < n - 1) toggle(index + 1);
        if (this.remaining.has(index)) this.remaining.delete(index);
        else this.remaining.add(index);
    }

    start() { if (this.phase === 'ready') this.phase = 'running'; }
    pause() { if (this.phase === 'running') this.phase = 'paused'; }
    resume() { if (this.phase === 'paused') this.phase = 'running'; }

    tick(seconds: number) {
        if (this.phase !== 'running' || !Number.isFinite(seconds) || seconds <= 0) return;
        this.elapsed = Math.min(this.spec.seconds, this.elapsed + seconds);
        if (this.elapsed >= this.spec.seconds) this.phase = 'lost';
    }

    hint() {
        if (this.phase !== 'ready' && this.phase !== 'running') return -1;
        this.hints++;
        return this.next;
    }

    tap(index: number) {
        if (!Number.isInteger(index) || index < 0 || index >= this.cells.length) return false;
        this.start();
        if (this.phase !== 'running') return false;
        this.moves++;
        if (this.spec.template === 'lights') {
            this.flip(index);
        } else {
            if (this.order[index] !== this.correct) {
                this.tick(2);
                return false;
            }
            this.cells[index] = 1;
            this.correct++;
        }
        if (this.progress === this.cells.length) this.phase = 'won';
        return true;
    }
}
