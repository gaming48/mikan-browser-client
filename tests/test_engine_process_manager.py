import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native-host"))
from engines.process_manager import EngineProcessManager


class FakeAdapter:
    name = "sing-box"

    def start_args(self, executable, config_path):
        return [sys.executable, "-c", "import time; time.sleep(60)"]


class ExitingAdapter:
    name = "mihomo"

    def start_args(self, executable, config_path):
        return [sys.executable, "-c", "raise SystemExit(7)"]


class EngineProcessManagerTests(unittest.TestCase):
    def test_start_status_stop_lifecycle(self):
        manager = EngineProcessManager(startup_grace=0.05, stop_timeout=1)
        started = manager.start(FakeAdapter(), sys.executable, '{"outbounds":[]}')
        self.assertEqual(started.status, "running")
        self.assertEqual(started.engine, "sing-box")
        self.assertIsNotNone(started.pid)
        self.assertEqual(manager.status().status, "running")
        stopped = manager.stop()
        self.assertEqual(stopped.status, "stopped")
        self.assertEqual(manager.status().status, "stopped")

    def test_only_one_engine_can_run(self):
        manager = EngineProcessManager(startup_grace=0.05, stop_timeout=1)
        started = manager.start(FakeAdapter(), sys.executable, '{"outbounds":[]}')
        self.assertEqual(started.status, "running")
        conflict = manager.start(ExitingAdapter(), sys.executable, 'mixed-port: 7890')
        self.assertEqual(conflict.code, "another_engine_running")
        manager.close()

    def test_process_exit_is_not_reported_as_running(self):
        manager = EngineProcessManager(startup_grace=0.1, stop_timeout=1)
        result = manager.start(ExitingAdapter(), sys.executable, 'mixed-port: 7890')
        self.assertEqual(result.status, "error")
        self.assertEqual(result.code, "process_exited")
        self.assertEqual(manager.status().status, "stopped")

    def test_config_is_private_and_removed_on_stop(self):
        manager = EngineProcessManager(startup_grace=0.05, stop_timeout=1)
        result = manager.start(FakeAdapter(), sys.executable, '{"secret":"temporary"}')
        self.assertEqual(result.status, "running")
        path = manager._config_path
        self.assertTrue(os.path.exists(path))
        if os.name != "nt":
            self.assertEqual(os.stat(path).st_mode & 0o777, 0o600)
        manager.stop()
        self.assertFalse(os.path.exists(path))

    def test_same_config_connect_is_idempotent_but_different_config_is_rejected(self):
        manager = EngineProcessManager(startup_grace=0.05, stop_timeout=1)
        first = manager.start(FakeAdapter(), sys.executable, '{"outbounds":[]}')
        self.assertEqual(first.status, "running")
        same = manager.start(FakeAdapter(), sys.executable, '{"outbounds":[]}')
        self.assertEqual(same.status, "running")
        self.assertEqual(same.code, "already_running")
        different = manager.start(FakeAdapter(), sys.executable, '{"outbounds":[{"type":"direct"}]}')
        self.assertEqual(different.status, "error")
        self.assertEqual(different.code, "another_engine_running")
        manager.close()

    def test_empty_config_is_rejected(self):
        manager = EngineProcessManager()
        result = manager.start(FakeAdapter(), sys.executable, " ")
        self.assertEqual(result.code, "empty_config")


if __name__ == "__main__":
    unittest.main()
