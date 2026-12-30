# 构建与验收

[返回首页](../README.md) · [开发流程](workflow.md) · [工具手册](tools.md)

## 环境

| 任务 | 依赖 |
| --- | --- |
| 创建项目、类型检查、离线模拟 | Node.js 22.18+、npm ci |
| 创建场景和预制体、编辑器预览 | Creator 3.8.8 打开目标工程并启用 cocosframe 项目扩展 |
| 从命令行构建 | 已可正常启动的 Cocos Creator 3.8.8，已安装相应平台支持 |
| 自动试玩 | 桌面 Google Chrome，或通过 CF_CHROME 指定兼容 Chromium 可执行文件 |
| 平台模拟器、真机 | 对应平台开发者工具、按平台要求配置的开发者权限和 AppID |

Mac 默认查找 `/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator`。Windows 默认查找 `C:/ProgramData/cocos/editors/Creator/3.8.8/CocosCreator.exe`。首版实测平台是 macOS，其他系统请使用实际安装路径。路径含空格时保留引号。

```bash
export COCOS_CREATOR="/path/to/CocosCreator"
export CF_CHROME="/path/to/chrome"
node tools/cf.mjs doctor
```

在 Windows PowerShell 中可以这样设置。

```powershell
$env:COCOS_CREATOR = "D:\Cocos\Creator\3.8.8\CocosCreator.exe"
$env:CF_CHROME = "C:\Program Files\Google\Chrome\Application\chrome.exe"
node tools/cf.mjs doctor
```

## Web 验收

以下命令针对根目录示例。将 `--game comet` 加到各命令末尾可以指定独立游戏。

```bash
node tools/cf.mjs check
node tools/cf.mjs verify web-mobile
node tools/cf.mjs playtest
node tools/cf.mjs serve
```

1. **结构检查**　校验入口场景、节点绑定、分包、预制体插槽、元数据、资源路径和内部引用。检查缺失的元数据时会列出 `missingMeta`，新导入的 PNG 可在 Creator 中生成元数据。
2. **逻辑模拟**　以固定种子模拟 32 关。提示路线每步消耗 0.35 秒，慢速路线每步等待 4 秒，无操作路线启动计时后等待超时。slowWins 是按给定节奏获得的结果，不能代表实际玩家的通关率。
3. **构建**　复制游戏资产与必要的项目设置至临时工程，调用 Creator CLI。核对退出码、结束日志、引擎版本、平台、启动场景、分包和关键文件。3.8.8 正常结束可能返回 36。每次构建都使用新目录，避免把旧包当成新结果。
4. **真实触控**　用回环地址提供 Web 包，Playwright 在 390 × 844、360 × 640、768 × 1024 三个视口中点击 Canvas。检查提示、棋盘变化、暂停、继续、重开、过关、下一关、重载存档和浏览器错误。检查首屏、提示、暂停与过关截图可以发现程序断言遗漏的遮挡。
5. **修复**　先看 reports 下的日志和失败画面。自定义图片缺失时运行 `node tools/cf.mjs repair`，工具会先备份配置，再恢复内置绘制。脚本或场景问题依照最先失败的检查项处理，修复后重复相同命令。

已打开编辑器时可以运行 `node tools/cf.mjs preview`，该命令打开 Main 场景并在 Creator 预览服务上执行一轮点击。若场景尚未保存，先在编辑器内处理。Web 测试仅在回环地址带 `?cf_qa=1` 时暴露只读快照。

## 抖音和微信

```bash
node tools/cf.mjs verify bytedance-mini-game
node tools/cf.mjs verify wechatgame
```

两种目标都使用竖屏配置。本地默认写入测试标识，结果里的 `appIdConfigured` 为 false。正式项目可在本机环境中分别设置 `CF_DOUYIN_APPID` 和 `CF_WECHAT_APPID` 后重建。不要将账号密钥、上传私钥、业务 SDK 或本机配置放入模板。

`verify` 在小游戏目标只检查构建和包结构。使用开发者工具导入返回的 `output` 目录，该目录应同时包含 game.js、game.json 与 project.config.json。真机预览、上传、审核和正式发布需要另行完成。

抖音开发者工具已安装并提供 `douyinide` 时，可将本地包作为小游戏打开。把路径替换为本次构建返回的绝对路径。

```bash
douyinide open-project-window -c Codex --path "/absolute/path/to/output" --type microgame
douyinide get-project-windows-info -c Codex
```

在对应窗口编译并保存操作前截图。按截图的实际缩放比例换算坐标，用模拟器点击后立即再次截图。小游戏开发工具环境会输出 `[CocosFrame:state]`，包含 phase、level、moves、progress、hints 和 best。对比同一窗口新增的状态与画面，判断操作是否真的生效。测试标识的支持情况取决于开发工具版本。

## 结果在哪里

| 路径 | 内容 |
| --- | --- |
| `build/cocosframe/<平台>-<时间>-<随机后缀>/` | 每次成功生成的独立本地包 |
| `reports/<平台>.json` | 最近一次构建的文件名、资源指纹、检查统计和退出状态 |
| `reports/<平台>-*.log` | Creator 构建日志 |
| `reports/playtest-*/` | Web 试玩报告 index.html、结构化步骤 playtest.json、截图和失败记录 |
| `reports/preview-*/` | Creator 预览服务的试玩记录 |

每一轮浏览器试玩都会在结果目录生成可离线打开的 `index.html`，内嵌各视口截图、触控表和错误信息。失败时报告会优先展示出错的视口。分享报告前检查其中的项目内容和错误路径。

每次构建读取已保存到磁盘的文件。临时副本只包含资产、引擎和项目设置、默认导入设置、TypeScript 配置以及重新生成的包信息。尚未保存的编辑、第三方构建钩子、项目扩展、原生定制和自定义构建模板不会自动带入。依赖这些内容的项目需要扩展复制清单与构建检查，或改用 Creator 自身的构建面板。

## 首版验证范围

- 在 macOS 的 Creator 3.8.8 上验证了两种模板、页面和预制体生成、透明 PNG 导入、编辑器在线预览与三个构建目标。
- 抖音开发者工具模拟器中，默认点灯第一关从 5 格亮起，三个有效点击后 9 格全亮，出现胜利弹窗并进入第二关。一次点击命令未产生状态变化，复查后在同格重新点击成功。编译提示引擎 cc.js 超过 500 KB，工具跳过该文件的 ES5 转换。
- 微信仅验证本地构建与包结构。尚未验证微信模拟器、实体手机、平台上传、生产 AppID 和外部付费模型。
