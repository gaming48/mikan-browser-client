"""mihomo adapter: fixed discovery and config validation commands."""
from .base import EngineAdapter


class MihomoAdapter(EngineAdapter):
    name = "mihomo"
    executable_names = ("mihomo", "mihomo.exe", "clash-meta", "clash-meta.exe")

    def validation_args(self, executable: str, config_path: str) -> list[str]:
        return [executable, "-t", "-f", config_path]

    def start_args(self, executable: str, config_path: str) -> list[str]:
        return [executable, "-f", config_path]
