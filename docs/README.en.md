# CocosFrame

A Cocos Creator 3.8.8 starter project and toolchain for portrait mini-games. It includes a TypeScript runtime, two playable puzzle templates, a project-level Codex skill, a local editor extension and an MCP server. [中文指南](../README.md)

## Start

Use Node.js 22.18 or newer. The checks use the public Creator type declarations and work without an editor installation.

```sh
git clone https://gitcode.com/qqZisou/CocosFrame.git
cd CocosFrame
npm ci
npm run check
node tools/cf.mjs create comet --brief "Tap the numbers in order" --template order --title Comet --theme lagoon
```

Open the repository root or `games/comet` with Creator 3.8.8 and preview `assets/scene/Main.scene`. Keep a separate backup or version control for your game. The framework ignores the games directory.

## Use Codex

Run `npm run setup:mcp` to generate a local project configuration. Open the trusted project in Codex. The [skill](../.agents/skills/cocosframe/SKILL.md) describes the workflow. Other MCP clients can start Node with the absolute path to `tools/mcp.mjs` over stdio.

The command line supports explicit template and theme values. Use `lights` for a cross-shaped toggle puzzle or `order` for sequential taps. The starter UI and the generated design notes use Chinese. Codex can adapt those strings and implement additional mechanics.

## Verify

Set `COCOS_CREATOR` to your Creator executable and `CF_CHROME` to a Chromium executable if automatic discovery fails. The Web workflow performs real Canvas taps in headless Chrome. Other targets produce local packages and validate their structure.

```sh
node tools/cf.mjs verify web-mobile --game comet
node tools/cf.mjs verify bytedance-mini-game --game comet
node tools/cf.mjs verify wechatgame --game comet
```

Outputs live under the selected project's build/cocosframe and reports directories. Open the Web test's standalone HTML report to compare screenshots and inspect the input trace for each viewport. Native developer tools, device checks and publication are separate steps. Image generation is optional and requires an explicit CLI request. No model credentials are required to play the samples.

Released under the [MIT License](../LICENSE). External tools and imported content retain their own terms.
