-- Freeflow: arrow keys set where the selected connector attaches.
--   ← → ↑ ↓          Start side (left / right / top / bottom center of the "from" object)
--   Shift + ← → ↑ ↓  End side   (same, on the "to" object)
--
--   Hold ⌥ + click another frame  End moves to that frame (keep holding to try others)
--
-- Only while Figma is in front AND Freeflow is open with a connector selected (or the one you
-- just drew with Shift-click). Any other time the arrow keys behave normally (nudge, text, etc.).
--
-- How: Freeflow's panel connects to a tiny local-only websocket here (localhost:8765) and
-- reports whether a connector is selected. When it is, arrow presses are caught and sent to
-- Freeflow instead of Figma. If the panel closes, the heartbeat stops and arrows go back to normal.
--
-- Install: require("freeflow-arrows") in ~/.hammerspoon/init.lua, then Reload Config.

local FIGMA = "com.figma.Desktop"
local PORT = 8765
local STALE_AFTER = 4   -- seconds without a heartbeat from Freeflow → stop catching arrows

FreeflowArrows = FreeflowArrows or {}
local M = FreeflowArrows
if M.tap then M.tap:stop() end
if M.optTap then M.optTap:stop() end
if M.server then M.server:stop() end
M.active, M.lastSeen = false, 0

local SIDE = {
  [hs.keycodes.map.left] = "left",
  [hs.keycodes.map.right] = "right",
  [hs.keycodes.map.up] = "top",
  [hs.keycodes.map.down] = "bottom",
}

M.server = hs.httpserver.new(false, false)
M.server:setInterface("localhost")   -- loopback only; nothing outside this Mac can reach it
M.server:setPort(PORT)
M.server:setCallback(function() return "Freeflow bridge", 200, {} end)
M.server:websocket("/freeflow", function(msg)
  local ok, data = pcall(hs.json.decode, msg)
  if ok and type(data) == "table" and data.type == "state" then
    M.active = data.arrowTarget == true
    M.lastSeen = hs.timer.secondsSinceEpoch()
  end
  return ""
end)
M.server:start()

M.tap = hs.eventtap.new({ hs.eventtap.event.types.keyDown }, function(e)
  if not M.active then return false end
  local side = SIDE[e:getKeyCode()]
  if not side then return false end
  if hs.timer.secondsSinceEpoch() - M.lastSeen > STALE_AFTER then M.active = false; return false end
  local f = e:getFlags()
  if f.cmd or f.alt or f.ctrl then return false end          -- leave ⌘/⌥/⌃+arrow shortcuts alone
  local app = hs.application.frontmostApplication()
  if not app or app:bundleID() ~= FIGMA then return false end
  M.server:send(hs.json.encode({ type = "side", which = f.shift and "end" or "start", side = side }))
  return true                                                  -- swallow it so Figma doesn't nudge
end)
M.tap:start()

-- ⌥ held with a connector selected → Freeflow re-points the line's end at the next thing you click.
M.optHeld = false
M.optTap = hs.eventtap.new({ hs.eventtap.event.types.flagsChanged }, function(e)
  local f = e:getFlags()
  local onlyAlt = f.alt and not (f.cmd or f.ctrl or f.shift)
  if onlyAlt and not M.optHeld then
    local app = hs.application.frontmostApplication()
    local fresh = hs.timer.secondsSinceEpoch() - M.lastSeen <= STALE_AFTER
    if M.active and fresh and app and app:bundleID() == FIGMA then
      M.optHeld = true
      M.server:send(hs.json.encode({ type = "retarget", on = true }))
    end
  elseif not f.alt and M.optHeld then
    M.optHeld = false
    M.server:send(hs.json.encode({ type = "retarget", on = false }))
  end
  return false   -- never swallow modifier keys
end)
M.optTap:start()

return M
