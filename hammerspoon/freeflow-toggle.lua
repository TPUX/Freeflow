-- Freeflow: press ⌥` anywhere in Figma to turn Shift-click connect on/off.
--
-- Why Hammerspoon: a Figma plugin can't register a global shortcut, and macOS App
-- Shortcuts don't reliably reach Figma's plugin menu items. This catches ⌥` while
-- Figma is frontmost and runs Freeflow's "Toggle Shift-click connect" command.
--
-- Install:
--   1. cp ~/Documents/Figma\ Plugins/freeflow/hammerspoon/freeflow-toggle.lua ~/.hammerspoon/
--   2. Add to ~/.hammerspoon/init.lua:   require("freeflow-toggle")
--   3. Reload Hammerspoon's config (needs Accessibility permission, same as claude-figma-focus).
--   4. Remove the old ⌥` entry from System Settings → Keyboard → App Shortcuts, if you added one.

local FIGMA = "com.figma.Desktop"
local ITEM = "Toggle Shift-click connect"
local MODS, KEY = { "alt" }, "`"

local function figmaFront()
  local app = hs.application.frontmostApplication()
  if app and app:bundleID() == FIGMA then return app end
  return nil
end

local function runViaQuickActions(app)
  -- Figma's Quick actions (⌘/) lists plugin commands; type the command and run it.
  hs.eventtap.keyStroke({ "cmd" }, "/", 0, app)
  hs.timer.doAfter(0.3, function()
    hs.eventtap.keyStrokes(ITEM, app)
    hs.timer.doAfter(0.6, function() hs.eventtap.keyStroke({}, "return", 0, app) end)
  end)
end

local function toggle()
  local app = figmaFront()
  if not app then return end
  -- Try the menu bar first (Plugins → Development → Freeflow → Toggle…), else Quick actions.
  local ok = false
  pcall(function() ok = app:selectMenuItem(ITEM) end)
  if not ok then runViaQuickActions(app) end
end

FreeflowToggle = FreeflowToggle or {}
if FreeflowToggle.hotkey then FreeflowToggle.hotkey:delete() end
if FreeflowToggle.watcher then FreeflowToggle.watcher:stop() end

FreeflowToggle.hotkey = hs.hotkey.new(MODS, KEY, toggle)
FreeflowToggle.watcher = hs.application.watcher.new(function(_, event, app)
  if not app or app:bundleID() ~= FIGMA then return end
  if event == hs.application.watcher.activated then FreeflowToggle.hotkey:enable()
  elseif event == hs.application.watcher.deactivated then FreeflowToggle.hotkey:disable() end
end)
FreeflowToggle.watcher:start()
if figmaFront() then FreeflowToggle.hotkey:enable() end
