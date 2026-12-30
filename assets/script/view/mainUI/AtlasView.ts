import { BlockInputEvents, Graphics, Label, Node, SpriteFrame, tween, Tween, Vec3, view } from 'cc';
import type { GameSpec, Round, Slot } from '../../game/Rules';
import { image, ink, node, pill, sky, star, text, themes } from './Art';

interface Actions {
    tap(index: number): void;
    restart(): void;
    advance(): void;
    pause(): void;
    hint(): void;
}

type Cell = { node: Node; graphics: Graphics; number?: Label; picture?: Node; key?: string };

export class AtlasView {
    private readonly cells: Cell[] = [];
    private readonly buttons: Record<string, Node> = {};
    private readonly level: Label;
    private readonly time: Label;
    private readonly score: Label;
    private readonly line: Label;
    private readonly footer: Label;
    private readonly overlay: Node;
    private readonly heading: Label;
    private readonly detail: Label;
    private readonly cta: Label;
    private readonly side: number;
    private hintIndex = -1;
    private current?: Round;

    constructor(private readonly root: Node, private readonly spec: GameSpec,
        art: Partial<Record<Slot, SpriteFrame>>, actions: Actions) {
        const slot = (id: string) => {
            const target = root.getChildByName(id);
            if (!target) throw new Error('MainPage.prefab 缺少 ' + id);
            return target;
        };
        const p = themes[spec.theme];
        sky(slot('Sky'), p, art.planet);
        const header = slot('Header');
        const left = Label.HorizontalAlign.LEFT;
        this.level = text(header, '', -121, 579, 402, 26, p.accent, true, left);
        text(header, spec.title, -114, 495, 422, 72, '#FFFFFF', true, left);
        this.line = text(header, '', 0, 390, 650, 29, '#E4ECFF');
        this.score = text(header, '', -120, 305, 400, 32, p.bright, true, left);
        this.time = text(header, '', 186, 305, 264, 32, p.accent, true, Label.HorizontalAlign.RIGHT);
        const board = slot('Board');
        const n = spec.size;
        const pitch = 656 / n;
        this.side = pitch - 16;
        for (let i = 0; i < n * n; i++) {
            const x = (i % n - (n - 1) / 2) * pitch;
            const y = ((n - 1) / 2 - Math.floor(i / n)) * pitch - 60;
            const btn = node(board, 'Cell' + i, x, y, this.side, this.side);
            this.bind('cell' + i, btn, () => actions.tap(i));
            const cell: Cell = { node: btn, graphics: btn.addComponent(Graphics) };
            if (spec.template === 'order') cell.number = text(btn, '', 0, 0, this.side, 62, '#FFFFFF', true);
            else if (art.star) cell.picture = image(btn, art.star, this.side * 0.72);
            this.cells.push(cell);
        }
        const controls = slot('Controls');
        this.button(controls, 'restart', '重来', -226, -478, 187, actions.restart);
        this.button(controls, 'hint', '提示', 0, -478, 224, actions.hint, true);
        this.button(controls, 'pause', '暂停', 226, -478, 187, actions.pause);
        this.footer = text(controls, '', 0, -591, 650, 25, '#B3BEDC');
        this.overlay = slot('Overlay');
        this.overlay.addComponent(BlockInputEvents);
        const shade = this.overlay.addComponent(Graphics);
        shade.fillColor = ink(p.sky, 205);
        shade.rect(-2000, -2000, 4000, 4000);
        shade.fill();
        pill(shade, 610, 510, 58, p.card, 0, p.line);
        star(shade, 0, 180, 36, p.bright);
        this.heading = text(this.overlay, '', 0, 82, 540, 56, '#FFFFFF', true);
        this.detail = text(this.overlay, '', 0, -11, 546, 29, '#DBE7FF');
        this.cta = this.button(this.overlay, 'advance', '', 0, -142, 408, actions.advance, true);
    }

    private button(parent: Node, id: string, title: string, x: number, y: number,
        w: number, press: () => void, filled = false) {
        const p = themes[this.spec.theme];
        const btn = node(parent, id, x, y, w, 94);
        const g = btn.addComponent(Graphics);
        pill(g, w, 94, 47, filled ? p.bright : p.card, 0, filled ? undefined : p.line);
        this.bind(id, btn, press);
        return text(btn, title, 0, 0, w - 26, 32, filled ? p.sky : '#FFFFFF', true);
    }

