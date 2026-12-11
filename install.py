#!/usr/bin/env python3
"""Install (or update) Excalidraw QoL into an Obsidian vault.

Usage:  python3 install.py               (asks for the vault folder)
        python3 install.py <vault folder>

Copies main.js, manifest.json and styles.css into
<vault>/.obsidian/plugins/excalidraw-qol/ and enables the plugin.
An existing settings.json is never touched.
"""

import json
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
FILES = ["main.js", "manifest.json", "styles.css"]
EXCALIDRAW_ID = "obsidian-excalidraw-plugin"


def read_json(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def ask_vault():
    if len(sys.argv) > 1:
        raw = sys.argv[1]
    else:
        try:
            raw = input("Path to your Obsidian vault folder (you can drag it here): ")
        except EOFError:
            raw = ""
    # drag and drop adds quotes on some systems
    raw = raw.strip().strip("'\"")
    return Path(raw).expanduser().resolve() if raw else None


def main():
    manifest = read_json(HERE / "manifest.json", None)
    missing = [f for f in FILES if not (HERE / f).is_file()]
    if manifest is None or missing:
        print(f"Plugin files not found next to this script: {', '.join(missing) or 'manifest.json'}")
        return 1
    plugin_id, version = manifest["id"], manifest["version"]

    vault = ask_vault()
    if vault is None:
        print("No folder given, nothing installed.")
        return 1
    config = vault / ".obsidian"
    if not config.is_dir():
        print(f"'{vault}' is not an Obsidian vault (no .obsidian folder inside).")
        print("Open the folder as a vault in Obsidian once, then run this again.")
        return 1

    target = config / "plugins" / plugin_id
    if target.resolve() == HERE:
        print(f"This vault already uses the plugin straight from {HERE} (linked), nothing to do.")
        return 0

    old = read_json(target / "manifest.json", {}).get("version")
    target.mkdir(parents=True, exist_ok=True)
    for f in FILES:
        shutil.copy2(HERE / f, target / f)

    # enable it
    enabled_file = config / "community-plugins.json"
    enabled = read_json(enabled_file, [])
    if not isinstance(enabled, list):
        enabled = []
    if plugin_id not in enabled:
        enabled.append(plugin_id)
        enabled_file.write_text(json.dumps(enabled, indent=2), encoding="utf-8")

    if old:
        print(f"Updated Excalidraw QoL {old} -> {version} in '{vault.name}'.")
    else:
        print(f"Installed Excalidraw QoL {version} in '{vault.name}'.")
    print(f"Files: {target}")

    if not (config / "plugins" / EXCALIDRAW_ID).is_dir():
        print("\nNote: the Excalidraw plugin is not installed in this vault. Excalidraw QoL needs it to work.")
    print("\nNext: reload Obsidian (Ctrl+P -> 'Reload app without saving', or close and reopen it).")
    print("If the plugin does not show up as enabled, turn it on in Settings -> Community plugins.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
