# ADR: FreeConnect (Freeflow Fork) UX 重构决策记录

- **日期**：2026-12-09
- **状态**：Accepted（已确认实施）

## 已拍板确认项

1. **默认走线与层级**：`Direct`（不绕障）+ `Behind`（连线置底、标签置顶）。
2. **预设字段范围**：预设不包含 `Start / End` 方向；起止边默认设为 `Auto`（自动计算最短路径）。
3. **面板语言与视觉**：全英文，按 Figma UI3 原生 Inspector 规范重构并做 `/impeccable` 细节打磨。
4. **模式心智说明**：Figma 原生 `Shift + Click` 仅支持同层级多选，跨层级选中画板内部触点后再 `Shift + Click` 外部画板会被 Figma 吞掉；因此保留 `Shift` 自动连线 + 针对嵌套元素的 `Pick target` 快捷触发（选中内部元素时自动高亮引导）。
- **关联文档**：[SPEC-freeconnect-ux-v2.md](./SPEC-freeconnect-ux-v2.md)

---

## ADR-01：将 `Link` + `On` 合并为显式三态操作模式

- **背景**：原界面顶栏并排放置 `Link` 和 `On` 两个小按钮，用户难以理解两者的关系（一个是单次跨层级连线，一个是持续 Shift 连线开关）。
- **决定**：改为单行三态分段控件（`Shift 连线` / `触点直连` / `暂停`），并在下方配固定状态提示条说明当前一步怎么操作。
- **影响**：降低学习成本；保留现有 `plugins menu` 的 `link` / `toggle` 命令与 Hammerspoon 桥接兼容。

## ADR-02：采用“地铁隧道”式分层渲染（Direct + 内段置顶 / 中段置底），并对面板隐藏底层开关

- **背景**：上游默认绕障像电路图；单纯将整根连线置底（`Behind`）又会把连接画板内部子元素（矩形/按钮/圆形）的起止段和箭头盖死；而把 `Direct/Avoid`、`Behind/Front` 暴露在面板上会增加前端认知负担。
- **决定**：
  1. 后端默认 `direct` + **分层渲染（`splitTunnelSegments`）**：两端位于画板内部的引出/接入短段（含起止端头与箭头）渲染在顶层（`Front`），跨画板中段主线渲染在底层（`Behind`），外框连外框时零拆分仅 1 根线。
  2. 前端面板完全移除 `Direct | Avoid` 与 `Behind | Front` 技术开关，把复杂性封装在后端（API 模式仍保留参数透传）。

## ADR-03：修复样式记忆并引入场景语义预设（Presets）

- **背景**：上游 `code.js` 在 `init()` 中强制重置颜色/虚实/起止边，导致设计师调好的样式下次打开全部丢失；同时交互稿中不同连线样式（颜色、虚实、端头）承载明确语义（主流程、条件分支、正向/异常、辅助线）。
- **决定**：
  1. 移除启动重置，真正持久化上次使用的样式。
  2. 基于 `figma.clientStorage` 实现本地预设管理（内置常用语义预设 + 支持保存/删除自定义预设）。
- **注意**：`clientStorage` 跟随当前 Figma 账号本机存储，不污染设计文件本身；API 模式仍保持完全兼容。

## ADR-04：面板扩宽至 `288px` 并重构热区与参数文案

- **背景**：`240px` 面板导致 `Start / End` 文字挤成 `Bottom End`、十字点仅 `10×10px` 极易误点、`W / R` 缩写缺乏可读性。
- **决定**：面板宽度提升到 `288px`；方向选择器热区扩大到 `16×16px` 并留足留白；`W` / `R` 替换为清晰的 `Stroke` / `Radius`（或中文标签 + 图标）。

## ADR-05：废除 `Label for next`，采用「连线中点原生 Placeholder Chip + 空值自动清理」（方案 B）

- **背景**：设计师在画布上 `Shift + Click` 连线时，视线聚焦在刚刚画好的连线上，不会去看侧边面板。同时 Figma 单插件仅允许一个 UI 窗口，移动主面板会造成视觉跳动。
- **决定**：
  1. 抽象 `InlineLabelSessionModule`（`src/06-label-session.js`），以 Adapter Seam 隔离编辑实现，默认装配 **`CanvasNativeTextAdapter`**。
  2. 连线完成瞬间，在连线中点直接生成一个带操作暗示的**虚线半透明 Placeholder Chip**（文案 `Press Enter to label…`）并选中其 `TextNode`：设计师按 `Enter` 即进入 Figma 原生编辑态输入真实标签；未输入或清空后点击别处时，自动删除临时 Chip，保证画布零残留。
  3. 工程形态拆分为 `src/01-config.js` ~ `src/07-controller.js` + `scripts/build.mjs`（零依赖拼装输出 `code.js`，保持 `ENGINE_VERSION = '3'` 与 Agent API 模式完全兼容）+ `tests/modules.test.mjs`（`node --test` 纯函数单测）。

---

## 待确认项（实施前拍板）

1. **默认走线与层级**：你的 Fork 默认值是否定为 `Direct（不绕障）+ Behind（连线置底、标签置顶）`？
2. **预设字段范围**：预设里是否包含 `Start / End` 方向（如固定 `右 → 左`），还是预设只管「颜色 + 虚实 + 路径 + 起止端头 + 绕障/层级」，方向保持独立调节？
3. **界面语言**：改造后的插件面板用**全英文**（与 Figma 界面统一）、**全中文**，还是**英文术语为主 + 中文引导**？
