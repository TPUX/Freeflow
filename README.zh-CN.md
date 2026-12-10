<h1 align="center">
  <img src="./assets/readme/hero.gif" width="100%" alt="Freeflow，Figma 流程连线插件：Sign in 按钮连到“Signed in?”判断，绿色 Yes 通往 Home，红色虚线 No 通往 Error">
</h1>

<p align="center"><a href="README.md">English</a> · <b>简体中文</b></p>

Figma 流程连线插件。按住 Shift 点选两个画板，Freeflow 就会在它们之间画出一条整洁的箭头。你可以给线加标签、把它变成 ◆ 判断，之后随意移动画板，连线会跟着走，并自动避让。

免费、不限数量，不需要账号，也不联网。每条线、每个标签和 ◆ 都是普通的 Figma 图层，关掉插件后仍可编辑。

<p align="center">
  <img src="./assets/readme/showcase.png" width="100%" alt="用 Freeflow 在 Figma 中画的登录流程：Get started 进入 Sign in，Signed in? 判断分出 Yes 到 Home、No 到 Error，Home 的头像进入 Profile，灰色虚线 Retry 从 Error 回到 Sign in">
</p>

> 插件界面为英文，下文的按钮和菜单名保留英文原文，方便对照。

## 目录

- [安装](#安装)
- [画流程线](#画流程线)
- [加标签和判断](#加标签和判断)
- [改连线样式](#改连线样式)
- [手动调整连线](#手动调整连线)
- [让 AI agent 来画](#让-ai-agent-来画)
- [常见问题](#常见问题)
- [开发者](#开发者)
- [可选：用 Hammerspoon 加快捷键](#可选用-hammerspoon-加快捷键)

## 安装

需要 Figma 桌面版。导入一次后，每个文件都能用。

1. 把本仓库下载到一个固定的文件夹，例如 `~/Figma Plugins/freeflow`。
2. 在 Figma 中打开任意设计文件，选择 **Plugins → Development → Import plugin from manifest…**
3. 选择该文件夹里的 `manifest.json`。
4. 运行 **Plugins → Development → Freeflow**，或在快捷操作（⌘ /）中搜索 "Freeflow"。

## 画流程线

| 想要 | 这样做 |
|---|---|
| 连接两个对象 | 选中一个，再按住 **Shift 点击**下一个。继续 Shift 点击可以一路连下去。 |
| 不按 Shift 也能连 | 选中一个对象，点面板状态栏里的 **Link to…**，再点击目标。 |
| 从画板里的按钮连出 | 选中按钮（⌘ 点击），点 **Link to…**；或者直接 **⌘⇧ 点击**目标。 |
| 恢复普通多选 | 关掉面板顶部的 **Auto-connect**。连线仍会跟随对象。 |

Freeflow 开着时，连线会跟随对象移动。如果在关闭插件时移动过东西，重新打开它就会自动补齐。

## 加标签和判断

选中一条线，旁边会出现一个小工具条：**Preset ▾ · ● ▾ · + Add ▾**。

| 类型 | 样子 | 用于 |
|---|---|---|
| **Label** | 线上的小胶囊 | 简短的操作或结果：`Tap Save`、`Auto` |
| **Condition** | 带 `IF` 标记的深色卡片 | 这一步依赖的条件：`If storage is on` |
| **Branch** | 线上的 ◆，问题写在上方 | 有多个结果的判断 |

点 **+ Add** 一下就加上 Label；旁边的 **▾** 可以在三种类型间切换。文字会自动选中，直接在画布上输入即可。

**使用 ◆**

- 从 ◆ 连出的线会按顺序自动加上标签：**Yes**（绿）、**No**（红、虚线）、**Else**（橙、虚线）。也可以在标签菜单里换成 `Timeout` 等其他结果。
- 加一个结果：选中 ◆，再 **Shift 点击**一个画板。把已有的线接到 ◆：选中 ◆，再 Shift 点击那条线。
- 一个 ◆ 最多 3 条出路。结果更多时，在其中一条出路上（例如 **Else**）再加一个 ◆。
- 删除 ◆ 会一并删除它的问题和连线。只删了问题卡片？点一下 ◆ 就会恢复。

## 改连线样式

选中一条或多条线，用画布上的工具条或面板修改，改动立即生效。

**预设**最快。新画的线默认用 **Primary**。

| 预设 | 样子 | 用于 |
|---|---|---|
| Primary | 橙色实线 | 主流程（默认） |
| Branch | 橙色虚线 | 备选路径 |
| Subtle | 灰色虚线，较细 | 次要或返回路径 |
| Success | 绿色实线 | 成功结果 |
| Error | 红色虚线 | 错误结果 |

想保存自己的样式：调好一条线后点 **+ Save**。线不匹配任何预设时，面板显示 **Custom**。

面板还可以设置形状（Elbow · Curved · Straight）、实线或虚线、颜色、圆角、起点和终点的端点样式，以及线从哪一边出、从哪一边进（**Auto** 自动选最短路径）。

## 手动调整连线

在画布上直接拖动连线，给它留出更多空间。Freeflow 会把你的拖动当作意图：

- **整条拖动**：中间部分跟着走，两端沿着画板边缘滑动。
- **拖选框的一条边**：只移动那一段。
- **调整会被保留**：画板移动后放不下时，线会先回到自动路线，等空间够了再恢复成你调的样子。
- **拖到画板上方松手了？** 线会回到原来的图层，不会被画板裁切。

想重置一条线：改它的起止边或形状即可。

## 让 AI agent 来画

AI agent（例如通过 Figma `use_figma` 调用的 Claude）可以用脚本画线、读线、改线，效果和手画一样。前提是先在该文件里打开一次 Freeflow。

- Agent skill：[`skill/figma-freeconnect/`](skill/figma-freeconnect/SKILL.md)。用 `sh skill/install.sh` 安装，然后用 `$figma-freeconnect` 调用。
- API 文档：[`agent-api.md`](skill/figma-freeconnect/references/agent-api.md)

## 常见问题

| 问题 | 解决 |
|---|---|
| Shift 点击变成了多选，没有画线 | 打开面板顶部的 **Auto-connect**。 |
| Shift 点击画板里的按钮，选中的却是整个画板 | 选中按钮（⌘ 点击），点 **Link to…**，再点击目标；或者 ⌘⇧ 点击目标。 |
| 提示 "All connections full" | 这个 ◆ 已有 3 条出路。在其中一条出路上再加一个 ◆。 |
| 移动东西后连线位置不对 | 打开 Freeflow，或运行 **Plugins → Freeflow → Refresh all connectors**。 |
| 连线穿过了画板 | 手动设置 **Start** / **End** 边，或把画板间距拉大。 |
| 脚本报错 "Open Freeflow once in this file first" | 在该文件里打开一次 Freeflow，再运行脚本。 |

## 开发者

| 路径 | 说明 |
|---|---|
| `src/` | 插件源码。`node scripts/build.mjs` 生成 `code.js`（不要手改 `code.js`）。 |
| `ui/` | 面板源码。`node scripts/build-ui.mjs` 生成 `ui.html`。 |
| `tests/` | `node --test` |
| [`DESIGN.md`](DESIGN.md) | 面板设计系统与 token |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | 模块划分与接口 |
| [`docs/PRODUCT-QA-PLAN.md`](docs/PRODUCT-QA-PLAN.md) | 产品意图、用户故事与验收清单 |
| `docs/ADR-*`、`docs/SPEC-*` | 各版本的设计决策与规格 |

## 可选：用 Hammerspoon 加快捷键

Figma 插件无法注册全局快捷键，所以仓库附带两个可选的 [Hammerspoon](https://www.hammerspoon.org/) 脚本（仅 macOS）。

| 按键 | 作用 |
|---|---|
| ⌥ ` | 开关 Auto-connect |
| ← → ↑ ↓ | 设置选中连线的起点边 |
| Shift + ← → ↑ ↓ | 设置终点边 |
| 按住 ⌥ 点击图层 | 把连线终点移到该图层 |

只有在 Freeflow 打开且选中了连线时，方向键才会被接管；其他时候照常使用。

**安装**

1. 安装 Hammerspoon，并在 **系统设置 → 隐私与安全性 → 辅助功能** 中允许它。
2. 把 `hammerspoon/freeflow-toggle.lua` 和 `hammerspoon/freeflow-arrows.lua` 复制到 `~/.hammerspoon/`。
3. 在 `~/.hammerspoon/init.lua` 中加入下面两行，再从 Hammerspoon 菜单栏图标选择 **Reload Config**：

   ```lua
   require("freeflow-toggle")
   require("freeflow-arrows")
   ```

方向键通过本机 `localhost:8765` 与面板通信，外部设备无法访问。
