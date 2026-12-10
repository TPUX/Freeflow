# SPEC: FreeConnect Settings Panel UI v3（Figma UI3 对齐与组件化重构）

| 字段 | 内容 |
| --- | --- |
| **文档状态** | Implemented |
| **关联设计系统** | [DESIGN.md](../DESIGN.md) · [ui/tokens.csv](../ui/tokens.csv) |
| **关联 ADR** | [ADR-freeconnect-ui-v3.md](./ADR-freeconnect-ui-v3.md) |
| **前置 Spec** | [SPEC-freeconnect-ux-v2.md](./SPEC-freeconnect-ux-v2.md) |

---

## 1. Problem

当前设置面板（`ui.html`）在功能打磨成熟后，暴露出 4 类前端体验与工程问题：
1. **视觉缺乏体系，偏离 Figma UI3 原生 Inspector**：区块标题字重与对比度弱于正文、控件表面过度堆砌描边、控件高度与间距未统一。
2. **属性标签与状态指示缺失**：线型（路径 + 虚实）无任何字段标签；Preset 缺少当前命中高亮，无法判断当前处于哪个 Preset 还是自定义态。
3. **顶栏心智错位与意符不明**：`Shift | Pause` 用分段控件表达开关；`Pick target` 常驻顶栏但缺乏场景语境，用户难以理解其为何存在。
4. **前端单文件耦合**：843 行 HTML/CSS/JS 全堆在 `ui.html`，无组件边界与 Token 源，难以持续维护。

---

## 2. Solution

以 **Figma UI3 Inspector** 为视觉基准，建立 `ui/tokens.csv` → `DESIGN.md` → 模块化前端组件 → 单文件构建输出 `ui.html` 的清晰流水线，并重塑面板信息架构与顶栏交互心智。

---

## 3. 面板信息架构（5 个标准 UI3 区块）

从上到下严格遵循 Figma UI3 的 `10px 12px` 分区与 `1px` 极淡分割线：

1. **Header Bar（顶栏 + 上下文状态栏）**
   - **主行**：`ToggleSwitch("Auto-connect")`（左） + 数量胶囊 `count`（弱显示，有连线时显示） + 折叠图标按钮（右）。
   - **上下文状态栏（单行动态提示）**：
     - 状态 A（`paused`）：`Auto-connect paused`
     - 状态 B（`armed`，等待跨层级点选目标）：品牌蓝条 `Click any target on canvas…` + `[Cancel]`
     - 状态 C（`editing`，已选中 1+ 条连线）：`Editing N connector(s)`
     - 状态 D（`nested`，选中画板内部嵌套图层且未处于 armed）：`Nested layer` + 右侧紧凑按钮 `[Link to…]`（**平时隐藏，仅嵌套选中时浮现**）
     - 状态 E（`ready`，默认开启）：`Shift-click another layer to connect`
2. **Section 1：`Presets`**
   - 区块头：`Presets`（`11px SemiBold` 纯白） + 右侧状态/动作（偏离预设时显示 `Custom` 弱标签 + `+ Save` 文字按钮）。
   - 内容：流式胶囊列表，**当前匹配样式的 Preset 显示 `.is-active`（浅蓝底 + 蓝框 + 纯白字）**；支持自定义预设悬停删除。
3. **Section 2：`Endpoints`（位于 `Line` 之上，符合先定端头与连接边的心智）**
   - 区块头：`Endpoints`（`11px SemiBold` 纯白）。
   - 行 1：`Start cap` / `End cap` 两列自定义下拉框（仿 Figma 原生 `Start point / End point`，含方向性 SVG 形状预览：`Start` 朝左、`End` 朝右，分组分割线与选中打勾）。
   - 行 2：`Start` / `End` 两列紧凑方向选择器（`Auto` / `Top` / `Right` / `Bottom` / `Left`）。
4. **Section 3：`Line`（补齐缺失的区块名与字段标签）**
   - 区块头：`Line`（`11px SemiBold` 纯白）。
   - 行 1（两列并排，各带明确字段标签）：
     - 左列 `Path`（3 格分段：Elbow / Curved / Straight）
     - 右列 `Style`（2 格分段：Solid / Dashed）
   - 行 2（三列属性框，Figma 原生无描边 `24px` 风格）：
     - `Color`（色块 + Hex 输入）
     - `Stroke`（前缀图标 + 数字步进）
     - `Radius`（前缀图标 + 数字步进，仅 Elbow 可用，其他路径置灰禁用）
5. **Section 4：`Label`**
   - 区块头：`Label`（`11px SemiBold` 纯白，简洁无冗余提示）。
   - 行 1：文本输入框（`24px`）。
   - 行 2：字段标签 `Position` + 5 格分段（Left / Center / Right / Top / Bottom）。

---

## 4. 前端组件化工程契约（零依赖）

```text
ui/
  tokens.csv                 # 唯一权威 Design Token 表
  styles/
    base.css                 # Reset、布局容器、Section 骨架
    components.css           # ToggleSwitch / PresetChip / Segmented / Field 等组件样式
  components/
    topbar.js                # ToggleSwitch + ContextStatusBar（含动态嵌套 Link to…）
    presets.js               # Preset 匹配算法 matchActivePreset() + 渲染与增删
    line-section.js          # Path / Style / Color / Stroke / Radius
    endpoints-section.js     # Start/End Cap + 方向选择器
    label-section.js         # Label 输入 + Position 分段
  app.js                     # 统一状态管理与 parent.postMessage 通信桥
  template.html              # 面板壳模板
scripts/
  build-ui.mjs               # 读取 ui/tokens.csv 生成 :root CSS，内联组装单文件 ui.html
```

- **单测缝（Testing Decisions）**：
  - `matchActivePreset(settings, presets)`：纯函数判断当前样式命中哪个 Preset（比对 `color`、`dashed`、`path`、`startCap`、`endCap`、`width`、`radius`，不比对 `startSide`/`endSide`），全部不命中返回 `null`（UI 显示 `Custom`）。
  - `deriveTopbarState(state)`：纯函数状态机，根据 `{ auto, armed, selectedCount, hasNestedSelection, anchorName }` 返回精确的上下文状态栏模型（确保 `Link to…` 仅在 `auto && !armed && selectedCount === 0 && hasNestedSelection` 时出现）。
  - `parseTokensCsv(csvText)`：验证 `tokens.csv` 编译为合法 CSS `:root` 声明，无空值或格式错误。

---

## 5. Out of Scope

- 不改动后端走线、CAD 断线、地铁隧道分层与标签避让算法（`src/01`~`07` 仅在 `postState` 中按需补充 `hasNestedSelection` 布尔值供顶栏状态机使用）。
- 不引入 React/Tailwind/Webpack 等重型前端依赖。
