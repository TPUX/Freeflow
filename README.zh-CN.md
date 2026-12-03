# Freeflow

[English](README.md) · **简体中文**

免费的 Autoflow 风格 Figma 流程连线插件，支持标签（Chip）、菱形判断节点，并能自动绕开画框排布连线。

选中一个对象，按住 Shift 点击下一个，Freeflow 就会在两者之间画出箭头。连线数量不限，不需要账号，也不需要联网。连线、标签和菱形判断节点都是普通的 Figma 图层：关闭插件后仍可编辑；只要 Freeflow 开着，它们就会跟随所连接的对象移动。

样式与 Tapo Design Toolkit 的流程标注保持一致：橙色流转线、IF 标签，以及判断卡片（Decision Card · 判断卡片）。

> 插件界面为英文，下文中的按钮和菜单名称保留英文原文，方便对照。

---

## 目录

- [安装](#安装)
- [绘制连线](#绘制连线)
- [连线样式](#连线样式)
- [标签](#标签)
- [菱形判断节点](#菱形判断节点)
- [面板与菜单命令](#面板与菜单命令)
- [用 Hammerspoon 键盘控制](#用-hammerspoon-键盘控制)
- [连线如何排布](#连线如何排布)
- [用脚本调用 Freeflow（API 模式）](#用脚本调用-freeflowapi-模式)
- [流程图规范](#流程图规范)
- [常见问题](#常见问题)
- [文件说明](#文件说明)

---

## 安装

需要 Figma 桌面版，只需安装一次。

1. 将本仓库克隆或下载到一个固定位置，例如 `~/Figma Plugins/freeflow`。
2. 在 Figma 桌面版中打开任意设计文件。
3. 打开主菜单，选择 **Plugins → Development → Import plugin from manifest…**
4. 选择本文件夹中的 `manifest.json`。
5. 通过 **Plugins → Development → Freeflow** 运行，或在快捷操作（⌘/Ctrl + /）中搜索 "Freeflow"。

插件设置会在每次使用之间自动保存。

---

## 绘制连线

| 想要 | 操作 |
|---|---|
| 连接两个对象 | 点击一个对象，再 **按住 Shift 点击** 下一个，箭头立即生成。继续按住 Shift 点击即可接着往下连。 |
| 从画面内部的元素连线 | 选中按钮或列表行（⌘ + 点击可选到内部元素），点击面板顶部的 **Link**（或运行 **Plugins → Freeflow → Link from selection**），再点击目标。这一步不需要按 Shift，因此不会被 Figma 的选择层级规则"吞掉"点击。 |
| 一次连接多个对象 | 按顺序选中它们，点击 **Connect selected**。可选择链式（`A → B → C`，按点击顺序）或扇形（`A → B, A → C`，从第一个对象发散）。 |
| 关闭 Shift 点击连线 | 使用面板顶部的 **On/Off** 开关。关闭后 Shift 点击恢复为普通多选，已有连线仍会跟随对象移动。 |

- 连线默认从第一个对象的 **右侧** 出发，连到第二个对象的 **左侧**。可用 **Start / End** 选择器修改连接边，或选 **A**（自动）。
- 刚画完一条线时，只要两个对象仍处于选中状态，这条线就可以继续编辑：修改 Start / End 或任何样式，它都会立即重绘。
- 如果两个对象位于同一个 Section 或普通（非自动布局）Frame 中，连线会放进其中，随整组一起移动；否则放在页面上。
- 删除对象时，与它相连的连线也会一并删除。

---

## 连线样式

选中一条或多条连线（或它们的标签），在面板中做的任何修改都会立即生效。

| 选项 | 可选值 | 默认 |
|---|---|---|
| 路径 Path | 折线（带圆角）Elbow · 曲线 Curved · 直线 Straight | 折线 |
| 颜色 Color | 见下表 | 橙色 |
| 线型 Line | 实线 Solid · 虚线 Dotted（Toolkit 4/4 虚线） | 虚线 |
| 粗细 Width | px | `2` |
| 端点 End caps | 无 None · 箭头 Arrow · 三角 Triangle · 圆 Circle · 菱形 Diamond · 圆头 Round | 无 → 箭头 |
| 起止边 Start / End side | 自动 Auto · 上 Top · 右 Right · 下 Bottom · 左 Left | 右 → 左 |

**颜色**（来自 Toolkit 流程标注）：

| 名称 | 色值 | 常见用途 |
|---|---|---|
| 橙色 Orange | `#FF9500` | 流转（默认） |
| 绿色 Green | `#34C759` | 是 / Yes |
| 红色 Red | `#FF3B30` | 否 / No |
| 蓝色 Blue | `#4657A4` | IF 标签颜色 |
| 灰色 Grey | `#9EA3AB` | 次要路径 |

选中连线时，画布上标签选项下方还会出现一条工具栏，包含颜色色块和 **Dotted**（虚线）开关。点击色块会给整个元素换色：连线本身、它的 Chip 或卡片标签，以及它连入的菱形节点。

---

## 标签

点击一条连线，线上会出现三个选项：

- **Chip：** 线上的小标签，例如 `Yes`、`Tap Save` 或 `Auto`。
- **Block statement：** 深色 IF 判断卡片，带 `IF` 标签，标签文字作为问题。
- **Diamond statement：** 在连线上插入菱形判断节点，详见[菱形判断节点](#菱形判断节点)。

点击某个选项即可添加该样式的标签。文字会被自动选中，按 **Enter** 后直接输入。对已有标签的连线，点击这些选项可以切换样式。也可以在面板的 **Label** 输入框中输入，或直接在画布上编辑文字，修改会被保留。

- **位置：** Chip 默认居中于连线。可用位置控件左右移动，或直接拖动，Freeflow 会记住你把它放在连线的哪一侧。
- **判断卡片不会乱跑：** Block statement 只在创建或切换为 Block 时居中于连线。之后无论移动卡片还是移动相连的对象，它都不会被拉回原位。若想重新居中，切换为 Chip 再切回 Block 即可。
- 文字换行时标签向上增高，不会遮住下方的连线。
- 标签和画布上的选项都是包裹自动布局 Frame 的 Group，因此上方不会显示 Frame 名称。

---

## 菱形判断节点

**Diamond statement** 会在点击位置把连线分开：线上插入一个小菱形判断节点（A → ◆ → B），节点上方放一张 Block statement 作为问题。文字会被自动选中，按 **Enter** 后直接输入。

**菱形节点的连接点：**

| 连接点 | 用途 |
|---|---|
| 左 | 入口 |
| 右 | 主出口 |
| 下 | 分支 |
| 上 | 问题卡片，或第三个出口 |

- **添加分支：** 选中 ◆，再 **按住 Shift 点击** 另一条连线，这条线就改为从菱形节点出发。也可以选中 ◆ 后按住 Shift 点击一个对象，画出新的分支。直接点击连线只会选中它。
- **自动并入：** 从同一起点出发、或经过该位置的其他连线，会被改为从菱形节点的下方连接点分出。
- **最优路径：** 菱形节点会尝试出线的所有连接点组合，优先选择没有交叉或重叠的方案，其次选择总长度最短的。一到两条出线时使用右、下；三条时使用上、右、下。有连线占用上方连接点时，问题卡片会移到菱形节点左侧。连接新线或移动对象时会重新计算。
- **容量：** 一个菱形节点最多三个出口。三个都被占用时，Freeflow 不会再画新线，并提示 **"All connections full"**。
- **每条线都是独立的连线。** 点击菱形节点的任意进出连线，都可以给它加 Chip，例如 Yes / No。
- **移动与删除：** 卡片跟随菱形节点移动。删除菱形节点会同时删除它的卡片和所有相连的连线（包括 Chip）。
- **不小心删掉了卡片？** 点击它的菱形节点，卡片会以最后一次的问题文字和节点颜色重新出现在上方。

---

## 面板与菜单命令

**面板**

| 控件 | 作用 |
|---|---|
| **On/Off** | 开启或关闭 Shift 点击连线 |
| **Link** | 把选中的内部元素连到你接下来点击的对象 |
| **Connect selected** | 将选中的对象按链式或扇形连起来 |
| **Reverse** | 反转选中连线的方向 |
| **Delete** | 删除选中的连线，以及与选中对象相连的所有连线 |
| **Select all** | 选中所有连线 |
| **Refresh** | 重绘所有连线 |
| 折叠箭头 | 把面板收起为一条小栏，保留快捷的 Connect 按钮。鼠标悬停可查看状态。 |

**Plugins → Freeflow 菜单**

| 命令 | 作用 |
|---|---|
| Open Freeflow | 打开面板 |
| Link from selection | 等同于 **Link** 按钮 |
| Toggle Shift-click connect | 等同于 **On/Off** 开关 |
| Refresh all connectors | 重绘当前页面的所有连线 |

选中连线时，Figma 右侧边栏会出现 **Edit with Freeflow** 按钮。

---

## 用 Hammerspoon 键盘控制

Figma 插件无法注册全局快捷键，因此本仓库附带两个可选的 [Hammerspoon](https://www.hammerspoon.org/) 脚本（仅限 macOS）来补上这些快捷键。

| 按键 | 作用 | 脚本 |
|---|---|---|
| ⌥` | Figma 在前台时，开启或关闭 Shift 点击连线 | `freeflow-toggle.lua` |
| ← → ↑ ↓ | 设置选中连线的起点连接边 | `freeflow-arrows.lua` |
| Shift + ← → ↑ ↓ | 设置选中连线的终点连接边 | `freeflow-arrows.lua` |
| 按住 ⌥ 点击另一个图层 | 把连线终点移到该图层。持续按住可以继续尝试其他图层。 | `freeflow-arrows.lua` |

只有在 Freeflow 打开且选中了一条连线（或刚画完一条线）时，方向键才会被接管。没有选中连线、Freeflow 已关闭，或正在输入框中打字时，方向键照常用于微调位置和输入。

### 设置步骤

1. 安装 [Hammerspoon](https://www.hammerspoon.org/)，并授予 **辅助功能** 权限（系统设置 → 隐私与安全性 → 辅助功能）。
2. 将本仓库 `hammerspoon/` 文件夹中的 `freeflow-toggle.lua` 和 `freeflow-arrows.lua` 复制到 `~/.hammerspoon/`。
3. 在 `~/.hammerspoon/init.lua` 中加入以下两行：

   ```lua
   require("freeflow-toggle")
   require("freeflow-arrows")
   ```

4. 重新载入 Hammerspoon 配置（菜单栏图标 → **Reload Config**）。
5. 如果之前在 系统设置 → 键盘 → 键盘快捷键 → App 快捷键 中添加过 ⌥` 快捷键，请将其删除，避免两者同时触发。

两个脚本可以单独安装，只需去掉另一个 `require` 行。

### 工作原理

- **⌥`** 会从 Figma 菜单栏运行 Freeflow 的 **Toggle Shift-click connect** 命令；如果菜单项无法访问，则改用快捷操作（⌘/）。
- **方向键：** Freeflow 面板会连接 Hammerspoon 在 `localhost:8765` 上运行的一个小型 websocket，并告知当前是否选中了连线。只有选中连线时，方向键才会被拦截并发送给 Freeflow。该服务只监听本机回环地址，Mac 以外的设备都无法访问。面板关闭后心跳停止，几秒内方向键即恢复正常。

---

## 连线如何排布

- 连线连接在对象某一边的 **中点**：上、右、下或左。
- 折线会 **以最短路径离开起点所在的画框**，所以手机画面里的按钮会先拉出画面再转弯；进入终点所在画框时同理。
- 连线会 **避开其他画框**，从间隙中间绕行（与画框边缘保持 24px）。只有当画框内包含连接目标时，才会进入该画框。
- 连线 **不会互相重叠。** 两条线要共用一段时，新画的那条会在旁边平行走线，间隔 8px（第三条间隔 16px，依此类推）。直角交叉是允许的。
- **IF 卡片和菱形节点** 与画面一样被视为障碍物。其他连线的标签是"软"障碍物，连线会绕开它们，而不是压在上面或从后面穿过。
- **同一侧的多条连线** 各自拥有独立的连接点，以该边中点为中心、间隔 8px 排开，并按去向排序，确保出线时互不交叉。只有一条线时保持在正中；菱形节点的连接点不会被分散。
- 曲线和直线不会自动重新排布。
- 插件开着时，连线会跟随对象移动。如果在插件关闭时移动了对象，重新打开插件（启动时会自动补齐）或运行 **Refresh all connectors** 即可。

---

## 用脚本调用 Freeflow（API 模式）

脚本可以通过 Figma Plugin API 画出同样的连线，例如 AI Agent（如 Claude 通过 Figma 的 `use_figma`）或任何插件代码。

Freeflow 把所有数据存在 `freeflow` 命名空间下的 **共享插件数据（shared plugin data）** 中，整个插件就是一个函数 `freeflowEngine(FREEFLOW_API)`。每次在某个文件中打开 Freeflow，它都会把自身源码保存进该文件（`figma.root` 共享数据 `engine.0 … engine.{n-1}`、`engine.n`、`engine.sig`）。脚本加载这个引擎后即可在无界面模式下运行。脚本画出的就是真正的 Freeflow 连线，颜色、Chip、卡片、菱形节点和排布方式完全一致；之后打开 Freeflow，它们也能像其他连线一样移动和修改样式。

**前提：** 先在该文件中（任意页面）打开一次 Freeflow，把引擎保存进去。

```js
await figma.setCurrentPageAsync(page);   // API 作用于当前页面

const n = +figma.root.getSharedPluginData('freeflow', 'engine.n');
if (!n) throw new Error('Open Freeflow once in this file first');
let src = '';
for (let i = 0; i < n; i++) src += figma.root.getSharedPluginData('freeflow', 'engine.' + i);
const FF = eval(src)(true);              // true = API 模式：无界面、无监听

await FF.connect(a, b, { color: 'orange', label: 'Tap Set up' });                          // Chip 标签
await FF.connect(b, c, { color: 'green', dashed: true, labelStyle: 'block', label: 'If storage is on' });
await FF.flow([s1, s2, s3, s4], { color: 'orange' });                                      // 链式连接

const line = await FF.connect(s2, s5);
const { dia } = await FF.diamond(line, 'Has a subscription?', { color: 'blue' });
await FF.branch(dia, await FF.connect(dia, s6, { color: 'green', label: 'Yes' }));

await FF.style(line, { labelPos: 'right' });
await FF.refresh();
```

参数可以传节点对象，也可以传节点 ID 字符串。

| 方法 | 返回 |
|---|---|
| `connect(from, to, opts)` | 连线；如果 `from` 是连接点已用满的菱形节点，则返回 `null` |
| `flow(nodes, opts)` | 连线数组 |
| `diamond(line, question, opts)` | `{ dia, blk, text }` |
| `branch(dia, line)` | 让一条已有连线改为从菱形节点出发 |
| `style(line, opts)` | 重绘后的连线 |
| `refresh()` | 重绘当前页面的所有连线 |

**选项：** `color`（orange · green · red · blue · grey，或 #色值）、`dashed`、`path`（elbow · curved · straight）、`startSide` / `endSide`（auto · top · right · bottom · left）、`label`、`labelStyle`（chip · block）、`labelPos`（left · center · right · top · bottom）、`startCap` / `endCap`、`width`、`radius`。

**脚本注意事项：**

- 通过 API 画出的连线默认是橙色连线配橙色 Chip，与面板默认一致。
- 在部分脚本运行环境中调用 `figma.notify` 会报错。Freeflow 的提示信息经过一层封装，会忽略这个错误。
- 旧版的私有插件数据会在 Freeflow 首次读取时迁移到共享数据。
- `refresh()` 和 `branch()` 会自动重新分配菱形节点的连接点。如果你手动指定了某条分支的起点边（例如 `top`），请不要调用 `refresh()`，改用 `style()` 单独重绘这条线。

---

## 流程图规范

我们在 Tapo 流程图中使用的规则：

- **默认使用橙色虚线。** 只有在图表需要时才换其他颜色。
- **Chip 就是标签。** 写成简短的动作或结果（`Tap Save`、`Yes`、`Upload fails`）。无需点击就会发生的步骤用 `Auto`。
- **从点击目标出发。** 直接从按钮、列表行或开关连线，而不是在线上写"点击 X"。
- **从左往右读。** 按流程顺序把画面排成一行（分支画面也一样），不要堆在它分出的画面下方。
- **虚线表示可选路径**、替代路径和边界情况。
- **判断用菱形节点。** 问题写成简短的是 / 否问句，例如 `Region restricted?` 或 `Success?`。
- **保持 402px 栅格。** 画面、卡片和标注都是 402 宽，留足间距给标签。

---

## 常见问题

| 问题 | 解决方法 |
|---|---|
| 提示 "All connections full" | 一个菱形节点最多三个出口。可以在某条分支上再加一个菱形节点，或改为从画面出发连线。 |
| Shift 点击变成了多选，没有画线 | Shift 点击连线已关闭。用 **On/Off** 开关打开，或用 Hammerspoon 脚本按 ⌥`。 |
| ⌥` 或方向键没有反应 | 检查 Hammerspoon 是否有辅助功能权限、`init.lua` 中是否有 `require` 行、是否已重新载入配置。方向键还需要 Freeflow 处于打开状态并选中了一条连线。 |
| 按住 Shift 点击画面里的按钮，却选中了整个画面 | 使用 **Link**：选中按钮（⌘ + 点击），点击 **Link**，再点击目标。 |
| 移动对象后连线位置不对 | 重新打开 Freeflow，或运行 **Refresh all connectors**。 |
| 手动调整过的分支跑到了其他连接点 | 连接新线或刷新后，菱形节点重新分配了连接点。重新设置一下连接边即可。 |
| 连线穿过了画面 | 手动设置 **Start** 和 **End** 连接边，或把画面之间的间距留大一些。 |
| 菱形节点的问题卡片不见了 | 点击菱形节点即可恢复。 |
| 脚本报错 "Open Freeflow once in this file first" | 该文件中还没有保存引擎。先在该文件中打开一次 Freeflow，再重新运行脚本。 |

---

## 文件说明

| 文件 | 说明 |
|---|---|
| `manifest.json` | 插件定义 |
| `code.js` | 插件逻辑（纯 JS，无需构建） |
| `ui.html` | 面板界面 |
| `hammerspoon/freeflow-toggle.lua` | 可选：⌥` 开关 Shift 点击连线 |
| `hammerspoon/freeflow-arrows.lua` | 可选：方向键控制连接边 |
