'use strict';

// Only Creator serializes the detached tree. The open scene and its undo stack stay untouched.
exports.methods = {
  compose({ name, elements }) {
    const { Node, Layers, UITransform, Label, Button, Sprite, Color } = require('cc');
    if (!globalThis.cce?.Prefab?.generatePrefabDataFromNode) {
      throw new Error('需要 Creator 3.8.8 的场景面板和预制体服务');
    }
    function makeNode(id, width, height) {
      const node = new Node(id);
      node.layer = Layers.Enum.UI_2D;
      node.addComponent(UITransform).setContentSize(width, height);
      return node;
    }
    const root = makeNode(name, 750, 1334);
    try {
      for (const item of elements) {
        const child = makeNode(item.name, item.width, item.height);
        root.addChild(child);
        child.setPosition(item.x, item.y, 0);
        if (item.type === 'sprite') child.addComponent(Sprite);
        if (item.type === 'label' || item.type === 'button') {
          const label = child.addComponent(Label);
          label.string = item.text;
          label.fontSize = item.fontSize;
          label.lineHeight = Math.round(item.fontSize * 1.25);
          label.color = Color.fromHEX(new Color(), item.color);
          label.overflow = Label.Overflow.SHRINK;
          if (item.type === 'button') child.addComponent(Button);
        }
      }
      const result = cce.Prefab.generatePrefabDataFromNode(root);
      if (!result?.prefabData) throw new Error('Creator 未生成预制体');
      return result.prefabData;
    } finally {
      root.destroy();
    }
  },
};
