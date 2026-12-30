---
name: cocosframe
description: 在 CocosFrame 仓库中按自然语言需求创建或修改 Cocos Creator 3.8.8 小游戏、规划美术、生成页面与预制体、接入 Creator 扩展、自动试玩并构建微信或抖音包。适合询问玩法原型、换皮、测关、页面生成、错误修复和本地构建时使用。
---

# CocosFrame 开发流程

以仓库根目录为工作目录。Node 22.18+ 可直接加载玩法 TypeScript。首次使用运行 `npm ci`。执行 `node tools/cf.mjs help` 查看实际参数。可直接用 CLI，已连接 MCP 时也可调用同名 `cf_*` 工具。不要为了运行离线检查更改用户全局配置。

## 定位与策划

- 对已有游戏先运行 `node tools/cf.mjs list`，核对 `games/<id>/design/plan.md` 与 `games/<id>/assets/bundle/mainUI/config/game.json`。`plan`、`create`、`configure` 使用位置参数 `<id>`，其余针对独立工程的操作使用 `--game <id>`。省略 `--game` 会定位到根目录演示。分阶段需求请显式指定第一阶段参数，分别修改、验证和记录结果。
- 新游戏用 `plan <id> --brief "原始需求"`。由你理解玩法、画面与平台，把可落地的参数传给 `plan` 和 `create`。点灯翻转用 `--template lights`，顺序点击用 `--template order`。可选主题 midnight、lagoon、plum，棋盘边长 3 或 4，回合 10 至 600 秒。命令行只提取少量关键词，检查返回的 warnings。
- `create` 使用同一组参数，写入独立工程。已存在的目标使用 `configure <id>` 修改参数并同步策划。不要对无关需求强套模板。新机制要在目标工程的 `assets/script/game/Rules.ts`、视图及测试中实现，标明未完成的系统。模板创建成功仅表示起点可用。
- 玩法层不引用 cc。保持相同种子与关卡产生相同棋盘，关卡可通关，暂停不扣时，终局拒绝输入。若改变交互或胜负条件，同步调整模拟与试玩断言。

## 资源和编辑器

- `art list --game <id>` 提供资源槽及提示词。按实际需求用已授权的图片工具生成透明 PNG，或使用用户提供的资源。放入对应的 `design/inbox/` 后运行 `art import <槽名> --game <id>`。默认内置图形可离线运行。配置模型并明确要求使用时才运行可能计费的 `art draw`。不要提交密钥或私有素材。
- 先 `doctor --game <id>` 核对工程。Creator 中打开目标工程，等待 AssetDB 就绪。用 `editor inspect` 检查项目名、版本、入口和预览端口。连接异常时保留未保存的编辑，不切换到别的工程。
- 场景用 `editor scene Tutorial` 从主场景复制。独立预制体用 `prefab Header --elements 文件.json`。弹窗用 `page Help --title 玩法说明`，在调用点导入生成的 `HelpManager` 并调用 `HelpManager.instance.open()`。所有命令均带目标 `--game <id>`。脚本沿用 G、BaseManager、BaseNode 与 mainUI 分包。通过 Creator 或扩展创建和保存 .scene、.prefab、.anim、.meta，禁止文本改写或猜测 UUID。创建后读回节点、脚本和资源，超时先查结果再决定是否重试。

## 验证、修复与交付

1. `check --game <id>` 检查结构、类型和逻辑模拟。缺少 meta 时让 Creator 导入并刷新 AssetDB。缺失的自定义图可用 `repair --game <id>` 备份配置并回退内置绘制。对其他失败定位具体日志或断言，针对性修复并复跑同一检查。多次失败而证据不变时给出阻塞与已验证部分。
2. 已打开 Creator 可用 `preview --game <id>`，独立构建用 `verify web-mobile --game <id>`。查看目标工程 reports 下的 playtest.json、首屏、提示和结算截图，检查触控、边界和中文截断。修改源码后重新构建。
3. 按需求运行 `verify bytedance-mini-game` 或 `verify wechatgame` 并带目标 ID。报告构建目录、未验证的真机行为、AppID 配置状态。平台上传、发布与消息通知需要用户明确授权。
