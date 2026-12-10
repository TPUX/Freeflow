#!/usr/bin/env python3
"""Report whether Figma Desktop and the Freeflow development plugin are set up on this Mac.

Prints one JSON object:
  figmaDesktop    Figma Desktop is installed
  imported        Freeflow is imported as a development plugin (Plugins > Development)
  manifestPath    the imported manifest, or null
  manifestExists  that manifest is still on disk
  error           set when the check could not run (other OS, unreadable settings)

Usage: python3 check_plugin.py
"""
import json
import os
import platform

PLUGIN_ID = "freeflow-local-dev"


def main():
    out = {"figmaDesktop": False, "imported": False, "manifestPath": None, "manifestExists": False, "error": None}
    if platform.system() != "Darwin":
        out["error"] = "Only macOS is supported; ask the user whether Freeflow is imported in Figma Desktop."
        return out
    out["figmaDesktop"] = os.path.isdir("/Applications/Figma.app")
    settings = os.path.expanduser("~/Library/Application Support/Figma/settings.json")
    try:
        with open(settings, encoding="utf-8") as f:
            entries = json.load(f).get("localFileExtensions", [])
    except (OSError, ValueError) as e:
        out["error"] = "Cannot read Figma settings: %s" % e
        return out
    for e in entries:
        if e.get("lastKnownPluginId") == PLUGIN_ID or e.get("lastKnownName") == "Freeflow":
            out["imported"] = True
            out["manifestPath"] = e.get("manifestPath")
            out["manifestExists"] = bool(out["manifestPath"]) and os.path.isfile(out["manifestPath"])
            break
    return out


if __name__ == "__main__":
    print(json.dumps(main(), ensure_ascii=False))