    private bind(id: string, button: Node, handler: () => void) {
        this.buttons[id] = button;
        button.on(Node.EventType.TOUCH_END, handler);
    }

    targets() {
        const { width, height } = view.getVisibleSize();
        const scale = this.root.scale.x;
        return Object.fromEntries(Object.entries(this.buttons).map(([name, button]) =>
            [name, [0.5 + scale * button.position.x / width, 0.5 - scale * button.position.y / height]]));
    }

    private paint(cell: Cell, i: number, round: Round) {
        const g = cell.graphics;
        const s = this.side;
        const p = themes[this.spec.theme];
        const lit = !!round.cells[i];
        const hint = this.hintIndex === i;
        const key = [lit, hint, round.level].join('/');
        if (cell.key === key) return;
        cell.key = key;
        g.clear();
        pill(g, s, s, 36, lit ? '#AD7349' : '#0A1331', -7);
        pill(g, s, s, 36, lit ? p.bright : p.card, 0, lit ? '#FFE9A1' : p.line);
        if (cell.number) {
            cell.number.string = String(round.order[i] + 1);
            cell.number.color = ink(lit ? p.sky : '#FFFFFF');
        } else if (cell.picture && lit) {
            cell.picture.active = true;
        } else {
            if (cell.picture) cell.picture.active = false;
            if (lit) {
                star(g, 0, -6, s * 0.32, '#E7A23D');
                star(g, 0, 2, s * 0.32, '#FFFCDA');
                star(g, s * 0.29, s * 0.29, s * 0.055, '#FFFFFF');
            } else {
                star(g, 0, 0, s * 0.24, p.line);
                star(g, 0, 0, s * 0.17, p.card);
            }
        }
        if (hint) {
            g.strokeColor = ink(p.accent);
            g.lineWidth = 9;
            g.roundRect(-s / 2 + 6, -s / 2 + 6, s - 12, s - 12, 32);
            g.stroke();
        }
    }

    hint(index: number) {
        this.hintIndex = index;
        if (this.current) this.cells.forEach((cell, i) => this.paint(cell, i, this.current!));
    }

    clearFeedback() {
        this.hintIndex = -1;
        for (const cell of this.cells) {
            Tween.stopAllByTarget(cell.node);
            cell.node.setScale(1, 1, 1);
            cell.node.angle = 0;
        }
    }

    feedback(index: number, success: boolean) {
        this.hintIndex = -1;
        const target = this.cells[index].node;
        Tween.stopAllByTarget(target);
        target.setScale(1, 1, 1);
        target.angle = 0;
        if (success) tween(target).to(0.075, { scale: new Vec3(0.89, 0.89, 1) })
            .to(0.17, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
        else tween(target).to(0.06, { angle: 6 }).to(0.09, { angle: -6 }).to(0.06, { angle: 0 }).start();
    }

    render(round: Round, best: number) {
        this.current = round;
        const total = round.cells.length;
        const lights = this.spec.template === 'lights';
        const phase = round.phase;
        const p = themes[this.spec.theme];
        this.level.string = '第 ' + String(round.level).padStart(2, '0') + ' 关    /    ' + this.spec.size + ' × ' + this.spec.size;
        this.time.string = '剩余  ' + round.secondsLeft + ' 秒';
        this.time.color = ink(round.secondsLeft <= 10 ? '#FF9A9A' : p.accent);
        this.score.string = lights ? '已点亮  ' + round.progress + ' / ' + total
            : '下一个  ' + Math.min(total, round.correct + 1);
        this.line.string = lights ? '点击星星，切换它和上下左右的亮暗' : '从 1 依次点到 ' + total + '，点错扣 2 秒';
        this.footer.string = phase === 'ready'
            ? (lights ? '全部点亮即可过关，首次点击开始计时' : '首次点击开始计时')
            : round.moves + ' 步     ·     提示 ' + round.hints + ' 次     ·     最佳 ' + best + ' 关';
        this.cells.forEach((cell, i) => this.paint(cell, i, round));
        this.overlay.active = phase === 'won' || phase === 'lost' || phase === 'paused';
        if (!this.overlay.active) return;
        this.heading.string = phase === 'won' ? '过关啦！' : phase === 'paused' ? '已暂停' : '时间到';
        this.detail.string = '第 ' + round.level + ' 关    ·    ' + round.moves + ' 步    ·    ' + round.elapsed.toFixed(1) + ' 秒';
        this.cta.string = phase === 'won' ? '下一关' : phase === 'paused' ? '继续游戏' : '再试一次';
    }
}
