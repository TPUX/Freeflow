# ADR: FreeConnect Settings Panel UI v3 架构与交互决策

- **日期**：2026-12-09
- **状态**：Accepted（已由用户确认）
- **关联文档**：[SPEC-freeconnect-ui-v3.md](./SPEC-freeconnect-ui-v3.md) · [DESIGN.md](../DESIGN.md) · [ui/tokens.csv](../ui/tokens.csv)

---

## ADR-06：建立 `tokens.csv` + `DESIGN.md` 单一事实源，视觉严格对齐 Figma UI3 Inspector

- **背景**：v2 面板虽已接入 `--figma-color-*`，但字重、区块标题层级、控件高度（`26px` vs UI3 `24px`）和过重描边导致与右侧 Figma 原生 Inspector 格格不入，且所有数值散落硬编码在 `ui.html`。
- **决定**：
  1. 以 [ui/tokens.csv](../ui/tokens.csv) 作为唯一权威 Token 表，由构建脚本自动编译生成 CSS Variables，[DESIGN.md](../DESIGN.md) 负责语义与组件规范。
  2. 区块标题统一为 `11px SemiBold` 纯白，控件默认采用 `#383838` 无描边表面（hover/focus 才显描边），高度统一为 `24px`。
- **后果**：后续调色或适配主题只需改 `tokens.csv` 一处；视觉与 Figma 原生 Inspector 浑然一体。

---

## ADR-07：用 `Auto-connect` Toggle Switch 替代 `Shift | Pause` 分段控件

- **背景**：`Shift` 和 `Pause` 并非两个平行的工作模式，而是“是否启用自动连线监听”的二元开关；用分段控件增加了理解成本。
- **决定**：顶栏主控改为标准 Toggle Switch + 文案 `Auto-connect`，开启态为 Figma 品牌蓝，关闭态置灰并在下方状态栏提示 `Auto-connect paused`。
- **后果**：零学习成本，一眼看清插件当前是否处于工作状态。

---

## ADR-08：将 `Pick target` 收敛为「选中嵌套图层时动态浮现的上下文动作 `Link to…`」

- **背景**：Figma 原生 `Shift + Click` 不支持跨父容器多选（选中画板内部按钮后再 `Shift + Click` 外部画板会被 Figma 吞掉）。`Pick target` 就是为此存在的跨层级连线补救手段，但常驻顶栏会让普通“画板 → 画板”用户困惑它是什么。
- **决定**：遵循奥卡姆剃刀原则，移除顶栏常驻的 `Pick target` 按钮；仅当后端检测到用户当前选中了**画板内部嵌套图层**（且未在编辑已有连线）时，在状态栏动态浮现 `Nested layer · [Link to…]`，点击进入蓝色等待态 `Click any target… [Cancel]`。
- **后果**：日常 80% 场景顶栏极度清爽，真正遇到跨层级连线阻碍时又恰好在手边提供清晰引导与一键触发。

---

## ADR-09：明确 Preset 激活态与 `Line` 区块标签

- **背景**：v2 的线型分段（路径/虚实）无任何标签，Preset 列表也无选中指示。
- **决定**：
  1. 设立 `Line` 区块，内部明确标注 `Path` 与 `Style` 字段标签，并收拢 `Color` / `Stroke` / `Radius` 同属该区块。
  2. 每次样式更新时通过纯函数 `matchActivePreset()` 实时比对当前样式与所有 Preset：命中则显示蓝框浅蓝底高亮，偏离所有 Preset 时取消高亮并显示 `Custom`。

---

## ADR-10：采用零依赖模块化前端 + 构建拼装单文件 `ui.html`

- **背景**：Figma 插件要求最终通过 `__html__` 加载单个 `ui.html`；v2 将 843 行代码手写在一个文件里，缺乏组件化边界。
- **决定**：采用与后端 `src/ -> code.js` 对称的零依赖工程结构：`ui/tokens.csv` + `ui/styles/*.css` + `ui/components/*.js` + `ui/app.js` → `scripts/build-ui.mjs` 拼装输出 `ui.html`，并为纯状态机函数补充 `node --test` 单元测试。
- **后果**：零 `node_modules` 膨胀、毫秒级构建、插件打开即显，同时拥有清晰的组件化维护边界。
