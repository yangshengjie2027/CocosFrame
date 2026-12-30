import { Color, Graphics, Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import type { Theme } from '../../game/Rules';

export const themes = {
    midnight: { sky: '#0D1635', glow: '#362E6B', card: '#202C55', line: '#47588B', accent: '#8DE6FF', disk: '#9873EB', bright: '#FFD574' },
    lagoon: { sky: '#06262E', glow: '#0D4B54', card: '#103D48', line: '#387078', accent: '#86F4CF', disk: '#29B3AA', bright: '#FFCE79' },
    plum: { sky: '#2A1238', glow: '#61254C', card: '#482347', line: '#835075', accent: '#FFACBF', disk: '#EC7191', bright: '#FFE59A' },
} satisfies Record<Theme, object>;
export type Palette = typeof themes[Theme];

export function ink(hex: string, alpha = 255) {
    const color = Color.fromHEX(new Color(), hex);
    color.a = alpha;
    return color;
}

export function node(parent: Node, name: string, x: number, y: number, w: number, h: number) {
    const n = new Node(name);
    n.layer = parent.layer;
    parent.addChild(n);
    n.setPosition(x, y);
    n.addComponent(UITransform).setContentSize(w, h);
    return n;
}

export function text(parent: Node, content: string, x: number, y: number, w: number,
    size: number, color = '#FFFFFF', bold = false, align = Label.HorizontalAlign.CENTER) {
    const n = node(parent, 'Text', x, y, w, size * 1.6);
    const label = n.addComponent(Label);
    label.overflow = Label.Overflow.SHRINK;
    label.horizontalAlign = align;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    label.enableWrapText = false;
    label.isBold = bold;
    label.fontSize = size;
    label.lineHeight = Math.ceil(size * 1.25);
    label.color = ink(color);
    label.string = content;
    return label;
}

export function image(parent: Node, frame: SpriteFrame, size: number) {
    const sprite = node(parent, 'Artwork', 0, 0, size, size).addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = frame;
    return sprite.node;
}

export function pill(g: Graphics, w: number, h: number, r: number, fill: string, y = 0, edge?: string) {
    g.fillColor = ink(fill);
    g.roundRect(-w / 2, -h / 2 + y, w, h, r);
    g.fill();
    if (edge) {
        g.lineWidth = 2;
        g.strokeColor = ink(edge);
        g.roundRect(-w / 2, -h / 2 + y, w, h, r);
        g.stroke();
    }
}

export function dot(g: Graphics, x: number, y: number, r: number, hex: string, alpha = 255) {
    g.fillColor = ink(hex, alpha);
    g.circle(x, y, r);
    g.fill();
}

export function star(g: Graphics, x: number, y: number, r: number, hex: string) {
    g.fillColor = ink(hex);
    g.moveTo(x, y + r);
    for (let i = 1; i < 10; i++) {
        const a = i * Math.PI / 5;
        const length = i % 2 ? r * 0.52 : r;
        g.lineTo(x + Math.sin(a) * length, y + Math.cos(a) * length);
    }
    g.close();
    g.fill();
}

/** 小程序默认仅依赖 Graphics。换皮图可替换行星和亮星。 */
export function sky(parent: Node, p: Palette, planet?: SpriteFrame) {
    const g = parent.addComponent(Graphics);
    g.fillColor = ink(p.sky);
    g.rect(-2000, -2200, 4000, 4400);
    g.fill();
    for (let r = 740; r >= 100; r -= 32) dot(g, 240, 508, r, p.glow, 16);
    for (let i = 1; i <= 96; i++) {
        const x = ((i * 251 + i * i * 13) % 750) - 375;
        const y = ((i * 457 + i * i * 11) % 1880) - 940;
        if (i % 17 === 0) star(g, x, y, 8, p.bright);
        else dot(g, x, y, 1.2 + i % 3 * 0.67, p.accent, 54 + i % 5 * 30);
    }
    const n = node(parent, 'Planet', 221, 501, 252, 218);
    if (planet) { image(n, planet, 220); return; }
    n.angle = 18;
    const orbit = n.addComponent(Graphics);
    for (let i = 0; i < 3; i++) {
        orbit.strokeColor = ink(p.accent, 30 + 22 * i);
        orbit.lineWidth = 1.6;
        orbit.ellipse(0, 0, 162 - i * 16, 46 - 6 * i);
        orbit.stroke();
    }
    dot(orbit, 0, 0, 75, p.disk);
    dot(orbit, -12, 13, 59, '#FBE9FF', 36);
    dot(orbit, -22, 32, 32, '#FFFFFF', 19);
    dot(orbit, 16, 30, 12, p.sky, 32);
    dot(orbit, 32, 12, 6, p.sky, 44);
    dot(orbit, -26, -45, 16, p.sky, 32);
    orbit.strokeColor = ink(p.bright);
    orbit.lineWidth = 9;
    orbit.moveTo(-78, 20);
    orbit.bezierCurveTo(-204, -20, -44, -46, 78, -18);
    orbit.bezierCurveTo(132, -6, 129, 12, 79, 18);
    orbit.stroke();
    star(orbit, 101, 73, 14, p.bright);
    dot(orbit, -132, -24, 7, p.accent);
}
