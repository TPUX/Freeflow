# ADR: FreeConnect 画布单行浮动操作栏（On-canvas Action Bar v4）

- **日期**：2026-12-09
- **状态**：Accepted（用户已拍板）
- **关联文档**：[SPEC-freeconnect-canvas-bar-v4.md](./SPEC-freeconnect-canvas-bar-v4.md)

---

## ADR-11：将 3 层堆叠画布浮层重构为「单行 3 入口 Action Bar + 互斥二级 Popover」

- **背景**：旧版画布浮层同时铺开 3 层（形态、颜色/虚实、5 方向对齐），遮挡相邻画板且高低频不分。
- **决定**：
  1. 一级浮层永远只保留 1 行 3 入口：`Preset ▾`、`● ▾`（Color/Style）、`+ Label` / `Label|Condition ▾`。
  2. 点击任一带 `▾` 的一级入口，在其上方展开对应的互斥二级 Popover（点击二级选项执行后自动收起）。
  3. 彻底移除画布浮层中的 5 方向对齐（后端自动避让算法已覆盖 95% 场景，极少数微调由画布直接拖拽或设置 Panel 承担）。
- **后果**：画布遮挡面积减少 65%+，保持就近 1 秒高频操作的同时视觉高度克制，贴合 Figma 原生 On-canvas Action Bar 交互语言。

---

## ADR-12：将 `Chip / Block statement / Diamond statement` 更名为场景化文案 `Label / Condition / Branch`

- **背景**：旧文案源自图形形状（Chip/Block/Diamond），未能传达设计师在交互稿中的真实使用情景。
- **决定**：面向用户的文案统一采用 `Label`（短标签）、`Condition`（条件说明卡片）、`Branch`（条件分支菱形），底层存储键 `chip` / `block` / `diamond` 保持向后兼容，不破坏历史文件。

---

## ADR-13：保持「连线 + 标签」统一对象心智

- **背景**：虽然“地铁隧道”渲染在 Figma 图层树上使用独立的 `Vector` + `Overlay` + `Label Group`，但在设计师心智中它们是一个完整的连接对象。
- **决定**：选中三者中任意节点均弹出同一套单行 Action Bar；双击进入 `TextNode` 编辑态时自动隐藏浮层。
