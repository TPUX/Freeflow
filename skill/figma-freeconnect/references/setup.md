# Setting up Freeflow for a file

Read this when step 2 finds the engine missing or outdated.

## How Freeflow gets into a file

Two separate states, each fixed differently:

| State | Scope | How it happens | How to check |
|---|---|---|---|
| **Imported** | This Mac and Figma account, every file | Figma Desktop → Plugins → Development → Import plugin from manifest… → the repo's `manifest.json`. Development plugins run only in Figma Desktop, never in the browser. | `python3 scripts/check_plugin.py` → `imported`, `manifestExists` |
| **Enabled in a file** | One file | Running Freeflow once in that file saves its engine there. Reopening it after a plugin update saves the new engine. | `use_figma`: `engine.n` is set and `FF.version === '2'` |

So importing is done once per machine, and every file then needs Freeflow opened once. `use_figma` cannot run plugins: both states need Figma Desktop, by the user or through Computer Use.

Source of the plugin: the FreeConnect repo, `https://github.com/Vontean/Freeflow` (`manifest.json` at its root; `code.js` is prebuilt, no build step to run it).

## Asking the user

Ask with the harness's question tool (`request_user_input`, `AskUserQuestion` / `ask_user_question`). Name what is missing (not imported, or imported but never opened in this file, or an old engine) and offer:

1. **Set it up for me (Recommended)**: you use Computer Use in the foreground; Figma comes to the front and takes the keyboard and pointer for about a minute.
2. **I'll do it myself**: you stop and wait; tell the user the exact steps from the section below and to reply when done.

Offer option 1 only when Computer Use is available in this session.

## Steps (for the user or for Computer Use)

1. Open the file in Figma Desktop: `open "figma://file/<fileKey>"`.
2. Only when not imported: Plugins → Development → Import plugin from manifest…, then pick `manifest.json` (in the file dialog, Cmd+Shift+G and paste the path). When `manifestExists` is false or nothing is imported, ask the user where the FreeConnect repo is, or clone it first.
3. Run it in this file: Cmd+/ (Quick actions) → type `Open Freeflow` → Enter. The Freeflow panel opens.
4. Back in `use_figma`, check again: `engine.n` set and `FF.version === '2'`.

When Computer Use cannot reach the window (Figma is on another Space or minimized), bring it forward with the tool's restore-window option, which is the foreground use the user agreed to.
