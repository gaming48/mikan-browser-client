"""sing-box adapter: fixed discovery and config validation commands."""
from .base import EngineAdapter


class SingBoxAdapter(EngineAdapter):
    name = "sing-box"
    executable_names = ("sing-box", "sing-box.exe")

    def validation_args(self, executable: str, config_path: str) -> list[str]:
        return [executable, "check", "-c", config_path]

    def start_args(self, executable: str, config_path: str) -> list[str]:
        return [executable, "run", "-c", config_path]
