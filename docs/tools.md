# 命令与 MCP

[返回首页](../README.md) · [开发流程](workflow.md) · [平台构建](platforms.md)

## 连接 Codex

在已安装依赖的仓库内执行 `npm run setup:mcp`。命令使用当前 Node 与脚本的绝对路径创建项目配置，只影响此工程。若已有配置，工具打印可合并的配置段并保留原文件。移动仓库、更换 Node 路径后重新执行并核对路径。重新打开受信任的项目后，可通过 `cf_doctor`、`cf_list` 验证。

通用 MCP 客户端使用 stdio，命令为 Node 的可执行路径，唯一参数为仓库下 `tools/mcp.mjs` 的绝对路径。无需在公网暴露服务或安装商业插件。构建建议设置至少 720 秒工具超时。手动测试可运行 `node tools/mcp.mjs`，进程等待标准输入上的 MCP 消息属于正常情况。

### 各模块的边界

- **Skill** 位于 [项目技能目录](../.agents/skills/cocosframe/SKILL.md)，负责从需求选择模板、组织资源、解释测试结果并指导修复。
- **MCP 和 CLI** 复用 [commands.mjs](../tools/commands.mjs) 的参数校验与实现。MCP 只开放明确列出的操作。CLI 还可显式请求图像服务，或启动本地静态预览。
- **编辑器扩展** 使用同用户的本机管道和临时会话信息，核对工程 UUID。Creator 的 AssetDB 复制场景，场景进程将脱离当前场景的节点树序列化成预制体。扩展依赖 3.8.8 的预制体接口。不同版本应先在独立工程做兼容验证。
- **信任范围** 只打开受信任的工程。模拟会运行该工程的 TypeScript，Creator 也会编译工程代码。构建使用隔离副本，目的在于避免缓存或编辑器锁冲突。运行不受信任代码需要独立的系统隔离环境。

## 命令速查

下表省略前缀 `node tools/cf.mjs`。创建、策划和配置使用第一个位置参数作为游戏 ID。访问独立游戏时，其他命令带 `--game <id>`，MCP 对应字段为 `game`。未指定目标时使用根目录演示。图片导入必须指定游戏。

| CLI | MCP 工具 | 输出或行为 |
| --- | --- | --- |
| `doctor` | `cf_doctor` | 目标路径、Node 版本、Creator 定位、编辑器状态与浏览器配置 |
| `list` | `cf_list` | 可用模板和本地游戏 |
| `plan <id> --brief "需求"` | `cf_plan` | 预览配置、验收与资源需求 |
| `create <id> --brief "需求"` | `cf_create` | 新建独立 Creator 项目，拒绝重名 |
| `configure <id> --theme plum` | `cf_configure` | 修改参数并同步默认说明和图像提示 |
| `art list` | `cf_assets` | 可用图像槽位与提示词 |
| `art import star --game night` | `cf_import` | 导入暂存区 PNG，可选 replace |
| `editor inspect` | `cf_editor` | 支持 inspect、refresh、open 和 scene 四种 action |
| `prefab Badge --elements examples/badge.json` | `cf_prefab` | 在编辑器中生成预制体，MCP 直接传 elements 数组 |
| `page Help --title 帮助` | `cf_page` | 弹窗预制体、页面和管理器脚本 |
| `typecheck` | `cf_typecheck` | TypeScript 诊断 |
| `simulate --levels 100` | `cf_simulate` | 1 至 10000 关模拟，默认 32 关 |
| `check` | `cf_check` | 结构与引用检查、类型检查、模拟 |
| `repair` | `cf_repair` | 备份配置，清理确实缺文件的贴图绑定并复检 |
| `preview` | `cf_preview` | 通过 Creator 预览端口执行触控测试，需要打开编辑器 |
| `build wechatgame` | `cf_build` | 本地构建与输出结构验证 |
| `playtest` | `cf_playtest` | 试玩当前源码对应的最新 Web 包 |
| `verify web-mobile` | `cf_verify` | 检查、构建，Web 额外进行三种尺寸试玩 |

### 新建参数

```json
{
  "id": "comet",
  "brief": "《彗星接力》4×4 顺序点击",
  "template": "order",
  "title": "彗星接力",
  "theme": "lagoon",
  "size": 4,
  "seconds": 45,
  "seed": 123
}
```

- `id` 最长 40 位，由小写字母、数字和短横线组成，以字母开头。避开 Windows 保留文件名。
- `brief` 是原始需求，最长 4000 字符。创建时其余字段可选。
- `template` 为 lights 或 order，`theme` 为 midnight、lagoon 或 plum。
- `title` 最长 16 字符。棋盘 `size` 为 3 或 4。时限 `seconds` 为 10 至 600，`seed` 为 0 至 4294967295 的整数。
- `configure` 仅接受 id、title、theme、size、seconds 和 seed。更换玩法时创建单独工程或显式迁移代码。

### 常见问题

| 现象 | 排查步骤 |
| --- | --- |
| 编辑器未连接 | 运行 doctor，确认目标工程路径，打开该目录并启用扩展，等待 AssetDB 完成导入 |
| 场景有未保存改动 | 在 Creator 中检查并保存或撤销改动，再打开目标场景 |
| 缺少 .meta | 打开对应工程或刷新 AssetDB。不要手填 UUID。发布前确认配套元数据完整 |
| 预制体已存在或请求超时 | 在 Creator 中核对生成结果，保留已有资源，使用新名称或针对现有模块开发 |
| 模拟或类型检查失败 | 读取第一个出错关卡和文件位置，用相同种子复现，修复后重跑原命令 |
| 构建已过期 | 重新执行 verify。旧包仍保留在各自的输出目录 |
| 浏览器打不开 | 确认 Chrome 已安装，或设置 CF_CHROME 为兼容浏览器的绝对路径 |

构建、图片、游戏目录和本机连接配置默认忽略。仓库不包含任何模型密钥或平台 AppID。
