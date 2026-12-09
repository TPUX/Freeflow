# SPEC: FreeConnect 画布单行浮动操作栏（On-canvas Action Bar v4）

| 字段 | 内容 |
| --- | --- |
| **文档状态** | Accepted（实施中） |
| **关联设计系统** | [DESIGN.md](../DESIGN.md) |
| **关联 ADR** | [ADR-freeconnect-canvas-bar-v4.md](./ADR-freeconnect-canvas-bar-v4.md) |
| **前置 Spec** | [SPEC-freeconnect-ui-v3.md](./SPEC-freeconnect-ui-v3.md) |

---

## 1. Problem

旧版画布浮层在选中连线或标签时，一口气铺开 **3 层叠罗汉**（形态按钮 + 5 色点与实虚 + 5 方向对齐），存在 4 个核心体验问题：
1. 遮挡画板大片 UI，视觉侵略性过强；
2. 高低频混排，将极低频结构转换（`Block / Diamond statement`）摆在最显眼的第一排，且图形术语脱离交互稿场景；
3. 与常驻 UI3 设置 Panel 大量重复，尤其是后端自动避让升级后几乎不再需要的 5 方向对齐按钮。

---

## 2. Solution

参照 Figma 原生 On-canvas Action Bar 范式，将画布浮层重构为 **永远单行、3 个高频入口、按需互斥展开二级 Popover** 的轻量操作栏。

### 2.1 对象与触发规则
- **统一对象心智**：选中连线本体、内段 Overlay 或其标签，均统一视为选中同一个连接对象并显示同一套单行 Action Bar。
- **零打扰原则**：双击进入 `TextNode` 文本编辑态时自动隐藏浮层；未选中任何连接对象时延迟移除。

### 2.2 场景化形态命名
| 内部标识 | 旧文案 | 新文案（定稿） | 交互稿语义 |
| --- | --- | --- | --- |
| `chip` | Chip | **`Label`** | 连线上的简短动作/结果标签 |
| `block` | Block statement | **`Condition`** | 单条线上的 `IF` 条件说明卡片（不分叉） |
| `diamond` | Diamond statement | **`Branch`** | 条件分支判断菱形 `◆`（支持多路出线） |

### 2.3 一级单行栏与二级互斥 Popover 结构

**一级栏（始终 1 行，高 ~32px，`#1E1E1E` 暗浮层、`8px` 圆角、`1px` 极淡边框、微阴影）**：

```text
[ Preset ▾ ]  |  [ ● ▾ ]  |  [ + Label ] 或 [ Label / Condition ▾ ]
```

| 一级入口 | 显示规则 | 点击行为 / 二级 Popover 内容 |
| --- | --- | --- |
| **1. `Preset ▾`** | 显示当前匹配 Preset 的预览线 + 名称；未匹配时显示当前色预览线 + `Preset` | 切换展开 **Preset Popover**（列出全部内置与自定义 Preset，命中项显示选中态），点选后应用整套样式并自动收起 Popover |
| **2. `● ▾`** | 显示当前连线颜色圆点 + 下拉箭头 | 切换展开 **Color & Stroke Popover**（单行紧凑：5 个语义色点 `|` 实线 / 虚线），点选后立即生效并自动收起 Popover |
| **3. 标签/形态** | • 无标签时显示 **`+ Label`**<br>• 已有标签时显示当前形态名 **`Label ▾`** 或 **`Condition ▾`** | • 无标签：直接创建 `Label` 并聚焦文本进入输入态<br>• 已有标签：切换展开 **Type Popover**（`Label` / `Condition` / `Branch` + 分割线 + `Remove` 移除标签），点选后立即生效并收起 |

- **互斥展开**：同一时间最多只展开 1 个二级 Popover；再次点击同一一级按钮则收起。
- **彻底移除**：画布浮层不再出现 5 方向对齐按钮（保留在设置 Panel 的 `Label > Position` 中）。

---

## 3. Testing Decisions

- 在 [tests/modules.test.mjs](../tests/modules.test.mjs) 补充纯函数单测：验证 `matchConnectorPreset(style, presets)` 在画布浮层与 Panel 侧的一致性，以及形态文案映射（`chip -> Label`、`block -> Condition`、`diamond -> Branch`）。
