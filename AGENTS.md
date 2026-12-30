# CocosFrame 开发约定

- 仓库根是 Cocos Creator 3.8.8 示例，独立游戏在 `games/<id>`。处理游戏时先确定目标，避免把游戏定制写回模板。
- 新建游戏、换皮、页面、预览和打包请参考 [.agents/skills/cocosframe/SKILL.md](.agents/skills/cocosframe/SKILL.md)。在仓库根目录执行命令。
- 通过 Creator、AssetDB 或本仓库扩展创建和修改 .scene、.prefab、.anim、.meta。脚本移动时保留原有引用。预制体和场景创建后回读确认。
- 对公共源码变更运行 `npm run check`。涉及运行时画面、触控或打包的改动，在具备 Creator 和 Chrome 的环境执行相应的 `verify`，检查截图。
- 演示不依赖私人服务。不要提交开发者账号、密钥、付费插件、个人路径、构建产物或未经许可的图片与音频。
