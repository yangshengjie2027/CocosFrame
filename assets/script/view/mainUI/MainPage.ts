import { _decorator, isValid, SpriteFrame, view } from 'cc';
import { G } from '../../Globals';
import BaseNode from '../../framework/ui/BaseNode';
import { type GameSpec, Round, type Slot } from '../../game/Rules';
import { GameBundleName } from './MainResPath';
import { AtlasView } from './AtlasView';

const { ccclass } = _decorator;

@ccclass('MainPage')
export class MainPage extends BaseNode {
    private round!: Round;
    private ui!: AtlasView;
    private best = 0;
    private removeHide?: () => void;
    private removeProbe?: () => void;
    private trace?: () => void;
    private bestKey = '';

    async init(spec: GameSpec) {
        const art: Partial<Record<Slot, SpriteFrame>> = {};
        for (const slot of Object.keys(spec.art) as Slot[]) {
            art[slot] = await G.ResMgr.loadAsync(GameBundleName, spec.art[slot]!, SpriteFrame);
        }
        if (!isValid(this.node, true)) return;
        this.round = new Round(spec);
        this.bestKey = [spec.template, spec.size, spec.seed, spec.seconds, 'cleared'].join('.');
        this.best = Number(G.StorageUtil.get(this.bestKey)) || 0;
        this.ui = new AtlasView(this.node, spec, art, {
            tap: index => this.tap(index),
            hint: () => {
                this.ui.hint(this.round.hint());
                this.trace?.();
            },
            restart: () => this.reset(this.round.level),
            pause: () => this.pause(),
            advance: () => {
                if (this.round.phase === 'paused') {
                    this.round.resume();
                    this.render();
                } else {
                    this.reset(this.round.level + (this.round.phase === 'won' ? 1 : 0));
                }
            },
        });
        this.removeHide = G.Platform.onHide(() => this.pause());
        view.on('canvas-resize', this.layout, this);
        this.layout();
        this.render();
        this.enableLocalTest();
        G.EventUtil.emit('game:ready', spec.id);
    }

    private layout() {
        const { height, width } = view.getVisibleSize();
        const scale = Math.min(width / 750, height / 1334);
        this.node.setScale(scale, scale, 1);
    }

    private reset(level: number) {
        this.round = new Round(this.round.spec, level);
        this.ui.clearFeedback();
        this.render();
    }

    private pause() {
        this.round.pause();
        this.render();
    }

    private tap(index: number) {
        if (this.round.phase !== 'ready' && this.round.phase !== 'running') return;
        const success = this.round.tap(index);
        this.ui.feedback(index, success);
        if (this.round.progress === this.round.cells.length) {
            this.best = Math.max(this.best, this.round.level);
            G.StorageUtil.set(this.bestKey, String(this.best));
        }
        this.render();
        this.reportEnd();
    }

    private reportEnd() {
        const { phase, level, moves, elapsed } = this.round;
        if (phase === 'won' || phase === 'lost') G.EventUtil.emit('game:end', { phase, level, moves, elapsed });
    }

    update(dt: number) {
        if (this.round?.phase !== 'running') return;
        const before = this.round.secondsLeft;
        this.round.tick(dt);
        if (before !== this.round.secondsLeft) {
            this.render();
            this.reportEnd();
        }
    }

    private render() {
        this.ui.render(this.round, this.best);
        this.trace?.();
    }

    /** 自动化只读取状态，操作仍通过实际 Canvas 触控进行。 */
    private enableLocalTest() {
        if (!G.Platform.isTestRuntime) return;
        const host = globalThis as typeof globalThis & { __cocosframe?: () => object };
        const read = () => ({
            id: this.round.spec.id, level: this.round.level, phase: this.round.phase,
            cells: this.round.cells.slice(), moves: this.round.moves, hints: this.round.hints,
            seconds: this.round.secondsLeft, next: this.round.next, best: this.best,
            targets: this.ui.targets(),
        });
        host.__cocosframe = read;
        // Some mini-game simulators isolate the CLI and the game's JavaScript globals.
        if (G.Platform.name !== 'web') {
            let previous = '';
            this.trace = () => {
                const { phase, moves, progress, hints, level } = this.round;
                const status = JSON.stringify({ phase, level, moves, progress, hints, best: this.best });
                if (status !== previous) console.info('[CocosFrame:state] ' + status);
                previous = status;
            };
            this.trace();
        }
        this.removeProbe = () => { if (host.__cocosframe === read) delete host.__cocosframe; };
    }

    protected onDestroy() {
        this.removeHide?.();
        this.removeProbe?.();
        view.off('canvas-resize', this.layout, this);
        super.onDestroy();
    }
}
