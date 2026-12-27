#!/usr/bin/env python3
"""Per-user Chrome Native Messaging host installer for Mikan."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import sys

HOST_NAME = "com.mikan.browser_client"
EXTENSION_ID_RE = re.compile(r"^[a-p]{32}$")


def chrome_manifest_dir(platform=None, env=None, home=None):
    platform = platform or sys.platform
    env = os.environ if env is None else env
    home = Path(home or Path.home())
    if platform == "win32":
        root = Path(env.get("APPDATA") or home / "AppData" / "Roaming")
        return root / "Mikan" / "NativeMessagingHosts"
    if platform == "darwin":
        return home / "Library" / "Application Support" / "Google" / "Chrome" / "NativeMessagingHosts"
    if platform.startswith("linux"):
        root = Path(env.get("XDG_CONFIG_HOME") or home / ".config")
        return root / "google-chrome" / "NativeMessagingHosts"
    raise RuntimeError("Unsupported operating system: " + platform)


def host_install_dir(platform=None, env=None, home=None):
    platform = platform or sys.platform
    env = os.environ if env is None else env
    home = Path(home or Path.home())
    if platform == "win32":
        root = Path(env.get("LOCALAPPDATA") or home / "AppData" / "Local")
        return root / "Mikan" / "bin"
    if platform == "darwin":
        return home / "Library" / "Application Support" / "Mikan" / "bin"
    if platform.startswith("linux"):
        return Path(env.get("XDG_DATA_HOME") or home / ".local" / "share") / "mikan" / "bin"
    raise RuntimeError("Unsupported operating system: " + platform)


def make_manifest(host_path, extension_id):
    if not EXTENSION_ID_RE.fullmatch(extension_id):
        raise ValueError("Extension ID must be the 32-character Chrome ID (letters a-p).")
    executable = Path(host_path).expanduser().resolve(strict=True)
    if not executable.is_file():
        raise ValueError("Native host path must point to a regular executable file.")
    if os.name != "nt" and not os.access(executable, os.X_OK):
        raise ValueError("Native host file is not executable.")
    return {
        "name": HOST_NAME,
        "description": "Mikan Browser Client Native Companion",
        "path": str(executable),
        "type": "stdio",
        "allowed_origins": ["chrome-extension://" + extension_id + "/"],
    }


def register_windows(manifest_path):
    import winreg
    key_path = "Software" + chr(92) + "Google" + chr(92) + "Chrome" + chr(92) + "NativeMessagingHosts" + chr(92) + HOST_NAME
    with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, key_path, 0, winreg.KEY_SET_VALUE) as key:
        winreg.SetValueEx(key, None, 0, winreg.REG_SZ, str(manifest_path))


def unregister_windows(manifest_path):
    import winreg
    key_path = "Software" + chr(92) + "Google" + chr(92) + "Chrome" + chr(92) + "NativeMessagingHosts" + chr(92) + HOST_NAME
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path, 0, winreg.KEY_QUERY_VALUE | winreg.KEY_SET_VALUE) as key:
            registered, _ = winreg.QueryValueEx(key, None)
            if Path(registered).resolve() == manifest_path.resolve():
                winreg.DeleteKey(winreg.HKEY_CURRENT_USER, key_path)
    except FileNotFoundError:
        pass


def install(host_path, extension_id, platform=None, env=None, home=None):
    platform = platform or sys.platform
    source = Path(host_path).expanduser().resolve(strict=True)
    make_manifest(source, extension_id)  # Validate the supplied executable before copying it.
    binary_dir = host_install_dir(platform, env, home)
    binary_dir.mkdir(parents=True, exist_ok=True)
    binary_name = "mikan-native-host.exe" if platform == "win32" else "mikan-native-host"
    installed_host = binary_dir / binary_name
    if source != installed_host.resolve():
        shutil.copy2(source, installed_host)
    if platform != "win32":
        installed_host.chmod(0o700)
    manifest_dir = chrome_manifest_dir(platform, env, home)
    manifest_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = manifest_dir / (HOST_NAME + ".json")
    manifest = make_manifest(installed_host, extension_id)
    temporary = manifest_path.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, manifest_path)
    if platform == "win32":
        register_windows(manifest_path)
    if platform != "win32":
        manifest_path.chmod(0o600)
    return manifest_path


def uninstall(platform=None, env=None, home=None):
    platform = platform or sys.platform
    manifest_path = chrome_manifest_dir(platform, env, home) / (HOST_NAME + ".json")
    if platform == "win32":
        unregister_windows(manifest_path)
    try:
        manifest_path.unlink()
    except FileNotFoundError:
        pass
    binary_name = "mikan-native-host.exe" if platform == "win32" else "mikan-native-host"
    try:
        (host_install_dir(platform, env, home) / binary_name).unlink()
    except FileNotFoundError:
        pass
    return manifest_path


def main():
    parser = argparse.ArgumentParser(description="Install or remove the Mikan Chrome Native Messaging companion.")
    sub = parser.add_subparsers(dest="command", required=True)
    install_parser = sub.add_parser("install")
    install_parser.add_argument("--extension-id", required=True)
    install_parser.add_argument("--host-path", default=None)
    sub.add_parser("uninstall")
    args = parser.parse_args()
    if args.command == "install":
        default_name = "mikan-native-host.exe" if os.name == "nt" else "mikan-native-host"
        host_path = args.host_path or str(Path(sys.argv[0]).resolve().parent / default_name)
        path = install(host_path, args.extension_id)
        print("Installed Mikan Native Messaging manifest:", path)
        print("Restart Chrome to reload Native Messaging host registration.")
    else:
        path = uninstall()
        print("Removed Mikan Native Messaging registration:", path)


if __name__ == "__main__":
    main()
