"""Session-scoped engine process supervisor.

The Native Messaging host uses this manager to own one foreground engine
process for the lifetime of its session. The process is never detached.
"""
from __future__ import annotations

import hashlib
import os
import signal
import subprocess
import tempfile
import time
from dataclasses import dataclass
from typing import Callable


@dataclass(frozen=True)
class ProcessState:
    status: str
    engine: str | None = None
    pid: int | None = None
    code: str | None = None


class EngineProcessManager:
    """Own at most one engine process and its private temporary config."""

    def __init__(
        self,
        popen: Callable = subprocess.Popen,
        sleep: Callable[[float], None] = time.sleep,
        startup_grace: float = 0.2,
        stop_timeout: float = 3.0,
    ):
        self._popen = popen
        self._sleep = sleep
        self._startup_grace = startup_grace
        self._stop_timeout = stop_timeout
        self._process = None
        self._engine = None
        self._config_path = None
        self._config_digest = None
        self.proxy_endpoint = None

    def _remove_config(self):
        path, self._config_path = self._config_path, None
        if path:
            try:
                os.unlink(path)
            except FileNotFoundError:
                pass
            except OSError:
                pass

    def _clear(self):
        self._process = None
        self._engine = None
        self._config_digest = None
        self.proxy_endpoint = None
        self._remove_config()

    def status(self) -> ProcessState:
        if self._process is None:
            return ProcessState("stopped")
        code = self._process.poll()
        if code is not None:
            engine = self._engine
            self._clear()
            return ProcessState("error", engine=engine, code="process_exited")
        return ProcessState("running", engine=self._engine, pid=self._process.pid)

    def start(self, adapter, executable: str, config_text: str) -> ProcessState:
        current = self.status()
        if current.status == "running":
            digest = hashlib.sha256(config_text.encode("utf-8")).hexdigest() if isinstance(config_text, str) else None
            if current.engine == adapter.name and digest == self._config_digest:
                return ProcessState("running", engine=current.engine, pid=current.pid, code="already_running")
            return ProcessState("error", engine=current.engine, code="another_engine_running")
        if not isinstance(config_text, str) or not config_text.strip():
            return ProcessState("error", engine=adapter.name, code="empty_config")
        try:
            encoded = config_text.encode("utf-8")
        except UnicodeEncodeError:
            return ProcessState("error", engine=adapter.name, code="invalid_config_encoding")
        if len(encoded) > 2 * 1024 * 1024:
            return ProcessState("error", engine=adapter.name, code="config_too_large")

        suffix = ".json" if adapter.name == "sing-box" else ".yaml"
        descriptor, path = tempfile.mkstemp(prefix="mikan-engine-", suffix=suffix)
        self._config_path = path
        try:
            if hasattr(os, "fchmod"):
                os.fchmod(descriptor, 0o600)
            with os.fdopen(descriptor, "wb") as stream:
                descriptor = None
                stream.write(encoded)
                stream.flush()
            args = adapter.start_args(executable, path)
            kwargs = {
                "stdin": subprocess.DEVNULL,
                "stdout": subprocess.DEVNULL,
                "stderr": subprocess.DEVNULL,
                "shell": False,
                "close_fds": True,
            }
            if os.name == "nt":
                kwargs["creationflags"] = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
            else:
                kwargs["start_new_session"] = True
            self._process = self._popen(args, **kwargs)
            self._engine = adapter.name
            self._config_digest = hashlib.sha256(encoded).hexdigest()
            self._sleep(self._startup_grace)
            code = self._process.poll()
            if code is not None:
                self._clear()
                return ProcessState("error", engine=adapter.name, code="process_exited")
            return ProcessState("running", engine=adapter.name, pid=self._process.pid)
        except Exception:
            if descriptor is not None:
                try:
                    os.close(descriptor)
                except OSError:
                    pass
            self.stop()
            return ProcessState("error", engine=adapter.name, code="process_start_failed")

    def stop(self) -> ProcessState:
        process, engine = self._process, self._engine
        if process is None:
            self._remove_config()
            return ProcessState("stopped")
        try:
            if process.poll() is None:
                if os.name == "nt":
                    process.terminate()
                else:
                    os.killpg(process.pid, signal.SIGTERM)
                try:
                    process.wait(timeout=self._stop_timeout)
                except subprocess.TimeoutExpired:
                    if os.name == "nt":
                        process.kill()
                    else:
                        os.killpg(process.pid, signal.SIGKILL)
                    process.wait(timeout=1)
        except subprocess.TimeoutExpired:
            # Keep ownership and the config file so a later STOP can retry.
            return ProcessState("error", engine=engine, code="stop_timeout")
        except OSError:
            # Do not discard the handle when termination could not be confirmed.
            if process.poll() is None:
                return ProcessState("error", engine=engine, code="stop_failed")
        self._clear()
        return ProcessState("stopped", engine=engine)

    def close(self):
        """Called when the Native Messaging host reaches EOF or exits."""
        self.stop()
