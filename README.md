# CocosFrame

**用自然语言描述一款小游戏，得到可以在 Cocos Creator 里继续编辑、试玩和构建的工程。**

CocosFrame 面向 Cocos Creator 3.8.8 和 TypeScript。它把常驻主场景、资源分包、页面管理、Codex Skill、MCP 工具和自动试玩放在同一个仓库。根目录本身就是一个可打开的游戏工程。所有内置玩法和默认图形都可以离线运行。

[快速开始](#快速开始) · [开发流程](docs/workflow.md) · [命令与 MCP](docs/tools.md) · [平台构建](docs/platforms.md) · [参与贡献](CONTRIBUTING.md) · [English](docs/README.en.md) · [MIT](LICENSE)

| 点亮星图 · 3×3 | 星际接力 · 4×4 | 自定义贴图 · 4×4 |
| :--: | :--: | :--: |
| ![点击棋盘切换相邻星星](docs/screenshots/lights.png) | ![按数字顺序点选](docs/screenshots/order.png) | ![替换亮星并切换主题](docs/screenshots/skin.png) |

以上画面来自 Creator Web Mobile 构建在 Chrome 390 × 844 视口中的实际运行截图。

## 快速开始

准备 Node.js 22.18 或更新版本和 npm。从公开仓库克隆后，先验证本地环境和模板。

```bash
git clone https://gitcode.com/qqZisou/CocosFrame.git
cd CocosFrame
npm ci
npm run check
```

- **只想玩示例**　用 Cocos Creator **3.8.8** 打开仓库根目录，等资源导入完毕。双击 `assets/scene/Main.scene`，点击预览。
- **想看自动试玩**　安装 Creator 和 Chrome，运行 `npm run demo`。程序构建 Web 包、触控过关、检查存档并保存截图。打开结果中 `report` 指向的单文件 HTML，切换屏幕尺寸查看截图与操作记录。想亲自试玩时，运行 `npm run cf -- serve`，在浏览器打开本机地址，按 Ctrl+C 结束服务。
- **想让 Codex 开发**　运行 `npm run setup:mcp`，在 Codex 中打开并信任这个项目。项目级配置只写入本地 `.codex/config.toml`，已有配置会保留。也可以直接通过 [Skill](.agents/skills/cocosframe/SKILL.md) 使用命令行。

`npm run check` 使用固定版本的 Creator 类型声明，无需安装编辑器、Chrome 或图像服务。Creator 路径与平台要求见[环境设置](docs/platforms.md)。

## 从一句话开始

在 Codex 中输入这样的需求。

> 用 $cocosframe 创建一个 ID 为 comet 的竖屏小游戏《彗星接力》。做成薄荷色 4×4 棋盘，每关 45 秒，玩家从 1 点到 16。先模拟 100 关，再构建 Web 版试玩，最后生成抖音和微信本地包。

也可以直接运行以下命令。

```bash
npm run cf -- create comet --brief "《彗星接力》薄荷色 4×4 顺序点数字，每关 45 秒"
npm run cf -- simulate --game comet --levels 100
npm run cf -- verify web-mobile --game comet
npm run cf -- verify bytedance-mini-game --game comet
npm run cf -- verify wechatgame --game comet
```

打开 `games/comet/` 即可继续编辑。设计稿、图片需求、可执行代码、构建和报告都在该工程下。该目录默认由 Git 忽略，请为希望长期维护的游戏单独建立版本管理。重复创建同名工程会停止，更新配色可用 `npm run cf -- configure comet --theme plum`。

## 工作流

```mermaid
flowchart TD
    A[自然语言需求] --> B[Codex 与 CocosFrame Skill]
    B --> C[玩法策划和验收]
    B --> D[美术提示词与 PNG 资源]
    B --> E[游戏模板与参数]
    C --> F[CLI 与 MCP]
    D --> F
    E --> F
    F --> G[Creator 扩展与 AssetDB]
    F --> H[TypeScript 脚本和游戏配置]
    G --> I[场景、UI、预制体与资源]
    H --> J[Cocos Creator 3.8.8]
    I --> J
    J --> K[逻辑模拟、Web 试玩与截图]
    K --> L{验收}
    L -->|失败| M[定位、修复与复测]
    M --> F
    L -->|通过| N[抖音与微信小游戏本地包]
```

| 能力 | 本版实现 |
| --- | --- |
| 策划 | Codex 理解需求。CLI 提供关键词匹配、显式参数、设计稿和验收清单 |
| 模板 | 点灯翻转、顺序点击，两种棋盘尺寸、三套主题、固定种子、倒计时、暂停与存档 |
| 美术 | 内置 Graphics 绘制，可导入透明 PNG。可选接入返回 Base64 PNG 的图像服务 |
| 编辑器 | 自带项目扩展。使用 Creator 复制主场景、创建声明式 UI 与预制体、生成页面脚本 |
| 测试 | 玩法模拟、类型检查、节点引用检查、真实浏览器点击、截图和错误记录 |
| 修复 | 丢失的自定义贴图可备份后回退内置绘制。其他问题由开发者或 Codex 根据日志修复、复测 |
| 构建 | Web Mobile、抖音和微信。默认使用测试标识，无平台上传或发布操作 |

## 在框架上开发

- [开发流程](docs/workflow.md) 说明如何扩展玩法、替换资源、生成弹窗，以及原有 CocosFrame 模块如何对应。
- [工具手册](docs/tools.md) 列出 18 个 MCP 工具、命令参数、运行条件和常见故障。
- [构建与验收](docs/platforms.md) 说明 AppID、构建目录、截图证据、模拟器和真机的区别。

本版覆盖竖屏单机游戏。新类型玩法需要编写规则和视图。登录、广告、支付、业务后端和商店审核由各项目自行接入。工程不包含商业插件、旧业务服务或账号配置。

## 开源许可

代码和仓库内自制示例采用 [MIT License](LICENSE)，允许商用、修改与分发，请保留版权和许可声明。Cocos Creator、第三方依赖、外部模型与用户导入素材各自遵守对应条款。流程设计参考 [OpenGame](https://github.com/nexu-io/opengame)，运行本项目无需安装 OpenGame。
