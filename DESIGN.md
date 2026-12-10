# FreeConnect UI3 Design System (`DESIGN.md`)

> 本文件是 FreeConnect（Freeflow Fork）插件设置面板的视觉与组件契约。所有精确 token 数值的**唯一权威来源**为 [ui/tokens.csv](./ui/tokens.csv)，构建脚本会自动将其编译为 CSS Custom Properties 注入面板；前端组件禁止散落硬编码色值、字号或间距。

---

## 1. 设计意图（Design Intent）

- **用户场景**：设计师在 Figma 画布上绘制交互流程图（User Flow）时常驻悬浮在画布一侧的工具属性面板。
- **视觉基调**：**原生融合、安静克制、信息骨架清晰**——视觉语言严格对齐 Figma UI3 右侧属性检查器（Inspector），让插件看起来像 Figma 原生面板的一部分，而非外挂第三方卡片。
- **核心纠偏原则（对比 v2 现状）**：
  1. **用字重与对比度建骨架，不用边框堆层级**：区块标题采用 `11px SemiBold` 纯白（对齐 Figma `Position` / `Layout` / `Appearance`），输入框与按钮默认无描边、仅靠 `#383838` 浅浮层表面色区分，Hover/Focus 才显现描边。
  2. **每个控件组都有清晰归属与状态反馈**：所有属性行均配明确语义标签（消灭裸排线型按钮）；Preset 明确区分「已命中（蓝框 + 浅蓝底）」与「自定义偏离（无命中）」。
  3. **奥卡姆剃刀的上下文交互**：顶栏用单一 Toggle Switch 表达插件启停；`Link to…` 仅在选中单个图层时于状态栏浮现，给不习惯快捷键的设计师一个点按入口，平时隐身。

---

## 2. Design Tokens（语义映射）

> 数值权威来源：[ui/tokens.csv](./ui/tokens.csv)（支持 Figma `themeColors: true` 自动映射明暗主题，以下列出暗色基准值）。

### 2.1 色彩角色（Color）

| 角色 | Token 名称 | 暗色基准值 / Figma 变量 | 用途 |
| --- | --- | --- | --- |
| 面板底面 | `--fc-bg-panel` | `#2c2c2c` / `--figma-color-bg` | 面板根背景，与 Figma UI3 Inspector 完全一致 |
| 控件表面 | `--fc-bg-control` | `#383838` / `--figma-color-bg-secondary` | 输入框、下拉框、分段轨道、Preset 默认底（默认无描边） |
| 控件悬停 | `--fc-bg-control-hover` | `#444444` / `--figma-color-bg-hover` | 按钮、图标、Preset 悬停反馈 |
| 分段激活滑块 | `--fc-bg-control-active` | `#2c2c2c` / `--figma-color-bg` | 分段控件内部选中项背景（配微阴影） |
| 品牌主色 | `--fc-bg-brand` | `#0d99ff` / `--figma-color-bg-brand` | Toggle Switch 开启态、`Link to…` 等待态、焦点高亮 |
| 品牌浅底 | `--fc-bg-brand-subtle` | `rgba(13,153,255,0.16)` / `--figma-color-bg-selected` | 当前命中 Preset 的高亮底色 |
| 主文字 | `--fc-text-primary` | `#ffffff` / `--figma-color-text` | 区块标题、输入数值、选中态文字 |
| 次文字 | `--fc-text-secondary` | `rgba(255,255,255,0.7)` / `--figma-color-text-secondary` | 字段标签、未选中图标、状态提示 |
| 弱文字 | `--fc-text-tertiary` | `rgba(255,255,255,0.45)` / `--figma-color-text-tertiary` | 输入框内前缀图标/字母、占位符、禁用态 |
| 区块分割线 | `--fc-border-divider` | `rgba(255,255,255,0.08)` / `--figma-color-border` | 区块之间的 1px 极淡分隔线 |
| 悬停描边 | `--fc-border-control` | `rgba(255,255,255,0.16)` / `--figma-color-border-strong` | 控件 hover 时显现的 1px 细边 |
| 焦点/选中描边 | `--fc-border-focus` | `#0d99ff` / `--figma-color-border-selected` | 输入框 focus 环与当前激活 Preset 描边 |

### 2.2 字体层级（Typography）

| 角色 | Token 组合 | 精确规格 | 用途 |
| --- | --- | --- | --- |
| 区块标题 | `--fc-font-size-section` + `--fc-font-weight-section` | `11px / 16px` · `600 SemiBold` · `--fc-text-primary` | `Presets`、`Line`、`Endpoints`、`Appearance`、`Label` |
| 字段标签 | `--fc-font-size-label` + `--fc-font-weight-label` | `11px / 16px` · `400 Regular` · `--fc-text-secondary` | `Path`、`Style`、`Start cap`、`End cap`、`Color`、`Stroke`、`Radius` |
| 控件数值 | `--fc-font-size-value` + `--fc-font-weight-value` | `11px / 16px` · `500 Medium` · `--fc-text-primary` | 输入框值、下拉选项、Preset 名称、方向值 |
| 状态提示 | `--fc-font-size-hint` | `11px / 16px` · `400 Regular` · `--fc-text-secondary` | 顶部上下文状态条与辅助提示 |

### 2.3 几何、间距与动效（Layout & Motion）

