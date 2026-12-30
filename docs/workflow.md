# 从需求到独立游戏

[返回首页](../README.md) · [工具参数](tools.md) · [平台与验收](platforms.md)

## 建立项目

在仓库根目录运行。下面的示例先查看将要创建的内容，再生成独立工程。把明确的参数传给 CLI 可以避免自然语言中的歧义。

```bash
node tools/cf.mjs plan night --brief "《月夜点灯》3×3，30秒，点亮全部星星"
node tools/cf.mjs create night --brief "《月夜点灯》3×3，30秒，点亮全部星星" --seed 42
node tools/cf.mjs check --game night
```

`plan` 返回的 `warnings` 会提示模板没有覆盖的部分。CLI 根据《书名号》、秒数、棋盘尺寸、主题和玩法关键词填充参数。复杂需求由 Codex 分解，开发者也可以直接修改代码。若需求含多个阶段，每阶段明确传入参数并保存测试结果。

| 工程相对路径 | 用途 |
| --- | --- |
| `design/plan.md` | 需求原文、规则、模板范围、验收条件 |
| `design/assets.json` | 美术槽位、提示词和建议尺寸 |
| `design/inbox/` | 待审图片，位于运行时资源之外 |
| `assets/bundle/mainUI/config/game.json` | 实际生效的模板、主题、时间、种子和资源绑定 |
| `assets/scene/Main.scene` | 主场景与入口脚本绑定 |
| `assets/bundle/mainUI/prefab/MainPage.prefab` | 天空、标题、棋盘、操作区和弹窗容器 |
| `assets/script/game/Rules.ts` | 纯玩法，编辑器、模拟器和 Node 共用 |
| `assets/script/view/mainUI/` | 主界面与输入处理 |
| `reports/` 与 `build/cocosframe/` | 本地检查记录、截图、日志与构建产物 |

每个工程使用新的工程 UUID。资源和对应的元数据作为完整的模板一起复制，保留场景与代码间的引用。新游戏可以单独用 Creator 打开，不会自动跟随框架升级。工具仍从框架根目录执行。

## 原框架的迁移方式

保留主场景和分包路径，提取通用能力后移除了旧项目的服务器、账号、广告、埋点、视频业务和具体美术资源。旧项目的全部 API 并不保证兼容。迁移已有页面时先检查业务服务依赖与生命周期。

| 模块 | 新工程中的职责 |
| --- | --- |
| Main、Config、G | 初始化 RootBaseNode，维护 PageContent、PopupContent、PageTopContent 与 LoadingContent |
| EventUtil、BaseNode | 通过常驻节点分发事件，按注册时的回调与目标解绑。重写 onDestroy 时调用父类 |
| ResMgr | Bundle 加载、同资源并发请求合并和失败传播。所有实例销毁后才能释放对应 Bundle |
| BaseManager、UIHelper | 等待资源、复查父节点有效性、实例化预制体，支持传入取消条件 |
| MainManager、MainPage、MainResPath | 保留 Manager、Page、ResPath 结构，加载分包中的主页面并挂载脚本 |
| StorageUtil、Platform | 按游戏 ID 隔离存档，处理进入后台时的暂停。存储不可用时退回内存 |

默认启动链路为 `Main → config/game → MainManager → MainPage.prefab → MainPage.init → AtlasView`。示例入口无登录依赖。原场景保留的视频节点仅用于保持层级兼容，不会请求媒体资源。

## 换皮与导入

```bash
node tools/cf.mjs configure night --theme plum --size 4 --seconds 45
node tools/cf.mjs art list --game night
```

修改配置后，工具会同步仍采用默认内容的设计说明与提示词。自行编辑的提示词保持原样。已导入的图片也会保留，换色只影响内置绘制。

| 槽位 | 用途 | 建议尺寸 |
| --- | --- | --- |
| planet | 标题旁的行星，两种模板共用 | 512 × 512 |
| star | 点灯模板中已经点亮的格子 | 256 × 256 |

