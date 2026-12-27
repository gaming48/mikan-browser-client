"""mihomo adapter: executable discovery only."""
from .base import EngineAdapter


class MihomoAdapter(EngineAdapter):
    name = "mihomo"
    executable_names = ("mihomo", "mihomo.exe", "clash-meta", "clash-meta.exe")
