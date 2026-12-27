"""Shared engine adapter contract and bounded validation helpers."""
from dataclasses import dataclass
import os
import shutil
import subprocess
import tempfile
from typing import Callable


@dataclass(frozen=True)
class EngineDetection:
    name: str
    executable: str | None

    @property
    def available(self) -> bool:
        return self.executable is not None


@dataclass(frozen=True)
class ValidationResult:
    ok: bool
    code: str


class EngineAdapter:
    name = "unknown"
    executable_names: tuple[str, ...] = ()

    def detect(self, which: Callable[[str], str | None]) -> EngineDetection:
        for executable_name in self.executable_names:
            path = which(executable_name)
            if path:
                return EngineDetection(name=self.name, executable=path)
        return EngineDetection(name=self.name, executable=None)

    def validation_args(self, executable: str, config_path: str) -> list[str]:
        raise NotImplementedError

    def start_args(self, executable: str, config_path: str) -> list[str]:
        """Return a fixed argv for foreground execution; never use a shell."""
        raise NotImplementedError

    def validate(self, executable: str, config_text: str, timeout: int = 10) -> ValidationResult:
        if not isinstance(config_text, str) or not config_text.strip():
            return ValidationResult(False, "empty_config")
        try:
            encoded = config_text.encode("utf-8")
        except UnicodeEncodeError:
            return ValidationResult(False, "invalid_config_encoding")
        if len(encoded) > 2 * 1024 * 1024:
            return ValidationResult(False, "config_too_large")
        file_descriptor = None
        path = None
        try:
            file_descriptor, path = tempfile.mkstemp(prefix="mikan-check-", suffix=".conf")
            if hasattr(os, "fchmod"):
                os.fchmod(file_descriptor, 0o600)
            with os.fdopen(file_descriptor, "wb") as stream:
                file_descriptor = None
                stream.write(encoded)
                stream.flush()
            completed = subprocess.run(
                self.validation_args(executable, path),
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=timeout,
                check=False,
                shell=False,
                close_fds=True,
            )
            return ValidationResult(completed.returncode == 0, "valid" if completed.returncode == 0 else "invalid_config")
        except subprocess.TimeoutExpired:
            return ValidationResult(False, "validation_timeout")
        except OSError:
            return ValidationResult(False, "engine_error")
        finally:
            if file_descriptor is not None:
                os.close(file_descriptor)
            if path:
                try:
                    os.unlink(path)
                except OSError:
                    pass
