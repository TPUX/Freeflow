---
name: figma-freeconnect
description: "Draw, read and edit Freeflow (FreeConnect) flow lines, labels and ◆ decisions in a Figma file through use_figma. Explicitly invoked as $figma-freeconnect."
disable-model-invocation: true
---

# FreeConnect

Drive the Freeflow plugin's engine from a `use_figma` script. Lines drawn this way are real Freeflow lines: they follow their screens and restyle in the panel, exactly like lines a designer draws by hand.

- API contract (loader, panel ↔ API words, recipes, methods, options, errors): [references/agent-api.md](references/agent-api.md)
- House rules for colors, labels and layout: [references/flow-conventions.md](references/flow-conventions.md)

## Steps

1. **Locate.** From the Figma link, take the file key and the page or node id. Follow the Figma MCP's own setup (session, `use_figma` guidance) before the first call. Done when you know the file key and the target page.

2. **Check Freeflow.** In one read-only `use_figma` call, read `engine.n` and run the loader from agent-api.md §1. When the engine is missing or `FF.version` is not `'2'`, run `python3 scripts/check_plugin.py` to learn whether Freeflow is imported on this Mac, then read [references/setup.md](references/setup.md) and ask the user whether you set it up through Computer Use or wait for them. Done when `FF.version === '2'`.

   Each `use_figma` call is a fresh script and nothing survives between calls, so every later call also switches to the target page and runs the loader first.

3. **Inventory.** Read before you draw: `FF.list()` for existing lines and ◆, plus the screens, buttons and rows the request names (id, name, bounds). Done when every object in the request maps to exactly one node id; when a name matches several nodes or none, ask the user.

4. **Plan.** Turn the request into a list of connections, using the panel ↔ API table (agent-api.md §2) for the words and flow-conventions.md for colors, labels and start points. A ◆ has 3 paths out; for more outcomes, chain a second ◆ on one path (agent-api.md §3). Leave the user's screens where they are unless the request asks for layout. Done when every step, label and outcome in the request appears in the plan.

5. **Draw.** One `use_figma` call per page, node ids passed as string literals, returning the id of every line and ◆ created or changed. To change a line, use `FF.style` (calling `connect` again on the same pair also restyles it); to delete one, `FF.remove`, which takes its label and stubs along. A thrown error names the allowed values and nothing was changed: fix the option and rerun.

6. **Verify.** Confirm each planned connection with `FF.get` / `FF.list({ node })`: right ends, label and `labelStyle`. Then screenshot the area and look for lines crossing screens, overlapping labels and missing paths; fix with `FF.style` (`startSide` / `endSide`, `routing: 'avoid'`, `labelPos`) and screenshot once more. Done when every planned connection is confirmed and the screenshot is clean.

7. **Report.** Tell the user what was drawn or changed (counts and names), the ids, and anything left undone with the reason.

## Gotchas

- Lines follow their screens live only while Freeflow is open. After a script moves screens, call `FF.refresh()`.
- The panel's **Branch** is `FF.diamond()`; `FF.branch(diamond, line)` attaches a line to a ◆; the **Branch** preset is only an orange dashed style.
