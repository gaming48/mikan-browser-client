"""sing-box adapter: executable discovery only."""
from .base import EngineAdapter


class SingBoxAdapter(EngineAdapter):
    name = "sing-box"
    executable_names = ("sing-box", "sing-box.exe")
