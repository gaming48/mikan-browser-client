"""Shared engine adapter contract; discovery never executes binaries."""
from dataclasses import dataclass
from typing import Callable


@dataclass(frozen=True)
class EngineDetection:
    name: str
    executable: str | None

    @property
    def available(self) -> bool:
        return self.executable is not None


class EngineAdapter:
    name = "unknown"
    executable_names: tuple[str, ...] = ()

    def detect(self, which: Callable[[str], str | None]) -> EngineDetection:
        for executable_name in self.executable_names:
            path = which(executable_name)
            if path:
                return EngineDetection(name=self.name, executable=path)
        return EngineDetection(name=self.name, executable=None)
