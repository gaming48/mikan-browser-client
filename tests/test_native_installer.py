import os
from pathlib import Path
import tempfile
import unittest
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native-host"))
from installer import chrome_manifest_dir, host_install_dir, make_manifest, install, uninstall


class NativeInstallerTests(unittest.TestCase):
    def test_manifest_binds_exact_extension_origin(self):
        manifest = make_manifest(os.path.realpath(os.sys.executable), "a" * 32)
        self.assertEqual(manifest["name"], "com.mikan.browser_client")
        self.assertEqual(manifest["allowed_origins"], ["chrome-extension://" + "a" * 32 + "/"])
        self.assertEqual(manifest["type"], "stdio")

    def test_rejects_invalid_extension_id(self):
        with self.assertRaises(ValueError):
            make_manifest(os.path.realpath(os.sys.executable), "not-a-chrome-id")

    def test_manifest_dir_linux_xdg(self):
        result = chrome_manifest_dir("linux", {"XDG_CONFIG_HOME": "/tmp/mikan-test"}, "/home/test")
        self.assertEqual(result, Path("/tmp/mikan-test/google-chrome/NativeMessagingHosts"))

    def test_install_and_uninstall_linux(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            host = root / "mikan-native-host"
            host.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
            host.chmod(0o700)
            env = {"XDG_CONFIG_HOME": str(root / "config")}
            path = install(host, "b" * 32, "linux", env, root)
            self.assertTrue(path.is_file())
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            content = path.read_text(encoding="utf-8")
            installed_host = host_install_dir("linux", env, root) / "mikan-native-host"
            self.assertTrue(installed_host.is_file())
            self.assertIn(str(installed_host), content)
            removed = uninstall("linux", env, root)
            self.assertEqual(removed, path)
            self.assertFalse(path.exists())
            self.assertFalse(installed_host.exists())

    def test_rejects_non_executable_on_posix(self):
        with tempfile.TemporaryDirectory() as directory:
            host = Path(directory) / "host"
            host.write_text("not executable", encoding="utf-8")
            host.chmod(0o600)
            with self.assertRaises(ValueError):
                make_manifest(host, "c" * 32)


if __name__ == "__main__":
    unittest.main()