- **面板宽度**：`288px`（`--fc-panel-w`），区块内边距 `12px 16px`（`--fc-space-section-y` / `--fc-space-section-x`），左右 `16px` 与 Figma 插件窗口标题栏严丝合缝对齐。
- **紧凑控件高度**：统一 `24px`（`--fc-ctrl-h`），圆角 `5px`（`--fc-radius-control`）；分段内部滑块圆角 `3.5px`（`--fc-radius-thumb`）。
- **间距节奏**：行距 `10px`（`--fc-space-row-gap`）、列距 `8px`（`--fc-space-col-gap`）、标签到控件 `5px`（`--fc-space-label-gap`）。
- **动效**：统一 `120ms cubic-bezier(0.2, 0, 0, 1)`（`--fc-motion-fast`），仅用于背景色、描边、开关滑块位移，克制无弹跳。

---

## 3. 代表性组件规范（Components）

1. **`ToggleSwitch`（`Auto-connect` 总开关）**
   - 轨道 `28 × 16px`（圆角 `999px`），圆钮 `12 × 12px` 纯白配 `--fc-shadow-thumb`。
   - 关闭态：轨道 `--fc-bg-control`；开启态：轨道 `--fc-bg-brand`（Figma 原生蓝），右侧配 `11px Medium` 标签 `Auto-connect`。
2. **`ContextStatusBar`（上下文状态栏 + 动态 `Link to…`）**
   - 单行轻量提示条，紧贴顶栏下方：
     - 未选中：`Shift-click two layers to connect`
     - **选中单个图层**（画板或画板内元素，自动连线开关均可）：左侧 `From "图层名"`，右侧紧凑按钮 `Link to…`（点击后整条转为品牌蓝等待态：`Click any target…` + `Cancel`）
     - 选中多个对象：`Shift-click next from "图层名"`
     - 自动连线关闭且未选中：`Auto-connect paused`
     - 选中已有连线：`Editing 1 connector`（或多选计数）
3. **`PresetChip`（语义预设胶囊）**
   - 默认态：无描边、`--fc-bg-control` 底色、`24px` 高、内置真实颜色与虚实线预览条 + 名称。
   - **当前命中态（`.is-active`）**：`--fc-bg-brand-subtle` 浅蓝底 + `1px solid --fc-border-focus` 蓝框 + 纯白 `500 Medium` 文字，一眼识别当前所选 Preset；当用户手动改动任一核心样式偏离所有 Preset 时，自动取消高亮并在标题右侧显示弱提示 `Custom`。
4. **`SegmentedControl`（分段选择器）**
   - 轨道 `--fc-bg-control`、无描边、`24px` 高、`padding: 2px`；激活项 `--fc-bg-control-active` + `--fc-shadow-thumb`；必须归属在有明确字段标签（`Path` / `Style` / `Position`）的 `FieldGroup` 内，不再裸排。
5. **`ScrubInput` / `ColorField` / `SelectField`（Figma 风格属性框）**
   - 统一 `24px` 高、`--fc-bg-control` 无描边底色、左置 `12px` 灰色前缀图标（`Stroke` / `Radius` / 色块），Hover 显 `--fc-border-control`，Focus 显 `--fc-border-focus`。

---

## 4. 画布注释规范（Canvas Annotations：Label / Condition / Branch）

画布上的三类连线注释统一收口到 **4px 网格 + 中性炭黑底色（`#1F2124`）+ 5 套语义主色**（彻底消除旧版的 `#ED9E00` / `#EB2F45` 杂色与冷蓝灰 `#1D2529` 偏色）：

| 元素 | 字号 / 行高 / 字重 | 尺寸与间距 | 色彩与描边 | 阴影 |
| :--- | :--- | :--- | :--- | :--- |
| **Label（行内标签）** | `12px / 16px` · `Inter Semi Bold (600)` | `padding: 4px 10px`，单行高 `24px`，`radius: 12px`，`maxW: 64–200px` 随缝隙自适应折行 | 填充 `mix(tone, #1F2124, 0.62)`，`1px` `tone` 描边，纯白文字 | 无 |
| **Condition（IF 判断卡）** | 正文 `13px / 19px` · `Inter Medium (500)`（`white 92%`）<br>`IF` 徽标 `10px / 14px` · `Inter Semi Bold (600)`（`+6%` 字距） | **严格同心圆 + 平滑曲率（iOS Squircle `cornerSmoothing: 0.6`）**：外圆角 **`16px`** = 内圆角 **`6px`** + 四周等距 **`padding: 10px`**；`itemSpacing: 8px`；自适应宽 **`120–210px`**（短文案不空洞，长文案自动折行）；`IF` 徽标高 `20px`（`padding: 0 7px`） | 卡片底 **`#26272B`** + `1px white 8%` 内描边；`IF` 徽标去双层描边，用 **`tone 15%` 清透底 + 提亮语义色字** | `y: 6, blur: 20, black 32%` |
| **Branch（菱形分叉）** | 关联卡片同 Condition | 菱形 **`24 × 24px`**，`cornerRadius: 2`，`2px` 描边；卡片距菱形 `10px` | 继承原连线语义色，菱形底 `#1F2124` + `2px tone` 描边 | 卡片同 Condition |
| **Callout Leader（游离牵引线）** | 无文字 | `Condition` 卡距 `d.mid` **`> 36px`**、`Branch` 卡距菱形外顶点 **`> 48px`** 时自动生长，拉回阈值内自动消失（避免短距小尾巴压线）；`Label` 仍贴线不生牵引线 | **`1.25px` 同色 `65%` 透明柔和弧线（`[3, 3]` 细虚线 Cubic Bezier）** + 锚点端实心微圆点（`CIRCLE_FILLED`） | 无 |

---

## 5. 来源与验证状态

- **视觉基准**：用户提供的 Figma Desktop UI3 Inspector 实机并排截图（`2026-12-09`）。
- **主题兼容**：所有色彩 token 均以 Figma 插件主题变量（`--figma-color-*`）为第一来源、暗色精确 HEX 为 fallback，天然兼容 Figma Dark / Light 双主题。