可以让 Codex 根据资源清单生成图片，也可以提供自己的透明 PNG。将文件放到 `games/night/design/inbox/star.png` 后运行以下命令。

```bash
node tools/cf.mjs art import star --game night
node tools/cf.mjs verify web-mobile --game night
```

输入须为 64 至 2048 像素的正方形 PNG，不超过 8 MiB，同时包含透明背景和可见像素。导入时重编码，保存到 `assets/bundle/mainUI/texture` 并绑定到对应的 SpriteFrame。默认保留已有图片，明确替换时用 `--replace`。已打开的 Creator 可以执行 `editor refresh --game night`，待 AssetDB 生成元数据后再提交独立工程。

### 可选的模型服务

仅 `art draw` 请求图像服务。调用可能计费，会向指定服务发送该槽位的提示词。通过本机环境设置 `CF_IMAGE_ENDPOINT` 为完整生成接口，`CF_IMAGE_MODEL` 为支持透明 PNG 的模型名称。需要认证时使用 `CF_IMAGE_API_KEY`。服务须使用 HTTPS，回环地址允许 HTTP。

```bash
node tools/cf.mjs art draw planet --game night
# 查看待审图片后再导入
node tools/cf.mjs art import planet --game night
```

接口接收 JSON POST 请求，字段为 `model`、`prompt`、`n=1`、`size=1024x1024`、`background=transparent` 和 `output_format=png`。响应需要含 `data[0].b64_json`。授权使用 Bearer 请求头。不会追随重定向、下载图片链接或自动重试计费请求。图像服务适配器可用本机模拟服务测试，详见 [art.test.mjs](../tests/art.test.mjs)。

## 在编辑器中添加页面

先用 Creator 3.8.8 打开 `games/night`，等待资源导入。确认扩展 `cocosframe` 已启用，场景面板可用。

```bash
node tools/cf.mjs editor inspect --game night
node tools/cf.mjs editor open --game night
node tools/cf.mjs page Help --title "如何点灯" --game night
node tools/cf.mjs check --game night
```

该命令通过编辑器创建 `mainUI/prefab/HelpPage.prefab`，包含 Title、Content 和 Close，并在 `assets/script/view/Help` 下写入管理器、页面组件和资源路径。在主页面按钮回调中可以这样使用。

```ts
import { HelpManager } from '../Help/HelpManager';

await HelpManager.instance.open('如何点灯');
```

生成器不会自动替换主页面。控制器在首次打开时挂到预制体实例，关闭按钮销毁该实例。如果需要在弹窗显示期间停表，请在页面逻辑中处理暂停与恢复。

想创建独立的 UI 骨架或以主场景为起点添加新场景，可用以下命令。

```bash
node tools/cf.mjs prefab Badge --elements examples/badge.json --game night
node tools/cf.mjs editor scene Tutorial --game night
```

[示例 UI 文件](../examples/badge.json) 使用中心原点、750 × 1334 画布，支持容器、文本、按钮和空精灵。创建后用 Creator 绑定具体图像和业务。场景复制后仍然使用已有入口脚本。调整新场景节点和脚本时，保持主场景独立。

## 增加一种玩法

1. 参考 [模板文件](../templates/order.json) 定义规则、验收点和默认值。同步更新 `tools/project.mjs` 和 `tools/plan.mjs` 中的模板约束与选择逻辑、`tools/commands.mjs` 的列表。
2. 在玩法层实现状态和输入，避免依赖 DOM 或帧率。当前 `Round` 提供 start、tap、tick、pause、resume、hint 和 next。确保相同参数与输入能复现结果。
3. 在视图层接入显示与交互。需要完全不同的交互时可更换 AtlasView 和主页面，保留公共加载与资源服务。
4. 按新规则扩展 `tools/qa.mjs`、`tools/playtest.mjs` 和 tests。预览并确认正常路线、失败路线、重开和移动端画面。
